// Package patch turns a git diff into patches, in the shape from features/onion-diff.feature.
package patch

import (
	"bufio"
	"fmt"
	"io"
	"strconv"
	"strings"
)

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
// The diff needs -U0, or only a few lines of context, and --no-renames.
func Read(diff io.Reader, emit func(File) error) error {
	return read(diff, reader{emit: emit})
}

// ReadNames reads the same diff, but leaves the edits out. So it doesn't compare any words, which takes the most time.
func ReadNames(diff io.Reader, emit func(File) error) error {
	return read(diff, reader{emit: emit, namesOnly: true})
}

func read(diff io.Reader, r reader) error {
	in := bufio.NewReaderSize(diff, 1<<16)
	for {
		line, err := in.ReadString('\n')
		if line != "" {
			if err := r.line(line); err != nil {
				return err
			}
		}
		if err == io.EOF {
			return r.endFile()
		}
		if err != nil {
			return err
		}
	}
}

// reader remembers where in the diff it is.
type reader struct {
	emit      func(File) error
	namesOnly bool
	commit    string
	file      *File

	// The changed part that is being read: its text on both sides, and the line where it starts.
	from, to strings.Builder
	start    int
	// How many old and new lines of it are still to come.
	left, right int
	// What the line before this one started with: '-', '+' or ' '.
	last byte
}

func (r *reader) line(l string) error {
	switch {
	case l[0] == '\\': // "\ No newline at end of file" is about the line before it
		if r.last != '+' {
			dropLineBreak(&r.from)
		}
		if r.last != '-' {
			dropLineBreak(&r.to)
		}
	case r.left > 0 || r.right > 0:
		r.last = l[0]
		if r.last != '+' {
			r.from.WriteString(l[1:])
			r.left--
		}
		if r.last != '-' {
			r.to.WriteString(l[1:])
			r.right--
		}
	case strings.HasPrefix(l, CommitMark):
		if err := r.endFile(); err != nil {
			return err
		}
		r.commit = strings.TrimSpace(l[len(CommitMark):])
	case strings.HasPrefix(l, "diff --git "):
		if err := r.endFile(); err != nil {
			return err
		}
		name, err := nameOf(l)
		if err != nil {
			return err
		}
		r.file = &File{Commit: r.commit, Name: name, Edits: []Edit{}}
	case strings.HasPrefix(l, "@@ "):
		if err := r.endPart(); err != nil {
			return err
		}
		m := hunk.FindStringSubmatch(l)
		if m == nil {
			return fmt.Errorf("unexpected line in the diff: %q", l)
		}
		r.start, r.left = span(m[1], m[2])
		r.start++
		_, r.right = span(m[3], m[4])
	case strings.HasPrefix(l, "Binary files "), isSubmodule(l):
		if r.file != nil {
			r.file.NoText = true
		}
	}
	return nil
}

func (r *reader) endPart() error {
	defer r.from.Reset()
	defer r.to.Reset()
	if r.file == nil || r.file.NoText || r.namesOnly || r.from.Len()+r.to.Len() == 0 {
		return nil
	}
	edits, err := editsOf(r.from.String(), r.to.String(), r.start)
	r.file.Edits = append(r.file.Edits, edits...)
	return err
}

func (r *reader) endFile() error {
	if err := r.endPart(); err != nil || r.file == nil {
		return err
	}
	file := *r.file
	r.file = nil
	return r.emit(file)
}

func dropLineBreak(b *strings.Builder) {
	s := strings.TrimSuffix(b.String(), "\n")
	b.Reset()
	b.WriteString(s)
}

// isSubmodule reads the mode, such as "new file mode 160000" or "index 123..456 160000".
func isSubmodule(l string) bool {
	return strings.HasSuffix(strings.TrimSpace(l), " 160000") &&
		(strings.HasPrefix(l, "index ") || strings.HasPrefix(l, "new file mode ") || strings.HasPrefix(l, "deleted file mode "))
}

// nameOf reads the file from a "diff --git a/x b/x" line. Without renames both names are the same, so each is half.
// This line is the only one that is there for every file, also for an empty or a binary one.
func nameOf(l string) (string, error) {
	names := strings.TrimSuffix(strings.TrimPrefix(l, "diff --git "), "\n")
	name := names[:len(names)/2]
	if strings.HasPrefix(name, `"`) { // git quotes a name with special characters in it
		var err error
		if name, err = strconv.Unquote(name); err != nil {
			return "", fmt.Errorf("unexpected file name in the diff: %q", l)
		}
	}
	return strings.TrimPrefix(name, "a/"), nil
}
