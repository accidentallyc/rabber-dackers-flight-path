// Streams the patches of a git diff as JSON, one file on each line, as soon as each file is ready.
//
//	go run . <repo> diff <base> <head>
package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"os/exec"
	"strings"
	"time"
)

type Patch struct {
	File  string `json:"file"`
	Edits []Edit `json:"edits"`
}

func main() {
	if len(os.Args) < 4 {
		fmt.Fprintln(os.Stderr, "usage: go run . <repo> diff <base> <head>")
		os.Exit(2)
	}
	start := time.Now()
	args := append([]string{"-C", os.Args[1], "-c", "core.quotePath=false"}, os.Args[2:]...)
	// Changed parts up to 3 lines apart come as one, so changes with only empty lines between them can join.
	args = append(args, "-U0", "--inter-hunk-context=3", "--no-color", "--no-ext-diff", "--no-renames")
	git := exec.Command("git", args...)
	git.Stderr = os.Stderr
	out, err := git.StdoutPipe()
	if err != nil {
		panic(err)
	}
	if err := git.Start(); err != nil {
		panic(err)
	}
	enc := json.NewEncoder(os.Stdout)
	enc.SetEscapeHTML(false)
	files, first := 0, time.Duration(0)
	readPatches(out, func(p Patch) {
		enc.Encode(p)
		if files++; files == 1 {
			first = time.Since(start)
		}
	})
	if err := git.Wait(); err != nil {
		fmt.Fprintln(os.Stderr, "git:", err)
		os.Exit(1)
	}
	fmt.Fprintf(os.Stderr, "%d files, first after %d ms, all after %d ms\n", files, first.Milliseconds(), time.Since(start).Milliseconds())
}

// readPatches reads a git diff while git is still writing it. Files without text changes, such as images, are skipped.
func readPatches(diff io.Reader, emit func(Patch)) {
	in := bufio.NewReaderSize(diff, 1<<16)
	var patch *Patch
	var from, to strings.Builder
	line, left, right := 0, 0, 0 // where the changed part starts, and how many old and new lines are still to come
	last := byte(0)

	endPart := func() {
		if patch != nil && from.Len()+to.Len() > 0 {
			patch.Edits = append(patch.Edits, editsOf(from.String(), to.String(), line)...)
		}
		from.Reset()
		to.Reset()
	}
	endFile := func() {
		endPart()
		if patch != nil {
			emit(*patch)
		}
		patch = nil
	}
	dropLineBreak := func(b *strings.Builder) {
		s := strings.TrimSuffix(b.String(), "\n")
		b.Reset()
		b.WriteString(s)
	}
	for {
		l, err := in.ReadString('\n')
		if l == "" && err != nil {
			break
		}
		switch {
		case l[0] == '\\': // "\ No newline at end of file" is about the line before it
			if last != '+' {
				dropLineBreak(&from)
			}
			if last != '-' {
				dropLineBreak(&to)
			}
		case left > 0 || right > 0:
			last = l[0]
			if last != '+' {
				from.WriteString(l[1:])
				left--
			}
			if last != '-' {
				to.WriteString(l[1:])
				right--
			}
		case strings.HasPrefix(l, "diff --git"):
			endFile()
		case strings.HasPrefix(l, "--- "):
			patch = &Patch{File: name(l, "a/")}
		case strings.HasPrefix(l, "+++ "):
			if n := name(l, "b/"); n != "/dev/null" {
				patch.File = n
			}
		case strings.HasPrefix(l, "@@"):
			endPart()
			m := hunk.FindStringSubmatch(l)
			line, left = span(m[1], m[2])
			line++
			_, right = span(m[3], m[4])
		}
	}
	endFile()
}

// name reads the file from a "--- a/x" or "+++ b/x" line. Git adds a tab after names with spaces.
func name(l, prefix string) string {
	return strings.TrimPrefix(strings.TrimRight(l[4:], "\t\r\n"), prefix)
}
