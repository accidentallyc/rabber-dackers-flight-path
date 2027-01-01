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
		Type   string `json:"type"` // "text"
		File   string `json:"file"`
		Text   string `json:"text"`
		NoText bool   `json:"noText,omitempty"` // it is binary or a submodule
	}
	// Patch is the change to one file between two commits. The patches of commit-ALL come first.
	Patch struct {
		Type  string       `json:"type"` // "patch"
		From  string       `json:"from"`
		To    string       `json:"to"`
		File  string       `json:"file"`
		Edits []patch.Edit `json:"edits"`
		// NoText means that the file is binary or a submodule, before or after this patch. So there are no edits.
		NoText bool `json:"noText,omitempty"`
		// After is the whole text after a patch without edits, because the later patches of the file build on it.
		// It is left out when that is not text either.
		After *string `json:"after,omitempty"`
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
	texts, err := repo.Texts(ctx)
	if err != nil {
		return err
	}
	defer texts.Close()

	sent := map[string]bool{}
	sendPatch := func(from, to string, f patch.File) error {
		if !sent[f.Name] {
			sent[f.Name] = true
			text, isText, err := texts.At(in.Base, f.Name)
			if err != nil {
				return err
			}
			if err := send(Text{"text", f.Name, text, !isText}); err != nil {
				return err
			}
		}
		p := Patch{Type: "patch", From: from, To: to, File: f.Name, Edits: f.Edits, NoText: f.NoText}
		if f.NoText && to != All { // nothing comes after ALL
			text, isText, err := texts.At(to, f.Name)
			if err != nil {
				return err
			}
			if isText {
				p.After = &text
			}
		}
		return send(p)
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
