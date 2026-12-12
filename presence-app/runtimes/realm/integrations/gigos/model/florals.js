// Original procedural botanicals: individual petals on spiral phyllotaxis (roses), ruffled bowl
// petals (peonies), small spray blooms, folded leaves and eucalyptus sprigs. Every part carries a
// vertex colour so a whole arrangement renders with one shared material. Palettes are styling
// directions, not supplier products. Detail scales with the quality tier.
import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {colorize, orient, rng, surface, taperTube, lathe} from "./geom.js";

export const FLORAL_KEY = "floral";
export const floralPalettes = {
  ivory: {bloom: ["#f7f0e3", "#f2e6d2", "#fbf7ee", "#eedfc6", "#f5ebdc"], heart: "#e3cba6", accent: "#efd9c4", leaf: ["#6d8261", "#5a6f50", "#879a7a"], euc: "#8fa294", filler: "#fbf8f1"},
  "white-green": {bloom: ["#fbfaf6", "#f4f3ec", "#ffffff", "#f1f2ea"], heart: "#e2e8d3", accent: "#eef1e4", leaf: ["#56704b", "#46613f", "#73896a"], euc: "#879d8c", filler: "#f8f8f2"},
  blush: {bloom: ["#f3d6ce", "#ecc4ba", "#f8e5de", "#fbf1ec", "#e8b5aa"], heart: "#d4948a", accent: "#e9b8ad", leaf: ["#6d8261", "#5a6f50", "#879a7a"], euc: "#8fa294", filler: "#fbf3ef"},
  champagne: {bloom: ["#f2ddc6", "#ebd0b4", "#f7e9d9", "#f0d4c4", "#e6c3a2"], heart: "#d0a27a", accent: "#e8c0a2", leaf: ["#70835f", "#5d6f4e", "#8b9a78"], euc: "#94a491", filler: "#f8efe2"},
  red: {bloom: ["#8b0f22", "#a2182d", "#76101d", "#b52338", "#930c25"], heart: "#4d0611", accent: "#c03a4c", leaf: ["#3f5a35", "#334d2c", "#56704a"], euc: "#6f8676", filler: "#f3ece6"},
};
const pal = name => floralPalettes[name] ?? floralPalettes.ivory;
const C = (hex) => new THREE.Color(hex);

// ------------------------------------------------------------------ petals and blooms
function petalSurface({len, wid, cup, curl, ruffle = 0, seed = 0, nu = 4, nv = 4}) {
  return surface((u, v) => {
    // Rounded petal: narrow claw at the base, widest at ~65%, a broad soft lip (no pointed tips).
    const w = wid * (.26 + .74 * Math.sin(Math.PI / 2 * Math.min(1, v / .65))) * (v > .65 ? 1 - .42 * ((v - .65) / .35) ** 2 : 1);
    const x = (u - .5) * w;
    const across = (2 * u - 1);
    let z = -cup * across * across * (.35 + .65 * v);
    z += curl * v * v * len;
    if (ruffle) z += ruffle * Math.sin(u * Math.PI * 4 + seed) * v * v;
    return [x, v * len, z];
  }, nu, nv);
}

// A bloom facing +y, base at the origin. kind: rose | peony | spray.
export function bloom(kind, size, colour, {seed = 1, open = 1, detail = 1, heart} = {}) {
  const r = rng(seed * 31 + 7), geos = [];
  const base = C(colour), core = C(heart ?? colour).lerp(base, .35);
  const spec = kind === "peony" ? {n: Math.round(34 * detail) + 10, gold: 2.39996, tilt: [8, 72], lenK: [.42, .92], widK: [1.1, 1.4], cup: [.6, .28], curl: [.02, .14], ruffle: .014}
    : kind === "spray" ? {n: 7, gold: 2.39996, tilt: [35, 75], lenK: [.6, .85], widK: [.9, 1.05], cup: [.3, .18], curl: [.02, .08], ruffle: 0}
    : {n: Math.round(18 * detail) + 7, gold: 2.39996, tilt: [3, 56], lenK: [.36, 1.0], widK: [1.0, 1.3], cup: [.75, .32], curl: [0, .3], ruffle: 0};
  const nu = detail > .7 ? 6 : 4, nv = detail > .7 ? 5 : 3;
  for (let i = 0; i < spec.n; i++) {
    const t = i / (spec.n - 1), e = Math.pow(t, .8);
    const len = size * (spec.lenK[0] + (spec.lenK[1] - spec.lenK[0]) * e) * (.92 + r() * .16);
    const wid = len * (spec.widK[0] + (spec.widK[1] - spec.widK[0]) * t);
    const g = petalSurface({len, wid, cup: wid * (spec.cup[0] + (spec.cup[1] - spec.cup[0]) * t), curl: (spec.curl[0] + (spec.curl[1] - spec.curl[0]) * t * t) * open, ruffle: spec.ruffle * size * 10, seed: i + seed, nu, nv});
    const tilt = (spec.tilt[0] + (spec.tilt[1] - spec.tilt[0]) * Math.pow(t, 1.3) * open + (r() - .5) * 6) * Math.PI / 180;
    // Colour before placement so the gradient follows the petal: deeper at heart and base, paler at the lip.
    const shade = core.clone().lerp(base, Math.min(1, .25 + t * 1.1));
    colorize(g, (x, y) => { const k = Math.min(1, Math.max(0, y / Math.max(.001, len))); return shade.clone().multiplyScalar(.82 + .18 * k); });
    g.rotateX(tilt); g.translate(0, size * .04 * (1 - t), size * (.01 + .16 * Math.pow(t, 1.4)));
    g.rotateY(i * spec.gold + r() * .2);
    geos.push(g);
  }
  if (kind === "peony" && open > .8) { const st = lathe([[0, 0], [size * .14, size * .05], [size * .1, size * .16], [0, size * .18]], 8); colorize(st, heart ?? "#e8c98e"); geos.push(st); }
  const calyx = lathe([[0, -size * .26], [size * .12, -size * .14], [size * .2, -size * .02], [size * .05, size * .04]], 8); colorize(calyx, "#5d7050"); geos.push(calyx);
  return mergeGeometries(geos.map(stripIndex));
}

function stripIndex(g) { for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv", "color"].includes(k)) g.deleteAttribute(k); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); return g; }

// ------------------------------------------------------------------ foliage
export function leaf(len, colour, {seed = 1, fold = .35, bend = .25, width = .42} = {}) {
  const r = rng(seed), wid = len * width * (.85 + r() * .3), base = C(colour);
  const g = surface((u, v) => {
    const w = wid * Math.pow(Math.sin(Math.PI * Math.min(1, v * 1.02)), .9);
    const a = 2 * u - 1;
    return [a * w * .5, v * len, Math.abs(a) * w * fold * .5 - bend * v * v * len];
  }, 4, 4);
  colorize(g, (x, y) => { const mid = 1 - Math.min(1, Math.abs(x) / Math.max(.001, wid * .08)); return base.clone().lerp(C("#c9d2b6"), mid * .25).multiplyScalar(.9 + .1 * (y / len)); });
  return g;
}

// Eucalyptus-like sprig: a tapering arched stem with paired rounded leaves.
export function sprig(len, colour, {seed = 1, droop = .5, leaves = 9, detail = 1} = {}) {
  const r = rng(seed), geos = [], base = C(colour);
  const pts = [[0, 0, 0], [0, len * .35, len * .08], [0, len * .55, len * .3 * (1 + droop)], [0, len * .5 - droop * len * .35, len * .62], [0, len * .32 - droop * len * .6, len * .86]];
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
  const stem = taperTube(pts, t => .0022 * (1 - t * .5), {segments: detail > .7 ? 12 : 6, radial: 4}); colorize(stem, "#6b6f52"); geos.push(stem);
  const n = Math.max(3, Math.round(leaves * detail));
  for (let i = 0; i < n; i++) {
    const t = .15 + .85 * i / n, p = curve.getPointAt(t), tan = curve.getTangentAt(t);
    for (const side of [-1, 1]) {
      const s = len * .075 * (1.1 - t * .5) * (.85 + r() * .3);
      const disc = surface((u, v) => { const a = u * Math.PI * 2, rr = s * Math.sqrt(v); return [Math.cos(a) * rr, Math.sin(a) * rr * .9 + s * .9, -rr * rr * 2.5]; }, detail > .7 ? 12 : 7, 2);
      colorize(disc, () => base.clone().multiplyScalar(.9 + r() * .2));
      const dir = new THREE.Vector3(side, .4, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), Math.atan2(tan.z, tan.y)).normalize();
      geos.push(orient(disc, dir, p, r() * 2));
    }
  }
  return mergeGeometries(geos.map(stripIndex));
}

// ------------------------------------------------------------------ arrangements
function fib(i, n, capFrom = -1) { const y = 1 - (i + .5) / n * (1 - capFrom); const rad = Math.sqrt(Math.max(0, 1 - y * y)); const a = i * 2.39996; return new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad); }

// Mound of blooms over an ellipsoid cap. Returns merged geometry with vertex colours.
export function mound({palette = "ivory", rx = .28, ry = .18, rz = .28, cy = 0, blooms = 18, sprays = 8, leaves = 14, sprigs = 4, seed = 1, detail = 1, droop = .6, cap = -.15, minSize = .042, maxSize = .062}) {
  blooms = Math.round(blooms * 1.45);
  const P = pal(palette), r = rng(seed * 13 + 5), geos = [];
  const nb = Math.max(5, Math.round(blooms * (.55 + .45 * detail)));
  for (let i = 0; i < nb; i++) {
    const d = fib(i, nb, cap), pos = new THREE.Vector3(d.x * rx, cy + d.y * ry, d.z * rz);
    const kind = r() < .38 ? "peony" : "rose";
    const size = minSize + r() * (maxSize - minSize) * (kind === "peony" ? 1.15 : 1);
    const col = P.bloom[Math.floor(r() * P.bloom.length)];
    const g = bloom(kind, size, col, {seed: i * 7 + seed, open: .75 + r() * .35, detail, heart: P.heart});
    geos.push(orient(g, d.clone().add(new THREE.Vector3((r() - .5) * .3, .25, (r() - .5) * .3)).normalize(), pos, r() * 6));
  }
  const ns = Math.round(sprays * detail);
  for (let i = 0; i < ns; i++) {
    const d = fib(i + .5, ns, cap), pos = new THREE.Vector3(d.x * rx * 1.04, cy + d.y * ry * 1.04, d.z * rz * 1.04);
    geos.push(orient(bloom("spray", minSize * .5, P.accent, {seed: 900 + i + seed, detail, heart: P.heart}), d, pos, r() * 6));
  }
  const nl = Math.round(leaves * (.5 + .5 * detail));
  for (let i = 0; i < nl; i++) {
    const a = i / nl * Math.PI * 2 + r() * .4, d = new THREE.Vector3(Math.cos(a), -.15 + r() * .4, Math.sin(a)).normalize();
    const pos = new THREE.Vector3(Math.cos(a) * rx * .92, cy + (d.y - .1) * ry * .7, Math.sin(a) * rz * .92);
    geos.push(orient(leaf(.07 + r() * .05, P.leaf[i % P.leaf.length], {seed: i + seed * 3}), d, pos, r() * 3));
  }
  const nsp = Math.round(sprigs * (.5 + .5 * detail));
  for (let i = 0; i < nsp; i++) {
    const a = i / Math.max(1, nsp) * Math.PI * 2 + r(), g = sprig(.22 + r() * .14, P.euc, {seed: 50 + i + seed, droop, detail});
    g.rotateY(-a + Math.PI / 2);
    g.translate(Math.cos(a) * rx * .7, cy - ry * .15, Math.sin(a) * rz * .7);
    geos.push(g);
  }
  return mergeGeometries(geos.map(stripIndex));
}

// Linear garland for long tables and installations: blooms clustered along a line on x.
export function garland({palette = "ivory", length = 2.2, width = .26, height = .14, seed = 3, detail = 1, density = 1}) {
  const P = pal(palette), r = rng(seed), geos = [];
  const nb = Math.round(length * 10 * density * (.6 + .4 * detail));
  for (let i = 0; i < nb; i++) {
    const x = -length / 2 + (i + r()) / nb * length, z = (r() - .5) * width * .55, y = height * (.35 + r() * .5) * Math.cos(z / width * 2);
    const dir = new THREE.Vector3((r() - .5) * .5, 1, z * 4 + (r() - .5) * .6).normalize();
    const kind = r() < .35 ? "peony" : r() < .8 ? "rose" : "spray";
    geos.push(orient(bloom(kind, kind === "spray" ? .03 : .045 + r() * .025, kind === "spray" ? P.accent : P.bloom[Math.floor(r() * P.bloom.length)], {seed: i + seed * 17, detail, heart: P.heart}), dir, new THREE.Vector3(x, y, z), r() * 6));
  }
  const nl = Math.round(length * 14 * (.5 + .5 * detail));
  for (let i = 0; i < nl; i++) {
    const x = -length / 2 + (i + r()) / nl * length, side = r() < .5 ? -1 : 1;
    geos.push(orient(leaf(.07 + r() * .05, P.leaf[i % P.leaf.length], {seed: i + 300, bend: .4}), new THREE.Vector3((r() - .5), .25, side).normalize(), new THREE.Vector3(x, height * .2, side * width * .42), r() * 3));
  }
  const ns = Math.round(length * 3 * (.5 + .5 * detail));
  for (let i = 0; i < ns; i++) {
    const g = sprig(.2 + r() * .12, P.euc, {seed: 70 + i, droop: .9, detail});
    const side = i % 2 ? 1 : -1; g.rotateY(side > 0 ? 0 : Math.PI); g.rotateY((r() - .5) * .8);
    g.translate(-length / 2 + (i + .5) / ns * length, height * .3, side * width * .3); geos.push(g);
  }
  return mergeGeometries(geos.map(stripIndex));
}

// Containers (opaque parts keyed separately for their own materials).
export function compote(r = .11, h = .12) { return lathe([[0, 0], [r * .62, 0], [r * .62, .008], [r * .2, .02], [r * .16, h * .45], [r * .28, h * .62], [r * .9, h * .82], [r, h], [r * .94, h], [r * .5, h * .9], [0, h * .88]], 32); }
export function trumpetStand(h = .62, r = .16) { return lathe([[0, 0], [r * .82, 0], [r * .82, .01], [r * .42, .04], [r * .13, .14], [r * .085, h * .5], [r * .12, h * .82], [r * .5, h * .96], [r, h], [r * .92, h + .006], [0, h], ], 32); }
export function hurricane(h = .3, r = .065) { return lathe([[0, 0], [r * .7, 0], [r * .74, .01], [r * .5, .03], [r * .55, h * .3], [r, h * .7], [r * .92, h], [r * .86, h], [r * .9, h * .7], [r * .46, h * .3], [r * .4, .036], [0, .03]], 20); }
