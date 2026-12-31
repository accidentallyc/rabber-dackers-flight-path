// Package web serves the page, and streams reviews to it.
package web

import (
	"net/http"

	"flightpath/git"
)

// Handler answers everything the page asks for.
func Handler(repo git.Repo) http.Handler {
	mux := http.NewServeMux()
	/* GET / is the page */
	/* GET /api/branches is the branch list */
	/* GET /api/review?target=&branch= streams the events of a review, one JSON object on each line */
	return mux
}
