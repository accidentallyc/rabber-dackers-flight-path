package github

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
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
	args := []string{"api", "--method", method}
	var in, out, problem bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&in).Encode(body); err != nil {
			return err
		}
		args = append(args, "--input", "-")
	}
	cmd := exec.CommandContext(ctx, "gh", append(args, path)...)
	cmd.Dir = g.Folder // gh fills in {owner} and {repo} from here
	cmd.Env = append(os.Environ(), "GH_PROMPT_DISABLED=1", "NO_COLOR=1")
	cmd.Stdin, cmd.Stdout, cmd.Stderr = &in, &out, &problem
	err := cmd.Run()
	switch {
	case errors.Is(err, exec.ErrNotFound):
		return errors.New("gh is not installed, get it from https://cli.github.com")
	case ctx.Err() != nil:
		return fmt.Errorf("GitHub gave no answer within %v, so look on GitHub if it arrived", patience)
	case err != nil:
		return explain(err, out.Bytes(), problem.String())
	case answer == nil:
		return nil
	}
	return json.Unmarshal(out.Bytes(), answer)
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
