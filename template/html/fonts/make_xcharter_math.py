import sys
from fontTools.t1Lib import T1Font
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.boundsPen import BoundsPen
src, out, fam = sys.argv[1], sys.argv[2], sys.argv[3]
t1 = T1Font(src); t1.parse()
cs = t1["CharStrings"]; fi = t1.font.get("FontInfo", {})
order = [".notdef"]; cmap = {}; chars = {}; adv = {}
for name in cs.keys():
    u = None
    if name.startswith("u1D") and "." not in name: u = int(name[1:], 16)
    elif name.startswith("uni") and len(name) == 7: u = int(name[3:], 16)
    if u is None and name != ".notdef": continue
    g = cs[name]; bp = BoundsPen(None); g.draw(bp)
    w = int(round(g.width))
    if bp.bounds and name.startswith('u1D'): w = max(w, int(bp.bounds[2]) + 25)   # no MATH table: the italic overhang becomes advance width, otherwise superscripts and commas touch the letter
    pen = T2CharStringPen(w, None); g.draw(pen)
    chars[name] = pen.getCharString(); adv[name] = w
    if name != ".notdef": order.append(name); cmap[u] = name
if ".notdef" not in chars:
    p = T2CharStringPen(500, None); chars[".notdef"] = p.getCharString(); adv[".notdef"] = 500
fb = FontBuilder(1000, isTTF=False)
fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap)
fb.setupCFF(fam.replace(" ", ""), {"FullName": fam}, chars, {})
lsb = {}
for n in order:
    bp = BoundsPen(None); chars[n].draw(bp) if False else None
fb.setupHorizontalMetrics({n: (adv[n], 0) for n in order})
fb.setupHorizontalHeader(ascent=900, descent=-250)
fb.setupNameTable({"familyName": fam, "styleName": "Regular"})
fb.setupOS2(sTypoAscender=900, sTypoDescender=-250, usWinAscent=950, usWinDescent=300)
fb.setupPost()
fb.save(out)
print(len(order), "glyphs")
