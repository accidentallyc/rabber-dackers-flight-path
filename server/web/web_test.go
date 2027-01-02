package web

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"flightpath/git"
	"flightpath/github"
	"flightpath/session"
)

func TestOnlyThisComputerAndKnownBranches(t *testing.T) {
	handler := Handler(git.Repo{Folder: t.TempDir()}, github.Client{}, session.Store{Folder: t.TempDir()})
	for url, want := range map[string]int{
		"http://localhost:4400/":                                      http.StatusOK,
		"http://127.0.0.1:4400/":                                      http.StatusOK,
		"http://evil.example:4400/":                                   http.StatusForbidden,
		"http://localhost/api/review?target=--output=x&branch=master": http.StatusNotFound,
	} {
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, httptest.NewRequest("GET", url, nil))
		if w.Code != want {
			t.Errorf("%s gave %d, want %d", url, w.Code, want)
		}
	}
}

func TestContentOnlyTakesHashesAndAFile(t *testing.T) {
	repo, head := testRepo(t)
	good := "http://localhost/api/content?base=" + head + "&tip=" + head + "&file=a&of=all"
	for _, c := range []struct {
		old, new string
		want     int
	}{
		{"", "", http.StatusOK},
		{"base=" + head, "base=4b825dc642cb6eb9a060e54bf8d69288fbee4904", http.StatusOK}, // the empty tree
		{"localhost", "evil.example", http.StatusForbidden},
		{"base=" + head, "base=master", http.StatusNotFound},
		{"base=" + head, "base=--output=x", http.StatusNotFound},
		{"tip=" + head, "tip=" + head[:7], http.StatusNotFound},
		{"tip=" + head, "tip=4b825dc642cb6eb9a060e54bf8d69288fbee4904", http.StatusNotFound},
		{"file=a", "file=", http.StatusBadRequest},
		{"file=a", "file=a%00b", http.StatusBadRequest},
		{"of=all", "of=", http.StatusBadRequest},
	} {
		w := httptest.NewRecorder()
		Handler(repo, github.Client{}, session.Store{Folder: t.TempDir()}).ServeHTTP(w, httptest.NewRequest("GET", strings.Replace(good, c.old, c.new, 1), nil))
		if w.Code != c.want || (c.want == http.StatusOK) != strings.HasSuffix(w.Body.String(), "{\"type\":\"done\"}\n") {
			t.Errorf("%q instead of %q gave %d, want %d: %s", c.new, c.old, w.Code, c.want, w.Body)
		}
	}
}
