import test from 'node:test'
import assert from 'node:assert/strict'
import { addTodo, countLabel, emptyLabel, filterTodos, nextId, openCount, pageTitle, randomId, removeShown, removeTodo, setDone, toggleTodo } from '../web/todos.mjs'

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

test('setDone sets an item done or open, whatever it was', () => {
  const todos = [{ id: 1, text: 'a', done: true }]
  assert.deepEqual(setDone(todos, todos[0], true), todos)
  assert.deepEqual(setDone(todos, todos[0], false), [{ id: 1, text: 'a', done: false }])
})

test('setDone and removeShown leave alone an item that took the shown id', () => {
  const todos = [{ id: 1, text: 'bread', done: false }]
  const shown = { id: 1, text: 'milk', done: false }
  assert.deepEqual(setDone(todos, shown, true), todos)
  assert.deepEqual(removeShown(todos, shown), todos)
})

test('setDone and removeShown act on an item ticked or unticked since it was shown', () => {
  const todos = [{ id: 1, text: 'milk', done: false }]
  const shown = { id: 1, text: 'milk', done: true }
  assert.deepEqual(setDone(todos, shown, true), [{ id: 1, text: 'milk', done: true }])
  assert.deepEqual(removeShown(todos, shown), [])
})

test('addTodo uses the id it is given, unless the list has it already', () => {
  assert.deepEqual(addTodo([], 'milk', 7), [{ id: 7, text: 'milk', done: false }])
  assert.deepEqual(addTodo([{ id: 5, text: 'a', done: false }], 'b', 5)[1].id, 6)
})

test('randomId gives safe whole numbers from 1 to below 2^52 that differ', () => {
  const ids = Array.from({ length: 1000 }, randomId)
  for (const id of ids) assert.ok(Number.isSafeInteger(id) && id >= 1 && id < 2 ** 52, String(id))
  assert.equal(new Set(ids).size, ids.length)
  assert.ok(Number.isSafeInteger(nextId([{ id: 2 ** 52 }]) + 1000))
})

test('removeShown removes the item the page showed', () => {
  const todos = [{ id: 1, text: 'a', done: false }, { id: 2, text: 'b', done: false }]
  assert.deepEqual(removeShown(todos, { id: 1, text: 'a', done: false }), [todos[1]])
})

test('filterTodos shows every item under all, open items under open and done items under done', () => {
  const todos = [
    { id: 1, text: 'a', done: false },
    { id: 2, text: 'b', done: true },
    { id: 3, text: 'c', done: false },
  ]
  assert.deepEqual(filterTodos(todos, 'all'), todos)
  assert.deepEqual(filterTodos(todos, 'open'), [todos[0], todos[2]])
  assert.deepEqual(filterTodos(todos, 'done'), [todos[1]])
})

test('emptyLabel says why nothing is shown', () => {
  assert.equal(emptyLabel([], 'all'), 'Nothing to do.')
  assert.equal(emptyLabel([], 'open'), 'Nothing to do.')
  assert.equal(emptyLabel([], 'done'), 'Nothing to do.')
  assert.equal(emptyLabel([{ id: 1, text: 'a', done: true }], 'open'), 'Nothing left to do.')
  assert.equal(emptyLabel([{ id: 1, text: 'a', done: false }], 'done'), 'Nothing done yet.')
})

test('pageTitle puts the open count before the name, and leaves it out at none', () => {
  assert.equal(pageTitle(3), '(3) Sandbox To-dos')
  assert.equal(pageTitle(1), '(1) Sandbox To-dos')
  assert.equal(pageTitle(0), 'Sandbox To-dos')
})
