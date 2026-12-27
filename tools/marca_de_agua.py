"""Genera la marca de agua de css/monedas.css con signos de monedas del mundo.
Los signos se guardan como trazos: se ven igual aunque el teléfono no tenga la letra.
Uso: python3 marca_de_agua.py fuente.ttf ../www/css/monedas.css"""
import sys
from urllib.parse import quote
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

font = TTFont(sys.argv[1]); glyphs = font.getGlyphSet(); cmap = font.getBestCmap()
SIGNS = '$€£¥₹₩₽₺₪₫₱₦₴₡₲₸₵฿'
missing = [s for s in SIGNS if ord(s) not in cmap]
print('sin letra en la fuente:', missing)
signs = [s for s in SIGNS if s not in missing][:16]
SIZE, CELL, COLS = 34, 76, 4
k = SIZE / font['head'].unitsPerEm
out = []
for i, s in enumerate(signs):
    g = glyphs[cmap[ord(s)]]
    pen = SVGPathPen(glyphs, ntos=lambda v: str(round(v, 1)).removesuffix('.0'))
    # centrado en el origen, para poder girarlo
    g.draw(TransformPen(pen, (k, 0, 0, -k, -g.width * k / 2, SIZE * .36)))
    row, col = divmod(i, COLS)
    # filas corridas, sin pasarse del borde para que el mosaico no corte signos
    x = col * CELL + (28 if row % 2 else 48); y = row * CELL + 38
    out.append(f"<path transform='translate({x} {y}) rotate({(-18, 12, -8, 20, 6)[i % 5]})' d='{pen.getCommands()}'/>")
W, H = CELL * COLS, CELL * -(-len(signs) // COLS)
def uri(fill, op):
    svg = f"<svg xmlns='http://www.w3.org/2000/svg' width='{W}' height='{H}' fill='{fill}' fill-opacity='{op}'>{''.join(out)}</svg>"
    return 'url("data:image/svg+xml,' + quote(svg, safe=" ='/:(),.-") + '")'
open(sys.argv[2], 'w').write(
    '/* Generado por tools/marca_de_agua.py. No editar a mano. */\n'
    f"body{{background-image:{uri('#80858d', .1)}}}\n.hero{{background-image:{uri('#fff', .045)}}}\n")
print(''.join(signs), W, H)
