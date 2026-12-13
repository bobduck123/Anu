"""Modelling kit for place geometry. Coordinates are place space: x right, y up, z toward the street, metres."""
import math
import bpy
from mathutils import Vector, Matrix
from mathutils.geometry import tessellate_polygon

TAU = math.tau


class Kit:
    """Collects geometry by (zone, material) and writes one object per zone with a material slot per finish."""

    def __init__(self, materials):
        self.materials = materials
        self.zones = {}
        self.zone = 'interior'
        self.move = Matrix.Identity(4)

    def add(self, mat, verts, faces, smooth=False, uv=None):
        if mat not in self.materials:
            raise KeyError(f'Unknown material {mat}')
        z = self.zones.setdefault(self.zone, dict(v=[], f=[], m=[], s=[], uv=[]))
        base = len(z['v'])
        pts = [self.move @ Vector(v) for v in verts]
        z['v'] += [(p.x, -p.z, p.y) for p in pts]
        flip = self.move.determinant() < 0
        unique = self.materials[mat].get('unique')
        size = self.materials[mat].get('size', 1)
        for face in faces:
            f = list(face)[::-1] if flip else list(face)
            z['f'].append([base + i for i in f]); z['m'].append(mat); z['s'].append(smooth)
            if uv:
                z['uv'].append([uv[i] for i in f]); continue
            n = Vector()
            for i in range(len(f)):
                a, b = pts[f[i]], pts[f[(i + 1) % len(f)]]
                n += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
            ax = max(range(3), key=lambda i: abs(n[i]))
            out = []
            for i in f:
                p = pts[i]
                if unique:
                    x0, x1, z0, z1 = unique
                    out.append(((p.x - x0) / (x1 - x0), 1 - (p.z - z0) / (z1 - z0)))
                else:
                    u, v = ((p.z, p.y), (p.x, p.z), (p.x, p.y))[ax]
                    out.append((u / size, v / size))
            z['uv'].append(out)

    # -- primitives
    def box(self, mat, x0, x1, y0, y1, z0, z1, skip=''):
        v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
        f = {'l': (0, 1, 3, 2), 'r': (4, 6, 7, 5), 'd': (0, 4, 5, 1), 'u': (2, 3, 7, 6), 'b': (0, 2, 6, 4), 'f': (1, 5, 7, 3)}
        self.add(mat, v, [q for k, q in f.items() if k not in skip])

    def soft(self, mat, x0, x1, y0, y1, z0, z1, r=.012, n=3):
        """Box with rounded vertical and top edges, for furniture that catches light on its edges."""
        r = min(r, (x1 - x0) / 2.01, (y1 - y0) / 2.01, (z1 - z0) / 2.01)
        ring = []
        for cx, cz, a0 in ((x1 - r, z1 - r, 0), (x0 + r, z1 - r, 90), (x0 + r, z0 + r, 180), (x1 - r, z0 + r, 270)):
            for i in range(n + 1):
                a = math.radians(a0 + 90 * i / n); ring.append((cx, cz, math.cos(a), math.sin(a)))
        levels = [(y0, r)] + [(y1 - r + r * math.sin(i / n * math.pi / 2), r * math.cos(i / n * math.pi / 2)) for i in range(n + 1)]
        m = len(ring); v = [(cx + ca * q, y, cz + sa * q) for y, q in levels for cx, cz, ca, sa in ring]; f = []
        for j in range(len(levels) - 1):
            for i in range(m):
                k = (i + 1) % m; f.append((j * m + i, (j + 1) * m + i, (j + 1) * m + k, j * m + k))
        f.append(tuple(range((len(levels) - 1) * m, len(levels) * m))[::-1]); f.append(tuple(range(m)))
        self.add(mat, v, f, True)

    def plate(self, mat, outline, z0, z1, holes=(), axis='z', back=True, sides=True):
        """Extrude an outline with holes. axis z: outline is (x, y). axis x: (z, y). axis y: (x, z)."""
        loops = [list(outline)] + [list(h) for h in holes]
        area = lambda p: sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1]))
        loops = [p if (area(p) > 0) == (i == 0) else p[::-1] for i, p in enumerate(loops)]
        at = {'z': lambda a, b, c: (a, b, c), 'x': lambda a, b, c: (c, b, a), 'y': lambda a, b, c: (a, c, b)}[axis]
        flat = [p for l in loops for p in l]; n = len(flat)
        tri = tessellate_polygon([[Vector((a, b, 0)) for a, b in l] for l in loops])
        v = [at(a, b, z1) for a, b in flat] + [at(a, b, z0) for a, b in flat]; f = []
        odd = axis != 'z'
        for t in tri:
            (a, b, c) = t; q = (flat[b][0] - flat[a][0]) * (flat[c][1] - flat[a][1]) - (flat[c][0] - flat[a][0]) * (flat[b][1] - flat[a][1])
            if abs(q) < 1e-12: continue
            t = t if (q > 0) != odd else t[::-1]
            f.append(tuple(t))
            if back: f.append(tuple(n + i for i in t[::-1]))
        if sides:
            s = 0
            for l in loops:
                for i in range(len(l)):
                    a, b = s + i, s + (i + 1) % len(l); q = (a, n + a, n + b, b); f.append(q if not odd else q[::-1])
                s += len(l)
        self.add(mat, v, f)

    def grid(self, mat, rows, closed=False, smooth=True, uv=None):
        n = len(rows[0]); v = [p for r in rows for p in r]; f = []
        for j in range(len(rows) - 1):
            for i in range(n if closed else n - 1):
                k = (i + 1) % n; f.append((j * n + i, (j + 1) * n + i, (j + 1) * n + k, j * n + k))
        self.add(mat, v, f, smooth, uv)

    def lathe(self, mat, profile, c=(0, 0, 0), seg=24, axis='y', arc=(0, 360), squash=(1, 1)):
        rows = []
        for r, h in profile:
            row = []
            for i in range(seg + (0 if arc == (0, 360) else 1)):
                a = math.radians(arc[0] + (arc[1] - arc[0]) * i / seg); p, q = r * math.cos(a) * squash[0], r * math.sin(a) * squash[1]
                row.append({'y': (c[0] + p, c[1] + h, c[2] - q), 'z': (c[0] + p, c[1] + q, c[2] + h), 'x': (c[0] + h, c[1] + p, c[2] + q)}[axis])
            rows.append(row)
        self.grid(mat, rows[::-1], arc == (0, 360))

    def twist(self, mat, c, r, y0, y1, turns, lobes=2, depth=.22, seg=28, rows=46):
        """Barley-sugar column."""
        out = []
        for j in range(rows + 1):
            t = j / rows; row = []
            for i in range(seg):
                a = TAU * i / seg; q = r * (1 - depth + depth * abs(math.cos((a * lobes + TAU * turns * t) / 2)) ** .75 * 1.25); row.append((c[0] + q * math.cos(a), y0 + (y1 - y0) * t, c[1] - q * math.sin(a)))
            out.append(row)
        self.grid(mat, out[::-1], True)

    def tube(self, mat, pts, r, seg=8, closed=False, caps=True):
        pts = [Vector(p) for p in pts]; rows = []; side = None; n = len(pts)
        for i, p in enumerate(pts):
            a, b = pts[(i - 1) % n if closed else max(i - 1, 0)], pts[(i + 1) % n if closed else min(i + 1, n - 1)]; t = (b - a).normalized()
            side = (side or (Vector((0, 1, 0)) if abs(t.y) < .9 else Vector((1, 0, 0)))); side = (side - t * side.dot(t)).normalized(); up = t.cross(side)
            q = r(i / (n - 1)) if callable(r) else r; rows.append([tuple(p + side * math.cos(TAU * k / seg) * q + up * math.sin(TAU * k / seg) * q) for k in range(seg)])
        if closed: rows.append(rows[0])
        self.grid(mat, rows[::-1], True)
        if caps and not closed:
            self.add(mat, rows[0], [tuple(range(seg))[::-1]]); self.add(mat, rows[-1], [tuple(range(seg))])

    def mould(self, mat, path, profile, plane=0, closed=False):
        """Sweep a moulding section along a path on the facade. profile: (across, proud)."""
        n = len(path); rows = []
        for i, (x, y) in enumerate(path):
            a, b = path[(i - 1) % n if closed else max(i - 1, 0)], path[(i + 1) % n if closed else min(i + 1, n - 1)]
            d1 = Vector((x - a[0], y - a[1])); d2 = Vector((b[0] - x, b[1] - y)); d1 = d1.normalized() if d1.length > 1e-9 else d2.normalized(); d2 = d2.normalized() if d2.length > 1e-9 else d1
            t = (d1 + d2).normalized(); k = 1 / max(.5, t.dot(d1)); nrm = (-t.y * k, t.x * k)
            rows.append([(x + nrm[0] * u, y + nrm[1] * u, plane + w) for u, w in profile])
        if closed: rows.append(rows[0])
        self.grid(mat, rows, False, False)
        if not closed:
            m = len(profile); self.add(mat, rows[0], [tuple(range(m))]); self.add(mat, rows[-1], [tuple(range(m))[::-1]])

    def ball(self, mat, c, r, seg=20, rings=12, y=1, half=False):
        lo = 0 if half else -90
        self.lathe(mat, [(r * math.cos(math.radians(lo + (90 - lo) * i / rings)), r * y * math.sin(math.radians(lo + (90 - lo) * i / rings))) for i in range(rings + 1)], c, seg)

    # -- output
    def build(self, sharp=32):
        objects = {}
        for zone, d in self.zones.items():
            names = sorted(set(d['m'])); mesh = bpy.data.meshes.new(zone); mesh.from_pydata(d['v'], [], d['f'])
            for n in names: mesh.materials.append(bpy.data.materials[n])
            mesh.polygons.foreach_set('material_index', [names.index(m) for m in d['m']]); mesh.polygons.foreach_set('use_smooth', d['s'])
            layer = mesh.uv_layers.new(name='UVMap'); layer.data.foreach_set('uv', [c for f in d['uv'] for p in f for c in p])
            mesh.update(); mesh.set_sharp_from_angle(angle=math.radians(sharp)); mesh.validate()
            o = bpy.data.objects.new(zone, mesh); bpy.context.scene.collection.objects.link(o); objects[zone] = o
        return objects


def arc(cx, cy, r, a0, a1, n=24):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def arched(cx, half, sill, spring, n=20):
    return [(cx - half, sill), (cx + half, sill)] + arc(cx, spring, half, 0, 180, n)


def rect(a0, a1, b0, b1):
    return [(a0, b0), (a1, b0), (a1, b1), (a0, b1)]
