package patch

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"testing"
)

func TestRemoveLeftovers(t *testing.T) {
	dir := t.TempDir()
	t.Setenv("TMPDIR", dir) // macOS and Linux
	t.Setenv("TMP", dir)    // Windows
	stopped := exec.Command("git", "--version")
	if err := stopped.Run(); err != nil {
		t.Fatal(err)
	}
	used, err := makeTemp() // of this process, so it is running
	if err != nil {
		t.Fatal(err)
	}
	want := []string{filepath.Base(used), "flight-path-notes", "other"}
	leftover := fmt.Sprintf("flight-path-%d-123", stopped.Process.Pid)
	for _, name := range append(want[1:], leftover) {
		if err := os.Mkdir(filepath.Join(dir, name), 0o700); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(filepath.Join(dir, leftover, "a"), []byte("words"), 0o600); err != nil {
		t.Fatal(err)
	}
	RemoveLeftovers()
	entries, _ := os.ReadDir(dir)
	var got []string
	for _, e := range entries {
		got = append(got, e.Name())
	}
	slices.Sort(want)
	if !slices.Equal(got, want) {
		t.Errorf("got %q, want %q", got, want)
	}
}
