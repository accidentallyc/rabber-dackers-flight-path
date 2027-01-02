package web

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os/exec"
	"strings"
	"testing"

	"flightpath/git"
	"flightpath/github"
	"flightpath/session"
)

// fakeAPI has one PR, and counts what would be posted.
type fakeAPI struct {
	posted int
	asked  []string // the paths
}

func (f *fakeAPI) Call(_ context.Context, method, path string, body, answer any) error {
	f.asked = append(f.asked, path)
	if method == "POST" {
		f.posted++
		return nil
	}
	return json.Unmarshal([]byte(`[{"number":7}]`), answer)
}

func testRepo(t *testing.T) (repo git.Repo, head string) {
	repo = git.Repo{Folder: t.TempDir()}
	for _, args := range [][]string{
		{"init", "-q", "-b", "master"},
		{"-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-q", "--allow-empty", "-m", "x"},
		{"rev-parse", "HEAD"},
	} {
		out, err := exec.Command("git", append([]string{"-C", repo.Folder}, args...)...).CombinedOutput()
		if err != nil {
			t.Fatalf("%v: %s", args, out)
		}
		head = strings.TrimSpace(string(out))
	}
	return repo, head
}

func TestOnlyThePageCanComment(t *testing.T) {
	repo, head := testRepo(t)
	good := `{"branch":"refs/heads/master","target":"refs/heads/master","commit":"` + head + `","file":"a","text":"typo"}`
	general := `{"branch":"refs/heads/master","target":"refs/heads/master","onPR":true,"text":"Nice work"}`
	for _, c := range []struct {
		origin, path, body string
		status, posted     int
	}{
		{"http://localhost:4400", "/api/comment", good, http.StatusNoContent, 1},
		{"http://localhost:4400", "/api/flight-review", "[" + good + "," + good + "]", http.StatusOK, 2},
		{"http://localhost:4400", "/api/comment", general, http.StatusNoContent, 1},
		{"https://evil.example", "/api/comment", general, http.StatusForbidden, 0},
		{"http://localhost:4400", "/api/comment", strings.Replace(general, "Nice work", " ", 1), http.StatusBadRequest, 0},
		{"http://localhost:4400", "/api/comment", strings.Replace(general, "true", `true,"file":"a"`, 1), http.StatusBadRequest, 0},
		{"http://localhost:4400", "/api/comment", strings.Replace(good, `"a"`, `""`, 1), http.StatusBadRequest, 0},
		{"", "/api/comment", good, http.StatusForbidden, 0},
		{"null", "/api/comment", good, http.StatusForbidden, 0},
		{"https://evil.example", "/api/comment", good, http.StatusForbidden, 0},
		{"https://evil.example", "/api/flight-review", "[" + good + "]", http.StatusForbidden, 0},
		{"http://localhost:3000", "/api/comment", good, http.StatusForbidden, 0}, // something else on this computer
		{"http://localhost:4400", "/api/comment", strings.Replace(good, "typo", " ", 1), http.StatusBadRequest, 0},
		{"http://localhost:4400", "/api/comment", strings.Replace(good, head, "--help", 1), http.StatusBadRequest, 0},
		{"http://localhost:4400", "/api/comment", strings.Replace(good, "heads/master", "heads/nope", 1), http.StatusBadRequest, 0},
		{"http://localhost:4400", "/api/flight-review", "[" + strings.Replace(good, head, "0000000", 1) + "," + good + "]", http.StatusOK, 1},
	} {
		api := &fakeAPI{}
		r := httptest.NewRequest("POST", "http://localhost:4400"+c.path, strings.NewReader(c.body))
		if c.origin != "" {
			r.Header.Set("Origin", c.origin)
		}
		w := httptest.NewRecorder()
		Handler(repo, github.Client{API: api}, session.Store{Folder: t.TempDir()}).ServeHTTP(w, r)
		if w.Code != c.status || api.posted != c.posted {
			t.Errorf("%s from %q with %s gave %d and posted %d, want %d and %d: %s", c.path, c.origin, c.body, w.Code, api.posted, c.status, c.posted, w.Body)
		}
	}
}

func TestOneBadStagedCommentDoesNotStopTheRest(t *testing.T) {
	repo, head := testRepo(t)
	good := `{"branch":"refs/heads/master","target":"refs/heads/master","commit":"` + head + `","file":"a","text":"typo"}`
	r := httptest.NewRequest("POST", "http://localhost:4400/api/flight-review", strings.NewReader("["+strings.Replace(good, "heads/master", "heads/gone", 1)+","+good+"]"))
	r.Header.Set("Origin", "http://localhost:4400")
	w := httptest.NewRecorder()
	Handler(repo, github.Client{API: &fakeAPI{}}, session.Store{Folder: t.TempDir()}).ServeHTTP(w, r)
	want := `{"type":"refused","index":0,"message":"no such branch"}
{"type":"sent","index":1}
{"type":"done"}
`
	if w.Body.String() != want {
		t.Errorf("got\n%s\nwant\n%s", w.Body, want)
	}
}

func TestARemoteBranchFindsItsPRWithoutTheNameOfTheRemote(t *testing.T) {
	repo, head := testRepo(t)
	if out, err := exec.Command("git", "-C", repo.Folder, "update-ref", "refs/remotes/origin/feature/one", head).CombinedOutput(); err != nil {
		t.Fatal(string(out))
	}
	api := &fakeAPI{}
	body := `{"branch":"refs/remotes/origin/feature/one","target":"refs/heads/master","onPR":true,"text":"Nice work"}`
	r := httptest.NewRequest("POST", "http://localhost:4400/api/comment", strings.NewReader(body))
	r.Header.Set("Origin", "http://localhost:4400")
	w := httptest.NewRecorder()
	Handler(repo, github.Client{API: api}, session.Store{Folder: t.TempDir()}).ServeHTTP(w, r)
	if w.Code != http.StatusNoContent || !strings.HasSuffix(api.asked[0], "&head={owner}:feature%2Fone") {
		t.Errorf("gave %d, and asked for %v", w.Code, api.asked)
	}
}

// forkedAPI is a repository of papa, with a PR for feature/one.
type forkedAPI struct{ fakeAPI }

func (f *forkedAPI) Call(ctx context.Context, method, path string, body, answer any) error {
	if method == "GET" {
		return json.Unmarshal([]byte(`[{"number":7,"head":{"user":{"login":"Papa"}}}]`), answer)
	}
	return f.fakeAPI.Call(ctx, method, path, body, answer)
}

func TestACommentOnAForkDoesNotGoToAnotherPR(t *testing.T) {
	repo, head := testRepo(t)
	for _, args := range [][]string{
		{"remote", "add", "origin", "git@github.com:papa/repo.git"},
		{"remote", "add", "fork", "https://github.com/someone/repo"},
		{"update-ref", "refs/remotes/origin/feature/one", head},
		{"update-ref", "refs/remotes/fork/feature/one", head},
	} {
		if out, err := exec.Command("git", append([]string{"-C", repo.Folder}, args...)...).CombinedOutput(); err != nil {
			t.Fatal(string(out))
		}
	}
	for remote, want := range map[string]int{"origin": 1, "fork": 0} {
		api := &forkedAPI{}
		r := httptest.NewRequest("POST", "http://localhost:4400/api/comment", strings.NewReader(`{"branch":"refs/remotes/`+remote+`/feature/one","target":"refs/heads/master","onPR":true,"text":"Nice work"}`))
		r.Header.Set("Origin", "http://localhost:4400")
		w := httptest.NewRecorder()
		Handler(repo, github.Client{API: api}, session.Store{Folder: t.TempDir()}).ServeHTTP(w, r)
		if api.posted != want {
			t.Errorf("%s posted %d, want %d: %s", remote, api.posted, want, w.Body)
		}
	}
}
