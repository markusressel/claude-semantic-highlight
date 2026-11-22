import { expect, test } from 'claude-code/testing'

import { PALETTE } from '../src/palette'
import { VOCABULARY_ID } from '../src/vocabulary'

const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const

const message = (text: string) =>
  ({
    plugin: 'semantic-highlight',
    component: 'AssistantMessage',
    props: { text, isFirstOfReply: true },
  }) as const

test('a reply without tags is drawn by the engine', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...message('plain **reply**'), surface })
    expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
    await ui.unmount()
  }
})

test('an inline tag is drawn in its palette color', async $ => {
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...message('The fix: {yellow|restart it}.'), surface })
    const span = await ui.find({ type: 'Text', text: /^restart it$/ })
    expect(span?.props.color).toBe(PALETTE.yellow)
    await ui.unmount()
  }
})

test('a section is a framed box around native markdown', async $ => {
  const ui = await $.ui.mount({ ...message('::: red\n**Careful**, this deletes data.\n:::'), surface: 'terminal' })
  const boxes = await ui.findAll({ type: 'Box' })
  expect(boxes.some(b => b.props.borderColor === PALETTE.red)).toBe(true)
  const md = await ui.find({ type: 'Markdown' })
  expect(md?.props.text).toBe('**Careful**, this deletes data.')
  await ui.unmount()
})

test('the vocabulary is added to the system prompt', async ($, on) => {
  on('prompt.compose', () => ({ sections: [{ id: 'intro', text: 'x', scope: 'shared' }] }))
  const { sections } = await $.prompt.compose({
    model: 'claude-opus-5-5',
    promptModel: 'claude-opus-5-5',
    surfaces: ['terminal'],
    tools: [],
    outputStyle: null,
    traits: [],
  })
  expect(sections.map(s => s.id)).toEqual(['intro', VOCABULARY_ID])
})
