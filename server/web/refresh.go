package web

import (
	"context"
	"encoding/json"
	"log"
	"net/http"
	"sync"

	"flightpath/git"
)

// refreshed says how getting the newest commits went.
type refreshed struct {
	// CantBePulled is an answer and not a failure: the branch on this computer is as it was, and can still be reviewed.
	CantBePulled bool `json:"cantBePulled"`
}

// refresher gets the newest commits of a branch. One at a time, because two git commands on one branch get in each other's way.
type refresher struct {
	repo git.Repo
	busy sync.Mutex
}

func (f *refresher) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	var ask struct {
		Branch string `json:"branch"` // a ref
	}
	if err := json.NewDecoder(r.Body).Decode(&ask); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	branch := find(r.Context(), f.repo, ask.Branch)
	if branch == nil {
		http.Error(w, "no such branch", http.StatusNotFound)
		return
	}
	f.busy.Lock()
	defer f.busy.Unlock()
	ctx := context.WithoutCancel(r.Context()) // it goes on when the page closes, so git never stops halfway
	var answer refreshed
	if branch.Remote != "" {
		if err := f.repo.Fetch(ctx, *branch); err != nil {
			http.Error(w, err.Error(), http.StatusBadGateway)
			return
		}
	} else if err := f.repo.Pull(ctx, *branch); err != nil {
		// The text of the notification is fixed, so the reason is only in the terminal. It is quoted, because the
		// remote can have written a part of it.
		log.Printf("%s can't be pulled: %q", branch.Name, err)
		answer.CantBePulled = true
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(answer)
}
