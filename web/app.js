// Wires the list rules in todos.mjs to the page, and saves the list to localStorage through storage.mjs.
import { STORAGE_KEY, loadFilter, loadTodos, saveFilter, updateTodos } from './storage.mjs'
import { FILTERS, addTodo, countLabel, emptyLabel, filterTodos, openCount, pageTitle, randomId, removeShown, setDone } from './todos.mjs'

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

// The picture chosen for each item, by id, as an address of the file in this page's memory.
// Pictures are never saved, so a reload starts with none and leaves the list as it was.
const pictures = new Map()

// Each shown item's checkbox, Delete button and picture button, by id, so the focus can be put back after a render.
let controls = new Map()

// Which list control has the focus, as the item's id and 'checkbox', 'delete' or 'picture', or null.
function focusedControl() {
  for (const [id, row] of controls) {
    if (document.activeElement === row.checkbox) return { id, control: 'checkbox' }
    if (document.activeElement === row.remove) return { id, control: 'delete' }
    if (document.activeElement === row.chooser) return { id, control: 'picture' }
  }
  return null
}

// Redrawing the list takes away the control that had the focus. This puts the focus back on the
// same control of the same item. If this tab ticked or deleted the item (`acted`, its id) and the
// item is no longer shown, the focus goes to the next shown item's Delete button, else the one
// before it, else the New to-do box. A change from another tab never moves it to another control.
function render(acted) {
  const focused = focusedControl()
  // A deleted item's picture is let go, so the page doesn't keep holding the file.
  for (const [id, url] of pictures) {
    if (!todos.some((todo) => String(todo.id) === id)) {
      URL.revokeObjectURL(url)
      pictures.delete(id)
    }
  }
  const before = [...controls.keys()]
  const shown = filterTodos(todos, filter)
  const rows = shown.map(renderItem)
  controls = new Map(rows.map(({ id, checkbox, remove, chooser }) => [id, { checkbox, remove, chooser }]))
  list.replaceChildren(...rows.map(({ item }) => item))
  if (focused) {
    const row = controls.get(focused.id)
    if (row) {
      ;({ checkbox: row.checkbox, delete: row.remove, picture: row.chooser })[focused.control].focus()
    } else if (focused.id === acted) {
      const at = before.indexOf(acted)
      const next =
        before.slice(at + 1).find((id) => controls.has(id)) ??
        before.slice(0, at).reverse().find((id) => controls.has(id)) ??
        controls.keys().next().value
      if (next === undefined) input.focus()
      else controls.get(next).remove.focus()
    }
  }
  empty.hidden = shown.length > 0
  empty.textContent = emptyLabel(todos, filter)
  // The count and the tab's title are every open item, whatever the filter shows.
  count.textContent = countLabel(openCount(todos))
  document.title = pageTitle(openCount(todos))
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
  checkbox.addEventListener('change', () => update((current) => setDone(current, todo, checkbox.checked), undefined, todo.id))

  const label = document.createElement('label')
  label.htmlFor = checkbox.id
  label.textContent = todo.text

  const remove = document.createElement('button')
  remove.type = 'button'
  remove.className = 'delete'
  remove.textContent = 'Delete'
  remove.setAttribute('aria-label', `Delete "${todo.text}"`)
  remove.addEventListener('click', () => update((current) => removeShown(current, todo), undefined, todo.id))

  const id = String(todo.id)
  const chooser = document.createElement('input')
  chooser.type = 'file'
  chooser.accept = 'image/*'
  chooser.className = 'picture'
  chooser.setAttribute('aria-label', `Choose a picture for "${todo.text}"`)
  chooser.addEventListener('change', () => {
    const [file] = chooser.files ?? []
    if (!file) return
    if (pictures.has(id)) URL.revokeObjectURL(pictures.get(id))
    pictures.set(id, URL.createObjectURL(file))
    render()
  })

  item.append(checkbox, label, remove, chooser)
  if (pictures.has(id)) {
    const picture = document.createElement('img')
    picture.src = pictures.get(id)
    picture.alt = `Picture for "${todo.text}"`
    item.append(picture)
  }
  return { id, item, checkbox, remove, chooser }
}

// Changes start from what is stored now, so a change made in another tab isn't saved over.
// The lock makes a change in another tab wait until this one is saved, where the browser has it.
// If the save fails, the error is logged, the page shows the list as it was, and `failed` runs.
// `acted` is the id of the item the change ticks or deletes, if any, for where the focus goes.
function update(change, failed = () => {}, acted) {
  const run = () => {
    todos = updateTodos(localStorage, change)
    render(acted === undefined ? undefined : String(acted))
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
