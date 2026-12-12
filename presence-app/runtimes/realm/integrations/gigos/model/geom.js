// Geometry helpers for the original procedural hero assets. Everything is generated in code;
// no third-party meshes, scans or textures are used.
import * as THREE from "three";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function rng(seed) { let s = (seed * 9301 + 49297) % 233280 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// Transform in place and return the geometry.
export function place(g, {x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, s} = {}) {
  if (s != null) sx = sy = sz = s;
  if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz);
  if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")));
  if (x || y || z) g.translate(x, y, z);
  return g;
}

// Revolved profile: points are [radius, height] from bottom to top.
export function lathe(points, segments = 24, {phiStart = 0, phiLength = Math.PI * 2} = {}) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), segments, phiStart, phiLength);
}

export function roundedBox(w, h, d, r = .01, seg = 2) { return new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)); }

export function tube(points, radius = .01, {segments = 24, radial = 6, closed = false} = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => p.isVector3 ? p : new THREE.Vector3(...p)), closed, "centripetal");
  return new THREE.TubeGeometry(curve, segments, radius, radial, closed);
}

// Variable-radius tube along a curve (e.g. tapering stems, turned legs).
export function taperTube(points, radiusAt, {segments = 24, radial = 8} = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => p.isVector3 ? p : new THREE.Vector3(...p)), false, "centripetal");
  const frames = curve.computeFrenetFrames(segments, false);
  const pos = [], idx = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments, c = curve.getPointAt(t), N = frames.normals[i], B = frames.binormals[i], r = radiusAt(t);
    for (let j = 0; j <= radial; j++) { const a = j / radial * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a); pos.push(c.x + r * (cs * N.x + sn * B.x), c.y + r * (cs * N.y + sn * B.y), c.z + r * (cs * N.z + sn * B.z)); }
  }
  for (let i = 0; i < segments; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  return g;
}

// Parametric surface from f(u, v) -> [x, y, z], u,v in [0,1].
export function surface(f, nu, nv, {doubleSided = false} = {}) {
  // Single-sided by default: render with a DoubleSide material so normals stay valid on both faces.
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = f(i / nu, j / nv); pos.push(p[0], p[1], p[2]); uv.push(i / nu, j / nv); }
  const row = nu + 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * row + i, b = a + row; idx.push(a, b, a + 1, b, b + 1, a + 1); if (doubleSided) idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Attach a per-vertex colour (constant or function of local position) for vertex-coloured materials.
export function colorize(g, color) {
  const n = g.attributes.position.count, arr = new Float32Array(n * 3), c = new THREE.Color(), p = g.attributes.position;
  for (let i = 0; i < n; i++) {
    if (typeof color === "function") c.copy(color(p.getX(i), p.getY(i), p.getZ(i), i)); else c.set(color);
    arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return g;
}

// Orient a geometry built along +y so that +y points along `dir`, then move to `at`.
export function orient(g, dir, at, spin = 0) {
  if (spin) g.rotateY(spin);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  g.applyQuaternion(q); g.translate(at.x, at.y, at.z);
  return g;
}

export function rod(r, a, b, seg = 8) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), len = va.distanceTo(vb);
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1); g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize()));
  g.translate(...a); return g;
}
