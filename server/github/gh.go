package github

import (
	"context"
	"errors"
)

// Gh calls GitHub with the gh command line tool, so it uses the account that you are signed in with there.
type Gh struct{ Folder string }

// Call runs "gh api".
func (g Gh) Call(ctx context.Context, method, path string, body, answer any) error {
	/* run gh in the folder of the repository, so it knows the owner and the name */
	/* explain what went wrong, in the words of GitHub */
	return errors.New("not built yet")
}
