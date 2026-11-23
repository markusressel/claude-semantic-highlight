#!/usr/bin/env python3
"""Checks the palette in src/palette.ts: contrast, color vision deficiency
(CVD) separation, and distance from the inline code color.

Moved here from the research scripts behind docs/RESEARCH.md (Appendix A).
It is not part of the mod: the engine loads only the modules hooks/hooks.json
names, and this file is not imported by them.

Usage:
  tools/palette-check.py                 report on the palette in src/palette.ts
  tools/palette-check.py --search blue --hues 200-270
                                         rank candidate values for one color
  tools/palette-check.py --set blue=#8FD0F0   report as if a value were changed
  tools/palette-check.py --palette PALETTE_NORMAL_VISION
                                         report on the palette for normal color vision

Methods (as in docs/RESEARCH.md, Appendix A):
- APCA 0.0.98G-4g, Lc reported as a magnitude; WCAG 2 contrast ratio.
- CVD: Machado, Oliveira & Fernandes (2009), severity 1.0, for protanopia,
  deuteranopia and tritanopia. Distance is OKLab x100 (dE_OK); the worst case
  across normal vision and the three simulations is reported. As a rough
  guide, below about 5 is hard to tell apart in small text, above 10 is clear.
"""
import argparse
import itertools
import math
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
BACKGROUNDS = ['#000000', '#1E1E1E', '#282C34']
BODY = '#D4D4D4'
# Claude Code's theme key `permission` in its dark theme: the color of inline
# code, in native markdown and in the paragraphs the mod draws.
INLINE_CODE = '#B1B9F9'


def s2l(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def l2s(c):
    c = max(0, min(1, c))
    v = 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055
    return round(v * 255)


def hx(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def tohex(rgb):
    return '#%02X%02X%02X' % rgb


def apca(txt, bg):
    def y(rgb):
        r, g, b = [(c / 255) ** 2.4 for c in rgb]
        v = 0.2126729 * r + 0.7151522 * g + 0.0721750 * b
        return v if v > 0.022 else v + (0.022 - v) ** 1.414

    yt, yb = y(txt), y(bg)
    if abs(yb - yt) < 0.0005:
        return 0
    if yb > yt:
        s = (yb ** 0.56 - yt ** 0.57) * 1.14
        o = 0 if s < 0.1 else s - 0.027
    else:
        s = (yb ** 0.65 - yt ** 0.62) * 1.14
        o = 0 if s > -0.1 else s + 0.027
    return abs(o * 100)


def wcag(a, b):
    lum = lambda rgb: 0.2126 * s2l(rgb[0]) + 0.7152 * s2l(rgb[1]) + 0.0722 * s2l(rgb[2])
    x, y = sorted([lum(a), lum(b)], reverse=True)
    return (x + 0.05) / (y + 0.05)


def lin2oklab(r, g, b):
    l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
    l, m, s = [math.copysign(abs(v) ** (1 / 3), v) for v in (l, m, s)]
    return (0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
            1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
            0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s)


def oklch2rgb(L, C, h):
    a, b = C * math.cos(math.radians(h)), C * math.sin(math.radians(h))
    l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
    r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
    g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
    bb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    return (l2s(r), l2s(g), l2s(bb)), all(-0.001 <= v <= 1.001 for v in (r, g, bb))


CVD = {
    'protan': [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    'deutan': [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
    'tritan': [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
}
MODES = [None, 'protan', 'deutan', 'tritan']


def oklab(rgb, mode=None):
    v = [s2l(c) for c in rgb]
    if mode:
        v = [max(0, min(1, sum(CVD[mode][i][j] * v[j] for j in range(3)))) for i in range(3)]
    return lin2oklab(*v)


def worst(a, b):
    """Worst-case dE_OK between two colors across normal vision and the simulations."""
    return min(100 * math.dist(oklab(a, m), oklab(b, m)) for m in MODES)


def read_palette(name='PALETTE'):
    """A palette from src/palette.ts: PALETTE, or PALETTE_NORMAL_VISION laid over it."""
    text = (ROOT / 'src' / 'palette.ts').read_text()

    def block(const):
        start = text.index(f'export const {const} = {{')
        part = text[start:text.index('} as const', start)]
        return {key: hx(value) for key, value in re.findall(r"(\w+): '(#[0-9A-Fa-f]{6})'", part)}

    palette = block('PALETTE')
    if name != 'PALETTE':
        palette.update(block(name))
    return palette


def report(pal):
    print('color    hex      ' + '  '.join(f'Lc/WCAG on {bg}' for bg in BACKGROUNDS) + '  dE code (worst)')
    for name, rgb in pal.items():
        cells = '  '.join(f'{apca(rgb, hx(bg)):5.1f} / {wcag(rgb, hx(bg)):4.1f}:1      ' for bg in BACKGROUNDS)
        print(f'{name:8} {tohex(rgb)}  {cells}{100 * math.dist(oklab(rgb), oklab(hx(INLINE_CODE))):5.1f} ({worst(rgb, hx(INLINE_CODE)):.1f})')
    print(f'\nbody {BODY}: Lc {apca(hx(BODY), hx("#1E1E1E")):.1f} on #1E1E1E; inline code {INLINE_CODE}')
    normal = lambda a, b: 100 * math.dist(oklab(a), oklab(b))
    print('\npairs by dE_OK under normal vision, lowest first (the five lowest):')
    pairs = sorted((normal(pal[a], pal[b]), a, b) for a, b in itertools.combinations(pal, 2))
    print('  ' + ' · '.join(f'{a}/{b} {d:.1f}' for d, a, b in pairs[:5]))
    print('\npairs by worst-case dE_OK, lowest first:')
    pairs = sorted((worst(pal[a], pal[b]), a, b) for a, b in itertools.combinations(pal, 2))
    print('  ' + ' · '.join(f'{a}/{b} {d:.1f}' for d, a, b in pairs))


def search(pal, name, hues=range(0, 360, 2)):
    """Candidates for one color: readable, far from inline code, and no worse
    than the current value against the other colors."""
    others = {n: c for n, c in pal.items() if n != name}
    current = min(worst(pal[name], c) for c in others.values())
    found = []
    for L in [x / 100 for x in range(72, 91)]:
        for C in [x / 1000 for x in range(70, 141, 5)]:
            for h in hues:
                rgb, in_gamut = oklch2rgb(L, C, h)
                if not in_gamut or apca(rgb, hx('#1E1E1E')) < 60:
                    continue
                code = worst(rgb, hx(INLINE_CODE))
                nearest = min(others, key=lambda n: worst(rgb, others[n]))
                found.append((min(code, worst(rgb, others[nearest])), code, worst(rgb, others[nearest]), nearest, rgb, L, C, h))
    found.sort(reverse=True)
    print(f'{name}: current worst-case dE to the other colors {current:.1f}, to inline code {worst(pal[name], hx(INLINE_CODE)):.1f}')
    print('score  code  nearest        hex      OKLCH             Lc #1E1E1E')
    for score, code, near, nearest, rgb, L, C, h in found[:15]:
        print(f'{score:5.1f} {code:5.1f} {near:5.1f} {nearest:7} {tohex(rgb)}  {L:.2f} {C:.3f} {h:3}  {apca(rgb, hx("#1E1E1E")):5.1f}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--palette', default='PALETTE', help='PALETTE (default) or PALETTE_NORMAL_VISION')
    parser.add_argument('--search', metavar='COLOR')
    parser.add_argument('--hues', metavar='FROM-TO', help='limit --search to OKLCH hues, e.g. 200-270')
    parser.add_argument('--set', action='append', default=[], metavar='COLOR=#RRGGBB')
    args = parser.parse_args()
    palette = read_palette(args.palette)
    for item in args.set:
        key, value = item.split('=')
        palette[key] = hx(value)
    if args.search:
        lo, hi = map(int, (args.hues or '0-358').split('-'))
        search(palette, args.search, range(lo, hi + 1, 2))
    else:
        report(palette)
