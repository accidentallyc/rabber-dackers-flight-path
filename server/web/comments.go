package web

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strings"
	"sync"

	"flightpath/git"
	"flightpath/github"
	"flightpath/session"
)

// sameOrigin refuses every POST that another website sends. Otherwise any website that is open in your browser could
// comment on GitHub under your name. localOnly has checked the host already, and a browser always sends the Origin.
func sameOrigin(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead && r.Header.Get("Origin") != "http://"+r.Host {
			http.Error(w, "only the page of Flight Path can do this", http.StatusForbidden)
			return
		}
		// Nor can a website show the page inside its own, to trick you into pressing a button.
		w.Header().Set("Content-Security-Policy", "frame-ancestors 'none'")
		next.ServeHTTP(w, r)
	})
}

// written is a comment as the page sends it.
type written struct {
	ID        string `json:"id"`     // of a staged comment, in its review session
	Branch    string `json:"branch"` // refs, like the review that it was written in
	Target    string `json:"target"`
	Commit    string `json:"commit"` // the full hash from the review. For ALL, that of the newest commit
	OnAll     bool   `json:"onAll"`
	OnPR      bool   `json:"onPR"` // it is about the whole PR. Then it has no commit, file or lines
	File      string `json:"file"`
	FirstLine int    `json:"firstLine"` // both are 0 for the whole file
	LastLine  int    `json:"lastLine"`
	Text      string `json:"text"`
}

// check turns a comment from the page into one for GitHub, if its branches and commit exist.
func check(ctx context.Context, repo git.Repo, c written) (github.Comment, error) {
	branch, target := find(ctx, repo, c.Branch), find(ctx, repo, c.Target)
	if branch == nil || target == nil {
		return github.Comment{}, errors.New("no such branch")
	}
	if strings.TrimSpace(c.Text) == "" {
		return github.Comment{}, errors.New("the comment is empty")
	}
	owner := ""
	if branch.Remote != "" {
		owner = repo.OwnerOf(ctx, branch.Remote)
	}
	if c.OnPR {
		if c.File != "" {
			return github.Comment{}, errors.New("a comment on the whole PR can't have a file")
		}
		return github.Comment{Owner: owner, Branch: branch.NameOnRemote, Target: target.NameOnRemote, OnPR: true, Text: c.Text}, nil
	}
	if c.File == "" {
		return github.Comment{}, errors.New("the comment has no file")
	}
	if !repo.HasCommit(ctx, c.Commit) {
		return github.Comment{}, errors.New("no such commit")
	}
	return github.Comment{Owner: owner, Branch: branch.NameOnRemote, Target: target.NameOnRemote, Commit: c.Commit, OnAll: c.OnAll,
		File: c.File, FirstLine: c.FirstLine, LastLine: c.LastLine, Text: c.Text}, nil
}

// comment posts one comment at once.
func comment(w http.ResponseWriter, r *http.Request, repo git.Repo, hub github.Client) {
	var c written
	if err := json.NewDecoder(r.Body).Decode(&c); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	ready, err := check(r.Context(), repo, c)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	// It goes on when the page closes, so it never stops halfway.
	if err := hub.Single(context.WithoutCancel(r.Context()), ready); err != nil {
		http.Error(w, err.Error(), http.StatusBadGateway)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// The events of sending a flight-review. The index is the place of the comment in what the page sent.
type (
	sent struct {
		Type  string `json:"type"` // "sent"
		Index int    `json:"index"`
	}
	refused struct {
		Type    string `json:"type"` // "refused"
		Index   int    `json:"index"`
		Message string `json:"message"`
	}
	flushed struct {
		Type string `json:"type"` // "done"
	}
)

// flusher sends flight-reviews.
type flusher struct {
	repo     git.Repo
	hub      github.Client
	sessions session.Store
	busy     sync.Mutex // one at a time, so two pages can't send the same comment together
}

// forget takes a comment that is on GitHub out of its review session. The server does that and not the page, because
// the page can be closed by now. Otherwise the comment would come back after a restart, and be sent twice.
func (f *flusher) forget(c written) {
	if c.ID == "" {
		return
	}
	if err := f.sessions.MarkSent(c.Branch, c.ID); err != nil {
		log.Printf("a comment on %q was sent, but it can still be saved as staged: %v", c.File, err)
	}
}

// ServeHTTP sends a whole flight-review, and streams what happened to each comment.
func (f *flusher) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	var all []written
	if err := json.NewDecoder(r.Body).Decode(&all); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	f.busy.Lock()
	defer f.busy.Unlock()
	send := lines(w)
	report := func(index int, problem error) {
		if problem != nil {
			send(refused{"refused", index, problem.Error()})
		} else {
			f.forget(all[index])
			send(sent{"sent", index})
		}
	}
	// One that can't be sent, such as on a branch that is gone by now, doesn't stop the others.
	var ready []github.Comment
	var places []int // where each of them is in all
	for i, c := range all {
		if c.ID != "" && f.sessions.WasSent(c.Branch, c.ID) { // another page or server still shows it
			report(i, nil)
			continue
		}
		comment, err := check(r.Context(), f.repo, c)
		if err != nil {
			report(i, err)
			continue
		}
		ready, places = append(ready, comment), append(places, i)
	}
	f.hub.Flush(context.WithoutCancel(r.Context()), ready, func(index int, problem error) { report(places[index], problem) })
	send(flushed{"done"})
}
