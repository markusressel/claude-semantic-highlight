// Measures how a reply uses highlighting, against the minimum and the limits
// the vocabulary gives the model at each density. Pure, like the parser: for tests now, and for
// measuring real replies later (docs/DESIGN.md, "Token cost and overuse").

import type { ColorName } from './palette'
import { type Block, type Line, type Resolve, parse, stripInlineTags } from './parse'
import { BUILTIN_CONFIG, type Config, DOUBT_ROLES, type Density, FIXED_ROLES } from './schemes'
import { tagsFor } from './tags'

export type Limits = {
  /** Inline spans in one reply; null for no count limit. */
  spans: number | null
  colors: number
  /** Words in one span other than answer and skip: a label, a name or a key phrase. */
  words: number
  /** Words in one answer span: a phrase or at most one sentence. */
  answerWords: number
  /** Words in one risk span: the cue and the danger, one clause. */
  riskWords: number
  /** Whether skip spans may be longer (whole sentences of skippable detail). */
  isSkipLong: boolean
  /** The share of the reply's words inside inline spans. */
  share: number
}

// `sparse` is the research's budget (docs/RESEARCH.md, "How much"). `normal`
// and `rich` are judgment calls for a reader who wants more color.
export const LIMITS: Record<Density, Limits> = {
  sparse: { spans: 5, colors: 3, words: 8, answerWords: 8, riskWords: 8, isSkipLong: false, share: 0.1 },
  normal: { spans: null, colors: 5, words: 6, answerWords: 25, riskWords: 12, isSkipLong: true, share: 0.3 },
  rich: { spans: null, colors: 7, words: 6, answerWords: 25, riskWords: 12, isSkipLong: true, share: 0.6 },
}

/** The share of colored words is checked only in replies with at least this many words. */
export const SHARE_MIN_WORDS = 80

const LEGEND = /^\s*Legend:/

/** A reply longer than this many lines (outside code blocks) marks at least one thing. */
export const MINIMUM_LINES = 15

export type Measure = {
  /** Inline tags, legend lines left out: runs of spans in one color. */
  spans: number
  /** Every color used, inline or as a section. */
  colors: ColorName[]
  /** Words in the longest inline tag. */
  longest: number
  /** Words in the longest answer tag. */
  longestAnswer: number
  /** Words in the longest risk tag. */
  longestRisk: number
  /** Words in the longest tag that is neither answer, risk nor skip, nor one doubtful claim (DOUBT_ROLES). */
  longestOther: number
  /** The most sentences in one answer tag. */
  answerSentences: number
  /**
   * Tags other than answer, risk and skip that hold a whole sentence (end in . ! or ?).
   * A short question in a role for questions (you, question) doesn't count,
   * nor one sentence in a doubt role (DOUBT_ROLES): a hedged claim, allowed whole.
   */
  sentenceSpans: number
  /** Names used as tags that are drawn plain: another scheme's roles, a slot without a color. */
  invalidTags: string[]
  /** Names in tag form that are no tag at all. */
  unknownTags: string[]
  /** Words outside code blocks and legend lines, tags removed. */
  words: number
  /** Words inside inline tags. */
  coloredWords: number
  /** Heading lines (`#`, or wholly bold) that hold a tag. */
  coloredHeadings: number
  /** Table rows that hold a tag: the renderer draws such a table as plain lines, not as a table. */
  tableTags: number
  /** Sections, at any depth. */
  sections: number
  /** Non-blank lines outside code blocks. */
  lines: number
}

/** Measures a reply as drawn under one scheme of the config (default: the built-ins' default). */
export function measure(text: string, config: Config = BUILTIN_CONFIG, scheme = config.defaultScheme): Measure {
  const tags = tagsFor(text, config, scheme)
  const { lines, words } = countText(text, tags.resolve)
  const result: Measure = {
    spans: 0,
    colors: [],
    longest: 0,
    longestAnswer: 0,
    longestRisk: 0,
    longestOther: 0,
    answerSentences: 0,
    sentenceSpans: 0,
    invalidTags: tags.invalid,
    unknownTags: tags.unknown,
    words,
    coloredWords: 0,
    coloredHeadings: 0,
    tableTags: 0,
    sections: 0,
    lines,
  }
  const colors = new Set<ColorName>()
  const limits = LIMITS[config.density]
  const askColors = new Set(['you', 'question'].map(tags.resolve).filter((c): c is ColorName => typeof c === 'string'))
  const doubtColors = new Set(DOUBT_ROLES.map(tags.resolve).filter((c): c is ColorName => typeof c === 'string'))

  const visitLine = (line: Line) => {
    if (LEGEND.test(line.spans[0]?.text ?? '')) return
    const words = line.spans.filter(s => s.text.trim() !== '')
    const isHeading = line.isHeading || (words.length > 0 && words.every(s => s.bold))
    let run = null as { color: ColorName; text: string } | null
    const close = () => {
      if (!run) return
      const count = wordCount(run.text)
      result.spans++
      result.coloredWords += count
      result.longest = Math.max(result.longest, count)
      if (run.color === FIXED_ROLES.answer.color) {
        result.longestAnswer = Math.max(result.longestAnswer, count)
        result.answerSentences = Math.max(result.answerSentences, sentenceCount(run.text))
      } else if (run.color === FIXED_ROLES.risk.color) {
        result.longestRisk = Math.max(result.longestRisk, count)
      } else if (doubtColors.has(run.color) && sentenceCount(run.text) === 1) {
        // One doubtful claim, hedged in words: allowed whole.
      } else if (run.color !== FIXED_ROLES.skip.color) {
        result.longestOther = Math.max(result.longestOther, count)
        const isShortQuestion = askColors.has(run.color) && /\?["')\]]?\s*$/.test(run.text) && count <= limits.words
        if (count >= 3 && !isShortQuestion && /[.!?]["')\]]?\s*$/.test(run.text)) result.sentenceSpans++
      }
      run = null
    }
    for (const span of line.spans) {
      if (span.color && run?.color === span.color) run.text += span.text
      else {
        close()
        if (span.color) run = { color: span.color, text: span.text }
      }
      if (span.color) colors.add(span.color)
    }
    close()
    if (isHeading && line.spans.some(s => s.color)) result.coloredHeadings++
    if (/^\s*\|/.test(line.prefix + (line.spans[0]?.text ?? '')) && line.spans.some(s => s.color)) result.tableTags++
  }

  const visit = (blocks: Block[]) => {
    for (const block of blocks) {
      if (block.kind === 'paragraph') block.lines.forEach(visitLine)
      else if (block.kind === 'section') {
        colors.add(block.color)
        result.sections++
        visit(block.blocks)
      }
    }
  }

  visit(parse(text, { resolve: tags.resolve, keepTableTags: true }))
  result.colors = [...colors]
  return result
}

/** Sentences: ends of sentence followed by more text, plus one. */
function sentenceCount(text: string): number {
  return (text.trim().match(/[.!?](?=\s+\S)/g) ?? []).length + 1
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length
}

/** Non-blank lines and words outside code blocks; tags and section fences don't count. */
function countText(text: string, resolve: Resolve): { lines: number; words: number } {
  let fence: string | null = null
  let lines = 0
  let words = 0
  for (const line of text.split('\n')) {
    const marker = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if (fence !== null) {
      if (marker?.startsWith(fence)) fence = null
    } else if (marker) {
      fence = marker
    } else if (line.trim() !== '' && !/^\s{0,3}:::/.test(line)) {
      lines++
      if (!LEGEND.test(line)) words += wordCount(stripInlineTags(line, resolve))
    }
  }
  return { lines, words }
}

/** The rules a reply breaks at a density, the minimum and the limits, one line each; empty when it keeps them. */
export function limitsBroken(text: string, density: Density, config: Config = BUILTIN_CONFIG, scheme?: string): string[] {
  const m = measure(text, config, scheme ?? config.defaultScheme)
  const limits = LIMITS[density]
  const broken: string[] = []
  if (m.lines > MINIMUM_LINES && m.spans + m.sections === 0) {
    broken.push(`under the minimum: ${m.lines} lines and nothing marked`)
  }
  if (limits.spans !== null && m.spans > limits.spans) broken.push(`${m.spans} spans (at most ${limits.spans})`)
  if (m.colors.length > limits.colors) broken.push(`${m.colors.length} colors (at most ${limits.colors})`)
  if (!limits.isSkipLong && m.longest > limits.words) {
    broken.push(`a span of ${m.longest} words (at most ${limits.words})`)
  } else {
    if (m.longestAnswer > limits.answerWords) broken.push(`an answer of ${m.longestAnswer} words (at most ${limits.answerWords})`)
    if (m.longestRisk > limits.riskWords) broken.push(`a risk of ${m.longestRisk} words (at most ${limits.riskWords})`)
    if (m.longestOther > limits.words) broken.push(`a span of ${m.longestOther} words (at most ${limits.words})`)
  }
  if (m.answerSentences > 1) broken.push(`an answer of ${m.answerSentences} sentences (at most 1)`)
  if (m.sentenceSpans > 0) broken.push(`${m.sentenceSpans} whole sentence(s) in a tag other than answer, risk or skip`)
  const share = m.words === 0 ? 0 : m.coloredWords / m.words
  if (m.words >= SHARE_MIN_WORDS && share > limits.share) {
    broken.push(`${Math.round(share * 100)}% of the words colored (at most ${Math.round(limits.share * 100)}%)`)
  }
  if (m.coloredHeadings > 0) broken.push(`${m.coloredHeadings} colored heading(s)`)
  if (m.invalidTags.length > 0) broken.push(`not in the scheme, drawn plain: ${m.invalidTags.join(', ')}`)
  if (m.unknownTags.length > 0) broken.push(`unknown tags: ${m.unknownTags.join(', ')}`)
  return broken
}
