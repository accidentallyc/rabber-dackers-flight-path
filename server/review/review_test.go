package review

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"flightpath/git"
)

// repo makes a git repository from steps: "branch x", "checkout x", "merge x", or "write file=text" which also commits.
func repo(t *testing.T, steps ...string) git.Repo {
	t.Helper()
	dir := t.TempDir()
	run := func(args ...string) {
		out, err := exec.Command("git", append([]string{"-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.autocrlf=false"}, args...)...).CombinedOutput()
		if err != nil {
			t.Fatalf("%v: %s", args, out)
		}
	}
	run("init", "-q", "-b", "master")
	for _, step := range steps {
		do, what, _ := strings.Cut(step, " ")
		switch do {
		case "write":
			name, text, _ := strings.Cut(what, "=")
			if err := os.WriteFile(filepath.Join(dir, name), []byte(text), 0o644); err != nil {
				t.Fatal(err)
			}
			run("add", "-A")
			run("commit", "-qm", what)
		case "delete":
			run("rm", "-q", what)
			run("commit", "-qm", step)
		case "merge":
			run("merge", "-q", "--no-ff", "-m", step, what)
		case "branch":
			run("checkout", "-qb", what)
		default:
			run(do, "-q", what)
		}
	}
	return git.Repo{Folder: dir}
}

// events gives every event of the review of feature against master, as short lines.
func events(t *testing.T, r git.Repo) string {
	t.Helper()
	var lines []string
	names := map[string]string{Base: Base, All: All}
	err := Stream(context.Background(), r, "refs/heads/master", "refs/heads/feature", func(event any) error {
		switch e := event.(type) {
		case Commits:
			for _, c := range e.Commits {
				names[c.Hash] = c.Message
				lines = append(lines, "commit "+c.Message)
			}
		case Text:
			lines = append(lines, "text "+e.File+"="+e.Text)
		case Patch:
			var edits []string
			for _, x := range e.Edits {
				edits = append(edits, x.Remove+">"+x.Add)
			}
			if e.NoText {
				edits = append(edits, "no text")
			}
			lines = append(lines, "patch "+names[e.From]+".."+names[e.To]+" "+e.File+" "+strings.Join(edits, ","))
		case Done:
			lines = append(lines, "done")
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	return strings.ReplaceAll(strings.Join(lines, "\n"), "\n\n", "\n")
}

func check(t *testing.T, r git.Repo, want ...string) {
	t.Helper()
	if got := events(t, r); got != strings.Join(want, "\n") {
		t.Errorf("got:\n%s\n\nwant:\n%s", got, strings.Join(want, "\n"))
	}
}

func TestMasterMovedOn(t *testing.T) {
	t.Parallel()
	r := repo(t, "write a=1", "branch feature", "write a=2", "write b=new", "checkout master", "write list=x")
	check(t, r,
		"commit a=2", "commit b=new",
		"text a=1", "patch commit-BASE..commit-ALL a 1>2",
		"text b=", "patch commit-BASE..commit-ALL b >new",
		"patch commit-BASE..a=2 a 1>2", "patch a=2..b=new b >new", "done")
}

func TestAFileThatOnlyChangedOnTheWay(t *testing.T) {
	t.Parallel()
	r := repo(t, "write a=1", "branch feature", "write b=x", "delete b", "delete a")
	check(t, r,
		"commit b=x", "commit delete b", "commit delete a",
		"text a=1", "patch commit-BASE..commit-ALL a 1>",
		"text b=", "patch commit-BASE..b=x b >x", "patch b=x..delete b b x>", "patch delete b..delete a a 1>", "done")
}

func TestMasterMergedIntoTheBranch(t *testing.T) {
	t.Parallel()
	r := repo(t, "write a=1", "branch feature", "write a=2", "checkout master", "write m=3", "checkout feature", "merge master", "write a=4")
	check(t, r,
		"commit a=2", "commit merge master", "commit a=4",
		"text a=1", "patch commit-BASE..commit-ALL a 1>4",
		"text m=", "patch commit-BASE..commit-ALL m >3",
		"patch commit-BASE..a=2 a 1>2", "patch a=2..merge master m >3", "patch merge master..a=4 a 2>4", "done")
}

func TestNoCommitsOfItsOwn(t *testing.T) {
	t.Parallel()
	check(t, repo(t, "write a=1", "branch feature", "checkout master", "write b=2"), "done")
}

func TestABranchWithItsOwnFirstCommit(t *testing.T) {
	t.Parallel()
	r := repo(t, "write a=1", "checkout --orphan=feature", "write b=2")
	check(t, r, "commit b=2",
		"text a=", "patch commit-BASE..commit-ALL a >1", "text b=", "patch commit-BASE..commit-ALL b >2",
		"patch commit-BASE..b=2 a >1", "patch commit-BASE..b=2 b >2", "done")
}

// Plays every commit of this repository, and compares each text with what git has.
func TestThisRepository(t *testing.T) {
	t.Parallel()
	r, err := git.Open(context.Background(), "../..")
	if err != nil {
		t.Skip("not in a git repository")
	}
	list, _ := r.BranchesStub(context.Background())
	refs := map[string]string{}
	for _, b := range list {
		refs[b.Name] = b.Ref
	}
	if refs["master"] == "" || refs["feature/prototype"] == "" {
		t.Skip("the branches are not here")
	}
	texts, patches := map[string]string{}, 0
	var after *git.Text // the files after one commit. The patches of a commit come together, so it opens once for each
	commit := ""
	err = Stream(context.Background(), r, refs["master"], refs["feature/prototype"], func(event any) error {
		switch e := event.(type) {
		case Text:
			texts[e.File] = e.Text
		case Patch:
			if e.To == All {
				return nil
			}
			patches++
			texts[e.File] = play(texts[e.File], e)
			if e.To != commit {
				commit = e.To
				if after != nil {
					after.Close()
				}
				if after, err = r.TextAt(context.Background(), commit); err != nil {
					return err
				}
			}
			if want, err := after.File(e.File); err != nil || texts[e.File] != want {
				t.Errorf("%s at %s is wrong", e.File, e.To)
			}
		}
		return nil
	})
	if err != nil || patches == 0 {
		t.Fatal(patches, err)
	}
	t.Log(patches, "patches give the right text")
}

// play applies a patch by its text only. Cols are tested in the patch package.
func play(text string, p Patch) string {
	lines := strings.SplitAfter(text, "\n")
	var out strings.Builder
	line, rest := 0, ""
	next := func() { rest = lines[line]; line++ }
	next()
	for _, e := range p.Edits {
		for line < e.Start.Line {
			out.WriteString(rest)
			next()
		}
		used := len(lines[line-1]) - len(rest)
		skip := byteOf(lines[line-1], e.Start.Col) - used
		out.WriteString(rest[:skip] + e.Add)
		rest = rest[skip:]
		for gone := e.Remove; gone != ""; {
			n := min(len(gone), len(rest))
			gone, rest = gone[n:], rest[n:]
			if rest == "" && line < len(lines) && gone != "" {
				next()
			}
		}
	}
	out.WriteString(rest)
	for ; line < len(lines); line++ {
		out.WriteString(lines[line])
	}
	return out.String()
}

func byteOf(line string, col int) int {
	at := 1
	for i, c := range line {
		if at >= col {
			return i
		}
		if at++; c > 0xffff {
			at++
		}
	}
	return len(line)
}
