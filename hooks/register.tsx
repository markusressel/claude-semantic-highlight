import type { EngineInterface, Register } from 'claude-code'

import { activeScheme, chooseScheme, currentConfig, loadConfig } from '../src/config'
import { BOLD_COLORS, type Palette } from '../src/palette'
import { type Block, type Span, parse } from '../src/parse'
import { describeScheme, schemeIds } from '../src/schemes'
import { VOCABULARY_ID, buildVocabulary } from '../src/vocabulary'

type Elements = ReturnType<EngineInterface['ui']['resolve']>

const TOOL_NAME = 'set_scheme'
const TOOL = 'mcp__semantic-highlight__set_scheme'
const COMMAND = 'highlight'

export const register: Register = (on, options) => {
  // The `inlineColor` option in plugin.json. Off: sections only.
  const inline = options.inlineColor !== false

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
    const blocks = parse(e.props.text, { inline })
    if (blocks.every(b => b.kind === 'markdown')) {
      // With inline color off, the engine draws the text with its tags removed.
      const text = blocks.map(b => b.text).join('\n\n')
      return !inline && blocks.length > 0 && text !== e.props.text
        ? next({ ...e, props: { ...e.props, text } })
        : next(e)
    }

    const ui = $.ui.resolve(e)
    const { palette, colorBlindSafe } = currentConfig()
    const draw: Draw = { palette, isRedBold: colorBlindSafe }
    return (
      <ui.Box flexDirection="column" gap={1}>
        {blocks.map((b, i) => drawBlock(ui, draw, b, `b${i}`))}
      </ui.Box>
    )
  })
}

/** What the drawing needs from the config. */
type Draw = { palette: Palette; isRedBold: boolean }

function drawBlock(ui: Elements, draw: Draw, block: Block, id: string) {
  const { Box, Markdown, Text } = ui

  switch (block.kind) {
    case 'markdown':
      return <Markdown text={block.text} />

    case 'paragraph':
      // One Text for the whole paragraph, lines joined by newlines, spans nested.
      return (
        <Text>
          {block.lines.map((line, i) => (
            <Text bold={line.isHeading}>
              {i > 0 ? '\n' : ''}
              {line.prefix}
              {line.spans.map(span => drawSpan(ui, draw, span))}
            </Text>
          ))}
        </Text>
      )

    case 'section':
      return (
        <Box
          flexDirection="column"
          gap={1}
          borderStyle="round"
          borderColor={draw.palette[block.color]}
          paddingX={1}
        >
          {block.blocks.length > 0 ? (
            block.blocks.map((b, i) => drawBlock(ui, draw, b, `${id}.${i}`))
          ) : (
            <Text> </Text>
          )}
        </Box>
      )
  }
}

function drawSpan(ui: Elements, draw: Draw, span: Span) {
  const { Text } = ui
  const color = span.color ? draw.palette[span.color] : span.code ? 'permission' : undefined
  // With colorBlindSafe, some colors are drawn bold as well, so they don't
  // rest on hue alone.
  const bold = span.bold || (draw.isRedBold && span.color !== undefined && BOLD_COLORS.has(span.color))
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
