// Two tabs of the same browser share one localStorage. Each change must start from what is
// stored now, not from the copy the tab loaded, or one tab saves over the other's change.
import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTodos, updateTodos } from '../web/storage.mjs'
import { addTodo, removeTodo, toggleTodo } from '../web/todos.mjs'

function memoryStorage() {
  const items = new Map()
  return {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, String(value)),
  }
}

test('an item added in another tab is kept when you add one here', () => {
  const storage = memoryStorage()
  // Both tabs are open before either adds anything.
  updateTodos(storage, (todos) => addTodo(todos, 'milk')) // tab 1
  updateTodos(storage, (todos) => addTodo(todos, 'bread')) // tab 2
  assert.deepEqual(loadTodos(storage), [
    { id: 1, text: 'milk', done: false },
    { id: 2, text: 'bread', done: false },
  ])
})

test('updateTodos gives back the list it saved', () => {
  const storage = memoryStorage()
  const saved = updateTodos(storage, (todos) => addTodo(todos, 'milk'))
  assert.deepEqual(saved, loadTodos(storage))
})

test('ticking in one tab does not bring back an item deleted in the other', () => {
  const storage = memoryStorage()
  updateTodos(storage, (todos) => addTodo(addTodo(todos, 'milk'), 'bread'))
  updateTodos(storage, (todos) => removeTodo(todos, 1)) // tab 1 deletes milk
  updateTodos(storage, (todos) => toggleTodo(todos, 2)) // tab 2 ticks bread
  assert.deepEqual(loadTodos(storage), [{ id: 2, text: 'bread', done: true }])
})

test('deleting in one tab does not undo a tick made in the other', () => {
  const storage = memoryStorage()
  updateTodos(storage, (todos) => addTodo(addTodo(todos, 'milk'), 'bread'))
  updateTodos(storage, (todos) => toggleTodo(todos, 1)) // tab 1 ticks milk
  updateTodos(storage, (todos) => removeTodo(todos, 2)) // tab 2 deletes bread
  assert.deepEqual(loadTodos(storage), [{ id: 1, text: 'milk', done: true }])
})
