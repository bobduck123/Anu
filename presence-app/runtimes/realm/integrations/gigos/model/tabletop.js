// Original procedural tabletop: turned plates and chargers, individual cutlery, glassware with real
// wall thickness, folded napkins, menus and candles. Local frame: origin on the cloth, +z towards the guest.
import * as THREE from "three";
import {lathe, place, roundedBox, surface} from "./geom.js";

const chargerKey = f => ({champagne: "chargerChampagne", gold: "chargerGold", silver: "silverPlate"}[f] ?? null);

// Profile helpers: [radius, height] pairs from centre outward then back (closed solid of revolution).
const plateProfile = (r, rim = .22, h = .022, lip = .004) => [[0, lip], [r * (1 - rim) - .004, lip], [r * (1 - rim), lip + .002], [r * (1 - rim * .4), h * .7], [r - .003, h], [r, h - .002], [r - .002, h - .005], [r * (1 - rim * .45), h * .55], [r * (1 - rim) + .006, 0], [r * .62, 0], [r * .6, .004], [0, .004]].reverse();

function glassware(kind) {
  // Outer then inner profile: a closed glass wall of ~1.5 mm with a solid stem and foot.
  const T = .0016;
  const prof = kind === "flute" ? {foot: .034, stem: .1, bowlR: .028, bowlH: .17, shape: t => .55 + .45 * Math.sin(Math.min(1, t * 1.25) * Math.PI / 2) - .06 * t}
    : kind === "wine" ? {foot: .038, stem: .085, bowlR: .044, bowlH: .115, shape: t => Math.sin((.18 + .82 * t) * Math.PI * .62) / Math.sin(.62 * Math.PI) * (1 - .18 * t * t)}
    : {foot: .036, stem: .07, bowlR: .04, bowlH: .1, shape: t => Math.sin((.25 + .75 * t) * Math.PI * .55) / Math.sin(.55 * Math.PI) * (1 - .1 * t)};
  const pts = [];
  if (prof.foot) {
    pts.push([0, 0], [prof.foot, 0], [prof.foot, .002], [prof.foot * .55, .006], [.005, .014], [.0035, prof.stem * .5], [.0045, prof.stem - .006], [.012, prof.stem]);
  } else pts.push([0, 0], [prof.bowlR * .88, 0], [prof.bowlR * .9, .006]);
  const y0 = prof.foot ? prof.stem : .006, n = 12;
  for (let i = 1; i <= n; i++) { const t = i / n; pts.push([prof.bowlR * prof.shape(t), y0 + t * prof.bowlH]); }
  // rim and inner wall back down
  for (let i = n; i >= 1; i--) { const t = i / n; pts.push([Math.max(.001, prof.bowlR * prof.shape(t) - T), y0 + t * prof.bowlH - (i === n ? .0008 : 0)]); }
  pts.push([0, y0 + (prof.foot ? .006 : .008)]);
  return lathe(pts, 28);
}

function knife(len = .225) {
  const g = surface((u, v) => {
    const y = v * len, blade = v > .42, w = blade ? .02 * (1 - Math.pow((v - .42) / .58, 3) * .55) : .011 + .004 * Math.sin(v / .42 * Math.PI);
    const tipCurve = blade ? -Math.pow((v - .42) / .58, 4) * .009 : 0;
    return [(u - .5) * w + (blade ? (u - .5) * 0 + tipCurve * u : 0), .004 + (blade ? .0 : .0035 * Math.sin(v / .42 * Math.PI)), y];
  }, 2, 14);
  place(g, {z: -len / 2}); return g;
}
function fork(len = .2) {
  const parts = [], handle = surface((u, v) => { const w = .012 + .006 * Math.sin(v * Math.PI * .9); return [(u - .5) * w, .004 + .004 * Math.sin(v * Math.PI), v * len * .68]; }, 2, 10);
  parts.push(handle);
  const head = surface((u, v) => { const w = .022 - .002 * v; return [(u - .5) * w, .008 - .004 * Math.sin(v * Math.PI * .5), len * .68 + v * len * .12]; }, 3, 3); parts.push(head);
  for (let i = 0; i < 4; i++) { const x = -.0083 + i * .0055; parts.push(place(roundedBox(.0028, .0016, len * .22, .0007, 1), {x, y: .0045, z: len * .9})); }
  const g = mergeLocal(parts); place(g, {z: -len / 2}); return g;
}
function spoon(len = .2) {
  const handle = surface((u, v) => { const w = .011 + .005 * Math.sin(v * Math.PI * .9); return [(u - .5) * w, .004 + .004 * Math.sin(v * Math.PI), v * len * .66]; }, 2, 10);
  const bowl = surface((u, v) => { const a = u * Math.PI * 2, r = Math.sqrt(v); return [Math.cos(a) * r * .021, .005 + (r * r - 1) * .006 + .006, len * .83 + Math.sin(a) * r * .032]; }, 14, 3);
  const g = mergeLocal([handle, bowl]); place(g, {z: -len / 2}); return g;
}
function mergeLocal(list) {
  const pos = [], nor = [], uv = [], idx = []; let off = 0;
  for (const g of list) {
    const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + off); else for (let i = 0; i < p.count; i++) idx.push(i + off);
    off += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); out.setIndex(idx);
  return out;
}

// Napkin folded into a soft rectangle with a gentle drape and a crease.
function napkin(w = .12, d = .2) {
  return surface((u, v) => { const x = (u - .5) * w, z = (v - .5) * d, crease = Math.abs(u - .5) < .08 ? -.002 : 0; return [x, .008 + .006 * Math.sin(u * Math.PI) * (1 - Math.abs(v - .5)) + crease + .004 * Math.sin(v * Math.PI), z]; }, 10, 8);
}

// A place setting with every piece modelled; y = 0 sits on the tablecloth.
// Each base sits inside a 36 degree sector. Also used by contact shadows.
export const glassPositions=[["water",.088,-.211],["wine",.045,-.292],["flute",-.04,-.33]];
export const sidePlate=[-.07,-.231];
export function placeSetting(p, {charger = "champagne", x = 0, z = 0, a = 0} = {}) {
  const m = new THREE.Matrix4().makeRotationY(a).setPosition(x, 0, z);
  const add = (key, g) => { g.applyMatrix4(m); p.push({key, geo: g}); };
  const ck = chargerKey(charger);
  if (ck) { const ch = lathe([[0, .001], [.15, .001], [.158, .006], [.165, .011], [.168, .008], [.16, 0], [0, 0]].reverse(), 64); add(ck, ch); }
  add("porcelain", lathe(plateProfile(.135, .2, .021), 48).translate(0, ck ? .011 : 0, 0));
  add("porcelain", lathe(plateProfile(.105, .22, .018), 40).translate(0, (ck ? .011 : 0) + .016, 0));
  add("napkin", napkin().translate(0, (ck ? .011 : 0) + .028, .0));
  // Bread plate and butter knife, upper left (kept tight: ten covers share a 1.8 m round).
  add("porcelain", lathe(plateProfile(.062, .25, .013), 36).translate(sidePlate[0], 0, sidePlate[1]));
  add("silverPlate", knife(.112).rotateY(Math.PI / 2 - .25).translate(sidePlate[0], .014, sidePlate[1]));
  add("silverPlate", fork(.2).rotateY(Math.PI).translate(-.179, 0, .04));
  add("silverPlate", fork(.16).rotateY(Math.PI).translate(-.201, 0, .086));
  add("silverPlate", knife(.21).rotateY(Math.PI).translate(.178, 0, .04));
  add("silverPlate", spoon(.16).rotateY(Math.PI).translate(.202, 0, .089));
  add("silverPlate", spoon(.13).rotateY(Math.PI / 2).translate(-.006, .006, -.163));
  for (const [kind, dx, dz] of glassPositions) add("crystalGlass", glassware(kind).translate(dx, 0, dz));
}

export function menuCard(p) {
  p.push({key: "menuCard", geo: place(roundedBox(.11, .002, .2, .0008, 1), {y: .001})});
}

export function tableNumber(p) {
  p.push({key: "champagneGold", geo: lathe([[0, 0], [.035, 0], [.036, .004], [.012, .012], [.004, .02], [0, .02]], 24)});
  p.push({key: "champagneGold", geo: lathe([[.0025, 0], [.0025, .2], [0, .2]], 8)});
  p.push({key: "champagneGold", geo: place(roundedBox(.122, .092, .004, .002, 1), {y: .2})});
  p.push({key: "menuCard", geo: place(roundedBox(.11, .08, .005, .0015, 1), {y: .2})});
}

// Candles. Flames are separate parts (unlit, flicker-tinted); wax gets subsurface-like translucence via its material.
export function candleGroup(style, spots) {
  const p = [];
  const flame = (x, y, z, s = 1) => p.push({key: "flame", geo: lathe([[0, 0], [.0055 * s, .006 * s], [.005 * s, .016 * s], [.0018 * s, .03 * s], [0, .036 * s]], 10).translate(x, y, z), flame: true});
  for (const [x, z, h] of spots) {
    if (style === "votive") {
      p.push({key: "crystalGlass", geo: lathe([[0, 0], [.03, 0], [.033, .004], [.034, .07], [.032, .07], [.031, .008], [0, .008]], 24).translate(x, 0, z)});
      p.push({key: "candleWax", geo: lathe([[0, 0], [.024, 0], [.024, .026], [.02, .028], [0, .025]], 18).translate(x, .008, z)});
      flame(x, .033, z, .8);
    } else if (style === "hurricane") {
      p.push({key: "champagneGold", geo: lathe([[0, 0], [.07, 0], [.072, .006], [.05, .012], [.045, .02], [0, .02]], 28).translate(x, 0, z)});
      p.push({key: "crystalGlass", geo: lathe([[.045, .02], [.06, .08], [.07, .2], [.062, h], [.0605, h], [.0685, .2], [.0585, .08], [.0435, .024], [0, .024]], 32).translate(x, 0, z)});
      p.push({key: "candleWax", geo: lathe([[0, 0], [.03, 0], [.03, .11], [.026, .114], [0, .11]], 20).translate(x, .02, z)});
      flame(x, .133, z);
    } else if (style === "taper") {
      p.push({key: "champagneGold", geo: lathe([[0, 0], [.045, 0], [.046, .006], [.016, .02], [.011, .07], [.02, .1], [.018, .11], [.011, .112], [.011, .13], [0, .13]], 28).translate(x, 0, z)});
      p.push({key: "candleWax", geo: lathe([[0, 0], [.0105, 0], [.0105, h - .02], [.008, h], [0, h + .002]], 16).translate(x, .12, z)});
      flame(x, .12 + h, z, .9);
    } else {
      p.push({key: "champagneGold", geo: lathe([[0, 0], [.055, 0], [.056, .008], [.05, .012], [0, .012]], 28).translate(x, 0, z)});
      p.push({key: "candleWax", geo: lathe([[0, 0], [.038, 0], [.038, h - .006], [.034, h], [0, h - .004]], 24).translate(x, .012, z)});
      flame(x, .008 + h, z);
    }
  }
  return p;
}

export const candleSpots = {
  votive: [[-.16, .02, 0], [.16, -.02, 0], [0, .17, 0], [0, -.17, 0], [-.11, -.13, 0], [.11, .13, 0]],
  hurricane: [[-.3, 0, .3], [.3, 0, .3]],
  taper: [[-.24, 0, .26], [.24, 0, .3], [0, .24, .22], [0, -.24, .28]],
  pillar: [[-.26, .05, .14], [.28, -.04, .2], [.03, .27, .1]],
};
