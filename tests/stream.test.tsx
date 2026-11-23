import { type Engine, type TestBody, describe, expect, test } from 'claude-code/testing'

type On = Parameters<TestBody>[1]

import { PALETTE } from '../src/palette'
import { paintInlineTags, showDelta, startStream } from '../src/stream'

const paint = { palette: PALETTE, isRedBold: true }
const YELLOW = '\x1b[38;2;240;223;140m'
const TEAL = '\x1b[38;2;136;224;220m'
const RED = '\x1b[38;2;253;161;158m'
const OFF = '\x1b[39m'

describe('showDelta', () => {
  test('removes tags and drops section lines across batches', async () => {
    const state = startStream()
    expect(showDelta(state, 'The fix: {yellow|restart it}.\n\n', null)).toBe('The fix: restart it.\n\n')
    expect(showDelta(state, '::: red\n**Careful**, this {red|deletes} data.\n', null)).toBe('**Careful**, this deletes data.\n')
    expect(state.isInSection).toBe(true)
    expect(showDelta(state, ':::\nafter\n', null)).toBe('after\n')
    expect(showDelta(state, ':::\n', null)).toBe(':::\n')
    expect(showDelta(state, 'the {teal|end', null)).toBe('the {teal|end')
  })

  test('leaves fences open across batches and inline code alone', async () => {
    const state = startStream()
    expect(showDelta(state, '```js\nconst a = "{yellow|x}"\n', null)).toBe('```js\nconst a = "{yellow|x}"\n')
    expect(showDelta(state, '::: red\n```\n', null)).toBe('::: red\n```\n')
    expect(showDelta(state, 'see `{yellow|x}` and {yellow|y}\n', null)).toBe('see `{yellow|x}` and y\n')
  })

  test('a table row keeps no tags while streaming', async () => {
    expect(showDelta(startStream(), '| {teal|Redis} | fast |\n', paint)).toBe('| Redis | fast |\n')
  })

  test('paints tags in 24-bit color, nested ones going back to the outer color', async () => {
    expect(paintInlineTags('a {yellow|b} c', paint)).toBe(`a ${YELLOW}b${OFF} c`)
    expect(paintInlineTags('{yellow|x {teal|y} z}', paint)).toBe(`${YELLOW}x ${TEAL}y${OFF}${YELLOW} z${OFF}`)
    expect(paintInlineTags('{red|Risk:} it', paint)).toBe(`\x1b[1m${RED}Risk:${OFF}\x1b[22m it`)
    expect(paintInlineTags('{red|Risk:} it', { ...paint, isRedBold: false })).toBe(`${RED}Risk:${OFF} it`)
  })
})

// Stands in for the settings hooks beneath: none, so the delta is shown as it comes.
// The session draws in a terminal.
const engine = (on: On, surfaces: string[] = ['terminal']) => {
  on('classic.MessageDisplay', () => ({}))
  on('session.surfaces', () => ({ value: surfaces as never }))
}

const flush = ($: Engine, index: number, delta: string, final = false) =>
  $.classic.MessageDisplay({ turn_id: 't1', message_id: 'm1', index, final, delta })

const message = (text: string) =>
  ({
    plugin: 'semantic-highlight',
    component: 'AssistantMessage',
    props: { text, isFirstOfReply: true },
    surface: 'terminal',
  }) as const

const REPLY = ['The fix: {yellow|restart it}.\n', '\n', '::: red\n', '**Careful**, this deletes data.\n', ':::']

test('a streaming reply shows colors, and the complete one is drawn from its original', async ($, on) => {
  engine(on)
  const shown: string[] = []
  for (const [i, delta] of REPLY.entries()) {
    const result = await flush($, i, delta, i === REPLY.length - 1)
    shown.push(result.displayContent ?? delta)
  }
  expect(shown[0]).toBe(`The fix: ${YELLOW}restart it${OFF}.\n`)
  expect(shown.join('')).toBe(`The fix: ${YELLOW}restart it${OFF}.\n\n**Careful**, this deletes data.\n`)

  // The engine then shows the joined text, and ui.render gets that.
  const ui = await $.ui.mount(message(shown.join('')))
  const span = await ui.find({ type: 'Text', text: /^restart it$/ })
  expect(span?.props.color).toBe(PALETTE.yellow)
  const boxes = await ui.findAll({ type: 'Box' })
  expect(boxes.some(b => b.props.borderColor === PALETTE.red)).toBe(true)
  await ui.unmount()
})

test('a -p run or the SDK gets the text unchanged', async ($, on) => {
  engine(on, [])
  expect((await flush($, 0, 'The fix: {yellow|restart it}.\n', true)).displayContent).toBeUndefined()
})

test('a desktop surface gets the text unchanged', async ($, on) => {
  engine(on, ['terminal', 'desktop'])
  expect((await flush($, 0, 'The fix: {yellow|restart it}.\n', true)).displayContent).toBeUndefined()
})

test('a batch without tags is left as it is', async ($, on) => {
  engine(on)
  const result = await flush($, 0, 'plain line\n', true)
  expect(result.displayContent).toBeUndefined()
})

test('with inline color off, streaming tags are removed and the sections still framed', { options: { inlineColor: false } }, async ($, on) => {
  engine(on)
  const shown: string[] = []
  for (const [i, delta] of REPLY.entries()) {
    const result = await flush($, i, delta, i === REPLY.length - 1)
    shown.push(result.displayContent ?? delta)
  }
  expect(shown.join('')).toBe('The fix: restart it.\n\n**Careful**, this deletes data.\n')
  const ui = await $.ui.mount(message(shown.join('')))
  const boxes = await ui.findAll({ type: 'Box' })
  expect(boxes.some(b => b.props.borderColor === PALETTE.red)).toBe(true)
  await ui.unmount()
})
