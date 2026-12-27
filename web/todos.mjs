// The to-do list's rules, with no DOM and no storage, so `node --test` can check them.
// How the list is saved is in storage.mjs.
// Every function returns a new list and leaves the one it was given alone.

// The next free id: one more than the largest id in the list.
export function nextId(todos) {
  return todos.reduce((max, todo) => Math.max(max, todo.id), 0) + 1
}

// A random whole number from 1 to below 2^52. The page gives new items one of these, so no tab, not
// even one opened later, gives a new item the id of one that was deleted. 2^52 leaves room for
// nextId to count up from it and stay a safe whole number.
export function randomId() {
  const [high, low] = crypto.getRandomValues(new Uint32Array(2))
  return (high >>> 12) * 2 ** 32 + low || 1
}

// Adds an item at the end, with `id` or else the next id. Blank text adds nothing. An id the
// list already has isn't used twice: the item gets the next id instead.
export function addTodo(todos, text, id = nextId(todos)) {
  const trimmed = String(text).trim()
  if (trimmed === '') return todos
  const free = todos.some((todo) => todo.id === id) ? nextId(todos) : id
  return [...todos, { id: free, text: trimmed, done: false }]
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

// The browser tab's title: "(3) Sandbox To-dos", or just "Sandbox To-dos" when nothing is open.
export function pageTitle(count) {
  return count > 0 ? `(${count}) Sandbox To-dos` : 'Sandbox To-dos'
}

// The page may show an item that another tab has since changed. These act on an item only if
// the list still has it, with the same id and text, so an old row can't change another item.
function isShown(todo, shown) {
  return todo.id === shown.id && todo.text === shown.text
}

// Sets an item open or done, rather than flipping it, so ticking twice keeps it ticked.
export function setDone(todos, shown, done) {
  return todos.map((todo) => (isShown(todo, shown) ? { ...todo, done } : todo))
}

export function removeShown(todos, shown) {
  return todos.filter((todo) => !isShown(todo, shown))
}

// The filters under the list: which items each one shows. `all` is the first one chosen.
export const FILTERS = [
  { name: 'all', label: 'All', shows: () => true },
  { name: 'open', label: 'Open', shows: (todo) => !todo.done },
  { name: 'done', label: 'Done', shows: (todo) => todo.done },
]

// The items the filter shows. An unknown filter shows them all.
export function filterTodos(todos, filter) {
  const { shows } = FILTERS.find((found) => found.name === filter) ?? FILTERS[0]
  return todos.filter(shows)
}

// What the page says when the filter shows nothing.
export function emptyLabel(todos, filter) {
  if (todos.length === 0) return 'Nothing to do.'
  if (filter === 'done') return 'Nothing done yet.'
  return 'Nothing left to do.'
}
