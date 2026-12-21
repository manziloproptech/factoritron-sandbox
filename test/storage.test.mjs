import test from 'node:test'
import assert from 'node:assert/strict'
import { FILTER_KEY, STORAGE_KEY, loadFilter, loadTodos, parseTodos, saveFilter, saveTodos, serializeTodos } from '../web/storage.mjs'

const todos = [
  { id: 1, text: 'a', done: false },
  { id: 2, text: 'b', done: true },
]

// A stand-in for localStorage: getItem gives null for a key that was never set.
function memoryStorage(initial = {}) {
  const items = new Map(Object.entries(initial))
  return {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, String(value)),
  }
}

test('the list is kept under the same key as before', () => {
  assert.equal(STORAGE_KEY, 'factoritron-sandbox.todos')
})

test('serializeTodos writes the list as a JSON array', () => {
  assert.equal(serializeTodos(todos), '[{"id":1,"text":"a","done":false},{"id":2,"text":"b","done":true}]')
})

test('parseTodos reads back what serializeTodos wrote', () => {
  assert.deepEqual(parseTodos(serializeTodos(todos)), todos)
})

test('parseTodos gives an empty list for missing or broken data', () => {
  assert.deepEqual(parseTodos(null), [])
  assert.deepEqual(parseTodos('not json'), [])
  assert.deepEqual(parseTodos('{"id":1}'), [])
})

test('parseTodos drops entries that are not to-dos', () => {
  const json = JSON.stringify([{ id: 1, text: 'a', done: false }, { id: 'x', text: 'b', done: false }, null, 'c'])
  assert.deepEqual(parseTodos(json), [{ id: 1, text: 'a', done: false }])
})

test('loadTodos gives an empty list when nothing is saved', () => {
  assert.deepEqual(loadTodos(memoryStorage()), [])
})

test('saveTodos writes under STORAGE_KEY and loadTodos reads it back', () => {
  const storage = memoryStorage()
  saveTodos(storage, todos)
  assert.equal(storage.getItem(STORAGE_KEY), serializeTodos(todos))
  assert.deepEqual(loadTodos(storage), todos)
})

test('loadTodos reads a list saved by the earlier version of the page', () => {
  const saved = '[{"id":3,"text":"Buy milk","done":true}]'
  assert.deepEqual(loadTodos(memoryStorage({ [STORAGE_KEY]: saved })), [{ id: 3, text: 'Buy milk', done: true }])
})

test('the chosen filter is kept under its own key, and anything unknown reads as all', () => {
  assert.equal(FILTER_KEY, 'factoritron-sandbox.filter')
  const storage = memoryStorage()
  assert.equal(loadFilter(storage), 'all')
  saveFilter(storage, 'done')
  assert.equal(storage.getItem(FILTER_KEY), 'done')
  assert.equal(loadFilter(storage), 'done')
  assert.equal(loadFilter(memoryStorage({ [FILTER_KEY]: 'nope' })), 'all')
  assert.equal(storage.getItem(STORAGE_KEY), null, 'the list itself is left alone')
})
