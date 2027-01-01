# Flight Path server

Runs on your computer, reads a git repository there, and serves the review pane. It never fetches, commits or changes anything in your repository.

To compare very large changes, it writes the changed words to a `flight-path-…` folder in your system's temp folder, and deletes it afterwards. If you stop the server in the middle of that, the next start deletes it.

## 1. Install Go

You need Go 1.22 or newer, and git 2.41 or newer. Check git with `git --version`.

| | |
| --- | --- |
| macOS | Download the installer from https://go.dev/dl and open it. Choose ARM64 for an Apple chip, or x86-64 for an Intel one |
| Windows | `winget install --id GoLang.Go -e` |
| Ubuntu 24.04 or newer | `sudo apt update && sudo apt install golang-go` |
| Another Linux | Follow https://go.dev/doc/install |

Then **open a new terminal**, so it finds Go, and check it with `go version`.

## 2. Get the code and build it

macOS and Linux:

```
git clone -b feature/server-prototype https://github.com/accidentallyc/rabber-dackers-flight-path
cd rabber-dackers-flight-path/server
go build -o flight-path .
```

Windows: the same, but the last line is `go build -o flight-path.exe .`

## 3. Review a branch

1. Get the newest branches of the repository that you want to review:

   ```
   git -C <repo folder> fetch
   ```

2. Start the server. Without a folder, it uses the repository that you are in. So this reviews Flight Path itself:

   | macOS and Linux | Windows |
   | --- | --- |
   | `./flight-path` | `.\flight-path.exe` |
   | `./flight-path <repo folder>` | `.\flight-path.exe <repo folder>` |

3. Open http://localhost:4400 and choose a branch. It loads after 2 seconds.

Press Ctrl+C in the terminal to stop it. After you fetch again, press the refresh button beside ALL.

## When something is wrong

- **`address already in use`**: it is already running, or something else uses port 4400. Choose another port with `./flight-path -port 4500`. Options come before the folder.
- **`not a git repository`**: give it the folder of a repository.
- **A branch shows old commits**: the list shows your own copy of a branch before the one on GitHub. Update yours with `git pull` on that branch. This list is a placeholder (H2).

## For developers

| Folder | What it does |
| --- | --- |
| `git` | Runs the git commands |
| `patch` | Turns a git diff into the patches of `features/onion-diff.feature` |
| `review` | Decides what is sent, and in which order |
| `web` | Serves the page, and streams the reviews. The page itself is in `web/page` and is built into the program, so build again after changing it |
| `checks` | Checks for the page in a real browser |

Test the server from this folder with `go test ./...`

Check the page from the top folder of this repository, with a small test repository:

```
node server/checks/fixture.mjs /tmp/fixture
server/flight-path -port 4402 /tmp/fixture
node .agents/skills/pr-browser-check/bin/check.mjs http://localhost:4402 --checks server/checks/page.checks.mjs
```

Run the last line in a second terminal.
