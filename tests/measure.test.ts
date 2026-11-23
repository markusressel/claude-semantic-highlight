import { describe, expect, test } from 'claude-code/testing'

import { measure, limitsBroken } from '../src/measure'
import { BUILTIN_CONFIG } from '../src/schemes'
import { buildVocabulary } from '../src/vocabulary'

// Shortened from a live reply (Sonnet 5.5, 2026-11-23) that broke the rules.
const OVERUSED = `Legend: {yellow|key point} · {blue|reference}

{yellow|Each sender limits its own rate with a congestion window (cwnd), and grows or shrinks it based on signs of loss or delay.}

**Phases (classic Reno/NewReno, {blue|RFC 5681}, {blue|RFC 6582})**

1. **Slow start.** \`cwnd\` starts at about 10 segments ({blue|RFC 6928}).
2. Retransmission uses an estimate ({blue|RFC 6298}).

- **SACK** ({blue|RFC 2018}): the receiver reports which ranges arrived.
- **ECN** ({blue|RFC 3168}): routers mark packets.
- **CUBIC** ({blue|RFC 9438}): the Linux default.`

const KEPT = `Legend: {yellow|the answer} · {blue|your turn}

{yellow|Restart the service}: the config is read only at start.

::: red
**Irreversible:** the migration drops the \`legacy\` table.
:::

Then {blue|confirm the backup exists} before you run it.`

describe('measure', () => {
  test('counts spans, colors, the longest span and colored headings', async () => {
    expect(measure(OVERUSED)).toEqual({ spans: 10, colors: ['yellow', 'blue'], longest: 23, coloredHeadings: 1, sections: 0, lines: 8 })
  })

  test('a span with markdown inside counts once', async () => {
    expect(measure('A {red|**very** risky} step.').spans).toBe(1)
  })

  test('the live reply breaks the limits, a sparse one keeps them', async () => {
    expect(limitsBroken(OVERUSED)).toEqual([
      '10 spans (at most 5)',
      'a span of 23 words (at most 8)',
      '1 colored heading(s)',
    ])
    expect(limitsBroken(KEPT)).toEqual([])
  })

  test('a long reply with nothing marked is under the minimum, a short one is not', async () => {
    const long = Array.from({ length: 20 }, (_, i) => `Line ${i + 1} of a long answer.`).join('\n')
    expect(limitsBroken(long)).toEqual(['under the minimum: 20 lines and nothing marked'])
    expect(limitsBroken(long.split('\n').slice(0, 10).join('\n'))).toEqual([])
    expect(limitsBroken(`${long}\n\nSo: {yellow|restart the service}.`)).toEqual([])
    expect(limitsBroken(`::: red\n**Risk:** it drops the table.\n:::\n\n${long}`)).toEqual([])
  })

  test('lines in code blocks do not count', async () => {
    const code = '```\n' + Array.from({ length: 30 }, () => 'x = 1').join('\n') + '\n```'
    expect(measure(`Run this:\n\n${code}`).lines).toBe(1)
  })

  test('the vocabulary states the minimum before the limits', async () => {
    const text = buildVocabulary({ config: BUILTIN_CONFIG, tool: 't', paths: { user: 'u', project: 'p' } })
    const minimum = text.indexOf('Every reply longer than about 15 lines marks at least its answer or key point (yellow by default), with 1-3 short spans.')
    expect(minimum).toBeGreaterThan(-1)
    expect(text).toContain('Risks, warnings and destructive steps always get red with a word cue, whatever the length of the reply.')
    expect(minimum).toBeLessThan(text.indexOf('At most 5 inline spans'))
    expect(text).not.toContain('usually needs no color at all')
    expect(text.split('\n')[2]).not.toMatch(/worse than none/)
  })

  test('the vocabulary states the same limits', async () => {
    const text = buildVocabulary({ config: BUILTIN_CONFIG, tool: 't', paths: { user: 'u', project: 'p' } })
    expect(text).toContain('At most 5 inline spans in one reply (about 1-3 per screen) and at most 3 colors.')
    expect(text).toContain('A span is a short phrase of 2-8 words, never a whole sentence.')
    expect(text).toContain('Never color a heading, or anything markdown already marks: inline code, links, bold, list markers.')
    expect(text).not.toContain('say so in one line')
  })
})
