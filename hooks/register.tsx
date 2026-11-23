import type { EngineInterface, Register } from 'claude-code'

import { activeScheme, chooseScheme, currentConfig, loadConfig } from '../src/config'
import { enforce } from '../src/enforce'
import { BOLD_COLORS, type Palette } from '../src/palette'
import { type Block, type Span, parse } from '../src/parse'
import { type Config, describeScheme, schemeIds } from '../src/schemes'
import { type StreamState, showDelta, startStream } from '../src/stream'
import { tagsFor } from '../src/tags'
import { VOCABULARY_ID, buildVocabulary, schemeRolesLine } from '../src/vocabulary'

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

/**
 * The scheme each recent reply was first drawn under, by its text: role names
 * differ between schemes, so a reply keeps its colors after a switch.
 */
const drawnWith = new Map<string, string>()
const KEPT = 200

function remember<V>(map: Map<string, V>, key: string, value: V) {
  map.delete(key)
  map.set(key, value)
  if (map.size > KEPT) map.delete(map.keys().next().value!)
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
        'Call it when the kind of conversation changes. The schemes are listed under "Semantic highlighting" in the system prompt; the result names the new roles.',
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
    // The system prompt lists the default scheme's roles only: the new ones come here.
    return { result: schemeRolesLine(id, config.schemes[id]!) }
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
      context: [`The person switched the highlight scheme to ${id}. ${schemeRolesLine(id, config.schemes[id]!)}`],
    }
  }).catch(() => ({ text: 'semantic-highlight: the command failed.' }))

  // While a reply streams, show each batch of lines with its tags drawn in
  // terminal colors (removed with inline color off) and section lines dropped.
  on('classic.MessageDisplay', async ($, e, next) => {
    // Only a terminal draws the colors. A `-p` run or the SDK prints the
    // display text (2.1.330), and another surface would show the codes raw.
    const surfaces = await $.session.surfaces()
    if (surfaces.length === 0 || surfaces.some(s => s !== 'terminal')) return next(e)
    let stream = streams.get(e.message_id)
    if (!stream) {
      stream = { state: startStream(), raw: '', shown: '' }
      streams.set(e.message_id, stream)
    }
    const config = currentConfig()
    const { palette, colorBlindSafe } = config
    // Slots take the colors the reply's roles leave free: known so far only.
    const { resolve } = tagsFor(stream.raw + e.delta, config, await activeScheme($, config))
    const paint = inline ? { palette, isRedBold: colorBlindSafe } : null
    const delta = showDelta(stream.state, e.delta, paint, resolve)
    const result = await next(delta === e.delta ? e : { ...e, delta })
    const shown = result.displayContent ?? delta
    stream.raw += e.delta
    stream.shown += shown
    if (e.final) {
      streams.delete(e.message_id)
      if (stream.shown !== stream.raw) remember(originals, stream.shown.trim(), stream.raw)
    }
    return shown === e.delta ? result : { ...result, displayContent: shown }
  })

  // Draw the tags. A block without tags is left to the engine, untouched.
  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    const text = originals.get(e.props.text.trim()) ?? e.props.text
    const config = currentConfig()
    let scheme = drawnWith.get(text)
    if (scheme === undefined || !config.schemes[scheme]) {
      scheme = await activeScheme($, config)
      remember(drawnWith, text, scheme)
    }
    const tags = tagsFor(text, config, scheme)
    const blocks = parse(text, { inline, resolve: tags.resolve })
    if (blocks.every(b => b.kind === 'markdown')) {
      // With inline color off, or a reply drawn from its original, the engine
      // draws the text with its tags removed.
      if (inline && text === e.props.text) return next(e)
      const plain = blocks.map(b => b.text).join('\n\n')
      return blocks.length > 0 && plain !== e.props.text ? next({ ...e, props: { ...e.props, text: plain } }) : next(e)
    }

    // The limits the drawing keeps whatever the model wrote (src/enforce.ts).
    const drawn = enforce(blocks, config.density, tags.slotColors)
    const roles = config.schemes[scheme]!.roles
    const legend = tags.roles.filter(name => drawn.colors.has(roles[name]!.color))
    const ui = $.ui.resolve(e)
    const draw: Draw = { palette: config.palette, isRedBold: config.colorBlindSafe }
    return (
      <ui.Box flexDirection="column" gap={1}>
        {drawn.blocks.map((b, i) => drawBlock(ui, draw, b, `b${i}`))}
        {inline && legend.length > 0 ? drawLegend(ui, config, scheme, legend) : null}
      </ui.Box>
    )
  })
}

/**
 * One dim line under the reply: each of the scheme's roles it uses, in its
 * color, with its meaning. Under, not over: the answer comes first, and the
 * line is looked up after a color is seen.
 */
function drawLegend(ui: Elements, config: Config, scheme: string, names: string[]) {
  const { Text } = ui
  const roles = config.schemes[scheme]!.roles
  return (
    <Text dimColor>
      {names.map((name, i) => (
        <Text>
          {i > 0 ? ' · ' : ''}
          <Text color={config.palette[roles[name]!.color]}>{name}</Text> {roles[name]!.meaning}
        </Text>
      ))}
    </Text>
  )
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
