// Package session keeps what you are doing on a branch, so that it is still there after the server restarts.
//
// It is outside of the repository, in flight-path/sessions in the folder where your system keeps settings:
//
//	sessions/<the repository>/<a branch>/<one item>.json
//
// Every pin, hidden file and staged comment is a file of its own. So two open pages, or two servers, on the same branch
// never undo what the other one saved, and a sent comment is really gone.
package session

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

// Store has the review sessions of one repository.
type Store struct{ Folder string }

// For finds the store of the repository in this folder. A copy of it in another folder has its own.
func For(repoFolder string) (Store, error) {
	settings, err := os.UserConfigDir()
	if err != nil {
		return Store{}, err
	}
	name := filepath.Base(repoFolder) + "-" + nameOf(repoFolder) // the first part is for people
	return Store{filepath.Join(settings, "flight-path", "sessions", name)}, nil
}

// nameOf turns any text into a file name. Branches can have names that a folder can't have, or that only differ in case.
func nameOf(text string) string {
	sum := sha256.Sum256([]byte(text))
	return hex.EncodeToString(sum[:12])
}

const (
	ending = ".json"
	// A sent comment leaves an empty file with this ending, so that a page or server that still shows it can't send it again.
	sentEnding = ".sent"
)

func (s Store) branch(ref string) string { return filepath.Join(s.Folder, nameOf(ref)) }

func (s Store) path(ref, id string) string { return filepath.Join(s.branch(ref), nameOf(id)+ending) }

// Items gives everything that was saved for a branch, in no special order.
// A file that is broken is an error, because leaving it out could hide a staged comment without a word.
func (s Store) Items(ref string) ([]json.RawMessage, error) {
	items := []json.RawMessage{}
	files, err := os.ReadDir(s.branch(ref))
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return nil, err
	}
	for _, f := range files {
		if filepath.Ext(f.Name()) != ending { // one that is still being written
			continue
		}
		path := filepath.Join(s.branch(ref), f.Name())
		if exists(strings.TrimSuffix(path, ending) + sentEnding) { // it could not be removed after sending
			continue
		}
		item, err := os.ReadFile(path)
		if errors.Is(err, fs.ErrNotExist) { // removed just now
			continue
		}
		if err != nil {
			return nil, err
		}
		if !json.Valid(item) {
			return nil, fmt.Errorf("the saved review session has a broken file, repair or delete it: %s", path)
		}
		items = append(items, item)
	}
	return items, nil
}

// Put saves one item of a branch. It takes the place of the one with the same id.
func (s Store) Put(ref, id string, item json.RawMessage) error {
	if err := os.MkdirAll(s.branch(ref), 0o700); err != nil { // only for you, because comments can be about private code
		return err
	}
	// Written next to it first, so a file is never half there.
	draft, err := os.CreateTemp(s.branch(ref), "draft-*")
	if err != nil {
		return err
	}
	_, err = draft.Write(item)
	err = errors.Join(err, draft.Sync(), draft.Close())
	if err == nil {
		err = os.Rename(draft.Name(), s.path(ref, id))
	}
	if err != nil {
		os.Remove(draft.Name())
	}
	return err
}

// Remove forgets one item of a branch. It is fine when it isn't there.
func (s Store) Remove(ref, id string) error {
	if err := os.Remove(s.path(ref, id)); !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	return nil
}

// MarkSent removes a comment that is on GitHub, and remembers only that it was sent.
func (s Store) MarkSent(ref, id string) error {
	err := os.MkdirAll(s.branch(ref), 0o700)
	if err == nil {
		err = os.WriteFile(s.sentPath(ref, id), nil, 0o600)
	}
	return errors.Join(err, s.Remove(ref, id))
}

// WasSent says if MarkSent was called for this comment, by any server.
func (s Store) WasSent(ref, id string) bool { return exists(s.sentPath(ref, id)) }

func (s Store) sentPath(ref, id string) string {
	return filepath.Join(s.branch(ref), nameOf(id)+sentEnding)
}

func exists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}
