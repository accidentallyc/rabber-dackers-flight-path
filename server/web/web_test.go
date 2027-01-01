package web

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"flightpath/git"
)

func TestOnlyThisComputerAndKnownBranches(t *testing.T) {
	handler := Handler(git.Repo{Folder: t.TempDir()})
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
