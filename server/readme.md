# Flight Path server

Runs on your computer, reads a git repository there, and serves the review pane. It only changes something in your repository when you press the refresh button, and then only the branch that you are reviewing. It only sends something to GitHub when you submit a comment or send your staged review.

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

To comment on GitHub you also need the GitHub command line tool, `gh`. Get it from https://cli.github.com, and sign in once with `gh auth login`. Your comments are posted with that account. Without `gh` you can still review, but not comment.

## 2. Get the code and build it

macOS and Linux:

```
git clone -b feature/server-prototype https://github.com/accidentallyc/rabber-dackers-flight-path
cd rabber-dackers-flight-path/server
go build -o flight-path .
```

Windows: the same, but the last line is `go build -o flight-path.exe .`

## 3. Review a branch

1. Get all the branches of the repository that you want to review. Flight Path only gets new commits for a branch that is here already:

   ```
   git -C <repo folder> fetch
   ```

2. Start the server. Without a folder, it uses the repository that you are in. So this reviews Flight Path itself:

   | macOS and Linux | Windows |
   | --- | --- |
   | `./flight-path` | `.\flight-path.exe` |
   | `./flight-path <repo folder>` | `.\flight-path.exe <repo folder>` |

3. Open the address that it prints, such as `http://localhost:53817`, and choose a branch. It loads after 2 seconds. Your own branches are above the divider, and the ones from a remote, like `origin/feature/one`, are below it.

   The port is a random open one, so you can review several repositories at once: start one server for each, in its own terminal. For the same address every time, choose the port with `./flight-path -port 4500 <repo folder>`.

4. To comment, press the message icon of a file, or the one beside a line number. For a comment on the whole PR, press the one beside the timeline. The branch needs an open PR on GitHub.

5. To get new commits, press the refresh button beside ALL:

   | You are reviewing | What it does |
   | --- | --- |
   | `origin/feature/one` | Fetches that branch from `origin` |
   | `feature/one` | Pulls it from its upstream. Without one, it takes the branch with the same name on `origin`, and if that isn't there either it only loads again |

   A pull only ever moves your branch forward. It never merges, rebases, forces or stashes, whatever your git settings are, and it runs no git hooks. When you have commits that aren't on the remote while the remote has new ones, or when it would overwrite a file that you changed or that git ignores, nothing happens to your branch and you see the error of the pull.

Your pins, staged comments and other items bespoke to the review session are saved for each branch, so they are still there after you restart the server. They are in `flight-path/sessions`, in `~/.config` on Linux, `~/Library/Application Support` on macOS, and `%AppData%` on Windows. Only your own account can read them. There is no button yet to start clean. Until then, stop the server and delete the folder of the repository in there.

Keep it running while you review, because the page only loads the content of a file while its panel is on screen. Press Ctrl+C in the terminal to stop it.

## When something is wrong

- **`address already in use`**: something else uses the port that you gave with `-port`. Choose another one, or leave `-port` out. Options come before the folder.
- **`not a git repository`**: give it the folder of a repository.
- **A branch shows old commits**: press the refresh button. Your own copy and the one from the remote are separate branches in the list, and each has its own review session.
- **Refresh fails, but `git fetch` works in your terminal**: Flight Path can't ask for a password. Use an ssh agent, or a credential helper such as `gh auth setup-git`.
- **`the saved review session has a broken file`**: repair or delete the file that it names.
- **`Can't load: …` on a panel**: the server stopped, or git could not read the file. Start the server again on the same port, and press the replay button of the panel.
- **`there is no open PR for …`**: push the branch and open a PR for it first. A PR from a fork is not found.
- **`line could not be resolved`**: GitHub only takes comments on lines that are in the diff of the PR, so on a changed line or close to one.
- **`only have one pending review`**: you started a gh-review on GitHub itself. Submit or discard it there first.

## For developers

| Folder | What it does |
| --- | --- |
| `git` | Runs the git commands. Only `refresh.go` changes something in the repository |
| `session` | Saves the review sessions, outside of the repository |
| `patch` | Turns a git diff into the patches of `features/onion-diff.feature` |
| `review` | Decides what is sent, and in which order |
| `github` | Posts the comments. `API` is the one spot that talks to GitHub, now with `gh` |
| `web` | Serves the page, streams the reviews and the content of each file, and takes the comments. The page itself is in `web/page` and is built into the program, so build again after changing it |
| `checks` | Checks for the page in a real browser |

Test the server from this folder with `go test ./...`

Check the page from the top folder of this repository, with a small test repository:

```
node server/checks/fixture.mjs /tmp/fixture
server/flight-path -port 4402 /tmp/fixture
node .agents/skills/pr-browser-check/bin/check.mjs http://localhost:4402 --checks server/checks/page.checks.mjs
node .agents/skills/pr-browser-check/bin/check.mjs http://localhost:4402 --checks server/checks/comments.checks.mjs
node .agents/skills/pr-browser-check/bin/check.mjs http://localhost:4402 --checks server/checks/session.checks.mjs
node .agents/skills/pr-browser-check/bin/check.mjs http://localhost:4402 --checks server/checks/reviewed.checks.mjs
node .agents/skills/pr-browser-check/bin/check.mjs http://localhost:4402 --checks server/checks/notifications.checks.mjs
node .agents/skills/pr-browser-check/bin/check.mjs http://localhost:4402 --checks server/checks/remote.checks.mjs
node .agents/skills/pr-browser-check/bin/check.mjs http://localhost:4402 --checks server/checks/restart.checks.mjs
```

Run the `check.mjs` lines in a second terminal. They post nothing to GitHub. The last two start servers of their own with the built `server/flight-path`, and keep everything in a temp folder.
