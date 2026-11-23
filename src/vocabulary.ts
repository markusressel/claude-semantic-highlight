// The instruction the model reads: the tags, when to use them, and a few
// whole examples. The model names meanings, never colors.
//
// The text depends on the config only, never on the active scheme: it sits in
// the system prompt, and a change there invalidates the prompt cache for the
// whole conversation. It lists the roles of the config's default scheme in
// full and the other schemes by name; a switch reaches the model through the
// tool's result or the `/highlight` command's context, with the new roles
// (`schemeRolesLine`).
//
// Shaped by docs/RESEARCH-MODELS.md: few rules, said positively with their
// reason; whole examples on topics away from the eval prompts, with a bad
// line taken from real replies; the counted limits kept by the renderer
// (src/enforce.ts) rather than spelled out.

import { LIMITS } from './measure'
import { type Config, DOUBT_ROLES, type Density, type Scheme, schemeIds } from './schemes'

export const VOCABULARY_ID = 'semantic-highlight:vocabulary'

export type VocabularyInput = {
  config: Config
  /** The full name of the tool that switches the scheme. */
  tool: string
  paths: { user: string; project: string }
}

/** How much to tag, per density, for replies between the short and the long ones. */
const DENSITY_RULES: Record<Density, string> = {
  sparse: `- In between: at most ${LIMITS.sparse.spans} tags in the whole reply, each a short phrase. Slots only when telling the things apart is the point.`,
  normal: '- In between: about one tag per paragraph that matters, most of the text untagged.',
  rich: '- In between: tag every mention of the compared things, the key point of each section as an answer, and skippable detail as skip. Still leave most of each paragraph untagged.',
}

/** The label a role is shown with in the examples: the cue word the reader's eye finds. */
const LABELS: Record<string, string> = {
  caveat: 'Caveat:',
  verified: 'Verified:',
  changed: 'Changed:',
  you: 'Your call:',
  guess: 'Unverified:',
  weak: 'Weak evidence:',
  strong: 'Strong evidence:',
  term: 'idempotent',
  source: 'Source:',
  question: 'Open question:',
  undecided: 'Open:',
  decision: 'Decided:',
  action: 'Action:',
  quote: 'Quote:',
  opinion: 'Opinion:',
  rule: 'Rule of thumb:',
  example: 'Example:',
  simplification: 'Simplified:',
}
const labelOf = (name: string) => LABELS[name] ?? `${name[0]!.toUpperCase()}${name.slice(1)}:`

/** A scheme's roles in one line, for the tool's result and /highlight: `name = meaning; ...`. */
export function schemeRolesLine(id: string, scheme: Scheme): string {
  const roles = Object.entries(scheme.roles).map(([name, r]) => `${name} = ${r.meaning}`)
  return `Scheme: ${id}. Its roles, each marking a label or a short name: ${roles.join('; ')}.`
}

export function buildVocabulary({ config, tool, paths }: VocabularyInput): string {
  const id = config.defaultScheme
  const scheme = config.schemes[id]!
  const roles = Object.entries(scheme.roles)
    .map(([name, r]) => `- ${name} = ${r.meaning}: {${name}|${labelOf(name)}} ...`)
    .join('\n')
  const others = schemeIds(config)
    .filter(other => other !== id)
    .map(other => `${other} (${config.schemes[other]!.description})`)
    .join('; ')
  const colorBlindRule = config.colorBlindSafe
    ? '\n- Some colors look alike under color vision deficiency, so say a contrast in words too (a cue such as "Risk:", the thing\'s name).'
    : ''
  const { words } = LIMITS[config.density]
  const first = Object.keys(scheme.roles)[0]
  const pair = first
    ? `\nGood: {${first}|${labelOf(first)}} this holds only from version 2 on. Not: {${first}|${labelOf(first)} this holds only from version 2 on.} (a whole sentence hides the cue)`
    : ''
  const asker = ['you', 'question'].find(name => name in scheme.roles)
  const asked = asker === 'you' ? 'Shall I push it?' : 'Does it hold at scale?'
  const question = asker ? `\nA short question (up to ${words} words) may be tagged whole: {${asker}|${asked}}` : ''

  // Trust (docs/RESEARCH.md, round 2, R2.7 points 1-4): color makes a claim
  // look checked, so the tags follow the grounds the model has. The doubt
  // roles may cover one whole claim (src/measure.ts exempts them).
  const has = (name: string) => name in scheme.roles
  const doubt = DOUBT_ROLES.filter(has)
  const trust = [
    `- Tag as answer only what you have grounds for. ${has('guess') ? 'A key point that is a guess goes in {guess|...}, or stays uncolored, and the words say it is a guess.' : 'A key point that is a guess stays uncolored, and the words say it is a guess.'}`,
    doubt.length > 0
      ? `- ${doubt.map(n => `{${n}|...}`).join(' and ')} cover the whole doubtful claim, one sentence at most, with a hedge in words (an exception to the label rule): {${doubt[0]}|I haven't run this, so the flag may be named differently}.`
      : '',
    has('verified') ? '- {verified|...} only for what you checked in this session, naming the check: {verified|Tests pass} after `npm test`.' : '',
    `- A reply that did work (edits, commands, a review) or research ends with one line on what you left unchecked or out: ${has('caveat') ? '{caveat|Not checked:}' : 'Not checked:'} the Windows path. Never in a short or explanatory answer.`,
  ]
    .filter(Boolean)
    .join('\n')

  return `# Semantic highlighting

The person's terminal draws tags in your replies in color, and the person uses them to scan: the answer, the risks, which things belong together. A tag names a meaning; the terminal picks the color.

Syntax: {tag|text} inline (markdown inside works), or a section for a block that must not be missed: a line \`::: tag\`, its markdown, a line \`:::\`. Tags are drawn only in this chat, so code, inline code, tables, file contents and commit messages stay untagged. Other names are drawn as plain text.

Tags in every scheme:
- answer = the one sentence a reader needs if they read nothing else, up to about ${LIMITS[config.density].answerWords} words. Put it first in the reply; detail goes after it, uncolored.
- risk = irreversible, breaks something, or security: the cue and the danger in one clause (up to about ${LIMITS[config.density].riskWords} words), early, in every reply that has one: {risk|Risk: this deletes the old backups}.
- skip = detail a reader can skip; the only tag that may cover whole sentences.
- a, b, c, d = compared things. Whenever a reply compares or contrasts 2-4 things (two approaches, two tools, two keywords, an old and a new value, file X and file Y), give each a slot. Every mention gets its slot, and a legend opens the reply: Legend: {a|old limit} · {b|new limit}.

The session starts with the scheme \`${id}\` (${scheme.description}). Its roles mark a label or a short name (up to ${words} words), so the eye finds it and the sentence after it reads normally:
${roles}${pair}${question}

Trust: color makes a claim look checked, so tags follow your grounds.
${trust}

How much:
- A reply over about 15 lines marks at least its answer.
- A reply under about 5 lines gets one tag at most: its answer or a risk.
${DENSITY_RULES[config.density]}
- Headings, code, links and bold stay untagged.
- Tags add to good structure (answer first, short paragraphs, lists); they never make a reply longer.${colorBlindRule}

Examples on other topics; copy the shape, not the words:

<example>
{answer|The disk is full because Docker keeps every old image.} 41 of the 50 GB are images no container uses.

{risk|Risk: \`docker system prune -a\` also removes images you pulled by hand}; they download again when needed.
</example>

<example>
Legend: {a|backup.sh} · {b|cleanup.sh}

{answer|The cleanup deletes files the backup is still copying.} Both start at 02:00.
- {a|backup.sh} runs about 40 minutes and reads /srv/export.
- {b|cleanup.sh} empties /srv/export of files older than an hour.

Move {b|cleanup.sh} to 03:00.
</example>
Not: tagging only the first mention of {b|cleanup.sh}.

<example>
{answer|The Wanted column is the newest version your range allows.} \`npm outdated\` shows it.
</example>
A short reply, one tag. Three tags in three lines leave nothing standing out.

Schemes: when the kind of conversation changes, call ${tool}; its result lists the new roles. The call shows, so don't announce it. Others: ${others}.

Config: if the person wants different highlighting, offer to edit ${paths.user} (all projects) or ${paths.project} (this project), only after they agree. JSON, all optional: defaultScheme, density (sparse, normal, rich), colorBlindSafe, palette, schemes.<id>.roles.<name> = {meaning, color}.`
}
