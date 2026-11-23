import { describe, expect, test } from 'claude-code/testing'

import { enforce } from '../src/enforce'
import { measure } from '../src/measure'
import { PALETTE } from '../src/palette'
import { type Block, parse } from '../src/parse'
import { BUILTIN_CONFIG } from '../src/schemes'
import { tagsFor } from '../src/tags'

const drawn = (text: string, density: 'sparse' | 'normal' | 'rich' = 'normal') =>
  enforce(parse(text, { resolve: tagsFor(text, BUILTIN_CONFIG, 'coding').resolve }), density)

/** Each colored run of text, in order: [color, text]. */
function colored(blocks: Block[]): [string, string][] {
  const out: [string, string][] = []
  const visit = (bs: Block[]) => {
    for (const b of bs) {
      if (b.kind === 'section') visit(b.blocks)
      if (b.kind === 'paragraph') for (const l of b.lines) for (const s of l.spans) if (s.color) out.push([s.color, s.text])
    }
  }
  visit(blocks)
  return out
}

describe('enforce', () => {
  test('a tag in a heading is drawn plain', async () => {
    const { blocks } = drawn('## {answer|The fix}\n\n**{caveat|Careful}**\n\nThen {caveat|this} stays.')
    expect(colored(blocks)).toEqual([['orange', 'this']])
  })

  test('an answer is colored up to the end of its first sentence', async () => {
    const { blocks } = drawn('{answer|Restart the service. Then check the **log** again.} Done.')
    expect(colored(blocks)).toEqual([['yellow', 'Restart the service.']])
    const line = blocks[0]!.kind === 'paragraph' ? blocks[0]!.lines[0]!.spans : []
    expect(line.map(s => s.text).join('')).toBe('Restart the service. Then check the log again. Done.')
  })

  test('a one-sentence answer, and a decimal point, are left whole', async () => {
    expect(colored(drawn('{answer|Use version 3.5 of the tool.} Then go.').blocks)).toEqual([['yellow', 'Use version 3.5 of the tool.']])
  })

  test('past the color limit, later colors are drawn plain, the fixed roles kept', async () => {
    const text = '{caveat|1} {verified|2} {changed|3} {answer|4} {risk|Risk:} {you|5}'
    const { blocks, colors } = drawn(text, 'sparse')
    expect([...colors]).toEqual(['yellow', 'red', 'orange'])
    expect(colored(blocks).map(([c]) => c)).toEqual(['orange', 'yellow', 'red'])
    // measure.ts still reports what the model wrote.
    expect(measure(text, BUILTIN_CONFIG, 'coding').colors).toHaveLength(6)
  })

  test('past the color limit, the slots keep their colors before the roles', async () => {
    const text = '{caveat|1} {verified|2} {a|x} {b|y}'
    const tags = tagsFor(text, BUILTIN_CONFIG, 'coding')
    const { colors } = enforce(parse(text, { resolve: tags.resolve }), 'sparse', tags.slotColors)
    expect([...colors]).toEqual(['teal', 'blue', 'orange'])
    expect(tags.resolve('a')).toBe('teal')
  })

  test('a section past the color limit keeps its content, without a frame', async () => {
    const { blocks } = drawn('{caveat|1} {verified|2} {you|3}\n\n::: changed\nInside.\n:::', 'sparse')
    expect(blocks.some(b => b.kind === 'section')).toBe(false)
    expect(blocks.some(b => b.kind === 'markdown' && b.text === 'Inside.')).toBe(true)
  })
})

const message = (text: string) =>
  ({
    plugin: 'semantic-highlight',
    component: 'AssistantMessage',
    props: { text, isFirstOfReply: true },
    surface: 'terminal',
  }) as const

test('the renderer keeps the limits, and the legend names only the roles drawn', async $ => {
  const text = '# {answer|Heading}\n\n{answer|First. Second.} {caveat|a} {verified|b} {changed|c} {you|d} {guess|e}'
  const ui = await $.ui.mount(message(text))
  const color = async (t: string) => (await ui.find({ type: 'Text', text: new RegExp(`^${t}$`) }))?.props.color
  expect(await color('Heading')).toBeUndefined()
  expect(await color('First.')).toBe(PALETTE.yellow)
  expect(await color(' Second.')).toBeUndefined()
  expect(await color('d')).toBe(PALETTE.blue)
  expect(await color('e')).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /unverified: an assumption/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /the person's turn/ })).toBeDefined()
  await ui.unmount()
})

test('a role whose color a slot took is drawn plain, and the legend skips it', async $ => {
  const text = '{caveat|c} {verified|v} {changed|g} {you|y} {guess|u} {a|Reno} {b|CUBIC}'
  const ui = await $.ui.mount(message(text))
  const color = async (t: string) => (await ui.find({ type: 'Text', text: new RegExp(`^${t}$`) }))?.props.color
  expect(await color('Reno')).toBe(PALETTE.purple)
  expect(await color('CUBIC')).toBe(PALETTE.blue)
  expect(await color('u')).toBeUndefined()
  expect(await color('y')).toBeUndefined()
  expect(await color('c')).toBe(PALETTE.orange)
  expect(await ui.find({ type: 'Text', text: /unverified: an assumption/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /the person's turn/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /a caveat or side effect/ })).toBeDefined()
  await ui.unmount()
})
