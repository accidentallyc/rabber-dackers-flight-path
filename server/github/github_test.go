package github

import (
	"context"
	"encoding/json"
	"errors"
	"reflect"
	"strings"
	"testing"
)

// fake writes down every call. Its answers and its failures are found by "METHOD path".
type fake struct {
	calls   []string
	answers map[string]string
	refuse  map[string]error
}

const list = "GET repos/{owner}/{repo}/pulls?state=open&per_page=100&head={owner}:feature%2Fone"

func (f *fake) Call(_ context.Context, method, path string, body, answer any) error {
	call, line := method+" "+path, ""
	if body != nil {
		raw, _ := json.Marshal(body)
		line = " " + string(raw)
	}
	f.calls = append(f.calls, call+line)
	if err := f.refuse[call]; err != nil {
		return err
	}
	if answer == nil {
		return nil
	}
	return json.Unmarshal([]byte(f.answers[call]), answer)
}

func newFake() *fake {
	return &fake{refuse: map[string]error{}, answers: map[string]string{
		list: `[{"number":7,"base":{"ref":"master"}}]`,
		"POST repos/{owner}/{repo}/pulls/7/reviews":  `{"id":5,"node_id":"R5"}`,
		"GET repos/{owner}/{repo}/pulls/7/reviews/5": `{"state":"PENDING"}`,
		"POST graphql": `{"data":{"addPullRequestReviewThread":{"thread":{"id":"T"}}}}`,
	}}
}

func on(file string, first, last int) Comment {
	return Comment{Branch: "feature/one", Target: "master", Commit: "aaa1", File: file, FirstLine: first, LastLine: last, Text: "typo"}
}
func onAll(file string, first, last int) Comment {
	c := on(file, first, last)
	c.Commit, c.OnAll = "bbb2", true
	return c
}

func onPR(text string) Comment {
	return Comment{Branch: "feature/one", Target: "master", OnPR: true, Text: text}
}

// flush returns what was reported, in order, such as "0 ok" or "1 no".
func flush(f *fake, comments ...Comment) (got []string) {
	Client{f}.Flush(context.Background(), comments, func(i int, problem error) {
		word := "ok"
		if problem != nil {
			word = problem.Error()
		}
		got = append(got, string(rune('0'+i))+" "+word)
	})
	return got
}

func check(t *testing.T, got, want []string) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got\n%s\nwant\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
}

func TestSingleStaysOnItsCommit(t *testing.T) {
	for want, comment := range map[string]Comment{
		`{"path":"hello.txt","body":"typo","subject_type":"file","commit_id":"aaa1"}`:                                       on("hello.txt", 0, 0),
		`{"path":"hello.txt","body":"typo","line":2,"side":"RIGHT","commit_id":"aaa1"}`:                                     on("hello.txt", 2, 2),
		`{"path":"hello.txt","body":"typo","line":4,"side":"RIGHT","start_line":2,"start_side":"RIGHT","commit_id":"aaa1"}`: on("hello.txt", 2, 4),
	} {
		f := newFake()
		if err := (Client{f}).Single(context.Background(), comment); err != nil {
			t.Error(err)
		}
		check(t, f.calls, []string{list, "POST repos/{owner}/{repo}/pulls/7/comments " + want})
	}
}

func TestAGeneralCommentHasNoFile(t *testing.T) {
	f := newFake()
	if err := (Client{f}).Single(context.Background(), onPR("Nice work")); err != nil {
		t.Error(err)
	}
	check(t, f.calls, []string{list, `POST repos/{owner}/{repo}/issues/7/comments {"body":"Nice work"}`})
}

func TestAStagedGeneralCommentStaysOutOfTheReview(t *testing.T) {
	general := onPR("Nice work")
	general.OnAll = true // it can't end up in the gh-review, whatever it was written on
	f := newFake()
	f.refuse["POST repos/{owner}/{repo}/pulls/7/reviews"] = errors.New("no")
	check(t, flush(f, onAll("a.txt", 1, 1), general, onAll("c.txt", 2, 2)), []string{"0 no", "2 no", "1 ok"})
	check(t, f.calls[2:], []string{list, `POST repos/{owner}/{repo}/issues/7/comments {"body":"Nice work"}`})
}

func TestWhichPR(t *testing.T) {
	for answer, want := range map[string]string{
		`[]`:                                    "there is no open PR for feature/one",
		`[{"number":7,"base":{"ref":"other"}}]`: "",
		`[{"number":6,"base":{"ref":"other"}},{"number":7,"base":{"ref":"master"}}]`:    "",
		`[{"number":6,"base":{"ref":"other"}},{"number":7,"base":{"ref":"different"}}]`: "feature/one has 2 open PRs, and none of them goes to master",
	} {
		f := newFake()
		f.answers[list] = answer
		got := ""
		if err := (Client{f}).Single(context.Background(), on("hello.txt", 0, 0)); err != nil {
			got = err.Error()
		} else if !strings.HasPrefix(f.calls[1], "POST repos/{owner}/{repo}/pulls/7/") {
			t.Errorf("%s went to %s", answer, f.calls[1])
		}
		if got != want {
			t.Errorf("%s gave %q, want %q", answer, got, want)
		}
	}
}

func TestFlushMakesOneReviewOfAll(t *testing.T) {
	f := newFake()
	check(t, flush(f, onAll("a.txt", 1, 1), on("b.txt", 2, 2), onAll("c.txt", 3, 4)), []string{"0 ok", "2 ok", "1 ok"})
	check(t, f.calls, []string{
		list,
		`POST repos/{owner}/{repo}/pulls/7/reviews {"commit_id":"bbb2","event":"COMMENT","comments":[` +
			`{"path":"a.txt","body":"typo","line":1,"side":"RIGHT"},` +
			`{"path":"c.txt","body":"typo","line":4,"side":"RIGHT","start_line":3,"start_side":"RIGHT"}]}`,
		list,
		`POST repos/{owner}/{repo}/pulls/7/comments {"path":"b.txt","body":"typo","line":2,"side":"RIGHT","commit_id":"aaa1"}`,
	})
}

func TestReviewWithAWholeFile(t *testing.T) {
	f := newFake()
	check(t, flush(f, onAll("a.txt", 1, 1), onAll("b.txt", 0, 0)), []string{"0 ok", "1 ok"})
	if len(f.calls) != 4 || strings.Contains(f.calls[1], "event") ||
		!strings.Contains(f.calls[2], `"variables":{"body":"typo","path":"b.txt","review":"R5"}`) ||
		f.calls[3] != `POST repos/{owner}/{repo}/pulls/7/reviews/5/events {"event":"COMMENT"}` {
		t.Errorf("calls:\n%s", strings.Join(f.calls, "\n"))
	}
}

func TestAFailedReviewLeavesNothingBehind(t *testing.T) {
	const look, remove = "GET repos/{owner}/{repo}/pulls/7/reviews/5", "DELETE repos/{owner}/{repo}/pulls/7/reviews/5"
	f := newFake()
	f.refuse["POST graphql"] = errors.New("no")
	check(t, flush(f, onAll("b.txt", 0, 0)), []string{"0 no"})
	check(t, f.calls[3:], []string{look, remove})

	f = newFake()
	f.answers["POST graphql"] = `{"data":{"addPullRequestReviewThread":{"thread":null}}}`
	check(t, flush(f, onAll("b.txt", 0, 0)), []string{"0 GitHub did not take the comment on b.txt"})
	check(t, f.calls[3:], []string{look, remove})
}

func TestAReviewThatArrivedWithoutAnAnswerIsSent(t *testing.T) {
	f := newFake()
	f.refuse["POST repos/{owner}/{repo}/pulls/7/reviews/5/events"] = errors.New("no answer")
	f.answers["GET repos/{owner}/{repo}/pulls/7/reviews/5"] = `{"state":"COMMENTED"}`
	check(t, flush(f, onAll("b.txt", 0, 0)), []string{"0 ok"})
	if last := f.calls[len(f.calls)-1]; !strings.HasPrefix(last, "GET ") {
		t.Errorf("it went on with %s", last)
	}
}

func TestOneRefusalDoesNotStopTheRest(t *testing.T) {
	f := newFake()
	f.refuse["POST repos/{owner}/{repo}/pulls/7/reviews"] = errors.New("no")
	check(t, flush(f, onAll("a.txt", 1, 1), on("b.txt", 2, 2)), []string{"0 no", "1 ok"})
}

// The answers are from GitHub, on 2027-01-01.
func TestExplainUsesTheWordsOfGitHub(t *testing.T) {
	failed := errors.New("exit status 1")
	for _, c := range [][3]string{
		{`{"message":"Unprocessable Entity","errors":["Line could not be resolved"],"status":"422"}`, "gh: Unprocessable Entity (HTTP 422)", "Line could not be resolved"},
		{`{"message":"Validation Failed","errors":[{"code":"custom","field":"user_id","message":"user_id can only have one pending review per pull request"}]}`, "gh: Validation Failed (HTTP 422)", "user_id can only have one pending review per pull request"},
		{`{"message":"Validation Failed","errors":[{"code":"invalid","field":"pull_request_review_thread.line","message":"could not be resolved"}]}`, "", "line could not be resolved"},
		{`{"message":"Not Found"}`, "gh: Not Found (HTTP 404)\n", "Not Found (HTTP 404)"},
		{"", "", "exit status 1"},
	} {
		if got := explain(failed, []byte(c[0]), c[1]).Error(); got != c[2] {
			t.Errorf("got %q, want %q", got, c[2])
		}
	}
}
