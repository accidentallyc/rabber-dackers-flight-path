#!/usr/bin/env node
// Turns the saved output of storage.kit.dump() into a JSON file that reads well in git diffs: one shape on each line.
//   node save.mjs <tool output file> <target.json> [--without "Board name"]...
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const args = process.argv.slice(2), without = [], files = [];
while (args.length) { const a = args.shift(); a === '--without' ? without.push(args.shift()) : files.push(a); }
const [source, target] = files;
if (!target) { console.error('usage: save.mjs <tool output file> <target.json> [--without "Board name"]...'); process.exit(2); }

const raw = readFileSync(source, 'utf8');
let data;
try { data = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)); }
catch (e) { console.error(`${source} is not the whole output of storage.kit.dump(): ${e.message}`); process.exit(1); }
data = data.result ?? data;
if (!Array.isArray(data.shapes)) { console.error(`${source} has no shapes`); process.exit(1); }

const missing = without.filter(name => !data.shapes.some(s => s.name === name));
if (missing.length) { console.error('Not on the page: ' + missing.join(', ')); process.exit(1); }
const shapes = data.shapes.filter(s => !without.includes(s.name) && !without.some(name => s.name === 'Title ' + name));

const write = ({ children, ...shape }, depth = 1) => {
  const pad = ' '.repeat(depth), own = JSON.stringify(shape);
  return children ? `${pad}${own.slice(0, -1)},"children":[\n${children.map(c => write(c, depth + 1)).join(',\n')}\n${pad}]}` : pad + own;
};
const json = `{"file":${JSON.stringify(data.file)},"page":${JSON.stringify(data.page)},"shapes":[\n${shapes.map(s => write(s)).join(',\n')}\n]}\n`;
JSON.parse(json);
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, json);

const count = s => 1 + (s.children || []).reduce((n, c) => n + count(c), 0);
console.log(`${target}: ${shapes.length} at the top, ${shapes.reduce((n, s) => n + count(s), 0)} shapes in total`);
console.log(shapes.map(s => '  ' + s.name).join('\n'));
