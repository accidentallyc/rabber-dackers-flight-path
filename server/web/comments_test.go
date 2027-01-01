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
)

// fakeAPI has one PR, and counts what would be posted.
type fakeAPI struct{ posted int }

func (f *fakeAPI) Call(_ context.Context, method, path string, body, answer any) error {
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
		{"rev-parse", "--short", "HEAD"},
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
	for _, c := range []struct {
		origin, path, body string
		status, posted     int
	}{
		{"http://localhost:4400", "/api/comment", good, http.StatusNoContent, 1},
		{"http://localhost:4400", "/api/flight-review", "[" + good + "," + good + "]", http.StatusOK, 2},
		{"", "/api/comment", good, http.StatusForbidden, 0},
		{"null", "/api/comment", good, http.StatusForbidden, 0},
		{"https://evil.example", "/api/comment", good, http.StatusForbidden, 0},
		{"https://evil.example", "/api/flight-review", "[" + good + "]", http.StatusForbidden, 0},
		{"http://localhost:3000", "/api/comment", good, http.StatusForbidden, 0}, // something else on this computer
		{"http://localhost:4400", "/api/comment", strings.Replace(good, "typo", " ", 1), http.StatusBadRequest, 0},
		{"http://localhost:4400", "/api/comment", strings.Replace(good, head, "--help", 1), http.StatusBadRequest, 0},
		{"http://localhost:4400", "/api/comment", strings.Replace(good, "heads/master", "heads/nope", 1), http.StatusBadRequest, 0},
		{"http://localhost:4400", "/api/flight-review", "[" + good + "," + strings.Replace(good, head, "0000000", 1) + "]", http.StatusBadRequest, 0},
	} {
		api := &fakeAPI{}
		r := httptest.NewRequest("POST", "http://localhost:4400"+c.path, strings.NewReader(c.body))
		if c.origin != "" {
			r.Header.Set("Origin", c.origin)
		}
		w := httptest.NewRecorder()
		Handler(repo, github.Client{API: api}).ServeHTTP(w, r)
		if w.Code != c.status || api.posted != c.posted {
			t.Errorf("%s from %q with %s gave %d and posted %d, want %d and %d: %s", c.path, c.origin, c.body, w.Code, api.posted, c.status, c.posted, w.Body)
		}
	}
}
