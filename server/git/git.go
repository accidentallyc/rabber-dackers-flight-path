// Package git runs the git commands. It only reads, and it never fetches.
package git

import (
	"context"
	"io"
)

// Repo is a git repository on this computer.
type Repo struct{ Folder string }

// Branch is one row of the branch list.
type Branch struct {
	Name string `json:"name"`
	Ref  string `json:"ref"`
}

// Commit is one commit of a PR.
type Commit struct {
	Hash    string `json:"hash"`
	Message string `json:"message"`
}

// Range is the commits of a PR, oldest first, and the commit they started from.
type Range struct {
	Base, Tip string
	Commits   []Commit
}

// Open finds the repository that folder is in.
func Open(ctx context.Context, folder string) (Repo, error) { return Repo{folder}, nil }

// BranchesStub lists the branches that were pulled.
func (r Repo) BranchesStub(ctx context.Context) ([]Branch, error) { return nil, nil }

// Range finds the commits that are on branch and not on target.
func (r Repo) Range(ctx context.Context, target, branch string) (Range, error) { return Range{}, nil }

// DiffAll streams the diff of the whole range, squashed into one.
func (r Repo) DiffAll(ctx context.Context, in Range, read func(io.Reader) error) error { return nil }

// DiffEach streams the diff of every commit in the range, one after another.
func (r Repo) DiffEach(ctx context.Context, in Range, read func(io.Reader) error) error { return nil }

// Text reads files as they were at one commit.
type Text struct{}

// TextAt starts reading files at a commit. Close it when done.
func (r Repo) TextAt(ctx context.Context, commit string) (*Text, error) { return &Text{}, nil }

// File gives the text of a file, or an empty text when the commit doesn't have it.
func (t *Text) File(name string) (string, error) { return "", nil }

// Close stops reading.
func (t *Text) Close() error { return nil }
