// Original procedural hero furniture and table linen. Local frame: origin = footprint centre on the
// floor, +y up, seat front faces +z.
import * as THREE from "three";
import {lathe, place, rng, roundedBox, surface, taperTube} from "./geom.js";

// Turned leg profile (ring details) as a lathe, height h, base radius r.
function turnedLeg(h, r = .014) {
  return lathe([[0, 0], [r * .8, 0], [r * .95, h * .04], [r * .78, h * .12], [r * 1.05, h * .3], [r * 1.2, h * .32], [r * .95, h * .34], [r * .85, h * .7], [r * 1.15, h * .74], [r * .95, h * .78], [r * 1.0, h], [0, h]], 10);
}

// Upholstered pad with a domed top and a piped edge.
function cushion(w, d, h, {dome = .012, piping = true} = {}) {
  const g = roundedBox(w, h, d, Math.min(h * .45, .02), 3), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y > 0) { const nx = p.getX(i) / (w / 2), nz = p.getZ(i) / (d / 2); p.setY(i, y + dome * Math.max(0, 1 - nx * nx) * Math.max(0, 1 - nz * nz)); }
  }
  g.computeVertexNormals();
  const out = [g];
  if (piping) { const ring = new THREE.TorusGeometry(1, .0035, 5, 48); ring.rotateX(Math.PI / 2); ring.scale(w / 2 - .004, 1, d / 2 - .004); ring.translate(0, h / 2 - .004, 0); out.push(ring); }
  return out;
}

// Chiavari-style spindle-back chair: turned front legs, continuous swept rear legs, five spindles,
// three back rails, seat frame and a tied cushion. Generic form; no maker's design is reproduced.
export function spindleChair(frameKey, cushionKey) {
  const p = [], add = (key, geo) => p.push({key, geo});
  const seatY = .45;
  for (const x of [-.18, .18]) add(frameKey, turnedLeg(seatY, .0135).translate(x, 0, .175));
  for (const x of [-.18, .18]) add(frameKey, taperTube([[x * 1.02, 0, -.2], [x * 1.0, .25, -.19], [x, seatY, -.185], [x * .98, .7, -.205], [x * .95, .93, -.235]], t => .0145 - .003 * t, {segments: 18, radial: 8}));
  for (let i = 0; i < 5; i++) { const x = -.12 + i * .06; add(frameKey, lathe([[0, 0], [.006, 0], [.0075, .06], [.0055, .12], [.0085, .2], [.006, .28], [.0065, .31], [0, .31]], 8).applyMatrix4(new THREE.Matrix4().makeRotationX(-.06)).translate(x, .555, -.198)); }
  for (const [y, zz, h] of [[.54, -.195, .028], [.715, -.207, .026], [.89, -.229, .042]]) add(frameKey, place(roundedBox(.37, h, .022, .008, 2), {y, z: zz, rx: -.06}));
  // Seat frame and rungs.
  add(frameKey, place(roundedBox(.41, .035, .41, .01, 2), {y: seatY - .02}));
  for (const y of [.13, .23]) { add(frameKey, place(roundedBox(.36, .012, .012, .005, 1), {y, z: .175})); for (const x of [-.18, .18]) add(frameKey, place(roundedBox(.012, .012, .36, .005, 1), {x, y})); }
  for (const g of cushion(.385, .37, .048, {dome: .014})) add(cushionKey, g.translate(0, seatY + .024, .01));
  return p;
}

// Medallion (oval-back) dining chair: tapered legs, sprung seat, oval upholstered back with buttons.
export function ovalChair(frameKey, fabricKey, {buttoned = true} = {}) {
  const p = [], add = (key, geo) => p.push({key, geo});
  for (const [x, z, splay] of [[-.2, .2, .02], [.2, .2, .02], [-.185, -.19, -.03], [.185, -.19, -.03]]) add(frameKey, taperTube([[x + Math.sign(x) * .015, 0, z + splay], [x, .22, z + splay * .3], [x, .44, z]], t => .012 + .006 * t, {segments: 6, radial: 8}));
  add(frameKey, place(roundedBox(.46, .05, .45, .014, 2), {y: .45}));
  for (const g of cushion(.44, .43, .075, {dome: .02})) add(fabricKey, g.translate(0, .51, .01));
  // Oval frame: a carved ring around an upholstered pad.
  const tilt = -.13, cy = .82, cz = -.225;
  const ring = new THREE.TorusGeometry(1, .016, 8, 56); ring.scale(.205, .265, 1);
  add(frameKey, ring.applyMatrix4(new THREE.Matrix4().makeRotationX(tilt)).translate(0, cy, cz));
  const pad = surface((u, v) => {
    const a = u * Math.PI * 2, rr = Math.sqrt(v);
    let bulge = .028 * (1 - rr * rr);
    if (buttoned) for (const [bx, by] of [[0, 0], [-.08, .09], [.08, .09], [-.08, -.09], [.08, -.09], [0, .18], [0, -.18]]) { const dx = Math.cos(a) * rr * .19 - bx, dy = Math.sin(a) * rr * .25 - by; bulge -= .009 * Math.exp(-(dx * dx + dy * dy) / .0006); }
    return [Math.cos(a) * rr * .195, Math.sin(a) * rr * .255, bulge];
  }, 40, 10);
  add(fabricKey, pad.applyMatrix4(new THREE.Matrix4().makeRotationX(tilt)).translate(0, cy, cz + .004));
  const back = pad.clone(); back.scale(1, 1, -.4); add(fabricKey, back.translate(0, 0, -.002));
  for (const x of [-.19, .19]) add(frameKey, taperTube([[x, .47, -.2], [x * .9, .56, -.205], [x * .62, .62, -.215]], () => .012, {segments: 6, radial: 6}));
  return p;
}

// Floor-length round cloth with irregular folds that deepen towards the floor and a soft edge roll.
export function roundLinen(r, key, {seed = 3, drop = .745} = {}) {
  const rand = rng(seed), phases = Array.from({length: 5}, () => rand() * 6.28);
  const folds = Math.round(r * 30);
  const radiusAt = (a, t) => {
    const k = t * t;
    const fold = Math.sin(a * folds + phases[0]) * .55 + Math.sin(a * (folds * .5 + 1) + phases[1]) * .3 + Math.sin(a * 7 + phases[2]) * .15;
    return r + .012 + k * (.06 + .028 * fold);
  };
  const skirt = surface((u, v) => { const a = u * Math.PI * 2, t = v, rr = radiusAt(a, t); return [Math.cos(a) * rr, drop - t * drop + (t > .98 ? -.001 : 0), Math.sin(a) * rr]; }, Math.round(r * 70), 7);
  const top = surface((u, v) => { const a = u * Math.PI * 2, rr = v * (r + .002); return [Math.cos(a) * rr, drop + .006 * (1 - v * v * v) * 0 + .004, Math.sin(a) * rr]; }, 64, 4);
  // Edge roll joins the top to the skirt.
  const edge = surface((u, v) => { const a = u * Math.PI * 2, ang = v * Math.PI / 2, rr = r + .002 + Math.sin(ang) * .01; return [Math.cos(a) * rr, drop + .004 - (1 - Math.cos(ang)) * .004, Math.sin(a) * rr]; }, 96, 3);
  // Faces should look outward/upward: flip windings where needed by building with the right parameter order.
  flip(skirt); flip(top); flip(edge);
  return [{key, geo: skirt}, {key, geo: top}, {key, geo: edge}];
}

// Rectangular cloth with continuous rounded corners and folds (bridal, long and service tables).
export function rectLinen(w, d, key, {drop = .745, front = true} = {}) {
  const cr = .05, W = w / 2 + .02, Dd = d / 2 + .02;
  const per = 2 * (W * 2 + Dd * 2 - 4 * cr) + 2 * Math.PI * cr;
  // Perimeter walked with increasing polar angle (same orientation as the round cloth).
  const segs = [["edge", 2 * (Dd - cr), [W, -(Dd - cr)], [0, 1], [1, 0]], ["arc", Math.PI * cr / 2, [W - cr, Dd - cr], 0], ["edge", 2 * (W - cr), [W - cr, Dd], [-1, 0], [0, 1]], ["arc", Math.PI * cr / 2, [-(W - cr), Dd - cr], Math.PI / 2],
    ["edge", 2 * (Dd - cr), [-W, Dd - cr], [0, -1], [-1, 0]], ["arc", Math.PI * cr / 2, [-(W - cr), -(Dd - cr)], Math.PI], ["edge", 2 * (W - cr), [-(W - cr), -Dd], [1, 0], [0, -1]], ["arc", Math.PI * cr / 2, [W - cr, -(Dd - cr)], Math.PI * 1.5]];
  const at = s => {
    for (const [kind, len, o, d, n] of segs) {
      if (s <= len + 1e-9) { if (kind === "edge") return [o[0] + d[0] * s, o[1] + d[1] * s, n[0], n[1]]; const a = d + s / cr; return [o[0] + Math.cos(a) * cr, o[1] + Math.sin(a) * cr, Math.cos(a), Math.sin(a)]; }
      s -= len;
    }
    return [W, -(Dd - cr), 1, 0];
  };
  const fn = Math.round(per * 26);
  const skirt = surface((u, v) => { const s = u * per, [x, z, nx, nz] = at(s), t = v, fold = (Math.sin(s * 40) * .6 + Math.sin(s * 17 + 1) * .4) * .012 * t * t + .02 * t * t; return [x + nx * fold, drop - t * drop, z + nz * fold]; }, fn, 10);
  flip(skirt);
  const top = place(roundedBox(w + .04, .012, d + .04, .006, 2), {y: drop - .002});
  void front;
  return [{key, geo: skirt}, {key, geo: top}];
}

function flip(g) { const i = g.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k + 1]; i[k + 1] = i[k + 2]; i[k + 2] = t; } g.computeVertexNormals(); return g; }

export function tableFrame(r) {
  // Concealed under the cloth on dressed tables; visible on bare tables.
  return [{key: "softBlack", geo: lathe([[0, 0], [.28, 0], [.28, .02], [.05, .04], [.045, .72], [r, .72], [r, .755], [0, .755]], 48)}];
}

