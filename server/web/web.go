// Package web serves the page, streams reviews to it, gets new commits for it, and takes its comments.
package web

import (
	"context"
	"embed"
	"encoding/json"
	"io/fs"
	"net"
	"net/http"
	"strings"

	"flightpath/git"
	"flightpath/github"
	"flightpath/review"
	"flightpath/session"
)

//go:embed page
var files embed.FS

// Handler answers everything the page asks for.
func Handler(repo git.Repo, hub github.Client, sessions session.Store) http.Handler {
	page, err := fs.Sub(files, "page")
	if err != nil {
		panic(err) // the page is part of the program, so this can't happen
	}
	mux := http.NewServeMux()
	mux.Handle("GET /", http.FileServerFS(page))
	mux.HandleFunc("GET /api/branches", func(w http.ResponseWriter, r *http.Request) { branches(w, r, repo) })
	mux.HandleFunc("GET /api/review", func(w http.ResponseWriter, r *http.Request) { stream(w, r, repo) })
	mux.HandleFunc("GET /api/content", func(w http.ResponseWriter, r *http.Request) { content(w, r, repo) })
	mux.Handle("POST /api/refresh", &refresher{repo: repo})
	mux.HandleFunc("POST /api/comment", func(w http.ResponseWriter, r *http.Request) { comment(w, r, repo, hub) })
	mux.Handle("POST /api/flight-review", &flusher{repo: repo, hub: hub, sessions: sessions, sent: map[string]bool{}})
	mux.HandleFunc("GET /api/session", func(w http.ResponseWriter, r *http.Request) { showSession(w, r, sessions) })
	mux.HandleFunc("POST /api/session", func(w http.ResponseWriter, r *http.Request) { saveSession(w, r, sessions) })
	return localOnly(sameOrigin(mux))
}

// localOnly refuses other host names. Without it, a website could point its own name at this computer and read the code.
func localOnly(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host, _, err := net.SplitHostPort(r.Host)
		if err != nil {
			host = r.Host
		}
		if host != "localhost" && host != "127.0.0.1" {
			http.Error(w, "open this page at http://localhost", http.StatusForbidden)
			return
		}
		w.Header().Set("Cache-Control", "no-store") // so a new version of the page shows at once
		next.ServeHTTP(w, r)
	})
}

func branches(w http.ResponseWriter, r *http.Request, repo git.Repo) {
	list, err := repo.Branches(r.Context())
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(list)
}

type failure struct {
	Type    string `json:"type"` // "error"
	Message string `json:"message"`
}

// stream sends the events of a review, one JSON object on each line. It stops when the page goes away.
func stream(w http.ResponseWriter, r *http.Request, repo git.Repo) {
	target, branch := r.URL.Query().Get("target"), r.URL.Query().Get("branch")
	if find(r.Context(), repo, target) == nil || find(r.Context(), repo, branch) == nil {
		http.Error(w, "no such branch", http.StatusNotFound)
		return
	}
	send := lines(w)
	if err := review.Stream(r.Context(), repo, target, branch, send); err != nil && r.Context().Err() == nil {
		send(failure{"error", err.Error()})
	}
}

// content sends what the page needs to play one file. It goes by hash and not by branch, so a panel that comes on screen
// still fits the commits that the page shows, also when you fetched in the meantime.
func content(w http.ResponseWriter, r *http.Request, repo git.Repo) {
	ask := r.URL.Query()
	base, tip, file, of := ask.Get("base"), ask.Get("tip"), ask.Get("file"), ask.Get("of")
	if !repo.HasBase(r.Context(), base) || !repo.HasCommit(r.Context(), tip) {
		http.Error(w, "no such commit", http.StatusNotFound)
		return
	}
	if file == "" || strings.ContainsRune(file, 0) || (of != "all" && of != "commits") {
		http.Error(w, "this is not a file of a review", http.StatusBadRequest)
		return
	}
	send := lines(w)
	if err := review.Content(r.Context(), repo, base, tip, file, of == "all", send); err != nil && r.Context().Err() == nil {
		send(failure{"error", err.Error()})
	}
}

// lines starts an answer with one JSON object on each line, and sends each line at once.
func lines(w http.ResponseWriter) func(event any) error {
	w.Header().Set("Content-Type", "application/x-ndjson")
	lines, control := json.NewEncoder(w), http.NewResponseController(w)
	return func(event any) error {
		if err := lines.Encode(event); err != nil {
			return err
		}
		return control.Flush()
	}
}

// find makes sure that only a branch from the list ever reaches a git command. It is nil for any other.
func find(ctx context.Context, repo git.Repo, ref string) *git.Branch {
	list, _ := repo.Branches(ctx)
	for _, b := range list {
		if b.Ref == ref {
			return &b
		}
	}
	return nil
}
