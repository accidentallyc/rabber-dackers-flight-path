date: 2027-01-01
what: Papa said "in flight path i wikk beed a way to comment back"

| ID  | Item                                              | Status    |
| --- | ------------------------------------------------- | --------- |
| M1  | [ ] Hold comments in Flight Path, send them in one go, through gh  | Built, in review |
| M2  | [ ] Move from gh to a GitHub App                  | Later     |

Working branch: `feature/gh-comments`

## Goals

Papa's words: "my main goal is uh "writing comments against files in a specific commit", "starting a review" , "sending a review" i guess thats it for now. It reviews as yourself ofc"

1. Write comments against files in a specific commit
2. Start: Flight Path begins holding comments
3. Send: all held comments go to GitHub in one go

Requirement, Papa: "Hmm we keep the requirement however we choose to do it". Each comment stays on the commit it was written on.

## Glossary

- **review**, **gh-review**, **flight-review**: see the glossary in `AGENTS.md`. The meaning of flight-review is Claude's reading, Papa has not corrected it.
- **Stub**: gh really posts to GitHub, from one spot in the server that the GitHub App takes over later. Not a fake post. Papa: "yup thats the right reading. Not the pretend post."

## Q&A

> Q1 - "whwat work would be required so that i can do the ghapp thing where it can request permissions and what not"

Register the app (Pull requests: write), a connect screen (install and authorize), keep and renew the token, find the PR, send the comment. Sign-in is by browser redirect (ships a client secret, needs PKCE) or device code (no secret, easier to phish).

> Q2 - "to dogfood it i'll start with the gh-cli then move to app later"

Decided. gh's own sign-in replaces the first three pieces. Finding the PR and sending the comment stay the same.

> Q3 - "Okay so we dont have to do a real `gh-review` in that sense, we can just hold all the comments and flush in one og"

Decided (GC5). Read "one og" as "one go". Flight Path holds the comments, then posts each one on its own commit with the current API call for a single comment. No gh-review is made, so the old call is not needed. Price: they arrive as separate comments, and a failure halfway leaves some posted.

A minute later, Papa: "Yeah, we can do a mix-match where we do a review then when its a per commit we switch, we just stick with the requirements". So a gh-review is used where it fits, and single comments where it does not. Decided (GC6, Papa: "ye"): comments written on ALL go in one gh-review on the newest commit, comments written on one commit are posted one by one on that commit.

> Q4 - "B - both"

Decided (GC4). You can comment on the whole file, and on a line or a few lines in it.

## Open Items

- GC10 - Dropped: the message box has no Submit once a flight-review has started, only "Add comment". Sending the review happens somewhere else, Papa: "The review piece removed (meaning different way tos ubmit review)".
- GC8 - `review-pane-comments.feature` and `review-pane-onion-diff.feature` have the same title.
- Tested on 2027-01-01 with throwaway PR #21: single comments (whole file, line) stay on an older commit, and a gh-review with lines works.
- Not tested: a whole-file comment written on ALL. It needs GraphQL, which was blocked where this was built. When it fails, the gh-review is removed again and the comment stays staged.
- One line that GitHub refuses stops the whole gh-review of ALL, and a staged comment can't be removed yet.

## References

- `features/review-pane-comments.feature`: the behaviour, written with Papa
- `features/staged-review-pane.feature`: the staged review pane, written with Papa
- The chime after sending: C5, E5, G5 as sine notes, made in code. Papa: "I like it, uh just remember to use it when i asak you for a handover later"
