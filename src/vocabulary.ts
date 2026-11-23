// The instruction the model reads: the syntax, the fixed roles, the slots
// for compared things, the schemes' roles, and how much to tag at the
// configured density. The model names meanings, never colors.
//
// The text depends on the config only, never on the active scheme: it sits in
// the system prompt, and a change there invalidates the prompt cache for the
// whole conversation. A switch of scheme reaches the model through the tool's
// result or the `/highlight` command's context instead.

import { LIMITS } from './measure'
import { type Config, type Density, FIXED_ROLES, FIXED_ROLE_NAMES, FREE_COLORS, SLOTS, schemeIds } from './schemes'

export const VOCABULARY_ID = 'semantic-highlight:vocabulary'

export type VocabularyInput = {
  config: Config
  /** The full name of the tool that switches the scheme. */
  tool: string
  paths: { user: string; project: string }
}

const slots = SLOTS.join(', ')

/** How much to tag, per density. The numbers come from LIMITS in measure.ts. */
const DENSITY_RULES: Record<Density, string> = {
  sparse: `- At most ${LIMITS.sparse.spans} inline tags in one reply (about 1-3 per screen) and at most ${LIMITS.sparse.colors} different tags.
- Every tag, answer and skip included, holds a short phrase of 2-${LIMITS.sparse.words} words.
- Use slots only when telling the things apart is the point of the reply.`,
  normal: `- About one tag per paragraph or list item that matters, and at most ${LIMITS.normal.colors} different tags in one reply.
- Use slots for every mention of each compared thing where telling them apart helps.
- Keep most of the text untagged: at most about a third of the words.`,
  rich: `- Tag every mention of each compared thing, mark the key point of each section as an answer, and tag detail a reader can skip as skip.
- At most ${LIMITS.rich.colors} different tags in one reply.
- Leave plenty of text untagged: if most of a paragraph is tagged, nothing stands out.`,
}

/** How long a span may be. Binding at normal and rich; sparse states its own limit. */
function spanRules(density: Density): string {
  const { words } = LIMITS[density]
  if (density === 'sparse') return ''
  // The text keeps its 20 words; measure.ts allows 25 (a number in the prompt
  // anchors the model's answer length, docs/EVALUATION.md, variant D).
  const answerWords = 20
  return `

Span length (binding):
- A scheme's roles and the slots mark a label, a name or a key phrase of at most ${words} words, never a whole sentence. Good: {rule|Rule of thumb:} duplicate ACKs mean mild congestion. Bad: {rule|Rule of thumb: duplicate ACKs mean mild congestion.}
- For a compared thing, tag its name, not the sentence about it: {a|Reno} halves the window.
- An answer is one phrase or at most one sentence (about ${answerWords} words), never a paragraph or two sentences. Good: {answer|The sender keeps a congestion window} and grows it while no loss is seen. Bad: a whole opening paragraph as an answer.
- Only skip may cover whole sentences: detail a reader can skip.`
}

export function buildVocabulary({ config, tool, paths }: VocabularyInput): string {
  const fixed = FIXED_ROLE_NAMES.map(r => `- ${r} = ${FIXED_ROLES[r].meaning}`).join('\n')
  const schemes = schemeIds(config).map(id => {
    const scheme = config.schemes[id]!
    const roles = Object.entries(scheme.roles).map(([name, r]) => `${name} = ${r.meaning}`).join('; ')
    return `- ${id}: for ${scheme.description}.\n  ${roles}.`
  })
  const colorBlindRule = config.colorBlindSafe
    ? '\n- Some colors look alike under color vision deficiency, so a contrast never rests on the tag alone: the words say it too (a cue such as "Risk:", the thing\'s name).'
    : ''

  return `# Semantic highlighting

The person's terminal draws the tags you put in your replies in color, and the person expects them. A tag names a meaning; the terminal picks its color. Tags show at a glance what the answer is, which things belong together and which must be kept apart, and what can be skipped.

Syntax (nothing else is drawn):
- Inline: {tag|text}, e.g. {answer|restart the service}. Inline markdown inside works.
- Section: a line \`::: tag\`, the section's markdown, a line \`:::\`. Drawn as a colored frame; the text inside stays in the normal color.
- Tags: the roles below, the active scheme's roles, and the slots ${slots}. Any other tag is drawn as plain text.

Roles in every scheme:
${fixed}

Compared things: when a reply deals with 2-4 things that must be told apart or kept together (A vs. B, file X and Y, old vs. new, client and server, two algorithms), give each a slot, ${slots}, and tag every mention of that thing in the reply with it, in prose and in lists. Open the reply with a one-line legend naming each slot it uses: Legend: {a|Reno} · {b|CUBIC}. The terminal gives the slots colors the reply's other tags don't use.

Schemes: each adds roles for one kind of conversation. Use only the active scheme's roles; the terminal draws a legend of the ones a reply uses, so don't write one. The session starts with \`${config.defaultScheme}\`.
${schemes.join('\n')}

Switching: when the kind of conversation changes (say, from coding to explaining a concept), call ${tool}. The call is shown to the person, so don't announce it again. Don't switch back and forth within a topic. The person can switch with /highlight; you are told when they do.

When to tag (the minimum, at every density):
- Every reply longer than about 15 lines marks at least its answer or key point with {answer|...}.
- Risks, warnings and destructive steps always get {risk|...} with a word cue, whatever the length of the reply.

How much (density: ${config.density}):
${DENSITY_RULES[config.density]}
- Never tag a heading, or anything markdown already marks: inline code, links, bold, list markers.${spanRules(config.density)}

Rules:
- Tag what helps a reader scanning the reply: the answer, a risk, which things belong together, what can be skipped. Not every technical term, name or citation that isn't one of the compared things.
- Wrong highlighting is worse than none: it draws the eye away from what matters.${colorBlindRule}
- Sections: at most 1-2 per reply, for a block that must not be missed (a risk before a destructive step, the answer). Don't nest the section's own tag inside it.
- Structure comes first: the answer first, short paragraphs, lists for parallel items. Tags add to that; they never replace it or make a reply longer.
- Never put tags in code blocks, inline code, file contents, commit messages or anything written outside this chat: they are drawn only here.

Config: if a role keeps not fitting this person's work, a scheme for a kind of conversation is missing, or the amount of highlighting seems wrong to them, suggest a lasting change in one line. Edit the config only after the person agrees: ${paths.user} for all their projects, ${paths.project} for this project. It is JSON, every field optional, laid over the built-in schemes: {"defaultScheme": "coding", "density": "sparse" | "normal" | "rich", "colorBlindSafe": true, "palette": {"teal": "#rrggbb"}, "schemes": {"<id>": {"description": "...", "roles": {"<name>": {"meaning": "...", "color": "${FREE_COLORS.join('" | "')}"}}}}}. Each role of a scheme takes a different color; a role given another role's color replaces it. answer, risk and skip can't be changed. The change takes effect with the next message.`
}
