// Screenshots of the pages `.design-sync/pages.json` names, in each theme, for the
// design system's page groups. Each group runs a production build under
// `vite preview`. The app answers from `fixtures.mjs`; every request off the
// app's origin is refused.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { NOW, respond } from './fixtures.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const plan = JSON.parse(readFileSync(join(root, '.design-sync/pages.json'), 'utf8'));

// playwright is the one the sync stages in .ds-sync/, vite the web app's own
const load = (from, name) => import(pathToFileURL(createRequire(join(root, from, 'package.json')).resolve(name)).href);
const playwright = await load('.ds-sync', 'playwright');
const { chromium } = playwright.chromium ? playwright : playwright.default;
const vite = await load('web', 'vite');
const web = { root: join(root, 'web'), configFile: join(root, 'web/vite.config.ts'), logLevel: 'error' };
const host = { host: '127.0.0.1', port: 5199, strictPort: false };

async function serve() {
  const outDir = join(root, '.design-sync/.cache/pages-build');
  await vite.build({ ...web, build: { outDir, emptyOutDir: true } });
  const server = await vite.preview({ ...web, build: { outDir }, preview: host });
  return { origin: server.resolvedUrls.local[0], close: () => server.close() };
}

// PAGES=<regex> captures the pages it names alone, into the folder as it stands
const only = process.env.PAGES ? new RegExp(process.env.PAGES) : null;
const missing = new Set();
let count = 0;
const browser = await chromium.launch(process.env.DS_CHROMIUM_PATH ? { executablePath: process.env.DS_CHROMIUM_PATH } : {});
try {
  for (const group of plan.groups) {
    const out = join(root, group.out);
    if (only && !group.pages.some((page) => only.test(page.name))) continue;
    if (!only) rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    const server = await serve();
    const origin = server.origin.replace(/\/$/, '');
    try {
      for (const theme of plan.themes) {
        for (const page of group.pages) {
          if (only && !only.test(page.name)) continue;
          await capture(page, theme, origin, out);
          count += 1;
        }
      }
    } finally {
      await server.close();
    }
    writeFileSync(join(out, 'README.md'), readme(group));
  }
} finally {
  await browser.close();
}

async function capture(page, theme, origin, out) {
  // a context per page: the knowledge store keeps the log in the page's
  // IndexedDB, and each page names its own scenario of it
  // a tapped page runs with touch, as a phone does
  const context = await browser.newContext({ viewport: { width: plan.width, height: plan.height }, colorScheme: theme, serviceWorkers: 'block', hasTouch: !!page.tap });
  // what the page submitted, read back by its later requests
  const memory = {};
  let stalls = 0;
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    // a stalled request is never answered, as a listing that is slow to load;
    // `stallAfter` answers that many first, so a second run can stall
    if (url.pathname === page.stall && (stalls += 1) > (page.stallAfter ?? 0)) return;
    // a signed-out page: /login sends a session on to the board
    if (page.signedOut && url.pathname === '/api/me') return route.fulfill({ status: 401, json: { detail: 'not signed in' } });
    const body = route.request().postDataJSON?.() ?? null;
    const json = respond(route.request().method(), url.pathname, body, page.scenario ?? null, memory, { query: url.searchParams });
    // the fixture user is the author; a learner's page is answered as anyone else
    if (page.learner && url.pathname === '/api/me' && json) json.author = false;
    if (json === null) {
      missing.add(`${route.request().method()} ${url.pathname}`);
      return route.fulfill({ status: 404, json: { detail: 'no fixture' } });
    }
    return route.fulfill({ status: 200, json, headers: { etag: '"fixture"' } });
  });
  // a test draws its sample and every question shuffles its options: a seeded
  // random keeps each picture the same from one sync to the next
  await context.addInitScript(() => {
    let seed = 7;
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  });
  const tab = await context.newPage();
  // a page may name its own width, as a phone's
  if (page.width) await tab.setViewportSize({ width: page.width, height: plan.height });
  await tab.clock.setFixedTime(new Date(NOW));
  const presses = page.press ?? [];
  await tab.goto(origin + page.path, { waitUntil: page.until && !presses.length ? 'load' : 'networkidle' });
  // a picture of a moment, taken as soon as the page shows it: on loading, or
  // after the last press, whose stalled request keeps the network busy
  if (page.until && !presses.length) await tab.locator(page.until).first().waitFor();
  for (const [at, name] of presses.entries()) {
    // `radio:` picks an option by its text, `key:` presses a key; anything else
    // is a button or a tab, the first match: two forms of the same length share
    // a reveal label
    const by = (role) => tab.getByRole(role, { name, exact: true });
    if (name.startsWith('radio:')) await tab.getByRole('radio', { name: name.slice(6) }).first().click();
    else if (name.startsWith('key:')) await tab.keyboard.press(name.slice(4));
    else await by('button').or(by('tab')).first().click();
    if (page.until && at === presses.length - 1) {
      await tab.locator(page.until).first().waitFor();
      continue;
    }
    await tab.waitForLoadState('networkidle');
    await tab.waitForTimeout(300);
  }
  // a link pointed at by the mouse or a tap, by its accessible name
  const link = (name) => tab.getByRole('link', { name }).first();
  if (page.tap) await link(page.tap).tap();
  // the pointer leaves no hover behind but the one a page names, a press's
  // scroll is undone so the sticky bars sit in place, and the fonts and
  // transitions settle
  if (page.hover) {
    // a viewport the page's whole height, shot as it is: a full-page shot
    // resets the viewport, which sends the hovered card a pointer leave
    const height = await tab.evaluate(() => document.documentElement.scrollHeight);
    await tab.setViewportSize({ width: page.width ?? plan.width, height: Math.max(plan.height, height) });
    await link(page.hover).hover();
  } else await tab.mouse.move(0, plan.height - 1);
  await tab.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await tab.evaluate(() => document.fonts.ready);
  if (!page.until) await tab.waitForTimeout(600);
  // an open dialog's overlay covers the viewport alone, and a tapped card's bar
  // is fixed to the screen's foot, so either picture stops at the viewport
  const modal = await tab.locator('[role="dialog"], [role="alertdialog"]').count();
  const full = modal === 0 && !page.tap && !page.hover;
  await tab.screenshot({ path: join(out, `${page.name}-${theme}.png`), fullPage: full, animations: 'disabled' });
  await context.close();
}

function readme(group) {
  const rows = group.pages.map((p) => `| \`${p.path}\` | \`${p.name}-<theme>.png\` | ${p.shows} |`);
  return `# ${group.group}

Captured from ${group.mode}.

The app's pages at ${plan.width}px wide unless a row names a phone's width, full
page, in the light and the dark theme. A picture with a dialog open, or a tapped
card's bar, stops at the ${plan.height}px viewport. The app is run on invented fixture data
(\`.design-sync/pages/fixtures.mjs\`), so a picture shows the current components
and layout, never real content. Every sync replaces these pictures.

| Route | Pictures | What the fixture shows |
|---|---|---|
${rows.join('\n')}
`;
}

if (missing.size) {
  console.error(`no fixture for: ${[...missing].join(', ')}`);
  process.exit(1);
}
console.log(`captured ${count} pictures in ${plan.groups.map((g) => g.out).join(' and ')}`);
