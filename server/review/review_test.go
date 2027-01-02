package review

import (
	"context"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"flightpath/git"
)

// repo makes a git repository from steps: "branch x", "checkout x", "merge x", or "write file=text" which also commits.
// "index file=text" does the same without making the file, for names that not every system can have.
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
			if err := os.MkdirAll(filepath.Dir(filepath.Join(dir, name)), 0o755); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(filepath.Join(dir, name), []byte(text), 0o644); err != nil {
				t.Fatal(err)
			}
			run("add", "-A")
			run("commit", "-qm", strings.ReplaceAll(what, "\x00", "0"))
		case "index":
			name, text, _ := strings.Cut(what, "=")
			save := exec.Command("git", "-C", dir, "hash-object", "-w", "--stdin")
			save.Stdin = strings.NewReader(text)
			blob, err := save.Output()
			if err != nil {
				t.Fatal(err)
			}
			run("update-index", "--add", "--cacheinfo", "100644,"+strings.TrimSpace(string(blob))+","+name)
			run("commit", "-qm", text)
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

// contentOf gives the text at commit-BASE and every patch of a file, by the hash that it goes to.
func contentOf(t *testing.T, r git.Repo, base, tip, file string) (text string, patches map[string]Patch) {
	t.Helper()
	patches = map[string]Patch{}
	for _, onAll := range []bool{true, false} {
		done := false
		err := Content(context.Background(), r, base, tip, file, onAll, func(event any) error {
			switch e := event.(type) {
			case Text:
				text = e.Text
			case Patch:
				if (e.To == All) != onAll {
					t.Errorf("%s: the patch to %s is in the wrong content", file, e.To)
				}
				patches[e.To] = e
			case Done:
				done = true
			}
			return nil
		})
		if err != nil || !done {
			t.Fatal(file, done, err)
		}
	}
	return text, patches
}

// events gives every event of the review of feature against master, as short lines. The content is filled in where its
// file or change is, and every patch has to have a change.
func events(t *testing.T, r git.Repo) string {
	t.Helper()
	var lines []string
	names := map[string]string{Base: Base, All: All}
	var base, tip string
	patches := map[string]map[string]Patch{}
	err := Stream(context.Background(), r, "refs/heads/master", "refs/heads/feature", func(event any) error {
		switch e := event.(type) {
		case Commits:
			base = e.Base
			for _, c := range e.Commits {
				names[c.Hash], tip = c.Message, c.Hash
				lines = append(lines, "commit "+c.Message)
			}
		case File:
			var text string
			exact, err := url.QueryUnescape(e.Query)
			if err != nil {
				t.Error(err)
			}
			text, patches[e.File] = contentOf(t, r, base, tip, exact)
			lines = append(lines, "text "+e.File+"="+text)
		case Change:
			p, found := patches[e.File][e.To]
			if !found || p.NoText != e.NoText || (p.After != nil) != e.IsTextAfter {
				t.Errorf("the change of %s to %s does not fit its patch: %v %v", e.File, names[e.To], e, p)
			}
			delete(patches[e.File], e.To)
			var edits []string
			for _, x := range p.Edits {
				edits = append(edits, x.Remove+">"+x.Add)
			}
			if p.NoText {
				edits = append(edits, "no text")
			}
			if p.After != nil {
				edits = append(edits, "after="+*p.After)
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
	for file, left := range patches {
		if len(left) > 0 {
			t.Errorf("%s has patches without a change: %v", file, left)
		}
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

func TestAFileThatIsBinaryForOneCommit(t *testing.T) {
	t.Parallel()
	r := repo(t, "write a=1", "branch feature", "write a=\x00", "write a=2", "write a=3")
	check(t, r,
		"commit a=0", "commit a=2", "commit a=3",
		"text a=1", "patch commit-BASE..commit-ALL a 1>3",
		"patch commit-BASE..a=0 a no text", "patch a=0..a=2 a no text,after=2", "patch a=2..a=3 a 2>3", "done")
}

func TestAFileThatEndsBinary(t *testing.T) {
	t.Parallel()
	r := repo(t, "write a=1", "branch feature", "write a=2", "write a=\x00")
	check(t, r,
		"commit a=2", "commit a=0",
		"text a=1", "patch commit-BASE..commit-ALL a no text",
		"patch commit-BASE..a=2 a 1>2", "patch a=2..a=0 a no text", "done")
}

func TestALineBreakInAFileName(t *testing.T) {
	t.Parallel()
	r := repo(t, "write old\nname=1", "branch feature", "write old\nname=2", "write new\nna\nme=3", "write z=4")
	check(t, r,
		"commit old name=2", "commit new na me=3", "commit z=4",
		"text new\nna\nme=", "patch commit-BASE..commit-ALL new\nna\nme >3",
		"text old\nname=1", "patch commit-BASE..commit-ALL old\nname 1>2",
		"text z=", "patch commit-BASE..commit-ALL z >4",
		"patch commit-BASE..old name=2 old\nname 1>2", "patch old name=2..new na me=3 new\nna\nme >3",
		"patch new na me=3..z=4 z >4", "done")
}

func TestANameThatIsNotUTF8StillShowsItsCode(t *testing.T) {
	t.Parallel()
	check(t, repo(t, "write a=1", "branch feature", "index caf\xe9=2", "index caf\xe8=3"),
		"commit 2", "commit 3",
		`text caf\xe8=`, `patch commit-BASE..commit-ALL caf\xe8 >3`, `text caf\xe9=`, `patch commit-BASE..commit-ALL caf\xe9 >2`,
		`patch commit-BASE..2 caf\xe9 >2`, `patch 2..3 caf\xe8 >3`, "done")
}

func TestTwoNamesThatLookTheSameAreRefused(t *testing.T) {
	t.Parallel()
	r := repo(t, "write a=1", "branch feature", "index caf\xe9=2", `index caf\xe9=3`)
	err := Stream(context.Background(), r, "refs/heads/master", "refs/heads/feature", func(any) error { return nil })
	if err == nil || !strings.Contains(err.Error(), `looks like caf\xe9`) {
		t.Error(err)
	}
}

func TestAFolderTakesThePlaceOfAFile(t *testing.T) {
	t.Parallel()
	r := repo(t, "write a=1", "branch feature", "delete a", "write a/b=2")
	check(t, r,
		"commit delete a", "commit a/b=2",
		"text a=1", "patch commit-BASE..commit-ALL a 1>", "text a/b=", "patch commit-BASE..commit-ALL a/b >2",
		"patch commit-BASE..delete a a 1>", "patch delete a..a/b=2 a/b >2", "done")
}

// Without care, git reads a * in the name of a file as "any file".
func TestAStarInAFileNameIsOnlyAStar(t *testing.T) {
	t.Parallel()
	r := repo(t, "write ab=1", "branch feature", "write a*=2", "write ab=3")
	check(t, r,
		"commit a*=2", "commit ab=3",
		"text a*=", "patch commit-BASE..commit-ALL a* >2", "text ab=1", "patch commit-BASE..commit-ALL ab 1>3",
		"patch commit-BASE..a*=2 a* >2", "patch a*=2..ab=3 ab 1>3", "done")
}

// The branch is checked out here, because git reads .gitattributes from the files that are checked out.
func TestGitattributesCanNotHideAFile(t *testing.T) {
	t.Parallel()
	r := repo(t, "write a=1", "branch feature", "write .gitattributes=* -diff", "write a=2")
	check(t, r,
		"commit .gitattributes=* -diff", "commit a=2",
		"text .gitattributes=", "patch commit-BASE..commit-ALL .gitattributes >* -diff",
		"text a=1", "patch commit-BASE..commit-ALL a 1>2",
		"patch commit-BASE...gitattributes=* -diff .gitattributes >* -diff",
		"patch .gitattributes=* -diff..a=2 a 1>2", "done")
}

// Plays every commit of this repository, and compares each text with what git has.
func TestThisRepository(t *testing.T) {
	t.Parallel()
	r, err := git.Open(context.Background(), "../..")
	if err != nil {
		t.Skip("not in a git repository")
	}
	list, _ := r.Branches(context.Background())
	refs := map[string]string{}
	for _, b := range list {
		if refs[b.NameOnRemote] == "" { // your own copy comes first
			refs[b.NameOnRemote] = b.Ref
		}
	}
	if refs["master"] == "" || refs["feature/prototype"] == "" {
		t.Skip("the branches are not here")
	}
	patches, base := 0, ""
	files := map[string]bool{}
	tip := ""
	after, err := r.Texts(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	defer after.Close()
	err = Stream(context.Background(), r, refs["master"], refs["feature/prototype"], func(event any) error {
		switch e := event.(type) {
		case Commits:
			base, tip = e.Base, e.Commits[len(e.Commits)-1].Hash
		case File:
			files[e.File] = true
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	for file := range files {
		text := ""
		err := Content(context.Background(), r, base, tip, file, false, func(event any) error {
			switch e := event.(type) {
			case Text:
				text = e.Text
			case Patch:
				patches++
				text = play(text, e)
				if want, _, err := after.At(e.To, file); err != nil || text != want {
					t.Errorf("%s at %s is wrong", file, e.To)
				}
			}
			return nil
		})
		if err != nil {
			t.Fatal(err)
		}
	}
	if patches == 0 {
		t.Fatal("no patches")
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
