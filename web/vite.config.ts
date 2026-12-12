import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

// the API on the pages' origin, so no request crosses to another one
const api = { '/api': 'http://127.0.0.1:8000' }

// Include lazy routes and fonts even when the learner has only opened the home page.
const offline: Plugin = {
  name: 'offline',
  apply: 'build',
  writeBundle({ dir }, bundle) {
    if (!dir) throw new Error('Missing web output directory')
    const files = [...Object.keys(bundle), ...readdirSync('public')].sort()
    const assets = files.map((file) => {
      const hash = createHash('sha256').update(readFileSync(join(dir, file))).digest('base64')
      return ['/' + file, 'sha256-' + hash]
    })
    const source = readFileSync('service-worker.js', 'utf8')
    const version = createHash('sha256').update(source).update(JSON.stringify(assets)).digest('hex')
    writeFileSync(join(dir, 'sw.js'), `const version = '${version}', assets = ${JSON.stringify(assets)}\n${source}`)
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss(), offline],
  // the build an error report names, since every web build is version 0.0.0
  define: { __BUILT__: JSON.stringify(new Date().toISOString().slice(0, 16)) },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { proxy: api },
  preview: { proxy: api },
})
