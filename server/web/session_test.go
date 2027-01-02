package web

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"flightpath/github"
	"flightpath/session"
)

const page = "http://localhost:4400"

func ask(h http.Handler, method, path, origin, body string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, page+path, strings.NewReader(body))
	if origin != "" {
		r.Header.Set("Origin", origin)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

func TestASessionSurvivesARestart(t *testing.T) {
	repo, _ := testRepo(t)
	store := session.Store{Folder: t.TempDir()}
	start := func() http.Handler { return Handler(repo, github.Client{}, store) }
	const get = "/api/session?branch=refs/heads/feature/one"
	for _, c := range []struct {
		method, path, origin, body string
		status                     int
		saved                      string // after a restart
	}{
		{"GET", get, "", "", http.StatusOK, "[]"},
		{"POST", "/api/session", page, `{"branch":"refs/heads/feature/one","id":"a","item":{"pinned":"hello.txt"}}`, http.StatusNoContent, `[{"pinned":"hello.txt"}]`},
		{"POST", "/api/session", "https://evil.example", `{"branch":"refs/heads/feature/one","id":"a","item":null}`, http.StatusForbidden, `[{"pinned":"hello.txt"}]`},
		{"POST", "/api/session", page, `{"branch":"refs/heads/feature/one","id":"a"}`, http.StatusBadRequest, `[{"pinned":"hello.txt"}]`},
		{"POST", "/api/session", page, `{"branch":"refs/heads/feature/two","id":"a","item":null}`, http.StatusNoContent, `[{"pinned":"hello.txt"}]`},
		{"POST", "/api/session", page, `{"branch":"refs/heads/feature/one","id":"a","item":null}`, http.StatusNoContent, "[]"},
	} {
		if w := ask(start(), c.method, c.path, c.origin, c.body); w.Code != c.status {
			t.Errorf("%s %s gave %d, want %d: %s", c.method, c.body, w.Code, c.status, w.Body)
		}
		if got := strings.TrimSpace(ask(start(), "GET", get, "", "").Body.String()); got != c.saved {
			t.Errorf("after %s %s it has %s, want %s", c.method, c.body, got, c.saved)
		}
	}
}

// refusing is a GitHub that takes every comment but one.
type refusing struct {
	fakeAPI
	text string
}

func (f *refusing) Call(ctx context.Context, method, path string, body, answer any) error {
	if b, ok := body.(map[string]string); ok && b["body"] == f.text {
		return errors.New("no")
	}
	return f.fakeAPI.Call(ctx, method, path, body, answer)
}

func TestASentCommentIsForgottenAndNeverSentTwice(t *testing.T) {
	repo, _ := testRepo(t)
	store := session.Store{Folder: t.TempDir()}
	comment := func(id string) string {
		return `{"id":"` + id + `","branch":"refs/heads/master","target":"refs/heads/master","onPR":true,"text":"` + id + `"}`
	}
	store.Put("refs/heads/master", "good", []byte(`"good"`))
	store.Put("refs/heads/master", "bad", []byte(`"bad"`))
	api := &refusing{text: "bad"}
	for range 2 { // the second time is from a page that still shows both, after a restart or on another server
		ask(Handler(repo, github.Client{API: api}, store), "POST", "/api/flight-review", page, "["+comment("good")+","+comment("bad")+"]")
	}
	if api.posted != 1 {
		t.Errorf("posted %d times", api.posted)
	}
	items, err := store.Items("refs/heads/master")
	if err != nil || len(items) != 1 || string(items[0]) != `"bad"` {
		t.Errorf("still saved: %s, %v", items, err)
	}
}
