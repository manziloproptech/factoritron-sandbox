// Wires the list rules in todos.mjs to the page, and saves the list to localStorage through storage.mjs.
import { STORAGE_KEY, loadFilter, loadTodos, saveFilter, updateTodos } from './storage.mjs'
import { FILTERS, addTodo, countLabel, emptyLabel, filterTodos, openCount, randomId, removeShown, setDone } from './todos.mjs'

const form = document.querySelector('#new-todo')
const input = document.querySelector('#new-todo-text')
const list = document.querySelector('#todo-list')
const empty = document.querySelector('#empty')
const count = document.querySelector('#count')
const filters = document.querySelector('#filters')

let todos = loadTodos(localStorage)
let filter = loadFilter(localStorage)

const filterButtons = FILTERS.map(({ name, label }) => {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = label
  button.addEventListener('click', () => {
    filter = name
    // The filter is only a convenience: if it can't be saved, the page still uses it.
    try {
      saveFilter(localStorage, filter)
    } catch (error) {
      console.error('The filter could not be saved.', error)
    }
    render()
  })
  return { name, button }
})
filters.replaceChildren(...filterButtons.map(({ button }) => button))

function render() {
  const shown = filterTodos(todos, filter)
  list.replaceChildren(...shown.map(renderItem))
  empty.hidden = shown.length > 0
  empty.textContent = emptyLabel(todos, filter)
  // The count is every open item, whatever the filter shows.
  count.textContent = countLabel(openCount(todos))
  for (const { name, button } of filterButtons) button.setAttribute('aria-pressed', String(name === filter))
}

function renderItem(todo) {
  const item = document.createElement('li')
  item.className = todo.done ? 'todo done' : 'todo'
  item.dataset.id = String(todo.id)

  const checkbox = document.createElement('input')
  checkbox.type = 'checkbox'
  checkbox.checked = todo.done
  checkbox.id = `todo-${todo.id}`
  checkbox.addEventListener('change', () => update((current) => setDone(current, todo, checkbox.checked)))

  const label = document.createElement('label')
  label.htmlFor = checkbox.id
  label.textContent = todo.text

  const remove = document.createElement('button')
  remove.type = 'button'
  remove.className = 'delete'
  remove.textContent = 'Delete'
  remove.setAttribute('aria-label', `Delete "${todo.text}"`)
  remove.addEventListener('click', () => update((current) => removeShown(current, todo)))

  item.append(checkbox, label, remove)
  return item
}

// Changes start from what is stored now, so a change made in another tab isn't saved over.
// The lock makes a change in another tab wait until this one is saved, where the browser has it.
// If the save fails, the error is logged, the page shows the list as it was, and `failed` runs.
function update(change, failed = () => {}) {
  const run = () => {
    todos = updateTodos(localStorage, change)
    render()
  }
  const saving = navigator.locks
    ? navigator.locks.request(STORAGE_KEY, run)
    : new Promise((resolve) => resolve(run()))
  saving.catch((error) => {
    console.error('The list could not be saved.', error)
    render()
    failed()
  })
}

form.addEventListener('submit', (event) => {
  event.preventDefault()
  const text = input.value
  input.value = ''
  input.focus()
  // A random id, so a row another tab still shows for a deleted item can't match the new one.
  // If the save fails, the draft comes back, unless something new was typed meanwhile.
  update(
    (current) => addTodo(current, text, randomId()),
    () => {
      if (input.value === '') input.value = text
    },
  )
})

// Another tab saved the list: show what it saved.
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY && event.key !== null) return
  todos = loadTodos(localStorage)
  render()
})

render()
