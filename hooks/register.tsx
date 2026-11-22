import type { EngineInterface, Register } from 'claude-code'

import { PALETTE } from '../src/palette'
import { type Block, type Line, type Span, parse } from '../src/parse'
import { VOCABULARY, VOCABULARY_ID } from '../src/vocabulary'

type Elements = ReturnType<EngineInterface['ui']['resolve']>

export const register: Register = on => {
  // Teach the model the syntax. Added last, after the cache boundary.
  on('prompt.compose', async ($, e, next) => {
    const result = await next(e)
    if (e.surfaces.length === 0) return result

    return {
      sections: [
        ...result.sections.filter(s => s.id !== VOCABULARY_ID),
        { id: VOCABULARY_ID, text: VOCABULARY, scope: 'session' },
      ],
    }
  })

  // Draw the tags. A block without tags is left to the engine, untouched.
  on('ui.render', { component: 'AssistantMessage' }, ($, e, next) => {
    const blocks = parse(e.props.text)
    if (blocks.every(b => b.kind === 'markdown')) return next(e)

    const ui = $.ui.resolve(e)
    return (
      <ui.Box flexDirection="column" gap={1}>
        {blocks.map((b, i) => drawBlock(ui, b, `b${i}`))}
      </ui.Box>
    )
  })
}

function drawBlock(ui: Elements, block: Block, id: string) {
  const { Box, Markdown, Text } = ui

  switch (block.kind) {
    case 'markdown':
      return <Markdown text={block.text} />

    case 'paragraph':
      return (
        <Box flexDirection="column">
          {block.lines.map(line => drawLine(ui, line))}
        </Box>
      )

    case 'section':
      return (
        <Box
          flexDirection="column"
          gap={1}
          borderStyle="round"
          borderColor={PALETTE[block.color]}
          paddingX={1}
        >
          {block.blocks.length > 0 ? (
            block.blocks.map((b, i) => drawBlock(ui, b, `${id}.${i}`))
          ) : (
            <Text> </Text>
          )}
        </Box>
      )
  }
}

function drawLine(ui: Elements, line: Line) {
  const { Text } = ui
  return (
    <Text bold={line.isHeading}>
      {line.prefix}
      {line.spans.map(span => drawSpan(ui, span))}
    </Text>
  )
}

function drawSpan(ui: Elements, span: Span) {
  const { Text } = ui
  const color = span.color ? PALETTE[span.color] : span.code ? 'permission' : undefined
  return (
    <Text
      color={color}
      bold={span.bold}
      italic={span.italic}
      underline={span.href !== undefined}
    >
      {span.text}
    </Text>
  )
}
