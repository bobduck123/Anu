// Fixed architecture of the provisional Hyde Park Ballroom model. Parametric: everything is
// derived from the venue profile so that a surveyed plan can replace the numbers.
import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";

import {createParkOutlook} from '../outlook.js';

const CARPET_TILE_M=[4.8,2.7];

export function buildArchitecture(venue, surfaces, invalidate, manager) {
const {material, carpetMaps, parkBackdrop} = surfaces;
const unit = new THREE.BoxGeometry(1, 1, 1);

function boxMesh(parent, mat, cx, cy, cz, sx, sy, sz, {cast = true, receive = true, name} = {}) {
  const m = new THREE.Mesh(unit, typeof mat === "string" ? material(mat) : mat);
  m.position.set(cx, cy, cz); m.scale.set(sx, sy, sz);
  m.castShadow = cast; m.receiveShadow = receive; if (name) m.name = name;
  parent.add(m); return m;
}
// Collect many boxes of one material into a single merged mesh (fewer draw calls).
class BoxBatch {
  constructor(mat, {cast = true, receive = true} = {}) { this.mat = mat; this.geos = []; this.cast = cast; this.receive = receive; }
  add(cx, cy, cz, sx, sy, sz, rotY = 0) {
    const g = unit.clone(); g.scale(sx, sy, sz); if (rotY) g.rotateY(rotY); g.translate(cx, cy, cz);
    // World-scaled UVs keep textures at a consistent density.
    const uv = g.attributes.uv, n = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
      const s = ax > .5 ? sz : sx, t = ay > .5 ? sz : sy;
      uv.setXY(i, uv.getX(i) * s, uv.getY(i) * t);
    }
    this.geos.push(g); return this;
  }
  build(parent, name) {
    if (!this.geos.length) return null;
    const m = new THREE.Mesh(mergeGeometries(this.geos), typeof this.mat === "string" ? material(this.mat) : this.mat);
    m.castShadow = this.cast; m.receiveShadow = this.receive; m.name = name ?? "batch"; parent.add(m);
    this.geos.forEach(g => g.dispose()); return m;
  }
}

function archShapePath(path, cx, bottom, width, spring, reverse = false) {
  const r = width / 2;
  if (!reverse) {
    path.moveTo(cx - r, bottom); path.lineTo(cx + r, bottom); path.lineTo(cx + r, spring);
    path.absarc(cx, spring, r, 0, Math.PI, false); path.lineTo(cx - r, bottom);
  } else {
    path.moveTo(cx - r, bottom); path.lineTo(cx - r, spring);
    path.absarc(cx, spring, r, Math.PI, 0, true); path.lineTo(cx + r, bottom); path.lineTo(cx - r, bottom);
  }
  return path;
}

// Extruded wall in a vertical plane. `along` is the wall's horizontal axis coordinate list.
function extrudedWall({length0, length1, height, depth, holes = [], mat}) {
  const shape = new THREE.Shape();
  shape.moveTo(length0, 0); shape.lineTo(length1, 0); shape.lineTo(length1, height); shape.lineTo(length0, height); shape.lineTo(length0, 0);
  for (const h of holes) shape.holes.push(archShapePath(new THREE.Path(), h.c, h.bottom, h.width, h.spring, true));
  const g = new THREE.ExtrudeGeometry(shape, {depth, bevelEnabled: false, curveSegments: 24});
  const m = new THREE.Mesh(g, material(mat)); m.castShadow = true; m.receiveShadow = true;
  return m;
}

function flatPolygon(points, y, faceDown, mat, holes = []) {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, faceDown ? z : -z)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, faceDown ? z : -z)).reverse()));
  const g = new THREE.ShapeGeometry(shape, 1);
  g.rotateX(faceDown ? Math.PI / 2 : -Math.PI / 2); g.translate(0, y, 0);
  const m = new THREE.Mesh(g, typeof mat === "string" ? material(mat) : mat); m.receiveShadow = true;
  return m;
}


  const P = venue.params, hw = P.hallWidth / 2, hl = P.hallLength / 2, H = P.ceilingHeight, S = P.soffitHeight, SD = P.soffitDepth;
  const nwX0 = venue.bounds.minX, nwZ1 = -hl + P.nwDepth;
  const root = new THREE.Group(); root.name = "architecture";
  const interior = new THREE.Group(); interior.name = "interior"; root.add(interior);
  const ceiling = new THREE.Group(); ceiling.name = "ceiling"; root.add(ceiling);
  const exterior = new THREE.Group(); exterior.name = "exterior"; root.add(exterior);
  const outlook = new THREE.Group(); outlook.name = "outlook"; root.add(outlook);
  const dynamic = {blinds: [], cove: [], downlights: null, washAnchors: [], exitSigns: [], fireplaceGlow: [], mirrors: []};

  // ---------- Floor: monochrome arch carpet --------------------------------------------
  const carpet = carpetMaps();
  const floorMat = new THREE.MeshStandardMaterial({color: 0xffffff, roughness: .96, metalness: 0, map: carpet.map, roughnessMap: carpet.roughnessMap, normalMap: carpet.normalMap, normalScale: new THREE.Vector2(.55, .55)});
  floorMat.name="carpet";
  const floor = flatPolygon(venue.footprint, 0, false, floorMat);
  const uv = floor.geometry.attributes.uv, pos = floor.geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / CARPET_TILE_M[0], -pos.getZ(i) / CARPET_TILE_M[1]);
  floor.name = "carpet-floor"; interior.add(floor);

  // ---------- East window wall --------------------------------------------------------
  const WT = .42; // wall/reveal thickness
  const holes = venue.windows.map(w => ({c: w.z, bottom: w.sill, width: w.width, spring: w.spring}));
  const east = extrudedWall({length0: -hl, length1: hl, height: H, depth: WT, holes, mat: "softBlack"});
  east.rotation.y = -Math.PI / 2; east.position.set(hw + WT, 0, 0); east.name = "east-window-wall";
  interior.add(east);

  // Window frames, glazing, blinds.
  const frameBatch = new BoxBatch("blackLacquer");
  const frameGeos = [];
  const glassGeos = [];
  for (const w of venue.windows) {
    const r = w.width / 2, gx = hw + WT * .62;
    // Arched frame bars via torus segments + boxes.
    const arcOuter = new THREE.TorusGeometry(r - .04, .035, 6, 40, Math.PI); arcOuter.rotateY(Math.PI / 2); arcOuter.translate(gx, w.spring, w.z); frameGeos.push(arcOuter);
    const arcInner = new THREE.TorusGeometry(r * .5, .028, 6, 28, Math.PI); arcInner.rotateY(Math.PI / 2); arcInner.translate(gx, w.spring, w.z); frameGeos.push(arcInner);
    for (const a of [Math.PI / 4, Math.PI * 3 / 4]) {
      const len = r * .5 - .04, mid = r * .5 + len / 2;
      const bar = new THREE.BoxGeometry(.05, len, .05); bar.translate(0, mid, 0); bar.rotateX(-(a - Math.PI / 2)); bar.translate(gx, w.spring, w.z); frameGeos.push(bar);
    }
    frameBatch.add(gx, w.sill + (w.spring - w.sill) / 2, w.z - r + .04, .06, w.spring - w.sill, .08);
    frameBatch.add(gx, w.sill + (w.spring - w.sill) / 2, w.z + r - .04, .06, w.spring - w.sill, .08);
    for (const dz of [-r / 3, r / 3]) frameBatch.add(gx, w.sill + (w.spring + r * .5 - w.sill) / 2, w.z + dz, .05, w.spring + r * .5 - w.sill, .05);
    frameBatch.add(gx, w.spring, w.z, .06, .06, w.width - .06);
    frameBatch.add(gx, w.sill + .95, w.z, .05, .05, w.width - .06);
    frameBatch.add(gx, w.sill + .03, w.z, .08, .06, w.width);
    // Sill board (dark stone) on the room side.
    frameBatch.add(hw + .1, w.sill - .02, w.z, .3, .04, w.width + .1);
    const gs = archShapePath(new THREE.Shape(), 0, w.sill, w.width, w.spring);
    const gg = new THREE.ShapeGeometry(gs, 24); gg.rotateY(-Math.PI / 2); gg.translate(gx + .02, 0, w.z); glassGeos.push(gg);
    // Blind: rectangle inside the reveal (the wall occludes it outside the arch).
    const blindGeo = new THREE.PlaneGeometry(w.width + .02, w.top - w.sill + .1);
    blindGeo.translate(0, -(w.top - w.sill + .1) / 2, 0); blindGeo.rotateY(-Math.PI / 2);
    const blind = new THREE.Mesh(blindGeo, material("blackMatte"));
    blind.position.set(hw + WT * .3, w.top + .05, w.z); blind.scale.y = .001; blind.visible = false; blind.castShadow = false;
    interior.add(blind); dynamic.blinds.push({mesh: blind, window: w, current: 0});
  }
  for (const g of frameGeos) for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
  const frameMesh = new THREE.Mesh(mergeGeometries(frameGeos.map(g => g.index ? g.toNonIndexed() : g)), material("blackLacquer"));
  frameMesh.castShadow = true; frameMesh.name = "window-frames"; interior.add(frameMesh);
  frameBatch.build(interior, "window-frame-bars");
  const glass = new THREE.Mesh(mergeGeometries(glassGeos), material("windowGlass")); glass.name = "window-glass"; glass.renderOrder = 2; interior.add(glass);

  // Pilasters with quilted panels between windows.
  const plinth = new BoxBatch("blackLacquer"), quilt = new BoxBatch("quilted"), trim = new BoxBatch("goldDark"), cap = new BoxBatch("softBlack");
  for (const p of venue.pilasters) {
    const atEnd = Math.abs(Math.abs(p.z) - hl) < .01, width = atEnd ? p.width / 2 + .05 : p.width + .05;
    const z = atEnd ? p.z - Math.sign(p.z) * width / 2 : p.z;
    const d = .3, x = hw - d / 2;
    plinth.add(x, .53, z, d + .02, 1.06, width + .02);
    trim.add(x - .01, 1.08, z, d + .03, .035, width + .03);
    quilt.add(x + .01, 2.52, z, d - .02, 2.84, width - .16);
    trim.add(hw - d - .005, 2.52, z - (width - .16) / 2 - .02, .03, 2.9, .04);
    trim.add(hw - d - .005, 2.52, z + (width - .16) / 2 + .02, .03, 2.9, .04);
    trim.add(hw - d - .005, 3.97, z, .03, .04, width - .12);
    cap.add(x, 4.35, z, d, .72, width);
    dynamic.washAnchors.push({x: hw - d - .02, z, nx: -1, nz: 0, kind: "pilaster", width: width - .16});
  }
  plinth.build(interior, "pilaster-plinths"); quilt.build(interior, "pilaster-quilted"); trim.build(interior, "pilaster-trim"); cap.build(interior, "pilaster-caps");
  // Dark window-bay surround panels above windows.
  const bay = new BoxBatch("softBlack");
  for (const w of venue.windows) bay.add(hw - .02, (w.top + H) / 2 + .02, w.z, .05, H - w.top - .04, w.width + .3);
  bay.build(interior, "window-bay-heads");

  // ---------- West wall: gold slat panelling, arched doors ---------------------------
  const westDoors = venue.doors.filter(d => d.wall === "west");
  const westWall = extrudedWall({length0: -hl, length1: -nwZ1, height: H, depth: .35, mat: "softBlack",
    holes: westDoors.map(d => ({c: -d.z, bottom: 0, width: d.width, spring: d.height - d.width / 2 + .4}))});
  westWall.rotation.y = Math.PI / 2; westWall.position.set(-hw - .35, 0, 0); westWall.name = "west-wall";
  interior.add(westWall);
  const slats = new BoxBatch("bronzePanel"), slatGap = new BoxBatch("softBlack");
  for (let z = nwZ1 + .35; z < hl - .3; z += .62) {
    if (westDoors.some(d => Math.abs(z - d.z) < d.width / 2 + .42)) continue;
    slats.add(-hw + .04, 2.3, z, .06, 4.0, .56);
  }
  slatGap.add(-hw + .015, .07, (nwZ1 + hl) / 2, .04, .14, hl - nwZ1);
  slatGap.add(-hw + .03, 4.55, (nwZ1 + hl) / 2, .07, .5, hl - nwZ1);
  slats.build(interior, "west-gold-slats"); slatGap.build(interior, "west-skirting");
  for (let z = nwZ1 + 1.6; z < hl - 1; z += 3.1) if (!westDoors.some(d => Math.abs(z - d.z) < d.width / 2 + .9)) dynamic.washAnchors.push({x: -hw + .09, z, nx: 1, nz: 0, kind: "wall", width: 1.6});
  // Door leaves, arched surrounds, exit signs.
  const doorLeaf = new BoxBatch("blackLacquer"), doorTrim = new BoxBatch("goldDark");
  for (const d of westDoors) {
    const spring = d.height - d.width / 2 + .4;
    doorLeaf.add(-hw - .2, spring / 2, d.z - d.width / 4, .06, spring, d.width / 2 - .02);
    doorLeaf.add(-hw - .2, spring / 2, d.z + d.width / 4, .06, spring, d.width / 2 - .02);
    const fan = new THREE.Mesh(new THREE.CircleGeometry(d.width / 2, 32, 0, Math.PI), material("blackLacquer"));
    fan.rotation.y = Math.PI / 2; fan.position.set(-hw - .21, spring, d.z); interior.add(fan);
    for (const dz of [-.08, .08]) doorTrim.add(-hw - .15, 1.1, d.z + dz, .04, .7, .025);
    const arc = new THREE.Mesh(new THREE.TorusGeometry(d.width / 2 + .06, .05, 6, 32, Math.PI), material("goldDark"));
    arc.rotation.y = Math.PI / 2; arc.position.set(-hw + .01, spring, d.z); interior.add(arc);
    doorTrim.add(-hw + .01, spring / 2, d.z - d.width / 2 - .06, .06, spring, .06);
    doorTrim.add(-hw + .01, spring / 2, d.z + d.width / 2 + .06, .06, spring, .06);
    const sign = boxMesh(interior, "exitGreen", -hw + .08, spring + d.width / 2 + .35, d.z, .04, .16, .38, {cast: false});
    dynamic.exitSigns.push(sign);
  }
  doorLeaf.build(interior, "door-leaves"); doorTrim.build(interior, "door-trims");

  // ---------- End walls with sandstone fireplaces -------------------------------------
  const endWalls = new BoxBatch("wovenGrey");
  endWalls.add(0, H / 2, -hl - .15, P.hallWidth + .02, H, .3);
  endWalls.add(0, H / 2, hl + .15, P.hallWidth + .02, H, .3);
  // North West extension walls.
  endWalls.add((nwX0 - hw) / 2, H / 2, -hl - .15, P.nwWidth, H, .3);
  endWalls.add(nwX0 - .15, H / 2, (-hl + nwZ1) / 2, .3, H, P.nwDepth);
  endWalls.build(interior, "end-walls");
  const nwSouth = extrudedWall({length0: nwX0, length1: -hw, height: H, depth: .3, mat: "wovenDark",
    holes: venue.doors.filter(d => d.wall === "nw-south").map(d => ({c: d.x, bottom: 0, width: d.width, spring: d.height - d.width / 2 + .3}))});
  nwSouth.position.set(0, 0, nwZ1); nwSouth.name = "nw-south-wall"; interior.add(nwSouth);
  // NW door leaves + exit sign
  for (const d of venue.doors.filter(d => d.wall === "nw-south")) {
    const spring = d.height - d.width / 2 + .3;
    boxMesh(interior, "blackLacquer", d.x, spring / 2, nwZ1 + .2, d.width, spring, .05);
    dynamic.exitSigns.push(boxMesh(interior, "exitGreen", d.x, spring + d.width / 2 + .3, nwZ1 - .06, .38, .16, .04, {cast: false}));
  }
  // Gold slat accents on the NW west wall.
  const nwSlats = new BoxBatch("bronzePanel");
  for (let z = -hl + .5; z < nwZ1 - .3; z += .62) nwSlats.add(nwX0 + .04, 2.3, z, .06, 4.0, .56);
  nwSlats.build(interior, "nw-gold-slats");
  for (let z = -hl + 1.5; z < nwZ1 - 1; z += 3.2) dynamic.washAnchors.push({x: nwX0 + .09, z, nx: 1, nz: 0, kind: "wall", width: 1.6});
  // Header bulkhead over the North West opening.
  boxMesh(ceiling, "softBlack", -hw, (S + H) / 2 - .2, (-hl + nwZ1) / 2, .5, H - S + .4, P.nwDepth, {cast: false});
  boxMesh(ceiling, "gold", -hw, S - .22, (-hl + nwZ1) / 2, .52, .04, P.nwDepth, {cast: false});

  for (const sign of [-1, 1]) {
    const zw = sign * hl, inward = -sign; // fireplace sits on the wall face, projecting inward
    const g = new THREE.Group(); g.name = sign < 0 ? "fireplace-north" : "fireplace-south";
    const at = (x, y, dz, sx, sy, sz, mat) => boxMesh(g, mat, x, y, zw + inward * dz, sx, sy, sz);
    at(0, .03, .35, 3.0, .06, .7, "sandstone");
    for (const x of [-1.16, 1.16]) { at(x, .66, .22, .34, 1.26, .44, "sandstone"); at(x, 1.32, .24, .4, .08, .48, "sandstone"); }
    at(0, 1.43, .22, 2.66, .26, .44, "sandstone");
    at(0, 1.6, .27, 2.95, .08, .54, "sandstone");
    at(0, .66, .06, 1.98, 1.26, .12, "blackMatte");
    at(0, .55, .16, 1.5, .02, .2, "goldDark");
    const glow = at(0, .14, .16, 1.2, .05, .16, "emitterWarm"); glow.visible = false; dynamic.fireplaceGlow.push(glow);
    at(0, 2.72, .05, 2.0, 1.36, .08, "gold");
    const mirror = at(0, 2.72, .095, 1.8, 1.16, .02, "mirror");
    // Planar reflector anchor (mirrors.js): the glass face sits just proud of the metal backing.
    dynamic.mirrors.push({name: g.name + "-mirror", position: [0, 2.72, zw + inward * .107], normal: [0, 0, inward], width: 1.8, height: 1.16, fallback: mirror});
    // Quilted dark panels either side.
    for (const x of [-3.6, 3.6]) at(x, 2.4, .04, 3.2, 3.6, .06, "quiltedDark");
    interior.add(g);
    for (const x of [-3.6, 3.6]) dynamic.washAnchors.push({x, z: zw + inward * .1, nx: 0, nz: inward, kind: "wall", width: 2.6});
  }

  // ---------- Ceiling ---------------------------------------------------------------
  // Main field at the published 5 m with recessed coffers (provisional depth +0.3 m).
  const cofferHoles = venue.coffers.map(c => [[c.x0, c.z0], [c.x1, c.z0], [c.x1, c.z1], [c.x0, c.z1]]);
  ceiling.add(flatPolygon(venue.footprint, H, true, "blackCeiling", cofferHoles));
  const recess = .32;
  const fascia = new BoxBatch("softBlack", {cast: false}), lip = new BoxBatch("gold", {cast: false}), cove = new BoxBatch("emitterWarm", {cast: false, receive: false});
  for (const c of venue.coffers) {
    ceiling.add(flatPolygon([[c.x0, c.z0], [c.x1, c.z0], [c.x1, c.z1], [c.x0, c.z1]], H + recess, true, "blackCeiling"));
    const w = c.x1 - c.x0, d = c.z1 - c.z0, cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2;
    for (const [x, z, sx, sz] of [[c.x0, cz, .04, d], [c.x1, cz, .04, d], [cx, c.z0, w, .04], [cx, c.z1, w, .04]]) {
      fascia.add(x, H + recess / 2, z, sx, recess, sz);
      lip.add(x, H - .06, z, sx + .05, .13, sz + .05); // gold fascia band (I07: wide gold step edges)
    }
    // Inner step with cove glow (gold-trimmed second edge).
    const ins = .55;
    for (const [x, z, sx, sz] of [[c.x0 + ins, cz, .03, d - ins * 2], [c.x1 - ins, cz, .03, d - ins * 2], [cx, c.z0 + ins, w - ins * 2, .03], [cx, c.z1 - ins, w - ins * 2, .03]]) {
      lip.add(x, H + recess - .07, z, sx + .02, .035, sz + .02);
      cove.add(x, H + recess - .02, z, sx + .02, .012, sz + .02);
    }
  }
  // Perimeter soffit (bulkhead) bands with gold lip and cove line.
  const soff = new BoxBatch("blackCeiling", {cast: false});
  // [band centre on fixed axis, span start, span end, axis, inward sign towards the room]
  const bands = [
    [hw - SD / 2, -hl, hl, "x", -1], [-hw + SD / 2, nwZ1, hl, "x", 1], // east; west beside the solid wall only
    [-hl + SD / 2, -hw, hw, "z", 1], [hl - SD / 2, -hw, hw, "z", -1],
    [nwX0 + SD / 2, -hl, nwZ1, "x", 1], [-hl + SD / 2, nwX0, -hw, "z", 1], [nwZ1 - SD / 2, nwX0, -hw, "z", -1],
  ];
  for (const [fixed, a, b, axis, inward] of bands) {
    const len = b - a, mid = (a + b) / 2, inner = fixed + inward * SD / 2;
    if (axis === "x") {
      soff.add(fixed, (S + H) / 2, mid, SD, H - S, len);
      lip.add(inner + inward * .005, S + .08, mid, .035, .16, len); cove.add(inner + inward * .02, H - .04, mid, .02, .015, len);
    } else {
      soff.add(mid, (S + H) / 2, fixed, len, H - S, SD);
      lip.add(mid, S + .08, inner + inward * .005, len, .16, .035); cove.add(mid, H - .04, inner + inward * .02, len, .015, .02);
    }
  }
  soff.build(ceiling, "soffit"); fascia.build(ceiling, "coffer-fascia"); lip.build(ceiling, "gold-lips");
  const coveMesh = cove.build(ceiling, "cove-lines"); dynamic.cove.push(coveMesh);

  // Downlights (instanced emissive discs) in soffits and coffers.
  const spots = [];
  for (let z = -hl + .9; z < hl; z += 1.8) { spots.push([hw - SD / 2, S - .005, z]); if (z > nwZ1 + .5) spots.push([-hw + SD / 2, S - .005, z]); }
  for (let x = -hw + 1.6; x < hw - 1; x += 1.8) { spots.push([x, S - .005, -hl + SD / 2]); spots.push([x, S - .005, hl - SD / 2]); }
  for (const c of venue.coffers) for (let x = c.x0 + .9; x < c.x1 - .5; x += 2.2) for (let z = c.z0 + .9; z < c.z1 - .5; z += 2.4) spots.push([x, H + recess - .005, z]);
  const dlGeo = new THREE.CircleGeometry(.055, 16); dlGeo.rotateX(Math.PI / 2);
  const dlMat = new THREE.MeshBasicMaterial({color: 0xfff1d6, toneMapped: false}); dlMat.name = "downlight-lens";
  const dl = new THREE.InstancedMesh(dlGeo, dlMat, spots.length);
  const ringGeo = new THREE.RingGeometry(.055, .085, 16); ringGeo.rotateX(Math.PI / 2);
  const rings = new THREE.InstancedMesh(ringGeo, material("chrome"), spots.length);
  const mtx = new THREE.Matrix4();
  spots.forEach((p, i) => { mtx.makeTranslation(p[0], p[1], p[2]); dl.setMatrixAt(i, mtx); mtx.makeTranslation(p[0], p[1] - .001, p[2]); rings.setMatrixAt(i, mtx); });
  dl.name = "downlights"; rings.name = "downlight-trims"; ceiling.add(dl, rings); dynamic.downlights = dl; dynamic.downlightPositions = spots;

  // Track rails with generic heads in coffers (visual context, provisional).
  const rails = new BoxBatch("blackMatte", {cast: false});
  const heads = [];
  for (const c of venue.coffers) for (const x of [c.x0 + 1.4, c.x1 - 1.4]) {
    rails.add(x, H + recess - .06, (c.z0 + c.z1) / 2, .05, .04, c.z1 - c.z0 - 1.2);
    for (let z = c.z0 + 1.2; z < c.z1 - .8; z += 2.6) heads.push([x, H + recess - .2, z]);
  }
  rails.build(ceiling, "track-rails");
  const headGeo = new THREE.CylinderGeometry(.06, .07, .22, 10); headGeo.rotateX(.6);
  const headMesh = new THREE.InstancedMesh(headGeo, material("blackMatte"), heads.length);
  heads.forEach((p, i) => { mtx.makeTranslation(...p); headMesh.setMatrixAt(i, mtx); });
  ceiling.add(headMesh);
  // Ceiling speakers.
  const spk = new BoxBatch("speakerGrille", {cast: false});
  for (let z = -hl + 3; z < hl; z += 6) { spk.add(hw - SD / 2, S - .01, z, .25, .02, .25); spk.add(-hw + SD / 2, S - .01, z + 3, .25, .02, .25); }
  spk.build(ceiling, "ceiling-speakers");

  // ---------- Outlook and exterior --------------------------------------------------
  const backdrop = createParkOutlook(outlook,hw,parkBackdrop,invalidate,manager);
  const roof = flatPolygon(venue.footprint.map(([x, z]) => [x * 1.01 + (x > 0 ? WT + .3 : -.3), z * 1.01]), H + .9, false, "softBlack");
  roof.name = "roof"; roof.castShadow = true; ceiling.add(roof);

  return {root, interior, ceiling, exterior, outlook, backdrop, dynamic, floor};
}

