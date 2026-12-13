import fs from 'node:fs'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
const path = 'portable/index.html'
const html = fs.readFileSync(path, 'utf8')
assert.doesNotMatch(html, /<script[^>]+\ssrc=|<link[^>]+rel="stylesheet"/i)
assert.doesNotMatch(
  html,
  /firebasevertexai\.googleapis\.com|Check mobile layouts|FIREBASE_APPCHECK_DEBUG_TOKEN|VITE_APPCHECK_DEBUG|ensureAppCheckDebugReady/,
)
const scripts = Array.from(html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi))
assert.equal(scripts.length, 1)
const syntax = spawnSync(process.execPath, ['--input-type=module', '--check'], {
  input: scripts[0][1],
  encoding: 'utf8',
})
assert.equal(syntax.status, 0, syntax.stderr?.slice(-600))
const notices = fs.readFileSync('public/THIRD-PARTY-NOTICES.txt', 'utf8')
fs.writeFileSync(
  path,
  html.replace(
    '</body>',
    () =>
      '<template id="notices">' +
      notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
      '</template></body>',
  ),
)
console.log('Portable HTML verified and notices embedded')
