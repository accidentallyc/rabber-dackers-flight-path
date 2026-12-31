// Package review puts together everything the review pane needs to play a PR.
package review

import (
	"context"
	"io"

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
	in, err := repo.Range(ctx, target, branch)
	if err != nil {
		return err
	}
	if err := send(Commits{"commits", in.Commits}); err != nil {
		return err
	}
	base, err := repo.TextAt(ctx, in.Base)
	if err != nil {
		return err
	}
	defer base.Close()

	sent := map[string]bool{}
	sendPatch := func(from, to string, f patch.File) error {
		if !sent[f.Name] {
			sent[f.Name] = true
			text := ""
			if !f.NoText {
				if text, err = base.File(f.Name); err != nil {
					return err
				}
			}
			if err := send(Text{"text", f.Name, text}); err != nil {
				return err
			}
		}
		return send(Patch{"patch", from, to, f.Name, f.Edits, f.NoText})
	}

	// ALL first, because a branch opens on ALL.
	err = repo.DiffAll(ctx, in, func(diff io.Reader) error {
		return patch.Read(diff, func(f patch.File) error { return sendPatch(Base, All, f) })
	})
	if err != nil {
		return err
	}
	before := map[string]string{}
	previous := Base
	for _, c := range in.Commits {
		before[c.Hash] = previous
		previous = c.Hash
	}
	err = repo.DiffEach(ctx, in, func(diff io.Reader) error {
		return patch.Read(diff, func(f patch.File) error { return sendPatch(before[f.Commit], f.Commit, f) })
	})
	if err != nil {
		return err
	}
	return send(Done{"done"})
}
