// Measures the Problems page's filter chips: each chip's left edge and width
// with no chip pressed, one pressed, and the counts narrowed by another filter.
// Prints the boxes and exits non-zero on any difference.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { respond } from './fixtures.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const plan = JSON.parse(readFileSync(join(root, '.design-sync/pages.json'), 'utf8'));
const load = (from, name) => import(pathToFileURL(createRequire(join(root, from, 'package.json')).resolve(name)).href);
const playwright = await load('.ds-sync', 'playwright');
const { chromium } = playwright.chromium ? playwright : playwright.default;
const vite = await load('web', 'vite');
const web = { root: join(root, 'web'), configFile: join(root, 'web/vite.config.ts'), logLevel: 'error' };
const outDir = join(root, '.design-sync/.cache/pages-build');
await vite.build({ ...web, build: { outDir, emptyOutDir: true } });
const server = await vite.preview({ ...web, build: { outDir }, preview: { host: '127.0.0.1', port: 5198 } });
const origin = server.resolvedUrls.local[0].replace(/\/$/, '');
const browser = await chromium.launch(process.env.DS_CHROMIUM_PATH ? { executablePath: process.env.DS_CHROMIUM_PATH } : {});

const states = {
  'none pressed': '/algorithms/problems',
  'easy pressed': '/algorithms/problems?difficulty=easy',
  'solved pressed': '/algorithms/problems?status=solved',
  'narrowed by search': '/algorithms/problems?q=a',
};
let failed = false;
for (const theme of plan.themes) {
  const boxes = {};
  for (const [name, path] of Object.entries(states)) {
    const context = await browser.newContext({ viewport: { width: plan.width, height: plan.height }, colorScheme: theme });
    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (!url.pathname.startsWith('/api/')) return route.continue();
      const json = respond(route.request().method(), url.pathname, null, null, {}, { query: url.searchParams });
      return json === null ? route.fulfill({ status: 404, json: {} }) : route.fulfill({ json });
    });
    const page = await context.newPage();
    await page.goto(origin + path);
    await page.locator('[data-slot=toggle-group-item]').first().waitFor();
    boxes[name] = await page.$$eval('[data-slot=toggle-group-item]', (items) =>
      items.map((one) => {
        const r = one.getBoundingClientRect();
        const s = getComputedStyle(one);
        const count = one.querySelector('span');
        return { text: one.textContent, x: Math.round(r.x * 100) / 100, w: Math.round(r.width * 100) / 100, on: one.dataset.state === 'on', bg: s.backgroundColor, fg: s.color, count: count ? getComputedStyle(count).color : null };
      }),
    );
    await context.close();
  }
  const base = boxes['none pressed'];
  for (const [name, items] of Object.entries(boxes)) {
    const moved = items.filter((one, i) => one.x !== base[i].x || one.w !== base[i].w);
    console.log(`${theme} · ${name}: ${items.map((one) => `${one.text}${one.on ? '*' : ''}@${one.x}+${one.w}`).join('  ')}`);
    if (moved.length) {
      failed = true;
      console.log(`  MOVED: ${moved.map((one) => one.text).join(', ')}`);
    }
  }
  const on = boxes['easy pressed'].find((one) => one.on);
  console.log(`${theme} · pressed colours: fill ${on.bg}, label ${on.fg}, count ${on.count}`);
}
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
