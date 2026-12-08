// Builds the design-system package the sync reads: the entry under
// .design-sync/src compiled by the web app's own Vite and Tailwind, plus .d.ts.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { build } from 'vite'

const here = dirname(fileURLToPath(import.meta.url))
const repo = resolve(here, '..')
const web = join(repo, 'web')
const pkg = join(here, '.cache', 'pkg')

rmSync(pkg, { recursive: true, force: true })
mkdirSync(pkg, { recursive: true })
writeFileSync(join(pkg, 'package.json'), JSON.stringify({
  name: 'climbance',
  version: '0.0.0',
  type: 'module',
  module: 'dist/index.js',
  types: 'types/.design-sync/src/index.d.ts',
}, null, 2))

await build({
  configFile: false,
  root: web,
  logLevel: 'warn',
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': join(web, 'src') } },
  define: { __BUILT__: JSON.stringify('design-sync') },
  build: {
    outDir: join(pkg, 'dist'),
    emptyOutDir: true,
    minify: false,
    copyPublicDir: false,
    cssCodeSplit: false,
    assetsInlineLimit: 0,
    lib: { entry: join(here, 'src', 'index.ts'), formats: ['es'], fileName: 'index', cssFileName: 'style' },
    rollupOptions: { external: [/^react(\/.*)?$/, /^react-dom(\/.*)?$/] },
  },
})

// lib mode inlines every font as base64; the sync ships fonts as files
const css = join(pkg, 'dist', 'style.css')
mkdirSync(join(pkg, 'dist', 'fonts'), { recursive: true })
writeFileSync(css, readFileSync(css, 'utf8').replace(
  /url\(["']?data:font\/([a-z0-9]+);base64,([A-Za-z0-9+/=]+)["']?\)/g,
  (_, ext, b64) => {
    const bytes = Buffer.from(b64, 'base64')
    const name = `${createHash('sha256').update(bytes).digest('hex').slice(0, 16)}.${ext}`
    writeFileSync(join(pkg, 'dist', 'fonts', name), bytes)
    return `url(./fonts/${name})`
  },
))

// a type error elsewhere in the workspace still emits every declaration; only a missing entry stops the build
try {
  execFileSync(join(web, 'node_modules', '.bin', 'tsc'), ['-p', join(here, 'tsconfig.dts.json')], { stdio: 'inherit' })
} catch {
  if (!existsSync(join(pkg, 'types', '.design-sync', 'src', 'index.d.ts'))) throw new Error('tsc emitted no declarations')
  console.warn('! tsc reported type errors; declarations emitted anyway')
}
// tsc keeps the `@/` alias in what it emits, and the sync reads the .d.ts tree as plain paths
const types = join(pkg, 'types')
const webTypes = join(types, 'web', 'src')
for (const entry of readdirSync(types, { recursive: true })) {
  if (!entry.endsWith('.d.ts')) continue
  const file = join(types, entry)
  const text = readFileSync(file, 'utf8')
  const fixed = text.replace(/(['"])@\/([^'"]+)\1/g, (_, q, rest) => {
    const rel = relative(dirname(file), join(webTypes, rest))
    return q + (rel.startsWith('.') ? rel : `./${rel}`) + q
  })
  if (fixed !== text) writeFileSync(file, fixed)
}

// the sync bundles React from here: one react-dom that matches react exactly.
// The root holds react-dom 19.3.1 beside react 19.3.0, and React refuses the pair
const nm = join(here, '.cache', 'react', 'node_modules')
rmSync(nm, { recursive: true, force: true })
for (const [name, from] of [['react', repo], ['react-dom', web], ['scheduler', repo]])
  cpSync(join(from, 'node_modules', name), join(nm, name), { recursive: true, dereference: true })

// The token pages read web/src/index.css, not the compiled copy: they take only plain
// colours, so each light-dark() becomes a light value on :root and a dark one under
// [data-theme='dark'], which is where index.css sets color-scheme
const source = readFileSync(join(web, 'src', 'index.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
// every top-level rule whose selector list names :root, as `:root, .scheme-dark`
const rootBody = [...source.matchAll(/^([^{}\s@][^{}]*)\{([\s\S]*?)^\}/gm)]
  .filter((m) => m[1].split(',').some((one) => one.trim() === ':root'))
  .map((m) => m[2])
  .join(';')
if (!rootBody) throw new Error('no :root block in web/src/index.css')
const topLevelSplit = (text) => {
  const parts = []
  let depth = 0, start = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++
    else if (text[i] === ')') depth--
    else if (text[i] === ',' && depth === 0) { parts.push(text.slice(start, i).trim()); start = i + 1 }
  }
  return [...parts, text.slice(start).trim()]
}
const light = [], dark = []
for (const decl of rootBody.split(';')) {
  const m = /^\s*(--[\w-]+)\s*:\s*([\s\S]+?)\s*$/.exec(decl)
  if (!m) continue
  const value = m[2].replace(/\s+/g, ' ')
  const pair = /^light-dark\((.*)\)$/.exec(value)
  if (!pair) { light.push([m[1], value]); continue }
  const [l, d] = topLevelSplit(pair[1])
  light.push([m[1], l])
  dark.push([m[1], d])
}
const themeOnly = [...source.matchAll(/^\s*(--(?:font-sans|font-mono|spacing-[\w-]+))\s*:\s*([^;]+);/gm)].map((m) => [m[1], m[2].trim()])

// The Typography page lists only font-size tokens, as sizes alone, so each role gets
// one; text- in its name would file it as a colour in the README
const roleSizes = ['display', 'headline', 'title', 'body', 'meta', 'micro', 'code', 'code-inline'].map((role) => {
  const value = new RegExp(`^\\s*--text-${role}\\s*:\\s*([^;]+);`, 'm').exec(source)?.[1].trim()
  if (!value) throw new Error(`--text-${role} is not in web/src/index.css`)
  return [`--font-size-${role}`, value]
})
// a style carries its size alone, so each role's line height, weight and tracking list
// beside it; code-inline's weight is set on its class rather than as a role token
const roleParts = ['display', 'headline', 'title', 'body', 'meta', 'micro', 'code', 'code-inline'].flatMap((role) => {
  const read = (part) => new RegExp(`^\\s*--text-${role}--${part}\\s*:\\s*([^;]+);`, 'm').exec(source)?.[1].trim()
  const weight = read('font-weight') ?? (role === 'code-inline' ? /\.code-inline \{[^}]*?font-weight:\s*(\d+);/.exec(source)?.[1] : undefined)
  return [
    ...(read('line-height') ? [[`--line-height-${role}`, read('line-height')]] : []),
    ...(weight ? [[`--font-weight-${role}`, weight]] : []),
    ...(read('letter-spacing') ? [[`--letter-spacing-${role}`, read('letter-spacing')]] : []),
  ]
})

// Each Geist face in the bundle carries a unicode-range, which the token pages cannot
// list; one face per family without it names the font there
const faces = []
for (const [family, file] of [
  ['Geist Variable', '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2'],
  ['Geist Mono Variable', '@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2'],
]) {
  const name = `${createHash('sha256').update(readFileSync(join(repo, 'node_modules', file))).digest('hex').slice(0, 16)}.woff2`
  if (!existsSync(join(pkg, 'dist', 'fonts', name))) throw new Error(`${file} is not among the bundle's fonts`)
  faces.push(`@font-face {\n  font-family: '${family}';\n  font-style: normal;\n  font-display: swap;\n  font-weight: 100 900;\n  src: url(../fonts/${name}) format('woff2-variations');\n}`)
}
const block = (selector, decls) => `${selector} {\n${decls.map(([n, v]) => `  ${n}: ${v};`).join('\n')}\n}`
const themeDir = join(nm, 'climbance-theme')
mkdirSync(themeDir, { recursive: true })
writeFileSync(join(themeDir, 'package.json'), JSON.stringify({ name: 'climbance-theme', version: '0.0.0' }, null, 2))
writeFileSync(join(themeDir, 'theme.css'), [
  '/* generated by .design-sync/build.mjs from web/src/index.css */',
  ...faces,
  block(':root', [...themeOnly, ...roleSizes, ...roleParts, ...light]),
  block(":root[data-theme='dark']", dark),
].join('\n\n') + '\n')

// the compiled copy keeps color-scheme, and the theme sheet alone declares the tokens
const compiled = readFileSync(css, 'utf8')
const compiledRoots = [...compiled.matchAll(/^([^{}\s@][^{}]*)\{\n[\s\S]*?^\}/gm)]
  .filter((m) => m[1].split(',').some((one) => one.trim() === ':root'))
  .map((m) => m[0])
if (!compiledRoots.some((one) => one.includes('color-scheme: light'))) throw new Error('no compiled :root block with color-scheme: light')
const strippedRoots = [...compiledRoots]
for (const [name] of light) {
  const at = strippedRoots.findIndex((one) => new RegExp(`^\\s*${name}:`, 'm').test(one))
  if (at < 0) throw new Error(`${name} is not in a compiled :root block`)
  strippedRoots[at] = strippedRoots[at].replace(new RegExp(`^\\s*${name}:[^;]*;\\n`, 'm'), '')
}
let sheet = compiledRoots.reduce((text, one, i) => text.replace(one, strippedRoots[i]), compiled)

// Tailwind's own --text-*, --color-* and --default-* (a font family named `family`)
// would list as tokens beside the roles. The
// reader skips :root:root, which still matches the root, so they move there
const theme = /^( {2}):root, :host \{\n([\s\S]*?)^\1\}/m.exec(sheet)
if (!theme) throw new Error('no compiled :root, :host theme block')
const hidden = theme[2].split('\n').filter((line) => /^\s*--(?:text|color|default)-/.test(line))
if (!hidden.length) throw new Error('no --text-*, --color-* or --default-* in the compiled theme block')
const kept = theme[2].split('\n').filter((line) => !/^\s*--(?:text|color|default)-/.test(line))
sheet = sheet.replace(theme[0], `  :root, :host {\n${kept.join('\n')}  }\n  :root:root {\n${hidden.join('\n')}\n  }`)
writeFileSync(css, sheet)

console.log(`built ${pkg}`)
