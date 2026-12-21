// Serves the built site (run `npm run build` first; `npm run e2e` does) and fetches it
// as a browser would: the page, then every file it links to.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { serve } from '../scripts/serve.mjs'

const dist = fileURLToPath(new URL('../dist', import.meta.url))
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

const server = await serve(dist)
const base = `http://127.0.0.1:${server.address().port}/`
test.after(() => server.close())

test('the page loads and shows the released version', async () => {
  const response = await fetch(base)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /text\/html/)
  const html = await response.text()
  assert.match(html, /<title>Sandbox To-dos<\/title>/)
  assert.match(html, /<form id="new-todo">/)
  assert.ok(html.includes(`v${version}`), `footer shows v${version}`)
  assert.doesNotMatch(html, /__VERSION__|__COMMIT__/)
})

test('every script and stylesheet the page links to loads', async () => {
  const html = await (await fetch(base)).text()
  const linked = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1])
  assert.deepEqual(linked.sort(), ['app.js', 'style.css'])
  for (const path of [...linked, 'todos.mjs', 'storage.mjs']) {
    const response = await fetch(new URL(path, base))
    assert.equal(response.status, 200, path)
  }
})

test('the module the page imports runs the list rules', async () => {
  const { addTodo, countLabel, openCount, toggleTodo } = await import(pathToFileURL(`${dist}/todos.mjs`))
  const todos = toggleTodo(addTodo(addTodo([], 'Buy milk'), 'Walk the dog'), 1)
  assert.equal(countLabel(openCount(todos)), '1 item left')
})

test('the module the page imports saves and loads the list', async () => {
  const { loadTodos, saveTodos } = await import(pathToFileURL(`${dist}/storage.mjs`))
  const items = new Map()
  const storage = { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, value) }
  const todos = [{ id: 1, text: 'Buy milk', done: true }]
  saveTodos(storage, todos)
  assert.deepEqual(loadTodos(storage), todos)
})

test('a missing page is a 404', async () => {
  const response = await fetch(new URL('nope.html', base))
  assert.equal(response.status, 404)
})
