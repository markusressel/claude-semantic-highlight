// The limits the renderer keeps whatever the model wrote. Pure, like parse.ts.
// Counted limits are the rules a model keeps least (docs/RESEARCH-MODELS.md,
// proposal 1), so the drawing holds them:
//
// - A tag in a heading (`#`, or a wholly bold line) is drawn plain.
// - An answer span is colored up to the end of its first sentence.
// - Past the density's number of colors, further colors are drawn plain. The
//   fixed roles (answer, risk, skip) always keep theirs, then the slots'
//   (src/tags.ts gives them priority too); the others are kept in the order
//   the reply first uses them.
//
// Role spans are not cut down to their label: that would change what they
// say. src/measure.ts keeps reporting what the model wrote.

import { LIMITS } from './measure'
import type { ColorName } from './palette'
import type { Block, Line, Span } from './parse'
import { type Density, FIXED_ROLES } from './schemes'

const FIXED_COLORS: ReadonlySet<ColorName> = new Set(Object.values(FIXED_ROLES).map(r => r.color))
const ANSWER = FIXED_ROLES.answer.color

/** The blocks as drawn, and the colors they keep. */
export function enforce(
  blocks: Block[],
  density: Density,
  slotColors: ReadonlySet<ColorName> = new Set(),
): { blocks: Block[]; colors: Set<ColorName> } {
  const kept = keptColors(blocks, LIMITS[density].colors, slotColors)
  return { blocks: blocks.flatMap(b => enforceBlock(b, kept)), colors: kept }
}

/** The fixed roles' colors the reply uses, then the slots', then the others in order of first use, up to `max`. */
function keptColors(blocks: Block[], max: number, slotColors: ReadonlySet<ColorName>): Set<ColorName> {
  const order: ColorName[] = []
  const visit = (bs: Block[]) => {
    for (const b of bs) {
      if (b.kind === 'section') {
        order.push(b.color)
        visit(b.blocks)
      } else if (b.kind === 'paragraph') {
        for (const line of b.lines) if (!isHeading(line)) for (const s of line.spans) if (s.color) order.push(s.color)
      }
    }
  }
  visit(blocks)
  const used = [...new Set(order)]
  const kept = new Set(used.filter(c => FIXED_COLORS.has(c)))
  for (const c of used) if (kept.size < max && slotColors.has(c)) kept.add(c)
  for (const c of used) if (kept.size < max && !kept.has(c)) kept.add(c)
  return kept
}

function enforceBlock(block: Block, kept: Set<ColorName>): Block[] {
  switch (block.kind) {
    case 'markdown':
      return [block]
    case 'section': {
      const inner = block.blocks.flatMap(b => enforceBlock(b, kept))
      return kept.has(block.color) ? [{ ...block, blocks: inner }] : inner
    }
    case 'paragraph':
      return [{ kind: 'paragraph', lines: block.lines.map(line => enforceLine(line, kept)) }]
  }
}

function isHeading(line: Line): boolean {
  const words = line.spans.filter(s => s.text.trim() !== '')
  return line.isHeading || (words.length > 0 && words.every(s => s.bold))
}

const plain = (s: Span): Span => {
  const { color: _, ...rest } = s
  return rest
}

function enforceLine(line: Line, kept: Set<ColorName>): Line {
  if (isHeading(line)) return { ...line, spans: line.spans.map(plain) }
  const spans = line.spans.map(s => (s.color && !kept.has(s.color) ? plain(s) : s))
  return { ...line, spans: firstSentenceOfAnswers(spans) }
}

/** End of a sentence followed by more text. */
const SENTENCE_END = /[.!?]["')\]]?(?=\s+\S)/

/** Each run of answer spans keeps its color up to the end of its first sentence. */
function firstSentenceOfAnswers(spans: Span[]): Span[] {
  const out: Span[] = []
  for (let i = 0; i < spans.length; ) {
    if (spans[i]!.color !== ANSWER) {
      out.push(spans[i++]!)
      continue
    }
    const run: Span[] = []
    while (i < spans.length && spans[i]!.color === ANSWER) run.push(spans[i++]!)
    const end = SENTENCE_END.exec(run.map(s => s.text).join(''))
    let cut = end ? end.index + end[0].length : Number.POSITIVE_INFINITY
    for (const span of run) {
      if (cut >= span.text.length) out.push(span)
      else if (cut <= 0) out.push(plain(span))
      else out.push({ ...span, text: span.text.slice(0, cut) }, plain({ ...span, text: span.text.slice(cut) }))
      cut -= span.text.length
    }
  }
  return out
}
