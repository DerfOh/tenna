// Quick checks on the files themselves, with nothing to install. Run: node test/check.mjs
//   - every script parses
//   - index.html loads every file in js/, and nothing that is missing
//   - no name is declared at the top level of two files (the files share one scope, so that would stop the page)
import { readFileSync, readdirSync } from 'node:fs';
import { Script } from 'node:vm';

const root = new URL('../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const listed = [...html.matchAll(/<script src="js\/([^"]+)"><\/script>/g)].map(m => m[1]);
const onDisk = readdirSync(new URL('js/', root)).filter(f => f.endsWith('.js'));
const problems = [];

for (const f of listed) if (!onDisk.includes(f)) problems.push(`index.html loads js/${f}, which does not exist`);
for (const f of onDisk) if (!listed.includes(f)) problems.push(`js/${f} is not loaded by index.html`);
if (listed.at(-1) !== 'start.js') problems.push('js/start.js must be the last script in index.html');
if (!html.includes('<link rel="stylesheet" href="css/tenna.css">')) problems.push('index.html does not load css/tenna.css');

const owner = new Map();
for (const f of onDisk) {
  const src = readFileSync(new URL('js/' + f, root), 'utf8');
  try {
    new Script(src, { filename: 'js/' + f });
  } catch (e) {
    problems.push(`js/${f} does not parse: ${e.message}`);
  }
  for (const m of src.matchAll(/^(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm)) {
    if (owner.has(m[1]) && owner.get(m[1]) !== f) problems.push(`"${m[1]}" is declared in both js/${owner.get(m[1])} and js/${f}`);
    owner.set(m[1], f);
  }
}

for (const p of problems) console.error('FAIL ' + p);
console.log(problems.length ? `${problems.length} problem(s)` : `file checks passed: ${onDisk.length} scripts, ${owner.size} shared names`);
process.exit(problems.length ? 1 : 0);
