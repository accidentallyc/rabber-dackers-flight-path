# Decisions

What Papa and Claude settled while prototyping, and why. The behaviour itself is in `features/`, this is what does not fit there.
Quotes are Papa's own words. **Claude's pick** marks something Papa has seen in the prototype but never asked for.

## Goal

- See the train of thought in a PR: "large prs are very hard to review but i think what bothers me the most is that i dont really see the train of thought that goes into PRS"
- Next: "I want us to get to the point whwere we can food-dog our own app"
- Example PRs come from this repo: "We will probably do all PRs here from now on"

## Server

- **Go.** Papa first chose Node because it streams, and "smooth experience is the most important". Go streams just as well with less memory, then: "Go is fine."

  One 205 MB `git show`, passed through a small HTTP server in each language, on Claude's cloud machine:

  | | Peak memory | Total |
  | --- | --- | --- |
  | Node 22 | 78 MB | 1.4 s |
  | Bun 1.4 | 31 MB | 1.5 s |
  | Python 3.13 | 20 MB | 1.4 s |
  | Go 1.27 | 7 MB | 1.3 s |

  The first data arrived after 89 ms from Node and 99 ms from Go.

- **It runs on your computer.** "could be in cloud later", "but main intent is local"
- **It does all the git work.** "Server does all the git related commands including patch generation and the FE just streams data back and forth"
- **You pull the branches yourself**, with git, before opening the app.

## Patches: git first, then our word step

"Okay ours is a more readable. So lets keep ours."

1. `git diff -U0` finds the changed lines, and streams them.
2. Our step compares the words, only inside each changed part, and makes the edits from `features/onion-diff.feature`.

Why not git's own `--word-diff`? It never says which line breaks were added or deleted:

- Deleting a line leaves an empty line behind. Deleting a line and emptying it print exactly the same thing.
- Joining two lines shows no change at all.

`.scratch/prototype/git-word-diff.html` plays both ways side by side.

A changed part can be too big for our word table. One test commit with over 300,000 changed lines ran out of memory. Then git compares the words too: give it one word on each line, so the line breaks are kept. With that, the same commit took 4 s and 54 MB, and its first file was ready after 62 ms.

There is a tested Go version of this in `.scratch/prototype/word-step`. It groups words into edits a little differently than `onion-diff.html` in some files, because git picks the changed lines first. The text always comes out right.

## Review pane

- Swap: "A delete then an add i assume"
- Line numbers are those of the file after the current commit.
- Markers have a row of their own above their line, with no line number. A line only gets that row if it has markers.
- A patch lower down in a panel waits until it is on screen itself, even when more than 50% of its panel is visible.
- Panels keep going right. "For now its jusut a scroll right then scroll up and down if the box is focused." Papa has "a special idea for this", so don't design it further.
- Toolbar: the pin is the left-most tool and replay is the right-most, with room between them for more.
- Motion only uses the Material 3 Expressive springs. The values are in `onion-diff.html`, from androidx `ExpressiveMotionTokens.kt`.
- **Claude's picks:** red markers for this commit's deletions and dark ones for other commits, a dark (-) for past deletions that goes back to that commit, a sideways (-) for whole deleted lines, patches playing one after another from left to right, a "not changed in this commit" note on a pinned file, and the nearest commit winning when two markers want the same spot.

## Nav pane

- It is the pink panel. Drawn on boards G and G2 in Penpot, not in the playable page yet.
- The arrow that collapses it is **Claude's pick**. That it collapses is Papa's.
- Changing branches is "basically a debounce that feels nicer becauuse the feedback is instant but the heavy operation isnt"
