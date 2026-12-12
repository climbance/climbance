// From web/, run node tests/offline.mjs with the browser dependency from tools/diagrams.
import assert from 'node:assert/strict'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { build } from 'vite'

const { default: puppeteer } = createRequire(new URL('../../tools/diagrams/package.json', import.meta.url))('puppeteer')
const dir = await mkdtemp(join(tmpdir(), 'climb-offline-'))
const snapshot = JSON.parse(await readFile('../tests/fixtures/knowledge/module-order.json'))
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json' }
const expires = new Date(Date.now() + 3600000).toISOString()
let version = 'A'
let fault
let disconnected = false
let rejectSync = true
let account = 'u'
const uploads = []
const errors = []
const server = createServer(async (req, res) => {
  if (disconnected) return res.destroy()
  const path = new URL(req.url, 'http://localhost').pathname
  if (path.startsWith('/api/')) {
    res.setHeader('Content-Type', 'application/json')
    if (path === '/api/me') {
      if (!account) return res.writeHead(401).end('{"detail":"signed out"}')
      res.setHeader('X-Session-Expires', expires)
      return res.end(JSON.stringify({ user_id: account, email: null, accounts: [], author: false }))
    }
    if (path === '/api/knowledge/snapshot') return res.end(JSON.stringify(snapshot))
    if (path === '/api/knowledge/sync') {
      if (rejectSync) return res.writeHead(503).end('{}')
      let body = ''
      for await (const chunk of req) body += chunk
      const { user_id, records } = JSON.parse(body)
      assert.equal(user_id, account)
      uploads.push(...records)
      return res.end(JSON.stringify({ user_id, records: [], refused: [], cursor: {} }))
    }
    if (path === '/api/board') return res.end('{"cards":[]}')
    if (path === '/api/cards') return res.end('[]')
    return res.writeHead(404).end('{}')
  }
  if (fault && path.includes('/QueuePage-')) {
    if (fault === 'interrupted') return res.destroy()
    return res.writeHead(200, { 'Content-Type': 'text/html' }).end('<html>missing</html>')
  }
  const file = extname(path) ? path : '/index.html'
  try {
    const content = await readFile(join(dir, version, file))
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' })
    res.end(content)
  } catch {
    res.writeHead(404).end()
  }
})

async function update(page) {
  return page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    const installing = new Promise(resolve => reg.addEventListener('updatefound', () => {
      const worker = reg.installing
      worker.addEventListener('statechange', () => {
        if (['installed', 'redundant'].includes(worker.state)) resolve(worker.state)
      })
    }, { once: true }))
    await reg.update()
    return Promise.race([installing, new Promise(resolve => setTimeout(() => resolve('timeout'), 12000))])
  })
}

let browser
try {
  for (const name of ['A', 'B']) {
    await build({ logLevel: 'error', define: { __BUILT__: JSON.stringify(name) }, build: { outDir: join(dir, name) } })
  }
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const origin = 'http://127.0.0.1:' + server.address().port
  browser = await puppeteer.launch({ headless: true, pipe: true })
  console.log(await browser.version())
  const open = async (path, offline = false) => {
    const page = await browser.newPage()
    page.setDefaultTimeout(10000)
    if (offline) await page.setOfflineMode(true)
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(origin + path)
    return page
  }
  const { start_url: start } = JSON.parse(await readFile(join(dir, 'A/manifest.webmanifest')))
  const first = await open(start)
  await first.evaluate(async () => { await navigator.serviceWorker.ready })
  await first.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await first.waitForFunction(() => document.querySelector('a[href*="/knowledge/"]'))
  const script = page => page.evaluate(() => document.querySelector('script[src]').src)
  await first.waitForFunction(() => document.body.innerText.includes('First sync incomplete'))
  rejectSync = false
  await first.locator('::-p-text(Retry sync)').click()
  await first.waitForFunction(() => !document.body.innerText.includes('First sync incomplete'))
  await first.click('button[aria-label="Account"]')
  await first.waitForFunction(() => document.body.innerText.includes('Fundamentals available offline'))
  assert.match(await first.evaluate(() => document.body.innerText), /Last synced/)
  const old = await script(first)
  const initial = await first.evaluate(async () => {
    const keys = await caches.keys()
    const urls = (await (await caches.open(keys[0])).keys()).map(r => new URL(r.url).pathname)
    return { keys, urls }
  })
  assert.equal(initial.keys.length, 1)
  assert(!initial.urls.some(path => path.startsWith('/api/')))
  assert(initial.urls.some(path => path.includes('/QueuePage-')))
  await first.close()
  disconnected = true
  const a = await open(start)
  await a.setViewport({ width: 390, height: 844 })
  await a.waitForSelector('main a[href="/knowledge"]')
  assert.equal(await script(a), old)
  assert(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await a.click('main a[href="/knowledge"]')
  await a.waitForSelector('a[href="/knowledge/python"]')
  const second = await open('/knowledge/python/study')
  await second.waitForFunction(() => document.body.innerText.includes('Which is correct?'))
  await second.keyboard.press('1')
  await second.keyboard.press('Enter')
  await second.waitForFunction(() => document.body.innerText.includes('pending'))
  const draft = 'climb:user:u:problem:sample:draft'
  await a.evaluate(key => {
    localStorage.setItem(key, JSON.stringify({ code: 'return 42', at: new Date().toISOString(), sitting: null }))
  }, draft)
  await second.evaluate(() => { window.inPractice = true })
  console.log('Offline launch, previously unopened module, pending answer and draft')
  disconnected = false
  rejectSync = true
  version = 'B'
  for (fault of ['interrupted', 'html']) {
    assert.equal(await update(a), 'redundant', fault)
    assert.equal(await script(a), old)
    assert.equal(await script(second), old)
  }
  fault = undefined
  console.log('Rejected interrupted download and HTML substituted for JavaScript')
  disconnected = true
  await a.goto(origin + '/knowledge/python/exam')
  assert.equal(await script(a), old)
  await a.waitForSelector('[role="dialog"]')
  disconnected = false
  assert.equal(await update(a), 'installed')
  await second.evaluate(() => window.dispatchEvent(new Event('vite:preloadError', { cancelable: true })))
  await a.close()
  await second.waitForFunction(() => document.body.innerText.includes('pending'))
  assert.equal(await second.evaluate(async () => (await navigator.serviceWorker.ready).waiting?.state), 'installed')
  assert.equal(await script(second), old)
  assert.equal(await second.evaluate(() => window.inPractice), true)
  await second.close()
  disconnected = true
  const b = await open('/knowledge', true)
  assert.notEqual(await script(b), old)
  await b.waitForFunction(() => document.body.innerText.includes('pending'))
  assert.equal(await b.evaluate(key => JSON.parse(localStorage.getItem(key)).code, draft), 'return 42')
  assert.equal(await b.evaluate(async () => (await caches.keys()).length), 1)
  console.log('Both windows closed, B relaunched offline with draft and pending answer')
  disconnected = false
  await b.setOfflineMode(false)
  await b.waitForFunction(() => document.body.innerText.includes('Sync failed'))
  assert.match(await b.evaluate(() => document.body.innerText), /pending/)
  rejectSync = false
  await b.locator('::-p-text(Retry sync)').click()
  await b.waitForFunction(() => !document.body.innerText.includes('pending'))
  assert.equal(uploads.filter(line => line.kind === 'attempt').length, 1)
  console.log('Failed sync preserved pending work, reconnect synced the answer once')
  await b.setOfflineMode(true)
  await b.goto(origin + '/knowledge/python/study')
  await b.waitForFunction(() => document.body.innerText.includes('Which is correct?'))
  await b.keyboard.press('1')
  await b.keyboard.press('Enter')
  await b.waitForFunction(() => document.body.innerText.includes('pending'))
  account = 'other'
  const switched = b.waitForNavigation()
  const other = await open('/knowledge')
  await switched
  await other.waitForSelector('a[href="/knowledge/python"]')
  await b.waitForFunction(() => !document.body.innerText.includes('pending'))
  assert.equal(uploads.filter(line => line.kind === 'attempt').length, 1)
  account = ''
  await other.reload()
  await other.waitForFunction(() => location.pathname === '/login')
  await other.close()
  const locked = await open('/knowledge', true)
  await locked.waitForFunction(() => document.body.innerText.includes('Connect to sign in'))
  assert.equal(await locked.$('a[href="/knowledge/python"]'), null)
  assert.deepEqual(errors, [])
  console.log('Switch in another tab isolated the account and HTTP 401 locked offline access')
} finally {
  await browser?.close()
  server.close()
  await rm(dir, { recursive: true, force: true })
}
