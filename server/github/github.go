// Package github puts comments on the PR of a branch, as yourself.
package github

import (
	"context"
	"errors"
)

// API is the one spot that talks to GitHub. Gh is the only one for now, a GitHub App takes its place later.
//
// A path can have {owner} and {repo} in it, for the repository that is being reviewed.
type API interface {
	Call(ctx context.Context, method, path string, body, answer any) error
}

// Client puts comments on PRs.
type Client struct{ API API }

// Comment is one comment, on a whole file or on lines in it.
type Comment struct {
	Branch, Target string // names, without the remote
	Commit         string // the full hash of the commit it was written on
	OnAll          bool   // it was written on ALL, so Commit is the newest one
	File           string
	// The lines of the file after Commit. Both are 0 for the whole file, and the same for one line.
	FirstLine, LastLine int
	Text                string
}

// Single posts one comment on its own.
func (c Client) Single(ctx context.Context, comment Comment) error {
	/* find the PR of the branch */
	/* post the comment on its commit */
	return errors.New("not built yet")
}

// Flush posts every held comment, and reports on each one as soon as it is known. The index is its place in comments.
func (c Client) Flush(ctx context.Context, comments []Comment, report func(index int, problem error)) {
	/* written on ALL: one gh-review, for each branch and newest commit */
	/* written on one commit: one by one, on that commit */
}
