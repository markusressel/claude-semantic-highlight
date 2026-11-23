import { describe, expect, test } from 'claude-code/testing'

import { LIMITS, limitsBroken, measure } from '../src/measure'
import { BUILTIN_CONFIG, mergeConfig } from '../src/schemes'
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

const SPARSE = `Legend: {blue|your turn}

{yellow|Restart the service}: the config is read only at start.

::: red
**Irreversible:** the migration drops the \`legacy\` table.
:::

Then {blue|confirm the backup exists} before you run it.`

// Entity colors for two algorithms, a key point, and a skippable aside.
const RICH = `Legend: {teal|Reno} · {purple|CUBIC}

{yellow|Both grow the window until loss}, but {teal|Reno} grows it by one segment per round trip, and {purple|CUBIC} along a cubic curve of time.

- {teal|Reno} halves the window on loss, then climbs slowly again.
- {purple|CUBIC} also cuts the window on loss, but climbs back fast and flattens near the old maximum.
- On a long fat link, {purple|CUBIC} fills the pipe far sooner than {teal|Reno}.

{gray|The cubic curve was chosen so that growth depends on the time since the last loss rather than on the round trip time, which makes it fair between flows with different delays.}`

describe('measure', () => {
  test('counts spans, colors, span lengths, words and colored headings', async () => {
    expect(measure(OVERUSED)).toEqual({
      spans: 8,
      colors: ['yellow', 'blue'],
      longest: 23,
      longestAnswer: 23,
      longestRisk: 0,
      longestOther: 2,
      answerSentences: 1,
      sentenceSpans: 0,
      invalidTags: [],
      unknownTags: [],
      words: 69,
      coloredWords: 37,
      coloredHeadings: 1,
      tableTags: 0,
      sections: 0,
      lines: 8,
    })
  })

  test('the legend line is left out', async () => {
    expect(measure('Legend: {teal|Reno} · {purple|CUBIC}\n\n{teal|Reno} halves it.')).toMatchObject({ spans: 1, words: 3, coloredWords: 1 })
  })

  test('a span with markdown inside counts once', async () => {
    expect(measure('A {red|**very** risky} step.').spans).toBe(1)
  })

  test('table rows with tags are counted', async () => {
    const table = '| Thing | Speed |\n| --- | --- |\n| {teal|Redis} | fast |\n| {purple|Postgres} | {yellow|slow} |'
    expect(measure(table)).toMatchObject({ tableTags: 2, spans: 3 })
  })

  test('lines and words in code blocks do not count', async () => {
    const code = '```\n' + Array.from({ length: 30 }, () => 'x = 1').join('\n') + '\n```'
    expect(measure(`Run this:\n\n${code}`)).toMatchObject({ lines: 1, words: 2 })
  })
})

describe('limitsBroken', () => {
  test('the live reply breaks the limits at every density', async () => {
    expect(limitsBroken(OVERUSED, 'sparse')).toEqual([
      '8 spans (at most 5)',
      'a span of 23 words (at most 8)',
      '1 colored heading(s)',
    ])
    expect(limitsBroken(OVERUSED, 'rich')).toEqual(['1 colored heading(s)'])
  })

  test('the share of colored words is checked from 80 words on', async () => {
    const filler = Array.from({ length: 90 }, () => 'word').join(' ')
    expect(limitsBroken(`{yellow|${filler}}`, 'normal')).toContain('100% of the words colored (at most 30%)')
    expect(limitsBroken('{yellow|a short colored reply}', 'normal')).toEqual([])
  })

  test('a sparse reply keeps every density', async () => {
    for (const density of ['sparse', 'normal', 'rich'] as const) expect(limitsBroken(SPARSE, density)).toEqual([])
  })

  test('a rich reply keeps rich, but not sparse', async () => {
    expect(limitsBroken(RICH, 'rich')).toEqual([])
    expect(limitsBroken(RICH, 'sparse')).toEqual([
      '8 spans (at most 5)',
      '4 colors (at most 3)',
      'a span of 32 words (at most 8)',
      '46% of the words colored (at most 10%)',
    ])
  })

  test('a long reply with nothing marked is under the minimum at every density', async () => {
    const long = Array.from({ length: 20 }, (_, i) => `Line ${i + 1} of a long answer.`).join('\n')
    for (const density of ['sparse', 'normal', 'rich'] as const) {
      expect(limitsBroken(long, density)).toEqual(['under the minimum: 20 lines and nothing marked'])
      expect(limitsBroken(long.split('\n').slice(0, 10).join('\n'), density)).toEqual([])
      expect(limitsBroken(`${long}\n\nSo: {yellow|restart the service}.`, density)).toEqual([])
      expect(limitsBroken(`::: red\n**Risk:** it drops the table.\n:::\n\n${long}`, density)).toEqual([])
    }
  })

  test('the vocabulary states the numbers in LIMITS', async () => {
    const at = (density: string) =>
      buildVocabulary({ config: mergeConfig(BUILTIN_CONFIG, [{ path: 'p', data: { density } }]).config, tool: 't', paths: { user: 'u', project: 'p' } })
    expect(at('sparse')).toContain(`At most ${LIMITS.sparse.spans} inline tags in one reply`)
    expect(at('sparse')).toContain(`at most ${LIMITS.sparse.colors} different tags`)
    expect(at('sparse')).toContain(`2-${LIMITS.sparse.words} words`)
    expect(at('normal')).toContain(`at most ${LIMITS.normal.colors} different tags in one reply`)
    expect(at('rich')).toContain(`At most ${LIMITS.rich.colors} different tags in one reply.`)
    for (const density of ['normal', 'rich'] as const) {
      expect(at(density)).toContain(`a key phrase of at most ${LIMITS[density].words} words, never a whole sentence`)
      expect(at(density)).toContain(`at most one sentence (about 20 words), never a paragraph`)
    }
  })

  // From a live reply (Sonnet 5.5, explain scheme, 2026-11-23).
  const OPENING = '{yellow|TCP congestion control stops a sender from overloading the network. The sender keeps a congestion window (cwnd) and infers congestion from loss or delay. It grows cwnd while things look fine and shrinks it when they do not.}'

  test('an answer is at most one sentence, never a paragraph', async () => {
    expect(limitsBroken(OPENING, 'normal')).toEqual(['an answer of 38 words (at most 25)', 'an answer of 3 sentences (at most 1)'])
    expect(limitsBroken('{yellow|The sender keeps a congestion window.} It grows it while no loss is seen.', 'normal')).toEqual([])
    expect(limitsBroken('{yellow|CUBIC grows by a cubic function of time. Reno grows linearly.}', 'rich')).toEqual([
      'an answer of 2 sentences (at most 1)',
    ])
  })

  test('scheme roles mark a label or key phrase, not the sentence', async () => {
    const live = [
      '{purple|Simplification: average rate ≈ cwnd / RTT.} Real rate is bursty.',
      '- {green|Result: cwnd doubles every RTT.} Exponential growth.',
      '{blue|Example: IW=10. RTT 1 sends 10, RTT 2 sends 20, RTT 3 sends 40.}',
      '- {orange|Name is misleading. It is "slow" only compared to sending a full window at once.}',
      '- {green|Rule of thumb: dupACKs mean mild congestion.} Packets still flow.',
    ].join('\n\n')
    expect(limitsBroken(live, 'normal', BUILTIN_CONFIG, 'explain')).toEqual([
      'a span of 15 words (at most 6)',
      '5 whole sentence(s) in a tag other than answer, risk or skip',
    ])
    const fixed = [
      '{purple|Simplification:} average rate ≈ cwnd / RTT. Real rate is bursty.',
      '- {green|Result:} cwnd doubles every RTT.',
      '{blue|Example:} IW=10. RTT 1 sends 10, RTT 2 sends 20, RTT 3 sends 40.',
      '- {green|Rule of thumb:} dupACKs mean mild congestion.',
      '{gray|The name is historical: it is slow only compared to sending a full window at once.}',
    ].join('\n\n')
    expect(limitsBroken(fixed, 'normal')).toEqual([])
  })

  test('the same replies with role names measure the same', async () => {
    const explain = mergeConfig(BUILTIN_CONFIG, [{ path: 'p', data: { defaultScheme: 'explain' } }]).config
    const live = '{answer|TCP congestion control stops a sender from overloading the network. The sender keeps a congestion window.}\n\n- {rule|Rule of thumb: dupACKs mean mild congestion.} Packets still flow.'
    expect(limitsBroken(live, 'normal', explain)).toEqual([
      'a span of 7 words (at most 6)',
      'an answer of 2 sentences (at most 1)',
      '1 whole sentence(s) in a tag other than answer, risk or skip',
    ])
    expect(limitsBroken('{answer|Restart it.} Then {rule|Rule of thumb:} check the log.', 'normal', explain)).toEqual([])
  })

  test('a risk is one clause of up to 12 words, and a short question to the person is no sentence', async () => {
    expect(limitsBroken('{risk|Risk: this deletes every backup older than a week.} Then go.', 'normal')).toEqual([])
    expect(limitsBroken('{risk|Risk: this deletes every backup older than a week, including the ones on the second disk.}', 'normal')).toEqual([
      'a risk of 16 words (at most 12)',
    ])
    expect(limitsBroken('Done. {you|Shall I push it now?}', 'normal')).toEqual([])
    expect(limitsBroken('Done. {verified|Is this really safe?}', 'normal')).toEqual(['1 whole sentence(s) in a tag other than answer, risk or skip'])
  })

  test('a doubt role may hold one whole hedged claim, not two', async () => {
    const claim = "{guess|I haven't run this, so the flag may be named differently in version 3.}"
    expect(limitsBroken(`Done. ${claim}`, 'normal')).toEqual([])
    expect(measure(claim).sentenceSpans).toBe(0)
    expect(limitsBroken('Done. {caveat|This may break on Windows. The path separator differs there.}', 'normal')).toEqual([
      'a span of 10 words (at most 6)',
      '1 whole sentence(s) in a tag other than answer, risk or skip',
    ])
    expect(limitsBroken('{weak|One small study found a modest effect on sleep quality.}', 'normal', BUILTIN_CONFIG, 'research')).toEqual([])
    expect(limitsBroken('{decision|We agreed to ship the new parser in the next release.}', 'normal', BUILTIN_CONFIG, 'summary')).toEqual([
      'a span of 11 words (at most 6)',
      '1 whole sentence(s) in a tag other than answer, risk or skip',
    ])
  })

  test('tags outside the scheme are drawn plain and reported', async () => {
    const m = measure('{answer|Restart it}, see {rule|the rule}, {a|Reno} and {foo|bar}.')
    expect(m.invalidTags).toEqual(['rule'])
    expect(m.unknownTags).toEqual(['foo'])
    expect(m.spans).toBe(2)
    expect(limitsBroken('{answer|Restart it}, see {rule|the rule} and {foo|bar}.', 'normal')).toEqual([
      'not in the scheme, drawn plain: rule',
      'unknown tags: foo',
    ])
  })
})
