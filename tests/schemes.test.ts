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
      { path: 'project', data: { palette: { red: '#333333' }, density: 'sparse', schemes: { coding: { roles: { mine: { meaning: 'your config', color: 'teal' } } } } } },
    ])
    expect(problems).toEqual([])
    expect(config.palette.red).toBe('#333333')
    expect(config.palette.blue).toBe('#222222')
    expect(config.defaultScheme).toBe('research')
    expect(config.density).toBe('sparse')
    expect(config.colorBlindSafe).toBe(false)
    // A role in another role's color replaces it.
    expect(config.schemes.coding!.roles.mine).toEqual({ meaning: 'your config', color: 'teal' })
    expect(config.schemes.coding!.roles.changed).toBeUndefined()
    expect(config.schemes.coding!.roles.verified).toEqual(BUILTIN_CONFIG.schemes.coding!.roles.verified)
    expect(BUILTIN_CONFIG.palette.red).toBe(PALETTE.red)
    expect(BUILTIN_CONFIG.schemes.coding!.roles.changed!.meaning).toBe('what changed')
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

  test('a new scheme can be the default, with only the roles it names', async () => {
    const { config, problems } = mergeConfig(BUILTIN_CONFIG, [
      { path: 'p', data: { defaultScheme: 'ops', schemes: { ops: { description: 'running services', roles: { degraded: { meaning: 'degraded', color: 'orange' } } } } } },
    ])
    expect(problems).toEqual([])
    expect(config.defaultScheme).toBe('ops')
    expect(config.schemes.ops).toEqual({ description: 'running services', roles: { degraded: { meaning: 'degraded', color: 'orange' } } })
  })

  test('the old form, a meaning per color, is still read', async () => {
    const { config, problems } = mergeConfig(BUILTIN_CONFIG, [
      { path: 'p', data: { schemes: { coding: { colors: { teal: 'your config' } }, ops: { colors: { orange: 'degraded' } } } } },
    ])
    expect(problems).toEqual([])
    expect(config.schemes.coding!.roles.changed).toEqual({ meaning: 'your config', color: 'teal' })
    expect(config.schemes.ops!.roles).toEqual({ orange: { meaning: 'degraded', color: 'orange' } })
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
          schemes: {
            coding: {
              colors: { pink: 'x', yellow: 'mine', teal: '' },
              roles: { Big: { meaning: 'x', color: 'teal' }, answer: { meaning: 'x', color: 'teal' }, a: { meaning: 'x', color: 'teal' }, odd: { meaning: '', color: 'teal' }, hue: { meaning: 'x', color: 'red' } },
            },
            empty: {},
          },
        },
      },
    ])
    expect({ ...config, schemes: { ...config.schemes, empty: undefined } }).toEqual({ ...BUILTIN_CONFIG, schemes: { ...BUILTIN_CONFIG.schemes, empty: undefined } })
    expect(problems).toEqual([
      'a: not a JSON object',
      'b: palette.pink: not a color (red, orange, yellow, green, teal, blue, purple, gray)',
      'b: palette.red: not a #rrggbb value',
      'b: schemes.coding.roles.Big: a role name is lowercase letters only',
      'b: schemes.coding.roles.answer: answer is a fixed role, a slot or a color name',
      'b: schemes.coding.roles.a: a is a fixed role, a slot or a color name',
      'b: schemes.coding.roles.odd.meaning: not a text',
      'b: schemes.coding.roles.hue.color: not one of orange, green, teal, blue, purple',
      'b: schemes.coding.colors.pink: not a color',
      'b: schemes.coding.colors.yellow: yellow has the same role in every scheme',
      'b: schemes.coding.colors.teal: not a text',
      'b: schemes.empty: no roles',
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

  test('every scheme gives each free color one role, named apart from the fixed roles and slots', async () => {
    expect(FREE_COLORS).toEqual(['orange', 'green', 'teal', 'blue', 'purple'])
    for (const scheme of Object.values(BUILTIN_CONFIG.schemes)) {
      expect(Object.values(scheme.roles).map(r => r.color).sort()).toEqual([...FREE_COLORS].sort())
      for (const name of Object.keys(scheme.roles)) expect(name).toMatch(/^[a-z]+$/)
    }
  })

  test('a role name shared by two schemes has the same color in both', async () => {
    const colors = new Map<string, string>()
    for (const scheme of Object.values(BUILTIN_CONFIG.schemes)) {
      for (const [name, r] of Object.entries(scheme.roles)) {
        expect(colors.get(name) ?? r.color).toBe(r.color)
        colors.set(name, r.color)
      }
    }
  })

  test('the explain scheme', async () => {
    expect(BUILTIN_CONFIG.schemes.explain!.roles).toEqual({
      caveat: { meaning: 'a caveat or exception', color: 'orange' },
      rule: { meaning: 'a rule of thumb, or what to do', color: 'green' },
      term: { meaning: 'a term being defined', color: 'teal' },
      example: { meaning: 'an example', color: 'blue' },
      simplification: { meaning: "a simplification that isn't exactly true", color: 'purple' },
    })
  })

  test('the legend lists the roles with their colors, the slots and the density', async () => {
    const lines = describeScheme(BUILTIN_CONFIG, 'research').split('\n')
    expect(lines[0]).toBe('Highlight scheme: research (researching a question, comparing options, weighing evidence)')
    expect(lines[1]).toBe('  answer    the key point or the answer (yellow)')
    expect(lines).toContain('  term      a definition or key term (teal)')
    expect(lines).toContain('  Compared things: a, b, c, d, in the colors the reply leaves free (see its legend).')
    expect(lines.at(-1)).toBe('Density: normal. Other schemes: coding, summary, explain.')
  })
})

describe('buildVocabulary', () => {
  test('lists the fixed roles, every scheme, the tool and both config paths', async () => {
    const text = vocabulary()
    expect(text).toContain('- answer = the key point or the answer')
    expect(text).toContain('- risk = a risk: irreversible, breaks something, security; always with a word cue such as "Risk:"')
    expect(text).toContain('- skip = detail, safe to skip')
    for (const id of ['coding', 'research', 'summary', 'explain']) expect(text).toContain(`- ${id}: for `)
    expect(text).toContain('caveat = a caveat or side effect;')
    expect(text).toContain('term = a term being defined;')
    expect(text).toContain('The session starts with `coding`.')
    expect(text).toContain('call mcp__x__set_scheme')
    expect(text).toContain(paths.user)
    expect(text).toContain(paths.project)
  })

  test('names no colors, only meanings', async () => {
    const text = vocabulary()
    const syntax = text.slice(0, text.indexOf('Config:'))
    for (const color of ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'gray']) {
      expect(syntax).not.toMatch(new RegExp(`\\b${color}\\b`))
    }
  })

  test('explains the slots and their legend, and leaves the role legend to the terminal', async () => {
    const text = vocabulary()
    expect(text).toContain('give each a slot, a, b, c, d, and tag every mention of that thing in the reply with it')
    expect(text).toContain('Legend: {a|Reno} · {b|CUBIC}')
    expect(text).toContain("the terminal draws a legend of the ones a reply uses, so don't write one")
  })

  test('states the minimum before the density rules', async () => {
    const text = vocabulary()
    const minimum = text.indexOf('Every reply longer than about 15 lines marks at least its answer or key point with {answer|...}.')
    expect(minimum).toBeGreaterThan(-1)
    expect(text).toContain('Risks, warnings and destructive steps always get {risk|...} with a word cue, whatever the length of the reply.')
    expect(minimum).toBeLessThan(text.indexOf('How much (density: normal):'))
  })

  test('gives the rules of the configured density', async () => {
    const at = (density: string) => vocabulary(mergeConfig(BUILTIN_CONFIG, [{ path: 'p', data: { density } }]).config)
    expect(at('sparse')).toContain('At most 5 inline tags in one reply (about 1-3 per screen) and at most 3 different tags.')
    expect(at('sparse')).toContain('Every tag, answer and skip included, holds a short phrase of 2-8 words.')
    expect(at('sparse')).not.toContain('Span length (binding):')
    expect(at('normal')).toContain('Good: {rule|Rule of thumb:} duplicate ACKs mean mild congestion. Bad: {rule|Rule of thumb: duplicate ACKs mean mild congestion.}')
    expect(at('normal')).toContain('An answer is one phrase or at most one sentence (about 20 words)')
    expect(at('normal')).toContain('About one tag per paragraph or list item that matters, and at most 5 different tags in one reply.')
    expect(at('rich')).toContain('Tag every mention of each compared thing')
    expect(at('rich')).toContain('At most 7 different tags in one reply.')
    for (const density of ['sparse', 'normal', 'rich']) {
      expect(at(density)).toContain(`How much (density: ${density}):`)
      expect(at(density)).toContain('Never tag a heading, or anything markdown already marks')
    }
    expect(at('normal')).not.toContain('At most 5 inline tags')
  })

  test('drops the color vision rule when colorBlindSafe is off', async () => {
    const rule = 'a contrast never rests on the tag alone'
    expect(vocabulary()).toContain(rule)
    expect(vocabulary(mergeConfig(BUILTIN_CONFIG, [{ path: 'p', data: { colorBlindSafe: false } }]).config)).not.toContain(rule)
  })

  test('follows the config', async () => {
    const { config } = mergeConfig(BUILTIN_CONFIG, [
      { path: 'p', data: { defaultScheme: 'research', schemes: { coding: { roles: { mine: { meaning: 'your config', color: 'teal' } } } } } },
    ])
    const text = vocabulary(config)
    expect(text).toContain('The session starts with `research`.')
    expect(text).toContain('mine = your config')
  })
})
