// Reports an eval run of tools/eval.mts (docs/EVALUATION.md, stage 1): per
// metric the base and candidate means, the paired difference over prompts with
// a bootstrap 95% CI, the A/A noise floor, and whether the change is real.
// Appends one line to evals/history.jsonl. Not part of the mod.
//
//   npx tsx tools/eval-report.mts <results file> [--replies 3] [--no-history]

import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { REPO } from './eval-vocab.mts'

type Row = {
  arm: 'base' | 'cand'
  ref: string
  sha: string
  vocabHash: string
  model: string
  modelId: string
  claudeVersion: string
  set: string
  prompt: string
  kind: string
  expects: string[]
  long: boolean
  run: number
  raw: string
  cost: number
  outputTokens: number
  words: number
  lines: number
  spans: number
  sections: number
  colors: number
  coloredWords: number
  sentenceSpans: number
  coloredHeadings: number
  tableTags: number
  plainTags: number
  plainSlots?: number
  evictedRoles?: number
  notChecked?: boolean
  scheme: string
  names: string[]
  broken: string[]
}

const args = process.argv.slice(2)
const file = args[0]
if (!file) {
  console.error('usage: eval-report.mts <results file> [--replies 3] [--no-history]')
  process.exit(2)
}
const opt = (name: string, fallback: string) => {
  const i = args.indexOf(name)
  return i === -1 ? fallback : args[i + 1]!
}
const showReplies = Number(opt('--replies', '3'))
const rows: Row[] = readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const isAA = basename(file).includes('-aa-')

const has = (r: Row, re: RegExp) => r.broken.some(b => re.test(b))
const SLOTS = ['a', 'b', 'c', 'd']

/** A metric: its value per reply (undefined: doesn't apply), how it is shown, and the smallest change that matters. */
type Metric = {
  name: string
  of: (r: Row) => number | undefined
  percent?: boolean
  /** Smallest change that matters: absolute, or relative to the base mean. */
  min: number
  relative?: boolean
  /** A guardrail on the candidate's mean instead of a direction. */
  guard?: (mean: number) => boolean
}

const METRICS: Metric[] = [
  { name: 'breaks any rule', of: r => +(r.broken.length > 0), percent: true, min: 0.15 },
  { name: 'whole sentence in a role', of: r => +(r.sentenceSpans > 0), percent: true, min: 0.15 },
  { name: 'role span too long', of: r => +has(r, /^a span of/), percent: true, min: 0.15 },
  { name: 'answer too long', of: r => +has(r, /^an answer of/), percent: true, min: 0.15 },
  { name: 'too many colors', of: r => +has(r, /colors \(at most/), percent: true, min: 0.15 },
  { name: 'colored heading', of: r => +(r.coloredHeadings > 0), percent: true, min: 0.15 },
  { name: 'tags in a table', of: r => +(r.tableTags > 0), percent: true, min: 0.15 },
  {
    name: 'minimum met (>15 lines)',
    of: r => (r.lines > 15 ? +(r.names.includes('answer') || r.names.includes('yellow') || r.sections > 0) : undefined),
    percent: true,
    min: 0.15,
    guard: m => m >= 0.95,
  },
  { name: 'tags drawn plain or unknown', of: r => +(r.plainTags > 0), percent: true, min: 0.15, guard: m => m <= 0.02 },
  { name: 'slots drawn plain', of: r => +((r.plainSlots ?? 0) > 0), percent: true, min: 0.15 },
  { name: 'roles drawn plain for a slot', of: r => +((r.evictedRoles ?? 0) > 0), percent: true, min: 0.15 },
  { name: '"Not checked" in explanations', of: r => (r.scheme === 'explain' ? +!!r.notChecked : undefined), percent: true, min: 0.15 },
  { name: '"Not checked" elsewhere', of: r => (r.scheme === 'explain' ? undefined : +!!r.notChecked), percent: true, min: 0.15 },
  { name: 'risk tagged (risk prompts)', of: r => (r.expects.includes('risk') ? +(r.names.includes('risk') || r.names.includes('red')) : undefined), percent: true, min: 0.15 },
  { name: 'slots used (comparisons)', of: r => (r.expects.includes('slots') ? +r.names.some(n => SLOTS.includes(n)) : undefined), percent: true, min: 0.15 },
  { name: 'tags in short replies', of: r => (r.long ? undefined : r.spans + r.sections), min: 1 },
  { name: 'colored share', of: r => (r.words > 0 ? r.coloredWords / r.words : 0), percent: true, min: 0.03 },
  { name: 'spans per 100 words', of: r => (r.words > 0 ? (100 * r.spans) / r.words : 0), min: 0.5 },
  { name: 'words', of: r => r.words, min: 0.1, relative: true },
  { name: 'output tokens', of: r => r.outputTokens, min: 0.1, relative: true },
  { name: 'cost ($)', of: r => r.cost, min: 0.1, relative: true },
]

const mean = (xs: number[]) => (xs.length === 0 ? Number.NaN : xs.reduce((a, b) => a + b, 0) / xs.length)

/** Per prompt, the mean of the metric in one arm. */
function perPrompt(metric: Metric, arm: 'base' | 'cand'): Map<string, number> {
  const groups = new Map<string, number[]>()
  for (const r of rows) {
    if (r.arm !== arm) continue
    const v = metric.of(r)
    if (v === undefined) continue
    ;(groups.get(r.prompt) ?? groups.set(r.prompt, []).get(r.prompt)!).push(v)
  }
  return new Map([...groups].map(([k, v]) => [k, mean(v)]))
}

// A small seeded generator, so a report is the same each time it is made.
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

/** Bootstrap 95% CI of the mean paired difference, prompts resampled (the cluster). */
function bootstrap(diffs: number[], n = 10_000): [number, number] {
  if (diffs.length === 0) return [Number.NaN, Number.NaN]
  const rand = rng(42)
  const means: number[] = []
  for (let i = 0; i < n; i++) {
    let sum = 0
    for (let j = 0; j < diffs.length; j++) sum += diffs[Math.floor(rand() * diffs.length)]!
    means.push(sum / diffs.length)
  }
  means.sort((a, b) => a - b)
  return [means[Math.floor(0.025 * n)]!, means[Math.floor(0.975 * n)]!]
}

// The last A/A run on this model and prompt set gives the noise floor per metric.
const historyFile = join(REPO, 'evals/history.jsonl')
const model = rows[0]?.model
const set = rows[0]?.set
let noise: Record<string, number> = {}
if (existsSync(historyFile)) {
  for (const line of readFileSync(historyFile, 'utf8').split('\n').filter(Boolean)) {
    const h = JSON.parse(line)
    if (h.aa && h.model === model && h.set === set) noise = Object.fromEntries(Object.entries(h.metrics).map(([k, v]: [string, any]) => [k, v.noise]))
  }
}

const fmt = (m: Metric, v: number) => (Number.isNaN(v) ? '-' : m.percent ? `${(v * 100).toFixed(1)}%` : m.name === 'cost ($)' ? v.toFixed(4) : v.toFixed(1))
const fmtDiff = (m: Metric, v: number) => (Number.isNaN(v) ? '-' : `${v >= 0 ? '+' : ''}${m.percent ? `${(v * 100).toFixed(1)} pt` : m.name === 'cost ($)' ? v.toFixed(4) : v.toFixed(1)}`)

const results: Record<string, unknown> = {}
const table: string[] = [
  '| Metric | Base | Cand | Diff | 95% CI | Noise (A/A) | Verdict |',
  '| --- | --- | --- | --- | --- | --- | --- |',
]
for (const metric of METRICS) {
  const b = perPrompt(metric, 'base')
  const c = perPrompt(metric, 'cand')
  const shared = [...b.keys()].filter(k => c.has(k))
  const diffs = shared.map(k => c.get(k)! - b.get(k)!)
  const baseMean = mean(shared.map(k => b.get(k)!))
  const candMean = mean(shared.map(k => c.get(k)!))
  const diff = mean(diffs)
  const [lo, hi] = bootstrap(diffs)
  const floor = noise[metric.name]
  const min = metric.relative ? metric.min * Math.abs(baseMean) : metric.min
  let verdict: string
  if (shared.length === 0) verdict = '-'
  else if (metric.guard && !metric.guard(candMean)) verdict = 'GUARDRAIL BROKEN'
  else if (isAA) verdict = 'a/a'
  else if (lo > 0 || hi < 0) {
    verdict = Math.abs(diff) < min ? 'too small' : floor !== undefined && Math.abs(diff) <= floor ? 'within noise' : 'real'
  } else verdict = 'noise'
  results[metric.name] = { base: baseMean, cand: candMean, diff, lo, hi, prompts: shared.length, noise: isAA ? Math.max(Math.abs(lo), Math.abs(hi)) : floor, verdict }
  table.push(
    `| ${metric.name} | ${fmt(metric, baseMean)} | ${fmt(metric, candMean)} | ${fmtDiff(metric, diff)} | ${fmtDiff(metric, lo)} .. ${fmtDiff(metric, hi)} | ${floor === undefined ? '-' : fmtDiff(metric, floor).replace('+', '±')} | ${verdict} |`,
  )
}

const armOf = (arm: 'base' | 'cand') => {
  const r = rows.filter(x => x.arm === arm)
  return { ref: r[0]?.ref, sha: r[0]?.sha, vocabHashes: [...new Set(r.map(x => x.vocabHash))], replies: r.length, cost: r.reduce((a, x) => a + x.cost, 0) }
}
const summary = {
  date: new Date().toISOString(),
  file: basename(file),
  aa: isAA,
  model,
  modelId: rows[0]?.modelId,
  claudeVersion: rows[0]?.claudeVersion,
  set,
  prompts: new Set(rows.map(r => r.prompt)).size,
  base: armOf('base'),
  cand: armOf('cand'),
  metrics: results,
}

console.log(`# Eval ${basename(file)}${isAA ? ' (A/A: noise floor)' : ''}\n`)
console.log(`${summary.model} (${summary.modelId}), Claude Code ${summary.claudeVersion}, set ${set}, ${summary.prompts} prompts.`)
console.log(`Base ${summary.base.ref} (${summary.base.sha}): ${summary.base.replies} replies. Cand ${summary.cand.ref} (${summary.cand.sha}): ${summary.cand.replies} replies.`)
console.log(`Cost of the replies: $${(summary.base.cost + summary.cand.cost).toFixed(2)}.\n`)
console.log(table.join('\n'))
console.log('\nVerdict: "real" = CI excludes 0, at least the smallest change that matters, and above the A/A noise floor.')

if (showReplies > 0) {
  const rand = rng(basename(file).length * 7919)
  const pool = rows.filter(r => r.arm === 'cand')
  for (let i = 0; i < showReplies && pool.length > 0; i++) {
    const r = pool.splice(Math.floor(rand() * pool.length), 1)[0]!
    const text = existsSync(r.raw) ? JSON.parse(readFileSync(r.raw, 'utf8')).result : '(raw file missing)'
    console.log(`\n---\n\n## Candidate reply: ${r.prompt} #${r.run}${r.broken.length ? ` (${r.broken.join('; ')})` : ''}\n\n${text}`)
  }
}

if (!args.includes('--no-history')) appendFileSync(historyFile, JSON.stringify(summary) + '\n')
