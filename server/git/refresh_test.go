package git

import (
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

// places are a remote, a colleague who pushes to it, and your own clone.
type places struct {
	t                     *testing.T
	remote, theirs, yours string
}

func (p places) git(folder string, args ...string) string {
	p.t.Helper()
	all := append([]string{"-C", folder, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false"}, args...)
	out, err := exec.Command("git", all...).CombinedOutput()
	if err != nil {
		p.t.Fatalf("%v: %s", args, out)
	}
	return strings.TrimSpace(string(out))
}

func (p places) commit(folder, file, text string) {
	p.t.Helper()
	if err := os.WriteFile(filepath.Join(folder, file), []byte(text), 0o600); err != nil {
		p.t.Fatal(err)
	}
	p.git(folder, "add", file)
	p.git(folder, "commit", "-qm", text)
}

// push puts a new commit on a branch of the remote.
func (p places) push(branch, file, text string) {
	p.t.Helper()
	p.git(p.theirs, "checkout", "-q", branch)
	p.commit(p.theirs, file, text)
	p.git(p.theirs, "push", "-q", "origin", branch)
}

// somewhere has feature/one everywhere, and master is checked out in your clone.
func somewhere(t *testing.T) places {
	t.Helper()
	dir := t.TempDir()
	p := places{t, filepath.Join(dir, "remote"), filepath.Join(dir, "theirs"), filepath.Join(dir, "yours")}
	p.git(dir, "init", "-q", "--bare", "-b", "master", "remote")
	p.git(dir, "init", "-q", "-b", "master", "theirs")
	p.git(p.theirs, "remote", "add", "origin", p.remote)
	p.commit(p.theirs, "a.txt", "base")
	p.git(p.theirs, "checkout", "-qb", "feature/one")
	p.commit(p.theirs, "a.txt", "one")
	p.git(p.theirs, "push", "-q", "origin", "master", "feature/one")
	p.git(dir, "clone", "-q", "remote", "yours")
	p.git(p.yours, "branch", "-q", "feature/one", "origin/feature/one")
	return p
}

func (p places) branch(name string) Branch {
	p.t.Helper()
	list, err := Repo{p.yours}.Branches(context.Background())
	if err != nil {
		p.t.Fatal(err)
	}
	for _, b := range list {
		if b.Name == name {
			return b
		}
	}
	p.t.Fatalf("no branch %s in %v", name, list)
	return Branch{}
}

func (p places) pull(name string) error {
	p.t.Helper()
	return Repo{p.yours}.Pull(context.Background(), p.branch(name))
}

func (p places) same(name, other string) {
	p.t.Helper()
	if got, want := p.git(p.yours, "log", "-1", "--format=%s", name), p.git(p.yours, "log", "-1", "--format=%s", other); got != want {
		p.t.Errorf("%s is at %q, want %q", name, got, want)
	}
}

func TestFetchGetsOnlyThatBranch(t *testing.T) {
	p := somewhere(t)
	p.push("feature/one", "a.txt", "newer")
	p.push("master", "b.txt", "not asked for")
	p.git(p.theirs, "tag", "v1", "feature/one")
	p.git(p.theirs, "push", "-q", "origin", "v1")
	if err := (Repo{p.yours}).Fetch(context.Background(), p.branch("origin/feature/one")); err != nil {
		t.Fatal(err)
	}
	if got := p.git(p.yours, "log", "-1", "--format=%s", "origin/feature/one"); got != "newer" {
		t.Errorf("origin/feature/one is at %q", got)
	}
	if got := p.git(p.yours, "log", "-1", "--format=%s", "feature/one"); got != "one" {
		t.Errorf("the local branch moved to %q", got)
	}
	if got := p.git(p.yours, "log", "-1", "--format=%s", "origin/master"); got != "base" {
		t.Errorf("origin/master moved to %q", got)
	}
	if got := p.git(p.yours, "tag"); got != "" {
		t.Errorf("got the tags %q", got)
	}
}

func TestFetchFollowsARewrittenBranch(t *testing.T) {
	p := somewhere(t)
	p.git(p.theirs, "checkout", "-q", "feature/one")
	p.git(p.theirs, "commit", "-q", "--amend", "-m", "rewritten")
	p.git(p.theirs, "push", "-qf", "origin", "feature/one")
	if err := (Repo{p.yours}).Fetch(context.Background(), p.branch("origin/feature/one")); err != nil {
		t.Fatal(err)
	}
	if got := p.git(p.yours, "log", "-1", "--format=%s", "origin/feature/one"); got != "rewritten" {
		t.Errorf("origin/feature/one is at %q", got)
	}
	if err := p.pull("feature/one"); !errors.Is(err, ErrDiverged) {
		t.Errorf("pulling it into the local branch gave %v", err)
	}
}

func TestFetchSaysWhatWentWrong(t *testing.T) {
	p := somewhere(t)
	p.git(p.theirs, "push", "-q", "origin", ":feature/one")
	if err := (Repo{p.yours}).Fetch(context.Background(), p.branch("origin/feature/one")); err == nil {
		t.Error("no error for a branch that is gone")
	}
}

func TestPullMovesABranchForward(t *testing.T) {
	for where, prepare := range map[string]func(p places) (worktree string){
		"not checked out": func(p places) string { return "" },
		"checked out": func(p places) string {
			p.git(p.yours, "checkout", "-q", "feature/one")
			return p.yours
		},
		"in another worktree": func(p places) string {
			p.git(p.yours, "worktree", "add", "-q", "../other", "feature/one")
			return filepath.Join(p.yours, "../other")
		},
		"without an upstream": func(p places) string {
			p.git(p.yours, "branch", "-q", "--unset-upstream", "feature/one")
			return ""
		},
		"made from a local branch": func(p places) string {
			p.git(p.yours, "branch", "-q", "-u", "master", "feature/one")
			return ""
		},
	} {
		t.Run(where, func(t *testing.T) {
			t.Parallel()
			p := somewhere(t)
			worktree := prepare(p)
			p.push("feature/one", "a.txt", "newer")
			if err := p.pull("feature/one"); err != nil {
				t.Fatal(err)
			}
			p.same("feature/one", "origin/feature/one")
			if got := p.git(p.yours, "log", "-1", "--format=%s", "feature/one"); got != "newer" {
				t.Errorf("feature/one is at %q", got)
			}
			if worktree == "" {
				return
			}
			if got, _ := os.ReadFile(filepath.Join(worktree, "a.txt")); string(got) != "newer" {
				t.Errorf("the file on disk has %q", got)
			}
			if got := p.git(worktree, "status", "--short"); got != "" {
				t.Errorf("the worktree has changes: %s", got)
			}
		})
	}
}

func TestTheUpstreamComesBeforeTheSameName(t *testing.T) {
	p := somewhere(t)
	p.git(p.yours, "branch", "-q", "--no-track", "feature/new", "origin/master")
	p.git(p.theirs, "push", "-q", "origin", "feature/one:feature/new")
	p.git(p.yours, "fetch", "-q")
	p.git(p.yours, "branch", "-q", "-u", "origin/master", "feature/new")
	p.push("master", "b.txt", "newer master")
	if err := p.pull("feature/new"); err != nil {
		t.Fatal(err)
	}
	if got := p.git(p.yours, "log", "-1", "--format=%s", "feature/new"); got != "newer master" {
		t.Errorf("feature/new is at %q", got)
	}
}

func TestPullFromAnUpstreamWithAnotherName(t *testing.T) {
	p := somewhere(t)
	p.git(p.yours, "remote", "rename", "origin", "my/fork")
	p.git(p.yours, "branch", "-q", "mine", "my/fork/feature/one")
	p.push("feature/one", "a.txt", "newer")
	if err := p.pull("mine"); err != nil {
		t.Fatal(err)
	}
	p.same("mine", "my/fork/feature/one")
	if got := p.git(p.yours, "log", "-1", "--format=%s", "mine"); got != "newer" {
		t.Errorf("mine is at %q", got)
	}
}

func TestNothingToPullIsFine(t *testing.T) {
	p := somewhere(t)
	p.git(p.yours, "branch", "-q", "--no-track", "only/mine", "master")
	if err := p.pull("only/mine"); err != nil {
		t.Errorf("a branch that is not on a remote: %v", err)
	}
	p.git(p.yours, "checkout", "-q", "feature/one")
	p.commit(p.yours, "mine.txt", "not pushed yet")
	if err := p.pull("feature/one"); err != nil {
		t.Errorf("a branch that is only ahead: %v", err)
	}
	if got := p.git(p.yours, "log", "-1", "--format=%s", "feature/one"); got != "not pushed yet" {
		t.Errorf("feature/one is at %q", got)
	}
}

// Whatever the user's own settings are, nothing of theirs is merged, rebased or stashed.
func TestAPullThatIsNotCleanChangesNothing(t *testing.T) {
	for what, prepare := range map[string]func(p places){
		"commits of your own": func(p places) { p.commit(p.yours, "mine.txt", "mine") },
		"commits of your own, not checked out": func(p places) {
			p.commit(p.yours, "mine.txt", "mine")
			p.git(p.yours, "checkout", "-q", "master")
		},
		"a changed file": func(p places) {
			os.WriteFile(filepath.Join(p.yours, "a.txt"), []byte("half done"), 0o600)
		},
		"no answer from the remote": func(p places) { p.git(p.yours, "remote", "set-url", "origin", "/nowhere") },
	} {
		t.Run(what, func(t *testing.T) {
			t.Parallel()
			p := somewhere(t)
			for _, setting := range []string{"pull.rebase", "rebase.autoStash", "merge.autoStash", "fetch.recurseSubmodules"} {
				p.git(p.yours, "config", setting, "true")
			}
			p.git(p.yours, "config", "branch.feature/one.mergeOptions", "--no-ff --squash")
			p.git(p.yours, "checkout", "-q", "feature/one")
			prepare(p)
			p.push("feature/one", "a.txt", "newer")
			state := func() string {
				file, _ := os.ReadFile(filepath.Join(p.yours, "a.txt"))
				return string(file) + "\n" + p.git(p.yours, "rev-parse", "HEAD", "feature/one") + p.git(p.yours, "status") + p.git(p.yours, "stash", "list")
			}
			// The status also counts how far behind the branch is, and that may change.
			p.git(p.yours, "config", "status.aheadBehind", "false")
			p.git(p.yours, "branch", "-q", "--unset-upstream", "feature/one")
			before := state()
			if err := p.pull("feature/one"); err == nil {
				t.Error("no error")
			}
			if after := state(); after != before {
				t.Errorf("before:\n%s\nafter:\n%s", before, after)
			}
			if _, err := os.Stat(filepath.Join(p.yours, ".git/index.lock")); err == nil {
				t.Error("a lock file was left behind")
			}
		})
	}
}

func TestPullRunsNoHooks(t *testing.T) {
	p := somewhere(t)
	p.git(p.yours, "checkout", "-q", "feature/one")
	p.git(p.yours, "config", "core.hooksPath", "hooks")
	p.git(p.theirs, "checkout", "-q", "feature/one")
	os.Mkdir(filepath.Join(p.theirs, "hooks"), 0o700)
	p.commit(p.theirs, "hooks/post-merge", "#!/bin/sh\ntouch ran\n")
	p.git(p.theirs, "update-index", "--chmod=+x", "hooks/post-merge")
	p.git(p.theirs, "commit", "-qm", "executable")
	p.git(p.theirs, "push", "-q", "origin", "feature/one")
	if err := p.pull("feature/one"); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(p.yours, "ran")); err == nil {
		t.Error("the hook of the branch ran")
	}
}

func TestPullLeavesTheBranchThatYouSwitchedToAlone(t *testing.T) {
	p := somewhere(t)
	p.git(p.yours, "checkout", "-q", "feature/one")
	p.push("feature/one", "a.txt", "newer")
	// The remote answers only after you checked out master.
	slow := filepath.Join(t.TempDir(), "slow")
	os.WriteFile(slow, []byte("#!/bin/sh\nenv -u GIT_DIR git -C '"+p.yours+"' checkout -q master\nexec git-upload-pack \"$@\"\n"), 0o700)
	p.git(p.yours, "config", "remote.origin.uploadpack", slow)
	if err := p.pull("feature/one"); err != nil {
		t.Fatal(err)
	}
	if got := p.git(p.yours, "branch", "--show-current"); got != "master" {
		t.Fatalf("%s is checked out, so this tests nothing", got)
	}
	if got := p.git(p.yours, "log", "-1", "--format=%s", "master"); got != "base" {
		t.Errorf("master moved to %q", got)
	}
	if got := p.git(p.yours, "log", "-1", "--format=%s", "feature/one"); got != "newer" {
		t.Errorf("feature/one is at %q", got)
	}
}

func TestPullKeepsIgnoredFiles(t *testing.T) {
	p := somewhere(t)
	p.git(p.yours, "checkout", "-q", "feature/one")
	env := filepath.Join(p.yours, ".env")
	os.WriteFile(filepath.Join(p.yours, ".git/info/exclude"), []byte(".env\n"), 0o600)
	os.WriteFile(env, []byte("mine"), 0o600)
	p.push("feature/one", ".env", "theirs")
	if err := p.pull("feature/one"); err == nil || !strings.Contains(err.Error(), ".env") {
		t.Errorf("got %v, want the error of git", err)
	}
	if got, _ := os.ReadFile(env); string(got) != "mine" {
		t.Errorf(".env has %q", got)
	}
}
