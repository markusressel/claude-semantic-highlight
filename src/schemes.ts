// Schemes: what each color means in one kind of conversation.
//
// Meanings stay fixed for as long as a scheme is active, so a reader can
// learn them (docs/RESEARCH.md). The built-in schemes below can be
// overridden and extended by the config files (see `mergeConfig`).

import { type ColorName, COLOR_NAMES, PALETTE, type Palette, isColorName } from './palette'

export type Scheme = {
  /** When to use it, for the model and for `/highlight`. */
  description: string
  colors: Record<ColorName, string>
}

export type Config = {
  defaultScheme: string
  palette: Palette
  schemes: Record<string, Scheme>
}

export const BUILTIN_SCHEMES: Record<string, Scheme> = {
  coding: {
    description: 'writing, debugging, reviewing or running code and systems',
    colors: {
      red: 'danger: irreversible, breaks something, security',
      orange: 'caution: a caveat or side effect',
      yellow: 'the key point or the answer',
      green: 'verified, done, works',
      blue: "the person's turn: a question for them, or a step only they can take",
      teal: 'what changed',
      purple: 'unverified: an assumption or a guess',
      gray: 'aside, safe to skip',
    },
  },
  research: {
    description: 'researching a question, comparing options, weighing evidence',
    colors: {
      red: 'refuted, or evidence against',
      orange: 'weak, mixed or disputed evidence',
      yellow: 'the key finding or the answer',
      green: 'strong evidence: meta-analysis, replicated, official',
      blue: 'a source or citation',
      teal: 'a definition or key term',
      purple: 'an open question or speculation',
      gray: 'aside, safe to skip',
    },
  },
  summary: {
    description: 'summarizing or explaining something written: a document, thread, transcript or diff',
    colors: {
      red: 'a risk, objection or problem it raises',
      orange: 'an open issue, not decided',
      yellow: 'the main point',
      green: 'a decision or agreement',
      blue: 'a quote of, or pointer into, the source',
      teal: 'an action item: who does what',
      purple: "the author's opinion or claim, not established fact",
      gray: 'detail, safe to skip',
    },
  },
}

export const BUILTIN_CONFIG: Config = {
  defaultScheme: 'coding',
  palette: { ...PALETTE },
  schemes: BUILTIN_SCHEMES,
}

/** What a config file may hold: every field optional, schemes partial. */
export type ConfigFile = {
  defaultScheme?: string
  palette?: Partial<Record<string, string>>
  schemes?: Record<string, { description?: string; colors?: Partial<Record<string, string>> }>
}

const HEX = /^#[0-9a-fA-F]{6}$/

/**
 * Lays each file over the config before it, later files winning: the
 * built-ins, then the user's file, then the project's. Returns the merged
 * config and a list of problems (unknown colors, bad hex values, a
 * new scheme missing colors), which are skipped.
 */
export function mergeConfig(base: Config, files: readonly { path: string; data: unknown }[]) {
  const problems: string[] = []
  const config: Config = {
    defaultScheme: base.defaultScheme,
    palette: { ...base.palette },
    schemes: Object.fromEntries(
      Object.entries(base.schemes).map(([k, s]) => [k, { ...s, colors: { ...s.colors } }]),
    ),
  }

  for (const { path, data } of files) {
    if (typeof data !== 'object' || data === null || Array.isArray(data)) {
      problems.push(`${path}: not a JSON object`)
      continue
    }
    const file = data as ConfigFile

    for (const [name, value] of Object.entries(file.palette ?? {})) {
      if (!isColorName(name)) problems.push(`${path}: palette.${name}: not a color (${COLOR_NAMES.join(', ')})`)
      else if (typeof value !== 'string' || !HEX.test(value)) problems.push(`${path}: palette.${name}: not a #rrggbb value`)
      else config.palette[name] = value
    }

    for (const [id, scheme] of Object.entries(file.schemes ?? {})) {
      const existing = config.schemes[id]
      const colors: Partial<Record<ColorName, string>> = { ...existing?.colors }
      for (const [name, meaning] of Object.entries(scheme?.colors ?? {})) {
        if (!isColorName(name)) problems.push(`${path}: schemes.${id}.colors.${name}: not a color`)
        else if (typeof meaning !== 'string' || meaning.trim() === '') problems.push(`${path}: schemes.${id}.colors.${name}: not a text`)
        else colors[name] = meaning
      }
      // A new scheme takes the coding meanings for any color it leaves out.
      const missing = COLOR_NAMES.filter(c => colors[c] === undefined)
      if (missing.length > 0) {
        problems.push(`${path}: schemes.${id}: no meaning for ${missing.join(', ')}; using the coding ones`)
      }
      const filled = { ...BUILTIN_SCHEMES.coding!.colors, ...colors } as Record<ColorName, string>
      config.schemes[id] = {
        description: scheme?.description ?? existing?.description ?? id,
        colors: filled,
      }
    }

    if (file.defaultScheme !== undefined) {
      if (typeof file.defaultScheme === 'string' && config.schemes[file.defaultScheme]) {
        config.defaultScheme = file.defaultScheme
      } else {
        problems.push(`${path}: defaultScheme: no scheme named ${JSON.stringify(file.defaultScheme)}`)
      }
    }
  }

  return { config, problems }
}

/** The scheme ids, the default first. */
export function schemeIds(config: Config): string[] {
  const ids = Object.keys(config.schemes)
  return [config.defaultScheme, ...ids.filter(id => id !== config.defaultScheme)]
}

/** A plain-text legend of one scheme, for `/highlight` and the tool's result. */
export function describeScheme(config: Config, id: string): string {
  const scheme = config.schemes[id]
  if (!scheme) return `No scheme named "${id}".`
  const width = Math.max(...COLOR_NAMES.map(c => c.length))
  const others = schemeIds(config).filter(other => other !== id)
  return [
    `Highlight scheme: ${id} (${scheme.description})`,
    ...COLOR_NAMES.map(c => `  ${c.padEnd(width)}  ${scheme.colors[c]}`),
    ...(others.length > 0 ? [`Other schemes: ${others.join(', ')}.`] : []),
  ].join('\n')
}
