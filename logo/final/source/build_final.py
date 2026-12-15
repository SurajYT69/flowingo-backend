"""Flowingo final logo masters (concept A1). Colour: Pop Candy violet symbol + ink wordmark."""
import os, sys
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
VIOLET, INK, WHITE, BG = "#6B4EFF", "#14121F", "#FFFFFF", "#F3EEFF"
H = 256

def svg(w, h, body, title="Flowingo"):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img">'
            f'<title>{title}</title>{body}</svg>\n')
def st(d, w, c): return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'

# ---- symbol (A1), optically centred on 256 ----
def symbol(c, sw=36):
    return (f'<g transform="translate(5,-8)">'
            + st("M120,214 V100 A50 50 0 0 1 170,50 H180", sw, c)
            + st("M66,130 C86,104 104,104 120,122 C136,140 154,140 174,112", sw, c) + '</g>')
# small-size cut: heavier strokes, shorter hook, deeper wave so the gap stays open at 16 px
def symbol_small(c):
    return ('<g transform="translate(4,-6)">'
            + st("M122,220 V106 A46 46 0 0 1 168,60", 48, c)
            + st("M58,134 C80,100 102,100 122,124 C142,148 162,148 186,112", 46, c) + '</g>')

# ---- wordmark ----
SW, GAP, B, X, A = 28, 16, 180, 80, 24
def wordmark(c, sw=SW):
    def f(x):  return st(f"M{x+24},{B} V{A+44} A40 40 0 0 1 {x+64},{A+4} H{x+72}", sw, c) + st(f"M{x},{X+26} C{x+10},{X+4} {x+18},{X+4} {x+24},{X+18} C{x+30},{X+32} {x+42},{X+32} {x+56},{X+6}", sw, c), 72
    def l(x):  return st(f"M{x},{A} V{B-22} A22 22 0 0 0 {x+22},{B}", sw, c), 22
    def o(x):  return f'<circle cx="{x+50}" cy="{(X+B)/2}" r="50" fill="none" stroke="{c}" stroke-width="{sw}"/>', 100
    def w(x):  return st(f"M{x},{X} L{x+28},{B} L{x+56},{X+34} L{x+84},{B} L{x+112},{X}", sw, c), 112
    def i(x):  return st(f"M{x},{X} V{B}", sw, c) + f'<circle cx="{x}" cy="{A+14}" r="{sw/2+2}" fill="{c}"/>', 0
    def n(x):  return st(f"M{x},{X} V{B} M{x},{X+46} A46 46 0 0 1 {x+92},{X+46} V{B}", sw, c), 92
    def g(x):  return f'<circle cx="{x+50}" cy="{(X+B)/2}" r="50" fill="none" stroke="{c}" stroke-width="{sw}"/>' + st(f"M{x+100},{X} V{B+22} A44 44 0 0 1 {x+56},{B+66} H{x+28}", sw, c), 100
    parts, x = [], SW
    for fn in (f, l, o, w, i, n, g, o):
        s, wd = fn(x); parts.append(s); x += wd + SW + GAP
    return "".join(parts), x - GAP + SW / 2

def write(name, w, h, body): open(f"{OUT}/{name}.svg", "w").write(svg(w, h, body))

def horizontal(sym_c, wm_c, sw=SW):
    wm, wmw = wordmark(wm_c, sw); s = 0.62
    return int(222 + wmw * s + 8), f'{symbol(sym_c)}<g transform="translate(222,{(H - H*s)/2 - 6}) scale({s})">{wm}</g>'
def stacked(sym_c, wm_c, sw=SW):
    wm, wmw = wordmark(wm_c, sw); s = 0.5; W = int(max(256, wmw * s) + 40)
    return W, 400, f'<g transform="translate({(W-256)/2},0)">{symbol(sym_c)}</g><g transform="translate({(W - wmw*s)/2},250) scale({s})">{wm}</g>'

write("flowingo-symbol", 256, 256, symbol(VIOLET))
write("flowingo-symbol-small", 256, 256, symbol_small(VIOLET))
wm, wmw = wordmark(INK); write("flowingo-wordmark", int(wmw), H, wm)
w, b = horizontal(VIOLET, INK); write("flowingo-horizontal", w, H, b)
# reversed: white, strokes thinned ~7 % against irradiation
w, b = horizontal(WHITE, WHITE, 26); write("flowingo-horizontal-reversed", w, H, b)
W, Hh, b = stacked(VIOLET, INK); write("flowingo-stacked", W, Hh, b)
# Instagram profile picture: white f on violet, inside the circular crop safe area
write("flowingo-instagram-avatar", 1080, 1080,
      f'<rect width="1080" height="1080" fill="{VIOLET}"/><g transform="translate(540,540) scale(2.6) translate(-128,-128)">{symbol(WHITE, 34)}</g>')
# Tiles for presentation mockups
write("flowingo-symbol-on-tile", 256, 256, symbol(WHITE, 34))
w, b = horizontal(VIOLET, WHITE, 26); write("flowingo-horizontal-on-dark", w, H, b)
print("ok")
