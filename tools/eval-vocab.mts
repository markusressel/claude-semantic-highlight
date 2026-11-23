// The vocabulary the mod would add to the system prompt, built from a source
// tree: this repository, or a git ref unpacked by `sourceFor`. Not part of the mod.
//
//   npx tsx tools/eval-vocab.mts <ref|.> <scheme> [--density normal] [--color-blind-safe false]

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

export const REPO = new URL('..', import.meta.url).pathname
/** Outside the repository (the engine hashes the plugin folder), and named so tools/usage.mts skips it. */
export const EVAL_DIR = '/tmp/sh-compare-eval'

/** The folder holding `src/` at a ref: the working tree for ".", else the ref unpacked with git archive. */
export function sourceFor(ref: string): { dir: string; sha: string } {
  if (ref === '.') return { dir: REPO, sha: 'worktree' }
  const sha = execFileSync('git', ['-C', REPO, 'rev-parse', '--short=10', `${ref}^{commit}`], { encoding: 'utf8' }).trim()
  const dir = join(EVAL_DIR, 'src', sha)
  if (!existsSync(join(dir, 'src'))) {
    mkdirSync(dir, { recursive: true })
    execFileSync('sh', ['-c', `git -C '${REPO}' archive ${sha} src | tar -x -C '${dir}'`])
  }
  return { dir, sha }
}

export type EvalConfig = { density: string; colorBlindSafe: boolean }
export const EVAL_CONFIG: EvalConfig = { density: 'normal', colorBlindSafe: false }

/** The vocabulary text for one scheme as the default, with the eval config. */
export async function vocabularyFor(dir: string, scheme: string, eval_: EvalConfig = EVAL_CONFIG): Promise<string> {
  const { buildVocabulary } = await import(join(dir, 'src/vocabulary.ts'))
  const { BUILTIN_CONFIG, mergeConfig } = await import(join(dir, 'src/schemes.ts'))
  const data = { defaultScheme: scheme, density: eval_.density, colorBlindSafe: eval_.colorBlindSafe }
  const { config, problems } = mergeConfig(BUILTIN_CONFIG, [{ path: 'eval', data }])
  if (problems?.length) throw new Error(`eval config: ${problems.join('; ')}`)
  return buildVocabulary({
    config,
    tool: 'mcp__semantic-highlight__set_scheme',
    paths: { user: '~/.claude/semantic-highlight.json', project: '.claude/semantic-highlight.json' },
  })
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [ref = '.', scheme = 'coding', ...rest] = process.argv.slice(2)
  const opt = (name: string) => {
    const i = rest.indexOf(name)
    return i === -1 ? undefined : rest[i + 1]
  }
  const config = {
    density: opt('--density') ?? EVAL_CONFIG.density,
    colorBlindSafe: (opt('--color-blind-safe') ?? String(EVAL_CONFIG.colorBlindSafe)) === 'true',
  }
  process.stdout.write(await vocabularyFor(sourceFor(ref).dir, scheme, config))
}
