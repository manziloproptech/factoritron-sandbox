// Copies web/ to dist/ and writes the version from package.json and the commit into the footer.
// If SANDBOX_BANNER is set, its text is shown as plain text in a banner at the top of the page.
// Vercel runs it through `npm run build` (see vercel.json).
import { execFileSync } from 'node:child_process'
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))

function currentCommit() {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
  } catch {
    return 'unknown'
  }
}

const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

function bannerText(text) {
  return (text ?? '').trim()
}

function bannerHtml(text) {
  const plain = bannerText(text)
  if (!plain) return ''
  return `<p id="banner" role="status">${plain.replace(/[&<>"']/g, (c) => escapes[c])}</p>`
}

// The line the build prints. It says whether a banner was written, so a deploy log shows it.
export function buildMessage({ outDir, version, commit, banner }) {
  const plain = bannerText(banner)
  return `Built v${version} (${commit}) into ${outDir}, ${plain ? `with the banner ${JSON.stringify(plain)}` : 'with no banner'}`
}

// Fills in the page's placeholders. With no banner, the whole placeholder line goes, so the page
// keeps no empty space for it. The line may end in LF or CRLF, as a checkout can have either.
export function renderPage(html, { version, commit, banner }) {
  const notice = bannerHtml(banner)
  return html
    .replaceAll('__VERSION__', version)
    .replaceAll('__COMMIT__', commit)
    .replace(/[ \t]*__BANNER__\r?\n/, (line) => (notice ? line.replace('__BANNER__', () => notice) : ''))
}

export function build({
  outDir = join(root, 'dist'),
  commit = currentCommit(),
  banner = process.env.SANDBOX_BANNER,
} = {}) {
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  rmSync(outDir, { recursive: true, force: true })
  cpSync(join(root, 'web'), outDir, { recursive: true })
  const page = join(outDir, 'index.html')
  writeFileSync(page, renderPage(readFileSync(page, 'utf8'), { version, commit, banner }))
  return { outDir, version, commit, banner: bannerText(banner) }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(buildMessage(build()))
}
