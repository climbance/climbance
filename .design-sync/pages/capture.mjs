// Screenshots of the pages `.design-sync/pages.json` names, in each theme, for the
// design system's Pages group. The app runs under Vite and answers from
// `fixtures.mjs`; every request off the app's origin is refused.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { NOW, respond } from './fixtures.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const plan = JSON.parse(readFileSync(join(root, '.design-sync/pages.json'), 'utf8'));
const out = join(root, plan.out);

// playwright is the one the sync stages in .ds-sync/, vite the web app's own
const load = (from, name) => import(pathToFileURL(createRequire(join(root, from, 'package.json')).resolve(name)).href);
const playwright = await load('.ds-sync', 'playwright');
const { chromium } = playwright.chromium ? playwright : playwright.default;
const { createServer } = await load('web', 'vite');

const server = await createServer({
  root: join(root, 'web'),
  configFile: join(root, 'web/vite.config.ts'),
  server: { host: '127.0.0.1', port: 5199, strictPort: false },
  logLevel: 'error',
});
await server.listen();
const origin = server.resolvedUrls.local[0].replace(/\/$/, '');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const missing = new Set();
const browser = await chromium.launch(process.env.DS_CHROMIUM_PATH ? { executablePath: process.env.DS_CHROMIUM_PATH } : {});
try {
  for (const theme of plan.themes) {
    for (const page of plan.pages) {
      // a context per page: the knowledge store keeps the log in the page's
      // IndexedDB, and each page names its own scenario of it
      const context = await browser.newContext({ viewport: { width: plan.width, height: plan.height }, colorScheme: theme, serviceWorkers: 'block' });
      // what the page submitted, read back by its later requests
      const memory = {};
      await context.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        if (!url.pathname.startsWith('/api/')) return route.continue();
        // a stalled request is never answered, as a listing that is slow to load
        if (url.pathname === page.stall) return;
        const body = route.request().postDataJSON?.() ?? null;
        const json = respond(route.request().method(), url.pathname, body, page.scenario ?? null, memory);
        if (json === null) {
          missing.add(`${route.request().method()} ${url.pathname}`);
          return route.fulfill({ status: 404, json: { detail: 'no fixture' } });
        }
        return route.fulfill({ status: 200, json, headers: { etag: '"fixture"' } });
      });
      const tab = await context.newPage();
      // a page may name its own width, as a phone's
      if (page.width) await tab.setViewportSize({ width: page.width, height: plan.height });
      await tab.clock.setFixedTime(new Date(NOW));
      await tab.goto(origin + page.path, { waitUntil: page.until ? 'load' : 'networkidle' });
      // a picture of a moment, taken as soon as the page shows it
      if (page.until) await tab.locator(page.until).first().waitFor();
      for (const name of page.press ?? []) {
        // a button or a tab, the first match: two forms of the same length share a
        // reveal label
        const by = (role) => tab.getByRole(role, { name, exact: true });
        await by('button').or(by('tab')).first().click();
        await tab.waitForLoadState('networkidle');
        await tab.waitForTimeout(300);
      }
      // the pointer leaves no hover behind, a press's scroll is undone so the sticky
      // bars sit in place, and the fonts and transitions settle
      await tab.mouse.move(0, plan.height - 1);
      await tab.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await tab.evaluate(() => document.fonts.ready);
      if (!page.until) await tab.waitForTimeout(600);
      await tab.screenshot({ path: join(out, `${page.name}-${theme}.png`), fullPage: true, animations: 'disabled' });
      await context.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}

const rows = plan.pages.map((p) => `| \`${p.path}\` | \`${p.name}-<theme>.png\` | ${p.shows} |`);
writeFileSync(join(out, 'README.md'), `# ${plan.group}

The app's key pages at ${plan.width}px wide unless a row names a phone's width, full page, in the light and the dark
theme. The app is run on invented fixture data (\`.design-sync/pages/fixtures.mjs\`),
so a picture shows the current components and layout, never real content. Every
sync replaces these pictures.

| Route | Pictures | What the fixture shows |
|---|---|---|
${rows.join('\n')}
`);

if (missing.size) {
  console.error(`no fixture for: ${[...missing].join(', ')}`);
  process.exit(1);
}
console.log(`captured ${plan.pages.length * plan.themes.length} pictures in ${plan.out}`);
