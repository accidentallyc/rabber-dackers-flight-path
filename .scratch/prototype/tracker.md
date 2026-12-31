date: 2026-12-30
what: Papa said they want "a code reviewing tool that makes it easy for me to code review stuff", and to "prototype first, as in we vibe it together"

| ID  | Item                                             | Status                                   |
| --- | ------------------------------------------------ | ---------------------------------------- |
| M1  | [ ] Draw the idea in Penpot, using the example PR | Drawn, waiting for Papa to look at it    |
| M2  | [x] Draw the onion diff in Penpot                | Done, "yeah its right"                   |
| M3  | [x] Playable onion diff, `onion-diff.html`, motion from the Material 3 Expressive springs | Done, "pretty neat" |
| M4  | [x] Dummy PR in the same page: timeline circles, deletes, tooltip, jumping markers | Done, "thats so cool" |
| M5  | [x] Refine the diff panel in Penpot              | Done, boards D and E |
| M6  | [ ] HTML page to match boards D and E: panels, pinning, scrolling, selections | Built, waiting for Papa to try it |

Example PRs: this repo. "We will probably do all PRs here from now on so lets forget about allspice"
Working branch: `feature/prototype`

## Goals

1. See the train of thought in a PR. "large prs are very hard to review but i think what bothers me the most is that i dont really see the train of thought that goes into PRS"
2. Prototype instead of designing it all up front. "i dont wanna do a full top down"

## How we work

> "lets do a modified workflow, keep the spirit of the rabber-dacker design but we rptotoype. Meaning everystep we generate a prototype or artifact then talk about it"

Each step: agree on the artifact, Claude makes it, we talk about it, then agree on the next one.

## Glossary

- **Review pane**: what is seen on screen. Papa split it from the onion diff on 2026-12-30 and renamed the files, so older quotes may say "onion diff" for both.
- **Reference**: the commit an onion diff is read from. "i can diff between 10 commits, and choose the 5th commit as the reference"
- **Card**, **commit**, **node**: the same thing. "Commit == card == node"
- **Page item**: one changed file inside a card. Confirmed by Papa.
- **Three states of a page item**: "already displayed", "the current pag eitem being displayed (only 1 card allowed but cards have many page items in this)", and "items that have yet to be displayed"
- **Pin**: "you can pin a file to permanently track it across commits"
- **Onion diff**: "a diff that contains both the past and the future against the current file" (`docs/features.md`). It "can be generated between any N commits", and a diff over many commits "turns many changes into 1 big chunk". This is the data, in `features/onion-diff.feature`.
- **Marker**: shows where the past or next commit changes the text. "The marker is like a chat bubble with either the icon of a (+) or a (-)"
- **Played**: "when the patches are physically applied". Entering the screen plays a patch.
- **Pressing a future marker**: moves the timeline to the next commit that contains that patch, which is not always the next commit. The patch plays there. Papa's feature file calls the timeline circles "the tracker".
- **Swap**: "A delete then an add i assume"
- `commit-BASE`: the base branch, before any commit in the PR. Papa's label. "its just a past you cant navigate to"
- `commit-ALL`: every commit in the PR squashed into one, shown when ALL is pressed. Papa's label.

## Design so far

All from Papa's words and drawings.

- "Its more like a timeline or a tree graph we visually traverse through"
- Scrolling brings items in: "You know the scrolling thing where you scroll and the element only animates wwhenit enters the screen? That concept but the items inside are items to be reviewwd."
- The next commit becomes current after the last file of the current one. Confirmed by Papa.
- Assumption: "thee PR maker splits their commits properly"

Second drawing, "Still the same but new things":

```
+-------+ +-------------+ +-------------+ +-------------+
| pink  | | blue 1      | | blue 2      | | blue 3      |
| panel | | onion diff  | | files in a  | | onion diffs |
|       | | of a single | | single      | | are         |
|       | | file        | | commit, can | | animated    |
|       | |             | | pin a file  | | too         |
|       | +-------------+ +-------------+ +-------------+
|       |              o   o   *   o
+-------+        circles = commits, * = the blue one
```

- Pink panel: "collapsible", "top-level", "moves everything left after collapse even the timeline circles"
- Circles: "these are circles representative of commits"

Diff panel, from Papa:

- "i want line numbers on the diff"
- "Make the markers smaller too (and their text contents)"
- "the markers create a row above them. As if they are their own line. This is where the sideways future marker goes in as well"
- It takes most of the space, with "a spot for toolbar at the top for future refinment"
- The left-most tool is "a pin tiggle button"
- "2 diff panels on 1 page with a draggable divider in the middle", drawn as board E
- The right-most tool is "the replay button (refresh circle arrow thing)"

ALL button, from Papa: after the last commit circle, "a buttons ame size as the trackers but with an (A) . And instead of the commit sha it says ALL. This button does a special onion diff that temporarily shows all changed files (as if they were all pinned)". Drawn on boards D, E and F. It now plays on `onion-diff.html`, which opens on ALL: "Can preselt the default to ALL?" (this replaces opening on the last commit).

Server, from Papa's notes in `docs/architecture.md`, now a diagram there:

1. "Nodejs? server because we want to stream where possible so wew cana have a smooth experience". "iirc nodejs might be fast at streaming but it eats alot of memory, is there an alternative? wwould python be better?"
2. "The server sits within your local computer (and could be in cloud later), but main intent is local"
3. "Server does all the git related commands including patch generation and the FE just streams data back and forth"

Nav panel (the pink one), from Papa:

- "the nav panel is similar to vscode where theres a panel and large icons on the left. When you select the icons the panel changes. The only panel now and only icon is a branch explorer"
- "make a section for choosing the branches. a section for target branch (default to master - discuss later)"
- "initial workflow is for user to pull all branches, and this revieww is a branch to branch"
- "a section for all files changes between thee two. Theres no per commit view of the file tree yet"
- N1, answered "ye": pulling all branches is something you do yourself with git, before opening the app
- N2, tree or flat list: "I guess both?" with "2 toggles <sort> and <tree/flat view>" beside Changed files, and the list on "a white bg like the diff panel"
- Changing branches: "the ui shows loading (comment - be general, this will changing as wwew app evolves)", "a grace perioid of 2 seconds (incase people are just looking through the branches", then "the revieww-pane loads the new branch at ALL"
- On app load, for the review pane: "there should be nothing, and the commit-timeline is not visible"
- N4 - Answered. Picking another branch starts the 2 seconds again: "its basically a debounce that feels nicer becauuse the feedback is instant but the heavy operation isnt"
- N3 - TODO, "Dont need to do now". "sort will just be a regular file sort - by name, by date, by extension etc."
- Scenarios are in `features/nav-pane.feature`, drawn on board G (tree view) and G2 (flat view)
- The aim: "I want us to get to the point whwere we can food-dog our own app"

## Open Items

- D16 - Answered. Only the commit you are on animates. "anything that wouldve been animated in bbb2, if i were on ccc3 is just a regular textx". So an onion diff has three parts: past, this commit and future. Papa: "Yes update please."
- D18 - Answered, "It can like today. They can change the size of the onion in a future feature." So future markers can skip ahead, and the earlier "+1 -1 onion" is not a limit for now.
- R1 - "smooth experience is the most important. So which is why i chose Node so it can stream. But you think go can do the same?" Yes: the first data arrived after 89 ms from Node and 99 ms from Go. Then: "Go is fine."
  - Which runtime for the server? Measured on Claude's cloud machine, piping one 205 MB `git show` over HTTP. Peak memory of the server process, and time:
    - Node 22: 78 MB, 1.4 s
    - Bun 1.4: 31 MB, 1.5 s
    - Python 3.13 (asyncio): 20 MB, 1.4 s
    - Go 1.27: 7 MB, 1.3 s
- R2 - Answered. "thats why it needs to stream it, we can run git commands in the bg instead of coding ourselves". `git diff -U0` finds the changed lines, and the word step only compares words inside each changed part. Tested: the same patches as before for all 7 scenarios and every commit of the dummy PR, and 10,000 words with 10 changed lines took 16 ms. Git's own `--word-diff` is not enough alone, because it does not say where deleted line breaks were. Joining two lines ("one", "two" into "one two") shows as no change at all. Deleting a line and emptying it print exactly the same thing. See `git-word-diff.html` for both ways side by side. A huge block that is completely rewritten is still heavy, and has a placeholder scenario in `features/onion-diff.feature`.
- R3 - "Okay ours is a more readable. So lets keep ours. How do we bridge that wwhile still maintaining speed? Is tere a way to initially use git then preprocess?" Yes. Tried in Go: read `git diff -U0` as it streams, and turn each changed part into edits straight away.
  - The old example PR as ALL (52 files): git alone about 65 ms, with our step about 130 to 165 ms. The first file was ready after about 50 ms.
  - A commit with over 300,000 changed lines crashed it (out of memory). When a changed part is that big, git can compare the words too, if each word is put on its own line. Then it took 4 s in total and 54 MB, with the first file after 62 ms.
  - All 310 files came out with the right text. Some are split into edits a little differently than on the page: 27 of the 231 that could be compared.
- E1 - TODO, "Deal with it later". How should a huge rewritten block look? That big commit gave over 160,000 edits, and "I dont want like 10 markers being displayed".
- D19 - Answered. "for the special onion diff, it acts as if all the references are from this "commit"" and "bbb1 against a squash of everything. Which is how (A) behaves". Then: "in that sense all the rules still apply right?" Read as: ALL is one squashed commit compared with the first commit in the PR (bbb2 in the dummy PR). Its changes animate, and it has no past and no future. Board F is redrawn this way.
- D20 - Answered. "first commit ) base branch / last commit ) squashed. I guess the first commmit bbb2 always does it against the base branch". Read as: ALL compares the base branch with the squash of every commit, so every changed file has something to show. This replaces the "compared with the first commit" part of D19. Board F is redrawn this way.
- D21 - No longer needed. The pane opens on ALL, which always starts at commit-BASE.
- D17 - Answered, "first commit in this pr". Read as: the first commit's own changes do not show on load.
- D11 - Answered. "when youre on a commit. It shows all files changed in that commit. Unpinned it means that a diff panel can disappear if next commit it hasnt changed". Scenarios are in `features/review-pane.feature`, for Papa to refine.
- D12 - Answered. "It just keeps going right wwhich means there needs to be a means to scroll it."
- D13 - Parked by Papa, "i have a special idea for this so pin for later". "For now its jusut a scroll right then scroll up and down if the box is focused."
- D15 - Answered, "stay seperate". A word that stays the same splits a change into separate edits: "fundamently its a different edit".
- D14 - Answered, "Perfecto". A patch lower down in a panel still waits until it enters the screen itself, even when the panel is more than 50% visible.
- On board D, a line only gets a marker row if it has markers, and the row has no line number. Both are Claude's reading.
- D10 - Answered, "THis is okay". Line numbers are those of the file after the current commit, so a new line pushes the numbers below it up by one.
- D1 - Are the three blue boxes still commit cards with notes on them (board A), or three different panels for one commit (board B)? The captions fit both.
- D2 - Answered. Additions and subtractions are in `features/review-pane.feature`, and a swap is a delete then an add.
- D3 - Answered. The pink panel is the nav panel. See "Nav panel" above.
- D4 - Dropped with the old example PR.
- D7 - Answered. "if the previous commit added text, then it should be a reuglar text from the POV of the current commit". So the page only shows past markers for deletions. Pressing one goes back to that commit, which is Claude's extension of "in reverese".
- D8 - Dropped, because the page moves to a dummy commit. "Lets use a dummy commit instead so we can control"
- D9 - Answered, then changed: "can we update the datastructure to work as a selection as well?" An edit is now `{ start, end, remove, add }`, so one edit can cover many lines, and changes with only spaces or line breaks between them join into one. The point is fewer markers: "I dont want like 10 markers being displayed". Rules are in `features/onion-diff.feature`.
- Claude's extensions in the page, not in `features/review-pane.feature`: red markers for this commit's deletions and dark ones for other commits, two markers on a swap, a sideways (-) for whole deleted lines, the empty lines closing after their words glide up, patches playing one after another from the left panel to the right, a "not changed in this commit" note on a pinned file, and the nearest commit winning when two want the same spot.
- The wheel scrolls right until a panel is focused by clicking in it, then up and down inside it. This is Claude's reading of D13 for now.

## References

- `.scratch/prototype/git-word-diff.html`: what happens if we "just went with how git does it", next to our patches
- `onion-diff.html`: a dummy PR of five commits on four small files
- `docs/features.md` and `features/review-pane.feature`, started by Papa
- `features/onion-diff.feature`: the data structure, split out of what is now `features/review-pane.feature`
- Penpot file "Flight Path", Page 1: boards A and B (D1), board D (diff panel), board E (two diff panels), board F (ALL pressed), boards G and G2 (nav pane). Board C was deleted, as Papa asked
- `doc/penpot/flight-path.json`: the drawings as JSON, for history. Boards A and B are left out, because they show the private example PR and this repo is public
