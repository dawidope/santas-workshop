"""
Builds src/fonts/bagel-fat-one-pl.woff2: the Polish letters Bagel Fat One does not have.

Bagel Fat One (our display face) has ó, but not ą ć ę ł ń ś ź ż or their capitals. Without them a browser mixes in
Jost for some letters and, worse, builds ć ń ś ź from Bagel's own c n s z plus a floating combining acute that lands
on the next letter ("Bądz élfem"). This script draws the 18 letters from the font's own parts:

  ć ń ś ź / Ć Ń Ś Ź   the base letter + the font's acute (acutecomb, acutecomb.case), placed as in á é ó / Á Ó
  ż / Ż               the base letter + one dot of the font's dieresis (uni0308, uni0308.case)
  ą ę / Ą Ę           the base letter + the font's cedilla, mirrored into an ogonek, at the right foot
  ł / Ł               the base letter + the font's hyphen, slimmed and tilted into the bar

Every glyph is a simple outline (no components). The result keeps the font's metrics and is served as one more
"Bagel Fat One" face with a unicode-range of just these letters (see src/styles/base.css).

Bagel Fat One is Copyright 2022 The Bagel Fat Project Authors and licensed under the SIL Open Font License 1.1, with no
Reserved Font Name; this derived font stays under the same license.

Run from the repo root: python scripts/make-bagel-pl.py   (needs fonttools and brotli)
Writes a preview next to the font when PREVIEW=path.svg is set.
"""
import math
import os

from fontTools import subset
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen, RecordingPen
from fontTools.pens.reverseContourPen import ReverseContourPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

SRC = 'node_modules/@fontsource/bagel-fat-one/files/bagel-fat-one-latin-400-normal.woff2'
OUT = 'src/fonts/bagel-fat-one-pl.woff2'

font = TTFont(SRC)
gs = font.getGlyphSet()
hmtx = font['hmtx']
glyf = font['glyf']


def outline(name):
    """The glyph's contours, components drawn out."""
    pen = DecomposingRecordingPen(gs)
    gs[name].draw(pen)
    return pen


def bounds_of(rec):
    pen = BoundsPen(None)
    rec.replay(pen)
    return pen.bounds


def contours(rec):
    """Splits a recording into one recording per contour."""
    out, cur = [], None
    for op, args in rec.value:
        if op == 'moveTo':
            cur = RecordingPen()
            out.append(cur)
        cur.value.append((op, args))
    return out


def center(b):
    return ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)


# Where the font itself puts an acute: its centre sits this far right of the base letter's centre (from á ó / Á Ó).
def acute_shift(base, mark, comp):
    return center(bounds_of(outline(comp)))[0] - center(bounds_of(outline(base)))[0]


LOWER_SHIFT = (acute_shift('a', 'acutecomb', 'aacute') + acute_shift('o', 'acutecomb', 'oacute')) / 2
UPPER_SHIFT = (acute_shift('A', 'acutecomb.case', 'Aacute') + acute_shift('O', 'acutecomb.case', 'Oacute')) / 2

# One dot of the dieresis, centred on x = 0, at the dieresis' own height.
def one_dot(name):
    dots = sorted(contours(outline(name)), key=lambda r: bounds_of(r)[0])
    dot = dots[0]
    cx = center(bounds_of(dot))[0]
    moved = RecordingPen()
    dot.replay(TransformPen(moved, (1, 0, 0, 1, -cx, 0)))
    return moved


DOT = one_dot('uni0308')
DOT_CASE = one_dot('uni0308.case')

# The ogonek: the cedilla mirrored left to right, its top-left corner at (0, 0). Mirroring flips the contour
# direction, so it is reversed back to match the letters it overlaps.
def make_ogonek():
    ced = outline('cedilla')
    x0, y0, x1, y1 = bounds_of(ced)
    mirrored = RecordingPen()
    ced.replay(TransformPen(ReverseContourPen(mirrored), (-1, 0, 0, 1, x1, -y1)))
    return mirrored


OGONEK = make_ogonek()
OG_W = bounds_of(OGONEK)[2]

# The bar of ł: the hyphen, slimmed, shortened and tilted, centred on (0, 0).
def make_bar(length, thick, angle):
    hy = outline('hyphen')
    x0, y0, x1, y1 = bounds_of(hy)
    sx, sy = length / (x1 - x0), thick / (y1 - y0)
    cx, cy = center((x0, y0, x1, y1))
    a = math.radians(angle)
    c, s = math.cos(a), math.sin(a)
    # translate to origin, scale, rotate
    m = (sx * c, sx * s, -sy * s, sy * c, 0, 0)
    out = RecordingPen()
    tmp = RecordingPen()
    hy.replay(TransformPen(tmp, (1, 0, 0, 1, -cx, -cy)))
    tmp.replay(TransformPen(out, m))
    return out


BAR = make_bar(360, 120, 28)
BAR_CASE = make_bar(400, 130, 28)


def build(name, base, parts):
    """parts: (recording, dx, dy). The base keeps its advance width."""
    pen = TTGlyphPen(None)
    outline(base).replay(pen)
    for rec, dx, dy in parts:
        rec.replay(TransformPen(pen, (1, 0, 0, 1, dx, dy)))
    g = pen.glyph()
    order = font.getGlyphOrder()
    if name not in order:
        font.setGlyphOrder(order + [name])
    glyf[name] = g
    g.recalcBounds(glyf)
    hmtx[name] = (hmtx[base][0], g.xMin)


def stem_right(base):
    """Where the ogonek hangs: from the right foot, as far in as its own width allows."""
    x0, y0, x1, y1 = bounds_of(outline(base))
    return x1


new = {}


def acute(name, ch, base, upper=False):
    mark = outline('acutecomb.case' if upper else 'acutecomb')
    bx = center(bounds_of(outline(base)))[0] + (UPPER_SHIFT if upper else LOWER_SHIFT)
    mx = center(bounds_of(mark))[0]
    build(name, base, [(mark, bx - mx, 0)])
    new[ch] = name


def dot(name, ch, base, upper=False):
    bx = center(bounds_of(outline(base)))[0]
    build(name, base, [(DOT_CASE if upper else DOT, bx, 0)])
    new[ch] = name


def ogonek(name, ch, base, inset, rise=34):
    # The hook's left edge sits `inset` units inside the letter's right edge, and its top rises into the letter.
    x1 = stem_right(base)
    build(name, base, [(OGONEK, x1 - inset, rise)])
    new[ch] = name


def lslash(name, ch, base, bar, stem_cx, y):
    build(name, base, [(bar, stem_cx, y)])
    new[ch] = name


acute('cacute', 'ć', 'c')
acute('nacute', 'ń', 'n')
acute('sacute', 'ś', 's')
acute('zacute', 'ź', 'z')
acute('Cacute', 'Ć', 'C', upper=True)
acute('Nacute', 'Ń', 'N', upper=True)
acute('Sacute', 'Ś', 'S', upper=True)
acute('Zacute', 'Ź', 'Z', upper=True)
dot('zdotaccent', 'ż', 'z')
dot('Zdotaccent', 'Ż', 'Z', upper=True)
ogonek('aogonek', 'ą', 'a', inset=OG_W * 0.62)
ogonek('eogonek', 'ę', 'e', inset=OG_W * 1.45)
ogonek('Aogonek', 'Ą', 'A', inset=OG_W * 0.70)
ogonek('Eogonek', 'Ę', 'E', inset=OG_W * 1.35)
l = bounds_of(outline('l'))
lslash('lslash', 'ł', 'l', BAR, center(l)[0], 400)
L = bounds_of(outline('L'))
lslash('Lslash', 'Ł', 'L', BAR_CASE, L[0] + 105, 380)

# Map the letters, then keep only them.
for table in font['cmap'].tables:
    if table.isUnicode():
        for ch, name in new.items():
            table.cmap[ord(ch)] = name

names = font['name']
for rec in list(names.names):
    if rec.nameID in (1, 3, 4, 6, 16, 17):
        names.removeNames(nameID=rec.nameID)
names.setName('Bagel Fat One PL', 1, 3, 1, 0x409)
names.setName('Regular', 2, 3, 1, 0x409)
names.setName('BagelFatOnePL-Regular', 3, 3, 1, 0x409)
names.setName('Bagel Fat One PL Regular', 4, 3, 1, 0x409)
names.setName('BagelFatOnePL-Regular', 6, 3, 1, 0x409)
names.setName('Polish letters added to Bagel Fat One from its own accents, cedilla and hyphen.', 10, 3, 1, 0x409)
names.setName('This Font Software is licensed under the SIL Open Font License, Version 1.1.', 13, 3, 1, 0x409)
names.setName('https://openfontlicense.org', 14, 3, 1, 0x409)

opts = subset.Options()
opts.layout_features = []
opts.name_IDs = ['*']
opts.name_languages = ['*']
opts.notdef_outline = True
opts.flavor = 'woff2'
sub = subset.Subsetter(opts)
sub.populate(unicodes=[ord(c) for c in new] + [0x20])
sub.subset(font)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
font.flavor = 'woff2'
font.save(OUT)
print('wrote', OUT, os.path.getsize(OUT), 'bytes,', len(new), 'letters:', ''.join(new))

preview = os.environ.get('PREVIEW')
if preview:
    from fontTools.pens.svgPathPen import SVGPathPen
    src = TTFont(SRC)
    sgs = src.getGlyphSet()
    out = TTFont(OUT)
    ogs = out.getGlyphSet()
    ocmap = out.getBestCmap()
    scmap = src.getBestCmap()
    words = ['Bądź', 'elfem', 'Mikołaja', 'Pokaż', 'ŁĄKA', 'Źle', 'ćma', 'ŚNIEG', 'się', 'Gęś', 'ŻĄDŁO', 'Ćwierć', 'zdążył', 'ĘĆŃ']
    svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="560" viewBox="0 0 1500 560" style="background:#F1F0EA">']
    x, y = 20, 110
    for w in words:
        adv_total = sum((out['hmtx'][ocmap[ord(c)]][0] if ord(c) in ocmap else src['hmtx'][scmap[ord(c)]][0]) for c in w)
        if x + adv_total * 0.09 > 1480:
            x, y = 20, y + 120
        for c in w:
            if ord(c) in ocmap:
                g, gset, adv = ocmap[ord(c)], ogs, out['hmtx'][ocmap[ord(c)]][0]
                fill = '#FF4A22'
            else:
                g, gset, adv = scmap[ord(c)], sgs, src['hmtx'][scmap[ord(c)]][0]
                fill = '#2A287B'
            p = SVGPathPen(gset)
            gset[g].draw(p)
            svg.append(f'<path transform="translate({x:.1f},{y}) scale(0.09,-0.09)" d="{p.getCommands()}" fill="{fill}"/>')
            x += adv * 0.09
        x += 40
    svg.append('</svg>')
    open(preview, 'w', encoding='utf-8').write('\n'.join(svg))
