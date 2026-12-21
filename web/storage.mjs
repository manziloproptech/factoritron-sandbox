// This file is the stored format: how the list is kept in localStorage.
// A change that lists already saved can't be read with needs a migration. A revert can't undo
// one: once a browser has saved in the new format, going back to the old code can't read it.

export const STORAGE_KEY = 'factoritron-sandbox.todos'

// The filter chosen under the list, kept apart from the list under a key of its own.
export const FILTER_KEY = 'factoritron-sandbox.filter'
const FILTER_NAMES = ['all', 'open', 'done']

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

// `storage` is the page's localStorage, or anything with the same getItem and setItem.
export function loadTodos(storage) {
  return parseTodos(storage.getItem(STORAGE_KEY))
}

export function saveTodos(storage, todos) {
  storage.setItem(STORAGE_KEY, serializeTodos(todos))
}

// Applies `change` to the list as it is stored now, saves the result and returns it. Another
// tab may have saved since this one loaded, so a change never starts from an older copy.
export function updateTodos(storage, change) {
  const todos = change(loadTodos(storage))
  saveTodos(storage, todos)
  return todos
}

// The filter chosen last, or `all` if none was saved or it isn't one the page knows.
export function loadFilter(storage) {
  const filter = storage.getItem(FILTER_KEY)
  return FILTER_NAMES.includes(filter) ? filter : 'all'
}

export function saveFilter(storage, filter) {
  storage.setItem(FILTER_KEY, filter)
}
