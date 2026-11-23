// A reply while it streams: Claude Code draws it itself, line batch by line
// batch (the `classic.MessageDisplay` event), and `ui.render` sees a block
// only once it is complete. Each batch is shown with its tags turned into
// terminal colors (or removed), and the section lines dropped, so the raw
// syntax never shows.
//
// Pure, like parse.ts: the hooks module keeps one StreamState per message.

import { BOLD_COLORS, type ColorName, type Palette } from './palette'
import { COLOR_TAGS, FENCE, type Resolve, SECTION_CLOSE, SECTION_OPEN, replaceInlineTags, stripInlineTags } from './parse'

/** What carries over from one batch of lines to the next. */
export type StreamState = {
  /** The marker of the open code fence, or null outside one. */
  fence: string | null
  /** Inside a `::: color` section whose closing line has not come yet. */
  isInSection: boolean
}

export const startStream = (): StreamState => ({ fence: null, isInSection: false })

/** How to draw inline tags: in terminal colors, or (null) removed. */
export type Paint = { palette: Palette; isRedBold: boolean } | null

/**
 * One batch of lines as it is shown: tags drawn or removed, section lines
 * dropped, code fences and inline code left alone. Updates `state`.
 * The batch is whole lines, except at the end of a reply.
 */
export function showDelta(state: StreamState, delta: string, paint: Paint, resolve: Resolve = COLOR_TAGS): string {
  const lines = delta.split('\n')
  let out = ''
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    const isLast = i === lines.length - 1
    if (isLast && line === '') break
    const shown = showLine(state, line, paint, resolve)
    if (shown !== null) out += isLast ? shown : `${shown}\n`
  }
  return out
}

/** The line as shown, or null to drop it. */
function showLine(state: StreamState, line: string, paint: Paint, resolve: Resolve): string | null {
  if (state.fence !== null) {
    if (line.trim().startsWith(state.fence)) state.fence = null
    return line
  }
  const fence = FENCE.exec(line)
  if (fence) {
    state.fence = fence[1]!
    return line
  }
  const open = SECTION_OPEN.exec(line)
  if (open && resolve(open[1]!) !== undefined) {
    state.isInSection = true
    return null
  }
  if (state.isInSection && SECTION_CLOSE.test(line)) {
    state.isInSection = false
    return null
  }
  // A table row keeps no tags: the native table measures its cells' width.
  if (paint === null || /^\s*\|/.test(line)) return stripInlineTags(line, resolve)
  return paintInlineTags(line, paint, resolve)
}

const RESET_COLOR = '\x1b[39m'

/** The line with each inline tag drawn in its color (24-bit SGR); a tag drawn plain loses its braces. */
export function paintInlineTags(line: string, paint: NonNullable<Paint>, resolve: Resolve = COLOR_TAGS): string {
  const wrap = (color: ColorName | null, inner: string) => {
    if (color === null) return inner
    const on = sgr(paint.palette[color])
    // An inner tag ends with a reset to the default color: go back to ours.
    const body = inner.replaceAll(RESET_COLOR, RESET_COLOR + on)
    return paint.isRedBold && BOLD_COLORS.has(color)
      ? `\x1b[1m${on}${body}${RESET_COLOR}\x1b[22m`
      : `${on}${body}${RESET_COLOR}`
  }
  return replaceInlineTags(line, wrap, resolve)
}

function sgr(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16)
  return `\x1b[38;2;${(n >> 16) & 255};${(n >> 8) & 255};${n & 255}m`
}
