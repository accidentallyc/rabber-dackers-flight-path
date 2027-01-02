package web

import (
	"net/http"
	"net/http/httptest"
	"os/exec"
	"strings"
	"testing"

	"flightpath/github"
	"flightpath/session"
)

func TestOnlyThePageCanRefresh(t *testing.T) {
	repo, head := testRepo(t)
	if out, err := exec.Command("git", "-C", repo.Folder, "update-ref", "refs/remotes/gone/feature/one", head).CombinedOutput(); err != nil {
		t.Fatal(string(out))
	}
	for _, c := range []struct {
		method, origin, branch string
		status                 int
	}{
		{"POST", "http://localhost:4400", "refs/heads/master", http.StatusOK},
		{"POST", "https://evil.example", "refs/heads/master", http.StatusForbidden},
		{"POST", "", "refs/heads/master", http.StatusForbidden},
		{"GET", "http://localhost:4400", "refs/heads/master", http.StatusNotFound},
		{"POST", "http://localhost:4400", "--upload-pack=x", http.StatusNotFound},
		{"POST", "http://localhost:4400", "refs/remotes/gone/feature/one", http.StatusBadGateway},
	} {
		r := httptest.NewRequest(c.method, "http://localhost:4400/api/refresh", strings.NewReader(`{"branch":"`+c.branch+`"}`))
		if c.origin != "" {
			r.Header.Set("Origin", c.origin)
		}
		w := httptest.NewRecorder()
		Handler(repo, github.Client{}, session.Store{Folder: t.TempDir()}).ServeHTTP(w, r)
		if w.Code != c.status {
			t.Errorf("%s %s from %q gave %d, want %d: %s", c.method, c.branch, c.origin, w.Code, c.status, w.Body)
		}
	}
}
