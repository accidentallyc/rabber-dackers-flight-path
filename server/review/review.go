// Package review puts together everything the review pane needs to play a PR.
package review

import (
	"context"
	"fmt"
	"io"
	"net/url"
	"strings"
	"unicode/utf8"

	"flightpath/git"
	"flightpath/patch"
)

// The names of the two ends of a PR, from features/onion-diff.feature.
const (
	Base = "commit-BASE"
	All  = "commit-ALL"
)

// The events of a review, in the order that they are sent. They say what changed, but not the content: the page only
// asks for that while a diff panel is on screen. The page can show ALL before the changes of each commit arrive.
type (
	// Commits comes first.
	Commits struct {
		Type    string       `json:"type"` // "commits"
		Base    string       `json:"base"` // the hash that commit-BASE stands for
		Commits []git.Commit `json:"commits"`
	}
	// File comes before the first change of that file.
	File struct {
		Type   string `json:"type"` // "file"
		File   string `json:"file"`
		Query  string `json:"query"`            // the exact name, ready for the address that asks for the content
		NoText bool   `json:"noText,omitempty"` // at commit-BASE it is binary or a submodule
	}
	// Change says that a file changed between two commits. The changes of commit-ALL come first.
	Change struct {
		Type string `json:"type"` // "change"
		From string `json:"from"`
		To   string `json:"to"`
		File string `json:"file"`
		// NoText means that the file is binary or a submodule, before or after this change. So there are no edits.
		NoText bool `json:"noText,omitempty"`
		// IsTextAfter is for a change without edits: the file is text again after it.
		IsTextAfter bool `json:"isTextAfter,omitempty"`
	}
	// Done comes last.
	Done struct {
		Type string `json:"type"` // "done"
	}
)

// The events of the content of one file, in the order that they are sent. Done comes last here too.
type (
	// Text is the file at commit-BASE.
	Text struct {
		Type string `json:"type"` // "text"
		Text string `json:"text"`
	}
	// Patch has the edits of one Change.
	Patch struct {
		Type   string       `json:"type"` // "patch"
		To     string       `json:"to"`
		Edits  []patch.Edit `json:"edits"`
		NoText bool         `json:"noText,omitempty"`
		// After is the whole text after a patch without edits, because the later patches of the file build on it.
		// It is left out when that is not text either.
		After *string `json:"after,omitempty"`
	}
)

// Stream sends the review of branch against target, one event at a time.
func Stream(ctx context.Context, repo git.Repo, target, branch string, send func(event any) error) error {
	in, err := repo.Range(ctx, target, branch)
	if err != nil {
		return err
	}
	if err := send(Commits{"commits", in.Base, in.Commits}); err != nil {
		return err
	}
	texts, err := repo.Texts(ctx)
	if err != nil {
		return err
	}
	defer texts.Close()

	names := map[string]string{} // the exact name of each file, by how it is shown
	sendChange := func(from, to string, f patch.File) error {
		shown := readable(f.Name)
		if exact, known := names[shown]; known && exact != f.Name {
			// The page would show one of them as the other, and a change must never go missing without a word.
			return fmt.Errorf("two files have a name that looks like %s", shown)
		} else if !known {
			names[shown] = f.Name
			_, isText, err := texts.At(in.Base, f.Name)
			if err != nil {
				return err
			}
			if err := send(File{"file", shown, url.QueryEscape(f.Name), !isText}); err != nil {
				return err
			}
		}
		c := Change{Type: "change", From: from, To: to, File: shown, NoText: f.NoText}
		if f.NoText && to != All { // nothing comes after ALL
			if _, c.IsTextAfter, err = texts.At(to, f.Name); err != nil {
				return err
			}
		}
		return send(c)
	}

	// ALL first, because a branch opens on ALL.
	err = repo.DiffAll(ctx, in, func(diff io.Reader) error {
		return patch.ReadNames(diff, func(f patch.File) error { return sendChange(Base, All, f) })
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
		return patch.ReadNames(diff, func(f patch.File) error { return sendChange(before[f.Commit], f.Commit, f) })
	})
	if err != nil {
		return err
	}
	return send(Done{"done"})
}

// readable writes the odd bytes of a name that isn't UTF-8 as \xe9. JSON would turn all of them into the same sign.
func readable(name string) string {
	if utf8.ValidString(name) {
		return name
	}
	var out strings.Builder
	for len(name) > 0 {
		c, size := utf8.DecodeRuneInString(name)
		if c == utf8.RuneError && size == 1 {
			fmt.Fprintf(&out, `\x%02x`, name[0])
		} else {
			out.WriteString(name[:size])
		}
		name = name[size:]
	}
	return out.String()
}

// Content sends what a diff panel needs to play one file: its text at base, and then its patches up to tip.
// That is either the one patch of ALL, or the patch of every commit that changed the file, because the markers need them all.
func Content(ctx context.Context, repo git.Repo, base, tip, file string, onAll bool, send func(event any) error) error {
	in := git.Range{Base: base, Tip: tip}
	texts, err := repo.Texts(ctx)
	if err != nil {
		return err
	}
	defer texts.Close()
	text, _, err := texts.At(base, file)
	if err != nil {
		return err
	}
	if err := send(Text{"text", text}); err != nil {
		return err
	}
	sendPatch := func(to string, f patch.File) error {
		if f.Name != file { // git also gives what is in a folder with this name, when that took the place of the file
			return nil
		}
		p := Patch{Type: "patch", To: to, Edits: f.Edits, NoText: f.NoText}
		if f.NoText && to != All {
			after, isText, err := texts.At(to, file)
			if err != nil {
				return err
			}
			if isText {
				p.After = &after
			}
		}
		return send(p)
	}
	if onAll {
		err = repo.DiffAll(ctx, in, func(diff io.Reader) error {
			return patch.Read(diff, func(f patch.File) error { return sendPatch(All, f) })
		}, file)
	} else {
		err = repo.DiffEach(ctx, in, func(diff io.Reader) error {
			return patch.Read(diff, func(f patch.File) error { return sendPatch(f.Commit, f) })
		}, file)
	}
	if err != nil {
		return err
	}
	return send(Done{"done"})
}
