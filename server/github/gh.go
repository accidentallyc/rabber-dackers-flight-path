package github

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/url"
	"os"
	"os/exec"
	"strings"
	"time"
)

// Gh calls GitHub with the gh command line tool, so it uses the account that you are signed in with there.
type Gh struct{ Folder string }

const patience = 30 * time.Second // for one call

// Call runs "gh api". The comment goes in through stdin, so nothing that someone wrote ends up in the command itself.
func (g Gh) Call(ctx context.Context, method, path string, body, answer any) error {
	ctx, stop := context.WithTimeout(ctx, patience)
	defer stop()
	host, repo, err := g.repository(ctx)
	if err != nil {
		return err
	}
	// "gh api" goes to github.com unless it is told otherwise, even when the repository is on the GitHub of a company.
	args := []string{"api", "--hostname", host, "--method", method}
	var in bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&in).Encode(body); err != nil {
			return err
		}
		args = append(args, "--input", "-")
	}
	out, err := g.run(ctx, &in, "GH_REPO="+host+"/"+repo, append(args, path)...) // gh fills in {owner} and {repo} from GH_REPO
	if err != nil || answer == nil {
		return err
	}
	return json.Unmarshal(out, answer)
}

// repository asks gh which repository the folder belongs to, such as "github.com" and "me/app". It is asked each time,
// so a comment never goes to where the folder belonged before.
func (g Gh) repository(ctx context.Context) (host, repo string, err error) {
	out, err := g.run(ctx, nil, "", "browse", "--no-browser") // it prints the address of the repository
	if err != nil {
		return "", "", err
	}
	address, err := url.Parse(strings.TrimSpace(string(out)))
	if err != nil || address.Host == "" || strings.Count(address.Path, "/") != 2 {
		return "", "", fmt.Errorf("gh does not say which repository this is, only %q", out)
	}
	return address.Host, strings.TrimPrefix(address.Path, "/"), nil
}

func (g Gh) run(ctx context.Context, in io.Reader, setting string, args ...string) ([]byte, error) {
	var out, problem bytes.Buffer
	cmd := exec.CommandContext(ctx, "gh", args...)
	cmd.Dir = g.Folder
	cmd.Env = append(os.Environ(), "GH_PROMPT_DISABLED=1", "NO_COLOR=1")
	if setting != "" {
		cmd.Env = append(cmd.Env, setting)
	}
	cmd.Stdin, cmd.Stdout, cmd.Stderr = in, &out, &problem
	err := cmd.Run()
	switch {
	case errors.Is(err, exec.ErrNotFound):
		return nil, errors.New("gh is not installed, get it from https://cli.github.com")
	case ctx.Err() != nil:
		return nil, fmt.Errorf("GitHub gave no answer within %v, so look on GitHub if it arrived", patience)
	case err != nil:
		return nil, explain(err, out.Bytes(), problem.String())
	}
	return out.Bytes(), nil
}

// explain uses the words of GitHub. They are in the answer, and gh itself only says something like "Validation Failed".
func explain(err error, answer []byte, problem string) error {
	var said struct {
		Errors []json.RawMessage `json:"errors"`
	}
	json.Unmarshal(answer, &said) // it stays empty when this is not an answer from GitHub
	var words []string
	for _, one := range said.Errors { // each is a text, or an object with a message
		var text string
		var object struct {
			Field   string `json:"field"`
			Message string `json:"message"`
		}
		if json.Unmarshal(one, &text) == nil {
			words = append(words, text)
		} else if json.Unmarshal(one, &object) == nil && object.Message != "" {
			// The message can leave out what it is about, such as "could not be resolved" for pull_request_review_thread.line.
			field := object.Field[strings.LastIndexByte(object.Field, '.')+1:]
			if !strings.HasPrefix(object.Message, field) {
				object.Message = field + " " + object.Message
			}
			words = append(words, object.Message)
		}
	}
	if len(words) > 0 {
		return errors.New(strings.Join(words, ", "))
	}
	if problem = strings.TrimPrefix(strings.TrimSpace(problem), "gh: "); problem != "" {
		return errors.New(problem)
	}
	return err
}
