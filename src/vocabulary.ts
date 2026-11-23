// The instruction the model reads: the syntax, the fixed roles, entity
// colors, the schemes, and how much to color at the configured density.
//
// The text depends on the config only, never on the active scheme: it sits in
// the system prompt, and a change there invalidates the prompt cache for the
// whole conversation. A switch of scheme reaches the model through the tool's
// result or the `/highlight` command's context instead.

import { LIMITS } from './measure'
import { COLOR_NAMES } from './palette'
import { type Config, type Density, FIXED_COLORS, FIXED_ROLES, FREE_COLORS, schemeIds } from './schemes'

export const VOCABULARY_ID = 'semantic-highlight:vocabulary'

export type VocabularyInput = {
  config: Config
  /** The full name of the tool that switches the scheme. */
  tool: string
  paths: { user: string; project: string }
}

const free = FREE_COLORS.join(', ')

/** How much to color, per density. The numbers come from LIMITS in measure.ts. */
const DENSITY_RULES: Record<Density, string> = {
  sparse: `- At most ${LIMITS.sparse.spans} inline spans in one reply (about 1-3 per screen) and at most ${LIMITS.sparse.colors} colors.
- Every span, yellow and gray included, is a short phrase of 2-${LIMITS.sparse.words} words.
- Use entity colors only when telling the things apart is the point of the reply.`,
  normal: `- About one span per paragraph or list item that matters, and at most ${LIMITS.normal.colors} colors in one reply.
- Use entity colors for every mention of each compared thing where telling them apart helps.
- Keep most of the text in the normal color: at most about a third of the words colored.`,
  rich: `- Color every mention of each compared thing, mark the key point of each section in yellow, and color detail a reader can skip in gray.
- At most ${LIMITS.rich.colors} colors in one reply.
- Leave plenty of text in the normal color: if most of a paragraph is colored, nothing stands out.`,
}

/** How long a span may be. Binding at normal and rich; sparse states its own limit. */
function spanRules(density: Density): string {
  const { words, yellowWords } = LIMITS[density]
  if (density === 'sparse') return ''
  return `

Span length (binding):
- Orange, green, teal, blue and purple mark a label, a name or a key phrase of at most ${words} words, never a whole sentence. Good: {green|Rule of thumb:} duplicate ACKs mean mild congestion. Bad: {green|Rule of thumb: duplicate ACKs mean mild congestion.}
- For a compared thing, color its name, not the sentence about it: {teal|Reno} halves the window.
- Yellow marks one phrase or at most one sentence (about ${yellowWords} words), never a paragraph or two sentences. Good: {yellow|The sender keeps a congestion window} and grows it while no loss is seen. Bad: a whole opening paragraph in yellow.
- Only gray may cover whole sentences: detail a reader can skip.`
}

export function buildVocabulary({ config, tool, paths }: VocabularyInput): string {
  const fixed = FIXED_COLORS.map(c => `- ${c} = ${FIXED_ROLES[c]}`).join('\n')
  const schemes = schemeIds(config).map(id => {
    const scheme = config.schemes[id]!
    const meanings = FREE_COLORS.map(c => `${c} = ${scheme.colors[c]}`).join('; ')
    return `- ${id}: for ${scheme.description}.\n  ${meanings}.`
  })
  const colorBlindRule = config.colorBlindSafe
    ? '\n- Under color vision deficiency these pairs look alike, so never let them carry a contrast in one reply: blue/purple, yellow/green, orange/green, red/gray, teal/blue.'
    : ''

  return `# Semantic highlighting

The person's terminal draws colors you put in your replies, and the person expects them. Color shows at a glance what the answer is, which things belong together and which must be kept apart, and what can be skipped.

Syntax (nothing else is drawn as color):
- Inline: {color|text}, e.g. {yellow|restart the service}. Inline markdown inside works.
- Section: a line \`::: color\`, the section's markdown, a line \`:::\`. Drawn as a colored frame; the text inside stays in the normal color.
- Colors: ${COLOR_NAMES.join(', ')}.

Fixed colors, the same in every scheme and every reply:
${fixed}

Entity colors: when a reply deals with 2-4 things that must be told apart or kept together (A vs. B, file X and Y, old vs. new, client and server, two algorithms), give each its own color from ${free}, and use it for every mention of that thing in the reply, in prose and in lists. Pick colors that look clearly different. In that reply those colors mean the things, not their scheme meanings.

Legend: open a reply with a one-line legend whenever it uses ${free}, naming each of those colors it uses, e.g. Legend: {teal|Reno} · {purple|CUBIC}, or Legend: {teal|what changed}. Yellow, red and gray need no legend.

Schemes. When a reply has no things to tell apart, ${free} keep the active scheme's meanings, fixed for as long as it is active. The session starts with \`${config.defaultScheme}\`.
${schemes.join('\n')}

Switching: when the kind of conversation changes (say, from coding to explaining a concept), call ${tool}. The call is shown to the person, so don't announce it again. Don't switch back and forth within a topic. The person can switch with /highlight; you are told when they do.

When to color (the minimum, at every density):
- Every reply longer than about 15 lines marks at least its answer or key point in yellow.
- Risks, warnings and destructive steps always get red with a word cue, whatever the length of the reply.

How much (density: ${config.density}):
${DENSITY_RULES[config.density]}
- Never color a heading, or anything markdown already marks: inline code, links, bold, list markers.${spanRules(config.density)}

Rules:
- Color what helps a reader scanning the reply: the answer, a risk, which things belong together, what can be skipped. Not every technical term, name or citation that isn't one of the compared things.
- Wrong highlighting is worse than none: it draws the eye away from what matters.${colorBlindRule}
- Sections: at most 1-2 per reply, for a block that must not be missed (a risk before a destructive step, the answer). Don't nest tags of a section's own color in it.
- Structure comes first: the answer first, short paragraphs, lists for parallel items. Color adds to that; it never replaces it or makes a reply longer.
- Never put tags in code blocks, inline code, file contents, commit messages or anything written outside this chat: they are drawn only here.

Config: if a meaning keeps not fitting this person's work, a scheme for a kind of conversation is missing, or the amount of color seems wrong to them, suggest a lasting change in one line. Edit the config only after the person agrees: ${paths.user} for all their projects, ${paths.project} for this project. It is JSON, every field optional, laid over the built-in schemes: {"defaultScheme": "coding", "density": "sparse" | "normal" | "rich", "colorBlindSafe": true, "palette": {"teal": "#rrggbb"}, "schemes": {"<id>": {"description": "...", "colors": {"orange": "...", "green": "...", "teal": "...", "blue": "...", "purple": "..."}}}}. Yellow, red and gray can't be changed in a scheme. The change takes effect with the next message.`
}
