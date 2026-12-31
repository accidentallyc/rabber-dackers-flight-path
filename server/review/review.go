// Package review puts together everything the review pane needs to play a PR.
package review

import (
	"context"

	"flightpath/git"
	"flightpath/patch"
)

// The names of the two ends of a PR, from features/onion-diff.feature.
const (
	Base = "commit-BASE"
	All  = "commit-ALL"
)

// The events, in the order that they are sent. The page can show ALL before the patches of each commit arrive.
type (
	// Commits comes first.
	Commits struct {
		Type    string       `json:"type"` // "commits"
		Commits []git.Commit `json:"commits"`
	}
	// Text is a file at commit-BASE. It comes before the first patch of that file.
	Text struct {
		Type string `json:"type"` // "text"
		File string `json:"file"`
		Text string `json:"text"`
	}
	// Patch is the change to one file between two commits. The patches of commit-ALL come first.
	Patch struct {
		Type   string       `json:"type"` // "patch"
		From   string       `json:"from"`
		To     string       `json:"to"`
		File   string       `json:"file"`
		Edits  []patch.Edit `json:"edits"`
		NoText bool         `json:"noText,omitempty"`
	}
	// Done comes last.
	Done struct {
		Type string `json:"type"` // "done"
	}
)

// Stream sends the review of branch against target, one event at a time.
func Stream(ctx context.Context, repo git.Repo, target, branch string, send func(event any) error) error {
	/* send the commits */
	/* send the patches of commit-ALL */
	/* send the patches of each commit */
	return send(Done{"done"})
}
