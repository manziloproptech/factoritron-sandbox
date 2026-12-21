// Wires the list rules in todos.mjs to the page and to localStorage.
import {
  STORAGE_KEY,
  addTodo,
  countLabel,
  openCount,
  parseTodos,
  removeTodo,
  serializeTodos,
  toggleTodo,
} from './todos.mjs'

const form = document.querySelector('#new-todo')
const input = document.querySelector('#new-todo-text')
const list = document.querySelector('#todo-list')
const empty = document.querySelector('#empty')
const count = document.querySelector('#count')

let todos = parseTodos(localStorage.getItem(STORAGE_KEY))

function save() {
  localStorage.setItem(STORAGE_KEY, serializeTodos(todos))
}

function render() {
  list.replaceChildren(...todos.map(renderItem))
  empty.hidden = todos.length > 0
  count.textContent = countLabel(openCount(todos))
}

function renderItem(todo) {
  const item = document.createElement('li')
  item.className = todo.done ? 'todo done' : 'todo'
  item.dataset.id = String(todo.id)

  const checkbox = document.createElement('input')
  checkbox.type = 'checkbox'
  checkbox.checked = todo.done
  checkbox.id = `todo-${todo.id}`
  checkbox.addEventListener('change', () => update(toggleTodo(todos, todo.id)))

  const label = document.createElement('label')
  label.htmlFor = checkbox.id
  label.textContent = todo.text

  const remove = document.createElement('button')
  remove.type = 'button'
  remove.className = 'delete'
  remove.textContent = 'Delete'
  remove.setAttribute('aria-label', `Delete "${todo.text}"`)
  remove.addEventListener('click', () => update(removeTodo(todos, todo.id)))

  item.append(checkbox, label, remove)
  return item
}

function update(next) {
  todos = next
  save()
  render()
}

form.addEventListener('submit', (event) => {
  event.preventDefault()
  update(addTodo(todos, input.value))
  input.value = ''
  input.focus()
})

render()
