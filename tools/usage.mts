// Measures how the mod is used in real transcripts (docs/USAGE.md).
// Reads ~/.claude/projects/*/*.jsonl, takes each assistant text block as one
// reply, follows the scheme in effect (set_scheme calls and /highlight), and
// runs src/measure.ts on it. Not part of the mod.
//
//   npx tsx tools/usage.mts [--since 2026-11-22] [--skip <substring>]... [--dump <file>]
//
// Prints a JSON summary; --dump writes one JSON line per reply for spot-checks.

import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const { measure, limitsBroken, LIMITS, MINIMUM_LINES, SHARE_MIN_WORDS } = await import(join(root, 'src/measure.ts'))
const { BUILTIN_CONFIG, mergeConfig, FIXED_ROLE_NAMES, SLOTS } = await import(join(root, 'src/schemes.ts'))
const { namesUsed } = await import(join(root, 'src/tags.ts'))
const { COLOR_NAMES } = await import(join(root, 'src/palette.ts'))

const args = process.argv.slice(2)
const flag = (name: string) => {
  const values: string[] = []
  for (let i = 0; i < args.length; i++) if (args[i] === name) values.push(args[i + 1]!)
  return values
}
const since = flag('--since')[0] ?? '2026-11-22'
// This repo's sessions, the comparison runs, throwaway test mods.
// 9d46930a: the session in ~/programming where the mod was designed.
const skip = ['claude-semantic-highlight', 'sh-compare', 'ansi-work', '9d46930a', ...flag('--skip')]
const dump = flag('--dump')[0]

// The user config, as the mod reads it.
const userPath = join(homedir(), '.claude/semantic-highlight.json')
let userData: unknown = {}
try {
  userData = JSON.parse(readFileSync(userPath, 'utf8'))
} catch {}
const { config } = mergeConfig(BUILTIN_CONFIG, [{ path: userPath, data: userData }])
const density = config.density as 'sparse' | 'normal' | 'rich'

const colorNames = new Set<string>(COLOR_NAMES)
const fixed = new Set<string>(FIXED_ROLE_NAMES)
const slots = new Set<string>(SLOTS)

type Reply = {
  session: string
  time: string
  scheme: string
  era: 'none' | 'color' | 'role' | 'mixed'
  names: string[]
  lines: number
  words: number
  spans: number
  sections: number
  coloredWords: number
  share: number
  broken: string[]
  spanWords: Record<string, number[]>
  text: string
}

const projects = join(homedir(), '.claude/projects')
const files: string[] = []
for (const dir of readdirSync(projects)) {
  if (skip.some(s => dir.includes(s))) continue
  for (const f of readdirSync(join(projects, dir))) {
    const path = join(projects, dir, f)
    if (f.endsWith('.jsonl') && statSync(path).mtime >= new Date(since) && !skip.some(s => path.includes(s))) files.push(path)
  }
}

/** Whole sentences (3+ words ending in . ! ?) and labels (ending in :) per tag name. */
const shapes: Record<string, { sentences: number; labels: number }> = {}

const replies: Reply[] = []
// A forked or copied session repeats its replies: count each text once.
const seenTexts = new Set<string>()
const sessions: Record<string, { replies: number; switches: { time: string; from: string; to: string; by: string; before: string }[]; evidence: boolean }> = {}

for (const file of files) {
  const session = file.slice(projects.length + 1)
  let scheme = config.defaultScheme as string
  let lastUser = ''
  const info = { replies: 0, switches: [] as (typeof sessions)[string]['switches'], evidence: false }
  const switchTo = (to: string, by: string, time: string) => {
    if (!config.schemes[to]) return
    info.switches.push({ time, from: scheme, to, by, before: lastUser.slice(0, 160) })
    scheme = to
    info.evidence = true
  }
  for (const raw of readFileSync(file, 'utf8').split('\n')) {
    if (!raw) continue
    let d: any
    try {
      d = JSON.parse(raw)
    } catch {
      continue
    }
    if (!d.timestamp || d.timestamp < since || d.isSidechain) continue
    const content = d.message?.content
    if (d.type === 'user') {
      const text = typeof content === 'string' ? content : (content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('\n')
      const cmd = /<command-name>\/highlight<\/command-name>[\s\S]*?<command-args>([^<]*)<\/command-args>/.exec(text)
      if (cmd) {
        info.evidence = true
        if (cmd[1]!.trim()) switchTo(cmd[1]!.trim(), '/highlight', d.timestamp)
      } else if (text && !text.startsWith('<') && !d.toolUseResult) lastUser = text
      continue
    }
    if (d.type !== 'assistant' || !Array.isArray(content)) continue
    for (const block of content) {
      if (block.type === 'tool_use' && String(block.name).endsWith('__set_scheme')) switchTo(block.input?.scheme, 'set_scheme', d.timestamp)
      if (block.type !== 'text' || !block.text.trim()) continue
      const text: string = block.text
      if (seenTexts.has(text)) continue
      seenTexts.add(text)
      const names: string[] = namesUsed(text)
      const isColor = names.some(n => colorNames.has(n))
      const isRole = names.some(n => !colorNames.has(n))
      if (names.length > 0) info.evidence = true
      const m = measure(text, config, scheme)
      replies.push({
        session,
        time: d.timestamp,
        scheme,
        era: names.length === 0 ? 'none' : isColor && isRole ? 'mixed' : isColor ? 'color' : 'role',
        names,
        lines: m.lines,
        words: m.words,
        spans: m.spans,
        sections: m.sections,
        coloredWords: m.coloredWords,
        share: m.words === 0 ? 0 : m.coloredWords / m.words,
        broken: limitsBroken(text, density, config, scheme),
        spanWords: spanWords(text),
        text,
      })
      info.replies++
    }
  }
  sessions[session] = info
}

/** Words per span, by the tag name written: what measure.ts can't tell apart (answer vs. yellow). */
function spanWords(text: string): Record<string, number[]> {
  const out: Record<string, number[]> = {}
  let fence = false
  for (const line of text.split('\n')) {
    if (/^\s{0,3}(`{3,}|~{3,})/.test(line)) fence = !fence
    if (fence) continue
    const bare = line.replace(/`[^`]*`/g, '')
    for (const m of bare.matchAll(/\{([a-z]+)\|([^{}]*)\}/g)) {
      const words = m[2]!.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length
      ;(out[m[1]!] ??= []).push(words)
      const shape = (shapes[m[1]!] ??= { sentences: 0, labels: 0 })
      if (words >= 3 && /[.!?]["')\]]?\s*$/.test(m[2]!)) shape.sentences++
      if (m[2]!.trimEnd().endsWith(':')) shape.labels++
    }
    const section = /^\s{0,3}:::\s*([a-z]+)\s*$/.exec(line)
    if (section) (out[`::: ${section[1]}`] ??= []).push(0)
  }
  return out
}

// Only sessions where the mod was seen at work: a tag, a scheme switch or /highlight.
const active = replies.filter(r => sessions[r.session]!.evidence)
const tagged = active.filter(r => r.era !== 'none')
const long = active.filter(r => r.lines > MINIMUM_LINES)

const perTag: Record<string, { replies: number; spans: number; words: number[] }> = {}
for (const r of tagged) {
  for (const [name, counts] of Object.entries(r.spanWords)) {
    const t = (perTag[name] ??= { replies: 0, spans: 0, words: [] })
    t.replies++
    t.spans += counts.length
    t.words.push(...counts)
  }
}
const stats = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length === 0 ? null : { median: s[Math.floor(s.length / 2)], max: s[s.length - 1] }
}

const allRoles = new Set<string>([...fixed, ...slots])
for (const s of Object.values(config.schemes) as { roles: Record<string, unknown> }[]) for (const n of Object.keys(s.roles)) allRoles.add(n)

const brokenKinds: Record<string, number> = {}
for (const r of tagged) for (const b of r.broken) {
  const kind = b.replace(/\d+/g, 'N').replace(/: .*/, '')
  brokenKinds[kind] = (brokenKinds[kind] ?? 0) + 1
}

const schemeUse: Record<string, number> = {}
for (const r of active) schemeUse[r.scheme] = (schemeUse[r.scheme] ?? 0) + 1

const summary = {
  since,
  density,
  files: files.length,
  sessionsActive: Object.entries(sessions).filter(([, s]) => s.evidence).map(([k, s]) => ({ session: k, replies: s.replies })),
  replies: { all: replies.length, inActiveSessions: active.length, tagged: tagged.length, byEra: count(active.map(r => r.era)) },
  long: { count: long.length, untagged: long.filter(r => r.spans + r.sections === 0).length },
  rolesPerReply: count(tagged.filter(r => r.era === 'role').map(r => String(r.names.filter(n => !fixed.has(n)).length))),
  shortShares: tagged.filter(r => r.words < SHARE_MIN_WORDS).map(r => Math.round(r.share * 100)).sort((a, b) => a - b),
  perTag: Object.fromEntries(Object.entries(perTag).sort((a, b) => b[1].spans - a[1].spans).map(([k, v]) => [k, { replies: v.replies, spans: v.spans, words: stats(v.words) }])),
  shapes,
  neverUsed: [...allRoles].filter(n => !perTag[n] && !perTag[`::: ${n}`]),
  brokenKinds,
  share: {
    limit: LIMITS[density].share,
    minWords: SHARE_MIN_WORDS,
    over: tagged.filter(r => r.words >= SHARE_MIN_WORDS && r.share > LIMITS[density].share).length,
    median: stats(tagged.filter(r => r.words >= SHARE_MIN_WORDS).map(r => Math.round(r.share * 100)))?.median,
  },
  schemes: { repliesUnder: schemeUse, switches: Object.entries(sessions).flatMap(([k, s]) => s.switches.map(w => ({ session: k, ...w }))) },
}
console.log(JSON.stringify(summary, null, 2))
if (dump) writeFileSync(dump, active.map(r => JSON.stringify(r)).join('\n') + '\n')

function count(xs: string[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const x of xs) out[x] = (out[x] ?? 0) + 1
  return out
}
