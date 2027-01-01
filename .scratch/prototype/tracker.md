date: 2026-12-30, cleaned up 2026-12-31
what: Papa said they want "a code reviewing tool that makes it easy for me to code review stuff", and to "prototype first, as in we vibe it together"

| ID  | Item                                                        | Status                             |
| --- | ----------------------------------------------------------- | ---------------------------------- |
| M1  | [x] Draw the first idea in Penpot                           | Done                               |
| M2  | [x] Onion diff: drawing, data structure, playable page      | Done, "thats so cool"              |
| M3  | [x] Diff panels, pinning, scrolling, ALL                    | Done, "Beatuiful"                  |
| M4  | [x] Nav pane: drawing and scenarios                         | Done, boards G and G2              |
| M5  | [x] Go server                                               | Built in `server/`, on `feature/server-prototype` |
| M6  | [x] Nav pane in the page of the server                      | Built, waits for Papa to try it    |
| M7  | [ ] "food-dog our own app"                                  | Todo                               |

Working branch: `feature/prototype`

## Goals

1. See the train of thought in a PR
2. Review our own PRs with it. "I want us to get to the point whwere we can food-dog our own app"
3. Prototype instead of designing it all up front. "i dont wanna do a full top down"

## How we work

> "lets do a modified workflow, keep the spirit of the rabber-dacker design but we rptotoype. Meaning everystep we generate a prototype or artifact then talk about it"

Each step: agree on the artifact, Claude makes it, we talk about it, then agree on the next one.

## Glossary

- **Review pane**: what is seen on screen. **Onion diff**: the data behind it.
- **Diff panel**: one file in the review pane.
- **Nav pane**: the pink panel on the left.
- **Timeline**: the commit circles. `review-pane.feature` also calls it "the tracker".
- **Reference**: the commit an onion diff is read from
- **Patch**: the change to one file between two commits. **Edit**: one selection in it.
- **Marker**: "like a chat bubble with either the icon of a (+) or a (-)"
- **Played**: "when the patches are physically applied"
- `commit-BASE`: the base branch, before any commit in the PR. "its just a past you cant navigate to"
- `commit-ALL`: every commit in the PR squashed into one, shown when ALL is pressed

## Open Items

- S4 - Settled, Papa: "S4b". The first version has the review pane and the branch explorer.
- H1 - Settled. `commit-BASE` is where the branch started: "is wwhat i imagined".
- H2 - Open. Papa: "placeholder with behavior b as the placeholder". One row for each branch name, and your own copy comes before the one on `origin`. In code: `BranchesStub`.
- N6 - Open. Should pressing a file in the changed files do something? No scenario covers it, so nothing happens now.
- H3 - Parked as major, [issue 6](https://github.com/accidentallyc/rabber-dackers-flight-path/issues/6). What a review shows when master was merged into the branch.
- N7 - Later, [issue 5](https://github.com/accidentallyc/rabber-dackers-flight-path/issues/5). A panel stays blank until the panels before it have played.
- PF1 - Undefined. A panel that comes back on screen after its content was unloaded: does it play again, or show its edits as played? Stub in `unload` in `pane.js`: it looks the way you left it, as it did before.
- E1 - Todo, "Deal with it later". How should a huge rewritten block look? One test commit gave over 160,000 edits, and "I dont want like 10 markers being displayed".
- N3 - Later, [issue 4](https://github.com/accidentallyc/rabber-dackers-flight-path/issues/4). Sorting the changed files.
- N8 - Later, [issue 3](https://github.com/accidentallyc/rabber-dackers-flight-path/issues/3). Showing images and submodules in a diff panel.
- N5 - The target branch is `master` by default, "discuss later"
- D13 - Parked by Papa. How the panels scroll: "i have a special idea for this so pin for later"
- D18 - Later: "They can change the size of the onion in a future feature."

## References

- `features/`: the behaviour
- `docs/decisions.md`: what we settled and why
- `docs/architecture.md`: principles and the server diagram
- `server/readme.md`: how to install and run the server
- `onion-diff.html`: the playable page, with a dummy PR of five commits. The page of the server started as a copy of it
- `onion-diff.checks.mjs`: checks for that page, run with the `pr-browser-check` skill
- `.scratch/prototype/git-word-diff.html`: git's word diff next to our patches
- `.scratch/prototype/word-step`: a tested Go version of git plus our word step
- Penpot file "Flight Path", Page 1: boards D and E (diff panels), F (ALL), G and G2 (nav pane).
- `doc/penpot/flight-path.json`: the drawings as JSON, for history
