import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const BRAND = '#0f766e'
const css = readFileSync(new URL('../web/style.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n')

// The declarations of the first rule whose selector is exactly `selector`.
function rule(selector) {
  for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    if (selectors.split(',').some((one) => one.trim() === selector)) {
      return Object.fromEntries(
        body
          .split(';')
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => {
            const at = line.indexOf(':')
            return [line.slice(0, at).trim(), line.slice(at + 1).trim().toLowerCase()]
          }),
      )
    }
  }
  assert.fail(`style.css has a rule for ${selector}`)
}

// Resolves var(--name) against the :root rule.
function value(raw) {
  const named = raw.match(/^var\((--[\w-]+)\)$/)
  return named ? rule(':root')[named[1]] : raw
}

function luminance(hex) {
  if (hex.length === 4) hex = `#${[...hex.slice(1)].map((c) => c + c).join('')}`
  const [r, g, b] = [1, 3, 5].map((at) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

test('the Add button uses the brand colour', () => {
  const add = rule("button[type='submit']")
  assert.equal(value(add.background), BRAND)
  assert.equal(value(add['border-color']), BRAND)
})

test('ticked boxes use the brand colour', () => {
  assert.equal(value(rule("input[type='checkbox']")['accent-color']), BRAND)
})

test('the focus outline uses the brand colour', () => {
  assert.equal(value(rule(':focus-visible')['outline-color']), BRAND)
})

test('text on the brand colour meets WCAG AA contrast', () => {
  const add = rule("button[type='submit']")
  assert.ok(contrast(value(add.color), value(add.background)) >= 4.5)
})

test('the focus outline stands apart from the Add button, which is the same colour', () => {
  // The outline is drawn outside the element, with a gap of the page's background between them,
  // so on a brand-coloured button it doesn't blend into the button's own border.
  const focus = rule(':focus-visible')
  const offset = parseFloat(focus['outline-offset'] ?? '0')
  const width = parseFloat(focus.outline)
  assert.ok(offset >= 2, `the outline is offset from the element (outline-offset: ${focus['outline-offset']})`)
  // The gap shows the page's background, so the ring must stand out against it.
  assert.ok(contrast(value(focus['outline-color']), value(rule('body').background)) >= 3)
  assert.ok(width >= 2)
})

test('a long word or link in a to-do wraps instead of widening the page', () => {
  // A flex item won't shrink below its longest word unless its min-width is 0, so one long link
  // would push the Delete button off a phone's screen. Breaking anywhere lets it wrap.
  const label = rule('.todo label')
  assert.equal(label['min-width'], '0')
  assert.equal(label['overflow-wrap'], 'anywhere')
})

test('a picture and its button take a line of their own, under the to-do', () => {
  // The row wraps so the picture fits under the text. The text starts from no width, so a long
  // to-do still shrinks beside its Delete button rather than wrapping onto a line of its own.
  assert.equal(rule('.todo')['flex-wrap'], 'wrap')
  assert.equal(rule('.todo label').flex, '1 1 0')
  assert.equal(rule('.todo img')['flex-basis'], '100%')
  assert.equal(rule('.todo img')['max-width'], '100%')
})
