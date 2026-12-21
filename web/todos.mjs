// The to-do list's rules, with no DOM and no storage, so `node --test` can check them.
// Every function returns a new list and leaves the one it was given alone.

export const STORAGE_KEY = 'factoritron-sandbox.todos'

// The next free id: one more than the largest id in the list.
export function nextId(todos) {
  return todos.reduce((max, todo) => Math.max(max, todo.id), 0) + 1
}

// Adds an item at the end. Blank text adds nothing.
export function addTodo(todos, text) {
  const trimmed = String(text).trim()
  if (trimmed === '') return todos
  return [...todos, { id: nextId(todos), text: trimmed, done: false }]
}

// Ticks an open item, or unticks a done one.
export function toggleTodo(todos, id) {
  return todos.map((todo) => (todo.id === id ? { ...todo, done: !todo.done } : todo))
}

export function removeTodo(todos, id) {
  return todos.filter((todo) => todo.id !== id)
}

export function openCount(todos) {
  return todos.filter((todo) => !todo.done).length
}

// "1 item left", "3 items left".
export function countLabel(count) {
  return `${count} ${count === 1 ? 'item' : 'items'} left`
}

// Reads the list back from storage. Anything that isn't a list of to-dos gives an empty list.
export function parseTodos(json) {
  let value
  try {
    value = JSON.parse(json)
  } catch {
    return []
  }
  if (!Array.isArray(value)) return []
  return value.filter(
    (todo) =>
      todo !== null &&
      typeof todo === 'object' &&
      Number.isInteger(todo.id) &&
      typeof todo.text === 'string' &&
      typeof todo.done === 'boolean',
  )
}

export function serializeTodos(todos) {
  return JSON.stringify(todos)
}
