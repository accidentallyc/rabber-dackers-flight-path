package session

import (
	"encoding/json"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"testing"
)

const one = "refs/heads/feature/one"

func (s Store) texts(t *testing.T, ref string) []string {
	t.Helper()
	items, err := s.Items(ref)
	if err != nil {
		t.Fatal(err)
	}
	var out []string
	for _, item := range items {
		out = append(out, string(item))
	}
	slices.Sort(out)
	return out
}

func TestItemsStay(t *testing.T) {
	folder := filepath.Join(t.TempDir(), "sessions")
	// Two stores, like two servers on the same repository.
	a, b := Store{folder}, Store{folder}
	if got := a.texts(t, one); got != nil {
		t.Errorf("a new branch has %v", got)
	}
	for _, err := range []error{a.Put(one, "x", []byte(`1`)), b.Put(one, "../y", []byte(`2`)), a.Put(one, "x", []byte(`3`)),
		a.Put("refs/heads/Feature/one", "x", []byte(`4`)), a.Remove(one, "never there")} {
		if err != nil {
			t.Fatal(err)
		}
	}
	if got := b.texts(t, one); !slices.Equal(got, []string{"2", "3"}) {
		t.Errorf("got %v", got)
	}
	if err := b.Remove(one, "x"); err != nil {
		t.Fatal(err)
	}
	if got := a.texts(t, one); !slices.Equal(got, []string{"2"}) {
		t.Errorf("after removing one: %v", got)
	}
}

func TestOnlyYouCanReadThem(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("Windows has no such permissions")
	}
	s := Store{filepath.Join(t.TempDir(), "sessions")}
	if err := s.Put(one, "x", []byte(`1`)); err != nil {
		t.Fatal(err)
	}
	filepath.Walk(s.Folder, func(path string, info os.FileInfo, err error) error {
		if err != nil || info.Mode().Perm()&0o077 != 0 {
			t.Errorf("%s has %v, %v", path, info.Mode(), err)
		}
		return nil
	})
}

func TestABrokenFileIsNamedAndNotLost(t *testing.T) {
	s := Store{t.TempDir()}
	s.Put(one, "x", json.RawMessage(`{"half`))
	os.WriteFile(filepath.Join(s.branch(one), "draft-1"), nil, 0o600) // a server that was stopped while it was writing
	if _, err := s.Items(one); err == nil || !strings.Contains(err.Error(), s.path(one, "x")) {
		t.Errorf("got %v", err)
	}
	if _, err := os.Stat(s.path(one, "x")); err != nil {
		t.Error(err)
	}
	if got := s.texts(t, "refs/heads/feature/two"); got != nil {
		t.Errorf("another branch has %v", got)
	}
}
