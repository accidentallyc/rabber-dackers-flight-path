package git

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"strings"
	"time"
)

// This file is the only place that changes something in the repository: it gets the newest commits of one branch.
// It only ever moves a local branch forward. It never forces, merges, rebases, resets or stashes, whatever the user's
// own git settings say. So your work stays as it was when a pull isn't clean.

// ErrDiverged says that a branch can't simply move forward to what is on the remote. People see this text, next to
// the ones from git itself.
var ErrDiverged = errors.New("Not possible to fast-forward: your branch and the one on the remote both have new commits.")

// How long a remote can take. Otherwise one that never answers would keep the page waiting for ever.
const fetchLimit = 2 * time.Minute

// Fetch gets the newest commits of a remote branch, and nothing else.
func (r Repo) Fetch(ctx context.Context, b Branch) error {
	return r.fetch(ctx, source{remote: b.Remote, ref: "refs/heads/" + b.NameOnRemote, copy: b.Ref})
}

// Pull gets the newest commits of a local branch. A branch that isn't on a remote has nothing to pull, and that is fine.
func (r Repo) Pull(ctx context.Context, b Branch) error {
	from, err := r.sourceOf(ctx, b)
	if err != nil || from == nil {
		return err
	}
	if err := r.fetch(ctx, *from); err != nil {
		return err
	}
	out, err := r.output(ctx, "rev-list", "--left-right", "--count", b.Ref+"..."+from.copy, "--")
	if err != nil {
		return err
	}
	var mine, theirs int
	if _, err := fmt.Sscan(out, &mine, &theirs); err != nil {
		return fmt.Errorf("unexpected answer from git rev-list: %q", out)
	}
	// Only now, because you can have checked out another branch while the remote was answering.
	folder, err := r.checkedOutIn(ctx, b)
	if err != nil {
		return err
	}
	switch {
	case theirs == 0:
		return nil
	case mine > 0:
		return ErrDiverged
	case folder == "":
		// Without a "+", git refuses anything but moving forward. It also refuses when the branch was checked out by now.
		_, err = r.change(ctx, "fetch", "--no-write-fetch-head", "--no-tags", "--no-recurse-submodules", "--", ".", from.copy+":"+b.Ref)
	default:
		// The branch is checked out, here or in another worktree, so its files have to move along.
		_, err = Repo{folder}.change(ctx, "merge", "--ff-only", "--no-squash", "--no-autostash",
			"--no-overwrite-ignore", // otherwise a file like .env could be lost without a word
			"--end-of-options", from.copy)
	}
	return err // such as a file that you changed and didn't commit
}

// source is where a branch gets its commits from.
type source struct {
	remote string
	ref    string // the branch on the remote
	copy   string // the remote branch on this computer, like refs/remotes/origin/feature/one
}

// sourceOf finds where a local branch is pulled from. It is nil when that is nowhere.
//
// The branch with the same name on the remote comes first, because that is the one with the PR. Git itself would take
// the upstream, but for a branch that was made with `git checkout -b feature/one origin/master` that is the target.
func (r Repo) sourceOf(ctx context.Context, b Branch) (*source, error) {
	out, err := r.output(ctx, "for-each-ref", "--format=%(upstream)%00%(upstream:remotename)%00%(upstream:remoteref)", b.Ref)
	if err != nil {
		return nil, err
	}
	part := strings.Split(strings.TrimSuffix(out, "\n"), "\x00")
	if len(part) != 3 {
		return nil, fmt.Errorf("unexpected line from git for-each-ref: %q", out)
	}
	upstream := source{remote: part[1], ref: part[2], copy: part[0]}
	const thisRepo = "." // the upstream is another local branch
	if upstream.remote == thisRepo {
		upstream = source{}
	}
	sameName := source{remote: upstream.remote, ref: "refs/heads/" + b.Name}
	if sameName.remote == "" {
		sameName.remote = "origin"
	}
	sameName.copy = "refs/remotes/" + sameName.remote + "/" + b.Name
	if _, err := r.output(ctx, "rev-parse", "--verify", "--quiet", "--end-of-options", sameName.copy); err == nil {
		return &sameName, nil
	}
	if upstream.copy != "" {
		return &upstream, nil
	}
	return nil, nil
}

// checkedOutIn gives the folder that a local branch is checked out in, or "" when it isn't checked out.
func (r Repo) checkedOutIn(ctx context.Context, b Branch) (string, error) {
	out, err := r.output(ctx, "for-each-ref", "--format=%(HEAD)%(worktreepath)", b.Ref)
	if err != nil || out == "" {
		return "", err
	}
	if out[0] == '*' { // right here
		return r.Folder, nil
	}
	return strings.TrimSuffix(out[1:], "\n"), nil
}

// fetch updates the copy of one remote branch. The "+" is about that copy alone: it follows the remote, like any
// fetch, also after somebody rewrote the branch there.
func (r Repo) fetch(ctx context.Context, from source) error {
	ctx, stop := context.WithTimeoutCause(ctx, fetchLimit, errors.New("the remote takes too long to answer"))
	defer stop()
	_, err := r.change(ctx, "fetch", "--no-write-fetch-head", "--no-tags", "--no-prune", "--no-recurse-submodules", "--", from.remote, "+"+from.ref+":"+from.copy)
	if cause := context.Cause(ctx); cause != nil {
		return cause
	}
	return err
}

// change runs a git command that changes something.
func (r Repo) change(ctx context.Context, args ...string) (string, error) {
	// No hooks: a branch can bring its own, and reviewing code should never run it.
	cmd, problem := r.command(ctx, append([]string{"-c", "core.hooksPath=/dev/null"}, args...)...)
	// Nobody sees a question in the terminal while they look at the page. So it fails instead of waiting for an answer.
	cmd.Env = append(os.Environ(), "GIT_TERMINAL_PROMPT=0")
	if !r.hasOwnSSH(ctx) {
		cmd.Env = append(cmd.Env, "GIT_SSH_COMMAND=ssh -o BatchMode=yes")
	}
	// When it takes too long, git gets the chance to clean up its lock files.
	cmd.Cancel = func() error {
		if cmd.Process.Signal(os.Interrupt) == nil {
			return nil
		}
		return cmd.Process.Kill() // Windows can't interrupt
	}
	cmd.WaitDelay = 5 * time.Second
	out, err := cmd.Output()
	return string(out), explain(err, problem)
}

// hasOwnSSH says if the user chose how git uses ssh. Then that stays as it is.
func (r Repo) hasOwnSSH(ctx context.Context) bool {
	if os.Getenv("GIT_SSH_COMMAND") != "" || os.Getenv("GIT_SSH") != "" {
		return true
	}
	cmd, _ := r.command(ctx, "config", "--get", "core.sshCommand")
	var missing *exec.ExitError
	return !errors.As(cmd.Run(), &missing)
}
