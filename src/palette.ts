// The colors the model may name, and what the renderer draws for each.
//
// The model only ever sees the names. The values live here (and in the
// config's `palette`), so contrast stays under our control. Soft pastels for
// a dark background: each passes WCAG AAA (7:1) on #1E1E1E, APCA Lc 55-85.
// See docs/RESEARCH.md, "Proposed palette and theme values".

export const PALETTE = {
  red: '#FDA19E',
  orange: '#FDBA83',
  yellow: '#F0DF8C',
  green: '#A7E4A0',
  teal: '#88E0DC',
  blue: '#59C8E8', // not #9AC9FA: too close to inline code (#B1B9F9), see docs/DESIGN.md
  purple: '#D7B3F3',
  gray: '#ABABAB',
} as const

/**
 * The palette for normal color vision, used when the config's
 * `colorBlindSafe` is false. Blue, teal and purple are spread further apart,
 * and away from inline code (#B1B9F9), than the color blind safe palette can
 * afford: under color vision deficiency this purple collapses with red and
 * orange. Measured with tools/palette-check.py; see docs/DESIGN.md.
 */
export const PALETTE_NORMAL_VISION = {
  ...PALETTE,
  teal: '#5BF8FD',
  blue: '#04C4F0',
  purple: '#F598EF',
} as const

export type ColorName = keyof typeof PALETTE

export type Palette = Record<ColorName, string>

export const COLOR_NAMES = Object.keys(PALETTE) as ColorName[]

/** Colors always drawn bold as well, so they don't rest on hue alone (color vision deficiency). */
export const BOLD_COLORS: ReadonlySet<ColorName> = new Set(['red'])

export function isColorName(name: string): name is ColorName {
  return Object.prototype.hasOwnProperty.call(PALETTE, name)
}
