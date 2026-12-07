import { type Engine, type TestBody, describe, expect, test } from 'claude-code/testing'

type On = Parameters<TestBody>[1]

import { PALETTE } from '../src/palette'
import { parse } from '../src/parse'
import { BUILTIN_CONFIG } from '../src/schemes'
import { namesUsed, tagsFor } from '../src/tags'

describe('tagsFor', () => {
  test('roles take their scheme colors, slots the free colors left over, in order', async () => {
    const { resolve, roles } = tagsFor('{answer|x} {caveat|y} {a|Reno} {b|CUBIC}', BUILTIN_CONFIG, 'coding')
    expect(resolve('answer')).toBe('yellow')
    expect(resolve('risk')).toBe('red')
    expect(resolve('skip')).toBe('gray')
    expect(resolve('caveat')).toBe('orange')
    expect(resolve('a')).toBe('green')
    expect(resolve('b')).toBe('teal')
    expect(resolve('c')).toBe('blue')
    expect(roles).toEqual(['caveat'])
  })

  test('without roles, the slots start at the first free color', async () => {
    const { resolve } = tagsFor('{a|Reno} {b|CUBIC}', BUILTIN_CONFIG, 'explain')
    expect([resolve('a'), resolve('b')]).toEqual(['orange', 'green'])
  })

  test('slots past the free colors, and roles of other schemes, are drawn plain', async () => {
    const text = '{orange|1} {green|2} {teal|3} {blue|4} {a|x} {b|y} {rule|z}'
    const tags = tagsFor(text, BUILTIN_CONFIG, 'coding')
    expect(tags.resolve('a')).toBe('purple')
    expect(tags.resolve('b')).toBe(null)
    expect(tags.resolve('rule')).toBe(null)
    expect(tags.invalid).toEqual(['b', 'rule'])
  })

  test('slots take a color before the roles: the role used last yields its color and is drawn plain', async () => {
    const text = '{caveat|1} {verified|2} {changed|3} {you|4} {a|x} {b|y} {c|z}'
    const tags = tagsFor(text, BUILTIN_CONFIG, 'coding')
    expect([tags.resolve('a'), tags.resolve('b'), tags.resolve('c')]).toEqual(['purple', 'blue', 'teal'])
    expect(tags.evicted).toEqual(['you', 'changed'])
    expect([tags.resolve('you'), tags.resolve('changed'), tags.resolve('caveat')]).toEqual([null, null, 'orange'])
    expect(tags.roles).toEqual(['caveat', 'verified'])
    expect([...tags.slotColors]).toEqual(['purple', 'blue', 'teal'])
  })

  test('color names still draw, and unknown names are no tag', async () => {
    const tags = tagsFor('{teal|x} {foo|y}', BUILTIN_CONFIG, 'coding')
    expect(tags.resolve('teal')).toBe('teal')
    expect(tags.resolve('foo')).toBe(undefined)
    expect(tags.unknown).toEqual(['foo'])
    expect(parse('{foo|y}', { resolve: tags.resolve })).toEqual([{ kind: 'markdown', text: '{foo|y}' }])
  })

  test('a section in a role, and one drawn plain', async () => {
    const { resolve } = tagsFor('', BUILTIN_CONFIG, 'coding')
    expect(parse('::: risk\nCareful.\n:::', { resolve })).toEqual([
      { kind: 'section', color: 'red', blocks: [{ kind: 'markdown', text: 'Careful.' }] },
    ])
    expect(parse('::: rule\nCareful.\n:::', { resolve })).toEqual([{ kind: 'markdown', text: 'Careful.' }])
  })

  test('names in code are not used', async () => {
    expect(namesUsed('{a|x} `{b|y}`\n```\n{c|z}\n```\n::: risk\n:::')).toEqual(['a', 'risk'])
    expect(namesUsed('{a|x} ``{b|y}`` ```` ``` ```` {c|z}')).toEqual(['a', 'c'])
  })
})

// Stands in for the engine, as in hooks.test.tsx.
function engine(on: On) {
  on('env.get', () => ({ value: '/home/t' }))
  on('session.root', () => ({ value: '/proj' }))
  on('fs.exists', () => ({ value: false }))
  on('tool.register', (_, e) => ({ value: { tool: `mcp__semantic-highlight__${e.name}` } }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
}

const highlight = ($: Engine, args: string) =>
  $.command.run({
    command: 'highlight',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 100 },
  })

const message = (text: string) =>
  ({
    plugin: 'semantic-highlight',
    component: 'AssistantMessage',
    props: { text, isFirstOfReply: true },
    surface: 'terminal',
  }) as const

test('roles and slots are drawn in their colors, with a legend of the roles under the reply', async $ => {
  const ui = await $.ui.mount(message('Legend: {a|Reno}\n\n{answer|Restart it}, {caveat|but} {a|Reno} {rule|stays}.'))
  const color = async (text: string) => (await ui.find({ type: 'Text', text: new RegExp(`^${text}$`) }))?.props.color
  expect(await color('Restart it')).toBe(PALETTE.yellow)
  expect(await color('but')).toBe(PALETTE.orange)
  expect(await color('Reno')).toBe(PALETTE.green)
  expect(await color('stays')).toBeUndefined()
  expect(await color('caveat')).toBe(PALETTE.orange)
  const legend = await ui.find({ type: 'Text', text: /^caveat a caveat or side effect$/ })
  expect(legend?.props.dimColor).toBe(true)
  await ui.unmount()
})

test('a reply with only fixed roles gets no legend', async $ => {
  const ui = await $.ui.mount(message('{answer|Restart it}.'))
  expect(await ui.find({ type: 'Text', text: /side effect/ })).toBeUndefined()
  await ui.unmount()
})

test('a reply keeps the scheme it was first drawn under', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/proj', surface: 'terminal', isInteractive: true })
  const reply = message('{rule|Rule of thumb:} check the log.')

  await highlight($, 'explain')
  let ui = await $.ui.mount(reply)
  expect((await ui.find({ type: 'Text', text: /^Rule of thumb:$/ }))?.props.color).toBe(PALETTE.green)
  await ui.unmount()

  await highlight($, 'coding')
  ui = await $.ui.mount(reply)
  expect((await ui.find({ type: 'Text', text: /^Rule of thumb:$/ }))?.props.color).toBe(PALETTE.green)
  await ui.unmount()

  ui = await $.ui.mount(message('{rule|A new reply:} under coding.'))
  expect((await ui.find({ type: 'Text', text: /^A new reply:$/ }))?.props.color).toBeUndefined()
  await ui.unmount()
})
