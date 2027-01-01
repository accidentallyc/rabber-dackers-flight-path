package github

import (
	"context"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func TestGhGoesToTheHostOfTheRepository(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("the fake gh is a shell script")
	}
	bin := t.TempDir()
	fakeGh := `#!/bin/sh
if [ "$1" = browse ]; then echo https://git.corp.example/team/app; exit; fi
echo "$GH_REPO $* $(cat)" > "` + bin + `/asked"
echo '{"id":5}'
`
	if err := os.WriteFile(filepath.Join(bin, "gh"), []byte(fakeGh), 0o755); err != nil {
		t.Fatal(err)
	}
	t.Setenv("PATH", bin+":"+os.Getenv("PATH"))
	var answer struct{ ID int }
	if err := (Gh{t.TempDir()}).Call(context.Background(), "POST", "repos/{owner}/{repo}/pulls/7/reviews", map[string]string{"a": "b"}, &answer); err != nil || answer.ID != 5 {
		t.Fatalf("got %v, %v", answer, err)
	}
	asked, _ := os.ReadFile(filepath.Join(bin, "asked"))
	want := `git.corp.example/team/app api --hostname git.corp.example --method POST --input - repos/{owner}/{repo}/pulls/7/reviews {"a":"b"}`
	if got := strings.TrimSpace(string(asked)); got != want {
		t.Errorf("got\n%s\nwant\n%s", got, want)
	}
}
