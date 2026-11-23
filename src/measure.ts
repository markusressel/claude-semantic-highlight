// Measures how a reply uses highlighting, against the minimum and the limits
// the vocabulary gives the model at each density. Pure, like the parser: for tests now, and for
// measuring real replies later (docs/DESIGN.md, "Token cost and overuse").

import type { ColorName } from './palette'
import { type Block, type Line, parse, stripInlineTags } from './parse'
import type { Density } from './schemes'

export type Limits = {
  /** Inline spans in one reply; null for no count limit. */
  spans: number | null
  colors: number
  /** Words in one span of a color other than yellow and gray: a label or a key phrase. */
  words: number
  /** Words in one yellow span: a phrase or at most one sentence. */
  yellowWords: number
  /** Whether gray spans may be longer (whole sentences of skippable detail). */
  isGrayLong: boolean
  /** The share of the reply's words inside inline spans. */
  share: number
}

// `sparse` is the research's budget (docs/RESEARCH.md, "How much"). `normal`
// and `rich` are judgment calls for a reader who wants more color.
export const LIMITS: Record<Density, Limits> = {
  sparse: { spans: 5, colors: 3, words: 8, yellowWords: 8, isGrayLong: false, share: 0.1 },
  normal: { spans: null, colors: 5, words: 6, yellowWords: 20, isGrayLong: true, share: 0.3 },
  rich: { spans: null, colors: 7, words: 6, yellowWords: 20, isGrayLong: true, share: 0.6 },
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
  /** Words in the longest yellow tag. */
  longestYellow: number
  /** Words in the longest tag that is neither yellow nor gray. */
  longestOther: number
  /** The most sentences in one yellow tag. */
  yellowSentences: number
  /** Tags other than yellow and gray that hold a whole sentence (end in . ! or ?). */
  sentenceSpans: number
  /** Words outside code blocks and legend lines, tags removed. */
  words: number
  /** Words inside inline tags. */
  coloredWords: number
  /** Heading lines (`#`, or wholly bold) that hold a tag. */
  coloredHeadings: number
  /** Sections, at any depth. */
  sections: number
  /** Non-blank lines outside code blocks. */
  lines: number
}

export function measure(text: string): Measure {
  const { lines, words } = countText(text)
  const result: Measure = {
    spans: 0,
    colors: [],
    longest: 0,
    longestYellow: 0,
    longestOther: 0,
    yellowSentences: 0,
    sentenceSpans: 0,
    words,
    coloredWords: 0,
    coloredHeadings: 0,
    sections: 0,
    lines,
  }
  const colors = new Set<ColorName>()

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
      if (run.color === 'yellow') {
        result.longestYellow = Math.max(result.longestYellow, count)
        result.yellowSentences = Math.max(result.yellowSentences, sentenceCount(run.text))
      } else if (run.color !== 'gray') {
        result.longestOther = Math.max(result.longestOther, count)
        if (count >= 3 && /[.!?]["')\]]?\s*$/.test(run.text)) result.sentenceSpans++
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

  visit(parse(text))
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
function countText(text: string): { lines: number; words: number } {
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
      if (!LEGEND.test(line)) words += wordCount(stripInlineTags(line))
    }
  }
  return { lines, words }
}

/** The rules a reply breaks at a density, the minimum and the limits, one line each; empty when it keeps them. */
export function limitsBroken(text: string, density: Density): string[] {
  const m = measure(text)
  const limits = LIMITS[density]
  const broken: string[] = []
  if (m.lines > MINIMUM_LINES && m.spans + m.sections === 0) {
    broken.push(`under the minimum: ${m.lines} lines and nothing marked`)
  }
  if (limits.spans !== null && m.spans > limits.spans) broken.push(`${m.spans} spans (at most ${limits.spans})`)
  if (m.colors.length > limits.colors) broken.push(`${m.colors.length} colors (at most ${limits.colors})`)
  if (!limits.isGrayLong && m.longest > limits.words) {
    broken.push(`a span of ${m.longest} words (at most ${limits.words})`)
  } else {
    if (m.longestYellow > limits.yellowWords) broken.push(`a yellow span of ${m.longestYellow} words (at most ${limits.yellowWords})`)
    if (m.longestOther > limits.words) broken.push(`a span of ${m.longestOther} words (at most ${limits.words})`)
  }
  if (m.yellowSentences > 1) broken.push(`a yellow span of ${m.yellowSentences} sentences (at most 1)`)
  if (m.sentenceSpans > 0) broken.push(`${m.sentenceSpans} whole sentence(s) in a color other than yellow or gray`)
  const share = m.words === 0 ? 0 : m.coloredWords / m.words
  if (m.words >= SHARE_MIN_WORDS && share > limits.share) {
    broken.push(`${Math.round(share * 100)}% of the words colored (at most ${Math.round(limits.share * 100)}%)`)
  }
  if (m.coloredHeadings > 0) broken.push(`${m.coloredHeadings} colored heading(s)`)
  return broken
}
