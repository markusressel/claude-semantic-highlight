// Loading the config files and keeping the active scheme. This is the one
// module in src/ that goes through `$`; the merging itself is in schemes.ts.

import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import { BUILTIN_CONFIG, type Config, mergeConfig } from './schemes'

export const CONFIG_FILE = 'semantic-highlight.json'

export type ConfigPaths = { user: string; project: string }

/** The scheme chosen in this session; null until one is chosen. */
const chosenScheme = atom({ plugin: 'semantic-highlight', key: 'scheme' } as const, null, {
  shape: 'scheme-1',
})

// The last config loaded, for the renderer, which draws without waiting on
// files. It starts as the built-ins and is reloaded on each prompt.
let current: Config = BUILTIN_CONFIG

// Problems already shown, so each is reported once per load of the module.
const reported = new Set<string>()

export function currentConfig(): Config {
  return current
}

export async function configPaths($: EngineInterface): Promise<ConfigPaths> {
  const home = await $.env.get('HOME')
  const root = await $.session.root()
  return {
    user: home ? `${home}/.claude/${CONFIG_FILE}` : `~/.claude/${CONFIG_FILE}`,
    project: `${root}/.claude/${CONFIG_FILE}`,
  }
}

/** Reads the user's and the project's file, merges them over the built-ins and reports new problems. */
export async function loadConfig($: EngineInterface): Promise<{ config: Config; paths: ConfigPaths }> {
  const paths = await configPaths($)
  const files: { path: string; data: unknown }[] = []
  const problems: string[] = []

  for (const path of [paths.user, paths.project]) {
    if (path.startsWith('~') || !(await $.fs.exists(path))) continue
    try {
      files.push({ path, data: JSON.parse(String(await $.fs.read(path))) })
    } catch (error) {
      problems.push(`${path}: not readable as JSON (${error instanceof Error ? error.message : String(error)})`)
    }
  }

  const merged = mergeConfig(BUILTIN_CONFIG, files)
  problems.push(...merged.problems)
  for (const problem of problems) {
    if (reported.has(problem)) continue
    reported.add(problem)
    $.ui.log(problem) // $.ui.log adds the plugin's name
  }

  current = merged.config
  return { config: merged.config, paths }
}

/** The active scheme: the one chosen in this session, else the config's default. */
export async function activeScheme($: EngineInterface, config: Config): Promise<string> {
  const chosen = await read($, chosenScheme)
  return chosen !== null && config.schemes[chosen] ? chosen : config.defaultScheme
}

export async function chooseScheme($: EngineInterface, id: string): Promise<void> {
  await update($, chosenScheme, () => id)
}
