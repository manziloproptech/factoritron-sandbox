// Copies web/ to dist/ and writes the version from package.json and the commit into the footer.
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

export function build({ outDir = join(root, 'dist'), commit = currentCommit() } = {}) {
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  rmSync(outDir, { recursive: true, force: true })
  cpSync(join(root, 'web'), outDir, { recursive: true })
  const page = join(outDir, 'index.html')
  const html = readFileSync(page, 'utf8').replaceAll('__VERSION__', version).replaceAll('__COMMIT__', commit)
  writeFileSync(page, html)
  return { outDir, version, commit }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { outDir, version, commit } = build()
  console.log(`Built v${version} (${commit}) into ${outDir}`)
}
