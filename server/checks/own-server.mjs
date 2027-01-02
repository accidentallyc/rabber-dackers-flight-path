// For the checks that need a remote, or a server that restarts. Everything is in a temp folder of its own, also the saved
// review sessions. It runs the built server, so build that first.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROGRAM = fileURLToPath(new URL('../flight-path' + (process.platform === 'win32' ? '.exe' : ''), import.meta.url));

/**
 * Makes a remote, a colleague who pushes to it, and your clone with a local "feature/one" and "feature/two".
 * Then it runs `use` with them, and cleans up.
 */
export const withRemote = async use => {
  const top = mkdtempSync(join(tmpdir(), 'flight-path-check-')), yours = join(top, 'yours'), theirs = join(top, 'theirs');
  const git = (folder, ...args) => execFileSync('git', ['-C', folder, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.com', '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', ...args], { stdio: 'pipe' }).toString().trim();
  const commit = (folder, branch, message, files) => {
    git(folder, 'checkout', '-q', branch);
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(dirname(join(folder, name)), { recursive: true });
      writeFileSync(join(folder, name), text);
    }
    git(folder, 'add', '-A');
    git(folder, 'commit', '-qm', message);
  };
  const push = (branch, message, files) => {
    commit(theirs, branch, message, files);
    git(theirs, 'push', '-q', 'origin', branch);
  };
  let server = null;
  const stop = () => new Promise(done => { if (!server) return done(); server.once('exit', done); server.kill(); server = null; });
  /** Starts the server on a random port, and gives its address. */
  const start = () => new Promise((done, fail) => {
    // Where the sessions are saved on Linux, macOS and Windows.
    server = spawn(PROGRAM, [yours], { env: { ...process.env, XDG_CONFIG_HOME: top, HOME: top, AppData: top } });
    server.once('error', fail);
    server.stdout.on('data', text => { const at = /http:\S+/.exec(text); if (at) done(at[0]); });
  });
  try {
    git(top, 'init', '-q', '--bare', '-b', 'master', 'remote');
    git(top, 'init', '-q', '-b', 'master', 'theirs');
    git(theirs, 'remote', 'add', 'origin', join(top, 'remote'));
    git(theirs, 'commit', '-q', '--allow-empty', '-m', 'Start');
    commit(theirs, 'master', 'The base branch', { 'hello.txt': 'hello\n', 'goodbye.txt': 'bye\n' });
    for (const name of ['feature/one', 'feature/two']) {
      git(theirs, 'branch', name, 'master');
      commit(theirs, name, 'Change two files', { 'hello.txt': `hello ${name}\n`, 'goodbye.txt': `bye ${name}\n` });
    }
    git(theirs, 'branch', 'feature/theirs', 'feature/one');
    git(theirs, 'push', '-q', '--all', 'origin');
    git(top, 'clone', '-q', 'remote', 'yours');
    git(yours, 'branch', '-q', 'feature/one', 'origin/feature/one');
    git(yours, 'branch', '-q', 'feature/two', 'origin/feature/two');
    await use({ start, stop, push, commit, git, yours, theirs });
  } finally {
    await stop();
    rmSync(top, { recursive: true, force: true });
  }
};
