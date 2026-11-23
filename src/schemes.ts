// Schemes: what the colors mean in one kind of conversation.
//
// Three colors keep the same role in every scheme (yellow, red, gray). The
// other five are free: a reply that compares things gives each thing one of
// them (entity colors, named in the reply's legend); otherwise they keep the
// scheme's default meanings. Meanings stay fixed for as long as a scheme is
// active, so a reader can learn them (docs/RESEARCH.md). The built-in schemes
// can be overridden and extended by the config files (see `mergeConfig`).

import { type ColorName, COLOR_NAMES, PALETTE, PALETTE_NORMAL_VISION, type Palette, isColorName } from './palette'

/** The colors with the same role in every scheme. */
export const FIXED_ROLES = {
  yellow: 'the key point or the answer',
  red: 'a risk: irreversible, breaks something, security; always with a word cue such as "Risk:"',
  gray: 'detail, safe to skip',
} as const

export type FixedColor = keyof typeof FIXED_ROLES
export type FreeColor = Exclude<ColorName, FixedColor>

export const FIXED_COLORS = Object.keys(FIXED_ROLES) as FixedColor[]
export const FREE_COLORS = COLOR_NAMES.filter((c): c is FreeColor => !(c in FIXED_ROLES))

export function isFreeColor(name: string): name is FreeColor {
  return isColorName(name) && !(name in FIXED_ROLES)
}

export type Scheme = {
  /** When to use it, for the model and for `/highlight`. */
  description: string
  /** The default meanings of the free colors, for replies without entities. */
  colors: Record<FreeColor, string>
}

/** How much the model colors: the limits in the vocabulary and in measure.ts. */
export type Density = 'sparse' | 'normal' | 'rich'
export const DENSITIES: readonly Density[] = ['sparse', 'normal', 'rich']

export type Config = {
  defaultScheme: string
  palette: Palette
  schemes: Record<string, Scheme>
  density: Density
  /**
   * True: red is always bold, and the model avoids contrasts between colors
   * that look alike under color vision deficiency.
   */
  colorBlindSafe: boolean
}

export const BUILTIN_SCHEMES: Record<string, Scheme> = {
  coding: {
    description: 'writing, debugging, reviewing or running code and systems',
    colors: {
      orange: 'caution: a caveat or side effect',
      green: 'verified, done, works',
      teal: 'what changed',
      blue: "the person's turn: a question for them, or a step only they can take",
      purple: 'unverified: an assumption or a guess',
    },
  },
  research: {
    description: 'researching a question, comparing options, weighing evidence',
    colors: {
      orange: 'weak, mixed or disputed evidence',
      green: 'strong evidence: meta-analysis, replicated, official',
      teal: 'a definition or key term',
      blue: 'a source or citation',
      purple: 'an open question or speculation',
    },
  },
  summary: {
    description: 'summarizing something written: a document, thread, transcript or diff',
    colors: {
      orange: 'an open issue, not decided',
      green: 'a decision or agreement',
      teal: 'an action item: who does what',
      blue: 'a quote of, or pointer into, the source',
      purple: "the author's opinion or claim, not established fact",
    },
  },
  explain: {
    description: 'explaining a concept or how something works',
    colors: {
      orange: 'a caveat or exception',
      green: 'a rule of thumb, or what to do',
      teal: 'a term being defined',
      blue: 'an example',
      purple: "a simplification that isn't exactly true",
    },
  },
}

export const BUILTIN_CONFIG: Config = {
  defaultScheme: 'coding',
  palette: { ...PALETTE },
  schemes: BUILTIN_SCHEMES,
  density: 'normal',
  colorBlindSafe: true,
}

/** What a config file may hold: every field optional, schemes partial. */
export type ConfigFile = {
  defaultScheme?: string
  palette?: Partial<Record<string, string>>
  schemes?: Record<string, { description?: string; colors?: Partial<Record<string, string>> }>
  density?: string
  colorBlindSafe?: boolean
}

const HEX = /^#[0-9a-fA-F]{6}$/

/**
 * Lays each file over the config before it, later files winning: the
 * built-ins, then the user's file, then the project's. Returns the merged
 * config and a list of problems (unknown or fixed colors, bad values, a new
 * scheme missing colors), which are skipped.
 */
export function mergeConfig(base: Config, files: readonly { path: string; data: unknown }[]) {
  const problems: string[] = []
  // Colors a file sets; the others follow `colorBlindSafe` (see the end).
  const overridden = new Set<ColorName>()
  const config: Config = {
    ...base,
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
      else {
        config.palette[name] = value
        overridden.add(name)
      }
    }

    for (const [id, scheme] of Object.entries(file.schemes ?? {})) {
      const existing = config.schemes[id]
      const colors: Partial<Record<FreeColor, string>> = { ...existing?.colors }
      for (const [name, meaning] of Object.entries(scheme?.colors ?? {})) {
        if (name in FIXED_ROLES) problems.push(`${path}: schemes.${id}.colors.${name}: ${name} has the same role in every scheme`)
        else if (!isFreeColor(name)) problems.push(`${path}: schemes.${id}.colors.${name}: not a color`)
        else if (typeof meaning !== 'string' || meaning.trim() === '') problems.push(`${path}: schemes.${id}.colors.${name}: not a text`)
        else colors[name] = meaning
      }
      // A new scheme takes the coding meanings for any color it leaves out.
      const missing = FREE_COLORS.filter(c => colors[c] === undefined)
      if (missing.length > 0) {
        problems.push(`${path}: schemes.${id}: no meaning for ${missing.join(', ')}; using the coding ones`)
      }
      config.schemes[id] = {
        description: scheme?.description ?? existing?.description ?? id,
        colors: { ...BUILTIN_SCHEMES.coding!.colors, ...colors },
      }
    }

    if (file.defaultScheme !== undefined) {
      if (typeof file.defaultScheme === 'string' && config.schemes[file.defaultScheme]) {
        config.defaultScheme = file.defaultScheme
      } else {
        problems.push(`${path}: defaultScheme: no scheme named ${JSON.stringify(file.defaultScheme)}`)
      }
    }

    if (file.density !== undefined) {
      const density = DENSITIES.find(d => d === file.density)
      if (density) config.density = density
      else problems.push(`${path}: density: not one of ${DENSITIES.join(', ')}`)
    }

    if (file.colorBlindSafe !== undefined) {
      if (typeof file.colorBlindSafe === 'boolean') config.colorBlindSafe = file.colorBlindSafe
      else problems.push(`${path}: colorBlindSafe: not true or false`)
    }
  }

  // Colors no file sets come from the palette for the person's color vision.
  const defaults = config.colorBlindSafe ? PALETTE : PALETTE_NORMAL_VISION
  for (const name of COLOR_NAMES) if (!overridden.has(name)) config.palette[name] = defaults[name]

  return { config, problems }
}

/** The scheme ids, the default first. */
export function schemeIds(config: Config): string[] {
  const ids = Object.keys(config.schemes)
  return [config.defaultScheme, ...ids.filter(id => id !== config.defaultScheme)]
}

/** What every color means in one scheme: the fixed roles, then the free colors' defaults. */
export function schemeMeanings(scheme: Scheme): Record<ColorName, string> {
  return { ...FIXED_ROLES, ...scheme.colors }
}

/** A plain-text legend of one scheme, for `/highlight`. */
export function describeScheme(config: Config, id: string): string {
  const scheme = config.schemes[id]
  if (!scheme) return `No scheme named "${id}".`
  const width = Math.max(...COLOR_NAMES.map(c => c.length))
  const row = (c: ColorName, meaning: string) => `  ${c.padEnd(width)}  ${meaning}`
  const others = schemeIds(config).filter(other => other !== id)
  return [
    `Highlight scheme: ${id} (${scheme.description})`,
    ...FIXED_COLORS.map(c => row(c, FIXED_ROLES[c])),
    `  In a reply that compares things, ${FREE_COLORS.join(', ')} mark the things (see its legend); otherwise:`,
    ...FREE_COLORS.map(c => row(c, scheme.colors[c])),
    `Density: ${config.density}.${others.length > 0 ? ` Other schemes: ${others.join(', ')}.` : ''}`,
  ].join('\n')
}
