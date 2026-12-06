// The files and removals that replace the Pages group in the artifact, as one
// publish_files call: every picture captured now, and any old one no longer made.
// Reads the listing the sync's plan saved, so it runs after a plan.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const plan = JSON.parse(readFileSync(join(root, '.design-sync/pages.json'), 'utf8'));
const out = join(root, plan.out);
const prefix = `project/assets/${plan.group}/`;

const files = readdirSync(out).sort().map((name) => ({ as: prefix + name, path: join(out, name) }));
const saved = join(root, '.design-sync/.cache/artifact/listing.json');
const listed = existsSync(saved) ? JSON.parse(readFileSync(saved, 'utf8')).files.map((f) => f.path) : [];
const made = new Set(files.map((f) => f.as));
const remove = listed.filter((path) => path.startsWith(prefix) && !made.has(path));
console.log(JSON.stringify({ files, remove }, null, 2));
