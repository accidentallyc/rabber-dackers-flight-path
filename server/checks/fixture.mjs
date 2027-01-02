#!/usr/bin/env node
// Makes a small git repository for page.checks.mjs: the dummy PR of onion-diff.html as real commits, and some harder files.
//   node fixture.mjs <new folder>
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const folder = process.argv[2];
if (!folder) { console.error('usage: fixture.mjs <new folder>'); process.exit(2); }
mkdirSync(folder); // fails when it is there already, so nothing gets overwritten
const git = (...args) => execFileSync('git', ['-C', folder, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.com', '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', ...args]);
const commit = (message, files) => {
  for (const [name, text] of Object.entries(files)) {
    const path = join(folder, name);
    mkdirSync(dirname(path), { recursive: true });
    if (text === null) rmSync(path); else writeFileSync(path, text);
  }
  git('add', '-A');
  git('commit', '-qm', message);
};

const rest = ['', 'red green blue', 'apples, pears and plums', '', 'one line is short', 'another line is quite a bit longer, so you can see how the text sits next to the line numbers', '', 'left right up down', '', 'monday tuesday', 'wednesday', '', 'almost done', '', 'the last line', ''].join('\n');
const notes = (top, low) => ['notes', '', ...top, ...Array.from({ length: 34 }, (_, i) => i % 5 === 4 ? '' : `note ${i + 1}`), ...low, 'end of notes', ''].join('\n');
const history = [
  { message: 'The base branch', files: {
    'hello.txt': 'Never to\n1 2 3\nfoo bar qux old\n1 3 5\n' + rest,
    'goodbye.txt': 'bye for now\nsee you soon\n\none two three\nmind the small gap\n\nnorth south\neast west\nround and round\nthat is all\n\nthe end\n',
    'docs/list.txt': 'milk\neggs\nred apples\ntwo pears\nbread\nbutter\n',
    'docs/notes.txt': notes([], []) } },
  { message: 'Add a word in the middle', files: {
    'hello.txt': 'Never gonna to\n1 2 3\nfoo bar qux old\n1 3 5\n' + rest } },
  { message: 'Delete from the start, and add a line to goodbye', files: {
    'hello.txt': 'Never gonna to\n 3\nfoo bar qux old\n1 3 5\n' + rest,
    'goodbye.txt': 'bye for now\nsee you soon\ntake care out there\n\none two three\nmind the small gap\n\nnorth south\neast west\nround and round\nthat is all\n\nthe end\n' } },
  { message: 'Add, swap and delete on one line', files: {
    'hello.txt': 'Never gonna to\n 3\nnew foo baz qux\n1 3 5\n' + rest,
    'goodbye.txt': 'bye for now\nsee you soon\ntake care out there\n\none two three\nmind the gap\n\nnorth south\neast west\nround and round\nthat is all\n\nthe end\n' } },
  { message: 'Change four files at once', files: {
    'hello.txt': 'Never gonna to give you up\n 3\nnew foo baz qux\n1 3 4 5\n' + rest,
    'goodbye.txt': 'bye for now\nsee you soon\ntake care out there\n\none two three\nmind the gap\n\nthat is all\n\nthe end\n',
    'docs/list.txt': 'milk\neggs\ngreen grapes\nfive figs\nbread\nbutter\n',
    'docs/notes.txt': notes(['first new note', 'second new note'], ['this one waits until you scroll down to it']) } },
  { message: 'Add a new line', files: {
    'hello.txt': 'Never gonna to give you up\n 3\nhello world\nnew foo baz qux\n1 3 4 5\n' + rest } },
];

git('init', '-q', '-b', 'master');
commit('The base branch', history[0].files);
git('checkout', '-qb', 'feature/one');
for (const { message, files } of history.slice(1)) commit(message, files);

git('checkout', '-qb', 'feature/two', 'master');
commit('Add new files', { 'new.txt': 'brand new\nwith two lines\n', 'a b.txt': 'a name with a space\n', 'empty.txt': '' });
commit('Change a new file and delete an old one', { 'new.txt': 'brand new 😀\nwith three lines\nlike this\n', 'docs/list.txt': null });
commit('Add a picture, and a file that goes away again', { 'picture.png': Buffer.from([137, 80, 78, 71, 0, 1, 2, 3]), 'brief.txt': 'only here for a moment\n' });
commit('Remove the brief file', { 'brief.txt': null });

git('checkout', '-qb', 'feature/hide', 'master');
commit('Make a file binary', { 'hello.txt': 'bye\0\n' });
commit('Make it text again', { 'hello.txt': 'hidden once\n' });
commit('Change it', { 'hello.txt': 'hidden twice\n' });
git('checkout', '-qb', 'feature/line-break', 'master');
// Windows can't have such a file name, so git writes it without making the file.
const blob = execFileSync('git', ['-C', folder, 'hash-object', '-w', '--stdin'], { input: 'odd name\n' }).toString().trim();
writeFileSync(join(folder, 'z.txt'), 'the next file\n');
git('add', 'z.txt');
git('update-index', '--add', '--cacheinfo', `100644,${blob},two\nlines.txt`);
git('commit', '-qm', 'Add a file name with a line break');
git('checkout', '-qb', 'feature/odd-name', 'master');
// Nor can every system have this one: it ends in a byte that is not UTF-8. It goes in through stdin, because Node can't pass it as an argument.
execFileSync('git', ['-C', folder, 'update-index', '-z', '--index-info'], { input: Buffer.concat([Buffer.from(`100644 ${blob}\tcaf`), Buffer.from([0xe9]), Buffer.from('.txt\0')]) });
git('commit', '-qm', 'Add a file name that is not UTF-8');

// One old line that gets two edits, and both add a line break.
git('checkout', '-qb', 'feature/line-order', 'master');
commit('Write a step on one line', { 'step.txt': 'Then it appears that says "feature/one" can\'t be pulled\nthe end\n' });
commit('Move its text to lines of its own', { 'step.txt': 'Then it appears\n"""\nfeature/one can\'t be pulled\n"""\nthe end\n' });
// The first edit adds a line break, and the second one joins the rest of that line with the next one.
commit('Write two lines', { 'join.txt': 'one one x c d a bar c d\none more\n' });
commit('Split the first one, and join its end with the second', { 'join.txt': 'one one x c d\na a bar one more\n' });

git('checkout', '-q', 'master');
git('branch', 'feature/empty');
commit('Master moves on', { 'later.txt': 'not part of any PR\n' });
