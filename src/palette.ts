// The colors the model may name, and what the renderer draws for each.
//
// The model only ever sees the names. The values live here, so contrast and
// eye comfort stay under our control: soft, mid-saturation tones meant for a
// dark terminal background.

export const PALETTE = {
  red: '#e48a8a',
  orange: '#e8a87c',
  yellow: '#e6c97a',
  green: '#a3cf8e',
  teal: '#7fc4b8',
  blue: '#8fb0ea',
  purple: '#c19ee0',
  gray: '#9a9fb0',
} as const

export type ColorName = keyof typeof PALETTE

export const COLOR_NAMES = Object.keys(PALETTE) as ColorName[]

export function isColorName(name: string): name is ColorName {
  return Object.prototype.hasOwnProperty.call(PALETTE, name)
}
