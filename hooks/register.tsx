import type { EngineInterface, Register } from 'claude-code'

import { activeScheme, chooseScheme, currentConfig, loadConfig } from '../src/config'
import { BOLD_COLORS, type Palette } from '../src/palette'
import { type Block, type Line, type Span, parse } from '../src/parse'
import { describeScheme, schemeIds } from '../src/schemes'
import { VOCABULARY_ID, buildVocabulary } from '../src/vocabulary'

type Elements = ReturnType<EngineInterface['ui']['resolve']>

const TOOL_NAME = 'set_scheme'
const TOOL = 'mcp__semantic-highlight__set_scheme'
const COMMAND = 'highlight'

/** How a paragraph with inline tags is drawn: the `paragraphs` option in plugin.json. */
export type Layout = 'paragraph' | 'line-wrap' | 'line' | 'plain'
const LAYOUTS: readonly Layout[] = ['paragraph', 'line-wrap', 'line', 'plain']

export const register: Register = (on, options) => {
  const layout: Layout = LAYOUTS.find(l => l === options.paragraphs) ?? 'paragraph'

  on('session.start', async ($, e, next) => {
    const { config } = await loadConfig($)
    await $.tool.register({
      name: TOOL_NAME,
      description:
        'Switches the semantic-highlight scheme: what each color means in your replies from now on. ' +
        'Call it when the kind of conversation changes. The schemes are listed under "Semantic highlighting" in the system prompt.',
      inputSchema: {
        type: 'object',
        properties: {
          scheme: { type: 'string', description: `The scheme's id, e.g. ${schemeIds(config).join(', ')}.` },
        },
        required: ['scheme'],
      },
      isDeferred: false,
    })
    await $.command.register({
      name: COMMAND,
      description: 'Show the highlight scheme and its colors, or switch to another scheme',
      argumentHint: '[scheme]',
    })
    return next(e)
  })

  // Teach the model the syntax and the schemes. Added last, after the cache boundary.
  on('prompt.compose', async ($, e, next) => {
    const result = await next(e)
    if (e.surfaces.length === 0) return result

    const { config, paths } = await loadConfig($)
    return {
      sections: [
        ...result.sections.filter(s => s.id !== VOCABULARY_ID),
        { id: VOCABULARY_ID, text: buildVocabulary({ config, tool: TOOL, paths }), scope: 'session' },
      ],
    }
  })

  on('tool.call', { tool: TOOL }, async ($, e) => {
    const { config } = await loadConfig($)
    const id: unknown = e.scheme
    if (typeof id !== 'string' || !config.schemes[id]) {
      return { deny: `No scheme named ${JSON.stringify(id)}. Schemes: ${schemeIds(config).join(', ')}.` }
    }
    await chooseScheme($, id)
    return { result: `Scheme: ${id}.` }
  }).catch(() => ({ deny: 'semantic-highlight: switching the scheme failed.' }))

  on('command.run', { command: COMMAND }, async ($, e) => {
    const { config } = await loadConfig($)
    const id = e.args.trim()
    if (id === '') return { text: describeScheme(config, await activeScheme($, config)) }
    if (!config.schemes[id]) {
      return { text: `No scheme named "${id}". Schemes: ${schemeIds(config).join(', ')}.` }
    }
    await chooseScheme($, id)
    return {
      text: describeScheme(config, id),
      context: [`The person switched the highlight scheme to ${id}. Use its meanings from now on.`],
    }
  }).catch(() => ({ text: 'semantic-highlight: the command failed.' }))

  // Draw the tags. A block without tags is left to the engine, untouched.
  on('ui.render', { component: 'AssistantMessage' }, ($, e, next) => {
    const blocks = parse(e.props.text, { inline: layout !== 'plain' })
    if (blocks.every(b => b.kind === 'markdown')) {
      // In `plain`, the engine draws the text with its inline tags removed.
      const text = blocks.map(b => b.text).join('\n\n')
      return layout === 'plain' && blocks.length > 0 && text !== e.props.text
        ? next({ ...e, props: { ...e.props, text } })
        : next(e)
    }

    const ui = $.ui.resolve(e)
    const { palette } = currentConfig()
    return (
      <ui.Box flexDirection="column" gap={1}>
        {blocks.map((b, i) => drawBlock(ui, palette, layout, b, `b${i}`))}
      </ui.Box>
    )
  })
}

function drawBlock(ui: Elements, palette: Palette, layout: Layout, block: Block, id: string) {
  const { Box, Markdown, Text } = ui

  switch (block.kind) {
    case 'markdown':
      return <Markdown text={block.text} />

    case 'paragraph':
      // One Text for the whole paragraph, lines joined by newlines, so the
      // terminal sees one wrapped block (the copy issue in docs/DESIGN.md).
      if (layout === 'paragraph') {
        return (
          <Text>
            {block.lines.map((line, i) => (
              <Text bold={line.isHeading}>
                {i > 0 ? '\n' : ''}
                {line.prefix}
                {line.spans.map(span => drawSpan(ui, palette, span))}
              </Text>
            ))}
          </Text>
        )
      }
      return (
        <Box flexDirection="column">
          {block.lines.map(line => drawLine(ui, palette, line, layout === 'line-wrap'))}
        </Box>
      )

    case 'section':
      return (
        <Box
          flexDirection="column"
          gap={1}
          borderStyle="round"
          borderColor={palette[block.color]}
          paddingX={1}
        >
          {block.blocks.length > 0 ? (
            block.blocks.map((b, i) => drawBlock(ui, palette, layout, b, `${id}.${i}`))
          ) : (
            <Text> </Text>
          )}
        </Box>
      )
  }
}

function drawLine(ui: Elements, palette: Palette, line: Line, isWrapSet: boolean) {
  const { Text } = ui
  return (
    <Text bold={line.isHeading} wrap={isWrapSet ? 'wrap' : undefined}>
      {line.prefix}
      {line.spans.map(span => drawSpan(ui, palette, span))}
    </Text>
  )
}

function drawSpan(ui: Elements, palette: Palette, span: Span) {
  const { Text } = ui
  const color = span.color ? palette[span.color] : span.code ? 'permission' : undefined
  // Some colors are drawn bold as well, so they don't rest on hue alone.
  const bold = span.bold || (span.color !== undefined && BOLD_COLORS.has(span.color))
  return (
    <Text
      color={color}
      bold={bold}
      italic={span.italic}
      underline={span.href !== undefined}
    >
      {span.text}
    </Text>
  )
}
