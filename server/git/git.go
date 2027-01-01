// Package git runs the git commands. It never fetches, commits or changes anything in the repository.
package git

import (
	"bufio"
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"os/exec"
	"slices"
	"strconv"
	"strings"

	"flightpath/patch"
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
	Hash    string `json:"hash"`  // the full one. A tag can have the name of a short one, and git then picks the tag
	Short   string `json:"short"` // only to show
	Message string `json:"message"`
}

// Range is the commits of a PR, oldest first, and the commit they started from.
type Range struct {
	Base, Tip string
	Commits   []Commit
}

// Open finds the repository that folder is in.
func Open(ctx context.Context, folder string) (Repo, error) {
	out, err := Repo{folder}.output(ctx, "rev-parse", "--show-toplevel")
	return Repo{strings.TrimSpace(out)}, err
}

// BranchesStub lists the branches that were pulled.
//
// Stub for H2: Papa still has to decide which branches the list shows. Until then it has one row for each name, and
// your own copy of a branch comes before the one from a remote. So when your own copy is out of date, that is what you see.
func (r Repo) BranchesStub(ctx context.Context) ([]Branch, error) {
	// refs/heads is listed before refs/remotes, so your own copy is always seen first.
	out, err := r.output(ctx, "for-each-ref", "--format=%(refname)%00%(symref)", "refs/heads", "refs/remotes")
	if err != nil {
		return nil, err
	}
	branches := []Branch{}
	seen := map[string]bool{}
	for _, line := range strings.Split(strings.TrimSpace(out), "\n") {
		ref, pointsTo, _ := strings.Cut(line, "\x00")
		if ref == "" || pointsTo != "" { // origin/HEAD only points to another branch
			continue
		}
		name, own := strings.CutPrefix(ref, "refs/heads/")
		if !own {
			_, name, _ = strings.Cut(strings.TrimPrefix(ref, "refs/remotes/"), "/")
		}
		if name == "" || seen[name] {
			continue
		}
		seen[name] = true
		branches = append(branches, Branch{name, ref})
	}
	slices.SortFunc(branches, func(a, b Branch) int { return strings.Compare(a.Name, b.Name) })
	return branches, nil
}

// Range finds the commits that are on branch and not on target.
//
// The base is where the branch started (H1), even when target has newer commits.
// Only the branch's own line of commits counts, so a merge is one commit with everything that it brought in.
func (r Repo) Range(ctx context.Context, target, branch string) (Range, error) {
	out, err := r.output(ctx, "rev-parse", "--verify", "--end-of-options", branch+"^{commit}")
	if err != nil {
		return Range{}, err
	}
	in := Range{Tip: strings.TrimSpace(out), Commits: []Commit{}}
	out, err = r.output(ctx, "log", "--first-parent", "--reverse", "--no-show-signature", "--no-color",
		"--format=%H%x00%h%x00%P%x00%s", "--end-of-options", in.Tip, "^"+target, "--")
	if err != nil {
		return Range{}, err
	}
	for _, line := range strings.Split(strings.TrimSpace(out), "\n") {
		if line == "" {
			continue
		}
		part := strings.SplitN(line, "\x00", 4)
		if len(part) != 4 {
			return Range{}, fmt.Errorf("unexpected line from git log: %q", line)
		}
		if in.Base == "" {
			if in.Base, _, _ = strings.Cut(part[2], " "); in.Base == "" { // the first commit ever starts from nothing
				if in.Base, err = r.emptyTree(ctx); err != nil {
					return Range{}, err
				}
			}
		}
		in.Commits = append(in.Commits, Commit{part[0], part[1], part[3]})
	}
	if in.Base == "" { // no commits of its own
		in.Base = in.Tip
	}
	return in, nil
}

// HasCommit says if there is a commit with this full hash. Anything else is refused, such as a short hash or a name.
func (r Repo) HasCommit(ctx context.Context, hash string) bool {
	isFull := len(hash) == 40 || len(hash) == 64 // SHA-1 or SHA-256
	if !isFull || strings.Trim(hash, "0123456789abcdef") != "" {
		return false
	}
	_, err := r.output(ctx, "cat-file", "-e", hash+"^{commit}")
	return err == nil
}

// HasBase says if a range can start from this full hash: a commit, or the empty tree when it starts from nothing.
func (r Repo) HasBase(ctx context.Context, hash string) bool {
	empty, err := r.emptyTree(ctx)
	return (err == nil && hash == empty) || r.HasCommit(ctx, hash)
}

func (r Repo) emptyTree(ctx context.Context) (string, error) {
	out, err := r.output(ctx, "hash-object", "-t", "tree", "--stdin")
	return strings.TrimSpace(out), err
}

// How a diff has to look for patch.Read, whatever the user's own git settings are.
// Changed parts up to 3 lines apart come as one, so changes with only empty lines between them can join.
var diffArgs = []string{"-p", "-U0", "--inter-hunk-context=3", "--no-color", "--no-ext-diff", "--no-textconv", "--no-renames",
	"--submodule=short", "--src-prefix=a/", "--dst-prefix=b/"}

// DiffAll streams the diff of the whole range, squashed into one. With files, it only has those.
func (r Repo) DiffAll(ctx context.Context, in Range, read func(io.Reader) error, files ...string) error {
	args := append([]string{"diff"}, diffArgs...)
	return r.diff(ctx, read, append(append(args, in.Base, in.Tip, "--"), files...)...)
}

// DiffEach streams the diff of every commit in the range, one after another. Each starts with patch.CommitMark.
// With files, it only has those, and only the commits that changed them.
func (r Repo) DiffEach(ctx context.Context, in Range, read func(io.Reader) error, files ...string) error {
	args := append([]string{"log", "--first-parent", "-m", "--reverse", "--no-show-signature", "--no-notes", "--format=" + mark + "%H"}, diffArgs...)
	args = append(args, in.Tip)
	empty, err := r.emptyTree(ctx)
	if err != nil {
		return err
	}
	if in.Base != empty { // then every commit up to the first one ever is part of it
		args = append(args, "^"+in.Base)
	}
	return r.diff(ctx, read, append(append(args, "--"), files...)...)
}

// diff always shows the code, whatever .gitattributes says (F2a). Otherwise a branch could hide its own changes from
// the reviewer, and a review would depend on what is checked out. So git reads the attributes from an empty tree.
// A file name is only ever a name, also when it has a * in it.
func (r Repo) diff(ctx context.Context, read func(io.Reader) error, args ...string) error {
	empty, err := r.emptyTree(ctx)
	if err != nil {
		return err
	}
	err = r.stream(ctx, read, append([]string{"--literal-pathspecs", "--attr-source=" + empty}, args...)...)
	if err != nil && strings.Contains(err.Error(), "unknown option: --attr-source") {
		return errors.New("git is too old, version 2.41 or newer is needed")
	}
	return err
}

// mark is patch.CommitMark as git writes it in a format.
var mark = fmt.Sprintf("%%x%02x", patch.CommitMark[0])

// command always gives the same output, whatever the user's own git settings are.
func (r Repo) command(ctx context.Context, args ...string) (*exec.Cmd, *bytes.Buffer) {
	settings := []string{"-C", r.Folder, "-c", "core.quotePath=false", "-c", "diff.suppressBlankEmpty=false", "-c", "log.showRoot=true"}
	cmd := exec.CommandContext(ctx, "git", append(settings, args...)...)
	problem := &bytes.Buffer{}
	cmd.Stderr = problem
	return cmd, problem
}

func (r Repo) output(ctx context.Context, args ...string) (string, error) {
	cmd, problem := r.command(ctx, args...)
	out, err := cmd.Output()
	return string(out), explain(err, problem)
}

// stream reads the output while git is still writing it. Git stops when read fails.
func (r Repo) stream(ctx context.Context, read func(io.Reader) error, args ...string) error {
	ctx, stop := context.WithCancel(ctx)
	defer stop()
	cmd, problem := r.command(ctx, args...)
	out, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	if err := cmd.Start(); err != nil {
		return explain(err, problem)
	}
	if err := read(out); err != nil {
		stop()
		cmd.Wait()
		return err
	}
	return explain(cmd.Wait(), problem)
}

func explain(err error, problem *bytes.Buffer) error {
	if errors.Is(err, exec.ErrNotFound) {
		return errors.New("git is not installed")
	}
	if said := strings.TrimSpace(problem.String()); err != nil && said != "" {
		return errors.New(said)
	}
	return err
}

// Texts reads files as they were at any commit, with one git command that stays open.
type Texts struct {
	cmd *exec.Cmd
	in  io.WriteCloser
	out *bufio.Reader
}

// Texts starts reading files. Close it when done.
func (r Repo) Texts(ctx context.Context) (*Texts, error) {
	cmd, _ := r.command(ctx, "cat-file", "--batch", "-z")
	in, err := cmd.StdinPipe()
	if err != nil {
		return nil, err
	}
	out, err := cmd.StdoutPipe()
	if err != nil {
		return nil, err
	}
	return &Texts{cmd, in, bufio.NewReaderSize(out, binaryCheck)}, cmd.Start()
}

// Git calls a file binary when there is a zero byte this close to its start.
const binaryCheck = 8000

// At gives the text of a file at a commit. It is empty when the commit doesn't have the file.
// isText is false for a binary file or a submodule.
func (t *Texts) At(commit, name string) (text string, isText bool, err error) {
	asked := commit + ":" + name
	if _, err := io.WriteString(t.in, asked+"\x00"); err != nil { // a zero byte, because a name can have a line break in it
		return "", false, err
	}
	head, err := t.out.ReadString('\n') // "<hash> blob <size>", "<name> missing", or "<hash> submodule"
	if err != nil {
		return "", false, err
	}
	// Git repeats what was asked when it is missing, so then the answer has the line breaks of the name in it.
	for head != asked && strings.HasPrefix(asked, head) {
		more, err := t.out.ReadString('\n')
		if err != nil {
			return "", false, err
		}
		head += more
	}
	if head == asked+" missing\n" {
		return "", true, nil
	}
	if strings.HasSuffix(head, " submodule\n") {
		return "", false, nil
	}
	size, err := strconv.Atoi(strings.TrimSpace(head[strings.LastIndexByte(head, ' ')+1:]))
	if err != nil {
		return "", false, fmt.Errorf("unexpected answer from git cat-file: %q", head)
	}
	start, err := t.out.Peek(min(size, binaryCheck))
	if err != nil {
		return "", false, err
	}
	if bytes.IndexByte(start, 0) >= 0 {
		_, err = io.CopyN(io.Discard, t.out, int64(size)+1)
		return "", false, err
	}
	whole := make([]byte, size+1) // git adds a line break
	_, err = io.ReadFull(t.out, whole)
	return string(whole[:size]), true, err
}

// Close stops reading.
func (t *Texts) Close() error {
	t.in.Close()
	return t.cmd.Wait()
}
