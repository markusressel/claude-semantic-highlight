import { describe, expect, test } from 'claude-code/testing'

import { PALETTE, PALETTE_NORMAL_VISION } from '../src/palette'
import { BUILTIN_CONFIG, FREE_COLORS, describeScheme, mergeConfig, schemeIds } from '../src/schemes'
import { buildVocabulary, schemeRolesLine } from '../src/vocabulary'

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
  test('lists the fixed roles, the default scheme in full, the others by name, the tool and both config paths', async () => {
    const text = vocabulary()
    expect(text).toContain('- answer = the answer or key point: one phrase, or at most one sentence.')
    expect(text).not.toMatch(/answer[^\n]*\d+ words/)
    expect(text).toContain('- risk = irreversible, breaks something, or security: the cue and the danger in one clause')
    expect(text).toContain('- skip = detail a reader can skip')
    expect(text).toContain('The session starts with the scheme `coding`')
    expect(text).toContain('- caveat = a caveat or side effect: {caveat|Caveat:} ...')
    for (const id of ['research', 'summary', 'explain']) expect(text).toContain(`${id} (`)
    expect(text).not.toContain('term = a term being defined')
    expect(text).toContain('call mcp__x__set_scheme')
    expect(text).toContain(paths.user)
    expect(text).toContain(paths.project)
  })

  test('names no colors, only meanings', async () => {
    const text = vocabulary()
    for (const color of ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'gray']) {
      expect(text).not.toMatch(new RegExp(`\\b${color}\\b`))
    }
  })

  test('shows the slots and their legend in a whole example', async () => {
    const text = vocabulary()
    expect(text).toContain('Every mention gets its slot, and a legend opens the reply')
    expect(text).toContain('Legend: {a|backup.sh} · {b|cleanup.sh}')
    expect(text.match(/<example>/g)).toHaveLength(3)
  })

  test('states the minimum, the short-reply rule and no tags in tables', async () => {
    const text = vocabulary()
    expect(text).toContain('- A reply over about 15 lines marks at least its answer.')
    expect(text).toContain('- A reply under about 5 lines gets one tag at most: its answer or a risk.')
    expect(text).toContain('code, inline code, tables, file contents and commit messages stay untagged')
  })

  test('gives the rules of the configured density', async () => {
    const at = (density: string) => vocabulary(mergeConfig(BUILTIN_CONFIG, [{ path: 'p', data: { density } }]).config)
    expect(at('sparse')).toContain('at most 5 tags in the whole reply')
    expect(at('normal')).toContain('about one tag per paragraph that matters')
    expect(at('rich')).toContain('tag every mention of the compared things')
    expect(at('normal')).not.toContain('at most 5 tags in the whole reply')
  })

  test('a short question is allowed in the role for questions, if the scheme has one', async () => {
    expect(vocabulary()).toContain('{you|Shall I push it?}')
    const explain = mergeConfig(BUILTIN_CONFIG, [{ path: 'p', data: { defaultScheme: 'explain' } }]).config
    expect(vocabulary(explain)).not.toContain('A short question')
  })

  test('the trust rules follow the scheme: doubt roles take a whole hedged claim, "Not checked" only after work', async () => {
    const text = vocabulary()
    expect(text).toContain('{guess|...} and {caveat|...} cover the whole doubtful claim, one sentence at most')
    expect(text).toContain('{verified|...} only for what you checked in this session')
    expect(text).toContain('{caveat|Not checked:}')
    expect(text).toContain('Not in explanations, and not in replies under about 15 lines.')
    const summary = vocabulary(mergeConfig(BUILTIN_CONFIG, [{ path: 'p', data: { defaultScheme: 'summary' } }]).config)
    expect(summary).toContain('{opinion|...} cover the whole doubtful claim')
    expect(summary).not.toContain('{verified|')
    expect(summary).toContain('or out: Not checked: the Windows path')
  })

  test('drops the color vision rule when colorBlindSafe is off', async () => {
    const rule = 'say a contrast in words too'
    expect(vocabulary()).toContain(rule)
    expect(vocabulary(mergeConfig(BUILTIN_CONFIG, [{ path: 'p', data: { colorBlindSafe: false } }]).config)).not.toContain(rule)
  })

  test('follows the config', async () => {
    const { config } = mergeConfig(BUILTIN_CONFIG, [
      { path: 'p', data: { defaultScheme: 'coding', schemes: { coding: { roles: { mine: { meaning: 'your config', color: 'teal' } } } } } },
    ])
    expect(vocabulary(config)).toContain('- mine = your config: {mine|Mine:} ...')
  })

  test('the roles line for a switch names every role with its meaning', async () => {
    expect(schemeRolesLine('explain', BUILTIN_CONFIG.schemes.explain!)).toBe(
      'Scheme: explain. Its roles, each marking a label or a short name: caveat = a caveat or exception; rule = a rule of thumb, or what to do; term = a term being defined; example = an example; simplification = a simplification that isn\'t exactly true.',
    )
  })
})
