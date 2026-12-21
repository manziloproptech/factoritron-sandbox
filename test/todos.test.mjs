import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addTodo,
  countLabel,
  nextId,
  openCount,
  parseTodos,
  removeTodo,
  serializeTodos,
  toggleTodo,
} from '../web/todos.mjs'

test('addTodo adds an open item with the next id and trimmed text', () => {
  const todos = addTodo(addTodo([], 'Buy milk'), '  Walk the dog  ')
  assert.deepEqual(todos, [
    { id: 1, text: 'Buy milk', done: false },
    { id: 2, text: 'Walk the dog', done: false },
  ])
})

test('addTodo ignores blank text', () => {
  const todos = [{ id: 1, text: 'Buy milk', done: false }]
  assert.equal(addTodo(todos, ''), todos)
  assert.equal(addTodo(todos, '   '), todos)
})

test('addTodo leaves the list it was given alone', () => {
  const todos = []
  addTodo(todos, 'Buy milk')
  assert.deepEqual(todos, [])
})

test('nextId is one more than the largest id, even after a delete', () => {
  assert.equal(nextId([]), 1)
  assert.equal(nextId([{ id: 3 }, { id: 1 }]), 4)
})

test('toggleTodo ticks and unticks one item', () => {
  const todos = addTodo(addTodo([], 'a'), 'b')
  const ticked = toggleTodo(todos, 1)
  assert.deepEqual(
    ticked.map((todo) => todo.done),
    [true, false],
  )
  assert.deepEqual(toggleTodo(ticked, 1), todos)
})

test('removeTodo removes only the item with that id', () => {
  const todos = addTodo(addTodo(addTodo([], 'a'), 'b'), 'c')
  assert.deepEqual(
    removeTodo(todos, 2).map((todo) => todo.text),
    ['a', 'c'],
  )
})

test('openCount counts items not yet done', () => {
  const todos = toggleTodo(addTodo(addTodo([], 'a'), 'b'), 1)
  assert.equal(openCount(todos), 1)
  assert.equal(openCount([]), 0)
})

test('countLabel says item for one and items otherwise', () => {
  assert.equal(countLabel(0), '0 items left')
  assert.equal(countLabel(1), '1 item left')
  assert.equal(countLabel(2), '2 items left')
})

test('parseTodos reads back what serializeTodos wrote', () => {
  const todos = toggleTodo(addTodo(addTodo([], 'a'), 'b'), 2)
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
