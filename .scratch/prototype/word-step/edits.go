// Turns one changed part of a git diff into edits, in the shape from features/onion-diff.feature.
// A test, not the server. It gives the same edits as editsOf in onion-diff.html for every scenario in the feature file.
package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf16"
)

// Line and Col start at 1. End is included. The line break at the end of a line is one more col.
type Place struct {
	Line int `json:"line"`
	Col  int `json:"col"`
}

type Edit struct {
	Start  Place  `json:"start"`
	End    *Place `json:"end,omitempty"` // an addition selects nothing, so it has no end
	Remove string `json:"remove"`
	Add    string `json:"add"`
}

// change is an edit before its place is worked out. at is a byte offset in the old text.
type change struct {
	at          int
	remove, add string
}

// Words, spaces and line breaks are the units.
var units = regexp.MustCompile(`\n|[^\S\n]+|\S+`)

// Above this many cells the word table gets too big, so git compares the words instead.
const tableLimit = 4_000_000

// editsOf compares the old and new text of one changed part. firstLine is its line number in the old file.
func editsOf(from, to string, firstLine int) []Edit {
	var edits []Edit
	for _, c := range join(from, changesOf(from, to)) {
		if c.remove == "" && c.add == "" {
			continue
		}
		e := Edit{Start: placeOf(from, c.at, firstLine), Remove: c.remove, Add: c.add}
		if c.remove != "" {
			last := c.remove[:len(c.remove)-lastRuneLen(c.remove)]
			end := placeOf(from, c.at+len(last), firstLine)
			e.End = &end
		}
		edits = append(edits, e)
	}
	return edits
}

func lastRuneLen(s string) int {
	r := []rune(s)
	return len(string(r[len(r)-1]))
}

// placeOf counts cols the way JavaScript indexes a string (UTF-16), because the page uses them that way.
func placeOf(text string, offset, firstLine int) Place {
	head := text[:offset]
	line := head[strings.LastIndexByte(head, '\n')+1:]
	return Place{firstLine + strings.Count(head, "\n"), len(utf16.Encode([]rune(line))) + 1}
}

func changesOf(from, to string) []change {
	if from == "" || to == "" {
		return []change{{0, from, to}}
	}
	a, b := units.FindAllString(from, -1), units.FindAllString(to, -1)

	// Words that match at both ends stay out of the table.
	at := 0
	for len(a) > 0 && len(b) > 0 && a[0] == b[0] {
		at += len(a[0])
		a, b = a[1:], b[1:]
	}
	for len(a) > 0 && len(b) > 0 && a[len(a)-1] == b[len(b)-1] {
		a, b = a[:len(a)-1], b[:len(b)-1]
	}
	if len(a)*len(b) > tableLimit {
		return changesFromGit(a, b, at)
	}
	return changesFromTable(a, b, at)
}

// changesFromTable finds the cheapest way from a to b. Changing few words comes first, then making few edits.
func changesFromTable(a, b []string, at int) []change {
	const word = 1000
	const (
		keep = iota
		remove
		add
	)
	size := len(b) + 1
	// cost[open][i*size+j] is the price to finish from a[i], b[j]. open is 1 inside an edit.
	cost := [2][]int32{make([]int32, (len(a)+1)*size), make([]int32, (len(a)+1)*size)}
	best := func(i, j, open int) (step int, least int32) {
		start := int32(word + 1 - open)
		step, least = -1, 1<<30
		offer := func(s int, price int32) {
			if price < least {
				step, least = s, price
			}
		}
		if i < len(a) && j < len(b) && a[i] == b[j] {
			offer(keep, cost[0][(i+1)*size+j+1])
		}
		if i < len(a) {
			offer(remove, start+cost[1][(i+1)*size+j])
		}
		if j < len(b) {
			offer(add, start+cost[1][i*size+j+1])
		}
		return step, least
	}
	for i := len(a); i >= 0; i-- {
		for j := len(b); j >= 0; j-- {
			if i == len(a) && j == len(b) {
				continue
			}
			for open := range 2 {
				_, cost[open][i*size+j] = best(i, j, open)
			}
		}
	}

	var changes []change
	for i, j, open := 0, 0, 0; i < len(a) || j < len(b); {
		step, _ := best(i, j, open)
		if step == keep {
			open = 0
			at += len(a[i])
			i++
			j++
			continue
		}
		if open == 0 {
			changes = append(changes, change{at: at})
			open = 1
		}
		c := &changes[len(changes)-1]
		if step == remove {
			c.remove += a[i]
			at += len(a[i])
			i++
		} else {
			c.add += b[j]
			j++
		}
	}
	return changes
}

var hunk = regexp.MustCompile(`(?m)^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@`)

// changesFromGit lets git compare the words of a huge part, by giving it one word on each line.
func changesFromGit(a, b []string, at int) []change {
	dir, err := os.MkdirTemp("", "words")
	if err != nil {
		panic(err)
	}
	defer os.RemoveAll(dir)
	write := func(name string, words []string) string {
		var text strings.Builder
		for _, w := range words {
			if w == "\n" {
				w = "\x01"
			}
			text.WriteString(w + "\n")
		}
		path := filepath.Join(dir, name)
		if err := os.WriteFile(path, []byte(text.String()), 0o600); err != nil {
			panic(err)
		}
		return path
	}
	// git diff --no-index exits with 1 when the files differ, so its error is not a failure here.
	out, _ := exec.Command("git", "diff", "--no-index", "--no-color", "--no-ext-diff", "--text", "-U0", write("a", a), write("b", b)).Output()

	offsets := make([]int, len(a)+1)
	offsets[0] = at
	for i, w := range a {
		offsets[i+1] = offsets[i] + len(w)
	}
	var changes []change
	for _, m := range hunk.FindAllStringSubmatch(string(out), -1) {
		i, n := span(m[1], m[2])
		j, k := span(m[3], m[4])
		changes = append(changes, change{offsets[i], strings.Join(a[i:i+n], ""), strings.Join(b[j:j+k], "")})
	}
	return changes
}

// span reads "12,3" from a hunk header, and gives a start that counts from 0. No count means 1.
// With a count of 0, git names the line before, so the start is already right.
func span(line, count string) (start, n int) {
	start, _ = strconv.Atoi(line)
	n = 1
	if count != "" {
		n, _ = strconv.Atoi(count)
	}
	if n > 0 {
		start--
	}
	return start, n
}

// join merges changes that have only spaces or line breaks between them.
func join(from string, changes []change) []change {
	space := func(c byte) bool { return strings.IndexByte(" \t\r\n", c) >= 0 }
	var joined []change
	for _, c := range changes {
		if len(joined) == 0 {
			joined = append(joined, c)
			continue
		}
		last := &joined[len(joined)-1]
		between := from[last.at+len(last.remove) : c.at]
		if strings.TrimSpace(between) != "" {
			joined = append(joined, c)
			continue
		}
		last.remove += between + c.remove
		last.add += between + c.add
		// Joining must not turn a kept space into a deleted one.
		for r, a := last.remove, last.add; r != "" && a != "" && space(r[len(r)-1]) && r[len(r)-1] == a[len(a)-1]; r, a = last.remove, last.add {
			last.remove, last.add = r[:len(r)-1], a[:len(a)-1]
		}
		for r, a := last.remove, last.add; r != "" && a != "" && space(r[0]) && r[0] == a[0]; r, a = last.remove, last.add {
			last.remove, last.add = r[1:], a[1:]
			last.at++
		}
	}
	return joined
}
