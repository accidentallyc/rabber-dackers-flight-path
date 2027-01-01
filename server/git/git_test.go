package git

import (
	"context"
	"os/exec"
	"reflect"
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
		{"symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/master"},
	} {
		if out, err := exec.Command("git", append([]string{"-C", dir}, args...)...).CombinedOutput(); err != nil {
			t.Fatalf("%v: %s", args, out)
		}
	}
	got, err := Repo{dir}.BranchesStub(context.Background())
	want := []Branch{
		{"feature/one", "refs/remotes/origin/feature/one"},
		{"master", "refs/heads/master"},
		{"mine/only", "refs/heads/mine/only"},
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
