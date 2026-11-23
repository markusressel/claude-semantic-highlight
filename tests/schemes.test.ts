import { describe, expect, test } from 'claude-code/testing'

import { PALETTE } from '../src/palette'
import { BUILTIN_CONFIG, describeScheme, mergeConfig, schemeIds } from '../src/schemes'
import { buildVocabulary } from '../src/vocabulary'

describe('mergeConfig', () => {
  test('no files gives the built-ins', async () => {
    const { config, problems } = mergeConfig(BUILTIN_CONFIG, [])
    expect(config).toEqual(BUILTIN_CONFIG)
    expect(problems).toEqual([])
  })

  test('later files win, and the base is left alone', async () => {
    const { config, problems } = mergeConfig(BUILTIN_CONFIG, [
      { path: 'user', data: { palette: { red: '#111111', blue: '#222222' }, defaultScheme: 'research' } },
      { path: 'project', data: { palette: { red: '#333333' }, schemes: { coding: { colors: { teal: 'your config' } } } } },
    ])
    expect(problems).toEqual([])
    expect(config.palette.red).toBe('#333333')
    expect(config.palette.blue).toBe('#222222')
    expect(config.defaultScheme).toBe('research')
    expect(config.schemes.coding!.colors.teal).toBe('your config')
    expect(config.schemes.coding!.colors.red).toBe(BUILTIN_CONFIG.schemes.coding!.colors.red)
    expect(BUILTIN_CONFIG.palette.red).toBe(PALETTE.red)
    expect(BUILTIN_CONFIG.schemes.coding!.colors.teal).toBe('what changed')
  })

  test('a new scheme can be the default, and missing colors are reported', async () => {
    const { config, problems } = mergeConfig(BUILTIN_CONFIG, [
      { path: 'p', data: { defaultScheme: 'ops', schemes: { ops: { description: 'running services', colors: { red: 'outage' } } } } },
    ])
    expect(config.defaultScheme).toBe('ops')
    expect(config.schemes.ops!.description).toBe('running services')
    expect(config.schemes.ops!.colors.red).toBe('outage')
    expect(config.schemes.ops!.colors.yellow).toBe(BUILTIN_CONFIG.schemes.coding!.colors.yellow)
    expect(problems).toEqual(['p: schemes.ops: no meaning for orange, yellow, green, teal, blue, purple, gray; using the coding ones'])
  })

  test('bad values are skipped and reported', async () => {
    const { config, problems } = mergeConfig(BUILTIN_CONFIG, [
      { path: 'a', data: [] },
      { path: 'b', data: { palette: { pink: '#ffffff', red: 'red' }, defaultScheme: 'nope', schemes: { coding: { colors: { pink: 'x', red: '' } } } } },
    ])
    expect(config).toEqual(BUILTIN_CONFIG)
    expect(problems).toEqual([
      'a: not a JSON object',
      'b: palette.pink: not a color (red, orange, yellow, green, teal, blue, purple, gray)',
      'b: palette.red: not a #rrggbb value',
      'b: schemes.coding.colors.pink: not a color',
      'b: schemes.coding.colors.red: not a text',
      'b: defaultScheme: no scheme named "nope"',
    ])
  })
})

describe('schemes', () => {
  test('the default comes first', async () => {
    const { config } = mergeConfig(BUILTIN_CONFIG, [{ path: 'p', data: { defaultScheme: 'summary' } }])
    expect(schemeIds(config)).toEqual(['summary', 'coding', 'research'])
  })

  test('the legend lists every color and the other schemes', async () => {
    const text = describeScheme(BUILTIN_CONFIG, 'research')
    expect(text.split('\n')[0]).toBe('Highlight scheme: research (researching a question, comparing options, weighing evidence)')
    expect(text).toContain('  yellow  the key finding or the answer')
    expect(text.split('\n').at(-1)).toBe('Other schemes: coding, summary.')
  })
})

describe('buildVocabulary', () => {
  const paths = { user: '/home/t/.claude/semantic-highlight.json', project: '/proj/.claude/semantic-highlight.json' }

  test('lists every scheme with its meanings, the tool and both config paths', async () => {
    const text = buildVocabulary({ config: BUILTIN_CONFIG, tool: 'mcp__x__set_scheme', paths })
    for (const id of ['coding', 'research', 'summary']) expect(text).toContain(`- ${id}: for `)
    expect(text).toContain('red = danger: irreversible, breaks something, security;')
    expect(text).toContain('The session starts with `coding`.')
    expect(text).toContain('call mcp__x__set_scheme')
    expect(text).toContain(paths.user)
    expect(text).toContain(paths.project)
  })

  test('asks for a legend on the first colored reply, for teal, blue and purple, and for departures', async () => {
    const text = buildVocabulary({ config: BUILTIN_CONFIG, tool: 't', paths })
    expect(text).toContain('(a) it is the first reply with color since the session started or the scheme was switched')
    expect(text).toContain('(b) it uses teal, blue or purple')
    expect(text).toContain("(c) a color in it departs from the scheme's meaning")
  })

  test('follows the config', async () => {
    const { config } = mergeConfig(BUILTIN_CONFIG, [
      { path: 'p', data: { defaultScheme: 'research', schemes: { coding: { colors: { teal: 'your config' } } } } },
    ])
    const text = buildVocabulary({ config, tool: 't', paths })
    expect(text).toContain('The session starts with `research`.')
    expect(text).toContain('teal = your config;')
  })
})
