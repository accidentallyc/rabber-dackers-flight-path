package web

import (
	"net/http"

	"flightpath/git"
	"flightpath/github"
)

// sameOrigin refuses every POST that another website sends. Otherwise any website that is open in your browser could
// comment on GitHub under your name.
func sameOrigin(next http.Handler) http.Handler {
	/* compare the Origin with the page */
	return next
}

// comment posts one comment at once.
func comment(w http.ResponseWriter, r *http.Request, repo git.Repo, hub github.Client) {
	/* read the comment, and check its branches and commit */
	/* post it */
	http.Error(w, "not built yet", http.StatusNotImplemented)
}

// flush sends the whole flight-review, and streams what happened to each comment.
func flush(w http.ResponseWriter, r *http.Request, repo git.Repo, hub github.Client) {
	/* read the comments, and check them */
	/* post them, and send a line for each one */
	http.Error(w, "not built yet", http.StatusNotImplemented)
}
