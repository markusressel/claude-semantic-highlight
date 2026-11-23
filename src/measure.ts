// Measures how a reply uses highlighting, against the hard limits the
// vocabulary gives the model. Pure, like the parser: for tests now, and for
// measuring real replies later (docs/DESIGN.md, "Token cost and overuse").

import type { ColorName } from './palette'
import { type Block, type Line, parse } from './parse'

export const LIMITS = { spans: 5, colors: 3, words: 8 } as const

/** A reply longer than this many lines (outside code blocks) marks at least one thing. */
export const MINIMUM_LINES = 15

export type Measure = {
  /** Inline tags: runs of spans in one color. */
  spans: number
  /** Every color used, inline or as a section. */
  colors: ColorName[]
  /** Words in the longest inline tag. */
  longest: number
  /** Heading lines (`#`, or wholly bold) that hold a tag. */
  coloredHeadings: number
  /** Sections, at any depth. */
  sections: number
  /** Non-blank lines outside code blocks. */
  lines: number
}

export function measure(text: string): Measure {
  const result: Measure = { spans: 0, colors: [], longest: 0, coloredHeadings: 0, sections: 0, lines: countLines(text) }
  const colors = new Set<ColorName>()

  const visitLine = (line: Line) => {
    const words = line.spans.filter(s => s.text.trim() !== '')
    const isHeading = line.isHeading || (words.length > 0 && words.every(s => s.bold))
    let run = null as { color: ColorName; text: string } | null
    const close = () => {
      if (!run) return
      result.spans++
      result.longest = Math.max(result.longest, run.text.trim().split(/\s+/).length)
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

function countLines(text: string): number {
  let fence: string | null = null
  let count = 0
  for (const line of text.split('\n')) {
    const marker = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if (fence !== null) {
      if (marker?.startsWith(fence)) fence = null
    } else if (marker) {
      fence = marker
    } else if (line.trim() !== '') {
      count++
    }
  }
  return count
}

/** The rules a reply breaks, the minimum and the limits, one line each; empty when it keeps them. */
export function limitsBroken(text: string): string[] {
  const m = measure(text)
  const broken: string[] = []
  if (m.lines > MINIMUM_LINES && m.spans + m.sections === 0) {
    broken.push(`under the minimum: ${m.lines} lines and nothing marked`)
  }
  if (m.spans > LIMITS.spans) broken.push(`${m.spans} spans (at most ${LIMITS.spans})`)
  if (m.colors.length > LIMITS.colors) broken.push(`${m.colors.length} colors (at most ${LIMITS.colors})`)
  if (m.longest > LIMITS.words) broken.push(`a span of ${m.longest} words (at most ${LIMITS.words})`)
  if (m.coloredHeadings > 0) broken.push(`${m.coloredHeadings} colored heading(s)`)
  return broken
}
