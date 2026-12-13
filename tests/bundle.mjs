import { loadEnv } from 'vite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
const root = 'dist/assets/'
const files = fs.readdirSync(root)
const initial = files.find((f) => /^index-.*\.js$/.test(f))
const gemini = files.find((f) => /^gemini-.*\.js$/.test(f))
const env = loadEnv('production', process.cwd(), 'VITE_')
const keys = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
  'VITE_GEMINI_MODEL',
  'VITE_RECAPTCHA_SITE_KEY',
]
const ready = keys.every((k) => !!env[k])
assert.ok(initial, 'Missing application module')
if (ready) assert.ok(gemini, 'Configured AI must have its own module')
else assert.ok(!gemini, 'Skip unused AI code in local mode')
const html = fs.readFileSync('dist/index.html', 'utf8')
if (ready) assert.ok(!html.includes(gemini), 'Do not preload Gemini')
const code = fs.readFileSync(root + initial, 'utf8')
assert.doesNotMatch(
  code,
  /Check mobile layouts|Run local accessibility check|firebasevertexai\.googleapis\.com|FIREBASE_APPCHECK_DEBUG_TOKEN|VITE_APPCHECK_DEBUG|ensureAppCheckDebugReady/,
)
const size = gzipSync(code).byteLength
assert.ok(size < 110000, 'Initial JS exceeded the project budget')
for (const name of files.filter((n) => n.endsWith('.js'))) {
  const code = fs.readFileSync(root + name, 'utf8')
  assert.doesNotMatch(
    code,
    /-----BEGIN PRIVATE KEY-----|VITE_GEMINI_API_KEY|VITE_GOOGLE_API_KEY|FIREBASE_APPCHECK_DEBUG_TOKEN\s*=[^=]|VITE_APPCHECK_DEBUG|ensureAppCheckDebugReady/,
  )
}
console.log(
  'Initial JS gzip bytes',
  size,
  ready ? '| Separate Gemini module' : '| Unconfigured model excluded',
  '| Development checks excluded',
)
