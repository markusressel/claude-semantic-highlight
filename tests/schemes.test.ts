import { describe, expect, test } from 'claude-code/testing'

import { PALETTE, PALETTE_NORMAL_VISION } from '../src/palette'
import { BUILTIN_CONFIG, FREE_COLORS, describeScheme, mergeConfig, schemeIds } from '../src/schemes'
import { buildVocabulary } from '../src/vocabulary'

const paths = { user: '/home/t/.claude/semantic-highlight.json', project: '/proj/.claude/semantic-highlight.json' }
const vocabulary = (config = BUILTIN_CONFIG) => buildVocabulary({ config, tool: 'mcp__x__set_scheme', paths })

describe('mergeConfig', () => {
  test('no files gives the built-ins', async () => {
    const { config, problems } = mergeConfig(BUILTIN_CONFIG, [])
    expect(config).toEqual(BUILTIN_CONFIG)
    expect(problems).toEqual([])
    expect(config.density).toBe('normal')
    expect(config.colorBlindSafe).toBe(true)
  })

  test('later files win, and the base is left alone', async () => {
    const { config, problems } = mergeConfig(BUILTIN_CONFIG, [
      { path: 'user', data: { palette: { red: '#111111', blue: '#222222' }, defaultScheme: 'research', density: 'rich', colorBlindSafe: false } },
      { path: 'project', data: { palette: { red: '#333333' }, density: 'sparse', schemes: { coding: { colors: { teal: 'your config' } } } } },
    ])
    expect(problems).toEqual([])
    expect(config.palette.red).toBe('#333333')
    expect(config.palette.blue).toBe('#222222')
    expect(config.defaultScheme).toBe('research')
    expect(config.density).toBe('sparse')
    expect(config.colorBlindSafe).toBe(false)
    expect(config.schemes.coding!.colors.teal).toBe('your config')
    expect(config.schemes.coding!.colors.green).toBe(BUILTIN_CONFIG.schemes.coding!.colors.green)
    expect(BUILTIN_CONFIG.palette.red).toBe(PALETTE.red)
    expect(BUILTIN_CONFIG.schemes.coding!.colors.teal).toBe('what changed')
  })

  test('colorBlindSafe picks the palette, and colors a file sets win either way', async () => {
    expect(mergeConfig(BUILTIN_CONFIG, []).config.palette).toEqual({ ...PALETTE })
    const { config } = mergeConfig(BUILTIN_CONFIG, [
      { path: 'user', data: { colorBlindSafe: false } },
      { path: 'project', data: { palette: { teal: '#123456' } } },
    ])
    expect(config.palette).toEqual({ ...PALETTE_NORMAL_VISION, teal: '#123456' })
    expect(config.palette.blue).toBe('#04C4F0')
    expect(config.palette.purple).toBe('#F598EF')
  })

  test('a new scheme can be the default, and missing colors are reported', async () => {
    const { config, problems } = mergeConfig(BUILTIN_CONFIG, [
      { path: 'p', data: { defaultScheme: 'ops', schemes: { ops: { description: 'running services', colors: { orange: 'degraded' } } } } },
    ])
    expect(config.defaultScheme).toBe('ops')
    expect(config.schemes.ops!.description).toBe('running services')
    expect(config.schemes.ops!.colors.orange).toBe('degraded')
    expect(config.schemes.ops!.colors.green).toBe(BUILTIN_CONFIG.schemes.coding!.colors.green)
    expect(problems).toEqual(['p: schemes.ops: no meaning for green, teal, blue, purple; using the coding ones'])
  })

  test('bad values are skipped and reported', async () => {
    const { config, problems } = mergeConfig(BUILTIN_CONFIG, [
      { path: 'a', data: [] },
      {
        path: 'b',
        data: {
          palette: { pink: '#ffffff', red: 'red' },
          defaultScheme: 'nope',
          density: 'lots',
          colorBlindSafe: 'no',
          schemes: { coding: { colors: { pink: 'x', yellow: 'mine', teal: '' } } },
        },
      },
    ])
    expect(config).toEqual(BUILTIN_CONFIG)
    expect(problems).toEqual([
      'a: not a JSON object',
      'b: palette.pink: not a color (red, orange, yellow, green, teal, blue, purple, gray)',
      'b: palette.red: not a #rrggbb value',
      'b: schemes.coding.colors.pink: not a color',
      'b: schemes.coding.colors.yellow: yellow has the same role in every scheme',
      'b: schemes.coding.colors.teal: not a text',
      'b: defaultScheme: no scheme named "nope"',
      'b: density: not one of sparse, normal, rich',
      'b: colorBlindSafe: not true or false',
    ])
  })
})

describe('schemes', () => {
  test('the built-ins, the default first', async () => {
    expect(schemeIds(BUILTIN_CONFIG)).toEqual(['coding', 'research', 'summary', 'explain'])
    const { config } = mergeConfig(BUILTIN_CONFIG, [{ path: 'p', data: { defaultScheme: 'summary' } }])
    expect(schemeIds(config)).toEqual(['summary', 'coding', 'research', 'explain'])
  })

  test('every scheme gives the five free colors a meaning, and only those', async () => {
    expect(FREE_COLORS).toEqual(['orange', 'green', 'teal', 'blue', 'purple'])
    for (const scheme of Object.values(BUILTIN_CONFIG.schemes)) expect(Object.keys(scheme.colors).sort()).toEqual([...FREE_COLORS].sort())
  })

  test('the explain scheme', async () => {
    expect(BUILTIN_CONFIG.schemes.explain!.colors).toEqual({
      orange: 'a caveat or exception',
      green: 'a rule of thumb, or what to do',
      teal: 'a term being defined',
      blue: 'an example',
      purple: "a simplification that isn't exactly true",
    })
  })

  test('the legend lists the fixed roles, the free colors and the density', async () => {
    const lines = describeScheme(BUILTIN_CONFIG, 'research').split('\n')
    expect(lines[0]).toBe('Highlight scheme: research (researching a question, comparing options, weighing evidence)')
    expect(lines[1]).toBe('  yellow  the key point or the answer')
    expect(lines).toContain('  teal    a definition or key term')
    expect(lines.at(-1)).toBe('Density: normal. Other schemes: coding, summary, explain.')
  })
})

describe('buildVocabulary', () => {
  test('lists the fixed roles, every scheme, the tool and both config paths', async () => {
    const text = vocabulary()
    expect(text).toContain('- yellow = the key point or the answer')
    expect(text).toContain('- red = a risk: irreversible, breaks something, security; always with a word cue such as "Risk:"')
    expect(text).toContain('- gray = detail, safe to skip')
    for (const id of ['coding', 'research', 'summary', 'explain']) expect(text).toContain(`- ${id}: for `)
    expect(text).toContain('orange = caution: a caveat or side effect;')
    expect(text).toContain('The session starts with `coding`.')
    expect(text).toContain('call mcp__x__set_scheme')
    expect(text).toContain(paths.user)
    expect(text).toContain(paths.project)
  })

  test('explains entity colors and their legend', async () => {
    const text = vocabulary()
    expect(text).toContain('give each its own color from orange, green, teal, blue, purple, and use it for every mention of that thing in the reply')
    expect(text).toContain('Legend: {teal|Reno} · {purple|CUBIC}')
    expect(text).toContain('Yellow, red and gray need no legend.')
  })

  test('states the minimum before the density rules', async () => {
    const text = vocabulary()
    const minimum = text.indexOf('Every reply longer than about 15 lines marks at least its answer or key point in yellow.')
    expect(minimum).toBeGreaterThan(-1)
    expect(text).toContain('Risks, warnings and destructive steps always get red with a word cue, whatever the length of the reply.')
    expect(minimum).toBeLessThan(text.indexOf('How much (density: normal):'))
    expect(text.split('\n')[2]).not.toMatch(/worse than none/)
  })

  test('gives the rules of the configured density', async () => {
    const at = (density: string) => vocabulary(mergeConfig(BUILTIN_CONFIG, [{ path: 'p', data: { density } }]).config)
    expect(at('sparse')).toContain('At most 5 inline spans in one reply (about 1-3 per screen) and at most 3 colors.')
    expect(at('sparse')).toContain('Every span, yellow and gray included, is a short phrase of 2-8 words.')
    expect(at('sparse')).not.toContain('Span length (binding):')
    expect(at('normal')).toContain('Good: {green|Rule of thumb:} duplicate ACKs mean mild congestion. Bad: {green|Rule of thumb: duplicate ACKs mean mild congestion.}')
    expect(at('normal')).toContain('About one span per paragraph or list item that matters, and at most 5 colors in one reply.')
    expect(at('rich')).toContain('Color every mention of each compared thing')
    expect(at('rich')).toContain('At most 7 colors in one reply.')
    for (const density of ['sparse', 'normal', 'rich']) {
      expect(at(density)).toContain(`How much (density: ${density}):`)
      expect(at(density)).toContain('Never color a heading, or anything markdown already marks')
    }
    expect(at('normal')).not.toContain('At most 5 inline spans')
  })

  test('drops the color vision rule when colorBlindSafe is off', async () => {
    const rule = 'never let them carry a contrast in one reply: blue/purple'
    expect(vocabulary()).toContain(rule)
    expect(vocabulary(mergeConfig(BUILTIN_CONFIG, [{ path: 'p', data: { colorBlindSafe: false } }]).config)).not.toContain(rule)
  })

  test('follows the config', async () => {
    const { config } = mergeConfig(BUILTIN_CONFIG, [
      { path: 'p', data: { defaultScheme: 'research', schemes: { coding: { colors: { teal: 'your config' } } } } },
    ])
    const text = vocabulary(config)
    expect(text).toContain('The session starts with `research`.')
    expect(text).toContain('teal = your config;')
  })
})
