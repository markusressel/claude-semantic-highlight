// Parses the highlight syntax out of a reply's markdown.
//
// Syntax (only these two forms, and only with a tag name the resolver knows):
//   inline:  {answer|the key point}
//   block:   a line `::: risk`, the section's markdown, a line `:::`
//
// The resolver gives each name its color (src/tags.ts), or null for a tag
// drawn as plain text; without one, the tags are the palette's color names.
// Anything else stays plain markdown. Tags inside fenced code blocks and
// inline code spans are left alone. An unclosed block runs to the end of the
// text, so a reply still streaming in keeps a stable shape.

import { type ColorName, isColorName } from './palette'

export type Block =
  /** Markdown without any tags: drawn by the native renderer. */
  | { kind: 'markdown'; text: string }
  /** A paragraph with inline tags: drawn by us, line by line. */
  | { kind: 'paragraph'; lines: Line[] }
  /** A colored section: its content parsed again. */
  | { kind: 'section'; color: ColorName; blocks: Block[] }

export type Line = {
  /** List marker or quote prefix kept as written, e.g. `- `, `1. `, `> `. */
  prefix: string
  /** A heading line: drawn bold. */
  isHeading: boolean
  spans: Span[]
}

export type Span = {
  text: string
  color?: ColorName
  bold?: boolean
  italic?: boolean
  code?: boolean
  href?: string
}

export const FENCE = /^\s{0,3}(`{3,}|~{3,})/
export const SECTION_OPEN = /^\s{0,3}:::\s*([a-z]+)\s*$/
export const SECTION_CLOSE = /^\s{0,3}:::\s*$/
const INLINE_TAG = /\{([a-z]+)\|/g

/**
 * What a tag name draws as: a color; null for a tag drawn as plain text (one
 * not valid in the active scheme); undefined for a name that is no tag.
 */
export type Resolve = (name: string) => ColorName | null | undefined

/** The palette's color names, as tags of their own color. */
export const COLOR_TAGS: Resolve = name => (isColorName(name) ? name : undefined)

/** Whether the text holds any tag this parser would draw. */
export function hasTags(text: string): boolean {
  return parse(text).some(b => b.kind !== 'markdown')
}

export type ParseOptions = {
  /**
   * False: inline tags are removed and their paragraphs stay markdown, for
   * the native renderer. Sections are kept. Default true.
   */
  inline?: boolean
  /** The tag names and their colors. Default: the color names. */
  resolve?: Resolve
  /**
   * True: table rows with tags are parsed like other lines, for measuring
   * what the model wrote. Default false: a table keeps its tags removed and
   * stays markdown, since the native renderer draws tables and ours doesn't.
   */
  keepTableTags?: boolean
}

const TABLE_ROW = /^\s*\|/

export function parse(text: string, options: ParseOptions = {}): Block[] {
  const inline = options.inline ?? true
  const resolve = options.resolve ?? COLOR_TAGS
  const lines = text.split('\n')
  const blocks: Block[] = []
  let markdown: string[] = []
  let paragraph: string[] = []
  let fence: string | null = null

  const flushMarkdown = () => {
    if (markdown.length > 0) {
      const joined = markdown.join('\n').replace(/^\n+|\n+$/g, '')
      if (joined.length > 0) blocks.push({ kind: 'markdown', text: joined })
      markdown = []
    }
  }

  const flushParagraph = () => {
    if (paragraph.length === 0) return
    if (!options.keepTableTags && paragraph.some(line => TABLE_ROW.test(line))) {
      // A table, maybe after a line of text: its rows go to the native
      // renderer without tags, the other lines are parsed as a paragraph.
      const lines = paragraph
      paragraph = []
      for (let i = 0; i < lines.length; ) {
        const isTable = TABLE_ROW.test(lines[i]!)
        const run: string[] = []
        while (i < lines.length && TABLE_ROW.test(lines[i]!) === isTable) run.push(lines[i++]!)
        if (isTable) {
          markdown.push(...run.map(line => stripInlineTags(line, resolve)))
        } else {
          paragraph = run
          flushParagraph()
        }
      }
      return
    }
    if (!inline) {
      markdown.push(...paragraph.map(line => stripInlineTags(line, resolve)))
    } else if (paragraph.some(line => hasInlineTag(line, resolve))) {
      flushMarkdown()
      blocks.push({ kind: 'paragraph', lines: paragraph.map(line => parseLine(line, resolve)) })
    } else {
      markdown.push(...paragraph)
    }
    paragraph = []
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!

    if (fence !== null) {
      markdown.push(line)
      if (line.trim().startsWith(fence)) fence = null
      continue
    }

    const fenceMatch = FENCE.exec(line)
    if (fenceMatch) {
      flushParagraph()
      fence = fenceMatch[1]!
      markdown.push(line)
      continue
    }

    const open = SECTION_OPEN.exec(line)
    const color = open ? resolve(open[1]!) : undefined
    if (color !== undefined) {
      flushParagraph()
      flushMarkdown()
      const end = findSectionEnd(lines, i + 1)
      const inner = parse(lines.slice(i + 1, end).join('\n'), options)
      // A section whose tag is drawn plain keeps its content, without a frame.
      if (color === null) blocks.push(...inner)
      else blocks.push({ kind: 'section', color, blocks: inner })
      i = end
      continue
    }

    if (line.trim() === '') {
      flushParagraph()
      markdown.push(line)
      continue
    }

    paragraph.push(line)
  }

  flushParagraph()
  flushMarkdown()
  return blocks
}

/** The index of the closing `:::` line, or the end of the text. */
function findSectionEnd(lines: string[], from: number): number {
  let fence: string | null = null
  for (let i = from; i < lines.length; i++) {
    const line = lines[i]!
    if (fence !== null) {
      if (line.trim().startsWith(fence)) fence = null
      continue
    }
    const fenceMatch = FENCE.exec(line)
    if (fenceMatch) {
      fence = fenceMatch[1]!
      continue
    }
    if (SECTION_CLOSE.test(line)) return i
  }
  return lines.length
}

/**
 * The code span opened by the backtick run at `i` (CommonMark): the run of N
 * backticks closes at the next run of exactly N. The content loses one
 * leading and one trailing space when it has both and isn't all spaces.
 * Without a closing run, the opening run is literal text: `content` is null
 * and `end` is past the run. `end` is the index after the span or run.
 */
export function codeSpanAt(text: string, i: number): { end: number; content: string | null } {
  let open = i
  while (text[open] === '`') open++
  const n = open - i
  for (let j = open; j < text.length; ) {
    if (text[j] !== '`') {
      j++
      continue
    }
    let k = j
    while (text[k] === '`') k++
    if (k - j === n) {
      let content = text.slice(open, j)
      if (content.length > 1 && content.startsWith(' ') && content.endsWith(' ') && content.trim() !== '') {
        content = content.slice(1, -1)
      }
      return { end: k, content }
    }
    j = k
  }
  return { end: open, content: null }
}

/** The line without its code spans; backtick runs without a closing run stay. */
export function withoutCodeSpans(line: string): string {
  let out = ''
  for (let i = 0; i < line.length; ) {
    if (line[i] === '`') {
      const span = codeSpanAt(line, i)
      if (span.content === null) out += line.slice(i, span.end)
      i = span.end
      continue
    }
    out += line[i++]
  }
  return out
}

function hasInlineTag(line: string, resolve: Resolve): boolean {
  const outsideCode = withoutCodeSpans(line)
  for (const m of outsideCode.matchAll(INLINE_TAG)) {
    if (resolve(m[1]!) !== undefined && outsideCode.indexOf('}', m.index) !== -1) return true
  }
  return false
}

const LINE_PREFIX = /^(\s*(?:[-*+]|\d+[.)])\s+|\s*>\s?)/
const HEADING = /^\s{0,3}#{1,6}\s+/

export function parseLine(line: string, resolve: Resolve = COLOR_TAGS): Line {
  const heading = HEADING.exec(line)
  if (heading) {
    return { prefix: '', isHeading: true, spans: parseInline(line.slice(heading[0].length), {}, resolve) }
  }
  const prefix = LINE_PREFIX.exec(line)?.[0] ?? ''
  return { prefix, isHeading: false, spans: parseInline(line.slice(prefix.length), {}, resolve) }
}

type Style = Omit<Span, 'text'>

/**
 * Inline markdown, enough for a tagged paragraph: `code`, **bold**,
 * *italic* / _italic_, [links](url) and {color|tags}. Unmatched markers stay
 * literal text.
 */
export function parseInline(text: string, style: Style = {}, resolve: Resolve = COLOR_TAGS): Span[] {
  const spans: Span[] = []
  let plain = ''
  let i = 0

  const push = (span: Span) => {
    if (plain) spans.push({ ...style, text: plain })
    plain = ''
    spans.push(span)
  }

  while (i < text.length) {
    const rest = text.slice(i)

    // `code`, or ``code`` with backticks inside: content taken literally
    if (rest[0] === '`') {
      const span = codeSpanAt(text, i)
      if (span.content !== null) push({ ...style, code: true, text: span.content })
      else plain += text.slice(i, span.end)
      i = span.end
      continue
    }

    // {tag|...}
    const tag = /^\{([a-z]+)\|/.exec(rest)
    const color = tag ? resolve(tag[1]!) : undefined
    if (tag && color !== undefined) {
      const close = findClose(text, i + tag[0].length, '}')
      if (close !== -1) {
        const inner = text.slice(i + tag[0].length, close)
        if (plain) spans.push({ ...style, text: plain })
        plain = ''
        spans.push(...parseInline(inner, color === null ? style : { ...style, color }, resolve))
        i = close + 1
        continue
      }
    }

    // **bold** / __bold__
    const strong = /^(\*\*|__)/.exec(rest)
    if (strong) {
      const close = text.indexOf(strong[1]!, i + 2)
      if (close > i + 2) {
        if (plain) spans.push({ ...style, text: plain })
        plain = ''
        spans.push(...parseInline(text.slice(i + 2, close), { ...style, bold: true }, resolve))
        i = close + 2
        continue
      }
    }

    // *italic* / _italic_ (an underscore only at a word boundary)
    if ((rest[0] === '*' || rest[0] === '_') && rest[1] !== ' ' && rest[1] !== undefined) {
      const marker = rest[0]
      const prevIsWord = i > 0 && /\w/.test(text[i - 1]!)
      if (marker === '*' || !prevIsWord) {
        const close = text.indexOf(marker, i + 1)
        if (close > i + 1 && text[close - 1] !== ' ') {
          if (plain) spans.push({ ...style, text: plain })
          plain = ''
          spans.push(...parseInline(text.slice(i + 1, close), { ...style, italic: true }, resolve))
          i = close + 1
          continue
        }
      }
    }

    // [label](href)
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)/.exec(rest)
    if (link) {
      if (plain) spans.push({ ...style, text: plain })
      plain = ''
      spans.push(...parseInline(link[1]!, { ...style, href: link[2]! }, resolve))
      i += link[0].length
      continue
    }

    plain += rest[0]
    i++
  }

  if (plain) spans.push({ ...style, text: plain })
  return spans
}

/** The line with each inline tag replaced by its content; code spans are left alone. */
export function stripInlineTags(line: string, resolve: Resolve = COLOR_TAGS): string {
  return replaceInlineTags(line, (_, inner) => inner, resolve)
}

/**
 * The line with each inline tag replaced by `wrap(color, content)`, inner
 * tags first (color null: a tag drawn plain); code spans and unclosed or
 * unknown tags are left alone.
 */
export function replaceInlineTags(
  line: string,
  wrap: (color: ColorName | null, inner: string) => string,
  resolve: Resolve = COLOR_TAGS,
): string {
  let out = ''
  let i = 0
  while (i < line.length) {
    if (line[i] === '`') {
      const span = codeSpanAt(line, i)
      out += line.slice(i, span.end)
      i = span.end
      continue
    }
    const tag = /^\{([a-z]+)\|/.exec(line.slice(i))
    const color = tag ? resolve(tag[1]!) : undefined
    if (tag && color !== undefined) {
      const close = findClose(line, i + tag[0].length, '}')
      if (close !== -1) {
        out += wrap(color, replaceInlineTags(line.slice(i + tag[0].length, close), wrap, resolve))
        i = close + 1
        continue
      }
    }
    out += line[i]
    i++
  }
  return out
}

/** The index of `close` that ends a tag opened before `from`, skipping nested tags and code. */
function findClose(text: string, from: number, close: string): number {
  let depth = 0
  for (let i = from; i < text.length; i++) {
    const c = text[i]
    if (c === '`') {
      i = codeSpanAt(text, i).end - 1
      continue
    }
    if (c === '{') depth++
    else if (c === close) {
      if (depth === 0) return i
      depth--
    }
  }
  return -1
}
