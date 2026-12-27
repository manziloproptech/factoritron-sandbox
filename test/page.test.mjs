// Loads web/app.js as two tabs of one browser, with a small stand-in for the DOM. Both tabs share
// one localStorage. As in a browser, a save in one tab sends a storage event to the other tabs,
// which arrives later: `deliver()` hands over the events that are waiting. The tabs also share
// navigator.locks: a lock one tab holds makes the others wait. `duringNextRead(action)` runs
// an action in the middle of the next read, as another tab could.
import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// app.js is an ES module in a package with no "type", so Node would have to guess what it is.
// A copy named app.mjs, beside the modules it imports, loads as a module on any Node version.
const web = fileURLToPath(new URL('../web/', import.meta.url))
const copy = mkdtempSync(join(tmpdir(), 'todo-page-'))
for (const file of ['storage.mjs', 'todos.mjs']) copyFileSync(join(web, file), join(copy, file))
copyFileSync(join(web, 'app.js'), join(copy, 'app.mjs'))
const app = pathToFileURL(join(copy, 'app.mjs')).href
test.after(() => rmSync(copy, { recursive: true, force: true }))

function element(tag) {
  const listeners = {}
  return {
    tag,
    children: [],
    dataset: {},
    attributes: {},
    value: '',
    checked: false,
    hidden: false,
    textContent: '',
    append(...children) {
      this.children.push(...children)
    },
    // As in a browser, taking away the focused control, or a row that holds it, drops the focus
    // to the page itself.
    replaceChildren(...children) {
      const focused = globalThis.document?.activeElement
      const had = this.contains(focused) && focused !== this
      this.children = children
      if (had && !this.contains(focused)) globalThis.document.activeElement = globalThis.document.body
    },
    contains(node) {
      return node === this || this.children.some((child) => child.contains?.(node))
    },
    setAttribute(name, value) {
      this.attributes[name] = value
    },
    addEventListener(type, listener) {
      ;(listeners[type] ??= []).push(listener)
    },
    dispatch(type, event = {}) {
      for (const listener of listeners[type] ?? []) listener({ preventDefault() {}, ...event })
    },
    focus() {
      globalThis.document.activeElement = this
    },
  }
}

// The clock stands still here: the time can repeat in a browser too, so new ids must not
// depend on it.
Date.now = () => 1700000000000

// Node has a navigator of its own that can't be set. Each tab sets its own instead.
Object.defineProperty(globalThis, 'navigator', { value: undefined, writable: true, configurable: true })

// Each tab loads its own copy of the page script.
let opened = 0

function browser() {
  const items = new Map()
  const tabs = []
  const waiting = []
  let active = null
  let onRead = null
  let saveFails = false
  const localStorage = {
    getItem(key) {
      const value = items.has(key) ? items.get(key) : null
      const action = onRead
      onRead = null
      action?.()
      return value
    },
    setItem(key, value) {
      if (saveFails) throw new Error('QuotaExceededError')
      items.set(key, String(value))
      for (const tab of tabs) if (tab !== active) waiting.push({ tab, event: { key } })
    },
  }
  // One queue for every tab, like a lock the browser holds for the whole site.
  let held = Promise.resolve()
  const idle = async () => {
    for (let seen; seen !== held; ) await (seen = held)
  }
  const lock = (callback) => {
    const run = held.then(callback)
    held = run.catch(() => {})
    return run
  }

  async function openTab() {
    const page = {
      '#new-todo': element('form'),
      '#new-todo-text': element('input'),
      '#todo-list': element('ul'),
      '#empty': element('p'),
      '#count': element('span'),
      '#filters': element('div'),
    }
    const tab = element('window')
    const body = element('body')
    const document = { querySelector: (selector) => page[selector], createElement: element, body, activeElement: body, title: 'Sandbox To-dos' }
    // Every action runs with this tab's globals, as it would in its own window.
    const navigator = { locks: { request: (name, callback) => lock(() => inTab(callback)) } }
    const inTab = (action) => {
      const before = { document: globalThis.document, window: globalThis.window, navigator: globalThis.navigator, active }
      Object.assign(globalThis, { document, window: tab, localStorage, navigator })
      active = tab
      try {
        return action()
      } finally {
        Object.assign(globalThis, { document: before.document, window: before.window, navigator: before.navigator })
        active = before.active
      }
    }
    tabs.push(tab)
    tab.inTab = inTab
    // The page script runs after this returns, so the tab's globals stay set while it loads.
    Object.assign(globalThis, { document, window: tab, localStorage, navigator })
    await import(`${app}?tab=${++opened}`)

    const row = (text) => {
      const found = page['#todo-list'].children.find((item) => item.children[1].textContent === text)
      assert.ok(found, `the tab shows "${text}"`)
      return found
    }
    return {
      add(text) {
        inTab(() => {
          page['#new-todo-text'].value = text
          page['#new-todo'].dispatch('submit')
        })
        return idle()
      },
      // A keyboard user moves to the control first: these focus it, then press it.
      tick(text) {
        inTab(() => {
          const checkbox = row(text).children[0]
          checkbox.focus()
          checkbox.checked = !checkbox.checked
          checkbox.dispatch('change')
        })
        return idle()
      },
      remove(text) {
        inTab(() => {
          const button = row(text).children[2]
          button.focus()
          button.dispatch('click')
        })
        return idle()
      },
      // Moves the focus to a row's checkbox or Delete button, without pressing it.
      focus(text, control) {
        inTab(() => row(text).children[control === 'checkbox' ? 0 : 2].focus())
      },
      // What has the focus: "checkbox milk", "Delete milk", "New to-do", or null for none.
      focused() {
        const active = document.activeElement
        if (active === page['#new-todo-text']) return 'New to-do'
        for (const item of page['#todo-list'].children) {
          const name = item.children[1].textContent
          if (active === item.children[0]) return `checkbox ${name}`
          if (active === item.children[2]) return `Delete ${name}`
          if (active === item.children[3]) return `picture ${name}`
        }
        return null
      },
      // Chooses a picture for an item with its picture button, as the file picker would.
      pick(text, file) {
        inTab(() => {
          const chooser = row(text).children.find((child) => child.type === 'file')
          assert.ok(chooser, `"${text}" has a picture button`)
          chooser.focus()
          chooser.files = [file]
          chooser.dispatch('change')
        })
      },
      // The address of the picture shown on an item, or null when it shows none.
      picture: (text) => row(text).children.find((child) => child.tag === 'img')?.src ?? null,
      chooser: (text) => row(text).children.find((child) => child.type === 'file'),
      draft: () => page['#new-todo-text'].value,
      // The filter buttons under the list, and which one is chosen.
      filters: () => page['#filters'].children.map((button) => button.textContent),
      chosen: () => page['#filters'].children.filter((button) => button.attributes['aria-pressed'] === 'true').map((button) => button.textContent),
      choose(name) {
        inTab(() => {
          const button = page['#filters'].children.find((found) => found.textContent === name)
          assert.ok(button, `the tab has a "${name}" filter`)
          button.dispatch('click')
        })
      },
      count: () => page['#count'].textContent,
      // The browser tab's title.
      title: () => document.title,
      // The text that says nothing is shown, or null when it is hidden.
      empty: () => (page['#empty'].hidden ? null : page['#empty'].textContent),
      // Types into the box, or presses Enter, without waiting for the save.
      type(text) {
        page['#new-todo-text'].value = text
      },
      submit() {
        inTab(() => page['#new-todo'].dispatch('submit'))
      },
      shown() {
        return page['#todo-list'].children.map((item) => ({
          text: item.children[1].textContent,
          done: item.children[0].checked,
        }))
      },
    }
  }

  function deliver() {
    for (const { tab, event } of waiting.splice(0)) tab.inTab(() => tab.dispatch('storage', event))
  }

  return {
    items,
    openTab,
    deliver,
    duringNextRead: (action) => (onRead = action),
    failSaves: (fails) => (saveFails = fails),
    // Another tab takes the lock and keeps it until the returned function is called.
    holdLock() {
      let release
      const held = new Promise((resolve) => (release = resolve))
      lock(() => held)
      return release
    },
  }
}

test('an item added in one tab and one added in the other are both kept, in both tabs', async () => {
  const { openTab, deliver } = browser()
  const one = await openTab()
  const two = await openTab()
  await one.add('milk')
  await two.add('bread')
  deliver()
  const both = [
    { text: 'milk', done: false },
    { text: 'bread', done: false },
  ]
  assert.deepEqual(one.shown(), both)
  assert.deepEqual(two.shown(), both)
  assert.deepEqual((await openTab()).shown(), both, 'after a reload')
})

test('ticking in one tab and deleting in the other keeps both changes', async () => {
  const { openTab, deliver } = browser()
  const one = await openTab()
  const two = await openTab()
  await one.add('milk')
  await one.add('bread')
  deliver()
  await one.tick('milk')
  await two.remove('bread')
  deliver()
  assert.deepEqual(one.shown(), [{ text: 'milk', done: true }])
  assert.deepEqual(two.shown(), [{ text: 'milk', done: true }])
})

test('ticking an item that the other tab already ticked leaves it ticked', async () => {
  const { openTab, deliver } = browser()
  const one = await openTab()
  const two = await openTab()
  await one.add('milk')
  deliver()
  await one.tick('milk')
  await two.tick('milk') // tab 2 still shows milk open
  deliver()
  assert.deepEqual((await openTab()).shown(), [{ text: 'milk', done: true }])
})

test('deleting an item that the other tab replaced leaves the new item alone', async () => {
  const { openTab, deliver } = browser()
  const one = await openTab()
  const two = await openTab()
  await one.add('milk')
  deliver()
  await one.remove('milk')
  await one.add('bread') // a new item where milk was
  await two.remove('milk') // tab 2 still shows milk
  deliver()
  assert.deepEqual((await openTab()).shown(), [{ text: 'bread', done: false }])
})

test('deleting an old done row leaves alone the same item added again as new', async () => {
  const { openTab, deliver } = browser()
  const one = await openTab()
  const two = await openTab()
  await one.add('milk')
  await one.tick('milk')
  deliver()
  await one.remove('milk')
  await one.add('milk') // a new, open milk with the same text
  await two.remove('milk') // tab 2 still shows the done milk
  deliver()
  assert.deepEqual((await openTab()).shown(), [{ text: 'milk', done: false }])
})

test('deleting an old row leaves alone the same item added again as new', async () => {
  const { openTab, deliver } = browser()
  const one = await openTab()
  const two = await openTab()
  await one.add('milk')
  deliver()
  await one.remove('milk')
  await one.add('milk') // a new milk with the same text and done state
  await two.remove('milk') // tab 2 still shows the old milk
  deliver()
  assert.deepEqual((await openTab()).shown(), [{ text: 'milk', done: false }])
})

test('a delete in one tab during a tick in the other is kept', async () => {
  const { openTab, deliver, duringNextRead } = browser()
  const one = await openTab()
  const two = await openTab()
  await one.add('milk')
  await one.add('bread')
  deliver()
  duringNextRead(() => one.remove('milk')) // tab 1 deletes while tab 2 reads the list
  await two.tick('bread')
  deliver()
  assert.deepEqual((await openTab()).shown(), [{ text: 'bread', done: true }])
})

test('deleting an item the other tab just ticked deletes it', async () => {
  const { openTab, deliver } = browser()
  const one = await openTab()
  const two = await openTab()
  await one.add('milk')
  deliver()
  await one.tick('milk')
  await two.remove('milk') // tab 2 still shows milk open
  deliver()
  assert.deepEqual((await openTab()).shown(), [])
})

test('an old row leaves alone the same item added again by a tab opened after the delete', async () => {
  const { openTab, deliver } = browser()
  const one = await openTab()
  const two = await openTab()
  await one.add('milk')
  deliver()
  await one.remove('milk')
  const three = await openTab() // opens on an empty list, so it never saw the old milk
  await three.add('milk')
  await two.remove('milk') // tab 2 still shows the old milk
  deliver()
  assert.deepEqual((await openTab()).shown(), [{ text: 'milk', done: false }])
})

test('a draft that could not be saved comes back to the box, and the error is handled', async () => {
  const { openTab, failSaves } = browser()
  const one = await openTab()
  const unhandled = []
  const record = (error) => unhandled.push(error)
  process.on('unhandledRejection', record)
  const logged = []
  const { error } = console
  console.error = (...args) => logged.push(args)
  try {
    failSaves(true)
    await one.add('milk')
    await new Promise((resolve) => setImmediate(resolve))
  } finally {
    process.off('unhandledRejection', record)
    console.error = error
  }
  assert.equal(one.draft(), 'milk')
  assert.deepEqual(one.shown(), [])
  assert.deepEqual(unhandled, [])
  assert.equal(logged.length, 1)
})

test('a new draft typed while an add waits for the lock is kept', async () => {
  const { openTab, holdLock } = browser()
  const one = await openTab()
  const release = holdLock()
  one.type('milk')
  one.submit()
  one.type('bread')
  release()
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(one.shown(), [{ text: 'milk', done: false }])
  assert.equal(one.draft(), 'bread')
})

test('pressing Enter twice while an add waits for the lock adds the item once', async () => {
  const { openTab, holdLock } = browser()
  const one = await openTab()
  const release = holdLock()
  one.type('milk')
  one.submit()
  one.submit()
  release()
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(one.shown(), [{ text: 'milk', done: false }])
})

test('the filters are All, Open and Done, and All is chosen at first', async () => {
  const { openTab } = browser()
  const one = await openTab()
  assert.deepEqual(one.filters(), ['All', 'Open', 'Done'])
  assert.deepEqual(one.chosen(), ['All'])
  assert.equal(one.empty(), 'Nothing to do.')
})

test('Open shows only open items and Done only ticked ones, and the count counts every open item', async () => {
  const { openTab } = browser()
  const one = await openTab()
  await one.add('milk')
  await one.add('bread')
  await one.add('eggs')
  await one.tick('bread')
  one.choose('Open')
  assert.deepEqual(one.chosen(), ['Open'])
  assert.deepEqual(one.shown(), [
    { text: 'milk', done: false },
    { text: 'eggs', done: false },
  ])
  assert.equal(one.count(), '2 items left')
  one.choose('Done')
  assert.deepEqual(one.shown(), [{ text: 'bread', done: true }])
  assert.equal(one.count(), '2 items left')
  assert.equal(one.empty(), null)
  one.choose('All')
  assert.equal(one.shown().length, 3)
})

test('ticking under Open and unticking under Done take the item out of view at once', async () => {
  const { openTab } = browser()
  const one = await openTab()
  await one.add('milk')
  await one.add('bread')
  one.choose('Open')
  await one.tick('milk')
  assert.deepEqual(one.shown(), [{ text: 'bread', done: false }])
  assert.equal(one.count(), '1 item left')
  one.choose('Done')
  assert.deepEqual(one.shown(), [{ text: 'milk', done: true }])
  await one.tick('milk')
  assert.deepEqual(one.shown(), [])
  assert.equal(one.count(), '2 items left')
})

test('the chosen filter is kept after a reload', async () => {
  const { openTab } = browser()
  const one = await openTab()
  await one.add('milk')
  await one.tick('milk')
  one.choose('Done')
  const reloaded = await openTab()
  assert.deepEqual(reloaded.chosen(), ['Done'])
  assert.deepEqual(reloaded.shown(), [{ text: 'milk', done: true }])
})

test('when a filter hides every item, the page says so', async () => {
  const { openTab } = browser()
  const one = await openTab()
  await one.add('milk')
  one.choose('Done')
  assert.deepEqual(one.shown(), [])
  assert.equal(one.empty(), 'Nothing done yet.')
  one.choose('Open')
  assert.equal(one.empty(), null)
  await one.tick('milk')
  assert.equal(one.empty(), 'Nothing left to do.')
})

test('after ticking or unticking, the focus stays on that item\'s checkbox', async () => {
  const { openTab } = browser()
  const one = await openTab()
  await one.add('milk')
  await one.add('bread')
  await one.add('eggs')
  await one.tick('milk')
  assert.equal(one.focused(), 'checkbox milk')
  await one.tick('milk')
  assert.equal(one.focused(), 'checkbox milk')
  assert.deepEqual(one.shown()[0], { text: 'milk', done: false })
})

test('after deleting, the focus moves to the next item\'s Delete button', async () => {
  const { openTab } = browser()
  const one = await openTab()
  await one.add('milk')
  await one.add('bread')
  await one.add('eggs')
  await one.remove('milk')
  assert.equal(one.focused(), 'Delete bread')
})

test('after deleting the last item, the focus moves to the one before it', async () => {
  const { openTab } = browser()
  const one = await openTab()
  await one.add('milk')
  await one.add('bread')
  await one.add('eggs')
  await one.remove('eggs')
  assert.equal(one.focused(), 'Delete bread')
})

test('after deleting the only item, the focus moves to the New to-do box', async () => {
  const { openTab } = browser()
  const one = await openTab()
  await one.add('milk')
  await one.remove('milk')
  assert.equal(one.focused(), 'New to-do')
})

test('when the filter hides a ticked or unticked item, the focus moves as after deleting', async () => {
  const { openTab } = browser()
  const one = await openTab()
  await one.add('milk')
  await one.add('bread')
  await one.add('eggs')
  one.choose('Open')
  await one.tick('bread')
  assert.equal(one.focused(), 'Delete eggs')
  await one.tick('eggs')
  assert.equal(one.focused(), 'Delete milk')
  one.choose('Done')
  await one.tick('bread')
  assert.equal(one.focused(), 'Delete eggs')
  await one.tick('eggs')
  assert.equal(one.focused(), 'New to-do')
})

test('a change in another tab keeps the focus on the same control here', async () => {
  const { openTab, deliver } = browser()
  const one = await openTab()
  const two = await openTab()
  await one.add('milk')
  await one.add('bread')
  await one.add('eggs')
  deliver()
  one.focus('bread', 'checkbox')
  await two.tick('bread')
  await two.remove('eggs')
  deliver()
  assert.equal(one.focused(), 'checkbox bread')
  assert.deepEqual(one.shown()[1], { text: 'bread', done: true })
})

test('deleting in another tab the item focused here moves the focus to no other control', async () => {
  const { openTab, deliver } = browser()
  const one = await openTab()
  const two = await openTab()
  await one.add('milk')
  await one.add('bread')
  deliver()
  one.focus('milk', 'delete')
  await two.remove('milk')
  deliver()
  assert.equal(one.focused(), null)
})

test('a change in another tab leaves the focus in the New to-do box', async () => {
  const { openTab, deliver } = browser()
  const one = await openTab()
  const two = await openTab()
  await one.add('milk')
  deliver()
  await two.add('bread')
  deliver()
  assert.equal(one.focused(), 'New to-do')
})

test('the tab title shows how many items are open, on load and after every change', async () => {
  const { openTab } = browser()
  const one = await openTab()
  assert.equal(one.title(), 'Sandbox To-dos')
  await one.add('milk')
  await one.add('bread')
  await one.add('eggs')
  assert.equal(one.title(), '(3) Sandbox To-dos')
  await one.tick('milk')
  assert.equal(one.title(), '(2) Sandbox To-dos')
  await one.tick('milk')
  assert.equal(one.title(), '(3) Sandbox To-dos')
  await one.remove('bread')
  assert.equal(one.title(), '(2) Sandbox To-dos')
  assert.equal((await openTab()).title(), '(2) Sandbox To-dos', 'after a reload')
  await one.tick('milk')
  await one.tick('eggs')
  assert.equal(one.title(), 'Sandbox To-dos')
})

test('the tab title counts every open item, whatever the filter shows', async () => {
  const { openTab } = browser()
  const one = await openTab()
  await one.add('milk')
  await one.add('bread')
  await one.tick('bread')
  one.choose('Done')
  assert.equal(one.title(), '(1) Sandbox To-dos')
  one.choose('Open')
  assert.equal(one.title(), '(1) Sandbox To-dos')
})

test('the tab title follows a change made in another tab', async () => {
  const { openTab, deliver } = browser()
  const one = await openTab()
  const two = await openTab()
  await two.add('milk')
  deliver()
  assert.equal(one.title(), '(1) Sandbox To-dos')
  await two.tick('milk')
  deliver()
  assert.equal(one.title(), 'Sandbox To-dos')
})

const photo = () => new Blob(['not really a png'], { type: 'image/png' })

test('each to-do has a picture button, and a chosen picture shows on that to-do only', async () => {
  const { openTab } = browser()
  const one = await openTab()
  await one.add('milk')
  await one.add('bread')
  assert.equal(one.chooser('milk').accept, 'image/*')
  assert.equal(one.picture('milk'), null)
  one.pick('milk', photo())
  assert.match(one.picture('milk'), /^blob:/)
  assert.equal(one.picture('bread'), null)
  assert.equal(one.focused(), 'picture milk')
})

test('choosing another picture shows it in place of the first, which is let go', async () => {
  const { openTab } = browser()
  const one = await openTab()
  await one.add('milk')
  one.pick('milk', photo())
  const first = one.picture('milk')
  one.pick('milk', photo())
  assert.notEqual(one.picture('milk'), first)
  assert.equal(await fetch(first).then(() => 'kept', () => 'let go'), 'let go')
})

test('a picture stays on its to-do when it is ticked or another tab changes the list', async () => {
  const { openTab, deliver } = browser()
  const one = await openTab()
  const two = await openTab()
  await one.add('milk')
  one.pick('milk', photo())
  const shown = one.picture('milk')
  await one.tick('milk')
  await two.add('bread')
  deliver()
  assert.equal(one.picture('milk'), shown)
})

test('pictures are kept in the page only: a reload shows the to-dos without them', async () => {
  const { items, openTab } = browser()
  const one = await openTab()
  await one.add('milk')
  one.pick('milk', photo())
  await one.tick('milk')
  for (const value of items.values()) assert.doesNotMatch(value, /blob:|picture/)
  const reloaded = await openTab()
  assert.deepEqual(reloaded.shown(), [{ text: 'milk', done: true }])
  assert.equal(reloaded.picture('milk'), null)
})

test('deleting a to-do lets its picture go', async () => {
  const { openTab } = browser()
  const one = await openTab()
  await one.add('milk')
  one.pick('milk', photo())
  const shown = one.picture('milk')
  await one.remove('milk')
  assert.equal(await fetch(shown).then(() => 'kept', () => 'let go'), 'let go')
})
