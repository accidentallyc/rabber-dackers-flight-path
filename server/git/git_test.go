package git

import (
	"context"
	"os/exec"
	"reflect"
	"strings"
	"testing"
)

func TestBranchList(t *testing.T) {
	dir := t.TempDir()
	for _, args := range [][]string{
		{"init", "-q", "-b", "master"},
		{"-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "x"},
		{"branch", "mine/only"},
		{"update-ref", "refs/remotes/origin/master", "HEAD"},
		{"update-ref", "refs/remotes/origin/feature/one", "HEAD"},
		{"remote", "add", "my/fork", "nowhere"},
		{"update-ref", "refs/remotes/my/fork/feature/one", "HEAD"},
		{"symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/master"},
	} {
		if out, err := exec.Command("git", append([]string{"-C", dir}, args...)...).CombinedOutput(); err != nil {
			t.Fatalf("%v: %s", args, out)
		}
	}
	got, err := Repo{dir}.Branches(context.Background())
	want := []Branch{
		{"master", "refs/heads/master", "", "master"},
		{"mine/only", "refs/heads/mine/only", "", "mine/only"},
		{"my/fork/feature/one", "refs/remotes/my/fork/feature/one", "my/fork", "feature/one"},
		{"origin/feature/one", "refs/remotes/origin/feature/one", "origin", "feature/one"},
		{"origin/master", "refs/remotes/origin/master", "origin", "master"},
	}
	if err != nil || !reflect.DeepEqual(got, want) {
		t.Errorf("got %v, %v", got, err)
	}
}

func TestNotARepository(t *testing.T) {
	if _, err := Open(context.Background(), t.TempDir()); err == nil {
		t.Error("no error")
	}
}

// Someone who can push tags could otherwise show other code, or move your comment to another commit.
func TestATagNamedLikeACommitIsNotUsed(t *testing.T) {
	dir := t.TempDir()
	run := func(args ...string) string {
		out, err := exec.Command("git", append([]string{"-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false"}, args...)...).CombinedOutput()
		if err != nil {
			t.Fatalf("%v: %s", args, out)
		}
		return strings.TrimSpace(string(out))
	}
	run("init", "-q", "-b", "master")
	run("commit", "-q", "--allow-empty", "-m", "decoy")
	run("checkout", "-q", "-b", "feature")
	run("commit", "-q", "--allow-empty", "-m", "real")
	real, short := run("rev-parse", "HEAD"), run("rev-parse", "--short", "HEAD")
	run("tag", short, "master")

	repo := Repo{dir}
	in, err := repo.Range(context.Background(), "refs/heads/master", "refs/heads/feature")
	if err != nil || len(in.Commits) != 1 || in.Commits[0].Hash != real {
		t.Errorf("got %v, %v, want %s", in.Commits, err, real)
	}
	if !repo.HasCommit(context.Background(), real) || repo.HasCommit(context.Background(), short) {
		t.Error("only the full hash should be a commit")
	}
}
