date: 2026-12-30
what: Papa said they want "a code reviewing tool that makes it easy for me to code review stuff", and to "prototype first, as in we vibe it together"

| ID  | Item                                             | Status                                   |
| --- | ------------------------------------------------ | ---------------------------------------- |
| M1  | [ ] Draw the idea in Penpot, using the example PR | Drawn, waiting for Papa to look at it    |
| M2  | [ ] Agree on the next prototype or artifact      | Todo                                     |

Example PR: https://github.com/accidentallyc/allspice-server/pull/35 (private repo, so none of its contents go in this public repo)
Working branch: `feature/prototype`

## Goals

1. See the train of thought in a PR. "large prs are very hard to review but i think what bothers me the most is that i dont really see the train of thought that goes into PRS"
2. Prototype instead of designing it all up front. "i dont wanna do a full top down"

## How we work

> "lets do a modified workflow, keep the spirit of the rabber-dacker design but we rptotoype. Meaning everystep we generate a prototype or artifact then talk about it"

Each step: agree on the artifact, Claude makes it, we talk about it, then agree on the next one.

## Glossary

- **Card**, **commit**, **node**: the same thing. "Commit == card == node"
- **Page item**: one changed file inside a card. Confirmed by Papa.
- **Three states of a page item**: "already displayed", "the current pag eitem being displayed (only 1 card allowed but cards have many page items in this)", and "items that have yet to be displayed"
- **Pin**: "you can pin a file to permanently track it across commits"
- **Onion diff**: "the onion "diff" content of a single file". Exact meaning is open, see D2.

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

## Open Items

- D1 - Are the three blue boxes still commit cards with notes on them (board A), or three different panels for one commit (board B)? The captions fit both.
- D2 - What is seen on screen as an onion diff plays? "Onion diff" has not been described yet. The boards show an ordinary diff in its place.
- D3 - What is the pink panel for? Its behaviour is described, its contents are not.
- D4 - Every commit in the example PR changes one file, so it cannot show many page items in one card.

## References

- Penpot file "Flight Patgh", Page 1: board A and board B
