"""Crankhaus premises, built from docs/measurements.json. Dimensions without a note there are inferred."""
import math
import random
from mathutils import Matrix, Vector, Euler
from kit import Kit, arc, arched, rect, TAU

FLOOR_P = .30  # raised display floor


def letters(k, text, x0, y0, height, depth, plane, face, shadow=None, slant=.24, gap=.10, mirror=False):
    """Slab capitals built from bars. An approximation of the sign, pending the owner's own artwork."""
    w, s = .74, .20  # unit letter width and stroke
    bars = {
        'C': [(0, s, 0, 1), (0, w, 0, s), (0, w, 1 - s, 1), (w - s, w, 1 - s * 1.75, 1), (w - s, w, 0, s * 1.5)],
        'R': [(.06, .06 + s, 0, 1), (0, w, 1 - s * .9, 1), (w - s, w, .46, 1), (0, w, .42, .42 + s * .85), (w - s * 1.3, w - s * .3, 0, .45), (0, .33, 0, s * .6), (w - .30, w + .06, 0, s * .6)],
        'A': [(.04, .04 + s, 0, .82), (w - s - .04, w - .04, 0, .82), (.15, w - .15, 1 - s, 1), (.04, w - .04, .36, .36 + s * .8), (-.04, .32, 0, s * .6), (w - .32, w + .04, 0, s * .6)],
        'N': [(.05, .05 + s, 0, 1), (w - s - .05, w - .05, 0, 1), (-.02, .33, 0, s * .6), (w - .33, w + .02, 1 - s * .6, 1), (-.02, .2, 1 - s * .6, 1)],
        'K': [(.05, .05 + s, 0, 1), (-.02, .33, 0, s * .6), (-.02, .33, 1 - s * .6, 1), (w - .34, w + .02, 0, s * .6), (w - .34, w + .02, 1 - s * .6, 1)],
        'H': [(.05, .05 + s, 0, 1), (w - s - .05, w - .05, 0, 1), (.05, w - .05, .42, .42 + s * .85), (-.02, .32, 0, s * .6), (w - .32, w + .02, 0, s * .6), (-.02, .32, 1 - s * .6, 1), (w - .32, w + .02, 1 - s * .6, 1)],
        'U': [(.05, .05 + s, .06, 1), (w - s - .05, w - .05, .06, 1), (.05, w - .05, 0, s), (-.02, .32, 1 - s * .6, 1), (w - .32, w + .02, 1 - s * .6, 1)],
        'S': [(0, w, 1 - s, 1), (0, s, .45, 1), (0, w, .40, .40 + s), (w - s, w, 0, .55), (0, w, 0, s), (w - s, w, 1 - s * 1.3, 1), (0, s, 0, s * 1.3)],
    }
    diagonals = {'N': [((.05, 1), (w - .05, 0), s * 1.05)], 'K': [((.18, .36), (w - .16, .95), s * .95), ((.30, .56), (w - .14, .05), s * .95)]}
    x = x0; passes = ([(shadow, height * .10, -height * .10, -depth * .6)] if shadow else []) + [(face, 0, 0, 0)]
    adv = height * (w + gap)
    for ch in text:
        for mat, dx, dy, dz in passes:
            def put(poly):
                pts = [((-1 if mirror else 1) * ((a + slant * b) * height) + x + dx, y0 + b * height + dy) for a, b in poly]
                k.plate(mat, pts, plane + dz, plane + dz + depth, back=False)
            for a0, a1, b0, b1 in bars[ch]: put(rect(a0, a1, b0, b1))
            for (ax, ay), (bx, by), t in diagonals.get(ch, []):
                put([(ax, ay), (bx, by), (bx + t, by), (ax + t, ay)] if ay > by else [(ax, ay), (ax + t, ay), (bx + t, by), (bx, by)])
        x += -adv if mirror else adv
    return x - x0


def rosette(k, mat, x, y, z, r, n=8):
    k.ball(mat, (x, y, z), r * .36, 12, 6)
    for i in range(n):
        a = TAU * i / n
        k.lathe(mat, [(r * .30 * math.cos(math.radians(t)), r * .22 * math.sin(math.radians(t))) for t in (0, 25, 50, 75, 90)], (x + math.cos(a) * r * .68, y + math.sin(a) * r * .68, z), 10, 'z')


def capital(k, mat, x, y, z, w, h):
    k.box(mat, x - w * .60, x + w * .60, y + h * .80, y + h, z - w * .60, z + w * .60)
    k.lathe(mat, [(w * .34, 0), (w * .40, h * .08), (w * .36, h * .16), (w * .42, h * .42), (w * .56, h * .80)], (x, y, z), 20)
    for sx in (-1, 1):
        for sz in (-1, 1):
            c = (x + sx * w * .52, y + h * .55, z + sz * w * .42)
            pts = [(c[0] + sx * 0 + math.cos(t) * r * sx, c[1] + math.sin(t) * r, c[2]) for t, r in [(i / 22 * TAU * 1.6, w * .25 * (1 - i / 26)) for i in range(23)]]
            k.tube(mat, pts, w * .052, 6)
        k.tube(mat, [(x + sx * w * .52, y + h * .55, z - w * .42), (x + sx * w * .52, y + h * .55, z + w * .42)], w * .16, 12)


def window(k, frame, x0, x1, y0, y1, z, t=.05, d=.06, mid=True, glass=True):
    for a, b, c, e in ((x0, x1, y0, y0 + t), (x0, x1, y1 - t, y1), (x0, x0 + t, y0 + t, y1 - t), (x1 - t, x1, y0 + t, y1 - t)): k.box(frame, a, b, c, e, z - d / 2, z + d / 2)
    if mid: k.box(frame, (x0 + x1) / 2 - t * .6, (x0 + x1) / 2 + t * .6, y0 + t, y1 - t, z - d / 2, z + d / 2)
    if glass: k.zone, was = 'glass', k.zone; k.box('glass', x0 + t, x1 - t, y0 + t, y1 - t, z - .003, z + .003, skip='lrudb'); k.zone = was


def facade(k):
    k.zone = 'exterior'; back = -.38
    # side bays with shop and upper windows
    for s, (a, b, w0, w1, wc, pier) in ((-1, (-5.58, -2.72, -5.16, -3.20, -4.16, (-5.58, -4.53))), (1, (2.72, 5.67, 3.15, 5.16, 4.19, (4.68, 5.67)))):
        k.plate('paint', rect(a, b, .60, 7.17), back, 0, [rect(w0, w1, .69, 3.04), arched(wc, .60, 4.27, 5.45)])
        tile_x = (a, b)
        k.box('tileblue', *tile_x, 0, .58, back, .012, skip='u'); k.box('tilered', *tile_x, .58, .655, back, .016); k.box('tilecream', *tile_x, .655, .75 if s > 0 else .72, -.02, .02)
        k.box('concrete', w0 - .05, w1 + .05, .655, .70, -.22, .05)
        # shopfront: transom of fluted glass above a single pane
        window(k, 'framewhite', w0, w1, .70, 2.60, -.13, .055, .07, mid=False); window(k, 'framewhite', w0, w1, 2.60, 3.04, -.13, .045, .07, mid=False, glass=False)
        n = 8
        for i in range(n):
            x = w0 + .05 + (w1 - w0 - .1) * i / n; k.box('brownpane' if i % 3 else 'blind', x + .006, x + (w1 - w0 - .1) / n - .006, 2.65, 3.0, -.14, -.125, skip='b')
        k.box('framewhite', w0 - .07, w0, .69, 3.04, -.10, .015); k.box('framewhite', w1, w1 + .07, .69, 3.04, -.10, .015); k.box('framewhite', w0 - .07, w1 + .07, 3.04, 3.10, -.10, .02)
        # upper arched window, hood moulding and rosettes
        upper_window(k, wc, -.16)
        k.mould('ochre', arc(wc, 5.42, .83, 180, 0, 30), [(-.055, 0), (-.05, .035), (-.02, .05), (0, .035), (.02, .05), (.05, .035), (.055, 0)], 0)
        for sx in (-1, 1): rosette(k, 'ochre', wc + sx * .83, 5.34, .02, .10)
        for vx in (wc - 1.04, wc + 1.0):
            k.box('dark', vx - .10, vx + .10, 6.11, 6.27, -.01, .004, skip='b')
            for i in range(4): k.box('paint', vx - .10, vx + .10, 6.125 + i * .038, 6.143 + i * .038, 0, .016)
        # window planter on scroll brackets
        k.plate('paint', [(wc - .74, 4.22), (wc - .66, 3.94), (wc + .66, 3.94), (wc + .74, 4.22)], .0, .30); k.box('paint', wc - .78, wc + .78, 4.20, 4.26, 0, .34); k.box('paint', wc - .64, wc + .64, 4.0, 4.15, .30, .312); k.box('soil', wc - .70, wc + .70, 4.255, 4.262, .03, .30)
        for bx in (wc - .52, wc + .52): k.plate('paint', [(0, 3.94), (.26, 3.94), (.27, 3.86), (.20, 3.82), (.12, 3.80), (.08, 3.70), (0, 3.68)], bx - .09, bx + .09, axis='x')
        plants(k, wc, 4.25, .16, 'grass' if s > 0 else 'succulent')
        # coping with half-round tiles, corner pier, cornice and dome
        c0, c1 = (pier[1], b) if s < 0 else (a, pier[0])
        k.box('paint', pier[0], pier[1], 7.17, 7.80, -1.0, 0); k.box('green', c0, c1, 7.17, 7.32, -.30, .10); k.box('green', c0, c1, 7.32, 7.36, -.30, .13)
        n = 8; step = (c1 - c0) / n
        for i in range(n):
            x = c0 + step * (i + .5)
            rows = [[(x + step * .5 * q * math.cos(t), y + step * .5 * q * math.sin(t), z) for t in [math.pi * j / 10 for j in range(11)]] for z, y, q in ((.15, 7.34, 1), (-.02, 7.60, .97), (-.22, 7.84, .94))]
            k.grid('green', rows[::-1]); k.add('green', rows[0] + [(x, 7.34, .15)], [(11, j, j + 1) for j in range(10)])
        k.plate('paint', [(.0, 7.17), (.05, 7.34), (-.22, 7.82), (-.50, 7.82), (-.50, 7.17)], c0, c1, axis='x')
        for y0, y1, o in ((7.80, 7.86, .05), (7.86, 8.00, .09), (8.00, 8.08, .15)): k.box('green', pier[0] - (o if s < 0 else 0), pier[1] + (o if s > 0 else o * .6), y0, y1, -1.0 - o, o)
        k.ball('crest', ((pier[0] + pier[1]) / 2, 8.08, -.50), .46, 28, 10, .72, True); rosette(k, 'ochre', (pier[0] + pier[1]) / 2 - .03 * s, 7.32, .02, .11)
    k.box('paint', 5.16, 5.67, .60, 3.04, 0, .03)
    # centre bay
    f = .20; par = [(-2.72, 7.82), (-2.30, 7.82), (-2.18, 7.90), (-2.12, 8.08), (-2.02, 8.22), (-1.88, 8.34), (-1.80, 8.52), (-1.50, 8.56)]
    crest_c, crest_r = 8.60, 1.50
    outline = [(-2.72, 0), (-2.0, 0), (-2.0, 2.36), (-1.66, 2.36)] + arc(0, .68, 2.36, 134.6, 45.4, 26) + [(1.66, 2.36), (2.0, 2.36), (2.0, 0), (2.72, 0)] + [(-x, y) for x, y in par] + [(1.44, 8.66)] + arc(0, crest_c, crest_r, 4, 176, 40)[1:-1] + [(-1.44, 8.66)] + par[::-1]
    k.plate('paint', outline, back, f, [arched(sx * .93, .78, 4.24, 5.55) for sx in (-1, 1)])
    for sx in (-1, 1):  # tiled plinths beside the entrance
        a, b = sorted((sx * 2.72, sx * 2.0)); k.box('tileblue', a, b, 0, .58, -.02, f + .012); k.box('tilered', a, b, .58, .655, -.02, f + .016); k.box('tilecream', a, b, .655, .75, -.02, f + .02)
    # recessed pair of windows behind the arcade
    k.plate('paint', rect(-1.80, 1.80, 4.16, 6.40), -.16, .03, [arched(sx * .93, .60, 4.31, 5.45) for sx in (-1, 1)])
    for sx in (-1, 1):
        upper_window(k, sx * .93, -.10)
        k.mould('ochre', arc(sx * .93, 5.55, .83, 180, 0, 28), [(-.05, 0), (-.045, .04), (.045, .04), (.05, 0)], f)
    k.mould('ochre', arc(0, 5.62, 1.93, 180, 0, 56), [(-.065, 0), (-.06, .05), (-.02, .07), (.02, .05), (.06, .06), (.065, 0)], f); k.box('ochre', -.06, .06, 7.50, 7.68, f, f + .09)
    for x in (-1.87, 0, 1.87):
        k.twist('greendark', (x, f + .035), .085, 4.40, 5.36, 4.5, 2, .20); k.lathe('greendark', [(.12, 0), (.12, .05), (.09, .08)], (x, 4.30, f + .035), 20)
        k.lathe('greendark', [(.085, 0), (.10, .03), (.085, .06), (.11, .12), (.14, .20)], (x, 5.36, f + .035), 20); k.box('greendark', x - .15, x + .15, 5.55, 5.63, f - .05, f + .18)
        for a in range(8): k.ball('greendark', (x + .115 * math.cos(a * TAU / 8), 5.50, f + .035 + .115 * math.sin(a * TAU / 8)), .032, 8, 4)
    # moulded ledge
    for y0, y1, o in ((3.86, 3.96, .06), (3.96, 4.05, .11), (4.05, 4.13, .15), (4.13, 4.24, .21)): k.box('paint', -2.0 - o * .3, 2.0 + o * .3, y0, y1, f - .02, f + o)
    # cartouche and tassels
    cx, cy = .0, 6.88
    k.lathe('ochre', [(.30, 0), (.30, .05), (.26, .09), (.21, .07)], (cx, cy, f), 32, 'z', squash=(.74, 1.28)); k.lathe('brick', [(.215, .06), (.001, .075)][::-1], (cx, cy, f), 28, 'z', squash=(.74, 1.28))
    for sx in (-1, 1):
        for y, r in ((cy + .36, .075), (cy - .38, .07)): k.tube('ochre', [(cx + sx * (.05 + r * math.cos(t) * (1 - t / 9)), y + r * math.sin(t) * (1 - t / 9), f + .05) for t in [i * .42 for i in range(14)]], .026, 8)
        k.tube('ochre', [(cx + sx * (.22 + .34 * t), 7.02 - .10 * math.sin(math.pi * t) + .04 * t, f + .03) for t in [i / 10 for i in range(11)]], .026, 8); k.lathe('ochre', [(.02, .30), (.045, .25), (.03, .22), (.055, .02), (.045, 0)][::-1], (cx + sx * .56, 6.72, f + .04), 12)
    k.ball('ochre', (cx, cy + .42, f + .04), .08, 12, 6)
    # parapet coping and sunburst crest
    cope = [(-.15, 0), (-.15, .05), (-.10, .05), (-.08, .10), (0, .10), (.02, .15), (.08, .15), (.08, -.40)]
    left = [(-2.86, 7.82)] + par[1:] + [(-1.42, 8.57)]
    k.mould('green', left, cope, f); k.mould('green', [(-x, y) for x, y in left][::-1], cope, f)
    k.mould('green', arc(0, crest_c, crest_r - .06, 178, 2, 56), [(-.19, 0), (-.19, .05), (-.12, .05), (-.10, .09), (-.03, .09), (-.01, .13), (.09, .13), (.09, -.36)], f)
    k.plate('crest', arc(0, crest_c, 1.26, 0, 180, 48), f, f + .015, back=False); k.plate('green', arc(0, crest_c, .42, 0, 180, 24), f + .015, f + .05, back=False)
    for i in range(11):
        a = math.radians(6 + 168 * i / 10); d = (math.cos(a), math.sin(a)); nrm = (-d[1], d[0]); r1 = 1.12 if i in (0, 10) else 1.16
        k.plate('green', [(d[0] * .50 - nrm[0] * .030, crest_c + d[1] * .50 - nrm[1] * .030), (d[0] * r1 - nrm[0] * .058, crest_c + d[1] * r1 - nrm[1] * .058), (d[0] * r1 + nrm[0] * .058, crest_c + d[1] * r1 + nrm[1] * .058), (d[0] * .50 + nrm[0] * .030, crest_c + d[1] * .50 + nrm[1] * .030)], f + .015, f + .035, back=False)
    for sx in (-1, 1): k.box('darksteel', sx * 2.48 - .05, sx * 2.48 + .05, 7.10, 7.20, f, f + .02)
    # green swag moulding, acanthus ornament and urn brackets
    swag = [(-2.72, 3.04), (-1.9, 3.04), (-1.4, 3.06), (-1.0, 3.14), (-.6, 3.30), (-.3, 3.40), (0, 3.44)]; swag += [(-x, y) for x, y in swag[::-1][1:]]
    k.mould('green', swag, [(-.035, 0), (-.03, .05), (.01, .07), (.035, .04), (.035, 0)], f)
    for sx in (-1, 1):
        for i in range(7):
            t = i / 6; k.ball('green', (sx * (.06 + .36 * t), 3.52 + .10 * math.sin(math.pi * (t * .9 + .1)), f + .05), .075 - .035 * t, 10, 6)
        k.tube('green', [(sx * (.42 - .05 * math.cos(t)), 3.46 + .05 * math.sin(t), f + .05) for t in [i * .5 for i in range(11)]], .02, 8)
        k.lathe('greendark', [(.02, 0), (.05, .05), (.035, .10), (.06, .16), (.045, .22), (.07, .28), (.10, .36), (.16, .44), (.13, .48), (.15, .60), (.19, .66), (.16, .67)], (sx * 1.90, 2.68, f + .10), 20); plants(k, sx * 1.90, 3.32, f + .12, 'weed')
    for i in range(5): k.ball('green', (0, 3.46 + i * .055, f + .06), .085 - i * .012, 12, 6)
    # entrance columns: plinth, barley column, Ionic capital
    for sx in (-1, 1):
        x = sx * 1.80; cz = -.12; k.box('greendark', x - .185, x + .185, 0, .42, cz - .19, cz + .19); k.box('greendark', x - .205, x + .205, .42, .47, cz - .21, cz + .21)
        k.lathe('greendark', [(.17, 0), (.17, .04), (.14, .07), (.155, .11), (.12, .15)], (x, .47, cz), 28); k.twist('greendark', (x, cz), .135, .60, 2.08, 4.6, 2, .24, 36, 70); capital(k, 'capital', x, 2.08, cz, .30, .29)
        k.box('paint', min(sx * 1.70, sx * 2.0), max(sx * 1.70, sx * 2.0), 0, 2.36, back, -.335)
    # parking strip and generic notices on the piers
    k.box('tilecream', -3.15, -2.76, .72, 1.56, 0, .014)
    for i in range(6):
        for j in range(13):
            if (i + j) % 2: k.box('tileblack', -3.15 + i * .065, -3.15 + (i + 1) * .065, .72 + j * .0646, .72 + (j + 1) * .0646, .014, .018)
    for x, y, w, h in ((-3.08, 1.64, .28, .52), (2.86, 1.62, .22, .36)): k.box('paper', x, x + w, y, y + h, 0, .012); k.box('binred', x + .01, x + w - .01, y + h - .12, y + h - .01, .012, .014)
    # parapets, roof and side wall behind the facade
    k.box('paint', -3.2, 5.67, 7.0, 8.85, -3.2, -2.95); k.box('green', -3.25, 5.70, 8.85, 8.98, -3.28, -2.88)
    for x in (-3.0, 5.35): k.box('paint', x - .24, x + .24, 7.0, 9.15, -3.35, -2.87); k.box('green', x - .32, x + .32, 9.15, 9.32, -3.43, -2.79); k.lathe('crest', [(.10, 0), (.07, .06)], (x, 9.32, -3.11), 16); k.ball('crest', (x, 9.60, -3.11), .25, 20, 12)
    k.box('galvanised', -5.5, 5.6, 6.95, 7.0, -12, -.4)
    z0, z1 = -9.0, 0
    k.plate('paint', rect(z0, z1, 0, 7.17), -5.58, -5.44, [rect(-3.55, -.95, .75, 2.45)], axis='x'); k.box('green', -5.66, -5.40, 7.17, 7.30, z0, -1.0)
    for a, b, c, e in ((-3.55, -.95, .75, .81), (-3.55, -.95, 2.39, 2.45), (-3.55, -3.49, .81, 2.39), (-1.01, -.95, .81, 2.39)): k.box('framewhite', -5.56, -5.48, c, e, a, b)
    k.zone = 'glass'; k.box('glass', -5.523, -5.517, .81, 2.39, -3.49, -1.01, skip='rudbf'); k.zone = 'exterior'
    for x, y0 in ((5.74, 0), (5.69, 3.2)): k.tube('framewhite', [(x, y0, .05), (x, 7.7, .05)], .035, 10)
    for zc in (.06, .13): k.tube('framewhite', [(-5.62, .0, zc - .02), (-5.62, 7.2, zc - .02)], .04, 10)


def upper_window(k, wc, z):
    half, sill, spring = .56, 4.31, 5.45
    k.mould('ochre', [(wc - half, sill)] + arc(wc, spring, half, 180, 0, 26) + [(wc + half, sill)], [(-.085, -.02), (-.08, .05), (-.03, .07), (0, .05), (.04, .05), (.04, -.02)], z)
    k.box('ochre', wc - half, wc + half, 5.36, 5.45, z - .02, z + .05); k.box('frameyellow', wc - half - .02, wc + half + .02, sill - .05, sill + .02, z - .04, z + .14)
    for a, b in ((wc - half + .06, wc - .01), (wc + .01, wc + half - .06)): window(k, 'frameyellow', a, b, sill + .02, 5.36, z, .055, .05, mid=False)
    r = half - .07; pts = arc(wc, spring, r, 0, 180, 24)
    k.add('fanlight', [(x, y, z + .01) for x, y in pts], [tuple(range(25))], uv=[((x - wc) / r / 2 + .5, (y - spring) / r) for x, y in pts])
    k.box('blind', wc - half, wc + half, sill, 5.45, z - .16, z - .13, skip='b')


def blades(k, mat, c, n, length, spread, width=.02, droop=.5, seed=1):
    r = random.Random(seed)
    for _ in range(n):
        a, tilt, l = r.uniform(0, TAU), r.uniform(.08, spread), length * r.uniform(.6, 1.1); d = Vector((math.cos(a), 0, math.sin(a))); side = Vector((-d.z, 0, d.x)) * width * r.uniform(.6, 1.2); rows = []
        for i in range(6):
            t = i / 5; p = Vector(c) + d * (l * math.sin(tilt) * t + l * droop * tilt * t * t * .6) + Vector((0, l * (math.cos(tilt) * t - droop * tilt * t * t * .75), 0)); w = side * max(.06, (1 - t) ** .6 * (.6 + t)); rows.append([tuple(p - w), tuple(p + w)])
        k.grid(mat, rows)


def plants(k, x, y, z, kind):
    r = random.Random(int((x + 9) * 100)); was = k.zone; k.zone = 'small'
    if kind == 'grass': blades(k, 'drygrass', (x - .45, y, z), 150, .62, .55, .004, .7, 4)
    if kind == 'weed': blades(k, 'leaf', (x, y, z), 26, .22, 1.1, .008, 1.2, 7)
    if kind == 'succulent':
        for _ in range(13):
            bx = x + r.uniform(-.55, .5); p = Vector((bx, y, z + r.uniform(-.08, .08))); pts = [tuple(p)]
            for i in range(5): p = p + Vector((r.uniform(-.045, .045), r.uniform(.05, .12), r.uniform(-.03, .03))); pts.append(tuple(p))
            k.tube('soil', pts, .007, 5)
            for i in range(9): a = i * 2.4; blades(k, 'leaf', (p.x + math.cos(a) * .02, p.y, p.z + math.sin(a) * .02), 1, .10, 1.3, .022, .4, i + int(bx * 50))
    k.zone = was


def flax(k, x, z, y=0, n=44, length=.75, mat='flax', seed=3, pot=True):
    was = k.zone; k.zone = 'small'
    blades(k, mat, (x, y + .30, z), n, length, 1.0, .013, .55, seed); k.zone = was
    if pot: k.box('dark', x - .30, x + .30, y, y + .34, z - .22, z + .22, skip='u'); k.box('soil', x - .29, x + .29, y + .29, y + .30, z - .21, z + .21)


def forecourt(k):
    k.zone = 'exterior'
    k.add('forecourt', [(-7.6, 0, 0), (6.0, 0, 0), (6.0, 0, 6.15), (-7.6, 0, 7.35)], [(0, 3, 2, 1)])
    k.box('forecourt', -2.0, 2.0, -.02, 0, -.40, 0, skip='lrdbf')
    # canopy: two-sided roof, ribs, beams, strip lights, posts and vent pipes
    x0, x1, z1 = -5.66, -.80, 5.78
    k.box('canopy', x0, x1, 3.58, 3.64, .02, z1); k.box('canopyunder', x0 + .05, x1 - .05, 3.50, 3.58, .02, z1 - .05, skip='u')
    k.box('canopy', x0 - .03, x1 + .03, 3.32, 3.66, z1, z1 + .05); k.box('canopy', x1, x1 + .05, 3.32, 3.66, .05, z1 + .05); k.box('canopy', x0 - .05, x0, 3.50, 3.64, .05, z1 + .05); [k.tube('canopy', [(x0 - .06, 3.665, .12 + i * .19), (x1 + .04, 3.665, .12 + i * .19)], .036, 8) for i in range(30)]; k.box('canopy', x0 - .05, x1 + .07, 3.655, 3.685, .05, z1 + .07)
    for i in range(14): k.box('canopy', x0, x1, 3.66, 3.70, .25 + i * .40, .30 + i * .40)
    for z in (1.0, 2.55, 4.10, 5.40): k.box('timber' if z < 5 else 'canopyunder', x0 + .05, x1 - .05, 3.34, 3.50, z - .04, z + .04)
    for x in (-5.2, -3.95, -2.7, -1.45): k.box('canopyunder', x - .03, x + .03, 3.42, 3.50, .05, z1 - .05)
    for z in (1.75, 3.3):
        for x in (-4.4, -2.1): k.box('tubewhite', x - .62, x + .62, 3.385, 3.42, z - .04, z + .04); k.tube('tubewhite', [(x - .58, 3.365, z), (x + .58, 3.365, z)], .019, 10)
    for px, pz in ((-.80, 4.35), (-5.50, 5.15)):
        k.lathe('postgreen', [(.17, 0), (.17, .10), (.135, .16), (.115, .22), (.115, 3.34)], (px, 0, pz), 24); k.lathe('postgreen', [(.115, 0), (.17, .10)], (px, 3.26, pz), 24)
        for i, (dx, top) in enumerate(((.17, 4.95), (.26, 5.10), (.34, 3.3))): k.tube('postgreen', [(px + dx, .05, pz + .04), (px + dx, 3.2, pz + .04)] + ([(px + dx + .10, 3.45, pz + .10), (px + dx + .12, 3.75, pz + .20), (px + dx + .10, top, pz + .22)] if top > 4 else []), .032, 10)
        for dx, top in ((.27, 4.95), (.36, 5.10)): k.tube('postgreen', [(px + dx - .12, top, pz + .22), (px + dx + .12, top, pz + .22)], .035, 10)
    # red timber bench and planter with the sign on its street face
    bx0, bx1, bz0, bz1 = -4.90, -1.05, 2.35, 4.0
    for z0, z1_ in ((bz0, bz0 + .50), (bz1 - .50, bz1)):
        for i in range(4): k.box('redwood', bx0, bx1, .42, .455, z0 + i * .127, z0 + i * .127 + .115)
    for x0_, x1_ in ((bx0, bx0 + .5), (bx1 - .5, bx1)):
        for i in range(4): k.box('redwood', x0_ + i * .127, x0_ + i * .127 + .115, .42, .455, bz0 + .51, bz1 - .51)
    for i in range(3): k.box('redwood', bx0 + .02, bx1 - .02, .03 + i * .13, .15 + i * .13, bz1 - .05, bz1 - .02); k.box('redwood', bx0 + .02, bx1 - .02, .03 + i * .13, .15 + i * .13, bz0 + .02, bz0 + .05); k.box('redwood', bx1 - .05, bx1 - .02, .03 + i * .13, .15 + i * .13, bz0 + .05, bz1 - .05); k.box('redwood', bx0 + .02, bx0 + .05, .03 + i * .13, .15 + i * .13, bz0 + .05, bz1 - .05)
    k.box('soil', bx0 + .52, bx1 - .52, .0, .34, bz0 + .52, bz1 - .52)
    k.zone = 'small'; letters(k, 'CRANKHAUS', -3.95, .10, .26, .012, bz1 - .02, 'letters'); k.zone = 'exterior'
    for x in (-4.1, -3.2, -2.3, -1.75): flax(k, x, 3.18, .05, 34, .55, 'flax', int(-x * 9), False)
    # right-hand side: planters, table and barbecue, stool, cafe table
    for i, x in enumerate((3.45, 4.15, 4.85)): flax(k, x, .52, 0, 46, .72, 'flax', 20 + i)
    flax(k, -2.70, .62, 0, 46, .70, 'flax', 31)
    k.box('stainless', 4.45, 5.25, .80, .835, .90, 2.75)
    for x in (4.50, 5.20):
        for z in (.96, 2.69): k.tube('steel', [(x, 0, z), (x, .80, z)], .018, 8)
    k.box('steel', 4.50, 5.20, .24, .26, .96, 2.69)
    k.lathe('dark', [(.10, 0), (.30, .08), (.33, .16)], (4.86, .86, 1.35), 24, squash=(1, .78)); k.ball('pot', (4.86, 1.02, 1.35), .33, 24, 8, .62, True); k.tube('dark', [(4.70, 1.12, 1.64), (4.86, 1.14, 1.68), (5.02, 1.12, 1.64)], .012, 8); k.lathe('pot', [(.14, 0), (.16, .03), (.16, .30), (.12, .38), (.04, .42), (.04, .47)], (4.85, .02, 2.1), 20)
    k.lathe('stainless', [(.11, 0), (.15, .06), (.16, .06)], (4.75, .835, 1.95), 20); k.box('yellow', 4.78, 5.05, .835, .85, 2.2, 2.45)
    for i in range(6): k.soft('mint', 4.62, 5.02, .435, .455, 3.36 + i * .062, 3.405 + i * .062, .008)
    for x in (4.63, 5.01): k.box('mint', x - .012, x + .012, .42, .44, 3.35, 3.74); [k.tube('mint', [(x, .43, z), (x + (.03 if x > 4.8 else -.03), 0, z + (.03 if z > 3.5 else -.03))], .012, 8) for z in (3.37, 3.72)]
    for x, z in ((-1.35, 1.55), (5.35, 3.95)): k.lathe('darksteel', [(0, .72), (.29, .72), (.30, .735), (.29, .745), (0, .745)], (x, 0, z), 32); k.tube('darksteel', [(x, .02, z), (x, .72, z)], .022, 10); k.lathe('darksteel', [(.20, 0), (.19, .02), (.03, .03)], (x, 0, z), 24)
    # bicycle racks
    for x in (-4.4, -3.2, -2.0, -.8): k.tube('dark', [(x, .0, 5.05), (x, .62, 5.12), (x + .08, .66, 5.3), (x + .10, .66, 5.9), (x + .05, .60, 6.1), (x + .05, 0, 6.15)], .020, 8)
    # party wall on the right and lane on the left
    k.plate('partywall', [(0, 0), (6.45, 0), (6.45, 8.9), (3.3, 8.9), (3.0, 8.2), (1.6, 7.9), (.6, 7.4), (0, 7.4)], 5.85, 6.15, axis='x')
    k.box('green', 5.80, 6.25, 8.9, 9.04, 3.3, 6.5); k.box('partywall', 5.80, 6.28, 8.0, 9.5, 2.85, 3.35); k.box('green', 5.72, 6.36, 9.5, 9.66, 2.77, 3.43); k.ball('crest', (6.04, 9.94, 3.1), .25, 20, 12)
    for i in range(7): k.tube('green', [(5.78, 9.08, 3.65 + i * .41), (6.28, 9.12, 3.65 + i * .41)], .15, 10)
    for y in (3.35, 3.48): k.tube('framewhite', [(5.83, y, .1), (5.83, y + .12, 3.0), (5.83, y + .05, 6.3)], .018, 6)
    k.tube('dark', [(5.82, 3.0 + .22 * math.sin(t), 5.1 + .22 * math.cos(t)) for t in [i * TAU / 20 for i in range(21)]], .02, 6)
    k.box('concrete', -7.75, -7.45, -.13, .012, -14, 7.4); k.box('concrete', -7.45, -5.58, -.05, .004, -14, 0, skip='d')
    k.zone = 'context'
    k.box('terracebrick', 6.15, 14, 0, 8.6, -6, 6.4); k.box('tileblack', 6.5, 9.4, .3, 2.6, 6.4, 6.43); k.box('canopy', 6.2, 14, 3.1, 3.35, 6.4, 9.3); k.box('terrace', 6.2, 14, 3.35, 3.95, 9.2, 9.3)
    for x in (7.2, 9.0, 10.8): k.plate('terrace', arched(x, .5, 4.6, 5.7), 6.4, 6.46)
    k.box('pavers', -13.2, -7.75, -.13, -.11, -24, 7.4, skip='lrdbf'); k.box('concrete', -13.5, -5.6, -.12, -.09, 7.35, 8.4, skip='d')
    k.box('bluestone', -7.6, 22, -.06, -.004, 6.0, 10.6, skip='db'); k.box('concrete', -7.6, 22, -.16, -.002, 10.6, 10.78); k.box('bluestone', -40, -13.2, -.06, -.004, 7.4, 10.6, skip='d')
    k.box('asphalt', -60, 60, -.18, -.15, 8.2, 19.5, skip='lrdbf'); k.box('concrete', -60, 60, -.16, .0, 19.5, 19.7); k.box('bluestone', -60, 60, -.05, 0, 19.7, 23, skip='d')
    for i in range(9): k.box('paper', -24 + i * 6, -21.5 + i * 6, -.149, -.147, 14.9, 15.02, skip='lrdbf')
    k.zone = 'small'
    for i in range(34):
        for j in range(7): k.lathe('letters', [(.016, 0), (.012, .005), (0, .005)], (-6.55 + j * .10, -.004, 7.35 + i * .085), 6)
    k.zone = 'context'
    k.plate('brickpaint', rect(-24, 7.0, -.1, 7.4), -13.4, -13.2, [rect(-3.2, -2.4, 1.6, 2.9), rect(2.4, 3.2, 1.6, 2.9), rect(-6.2, -5.2, -.1, 2.1)], axis='x'); k.box('dark', -13.5, -13.38, -.1, 3, -7, 4); k.box('terrace', -24, -13.4, 0, 7.4, -24, 7.0); k.box('terrace', -13.5, -13.1, 7.3, 7.45, -24, 7.05)
    k.box('brick', -5.6, 5, 0, 6.4, -26, -13); k.box('brick', -5.62, -5.45, 0, 5.2, -13, -9.0); k.box('terrace', -13.2, -5.6, 0, 8, -30, -26)
    terrace(k)


def terrace(k):
    """Generic two-storey terrace opposite. No real shopfront, mural or sign is reproduced."""
    r = random.Random(5); tones = ['terrace', 'terracebrick', 'brickpaint', 'terrace', 'terracebrick']; x = -46
    while x < 46:
        w = r.uniform(5, 7.5); h = r.uniform(7.2, 9.2) if abs(x + 3) > 11 else r.uniform(6.0, 6.5); m = r.choice(tones); k.box(m, x, x + w - .05, 0, h, 23, 31); k.box('terrace', x, x + w - .05, h, h + .35, 22.85, 23.4); k.box('canopy', x, x + w - .05, 3.05, 3.3, 20.2, 23)
        k.box('tileblack', x + .4, x + w * .62, .55, 2.7, 22.95, 23.02); k.box(r.choice(['muralblue', 'muralochre', 'greendark', 'terrace', 'tileblue']), x + .1, x + w - .15, .0, .55, 22.94, 23.03); k.box('timber', x + w * .68, x + w * .9, 0, 2.3, 22.95, 23.02)
        for i in range(2): cx = x + w * (.28 + .42 * i); k.plate('dark', arched(cx, .5, 4.3, 5.6, 8) if r.random() < .5 else rect(cx - .5, cx + .5, 4.3, 6.1), 22.9, 23.02); k.box('framewhite', cx - .6, cx + .6, 4.15, 4.3, 22.8, 23.0)
        x += w
    for tx, tz, s in ((15.5, 9.8, 1.0), (21.5, 9.9, 1.15), (-18, 21, .9), (10.5, 21.3, .75), (-26, -22, 1.5), (-9, -34, 1.8), (28, 10, 1.1)): tree(k, tx, tz, s, int(tx * 10))


def tree(k, x, z, s, seed):
    r = random.Random(seed); k.tube('soil', [(x, 0, z), (x + .1, 2.2 * s, z), (x - .1, 4.4 * s, z + .1)], lambda t: .20 * s * (1 - .5 * t), 10)
    for i in range(7): a = i * .9; k.tube('soil', [(x, (2.2 + i * .25) * s, z), (x + math.cos(a) * 1.5 * s, (3.8 + i * .3) * s, z + math.sin(a) * 1.5 * s)], .05 * s, 6)
    was = k.zone; k.zone = 'foliage'
    for _ in range(2600):
        u, v, q = r.uniform(-1, 1), r.uniform(0, TAU), r.random() ** .4; e = math.sqrt(1 - u * u); lump = 1 + .25 * math.sin(v * 3 + u * 4)
        p = Vector((x + e * math.cos(v) * 2.3 * s * q * lump, (5.1 + u * 1.9 * q * lump) * s, z + e * math.sin(v) * 2.3 * s * q * lump)); d = Vector((r.uniform(-1, 1), r.uniform(-.6, .6), r.uniform(-1, 1))).normalized() * .19 * s; w = d.cross(Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1)))).normalized() * .10 * s
        k.add('leaf', [tuple(p - d), tuple(p + w), tuple(p + d), tuple(p - w)], [(0, 1, 2, 3)])
    k.zone = was


def shell(k):
    # A dark jacket around the room, so that hairline joints show darkness and not sky.
    k.zone = 'small'; k.box('void', -5.9, 5.9, 3.13, 3.16, -6.9, -.45); k.box('void', -5.9, 5.9, -.2, 3.16, -6.95, -6.9); k.box('void', 5.75, 5.78, -.2, 3.16, -6.9, -.45); k.box('void', -5.9, 5.9, -.06, -.04, -6.9, -.45)
    k.zone = 'interior'; L, R, B, F, H = -5.15, 5.32, -6.45, -.38, 3.06
    k.add('floor', [(-5.5, 0, B), (5.4, 0, B), (5.4, 0, F), (-5.5, 0, F)], [(0, 3, 2, 1)])
    k.box('ceiling', -5.5, 5.4, H, H + .05, B - .1, F, skip='lrubf')
    # recessed track and downlights
    for a, b, c, d in ((-1.60, 1.50, -5.35, -5.32), (-1.60, 1.50, -1.75, -1.72), (-1.60, -1.57, -5.35, -1.72), (1.47, 1.50, -5.35, -1.72), (-5.0, -2.5, -3.9, -3.87)): k.box('dark', a, b, H - .004, H + .002, c, d)
    for x, z in ((3.1, -1.2), (4.4, -1.2), (3.1, -2.9), (4.4, -2.9), (3.9, -5.2)): k.lathe('framewhite', [(.065, 0), (.055, -.012), (.045, 0)][::-1], (x, H, z), 20)
    # beams
    k.box('white', -2.35, -1.95, 2.78, H, B, F); k.box('white', 1.98, 2.35, 2.82, H, -4.0, F); k.box('white', -2.35, 5.4, 2.82, H, -.62, F)
    k.box('white', 1.98, R, 2.36, H, -4.35, -4.05); k.box('white', 2.10, R - .03, 2.42, 2.58, -4.05, -4.01); k.box('white', .95, 1.2, 2.70, H, B, B + 1.15)
    # back wall
    k.box('brick', L, -1.71, 0, H, B - .12, B, skip='b'); k.box('creamwall', -1.71, 1.38, 0, H, B - .12, B + .02, skip='b'); k.box('brick', 1.38, 2.0, 0, 2.68, B - .12, B, skip='b'); k.box('white', 1.38, 2.0, 2.68, H, B - .12, B + .01, skip='b')
    k.box('tileblue', -2.42, -1.76, 0, .90, B, B + .014); k.box('tilered', -2.42, -1.76, .90, .975, B, B + .016); k.box('tilecream', -2.42, -1.76, .975, 1.05, B, B + .018); k.tube('dark', [(-1.75, 2.88, B + .03), (0, 2.86, B + .03), (1.36, 2.88, B + .03)], .006, 5)
    # left wall: brick at the back, shopfront window toward the street
    k.box('brick', L - .12, L, 0, H, B, -3.75, skip='l'); k.box('brick', L - .12, L, 0, .75, -3.75, F, skip='l'); k.box('white', L - .30, L - .06, 2.45, H, -3.75, F); k.box('brick', -5.44, L + .02, 0, H, -.95, F); k.box('timber', -5.46, L + .04, .72, .765, -3.60, -.95); k.box('brick', -5.44, L, .75, 2.46, -3.75, -3.55)
    k.box('standblue', L, L + .08, 0, H, -4.30, -4.22)
    # inside face of the street wall, peeling
    holes = [rect(-5.16, -3.20, .69, 3.04), [(-2.0, .001), (2.0, .001), (2.0, 2.70), (-2.0, 2.70)], rect(3.15, 5.16, .69, 3.04)]
    k.plate('plaster', rect(-5.5, 5.4, 0, H), F - .03, F, holes[:1] + holes[2:] + [[(-2.0, .0005), (2.0, .0005), (2.0, 2.70), (-2.0, 2.70)]], back=True)
    for y0, y1, m in ((0, .62, 'tileblue'), (.62, .69, 'tilecream'), (.69, .76, 'tilered')): k.box(m, 2.06, 5.30, y0, y1 if m != 'tilered' else .69 + .001, F - .05, F - .03)
    for y0, y1, m in ((.69, .76, 'tilered'), (.76, .83, 'tilecream'), (.83, .90, 'tilered')): k.box(m, 2.06, 3.08, y0, y1, F - .05, F - .03)
    k.box('timber', 3.05, 5.26, .69, .72, F - .20, -.14); k.box('timber', -5.2, -3.1, .69, .72, F - .20, -.14)
    for i, (x, r_, m) in enumerate(((-2.85, .022, 'galvanised'), (-2.72, .028, 'framewhite'), (-2.60, .022, 'framewhite'), (-2.48, .012, 'brass'))): k.tube(m, [(x, 0, F - .07), (x, H, F - .07)], r_, 8)
    # roller door, guides and chain
    k.lathe('shutter', [(.02, 0), (.20, 0), (.20, 3.9), (.02, 3.9)], (-1.95, 2.72, -.66), 36, 'x'); k.lathe('dark', [(0, -.012), (.215, -.012), (.215, 0)], (1.95, 2.72, -.66), 28, 'x'); k.lathe('dark', [(.215, 0), (.215, .012), (0, .012)][::-1], (-1.96, 2.72, -.66), 28, 'x')
    k.box('shutter', -1.72, 1.72, 2.42, 2.66, -.475, -.455); k.box('darksteel', -1.72, 1.72, 2.39, 2.43, -.49, -.44)
    for sx in (-1, 1): a, b = sorted((sx * 1.70, sx * 1.80)); k.box('darksteel', a, b, 0, 2.70, -.50, -.42); a, b = sorted((sx * 1.80, sx * 2.0)); k.box('framewhite', a, b, 0, 2.70, -.46, -.41); k.box('darksteel', sx * 1.96 - .02, sx * 1.96 + .02, 2.45, 2.95, -.75, -.41)
    k.zone = 'small'
    for x in (1.86, 1.92):
        for i in range(62): y = 2.70 - i * .030; k.tube('steel', [(x + math.cos(t) * (.007 if i % 2 else .0035), y + math.sin(t) * .014, -.60 + math.cos(t) * (.0035 if i % 2 else .007)) for t in [j * TAU / 6 for j in range(7)]], .0022, 4)
    k.zone = 'interior'
    # wall between the centre and the raised display, pillar with tiled base
    k.box('white', 1.98, 2.50, FLOOR_P, H, B, -4.35, skip='d'); k.box('white', 1.98, 2.50, 0, FLOOR_P, B, -4.35, skip='d'); k.box('white', 1.98, 2.52, 1.06, H, -4.35, -3.95)
    for y0, y1, m, o in ((0, .70, 'tileblue', .012), (.70, .78, 'tilecream', .016), (.78, .86, 'tilered', .016), (.86, .98, 'tilecream', .016), (.98, 1.06, 'tileblack', .02)): k.box(m, 1.98 - o, 2.52 + o, y0, y1, -4.35, -3.95 + o)
    k.box('tileblue', 1.966, 1.98, 0, .70, B, -4.35); k.box('tilered', 1.964, 1.98, .70, .78, B, -4.35)
    # raised display
    k.box('boards', 2.50, R, FLOOR_P - .045, FLOOR_P, -6.30, -4.02); k.box('white', 2.52, R, 0, FLOOR_P - .045, -4.06, -4.04, skip='b'); k.box('white', 2.50, 4.45, FLOOR_P, H, -6.37, -6.25, skip='b'); k.box('white', 4.45, 5.10, 2.28, H, -6.37, -6.25, skip='b'); k.box('yellowwall', 5.10, R, FLOOR_P, H, -6.37, -6.25, skip='b')
    k.box('dark', 4.40, 5.15, FLOOR_P, 2.32, -6.40, -6.37); [k.box('framewhite', a, b, FLOOR_P, 2.34, -6.26, -6.235) for a, b in ((4.39, 4.46), (5.09, 5.16))]; k.box('framewhite', 4.46, 5.09, 2.27, 2.34, -6.26, -6.235); k.box('framewhite', 4.45, 5.10, FLOOR_P, 2.28, -6.345, -6.31); k.box('darksteel', 4.52, 4.56, 1.25, 1.33, -6.31, -6.27)  # closed door: the stockroom is private
    k.box('paper', 4.66, 4.90, 1.55, 1.64, -6.31, -6.306)
    x = 2.50
    for a, b, c, e, t in ((-5.70, -4.78, 1.36, 1.44, .09), (-5.66, -4.82, 2.95, 3.04, .05), (-5.68, -5.50, 1.44, 2.95, .05), (-4.98, -4.80, 1.44, 2.95, .05)): k.box('framewhite', x, x + t, c, e, a, b)
    k.box('obscure', x, x + .01, 1.46, 2.95, -5.50, -4.98); k.box('framewhite', x, x + .035, 2.16, 2.23, -5.50, -4.98); [k.box('framewhite', x, x + .032, 1.44, 2.95, a, a + .035) for a in (-5.50, -5.015)]; k.tube('framewhite', [(2.52, 1.30, -6.2), (2.52, 1.30, -4.4)], .014, 6)
    # party wall, dado moulding and duct
    k.box('yellowwall', R, R + .12, 0, H, -6.37, F, skip='r'); k.box('white', R - .012, R, .80, 1.0, -4.05, F); k.box('white', R - .02, R, 1.0, 1.015, -6.2, F); k.box('yellowwall', R - .22, R, 2.90, H, -2.10, -1.0)
    rugs(k)


def rugs(k):
    for mat, x0, x1, z0, z1, y in (('ruggrey', -1.78, 1.25, -5.62, -2.45, .0), ('rugred', 2.68, 5.16, -6.06, -4.40, FLOOR_P)):
        r = random.Random(3); n = 24; rows = [[(x0 + (x1 - x0) * i / n + (r.uniform(-.004, .004) if 0 < i < n else 0), y + .009 + .002 * math.sin(i * 1.3) * math.sin(j * .9), z0 + (z1 - z0) * j / n) for i in range(n + 1)] for j in range(n + 1)]
        uv = [(i / n, 1 - j / n) for j in range(n + 1) for i in range(n + 1)]; k.grid(mat, rows, uv=uv)
        for a, b, c, d in ((x0, x1, z0 - .002, z0), (x0, x1, z1, z1 + .002), (x0 - .002, x0, z0, z1), (x1, x1 + .002, z0, z1)): k.box('drygrass' if mat == 'ruggrey' else 'rubber', a, b, y, y + .009, c, d)


def counter(k):
    k.zone = 'interior'; face, zb, zf, t = -2.32, -3.18, -.69, .19; L_, H_, j = .39, .19, .010
    # special units read from the rectified CH-39 elevation: (course, z centre, kind)
    special = {(4, -2.64): 'glass', (4, -1.86): 'glass', (3, -2.85): 'glass', (3, -1.26): 'glass', (2, -2.84): 'glass'}
    planters = [(4, -2.98), (4, -2.45), (3, -1.52)]; hollow = [(3, -1.98), (2, -2.15)]
    for row in range(5):
        y = row * (H_ + j); z = zb + (.2 if row % 2 else 0); cells = []
        if row % 2: cells.append((zb, zb + .19))
        while z < zf - .05: cells.append((z, min(z + L_, zf))); z += L_ + j
        for a, b in cells:
            kind = next((v for (r_, zc), v in special.items() if r_ == row and a <= zc <= b), None); hol = any(r_ == row and a <= zc <= b for r_, zc in hollow)
            if kind == 'glass':
                zc = next(zc for (r_, zc) in special if r_ == row and a <= zc <= b); g0, g1 = max(a, zc - .095), min(b, zc + .095); k.zone = 'glass'; k.soft('glassblock', face - .10, face + .004, y, y + H_, g0, g1, .02); k.zone = 'interior'; k.box('blind', face - .12, face - .11, y, y + H_, g0, g1)
                if g0 - a > .03: k.box('block', face - t, face, y, y + H_, a, g0 - j)
                if b - g1 > .03: k.box('block', face - t, face, y, y + H_, g1 + j, b)
            elif hol: k.plate('block', rect(a, b, y, y + H_), face - t, face, [rect(a + .035, (a + b) / 2 - .018, y + .035, y + H_ - .035), rect((a + b) / 2 + .018, b - .035, y + .035, y + H_ - .035)], axis='x'); k.box('dark', face - t - .01, face - t, y, y + H_, a, b)
            else: k.box('block', face - t, face, y, y + H_, a, b)
    k.box('dark', face - t - .03, face - t - .01, 0, 1.0, zb + .01, zf - .01)
    for row in range(5):  # short return at the workshop end
        y = row * (H_ + j)
        for i in range(5):
            x1 = face - t - j - i * (L_ + j) + (.2 if row % 2 else 0); x0 = max(x1 - L_, -4.35); x1 = min(x1, face - t - j)
            if x1 - x0 > .04: k.box('block', x0, x1, y, y + H_, zb, zb + t)
    k.soft('timber', -4.38, face + .07, 1.0, 1.055, zb - .04, zb + .62, .006); k.soft('timber', face - .66, face + .07, 1.0, 1.055, zb + .60, zf + .03, .006)
    for row, z in planters:
        y = row * .2; k.box('block', face, face + .20, y, y + H_, z - .10, z + .10); k.box('dark', face + .03, face + .17, y + H_, y + H_ + .004, z - .07, z + .07); k.zone = 'small'; blades(k, 'leaf', (face + .10, y + H_, z), 20, .24, .9, .022, .7, int(-z * 100)); k.zone = 'interior'
    y = 1.055
    # two-group espresso machine, grinder and cups. No maker's mark.
    mx0, mx1, mz0, mz1 = -2.86, -2.42, -2.86, -2.02
    k.soft('stainless', mx0, mx1, y + .20, y + .44, mz0, mz1, .03); k.soft('stainless', mx0 + .06, mx1 - .03, y + .05, y + .21, mz0 + .04, mz1 - .04, .02); k.soft('darksteel', mx0 - .04, mx0 + .34, y + .01, y + .07, mz0 + .02, mz1 - .02, .01); k.box('darksteel', mx1 - .002, mx1 + .004, y + .22, y + .30, mz0 + .05, mz1 - .05)
    for z in (mz0 + .06, mz0 + .74): k.lathe('dark', [(.02, 0), (.02, .05)], (mx0 + .06, y, z), 10)
    for s in (0, 1): z0 = mz0 + .02 + s * .42; k.box('stainless', mx0 + .02, mx1 - .02, y + .44, y + .50, z0, z0 + .38, skip='u'); k.box('darksteel', mx0 + .03, mx1 - .03, y + .441, y + .445, z0 + .01, z0 + .37)
    for s in (.24, .62): k.lathe('chrome', [(.033, 0), (.036, .02), (.036, .06)], (mx0 - .03, y + .22, mz0 + s), 18); k.tube('dark', [(mx0 - .03, y + .235, mz0 + s), (mx0 - .19, y + .215, mz0 + s)], .013, 10)
    for x, z, n in ((-2.74, -2.74, 12), (-2.62, -2.66, 15), (-2.74, -2.62, 10), (-2.60, -2.54, 11), (-2.73, -2.49, 6)):
        k.zone = 'small'
        for i in range(n): k.lathe('cupred', [(.0435, 0), (.0435, .004), (.041, .006), (.0395, .020)], (x, y + .45 + i * .0115, z), 16)
        k.lathe('cupred', [(.041, 0), (.030, .098), (0, .098)], (x, y + .45 + n * .0115, z), 16); k.zone = 'interior'
    k.soft('dark', -2.74, -2.56, y, y + .30, -1.92, -1.70, .02); k.zone = 'glass'; k.lathe('glass', [(.045, 0), (.095, .16), (.10, .20)], (-2.65, y + .30, -1.81), 20); k.zone = 'interior'; k.lathe('dark', [(.102, .20), (.102, .225), (0, .23)], (-2.65, y + .30, -1.81), 20)
    for i, z in enumerate((-2.62, -2.49, -2.25, -2.12, -2.00)):
        k.box('pink' if i % 2 else 'paper', -2.39, -2.31, y, y + .19, z - .05, z + .05); k.box('cupred', -2.31, -2.309, y + .04, y + .08, z - .035, z + .035)
        for a in range(3):
            for b in range(4):
                if (a + b) % 2: k.box('paper' if i % 2 else 'pink', -2.31, -2.3092, y + .09 + b * .024, y + .114 + b * .024, z - .05 + a * .033, z - .017 + a * .033)
    for i, (z, m) in enumerate(((-1.32, 'stainless'), (-1.23, 'stainless'), (-1.12, 'bingreen'), (-1.02, 'orange'), (-2.92, 'yellow'), (-3.10, 'orange'), (-1.72, 'yellow'))): k.lathe(m, [(.026, 0), (.033, .008), (.033, .105), (.027, .116), (.027, .118), (0, .116)], (-2.34 - (i % 3) * .02, y, z), 20)
    for z in (-1.60, -1.50, -1.43): k.box('paper', -2.52, -2.45, y, y + .24, z - .035, z + .035)
    k.lathe('chrome', [(.045, 0), (.052, .01), (.045, .09), (.047, .10)], (-2.45, y, -2.95), 20); k.soft('darksteel', -2.72, -2.44, y, y + .05, -1.40, -1.04, .01); k.box('dark', -2.66, -2.50, y + .05, y + .22, -1.30, -1.29)
    k.lathe('dark', [(.033, 0), (.038, .11)], (-2.55, y, -3.08), 16); [k.tube('dark', [(-2.55, y + .05, -3.08), (-2.55 + .04 * math.cos(i), y + .24, -3.08 + .04 * math.sin(i * 1.7))], .0035, 5) for i in range(12)]


def coffee(k):
    k.zone = 'interior'
    # window table, benches with steel drawers, corner shelves and sound system
    k.soft('timber', -5.02, -4.30, .86, .91, -2.95, -1.05, .006); [k.box('darksteel', x - .03, x + .03, 0, .86, z - .03, z + .03) for x in (-4.95, -4.38) for z in (-2.85, -1.15)]
    for x, z, m in ((-4.5, -2.6, 'card'), (-4.7, -1.9, 'paper')): k.box(m, x, x + .24, .91, 1.0, z, z + .32)
    k.lathe('orange', [(.035, 0), (.035, .15), (.012, .19), (.012, .23)], (-4.45, .91, -2.1), 14); k.lathe('cupred', [(.030, 0), (.043, .11)], (-4.42, .91, -1.45), 16)
    for x0, x1, z0, z1, axis in ((-5.15, -2.95, -6.43, -5.83, 'z'), (-5.15, -4.58, -5.80, -4.70, 'x')):
        k.soft('timber', x0, x1, .86, .91, z0, z1, .005)
        if axis == 'z':
            for a, b in ((-4.40, -3.72), (-3.68, -3.02)):
                k.box('stainless', a, b, .06, .86, z0 + .02, z1 - .03)
                for i in range(5): y = .10 + i * .150; k.soft('stainless', a + .02, b - .02, y, y + .140, z1 - .04, z1 - .015, .004); k.box('steel', a + .06, b - .06, y + .108, y + .122, z1 - .015, z1 - .003)
                [k.box('framewhite', x - .02, x + .02, 0, .86, z1 - .045, z1 - .008) for x in (a, b)]
        else:
            k.box('stainless', x0 + .02, x1 - .03, .06, .86, -5.55, -4.74)
            for i in range(5): y = .10 + i * .150; k.soft('stainless', x1 - .04, x1 - .015, y, y + .140, -5.52, -4.77, .004); k.box('steel', x1 - .015, x1 - .003, y + .108, y + .122, -5.45, -4.84)
            [k.box('framewhite', x1 - .045, x1 - .008, 0, .86, z - .02, z + .02) for z in (-5.55, -4.74)]
    k.box('rubber', -4.60, -2.45, .0, .010, -5.80, -4.45)
    for z in (-4.40, -3.95):  # loudspeakers and receiver
        k.soft('rubber', -5.12, -4.84, .02, .60, z - .16, z + .16, .008)
        for y, r_ in ((.18, .115), (.42, .06)): k.lathe('dark', [(r_, 0), (r_ * .95, .006), (r_ * .45, -.015), (r_ * .3, .004), (0, .012)], (-4.838, y, z), 24, 'x'); k.lathe('steel', [(r_ * 1.06, -.004), (r_ * 1.06, .003), (r_ * .98, .006)], (-4.84, y, z), 24, 'x')
    k.soft('steel', -5.10, -4.78, .61, .75, -4.42, -3.98, .006); [k.lathe('dark', [(.012, 0), (.010, .012), (0, .012)], (-4.78, .68, -4.35 + i * .06), 12, 'x') for i in range(6)]
    fan(k, -3.95, -4.05)
    # leaning poster, bags, small stock boxes, wall lamp
    frame(k, 'z', -4.28, -3.60, .915, 1.84, -6.30, 'oak', 0, lean=.12); k.box('paper', -3.35, -3.02, .91, .99, -6.25, -6.05); k.box('toolred', -3.33, -3.04, .99, 1.0, -6.24, -6.06)
    k.ball('orange', (-4.95, 1.02, -5.75), .20, 14, 8, .8); k.ball('dark', (-4.72, 1.0, -5.95), .17, 14, 8, .75)
    k.box('tileblack', -5.12, -4.92, .92, 1.16, -5.5, -5.1); [k.box('muralblue', -4.92, -4.915, .935 + i * .055, .98 + i * .055, -5.49 + j * .078, -5.42 + j * .078) for i in range(4) for j in range(5)]
    k.lathe('lampamber', [(.0, 0), (.10, .015), (.155, .05), (.165, .09), (.12, .11), (0, .115)], (-5.15, 2.62, -5.50), 28, 'x'); k.tube('framewhite', [(-5.14, 2.45, -5.5), (-5.14, 1.0, -5.48)], .005, 5)
    # framed cream pegboard
    pegboard(k, 'pegcream', -5.15, 1, -6.12, -4.86, 1.20, 2.16, True, 11)
    # chairs and stools
    chair(k, -3.15, -3.95); stool_round(k, 'teal', -3.95, -3.45, .62)
    for i in range(5): k.soft('framewhite', -4.02 + i * .066, -3.965 + i * .066, .44, .46, -2.72, -2.36, .006)
    for x in (-4.0, -3.72):
        for z in (-2.70, -2.38): k.tube('framewhite', [(x, 0, z), (x, .44, z)], .012, 8)
    # milk-crate seating on the rug
    k.zone = 'glass'
    for i in range(3):
        for j_ in range(2):
            for y in (0, 1): k.soft('glassblock', -.95 + i * .198, -.76 + i * .198, .012 + y * .198, .202 + y * .198, -5.42 + j_ * .10, -5.33 + j_ * .10, .015)
    k.zone = 'interior'; k.box('blind', -.96, -.35, .41, .425, -5.44, -5.20)
    for x, z, a in ((-.02, -5.10, .2), (.46, -5.02, -.15)): k.move = Matrix.Translation((x, 0, z)) @ Matrix.Rotation(a, 4, 'Y'); k.plate('tubewhite', rect(-.095, .095, .011, .40), -.095, .095, [rect(-.055, .055, .05, .17), rect(-.055, .055, .23, .36)]); k.move = Matrix.Identity(4)
    crate(k, 'dark', .95, -4.72, .010, .33, .30, .28, .25); crate(k, 'plasticblue', -2.10, -4.98, 0, .33, .33, .28, -.5); k.move = Matrix.Translation((-2.12, .285, -5.0)) @ Matrix.Rotation(-1.05, 4, 'Y'); k.soft('oak', -.32, .32, 0, .022, -.13, .13, .004); k.move = Matrix.Identity(4)
    crate(k, 'plasticblue', -2.02, -2.05, 0, .36, .52, .27, .05, solid=True); k.soft('dark', -2.22, -1.90, 0, .18, -1.62, -1.20, .02)
    tote(k, -2.05, -2.85)


def fan(k, x, z):
    k.move = Matrix.Translation((x, .30, z)) @ Matrix.Rotation(.5, 4, 'Y'); k.zone = 'small'
    for r_, zz in ((.23, 0), (.24, .03), (.23, .06)): k.tube('chrome', [(r_ * math.cos(t), r_ * math.sin(t), zz) for t in [i * TAU / 36 for i in range(37)]], .004, 6)
    for i in range(44): a = i * TAU / 44; k.tube('chrome', [(.05 * math.cos(a), .05 * math.sin(a), .09), (.15 * math.cos(a), .15 * math.sin(a), .085), (.235 * math.cos(a), .235 * math.sin(a), .04)], .0013, 4)
    for i in range(3):
        a = i * TAU / 3; k.grid('steel', [[(math.cos(a + s * .5) * r_, math.sin(a + s * .5) * r_, .02 + s * .03) for s in (-1, 0, 1)] for r_ in (.05, .12, .20)])
    k.lathe('chrome', [(.05, 0), (.05, .01), (0, .015)], (0, 0, .09), 20, 'z'); k.lathe('darksteel', [(.07, -.12), (.07, 0)], (0, 0, 0), 20, 'z'); k.zone = 'interior'; k.tube('chrome', [(-.22, -.29, -.05), (-.12, -.10, -.06), (.12, -.10, -.06), (.22, -.29, -.05)], .010, 8); k.tube('chrome', [(-.22, -.29, -.16), (-.22, -.29, .12)], .010, 8); k.tube('chrome', [(.22, -.29, -.16), (.22, -.29, .12)], .010, 8); k.move = Matrix.Identity(4)


def chair(k, x, z):
    k.move = Matrix.Translation((x, 0, z)) @ Matrix.Rotation(2.2, 4, 'Y')
    rows = []
    for i in range(15):
        t = i / 14; p = (t * .42, .45 - .02 * math.sin(t * 3.1)) if t < .62 else None; s = (t - .62) / .38 if t >= .62 else 0
        zc, y = (.22 - t / .62 * .40, .455 - .02 * math.sin(t / .62 * 3.1)) if t < .62 else (-.18 - .10 * s, .455 + .36 * s ** .85); w = .22 - .03 * (t > .62) * s; rows.append([(w * u, y + .035 * u * u * (1 if t < .62 else .3), zc + (.05 * u * u if t >= .62 else 0)) for u in [j / 6 - 1 for j in range(13)]])
    k.grid('orange', rows); k.grid('orange', [[(a, b - .008, c) for a, b, c in r][::-1] for r in rows])
    for sx in (-1, 1):
        k.tube('timber', [(sx * .20, 0, .22), (sx * .17, .43, .15)], .014, 8); k.tube('timber', [(sx * .21, 0, -.26), (sx * .17, .43, -.14)], .014, 8); k.tube('timber', [(sx * .17, .42, .15), (sx * .17, .42, -.14)], .012, 8)
    k.move = Matrix.Identity(4)


def stool_round(k, mat, x, z, h):
    k.lathe(mat, [(.15, -.05), (.175, -.04), (.18, 0), (.17, .022), (.12, .034), (0, .038)], (x, h, z), 32); k.lathe('chrome', [(.182, -.01), (.184, 0), (.182, .01)], (x, h - .035, z), 32); k.tube('chrome', [(x, .12, z), (x, h - .05, z)], .02, 12); k.tube('chrome', [(x + .15 * math.cos(t), .20, z + .15 * math.sin(t)) for t in [i * TAU / 28 for i in range(29)]], .008, 8)
    for i in range(5): a = i * TAU / 5; k.tube('chrome', [(x, .16, z), (x + .12 * math.cos(a), .12, z + .12 * math.sin(a)), (x + .23 * math.cos(a), .055, z + .23 * math.sin(a))], .011, 8); k.lathe('dark', [(.024, -.012), (.026, 0), (.024, .012)], (x + .23 * math.cos(a), .028, z + .23 * math.sin(a)), 12, 'x')


def crate(k, mat, x, z, y, w, d, h, a, solid=False):
    k.move = Matrix.Translation((x, y, z)) @ Matrix.Rotation(a, 4, 'Y'); w /= 2; d /= 2; t = .008
    k.box(mat, -w, w, 0, t, -d, d)
    for y0, y1 in ((0, .03), (h - .035, h)) + (((h * .48, h * .54),) if not solid else ()):
        for q in ((-w, w, y0, y1, -d, -d + t), (-w, w, y0, y1, d - t, d), (-w, -w + t, y0, y1, -d, d), (w - t, w, y0, y1, -d, d)): k.box(mat, *q)
    if solid:
        m2 = 'dark'
        for q in ((-w + .01, w - .01, .03, h - .03, -d, -d + t), (-w + .01, w - .01, .03, h - .03, d - t, d), (-w, -w + t, .03, h - .03, -d + .01, d - .01), (w - t, w, .03, h - .03, -d + .01, d - .01)): k.box(m2, *q)
        for i in range(4):
            for s in (-1, 1): k.box(mat, -w + .03 + i * (2 * w - .06) / 3 - .012, -w + .03 + i * (2 * w - .06) / 3 + .012, 0, h, s * d - .004, s * d + .004); k.box(mat, s * w - .004, s * w + .004, 0, h, -d + .03 + i * (2 * d - .06) / 3 - .012, -d + .03 + i * (2 * d - .06) / 3 + .012)
    else:
        n = 6
        for i in range(n + 1):
            for s in (-1, 1): u = -w + 2 * w * i / n; k.box(mat, u - .006, u + .006, 0, h, s * d - t / 2, s * d + t / 2); u = -d + 2 * d * i / n; k.box(mat, s * w - t / 2, s * w + t / 2, 0, h, u - .006, u + .006)
    k.move = Matrix.Identity(4)


def tote(k, x, z):
    k.move = Matrix.Translation((x, 0, z)) @ Matrix.Rotation(1.35, 4, 'Y'); rows = []
    for y, w, d in ((0, .20, .09), (.10, .225, .115), (.24, .23, .09), (.32, .225, .05)): rows.append([(w * math.copysign(abs(math.cos(t)) ** .5, math.cos(t)), y + .008 * math.sin(t * 5), -d * math.copysign(abs(math.sin(t)) ** .5, math.sin(t))) for t in [i * TAU / 32 for i in range(32)]])
    k.grid('yellow', rows[::-1], True); k.add('yellow', rows[-1], [tuple(range(32))])
    for s in (-1, 1): k.tube('yellow', [(-.10, .30, s * .05), (-.09, .46, s * .05), (0, .52, s * .03), (.09, .46, s * .05), (.10, .30, s * .05)], .011, 8)
    k.move = Matrix.Identity(4)


def frame(k, axis, a0, a1, y0, y1, at, mat, index, lean=0, inward=1, turn=False, bare=False):
    """Framed print. index chooses a cell of the artwork sheet (4 x 3)."""
    was = k.zone; k.zone = 'interior'; t, d = .022, .022; cx = (a0 + a1) / 2; w, h = (a1 - a0) / 2, y1 - y0
    m = Matrix.Translation((cx, y0, at)) if axis == 'z' else Matrix.Translation((at, y0, cx)) @ Matrix.Rotation(-math.pi / 2 * inward, 4, 'Y')
    k.move = m @ Matrix.Rotation(-lean, 4, 'X')
    if not bare:
        for q in ((-w, w, 0, t), (-w, w, h - t, h), (-w, -w + t, t, h - t), (w - t, w, t, h - t)): k.box(mat, *q, 0, d)
        k.box('paper', -w + t, w - t, t, h - t, 0, .008, skip='b')
    pad = .05 if not bare else .0; x0, x1, b0, b1 = -w + t + pad, w - t - pad, t + pad, h - t - pad; c, r_ = index % 4, index // 4; u0, u1, v1, v0 = c / 4 + .002, (c + 1) / 4 - .002, 1 - r_ / 3 - .002, 1 - (r_ + 1) / 3 + .002
    uv = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    if turn: f = (x1 - x0) / (b1 - b0) ; mid = (v0 + v1) / 2; span = (v1 - v0) / f * .75 / 2; uv = [(u0, mid - span), (u1, mid - span), (u1, mid + span), (u0, mid + span)]
    k.add('artwork', [(x0, b0, .010), (x1, b0, .010), (x1, b1, .010), (x0, b1, .010)], [(0, 1, 2, 3)], uv=uv)
    k.move = Matrix.Identity(4); k.zone = was


def spanner(k, mat, y, l, w, ring=True):
    k.plate(mat, [(-w * .9, y + w * 1.2), (-w * 1.15, y + w * .1), (-w * .40, y - w * .9), (-w * .30, y - l + w), (w * .30, y - l + w), (w * .40, y - w * .9), (w * 1.15, y + w * .1), (w * .9, y + w * 1.2), (w * .45, y + w * .35), (-w * .45, y + w * .35)], 0, .006)
    k.plate(mat, [(x, y - l + yy) for x, yy in arc(0, 0, w * .95, 0, 345, 16)], 0, .007, [[(x, y - l + yy) for x, yy in arc(0, 0, w * .55, 0, 320, 8)]])


def tool(k, kind, size=1):
    """A hand tool hanging from its origin."""
    s = size
    if kind == 'spanner': spanner(k, 'steel', -.02, .15 * s, .012 * s)
    elif kind == 'cone': k.box('toolred' if s > 1 else 'plasticblue', -.012, .012, -.13, -.02, 0, .010); k.plate('steel', [(-.006, -.02), (.006, -.02), (.016, .02), (.010, .026), (.006, .012), (-.006, .012), (-.010, .026), (-.016, .02)], .002, .006)
    elif kind == 'hammer': k.tube('timber', [(0, -.28 * s, .012), (0, -.02, .012)], .012, 8); k.box('steel', -.055, .045, -.03, .005, 0, .026); k.box('toolred', -.013, .013, -.28 * s, -.16 * s, 0, .025)
    elif kind == 'driver': k.tube('steel', [(0, -.18 * s, .012), (0, -.08, .012)], .003, 6); k.lathe('toolred' if s > 1 else 'dark', [(.006, -.085), (.013, -.07), (.012, -.01), (.006, 0)], (0, 0, .012), 10)
    elif kind == 'pliers':
        for sx in (-1, 1): k.tube('toolred' if s > 1 else 'plasticblue', [(sx * .004, -.06, .008), (sx * .020, -.10, .008), (sx * .016, -.17 * s, .008)], .0055, 6)
        k.plate('steel', [(-.012, -.065), (.012, -.065), (.014, -.045), (.007, 0), (-.007, 0), (-.014, -.045)], .002, .013)
    elif kind == 'cutter':
        for sx in (-1, 1): k.tube('toolred', [(sx * .006, -.10, .010), (sx * .022, -.16, .010), (sx * .022, -.30 * s, .010)], .008, 8)
        k.plate('darksteel', [(-.02, -.11), (.02, -.11), (.022, -.06), (.010, 0), (-.010, 0), (-.022, -.06)], .002, .018)
    elif kind == 'whip': k.box('steel', -.011, .011, -.26 * s, 0, .002, .007); k.tube('darksteel', [(0, -.02, .012), (.02, -.08, .012), (.012, -.16, .012), (.022, -.21, .012)], .005, 6)
    elif kind == 'levers': [k.soft('plasticblue' if i % 2 else 'yellow', -.02 + i * .014, -.010 + i * .014, -.10, 0, 0, .010, .003) for i in range(3)]
    elif kind == 'chain': [k.tube('darksteel', [(sx * .012, -.36 * s, .006), (sx * .012, 0, .006)], .0045, 6) for sx in (-1, 1)]
    elif kind == 'saw': k.box('steel', -.004, .004, -.28, -.07, .004, .006); k.tube('toolred', [(0, -.07, .010), (.03, -.08, .010), (.05, -.12, .010), (.05, -.27, .010), (0, -.28, .010)], .006, 6); k.soft('toolred', -.012, .012, -.07, .02, 0, .02, .006)
    elif kind == 'adjust': k.box('chrome', -.011, .011, -.20 * s, -.03, .002, .010); k.plate('chrome', [(-.012, -.04), (.012, -.04), (.030, -.012), (.022, .022), (.010, .006), (-.004, .012), (-.012, .030), (-.024, .018)], .001, .012)


ROWS = {
    'green-a': [(2.22, ['adjust', 'whip', 'hammer', 'saw', 'whip'], 1.25), (1.78, ['spanner', 'cutter', 'pliers', 'adjust', 'hammer'], 1.0), (1.50, ['spanner', 'spanner', 'pliers', 'driver', 'cutter'], .9)],
    'green-b': [(2.30, ['hammer', 'adjust', 'cutter', 'pliers', 'pliers', 'whip', 'chain'], 1.15), (2.03, ['adjust', 'pliers', 'levers', 'driver', 'cutter', 'whip'], .9)],
    'green-c': [(1.77, ['spanner'] * 6 + ['pliers'] + ['cone'] * 8, 1.1), (1.49, ['spanner'] * 7 + ['levers', 'cutter', 'pliers', 'driver', 'driver', 'levers'], .95)],
    'cream': [(2.10, ['hammer', 'spanner', 'whip', 'pliers', 'cone', 'cone', 'cone', 'cone', 'cone', 'cone', 'cone'], 1.2), (1.78, ['spanner'] * 6 + ['pliers', 'levers', 'pliers', 'cutter', 'driver', 'driver', 'driver', 'saw'], 1.0), (1.48, ['cutter', 'levers', 'driver', 'driver', 'driver', 'pliers', 'adjust', 'levers', 'driver'], 1.0)],
}


def pegboard(k, mat, at, facing, z0, z1, y0, y1, timber, seed, rows=None):
    """Pegboard on a side wall. facing +1 looks toward +x."""
    was = k.zone; k.zone = 'interior'; a, b = sorted((at, at + facing * .016)); k.box(mat, a, b, y0, y1, z0, z1)
    if timber:
        c, d = sorted((at, at + facing * .035))
        for q in ((y0 - .05, y0, z0 - .05, z1 + .05), (y1, y1 + .05, z0 - .05, z1 + .05), (y0, y1, z0 - .05, z0), (y0, y1, z1, z1 + .05)): k.box('oak', c, d, *q)
    k.zone = 'small'; r = random.Random(seed)
    for y, kinds, size in ROWS[rows or 'cream']:
        for i, kind in enumerate(kinds):
            t = (i + .5) / len(kinds); z = z0 + (z1 - z0) * t; k.move = Matrix.Translation((at + facing * .024, y + r.uniform(-.01, .01), z)) @ Matrix.Rotation(math.pi / 2 * facing, 4, 'Y') @ Matrix.Rotation(r.uniform(-.10, .10), 4, 'Z')
            tool(k, kind, size * r.uniform(.9, 1.12)); k.tube('chrome', [(0, .012, -.008), (0, .004, .014), (0, .012, .020)], .0022, 5)
    k.move = Matrix.Identity(4); k.zone = was


def workshop(k):
    k.zone = 'interior'; R = 5.32
    # framed prints: positions from the rectified CH-27 and CH-09 elevations, artwork original
    for z0, z1, y0, y1, m, i in ((-3.73, -2.93, 1.73, 2.73, 'dark', 0), (-3.77, -3.37, 1.15, 1.66, 'dark', 2), (-3.22, -2.85, 1.15, 1.66, 'steel', 3), (-2.75, -2.30, 2.33, 2.92, 'oak', 6), (-.92, -.47, 2.25, 2.82, 'steel', 1), (-.93, -.47, 1.53, 2.11, 'dark', 5)): frame(k, 'x', z0, z1, y0, y1, R, m, i)
    frame(k, 'x', -4.93, -3.86, 1.50, 2.22, R, 'dark', 6, turn=True); frame(k, 'x', -4.85, -4.10, .62, 1.45, R, 'paper', 4, bare=True); frame(k, 'x', -5.92, -5.30, FLOOR_P, .86, R - .16, 'oak', 7, lean=.22); frame(k, 'x', -5.22, -4.80, FLOOR_P, .92, R - .20, 'steel', 1, lean=.25)
    pegboard(k, 'peggreen', R, -1, -2.63, -2.15, 1.28, 2.25, False, 2, 'green-a'); pegboard(k, 'peggreen', R, -1, -1.95, -.98, 1.82, 2.32, False, 3, 'green-b'); pegboard(k, 'peggreen', R, -1, -1.95, -.98, 1.30, 1.80, False, 4, 'green-c')
    k.box('framewhite', R - .012, R, 1.10, 1.18, -1.74, -1.60); k.tube('cablewhite', [(R - .02, 1.13, -1.66), (R - .06, 1.0, -1.70), (5.05, .82, -1.80), (4.8, .785, -1.74)], .0045, 6)
    # timber bench, bins and bench clutter
    k.soft('timber', 4.64, R, .735, .78, -3.95, -.45, .005); [k.box('timber', x - .035, x + .035, 0, .735, z - .035, z + .035) for x in (4.72, 5.24) for z in (-3.85, -2.2, -.55)]; k.box('timber', 4.68, R, .20, .225, -3.9, -.5); k.box('dark', 4.70, 4.72, .55, .73, -3.8, -.6)
    r = random.Random(8); z = -3.35; cols = ['bingreen', 'binred', 'bingreen', 'bingreen', 'binred', 'bingreen', 'binblue', 'binblue', 'bingreen', 'binred', 'binblue', 'bingreen', 'binred', 'bingreen', 'bingreen']
    for i, c in enumerate(cols): bin_(k, c, 5.16, z, .78, .165, .24, .10, 0, r); z += .182
    for i, (x, zz, y, a, c) in enumerate(((5.0, -3.62, .78, .25, 'binblue'), (4.98, -3.44, .80, .15, 'dark'), (5.06, -3.52, .89, .30, 'binred'))): bin_(k, c, x, zz, y, .20, .30, .12, a, r)
    k.box('card', 4.86, 5.06, .78, .88, -3.12, -2.80); k.box('card', 4.87, 5.05, .88, .96, -3.10, -2.82)
    k.lathe('paper', [(.034, 0), (.036, .13), (.014, .17), (.014, .20)], (4.92, .78, -2.66), 16); k.lathe('binred', [(.018, 0), (.018, .03)], (4.92, .98, -2.66), 10); k.box('binred', 4.86, 4.95, 1.0, 1.03, -2.672, -2.648)
    k.soft('toolred', 4.80, 4.90, .78, .86, -1.36, -1.26, .012); k.soft('toolred', 4.82, 4.88, .86, .99, -1.34, -1.28, .015); k.tube('toolred', [(4.94, 1.01, -1.31), (4.74, 1.01, -1.31)], .028, 12); k.tube('dark', [(4.74, 1.01, -1.31), (4.66, 1.01, -1.31)], .012, 10)
    k.zone = 'small'
    for i in range(46): a = r.uniform(0, TAU); x, zz = 4.92 + r.uniform(-.14, .14), -2.0 + r.uniform(-.20, .20); k.lathe('steel', [(.009, 0), (.009, .005), (.005, .005)], (x, .78, zz), 6) if i % 2 else k.tube('steel', [(x, .785, zz), (x + .035 * math.cos(a), .785, zz + .035 * math.sin(a))], .0032, 6)
    k.zone = 'interior'
    stool_round(k, 'teal', 4.36, -2.02, .60); k.box('rubber', 2.92, 4.62, 0, .012, -3.55, -.58)
    # repair stand
    k.zone = 'stand'
    x, z = 2.34, -1.10  # masts stand on the far side of the bicycle, with the arm reaching its seatpost
    for sx in (-.10, .10): k.tube('standblue', [(x + sx, .06, z - .22), (x + sx, 1.60 if sx > 0 else 1.86, z - .22)], .024, 12)
    for a in (.75, 2.95, 4.9): k.tube('standblue', [(x, .10, z - .22), (x + .20 * math.cos(a), .06, z - .22 + .20 * math.sin(a)), (x + .72 * math.cos(a), .03, z - .22 + .72 * math.sin(a))], .022, 10); k.lathe('rubber', [(.03, 0), (.03, .03)], (x + .72 * math.cos(a), 0, z - .22 + .72 * math.sin(a)), 12)
    for y in (.10, .75, 1.395): k.soft('standblue', x - .15, x + .15, y, y + .05, z - .255, z - .185, .008)
    k.tube('darksteel', [(x - .12, 1.42, z - .22), (1.92, 1.42, z - .22)], .021, 12); k.soft('dark', 1.885, 1.975, 1.365, 1.475, z - .265, z - .175, .012); k.soft('dark', 1.82, 1.855, 1.365, 1.475, z - .265, z - .175, .012); k.tube('darksteel', [(1.95, 1.42, z - .18), (1.95, 1.43, z - .08)], .008, 8); k.ball('dark', (1.95, 1.43, z - .075), .018, 10, 6)
    k.zone = 'interior'
    # air compressor, lead, level and palm
    cx, cz = 3.30, -.80
    k.lathe('binblue', [(0, -.27), (.10, -.255), (.14, -.20), (.14, .20), (.10, .255), (0, .27)], (cx, .22, cz), 28, 'x'); k.soft('dark', cx - .16, cx + .06, .35, .52, cz - .09, cz + .09, .02); k.lathe('darksteel', [(.08, 0), (.08, .12)], (cx + .07, .45, cz), 20, 'x'); [k.box('steel', cx + .05 + i * .02, cx + .058 + i * .02, .37, .58, cz - .07, cz + .07) for i in range(6)]
    for dx in (-.18, .18): k.lathe('rubber', [(.05, -.018), (.055, 0), (.05, .018)], (cx + dx, .055, cz + .13), 16, 'z')
    k.zone = 'small'; k.tube('cablewhite', [(-1.98, .012, -3.35), (-1.2, .020, -3.22), (-.3, .021, -2.72), (1.2, .012, -2.52), (1.9, .008, -2.15), (2.6, .008, -2.05), (3.3, .016, -2.2), (4.0, .016, -2.30), (4.7, .016, -2.1)], .0055, 6)
    k.tube('cablewhite', [(x + .42 * math.cos(t) * (1 + .03 * math.sin(3 * t)), .008, z + .32 * math.sin(t)) for t in [i * .3 for i in range(36)]], .005, 6); k.zone = 'interior'
    k.lathe('pot', [(.12, 0), (.155, .02), (.20, .26), (.205, .30), (.19, .30), (.18, .26)], (2.28, 0, -3.62), 32); k.lathe('soil', [(0, .265), (.185, .265)], (2.28, 0, -3.62), 24); palm(k, 2.28, .27, -3.62)
    # merchandise wall
    pegw = (-5.95, -4.50); k.box('pegwhite', 1.960, 1.966, 1.18, 2.72, *pegw)
    jersey(k, 1.945, -4.86, 2.62); k.zone = 'interior'; rr = random.Random(12)
    for y in (2.28, 1.98, 1.66, 1.38):
        z = -5.88
        while z < -4.62:
            w = rr.uniform(.06, .13); h = rr.uniform(.12, .22)
            if not (y > 1.9 and z > -5.28): m = rr.choice(['cupred', 'dark', 'paper', 'dark', 'binred', 'darksteel']); k.box(m, 1.925, 1.955, y - h, y, z, z + w); k.box('paper', 1.924, 1.925, y - h * .75, y - h * .45, z + .01, z + w - .01)
            z += w + .04
    k.zone = 'small'
    for x, cols in zip((2.68, 3.22, 3.76, 4.30, 4.86), (('bingreen', 'paper', 'binred'), ('binred', 'paper', 'binred'), ('paper', 'paper', 'letters'), ('binblue', 'binred', 'binblue'), ('paper', 'letters', 'paper'))): cap(k, x, 2.52, -3.99, cols)
    # flag and lamp on the cream wall, raised display lamp, framed monochrome prints
    lamp(k); k.lathe('brass', [(.11, 0), (.11, .012), (.02, .02), (.007, .03), (.007, 1.75)], (2.74, FLOOR_P, -6.02), 24); [(k.tube('brass', [(2.74, y, -6.02), (2.74 + dx * .7, y, -6.02)], .006, 8), k.ball('bulb', (2.74 + dx, y, -6.02), .085, 24, 14)) for dx, y in ((-.10, 1.82), (.10, 1.55))]
    for x0, x1, y0, y1, i in ((3.04, 3.66, 1.77, 2.21, 8), (3.78, 4.40, 2.10, 2.55, 9), (3.78, 4.40, 1.49, 1.93, 10)): frame(k, 'z', x0, x1, y0, y1, -6.25, 'dark', i, turn=True)
    [k.tube('steel', [(2.56, FLOOR_P, -4.50 - i * .05), (2.56, 2.15, -4.50 - i * .05)], .017, 8) for i in range(2)]
    k.zone = 'small'; letters(k, 'CRANKHAUS', -1.02, 1.77, .205, .030, -6.425, 'letters', 'lettershadow', gap=.16); sx0 = 3.60
    for x in (3.60, -4.62): letters(k, 'CRANKHAUS', x, 1.64, .125, .002, -.118, 'lettersmint', 'lettershadow'); k.box('lettersmint', x - .02, x + .98, 1.585, 1.605, -.118, -.116)
    k.box('dark', 3.20, 5.11, 2.40, 2.545, -.128, -.126); [k.box('paper' if (i + j) % 2 else 'dark', 3.20 + i * .053, 3.253 + i * .053, 2.30 + j * .05, 2.35 + j * .05, -.128, -.126) for i in range(36) for j in range(2)]


def bin_(k, mat, x, z, y, w, d, h, a, r):
    k.move = Matrix.Translation((x, y, z)) @ Matrix.Rotation(a - math.pi / 2, 4, 'Y'); w /= 2; d /= 2; t = .004
    side = [(-d, 0), (d, 0), (d, h * .45), (d * .55, h), (-d, h)]
    for s in (-w, w - t): k.plate(mat, side, s, s + t, axis='x')
    k.box(mat, -w, w, 0, t, -d, d); k.box(mat, -w, w, 0, h, -d, -d + t); k.box(mat, -w, w, 0, h * .45, d - t, d); k.box('paper', -w * .4, w * .4, h * .12, h * .32, d, d + .001)
    was = k.zone; k.zone = 'small'
    for _ in range(9): px, pz = r.uniform(-w * .75, w * .75), r.uniform(-d * .8, d * .7); k.lathe(r.choice(['steel', 'darksteel', 'dark', 'brass']), [(.013, 0), (.013, r.uniform(.006, .03)), (0, .02)], (px, h * .35, pz), 7)
    k.box('darksteel', -w + .006, w - .006, h * .30, h * .36, -d + .006, d - .008, skip='d'); k.zone = was; k.move = Matrix.Identity(4)


def palm(k, x, y, z):
    was = k.zone; k.zone = 'small'; r = random.Random(6)
    for i in range(20):
        a, l, tilt = r.uniform(0, TAU), r.uniform(.55, .85), r.uniform(.15, .95); d = Vector((math.cos(a), 0, math.sin(a))); side = Vector((-d.z, 0, d.x)); pts = [Vector((x, y, z)) + d * (l * math.sin(tilt) * t + .10 * t * t) + Vector((0, l * (math.cos(tilt) * t - .42 * tilt * t * t), 0)) for t in [j / 9 for j in range(10)]]
        k.tube('leaf', [tuple(p) for p in pts], lambda t: .004 * (1 - .7 * t), 5)
        for j in range(3, 10):
            for s in (-1, 1): p = pts[j]; q = p + side * s * (.17 * (1.25 - j / 10)) + d * .10 + Vector((0, -.035, 0)); w = d * .010; m = (p + q) / 2 + Vector((0, .012, 0)); k.add('leaf', [tuple(p), tuple(m - w), tuple(q), tuple(m + w)], [(0, 1, 2, 3)])
    k.zone = was


def jersey(k, x, z, y):
    k.zone = 'small'; out = [(-.22, -.62), (.22, -.62), (.235, -.30), (.25, -.18), (.36, -.30), (.41, -.22), (.27, -.03), (.10, .0), (.06, -.04), (-.06, -.04), (-.10, 0), (-.27, -.03), (-.41, -.22), (-.36, -.30), (-.25, -.18), (-.235, -.30)]
    rows = 10; k.plate('jersey', [(z + a * .86, y + b) for a, b in out], x - .022, x + .008, axis='x')
    k.box('dark', x - .024, x - .022, y - .40, y - .33, z - .13, z + .13); k.tube('steel', [(x, y - .02, z - .18), (x, y + .01, z), (x, y - .02, z + .18)], .004, 6); k.tube('steel', [(x, y + .01, z), (x, y + .07, z), (x + .015, y + .09, z)], .003, 6)


def cap(k, x, y, z, cols):
    k.move = Matrix.Translation((x, y, z)) @ Matrix.Rotation(1.15, 4, 'X'); rows = []
    for i, (m, a0, a1) in enumerate(((cols[0], 0, 125), (cols[1], 125, 235), (cols[2], 235, 360))): k.lathe(m, [(.102 * math.cos(math.radians(t)), .095 * math.sin(math.radians(t))) for t in (0, 18, 36, 54, 72, 90)], (0, 0, 0), 12, 'y', (a0, a1), (.86, 1.12))
    k.grid(cols[0], [[(.088 * math.cos(math.radians(a)) * q, -.004 - .028 * (q - 1) * 3 * (math.cos(math.radians(a))) ** 2 + (q - 1) * .05, .112 * math.sin(math.radians(a)) * q) for a in range(30, 151, 10)] for q in (1.0, 1.18, 1.34, 1.46)]); k.move = Matrix.Identity(4)


def lamp(k):
    """Wall lamp made from a frame head tube, with a pressed-metal cone shade."""
    z = -6.36; x = -.23
    k.tube('celeste', [(x, 2.33, z), (x, 2.84, z)], .019, 14); [k.tube('celeste', [(x, y, z), (x, y + .035, z)], .024, 14) for y in (2.33, 2.80, 2.62, 2.44)]; k.tube('celeste', [(x, 2.66, z), (x - .10, 2.74, z - .04)], .015, 10); k.tube('celeste', [(x, 2.47, z), (x - .10, 2.44, z - .04)], .016, 10)
    k.tube('steel', [(x, 2.58, z + .02), (x, 2.62, z + .12), (x, 2.60, z + .22)], .010, 10); k.lathe('galvanised', [(.205, 0), (.20, .006), (.045, .145), (.032, .19), (0, .195)], (x, 2.42, z + .22), 36); k.lathe('paper', [(.0, .14), (.044, .139), (.198, .001)][::-1], (x, 2.42, z + .22), 36); k.ball('bulb', (x, 2.47, z + .22), .032, 16, 10)


def build(materials):
    k = Kit(materials); facade(k); forecourt(k); shell(k); counter(k); coffee(k); workshop(k)
    return k.build()
