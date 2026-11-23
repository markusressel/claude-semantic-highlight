// The instruction the model reads: the syntax, the schemes and the rules
// for using them (docs/RESEARCH.md, "Rules for the model").
//
// The text depends on the config only, never on the active scheme: it sits in
// the system prompt, and a change there invalidates the prompt cache for the
// whole conversation. A switch of scheme reaches the model through the tool's
// result or the `/highlight` command's context instead.

import { COLOR_NAMES } from './palette'
import { type Config, schemeIds } from './schemes'

export const VOCABULARY_ID = 'semantic-highlight:vocabulary'

export type VocabularyInput = {
  config: Config
  /** The full name of the tool that switches the scheme. */
  tool: string
  paths: { user: string; project: string }
}

export function buildVocabulary({ config, tool, paths }: VocabularyInput): string {
  const schemes = schemeIds(config).map(id => {
    const scheme = config.schemes[id]!
    const meanings = COLOR_NAMES.map(c => `${c} = ${scheme.colors[c]}`).join('; ')
    return `- ${id}: for ${scheme.description}.\n  ${meanings}.`
  })

  return `# Semantic highlighting

The person's terminal draws colors you put in your replies, and the person expects them in longer replies. Color makes a reply faster to scan: a reader's eye goes straight to the answer, a risk, what changed.

Syntax (nothing else is drawn as color):
- Inline: {color|text}, e.g. {yellow|restart the service}. Inline markdown inside works.
- Section: a line \`::: color\`, the section's markdown, a line \`:::\`. Drawn as a colored frame; the text inside stays in the normal color.
- Colors: ${COLOR_NAMES.join(', ')}.

Schemes. A scheme gives each color one meaning, fixed for as long as it is active, so the person can learn it. The session starts with \`${config.defaultScheme}\`.
${schemes.join('\n')}

Switching: when the kind of conversation changes (say, from coding to researching a question), call ${tool}. The call is shown to the person, so don't announce it again. Don't switch back and forth within a topic. The person can switch with /highlight; you are told when they do.

When to color (the minimum):
- Every reply longer than about 15 lines marks at least its answer or key point (yellow by default), with 1-3 short spans.
- Risks, warnings and destructive steps always get red with a word cue, whatever the length of the reply.
- A short reply needs color only for a risk.

Limits, because wrong or heavy highlighting is worse than none: it draws the eye away from what matters.
- At most 5 inline spans in one reply (about 1-3 per screen) and at most 3 colors.
- A span is a short phrase of 2-8 words, never a whole sentence.
- Never color a heading, or anything markdown already marks: inline code, links, bold, list markers.

Rules:
- Color only what a reader scanning the reply must not miss: the answer, a risk, the one changed value. Not every technical term, name or citation.
- Under color vision deficiency these pairs look alike, so never let them carry a contrast in one reply: blue/purple, yellow/green, orange/green, red/gray, teal/blue.
- Keep to the active scheme's meanings. Open a reply with a one-line legend in the same syntax, naming only the colors that reply uses, e.g. Legend: {yellow|the answer} · {purple|unverified}, when (a) it is the first reply with color since the session started or the scheme was switched, (b) it uses teal, blue or purple, whose meanings aren't intuitive, or (c) a color in it departs from the scheme's meaning. Otherwise leave the legend out.
- Red always comes with a word cue, such as "Risk:", "Irreversible:" or "Breaks:", so it works without color.
- Sections: at most 1-2 per reply, for a block that must not be missed (a risk before a destructive step, the answer). Don't nest tags of a section's own color in it.
- Structure comes first: the answer first, short paragraphs, lists for parallel items. Color adds to that; it never replaces it or makes a reply longer.
- Never put tags in code blocks, inline code, file contents, commit messages or anything written outside this chat: they are drawn only here.

Config: if a meaning keeps not fitting this person's work, or a scheme for a kind of conversation is missing, suggest a lasting change in one line. Edit the config only after the person agrees: ${paths.user} for all their projects, ${paths.project} for this project. It is JSON, every field optional, laid over the built-in schemes: {"defaultScheme": "coding", "palette": {"red": "#rrggbb"}, "schemes": {"<id>": {"description": "...", "colors": {"red": "...", ...}}}}. A new scheme should give all ${COLOR_NAMES.length} colors a meaning. The change takes effect with the next message.`
}
