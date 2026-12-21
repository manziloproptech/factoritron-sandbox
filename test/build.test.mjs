import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build, buildMessage, renderPage } from '../scripts/build.mjs'

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

// A temporary dist/ folder, removed with its parent after the test.
function tempOutDir(t) {
  const parent = mkdtempSync(join(tmpdir(), 'sandbox-build-'))
  t.after(() => rmSync(parent, { recursive: true, force: true }))
  return join(parent, 'dist')
}

test('build copies the page and writes the version and commit into the footer', (t) => {
  const outDir = tempOutDir(t)

  build({ outDir, commit: 'abc1234' })

  const html = readFileSync(join(outDir, 'index.html'), 'utf8')
  assert.match(html, new RegExp(`<span id="version">v${version.replaceAll('.', '\\.')}</span>`))
  assert.match(html, /<span id="commit">abc1234<\/span>/)
  assert.doesNotMatch(html, /__VERSION__|__COMMIT__/)
  for (const file of ['app.js', 'todos.mjs', 'storage.mjs', 'style.css']) {
    assert.ok(existsSync(join(outDir, file)), `${file} is copied`)
  }
})

// Runs the test with SANDBOX_BANNER set to `value`, or unset when `value` is undefined, so the
// tests don't depend on the variable of the shell that runs them.
function withBannerEnv(t, value) {
  const before = process.env.SANDBOX_BANNER
  t.after(() => {
    if (before === undefined) delete process.env.SANDBOX_BANNER
    else process.env.SANDBOX_BANNER = before
  })
  if (value === undefined) delete process.env.SANDBOX_BANNER
  else process.env.SANDBOX_BANNER = value
}

function buildWith(t, banner) {
  withBannerEnv(t, undefined)
  const outDir = tempOutDir(t)
  build({ outDir, commit: 'abc1234', banner })
  return readFileSync(join(outDir, 'index.html'), 'utf8')
}

test('build writes the banner text into a banner at the top of the page', (t) => {
  const html = buildWith(t, 'Rehearsal day')
  assert.match(html, /<body>\s*<p id="banner" role="status">Rehearsal day<\/p>\s*<main>/)
  assert.doesNotMatch(html, /__BANNER__/)
})

test('build shows the banner text as plain text, not HTML', (t) => {
  const html = buildWith(t, '<b>Down</b> & "back" at 5\'')
  assert.match(html, /<p id="banner" role="status">&lt;b&gt;Down&lt;\/b&gt; &amp; &quot;back&quot; at 5&#39;<\/p>/)
  assert.doesNotMatch(html, /<b>Down/)
})

test('build leaves the banner out when there is no banner text, or it is empty', (t) => {
  for (const banner of [undefined, '', '   ']) {
    const html = buildWith(t, banner)
    assert.doesNotMatch(html, /id="banner"|__BANNER__/, `banner ${JSON.stringify(banner)}`)
    assert.match(html, /<body>\s*<main>/)
  }
})

test('build reads the banner text from SANDBOX_BANNER', (t) => {
  withBannerEnv(t, 'Rehearsal day')
  const outDir = tempOutDir(t)
  build({ outDir, commit: 'abc1234' })
  assert.match(readFileSync(join(outDir, 'index.html'), 'utf8'), /<p id="banner" role="status">Rehearsal day<\/p>/)

  delete process.env.SANDBOX_BANNER
  build({ outDir, commit: 'abc1234' })
  assert.doesNotMatch(readFileSync(join(outDir, 'index.html'), 'utf8'), /id="banner"/)
})

test('the banner placeholder is filled in or removed when the page has CRLF line endings', () => {
  const page = '<body>\r\n    __BANNER__\r\n    <main></main>\r\n</body>\r\n'
  const withBanner = renderPage(page, { version: '1.0.0', commit: 'abc1234', banner: 'Rehearsal day' })
  assert.equal(withBanner, '<body>\r\n    <p id="banner" role="status">Rehearsal day</p>\r\n    <main></main>\r\n</body>\r\n')
  const withoutBanner = renderPage(page, { version: '1.0.0', commit: 'abc1234', banner: '' })
  assert.equal(withoutBanner, '<body>\r\n    <main></main>\r\n</body>\r\n')
})

test('the build output says whether a banner was written, so a deploy log shows it', () => {
  const built = { outDir: 'dist', version: '1.0.0', commit: 'abc1234' }
  assert.equal(buildMessage({ ...built, banner: 'Rehearsal day' }), 'Built v1.0.0 (abc1234) into dist, with the banner "Rehearsal day"')
  for (const banner of [undefined, '', '   ']) {
    assert.equal(buildMessage({ ...built, banner }), 'Built v1.0.0 (abc1234) into dist, with no banner')
  }
})

test('build gives back the banner text it wrote', (t) => {
  withBannerEnv(t, undefined)
  assert.equal(build({ outDir: tempOutDir(t), commit: 'abc1234', banner: ' Rehearsal day ' }).banner, 'Rehearsal day')
  assert.equal(build({ outDir: tempOutDir(t), commit: 'abc1234', banner: '' }).banner, '')
})
