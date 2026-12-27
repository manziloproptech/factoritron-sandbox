import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (file) => readFileSync(new URL(`../web/${file}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const css = read('style.css').replace(/\/\*[\s\S]*?\*\//g, '')

// Splits style.css into the rules at the top level (light mode) and those inside
// `@media (prefers-color-scheme: dark)`. A media query follows the device's setting as it
// changes, so the page switches without a reload and without any script.
function blocks() {
  const light = []
  const dark = []
  let at = 0
  while (at < css.length) {
    const open = css.indexOf('{', at)
    if (open === -1) break
    const head = css.slice(at, open).trim()
    if (head.startsWith('@media')) {
      let depth = 1
      let end = open + 1
      while (depth) {
        if (css[end] === '{') depth++
        if (css[end] === '}') depth--
        end++
      }
      if (/prefers-color-scheme:\s*dark/.test(head)) dark.push(css.slice(open + 1, end - 1))
      at = end
    } else {
      const close = css.indexOf('}', open)
      light.push(css.slice(at, close + 1))
      at = close + 1
    }
  }
  return { light: light.join('\n'), dark: dark.join('\n') }
}

function parse(text) {
  const rules = []
  for (const [, selectors, body] of text.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const declarations = {}
    for (const line of body.split(';').map((one) => one.trim()).filter(Boolean)) {
      const colon = line.indexOf(':')
      declarations[line.slice(0, colon).trim()] = line.slice(colon + 1).trim().toLowerCase()
    }
    rules.push({ selectors: selectors.split(',').map((one) => one.trim()), declarations })
  }
  return rules
}

const { light, dark } = blocks()
const lightRules = parse(light)
const darkRules = parse(dark)

// A property's value for a selector in dark mode: the dark rule if it sets one, else the light rule.
function style(selector, property) {
  for (const rules of [darkRules, lightRules]) {
    let found
    for (const rule of rules) {
      if (rule.selectors.includes(selector) && property in rule.declarations) found = rule.declarations[property]
    }
    if (found !== undefined) return resolve(found, rules === darkRules ? [darkRules, lightRules] : [lightRules])
  }
  return undefined
}

function resolve(raw, sources) {
  const named = raw.match(/^var\((--[\w-]+)\)$/)
  if (!named) return raw
  for (const rules of sources) {
    for (const rule of [...rules].reverse()) {
      if (rule.selectors.includes(':root') && named[1] in rule.declarations) return rule.declarations[named[1]]
    }
  }
  assert.fail(`${named[1]} is defined`)
}

function luminance(hex) {
  assert.match(hex, /^#([0-9a-f]{3}|[0-9a-f]{6})$/, `${hex} is a hex colour`)
  if (hex.length === 4) hex = `#${[...hex.slice(1)].map((c) => c + c).join('')}`
  const [r, g, b] = [1, 3, 5].map((at) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a, b) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}

const page = () => style('body', 'background')
// An element with no background of its own shows the page behind it.
const background = (selector) => style(selector, 'background') ?? page()
const text = (selector) => style(selector, 'color') ?? style('body', 'color')
// Dark enough that light text reads on it.
const isDark = (hex) => luminance(hex) < 0.2

test('style.css has a dark mode that follows the device', () => {
  assert.ok(darkRules.length > 0, 'style.css has a @media (prefers-color-scheme: dark) block')
  assert.equal(style(':root', 'color-scheme'), 'dark')
})

test('in dark mode the page, text box, buttons, notice strip and footer are dark', () => {
  for (const selector of ['body', "input[type='text']", 'button', "button[type='submit']", '#banner', 'footer']) {
    assert.ok(isDark(background(selector)), `${selector} has a dark background (${background(selector)})`)
  }
})

test('in dark mode all text has a contrast of at least 4.5:1', () => {
  const pairs = [
    ['page text', text('body'), page()],
    ['typed text', text("input[type='text']"), background("input[type='text']")],
    ['placeholder', style("input[type='text']::placeholder", 'color'), background("input[type='text']")],
    ['button', text('button'), background('button')],
    ['Add button', text("button[type='submit']"), background("button[type='submit']")],
    ['Delete button', text('.delete'), background('button')],
    ['ticked to-do', text('.todo.done label'), page()],
    ['empty list', text('#empty'), page()],
    ['footer', text('footer'), background('footer')],
    ['notice strip', text('#banner'), background('#banner')],
  ]
  for (const [name, fore, back] of pairs) {
    assert.ok(fore, `${name} has a colour`)
    const ratio = contrast(fore, back)
    assert.ok(ratio >= 4.5, `${name}: ${fore} on ${back} is ${ratio.toFixed(2)}:1`)
  }
})

test('in dark mode the focus outline has a contrast of at least 3:1', () => {
  // The outline is offset from the element, so the page shows between them.
  const ring = style(':focus-visible', 'outline-color')
  assert.ok(parseFloat(style(':focus-visible', 'outline-offset')) >= 2)
  assert.ok(contrast(ring, page()) >= 3, `${ring} on ${page()}`)
  for (const selector of ['button', "button[type='submit']", "input[type='text']"]) {
    assert.ok(contrast(ring, background(selector)) >= 3, `${ring} beside ${selector}`)
  }
})

test('light mode keeps its colours', () => {
  const first = (selector, property) => lightRules.find((rule) => rule.selectors.includes(selector))?.declarations[property]
  assert.equal(first('body', 'background'), '#f6f8fa')
  assert.equal(first('body', 'color'), '#1f2328')
  assert.equal(first('button', 'background'), '#fff')
  assert.equal(first('#banner', 'background'), '#fff8c5')
  assert.equal(first(':root', '--accent'), '#0f766e')
  assert.equal(first(':root', 'color-scheme'), undefined)
})

test('the page has no light or dark switch', () => {
  for (const file of ['index.html', 'app.js']) {
    assert.doesNotMatch(read(file), /color-scheme|data-theme|dark mode|theme/i, `${file} has no theme switch`)
  }
})
