// Schemes: what the tags mean in one kind of conversation.
//
// The model writes meanings, not colors: `{answer|...}`, `{term|...}`,
// `{a|Reno}`. Three roles are the same in every scheme (answer, risk, skip);
// each scheme adds its own role names, each with one of the five free colors.
// Compared things use the slots a-d, which the renderer gives the free colors
// a reply's roles leave over (src/tags.ts). Meanings stay fixed for as long as
// a scheme is active, so a reader can learn them (docs/RESEARCH.md). The
// built-in schemes can be overridden and extended by the config files (see
// `mergeConfig`).

import { type ColorName, COLOR_NAMES, PALETTE, PALETTE_NORMAL_VISION, type Palette, isColorName } from './palette'

/** The roles that are the same in every scheme, and their colors. */
export const FIXED_ROLES = {
  answer: { meaning: 'the key point or the answer', color: 'yellow' },
  risk: { meaning: 'a risk: irreversible, breaks something, security; always with a word cue such as "Risk:"', color: 'red' },
  skip: { meaning: 'detail, safe to skip', color: 'gray' },
} as const

export type FixedRole = keyof typeof FIXED_ROLES
export const FIXED_ROLE_NAMES = Object.keys(FIXED_ROLES) as FixedRole[]

/** The neutral tags for compared things, given free colors by the renderer. */
export const SLOTS = ['a', 'b', 'c', 'd'] as const

/**
 * Roles that mark doubt. They may cover one whole doubtful claim, with its
 * hedge in words, rather than a label (src/vocabulary.ts, Trust); measure.ts
 * exempts them from the whole-sentence and span-length rules up to one sentence.
 */
export const DOUBT_ROLES = ['guess', 'caveat', 'weak', 'question', 'opinion']

/** The colors of the fixed roles. */
const FIXED_COLOR_SET = new Set<string>(Object.values(FIXED_ROLES).map(r => r.color))

export type FixedColor = (typeof FIXED_ROLES)[FixedRole]['color']
export type FreeColor = Exclude<ColorName, FixedColor>

export const FREE_COLORS = COLOR_NAMES.filter((c): c is FreeColor => !FIXED_COLOR_SET.has(c))

export function isFreeColor(name: string): name is FreeColor {
  return isColorName(name) && !FIXED_COLOR_SET.has(name)
}

/** A scheme's role: what its tag means, and the free color it is drawn in. */
export type Role = { meaning: string; color: FreeColor }

export type Scheme = {
  /** When to use it, for the model and for `/highlight`. */
  description: string
  /** Its role names, each with a different free color. */
  roles: Record<string, Role>
}

const ROLE_NAME = /^[a-z]+$/

/** Names a scheme's role can't take: the fixed roles, the slots, the color names. */
export function isReservedName(name: string): boolean {
  return name in FIXED_ROLES || (SLOTS as readonly string[]).includes(name) || isColorName(name)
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
    roles: {
      caveat: { meaning: 'a caveat or side effect', color: 'orange' },
      verified: { meaning: 'verified, done, works', color: 'green' },
      changed: { meaning: 'what changed', color: 'teal' },
      you: { meaning: "the person's turn: a question for them, or a step only they can take", color: 'blue' },
      guess: { meaning: 'unverified: an assumption or a guess', color: 'purple' },
    },
  },
  research: {
    description: 'researching a question, comparing options, weighing evidence',
    roles: {
      weak: { meaning: 'weak, mixed or disputed evidence', color: 'orange' },
      strong: { meaning: 'strong evidence: meta-analysis, replicated, official', color: 'green' },
      term: { meaning: 'a definition or key term', color: 'teal' },
      source: { meaning: 'a source or citation', color: 'blue' },
      question: { meaning: 'an open question or speculation', color: 'purple' },
    },
  },
  summary: {
    description: 'summarizing something written: a document, thread, transcript or diff',
    roles: {
      undecided: { meaning: 'an open issue, not decided', color: 'orange' },
      decision: { meaning: 'a decision or agreement', color: 'green' },
      action: { meaning: 'an action item: who does what', color: 'teal' },
      quote: { meaning: 'a quote of, or pointer into, the source', color: 'blue' },
      opinion: { meaning: "the author's opinion or claim, not established fact", color: 'purple' },
    },
  },
  explain: {
    description: 'explaining a concept or how something works',
    roles: {
      caveat: { meaning: 'a caveat or exception', color: 'orange' },
      rule: { meaning: 'a rule of thumb, or what to do', color: 'green' },
      term: { meaning: 'a term being defined', color: 'teal' },
      example: { meaning: 'an example', color: 'blue' },
      simplification: { meaning: "a simplification that isn't exactly true", color: 'purple' },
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
  schemes?: Record<
    string,
    {
      description?: string
      roles?: Record<string, { meaning?: string; color?: string }>
      /** The old form: a meaning per free color. Read still. */
      colors?: Partial<Record<string, string>>
    }
  >
  density?: string
  colorBlindSafe?: boolean
}

const HEX = /^#[0-9a-fA-F]{6}$/

/**
 * Lays each file over the config before it, later files winning: the
 * built-ins, then the user's file, then the project's. Returns the merged
 * config and a list of problems (bad names, colors or values, a scheme left
 * without roles), which are skipped.
 */
export function mergeConfig(base: Config, files: readonly { path: string; data: unknown }[]) {
  const problems: string[] = []
  // Colors a file sets; the others follow `colorBlindSafe` (see the end).
  const overridden = new Set<ColorName>()
  const config: Config = {
    ...base,
    palette: { ...base.palette },
    schemes: Object.fromEntries(
      Object.entries(base.schemes).map(([k, s]) => [k, { ...s, roles: { ...s.roles } }]),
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
      const where = `${path}: schemes.${id}`
      const roles: Record<string, Role> = { ...config.schemes[id]?.roles }
      // A role takes its color from any other role of the scheme: renaming one keeps its color.
      const setRole = (name: string, role: Role) => {
        for (const [other, r] of Object.entries(roles)) if (other !== name && r.color === role.color) delete roles[other]
        roles[name] = role
      }

      for (const [name, role] of Object.entries(scheme?.roles ?? {})) {
        const at = `${where}.roles.${name}`
        if (!ROLE_NAME.test(name)) problems.push(`${at}: a role name is lowercase letters only`)
        else if (isReservedName(name)) problems.push(`${at}: ${name} is a fixed role, a slot or a color name`)
        else if (typeof role?.meaning !== 'string' || role.meaning.trim() === '') problems.push(`${at}.meaning: not a text`)
        else if (typeof role.color !== 'string' || !isFreeColor(role.color)) {
          problems.push(`${at}.color: not one of ${FREE_COLORS.join(', ')}`)
        } else setRole(name, { meaning: role.meaning, color: role.color })
      }

      // The old form, a meaning per color: it changes the meaning of the
      // scheme's role in that color, or adds a role named by the color.
      for (const [name, meaning] of Object.entries(scheme?.colors ?? {})) {
        const at = `${where}.colors.${name}`
        if (FIXED_COLOR_SET.has(name)) problems.push(`${at}: ${name} has the same role in every scheme`)
        else if (!isFreeColor(name)) problems.push(`${at}: not a color`)
        else if (typeof meaning !== 'string' || meaning.trim() === '') problems.push(`${at}: not a text`)
        else {
          const existing = Object.entries(roles).find(([, r]) => r.color === name)?.[0]
          setRole(existing ?? name, { meaning, color: name })
        }
      }

      if (Object.keys(roles).length === 0) problems.push(`${where}: no roles`)
      config.schemes[id] = { description: scheme?.description ?? config.schemes[id]?.description ?? id, roles }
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

/** Every tag valid in one scheme, with its meaning and color: the fixed roles, then the scheme's. */
export function schemeRoles(scheme: Scheme): Record<string, { meaning: string; color: ColorName }> {
  return { ...FIXED_ROLES, ...scheme.roles }
}

/** A plain-text legend of one scheme, for `/highlight`. */
export function describeScheme(config: Config, id: string): string {
  const scheme = config.schemes[id]
  if (!scheme) return `No scheme named "${id}".`
  const roles = Object.entries(schemeRoles(scheme))
  const width = Math.max(...roles.map(([name]) => name.length))
  const others = schemeIds(config).filter(other => other !== id)
  return [
    `Highlight scheme: ${id} (${scheme.description})`,
    ...roles.map(([name, r]) => `  ${name.padEnd(width)}  ${r.meaning} (${r.color})`),
    `  Compared things: ${SLOTS.join(', ')}, in the colors the reply leaves free (see its legend).`,
    `Density: ${config.density}.${others.length > 0 ? ` Other schemes: ${others.join(', ')}.` : ''}`,
  ].join('\n')
}
