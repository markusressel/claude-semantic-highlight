import { type Engine, type TestBody, expect, test } from 'claude-code/testing'

type On = Parameters<TestBody>[1]

import { PALETTE } from '../src/palette'
import { VOCABULARY_ID } from '../src/vocabulary'

const TOOL = 'mcp__semantic-highlight__set_scheme'
const USER = '/home/t/.claude/semantic-highlight.json'
const PROJECT = '/proj/.claude/semantic-highlight.json'

// Stands in for the engine: the environment, the session and the files.
function engine(on: On, files: Record<string, string> = {}) {
  on('env.get', () => ({ value: '/home/t' }))
  on('session.root', () => ({ value: '/proj' }))
  on('fs.exists', (_, e) => ({ value: e.path in files }))
  on('fs.read', (_, e) => ({ value: files[e.path]! }))
  on('tool.register', (_, e) => ({ value: { tool: `mcp__semantic-highlight__${e.name}` } }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('prompt.compose', () => ({ sections: [{ id: 'intro', text: 'x', scope: 'shared' }] }))
}

const highlight = ($: Engine, args = '') =>
  $.command.run({
    command: 'highlight',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 100 },
  })

const compose = ($: Engine) =>
  $.prompt.compose({
    model: 'claude-opus-5-5',
    promptModel: 'claude-opus-5-5',
    surfaces: ['terminal'],
    tools: [],
    outputStyle: null,
    traits: [],
  })

const message = (text: string) =>
  ({
    plugin: 'semantic-highlight',
    component: 'AssistantMessage',
    props: { text, isFirstOfReply: true },
    surface: 'terminal',
  }) as const

test('the command shows the default scheme, switches, and refuses an unknown one', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/proj', surface: 'terminal', isInteractive: true })

  const shown = await highlight($)
  expect(shown.text?.split('\n')[0]).toMatch(/^Highlight scheme: coding /)
  expect(shown.context).toBeUndefined()

  const switched = await highlight($, ' research ')
  expect(switched.text?.split('\n')[0]).toMatch(/^Highlight scheme: research /)
  expect(switched.context?.[0]).toMatch(/^The person switched the highlight scheme to research\. Scheme: research\. Its roles, .*weak = weak, mixed or disputed evidence; /)
  expect((await highlight($)).text).toMatch(/^Highlight scheme: research /)

  const unknown = await highlight($, 'nope')
  expect(unknown.text).toBe('No scheme named "nope". Schemes: coding, research, summary, explain.')
})

test('the tool switches the scheme', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/proj', surface: 'terminal', isInteractive: true })

  const ran = await $.tool.call({ tool: TOOL, scheme: 'summary' })
  expect(ran.result).toMatch(/^Scheme: summary\. Its roles, each marking a label or a short name: undecided = an open issue, not decided; /)
  expect((await highlight($)).text).toMatch(/^Highlight scheme: summary /)

  const refused = await $.tool.call({ tool: TOOL, scheme: 'nope' })
  expect(refused.deny).toBe('No scheme named "nope". Schemes: coding, research, summary, explain.')
})

test('the vocabulary follows the config files, and problems are logged once', async ($, on) => {
  const logged: string[] = []
  on('ui.log', (_, e) => (logged.push(e.text), { value: undefined }))
  engine(on, {
    [USER]: JSON.stringify({ defaultScheme: 'research', palette: { pink: '#ffffff' } }),
    [PROJECT]: '{ not json',
  })

  for (let i = 0; i < 2; i++) {
    const { sections } = await compose($)
    expect(sections.map(s => s.id)).toEqual(['intro', VOCABULARY_ID])
    const vocabulary = sections.find(s => s.id === VOCABULARY_ID)
    expect(vocabulary?.text).toContain('The session starts with the scheme `research`')
    expect(vocabulary?.text).toContain('- weak = weak, mixed or disputed evidence: {weak|Weak evidence:} ...')
    expect(vocabulary?.text).toContain(PROJECT)
  }
  expect(logged.length).toBe(2)
  expect(logged.some(l => /\/home\/t\/\.claude\/semantic-highlight\.json: palette\.pink: not a color/.test(l))).toBe(true)
  expect(logged.some(l => /\/proj\/\.claude\/semantic-highlight\.json: not readable as JSON/.test(l))).toBe(true)
})

test('red spans are drawn bold, others keep their weight', async $ => {
  const ui = await $.ui.mount(message('Risk: {red|this drops the table}, then {yellow|restart}.'))
  const red = await ui.find({ type: 'Text', text: /^this drops the table$/ })
  expect(red?.props.color).toBe(PALETTE.red)
  expect(red?.props.bold).toBe(true)
  const yellow = await ui.find({ type: 'Text', text: /^restart$/ })
  expect(yellow?.props.bold).toBeFalsy()
  await ui.unmount()
})

test('the renderer draws the configured palette', async ($, on) => {
  engine(on, { [USER]: JSON.stringify({ palette: { yellow: '#123456' } }) })
  await compose($)
  const ui = await $.ui.mount(message('The fix: {yellow|restart it}.'))
  expect((await ui.find({ type: 'Text', text: /^restart it$/ }))?.props.color).toBe('#123456')
  await ui.unmount()
})

test('palette overrides apply from session start, before any request', async ($, on) => {
  engine(on, { [PROJECT]: JSON.stringify({ palette: { red: '#654321' } }) })
  await $.session.start({ cwd: '/proj', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(message('Risk: {red|drops the table}.'))
  expect((await ui.find({ type: 'Text', text: /^drops the table$/ }))?.props.color).toBe('#654321')
  await ui.unmount()
})

test('red is not forced bold when colorBlindSafe is off', async ($, on) => {
  engine(on, { [USER]: JSON.stringify({ colorBlindSafe: false }) })
  await compose($)
  const ui = await $.ui.mount(message('Risk: {red|this drops the table}.'))
  const red = await ui.find({ type: 'Text', text: /^this drops the table$/ })
  expect(red?.props.color).toBe(PALETTE.red)
  expect(red?.props.bold).toBeFalsy()
  await ui.unmount()
})
