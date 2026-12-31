---
name: pr-penpot
description: |
   Use before drawing, changing, copying or saving anything in Penpot through its MCP server: mockups, boards, wireframes, or exporting a design to JSON.
---

Draws in Penpot with few tokens. The helpers are stored inside the Penpot file, so you load them with one line instead of writing them again.

## 1. Load the helpers

Read `high_level_overview` once per session if you have not used Penpot yet. Then run this with `execute_code`:

```js
const code = penpot.currentFile.getPluginData('pr-penpot-kit');
if (code) eval('(' + code + ')')(penpot, storage);
return { version: storage.kit?.VERSION, page: storage.kit?.list() };
```

- **You get a version and a list:** go on. Do this again after a reconnect, because `storage` is emptied.
- **No version, or lower than `VERSION` in `bin/kit.js`:** this file does not have the helpers yet. Run the whole of `bin/kit.js` with these lines after it. It adds hidden data to the Penpot file, nothing you can see.

```js
penpot.currentFile.setPluginData('pr-penpot-kit', String(kit));
kit(penpot, storage);
return storage.kit.VERSION;
```

- **"No Penpot sessions are connected":** ask the author to open the file and connect the MCP plugin. Do what you can without it meanwhile.

## 2. Draw

Look at `list()` first. Copying something that is there is cheaper than drawing it, and it keeps the same look.

| Helper | What it does |
| --- | --- |
| `list()`, `find(name)`, `freeSpot()` | What is on the page, one of them, and an empty place below it all |
| `copy(from, name, title)` | Copies a whole board, to change the copy |
| `take(from, to, pick, dx, dy)` | Copies some pieces of a board into another. `pick(shape, x, y)` says which |
| `board(name, title, spot, w, h)` | A new board with a title above it |
| `on(board)` | Gives `rect`, `oval`, `text` and `icon`. Places are relative to the board |

```js
const k = storage.kit, b = k.copy('Login', 'Login 2', 'Login, with an error');
k.on(b).text('Error', 'Wrong password', 40, 220, 300, { color: '#C92A2A' });
return b.id;
```

- Keep each call small, about one board. A big one times out after 60 seconds, though it may still finish. Check `list()` before you run it again.
- Give every shape a name that says what it is. `take`, and the next agent, find shapes by name.
- Draw something new next to the old board. Change or delete a board only if the author asked for that.
- Look at a board once with `export_shape` when it is finished, not after every step.

## 3. Save the JSON

Do this at the end of the task, or after a major change. `AGENTS.md` or the author says which folder. Penpot's own export does not work from the plugin.

1. Run `return storage.kit.dump()`. The answer is usually too long for the chat, so it is saved to a file and you get the path. Don't read that file. If the answer does come back in the chat, write it to a file yourself.
2. Run `node .agents/skills/pr-penpot/bin/save.mjs <that file> <folder>/<name>.json`. Leave a board out with `--without "Board name"`.
3. If the repo is public, leave out boards that show private code or data, and tell the author which ones.

The JSON is a history for git diffs. Penpot can't import it.
