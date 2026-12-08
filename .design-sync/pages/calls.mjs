// The files and removals that replace the page groups in the artifact, as one
// publish_files call: every picture captured now, any old one no longer made,
// and every file of a group pages.json no longer names.
// Reads the listing the sync's plan saved, so it runs after a plan.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const plan = JSON.parse(readFileSync(join(root, '.design-sync/pages.json'), 'utf8'));
const saved = join(root, '.design-sync/.cache/artifact/listing.json');
const listed = existsSync(saved) ? JSON.parse(readFileSync(saved, 'utf8')).files.map((f) => f.path) : [];

const files = [];
const remove = [];
for (const group of plan.groups) {
  const out = join(root, group.out);
  const prefix = `project/assets/${group.group}/`;
  const made = readdirSync(out).sort().map((name) => ({ as: prefix + name, path: join(out, name) }));
  const names = new Set(made.map((f) => f.as));
  files.push(...made);
  remove.push(...listed.filter((path) => path.startsWith(prefix) && !names.has(path)));
}
// a group pages.json no longer names is removed whole, so a dropped group leaves no pictures behind
const groups = new Set(plan.groups.map((group) => `project/assets/${group.group}/`));
remove.push(...listed.filter((path) => path.startsWith('project/assets/') && ![...groups].some((g) => path.startsWith(g))));
console.log(JSON.stringify({ files, remove }, null, 2));
