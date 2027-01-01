## Skills

Look here before you start, and load the skill that fits. They live in `.agents/skills`, linked from `.claude/skills`.

| When you are about to | Use |
| --- | --- |
| Draw, change or save something in Penpot | `pr-penpot` |
| Say that a page works, or take a screenshot of it | `pr-browser-check` |
| Write code with the author | `rabber-dacker-pair-program` |
| Design something, sharpen an idea, research, or clear up a confusing topic | `rabber-dacker-design` |
| Build something on your own. Only when asked for by name | `rabber-dacker-agent-implement` |
| Install or update the rabber-dacker persona | `rabber-dacker-install` |
| Find the right rabber-dacker skill, or its shared docs | `rabber-dacker` |

Skills made for this project start with `pr-`. When you add one, link it in `.claude/skills` and add it to this table.

## Glossary

"Review" alone gets confusing, because Flight Path is a review tool. Use the word that fits:

| Word | What it means |
| --- | --- |
| review | Looking through a branch in Flight Path, from branch to branch |
| gh-review | The review on GitHub: comments grouped and sent together |
| flight-review | The comments Flight Path holds until you send them |

## Before reading a long guide

Answer a yes or no question from the shortest source first, such as one search or one page. Read a long guide only when you are about to do what it describes.

## When working on penpot

Use the `pr-penpot` skill. Save the json in doc/penpot so we have a history.
Do this at the end of the task, or when major changes have been made.

To read a design, look at the picture of the board first. It costs about a tenth of the tokens of the same board in JSON. In a project thread the pictures are in `/mnt/project-files/penpot/`, named after their board.
Use `doc/penpot/flight-path.json` only to look up exact sizes and colours. Never read the whole file, pick the shapes you need by name:

```
node -e 'const b=require("./doc/penpot/flight-path.json").shapes.find(s=>s.type=="board"&&s.name.startsWith("H2 "));for(const c of b.children)if(c.name.startsWith("Button"))console.log(c.name,c.x-b.x,c.y-b.y,c.width,c.height,c.borderRadius,c.fills?.[0]?.fillColor)'
```
