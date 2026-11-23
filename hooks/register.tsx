import type { EngineInterface, Register } from 'claude-code'

import { activeScheme, chooseScheme, currentConfig, loadConfig } from '../src/config'
import { BOLD_COLORS, type Palette } from '../src/palette'
import { type Block, type Span, parse } from '../src/parse'
import { describeScheme, schemeIds } from '../src/schemes'
import { type StreamState, showDelta, startStream } from '../src/stream'
import { VOCABULARY_ID, buildVocabulary } from '../src/vocabulary'

type Elements = ReturnType<EngineInterface['ui']['resolve']>

const TOOL_NAME = 'set_scheme'
const TOOL = 'mcp__semantic-highlight__set_scheme'
const COMMAND = 'highlight'

/** The replies streaming now, by `message_id`. */
const streams = new Map<string, { state: StreamState; raw: string; shown: string }>()

/**
 * The text of recent replies, by the text the engine kept on screen for them.
 * Once a reply is complete the engine shows the joined `displayContent`, and
 * `ui.render` gets that text, without tags: it draws the reply from its
 * original here.
 */
const originals = new Map<string, string>()
const ORIGINALS_KEPT = 100

function rememberOriginal(shown: string, raw: string) {
  originals.delete(shown)
  originals.set(shown, raw)
  if (originals.size > ORIGINALS_KEPT) originals.delete(originals.keys().next().value!)
}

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

  // While a reply streams, show each batch of lines with its tags drawn in
  // terminal colors (removed with inline color off) and section lines dropped.
  on('classic.MessageDisplay', async ($, e, next) => {
    let stream = streams.get(e.message_id)
    if (!stream) {
      stream = { state: startStream(), raw: '', shown: '' }
      streams.set(e.message_id, stream)
    }
    const { palette, colorBlindSafe } = currentConfig()
    const delta = showDelta(stream.state, e.delta, inline ? { palette, isRedBold: colorBlindSafe } : null)
    const result = await next(delta === e.delta ? e : { ...e, delta })
    const shown = result.displayContent ?? delta
    stream.raw += e.delta
    stream.shown += shown
    if (e.final) {
      streams.delete(e.message_id)
      if (stream.shown !== stream.raw) rememberOriginal(stream.shown.trim(), stream.raw)
    }
    return shown === e.delta ? result : { ...result, displayContent: shown }
  })

  // Draw the tags. A block without tags is left to the engine, untouched.
  on('ui.render', { component: 'AssistantMessage' }, ($, e, next) => {
    const original = originals.get(e.props.text.trim())
    const blocks = parse(original ?? e.props.text, { inline })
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
