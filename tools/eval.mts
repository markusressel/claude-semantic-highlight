// Layer 1 eval (docs/EVALUATION.md, stage 1): runs the eval prompts through
// `claude -p` with the vocabulary of two versions, and measures each reply
// with this tree's src/measure.ts. Not part of the mod.
//
//   npx tsx tools/eval.mts --base <ref> --cand <ref|.> [--runs 5] [--model sonnet]
//     [--set dev|holdout] [--aa] [-j 4] [--max-usd 10] [--only <prompt id>] [--force]
//
// --aa runs the base vocabulary as both arms (the noise floor): arm A takes
// runs 0..n-1, arm B runs n..2n-1, so both come from separate calls.
// Replies are cached in ~/.cache/sh-compare-eval/raw/ (outside the plugin folder, which the engine hashes) by (vocabulary hash, model, prompt,
// Claude Code version, run), so a rerun pays only for what is new.
// Writes evals/results/<date>-<base>-<cand>[-aa]-<model>.jsonl, one line per reply.

import { execFile, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { EVAL_CONFIG, EVAL_DIR, REPO, sourceFor, vocabularyFor } from './eval-vocab.mts'

const { measure, limitsBroken } = await import(join(REPO, 'src/measure.ts'))
const { BUILTIN_CONFIG, SLOTS, mergeConfig } = await import(join(REPO, 'src/schemes.ts'))
const { namesUsed, tagsFor } = await import(join(REPO, 'src/tags.ts'))

const args = process.argv.slice(2)
const opt = (name: string, fallback?: string) => {
  const i = args.indexOf(name)
  return i === -1 ? fallback : args[i + 1]
}
const has = (name: string) => args.includes(name)

const baseRef = opt('--base', 'HEAD')!
const candRef = opt('--cand', '.')!
const runs = Number(opt('--runs', '5'))
const model = opt('--model', 'sonnet')!
const set = opt('--set', 'dev')!
const isAA = has('--aa')
const jobs = Number(opt('-j', '4'))
const maxUsd = Number(opt('--max-usd', '10'))
const only = opt('--only')

export type Prompt = { id: string; scheme: string; kind: string; expects: string[]; long: boolean; text: string }

export function readPrompts(which: string): Prompt[] {
  const dir = join(REPO, 'evals', which === 'holdout' ? 'holdout' : 'prompts')
  return readdirSync(dir)
    .filter(f => f.endsWith('.md'))
    .sort()
    .map(f => {
      const raw = readFileSync(join(dir, f), 'utf8')
      const m = /^---\n([\s\S]*?)\n---\n+([\s\S]*)$/.exec(raw)
      if (!m) throw new Error(`${f}: no frontmatter`)
      const meta: Record<string, string> = {}
      for (const line of m[1]!.split('\n')) {
        const kv = /^(\w+):\s*(.*)$/.exec(line)
        if (kv) meta[kv[1]!] = kv[2]!
      }
      const expects = (meta.expects ?? '').replace(/[[\]]/g, '').split(',').map(s => s.trim()).filter(Boolean)
      return { id: meta.id!, scheme: meta.scheme!, kind: meta.kind!, expects, long: meta.long === 'true', text: m[2]!.trim() }
    })
}

const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 12)

// Words in the vocabulary's examples that an eval prompt must not share (docs/EVALUATION.md, "Overfitting").
const COMMON = new Set(
  'about after again also answer because before being between both could does each from have here into just like more most must only other over same should some such than that their them then there these they this those through very what when where which while with would your yours this reply text tags thing things legend label rule thumb risk caveat example point service restart check works call full column hand every open image evidence holds version pass haven named differently tests copying wanted'.split(
    ' ',
  ),
)
export function exampleWords(vocabulary: string): Set<string> {
  const words = new Set<string>()
  for (const m of vocabulary.matchAll(/\{[a-z]+\|([^{}]*)\}/g)) {
    // A label ("Weak evidence:") names a role, not a topic.
    if (m[1]!.trimEnd().endsWith(':')) continue
    for (const w of m[1]!.toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) ?? []) if (!COMMON.has(w)) words.add(w)
  }
  for (const w of ['tcp', 'reno', 'cubic', 'congestion']) words.add(w)
  return words
}
export function overlap(prompt: string, words: Set<string>): string[] {
  const found = new Set<string>()
  for (const w of prompt.toLowerCase().match(/[a-z][a-z0-9-]{2,}/g) ?? []) if (words.has(w)) found.add(w)
  return [...found]
}

/** The enabled plugins and their versions: a change there changes the baseline. */
function pluginList(): string {
  const out = execFileSync('claude', ['plugin', 'list'], { encoding: 'utf8' })
  const plugins: string[] = []
  for (const block of out.split(/\n\s*❯ /).slice(1)) {
    const name = block.split('\n')[0]!.trim()
    const version = /Version: (\S+)/.exec(block)?.[1] ?? '?'
    if (/Status: ✔ enabled/.test(block)) plugins.push(`${name}@${version}`)
  }
  return plugins.join(',')
}

function claudeVersion(): string {
  return execFileSync('claude', ['--version'], { encoding: 'utf8' }).trim().split(' ')[0]!
}

type Raw = { result?: string; total_cost_usd?: number; usage?: { output_tokens?: number }; modelUsage?: Record<string, unknown>; is_error?: boolean }

function runClaude(prompt: string, vocabFile: string, cwd: string): Promise<Raw> {
  const argv = [
    '-p', prompt,
    '--append-system-prompt-file', vocabFile,
    '--model', model,
    '--tools', 'Read',
    '--strict-mcp-config',
    '--no-session-persistence',
    '--output-format', 'json',
    '--max-budget-usd', '0.5',
  ]
  return new Promise((resolve, reject) => {
    execFile('claude', argv, { cwd, maxBuffer: 64 * 1024 * 1024, timeout: 10 * 60 * 1000 }, (err, stdout) => {
      try {
        resolve(JSON.parse(stdout) as Raw)
      } catch {
        reject(err ?? new Error(`no JSON: ${stdout.slice(0, 200)}`))
      }
    })
  })
}

/** One reply as a summary line: what eval-report needs, the text left in the raw file. */
export function summarize(text: string, prompt: Prompt, config: unknown) {
  const m = measure(text, config, prompt.scheme)
  const names: string[] = namesUsed(text)
  return {
    words: m.words,
    lines: m.lines,
    spans: m.spans,
    sections: m.sections,
    colors: m.colors.length,
    coloredWords: m.coloredWords,
    longestAnswer: m.longestAnswer,
    longestOther: m.longestOther,
    sentenceSpans: m.sentenceSpans,
    coloredHeadings: m.coloredHeadings,
    tableTags: m.tableTags,
    plainTags: m.invalidTags.length + m.unknownTags.length,
    plainSlots: m.invalidTags.filter(n => (SLOTS as readonly string[]).includes(n)).length,
    evictedRoles: tagsFor(text, config, prompt.scheme).evicted.length,
    notChecked: /Not checked/i.test(text),
    names,
    broken: limitsBroken(text, EVAL_CONFIG.density, config, prompt.scheme) as string[],
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const prompts = readPrompts(set).filter(p => !only || p.id === only)
  const version = claudeVersion()
  const plugins = pluginList()
  const base = sourceFor(baseRef)
  const cand = isAA ? base : sourceFor(candRef)
  const { config } = mergeConfig(BUILTIN_CONFIG, [{ path: 'eval', data: EVAL_CONFIG }])

  const work = join(EVAL_DIR, 'work')
  const vocabDir = join(EVAL_DIR, 'vocab')
  const rawDir = join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'sh-compare-eval/raw')
  for (const d of [work, vocabDir, rawDir, join(REPO, 'evals/results')]) mkdirSync(d, { recursive: true })

  // Vocabularies per arm and scheme, and the topic check, before anything is spent.
  type Arm = { name: 'base' | 'cand'; ref: string; sha: string; dir: string; offset: number }
  const arms: Arm[] = [
    { name: 'base', ref: baseRef, sha: base.sha, dir: base.dir, offset: 0 },
    { name: 'cand', ref: isAA ? baseRef : candRef, sha: cand.sha, dir: cand.dir, offset: isAA ? runs : 0 },
  ]
  const vocab = new Map<string, { file: string; hash: string }>()
  const problems: string[] = []
  for (const arm of arms) {
    for (const scheme of new Set(prompts.map(p => p.scheme))) {
      const text = await vocabularyFor(arm.dir, scheme)
      const h = hash(text)
      const file = join(vocabDir, `${h}.txt`)
      writeFileSync(file, text)
      vocab.set(`${arm.name}:${scheme}`, { file, hash: h })
      const words = exampleWords(text)
      for (const p of prompts) {
        if (p.scheme !== scheme) continue
        const hit = overlap(p.text, words)
        if (hit.length > 0) problems.push(`${arm.name} ${p.id}: shares ${hit.join(', ')} with the vocabulary's examples`)
      }
    }
  }
  if (problems.length > 0 && !has('--force')) {
    console.error(`Topic overlap, nothing run (--force to run anyway):\n${problems.join('\n')}`)
    process.exit(1)
  }

  type Job = { arm: Arm; prompt: Prompt; run: number; key: string; vocabFile: string; vocabHash: string }
  const queue: Job[][] = []
  for (const prompt of prompts) {
    for (const arm of arms) {
      const { file, hash: h } = vocab.get(`${arm.name}:${prompt.scheme}`)!
      const chain: Job[] = []
      for (let r = 0; r < runs; r++) {
        const run = arm.offset + r
        chain.push({ arm, prompt, run, key: `${h}-${model}-${prompt.id}-${version}-${run}`, vocabFile: file, vocabHash: h })
      }
      queue.push(chain)
    }
  }

  let spent = 0
  let fresh = 0
  const lines: string[] = []
  const date = new Date().toISOString().slice(0, 10)
  const out = join(REPO, 'evals/results', `${date}-${base.sha}-${isAA ? 'aa' : cand.sha}-${model}.jsonl`)

  // Each chain (one prompt, one arm) runs in order, so later runs read the cache; chains run `jobs` at once.
  const worker = async () => {
    for (let chain = queue.shift(); chain; chain = queue.shift()) {
      for (const job of chain) {
        const rawFile = join(rawDir, `${job.key}.json`)
        let raw: Raw
        if (existsSync(rawFile)) raw = JSON.parse(readFileSync(rawFile, 'utf8'))
        else {
          if (spent >= maxUsd) throw new Error(`budget of $${maxUsd} reached`)
          raw = await runClaude(job.prompt.text, job.vocabFile, work)
          if (!raw.is_error && raw.result) writeFileSync(rawFile, JSON.stringify(raw))
          spent += raw.total_cost_usd ?? 0
          fresh++
          process.stderr.write(`${job.arm.name} ${job.prompt.id} #${job.run} $${(raw.total_cost_usd ?? 0).toFixed(3)} (total $${spent.toFixed(2)})\n`)
        }
        if (raw.is_error || !raw.result) {
          process.stderr.write(`error: ${job.prompt.id} #${job.run}\n`)
          continue
        }
        lines.push(
          JSON.stringify({
            arm: job.arm.name,
            ref: job.arm.ref,
            sha: job.arm.sha,
            vocabHash: job.vocabHash,
            model,
            modelId: Object.keys(raw.modelUsage ?? {})[0] ?? model,
            claudeVersion: version,
            plugins,
            set,
            prompt: job.prompt.id,
            scheme: job.prompt.scheme,
            kind: job.prompt.kind,
            expects: job.prompt.expects,
            long: job.prompt.long,
            run: job.run,
            raw: rawFile,
            cost: raw.total_cost_usd ?? 0,
            outputTokens: raw.usage?.output_tokens ?? 0,
            ...summarize(raw.result, job.prompt, config),
          }),
        )
      }
    }
  }
  try {
    await Promise.all(Array.from({ length: jobs }, worker))
  } finally {
    writeFileSync(out, lines.join('\n') + (lines.length ? '\n' : ''))
    console.log(`${lines.length} replies (${fresh} new, $${spent.toFixed(2)}) -> ${out}`)
  }
}
