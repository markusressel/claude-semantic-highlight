import { expect, test } from 'claude-code/testing'

import { PALETTE } from '../src/palette'
import { parse, stripInlineTags } from '../src/parse'

const message = (text: string) =>
  ({
    plugin: 'semantic-highlight',
    component: 'AssistantMessage',
    props: { text, isFirstOfReply: true },
    surface: 'terminal',
  }) as const

const TWO_LINES = 'Line one has {yellow|the answer}.\n- and a `code` item'

test('stripInlineTags keeps the content, code and unknown braces', async () => {
  expect(stripInlineTags('A {yellow|key **point**}, `{red|x}` and {foo|bar}.')).toBe('A key **point**, `{red|x}` and {foo|bar}.')
  expect(stripInlineTags('{red|outer {teal|inner}}')).toBe('outer inner')
})

test('parse without inline tags keeps sections and leaves paragraphs as markdown', async () => {
  expect(parse('Say {yellow|this}.\n\n::: red\n**Risk:** {red|it} breaks.\n:::', { inline: false })).toEqual([
    { kind: 'markdown', text: 'Say this.' },
    { kind: 'section', color: 'red', blocks: [{ kind: 'markdown', text: '**Risk:** it breaks.' }] },
  ])
})

test('paragraph (the default): one Text holds the whole paragraph', async $ => {
  const ui = await $.ui.mount(message(TWO_LINES))
  const block = await ui.find({ type: 'Text', text: 'Line one has the answer.\n- and a code item' })
  expect(block).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /^the answer$/ }))?.props.color).toBe(PALETTE.yellow)
  await ui.unmount()
})

test('line-wrap: one Text per line, wrapping set', { options: { paragraphs: 'line-wrap' } }, async $ => {
  const ui = await $.ui.mount(message(TWO_LINES))
  const first = await ui.find({ type: 'Text', text: 'Line one has the answer.' })
  expect(first?.props.wrap).toBe('wrap')
  expect(await ui.find({ type: 'Text', text: '- and a code item' })).toBeDefined()
  await ui.unmount()
})

test('line: one Text per line, wrapping left to the default', { options: { paragraphs: 'line' } }, async $ => {
  const ui = await $.ui.mount(message(TWO_LINES))
  expect((await ui.find({ type: 'Text', text: 'Line one has the answer.' }))?.props.wrap).toBeUndefined()
  await ui.unmount()
})

test('plain: the engine draws the text with the tags removed', { options: { paragraphs: 'plain' } }, async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>{`engine: ${(e.props as { text: string }).text}`}</Text>
  })
  const ui = await $.ui.mount(message(TWO_LINES))
  expect((await ui.find({ type: 'Text', text: /^engine:/ }))?.text).toBe('engine: Line one has the answer.\n- and a `code` item')
  await ui.unmount()
})

test('plain: sections keep their frame, with native markdown inside', { options: { paragraphs: 'plain' } }, async $ => {
  const ui = await $.ui.mount(message('Before {yellow|x}.\n\n::: red\n**Risk:** {red|it} breaks.\n:::'))
  const boxes = await ui.findAll({ type: 'Box' })
  expect(boxes.some(b => b.props.borderColor === PALETTE.red)).toBe(true)
  const md = await ui.findAll({ type: 'Markdown' })
  expect(md.map(m => m.props.text)).toEqual(['Before x.', '**Risk:** it breaks.'])
  await ui.unmount()
})
