// Package patch turns a git diff into patches, in the shape from features/onion-diff.feature.
package patch

import "io"

// Place is a spot in a file. Line and Col start at 1. The line break at the end of a line is one more col.
type Place struct {
	Line int `json:"line"`
	Col  int `json:"col"`
}

// Edit is one selection in the old file, and what replaces it. End is included.
type Edit struct {
	Start  Place  `json:"start"`
	End    *Place `json:"end,omitempty"` // an addition selects nothing, so it has no end
	Remove string `json:"remove"`
	Add    string `json:"add"`
}

// File is what a diff says about one file.
type File struct {
	Commit string // from the last line that CommitMark started, or empty
	Name   string
	Edits  []Edit
	NoText bool // a binary file or a submodule, so there are no edits to show
}

// CommitMark starts a line that names the commit that the files after it belong to.
const CommitMark = "\x00"

// Read reads a git diff while git is still writing it, and emits each file as soon as it is complete.
func Read(diff io.Reader, emit func(File) error) error {
	/* split the diff into files, and each file into changed parts */
	/* compare the words of each changed part */
	return nil
}
