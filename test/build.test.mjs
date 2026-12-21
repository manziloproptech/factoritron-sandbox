import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from '../scripts/build.mjs'

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

test('build copies the page and writes the version and commit into the footer', (t) => {
  const outDir = join(mkdtempSync(join(tmpdir(), 'sandbox-build-')), 'dist')
  t.after(() => rmSync(outDir, { recursive: true, force: true }))

  build({ outDir, commit: 'abc1234' })

  const html = readFileSync(join(outDir, 'index.html'), 'utf8')
  assert.match(html, new RegExp(`<span id="version">v${version.replaceAll('.', '\\.')}</span>`))
  assert.match(html, /<span id="commit">abc1234<\/span>/)
  assert.doesNotMatch(html, /__VERSION__|__COMMIT__/)
  for (const file of ['app.js', 'todos.mjs', 'storage.mjs', 'style.css']) {
    assert.ok(existsSync(join(outDir, file)), `${file} is copied`)
  }
})
