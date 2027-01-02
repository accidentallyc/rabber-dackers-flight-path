// Package github puts comments on the PR of a branch, as yourself.
package github

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"strings"
)

// API is the one spot that talks to GitHub. Gh is the only one for now, a GitHub App takes its place later.
//
// A path can have {owner} and {repo} in it, for the repository that is being reviewed.
type API interface {
	Call(ctx context.Context, method, path string, body, answer any) error
}

// Client puts comments on PRs.
type Client struct{ API API }

// Comment is one comment: on the whole PR, on a whole file, or on lines in it.
type Comment struct {
	Branch, Target string // names, without the remote
	Owner          string // of the repository that the branch was fetched from, if that is known
	Commit         string // the full hash of the commit it was written on
	OnAll          bool   // it was written on ALL, so Commit is the newest one
	OnPR           bool   // it is about the whole PR, so it has no commit, file or lines
	File           string
	// The lines of the file after Commit. Both are 0 for the whole file, and the same for one line.
	FirstLine, LastLine int
	Text                string
}

func (c Comment) onWholeFile() bool { return !c.OnPR && c.LastLine == 0 }

// inReview says if the comment goes out together with others, as one gh-review.
func (c Comment) inReview() bool { return c.OnAll && !c.OnPR }

// Single posts one comment on its own.
func (c Client) Single(ctx context.Context, comment Comment) error {
	pr, err := c.findPR(ctx, comment)
	if err != nil {
		return err
	}
	if comment.OnPR {
		return c.onPR(ctx, pr, comment.Text)
	}
	return c.single(ctx, pathOf(pr), comment)
}

// Flush posts every held comment, and reports on each one as soon as it is known. The index is its place in comments.
//
// Comments written on ALL go in one gh-review. Comments written on one commit go one by one, because a gh-review is
// always on one commit and each comment stays on the commit that it was written on. Comments on the whole PR go one by
// one too, because they are not part of a diff.
func (c Client) Flush(ctx context.Context, comments []Comment, report func(index int, problem error)) {
	type key struct{ owner, branch, target, commit string }
	onAll := map[key][]int{}
	for i, comment := range comments {
		if comment.inReview() {
			k := key{comment.Owner, comment.Branch, comment.Target, comment.Commit}
			onAll[k] = append(onAll[k], i)
		}
	}
	for i, comment := range comments {
		if !comment.inReview() {
			report(i, c.Single(ctx, comment))
			continue
		}
		k := key{comment.Owner, comment.Branch, comment.Target, comment.Commit}
		together := onAll[k]
		if together[0] != i { // it went along with the first one
			continue
		}
		group := make([]Comment, len(together))
		for at, index := range together {
			group[at] = comments[index]
		}
		err := c.review(ctx, group)
		for _, index := range together {
			report(index, err)
		}
	}
}

const pulls = "repos/{owner}/{repo}/pulls"

func pathOf(pr int) string { return fmt.Sprintf("%s/%d", pulls, pr) }

// findPR gives the number of the open PR of a branch. Flight Path itself only knows branches.
func (c Client) findPR(ctx context.Context, on Comment) (int, error) {
	branch, target := on.Branch, on.Target
	var open []struct {
		Number int `json:"number"`
		Base   struct {
			Ref string `json:"ref"`
		} `json:"base"`
		Head struct {
			User struct {
				Login string `json:"login"`
			} `json:"user"`
		} `json:"head"`
	}
	if err := c.API.Call(ctx, "GET", pulls+"?state=open&per_page=100&head={owner}:"+url.QueryEscape(branch), nil, &open); err != nil {
		return 0, err
	}
	// A branch of a fork can have the same name as one of the repository itself. Its comments must not go to that PR.
	if len(open) > 0 && on.Owner != "" && !strings.EqualFold(open[0].Head.User.Login, on.Owner) {
		return 0, fmt.Errorf("there is no open PR for %s of %s. A PR from a fork is not found", branch, on.Owner)
	}
	if len(open) == 0 {
		return 0, fmt.Errorf("there is no open PR for %s", branch)
	}
	for _, pr := range open {
		// A branch with one PR can be reviewed against any target. With more PRs, only the target tells them apart.
		if len(open) == 1 || pr.Base.Ref == target {
			return pr.Number, nil
		}
	}
	return 0, fmt.Errorf("%s has %d open PRs, and none of them goes to %s", branch, len(open), target)
}

// place is where a comment goes, the way that GitHub wants it.
type place struct {
	Path        string `json:"path"`
	Body        string `json:"body"`
	Line        int    `json:"line,omitempty"`
	Side        string `json:"side,omitempty"`
	StartLine   int    `json:"start_line,omitempty"`
	StartSide   string `json:"start_side,omitempty"`
	SubjectType string `json:"subject_type,omitempty"`
}

// after is the side of a diff with the new text. A diff panel only has line numbers for that side.
const after = "RIGHT"

func placeOf(c Comment) place {
	p := place{Path: c.File, Body: c.Text}
	if c.onWholeFile() {
		p.SubjectType = "file"
		return p
	}
	p.Line, p.Side = c.LastLine, after
	if c.FirstLine < c.LastLine { // GitHub refuses a start that is the same as the end
		p.StartLine, p.StartSide = c.FirstLine, after
	}
	return p
}

// onPR posts a comment in the conversation of a PR. GitHub counts every PR as an issue too, and this is a comment on an issue:
// https://docs.github.com/en/rest/issues/comments#create-an-issue-comment
func (c Client) onPR(ctx context.Context, pr int, text string) error {
	return c.API.Call(ctx, "POST", fmt.Sprintf("repos/{owner}/{repo}/issues/%d/comments", pr), map[string]string{"body": text}, nil)
}

func (c Client) single(ctx context.Context, pr string, comment Comment) error {
	return c.API.Call(ctx, "POST", pr+"/comments", struct {
		place
		Commit string `json:"commit_id"`
	}{placeOf(comment), comment.Commit}, nil)
}

type newReview struct {
	Commit   string  `json:"commit_id"`
	Event    string  `json:"event,omitempty"` // without it, GitHub keeps the gh-review open and shows it to nobody else
	Comments []place `json:"comments,omitempty"`
}

// review posts comments that were written on the same ALL as one gh-review. Either all of them arrive, or none.
func (c Client) review(ctx context.Context, comments []Comment) error {
	number, err := c.findPR(ctx, comments[0])
	if err != nil {
		return err
	}
	pr := pathOf(number)
	review := newReview{Commit: comments[0].Commit}
	var onFiles []Comment
	for _, comment := range comments {
		if comment.onWholeFile() {
			onFiles = append(onFiles, comment)
		} else {
			review.Comments = append(review.Comments, placeOf(comment))
		}
	}
	if len(onFiles) == 0 {
		review.Event = "COMMENT"
		return c.API.Call(ctx, "POST", pr+"/reviews", review, nil)
	}
	return c.reviewWithFiles(ctx, pr, review, onFiles)
}

// reviewWithFiles takes more steps, because GitHub has no single call for a gh-review with a comment on a whole file:
// open the gh-review, add those comments, and then submit it. When a step fails, the gh-review is removed again.
func (c Client) reviewWithFiles(ctx context.Context, pr string, review newReview, onFiles []Comment) error {
	var open struct {
		ID   int    `json:"id"`
		Node string `json:"node_id"`
	}
	if err := c.API.Call(ctx, "POST", pr+"/reviews", review, &open); err != nil {
		return err
	}
	here := fmt.Sprintf("%s/reviews/%d", pr, open.ID)
	err := func() error {
		for _, comment := range onFiles {
			if err := c.addFileComment(ctx, open.Node, comment); err != nil {
				return err
			}
		}
		return c.API.Call(ctx, "POST", here+"/events", map[string]string{"event": "COMMENT"}, nil)
	}()
	if err == nil {
		return nil
	}
	// GitHub can have taken the last step without its answer getting here. Then it is sent, and can't be removed.
	var now struct {
		State string `json:"state"`
	}
	if c.API.Call(ctx, "GET", here, nil, &now) == nil && now.State != "PENDING" {
		return nil
	}
	if left := c.API.Call(ctx, "DELETE", here, nil, nil); left != nil {
		return errors.Join(err, fmt.Errorf("the gh-review could not be removed again, so look at the PR on GitHub before you try again: %w", left))
	}
	return err
}

// addFileComment uses GraphQL, because the REST API can't add a comment to an open gh-review.
func (c Client) addFileComment(ctx context.Context, review string, comment Comment) error {
	const add = `mutation($review: ID!, $path: String!, $body: String!) {
  addPullRequestReviewThread(input: {pullRequestReviewId: $review, path: $path, body: $body, subjectType: FILE}) { thread { id } }
}`
	var answer struct {
		Data struct {
			Added struct {
				Thread *struct{} `json:"thread"`
			} `json:"addPullRequestReviewThread"`
		} `json:"data"`
	}
	err := c.API.Call(ctx, "POST", "graphql", map[string]any{
		"query":     add,
		"variables": map[string]string{"review": review, "path": comment.File, "body": comment.Text},
	}, &answer)
	if err == nil && answer.Data.Added.Thread == nil { // otherwise the gh-review would be sent without it
		return fmt.Errorf("GitHub did not take the comment on %s", comment.File)
	}
	return err
}
