// Which color each tag of a reply draws in. Pure, like parse.ts.
//
// - The fixed roles (answer, risk, skip) and the active scheme's roles have
//   their own colors.
// - The slots a-d, for compared things, get the free colors the reply's other
//   tags leave over, in order: a the first, b the second. When too few are
//   left, a slot takes the color of the scheme role the reply used last, and
//   that role is drawn plain: telling the compared things apart matters more.
// - A role of another scheme, or a slot left without a color, is drawn as
//   plain text.
// - The palette's color names still draw in their color, so replies written
//   before role names keep their look.
// - Any other name is no tag: its braces stay as written.

import { type ColorName, isColorName } from './palette'
import { FENCE, type Resolve, SECTION_OPEN, withoutCodeSpans } from './parse'
import { type Config, FIXED_ROLES, FREE_COLORS, SLOTS, isReservedName, schemeRoles } from './schemes'

const NAME_IN_TAG = /\{([a-z]+)\|/g

export type Tags = {
  resolve: Resolve
  /** The active scheme's own roles the reply uses, in order: the ones its legend names. */
  roles: string[]
  /** The colors the slots the reply uses draw in: the renderer keeps them before the roles'. */
  slotColors: Set<ColorName>
  /** The scheme's roles drawn plain because a slot took their color. */
  evicted: string[]
  /** Names the reply uses as tags that are drawn plain: another scheme's roles, a slot without a color, an evicted role. */
  invalid: string[]
  /** Names in tag form that are no tag anywhere: left as written. */
  unknown: string[]
}

/** The tag names a text uses outside code, in order of first use. */
export function namesUsed(text: string): string[] {
  const names = new Set<string>()
  let fence: string | null = null
  for (const line of text.split('\n')) {
    if (fence !== null) {
      if (line.trim().startsWith(fence)) fence = null
      continue
    }
    const marker = FENCE.exec(line)
    if (marker) {
      fence = marker[1]!
      continue
    }
    const section = SECTION_OPEN.exec(line)
    if (section) names.add(section[1]!)
    for (const m of withoutCodeSpans(line).matchAll(NAME_IN_TAG)) names.add(m[1]!)
  }
  return [...names]
}

/** The tags of one reply under one scheme of the config. */
export function tagsFor(text: string, config: Config, schemeId: string): Tags {
  const scheme = config.schemes[schemeId] ?? config.schemes[config.defaultScheme]!
  const valid = schemeRoles(scheme)
  const isValid = (name: string) => Object.prototype.hasOwnProperty.call(valid, name)
  const known = new Set(Object.values(config.schemes).flatMap(s => Object.keys(s.roles)))
  const used = namesUsed(text)

  // The slots get colors first: the free colors the reply's other tags leave
  // over, then the colors of the scheme roles it used last. A role whose color
  // a slot took is drawn plain.
  const slots: readonly string[] = SLOTS
  const slotsUsed = slots.filter(name => used.includes(name))
  const taken = new Set<ColorName>()
  for (const name of used) {
    if (isValid(name)) taken.add(valid[name]!.color)
    else if (isColorName(name)) taken.add(name)
  }
  const free: ColorName[] = FREE_COLORS.filter(c => !taken.has(c))
  const yielding = used.filter(n => isValid(n) && !(n in FIXED_ROLES)).reverse()
  const evicted = new Set<string>()
  for (const name of yielding) {
    if (free.length >= slotsUsed.length) break
    const color = valid[name]!.color
    if (used.includes(color)) continue // also drawn by its color name
    evicted.add(name)
    free.push(color)
  }
  const slotColor = new Map(slotsUsed.map((name, i) => [name, free[i] ?? null]))

  const resolve: Resolve = name => {
    if (evicted.has(name)) return null
    if (isValid(name)) return valid[name]!.color
    if (isColorName(name)) return name
    if (slots.includes(name)) return slotColor.get(name) ?? free[slots.indexOf(name)] ?? null
    return known.has(name) || isReservedName(name) ? null : undefined
  }

  return {
    resolve,
    roles: used.filter(n => isValid(n) && !(n in FIXED_ROLES) && !evicted.has(n)),
    slotColors: new Set([...slotColor.values()].filter((c): c is ColorName => c !== null)),
    evicted: [...evicted],
    invalid: used.filter(n => resolve(n) === null),
    unknown: used.filter(n => resolve(n) === undefined),
  }
}
