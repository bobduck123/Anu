// Procedural, original textures. Nothing here samples or ships reference photographs.
import * as THREE from "three";

const cache = new Map();
function canvas(w, h = w) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909), (s ^= s >>> 16) >>> 0) / 4294967296); }
function tex(c, {srgb = true, repeat = [1, 1], aniso = 8} = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
function once(key, make) { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); }

// Height canvas → tangent-space normal map.
function normalFromHeight(src, strength = 2) {
  const w = src.width, h = src.height, ctx = src.getContext("2d");
  const data = ctx.getImageData(0, 0, w, h).data;
  const out = canvas(w, h), octx = out.getContext("2d"), img = octx.createImageData(w, h), o = img.data;
  const H = (x, y) => data[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const len = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    o[i] = (-dx / len * .5 + .5) * 255; o[i + 1] = (dy / len * .5 + .5) * 255; o[i + 2] = (1 / len * .5 + .5) * 255; o[i + 3] = 255;
  }
  octx.putImageData(img, 0, 0);
  return out;
}

// Monochrome arch-pattern carpet: rows of concentric arches with solid dark cores, alternate rows offset.
// Module ≈ 1.2 m wide × 0.68 m per row. The tile covers 4 modules × 4 rows (4.8 m × 2.7 m).
// Pass 3: the 1.6 m module of pass 2 read oversized against 1.8 m round tables (baseline 02/06);
// 1.2 m is an estimate from room photos (about 1.5 modules per round table), not a measured value.
export const CARPET_TILE_M = [4.8, 2.7];
// Calibrated to read as woven pile under room light: the arch motif stays, but as taupe on charcoal
// rather than paper-white on black (the previous contrast read as a graphic print).
export function carpetTexture({lines = "#756c5d", base = "#1d1b19", core = "#242220", size = 768} = {}) {
  return once(`carpet-${lines}-${base}-${size}`, () => {
    const c = canvas(size, Math.round(size * CARPET_TILE_M[1] / CARPET_TILE_M[0]));
    const ctx = c.getContext("2d"), W = c.width, H = c.height;
    const mw = W / 4, rh = H / 4, R = mw / 2;
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    const lineW = R * .034;
    const archPath = (cx, top, r, legs) => {
      ctx.beginPath();
      ctx.moveTo(cx - r, top + legs);
      ctx.lineTo(cx - r, top + r * .0);
      ctx.arc(cx, top, r, Math.PI, 0);
      ctx.lineTo(cx + r, top + legs);
    };
    for (let row = -1; row <= 4; row++) {
      for (let col = -1; col <= 4; col++) {
        const cx = (col + (row % 2 ? .5 : 0) + .5) * mw;
        const top = row * rh + R * .98; // arch centre
        // dark core "tombstone"
        ctx.fillStyle = core;
        archPath(cx, top, R * .5, rh * 1.05); ctx.closePath(); ctx.fill();
        // concentric lines
        ctx.strokeStyle = lines; ctx.lineWidth = lineW; ctx.lineCap = "butt";
        for (const k of [.6, .68, .76, .84, .92, 1.0]) { ctx.globalAlpha = .82 + (k * 37 % 1) * .18; archPath(cx, top, R * k, rh * 1.0); ctx.stroke(); }
        ctx.globalAlpha = 1;
      }
    }
    // pile noise
    // Tufted pile: per-tuft brightness (≈3 mm rows), then fine fibre noise; breaks the printed look.
    const g = ctx.getImageData(0, 0, W, H), d = g.data, r = rng(7), tuft = 3, tw = Math.ceil(W / tuft), tv = new Float32Array(tw * Math.ceil(H / tuft));
    for (let i = 0; i < tv.length; i++) tv[i] = (r() - .5) * 16;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, n = tv[((y / tuft) | 0) * tw + ((x / tuft) | 0)] + (r() - .5) * 8 - ((x % tuft === 0 || y % tuft === 0) ? 5 : 0); d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    ctx.putImageData(g, 0, 0);
    return c;
  });
}

export function glowTexture(kind = "wash") {
  return once(`glow-${kind}`, () => {
    const s = 256, c = canvas(s), x = c.getContext("2d");
    if (kind === "wash") {
      // Uplight wash: bright at bottom centre, fanning upward.
      const g = x.createRadialGradient(s / 2, s, 0, s / 2, s * .95, s * .95);
      g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(.25, "rgba(255,255,255,.55)"); g.addColorStop(.6, "rgba(255,255,255,.16)"); g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g; x.fillRect(0, 0, s, s);
    } else if (kind === "beam") {
      const g = x.createLinearGradient(0, 0, 0, s); g.addColorStop(0, "rgba(255,255,255,.9)"); g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g; x.fillRect(0, 0, s, s);
      const e = x.createLinearGradient(0, 0, s, 0); e.addColorStop(0, "rgba(0,0,0,1)"); e.addColorStop(.5, "rgba(0,0,0,0)"); e.addColorStop(1, "rgba(0,0,0,1)");
      x.globalCompositeOperation = "destination-out"; x.fillStyle = e; x.fillRect(0, 0, s, s);
    } else if (kind === "pool") {
      const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(.5, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g; x.fillRect(0, 0, s, s);
    } else if (kind === "gobo") {
      x.fillStyle = "#000"; x.fillRect(0, 0, s, s);
      x.translate(s / 2, s / 2);
      for (let i = 0; i < 9; i++) { x.rotate(Math.PI * 2 / 9); x.fillStyle = "rgba(255,255,255,.9)"; x.beginPath(); x.ellipse(52, 0, 30, 12, 0, 0, Math.PI * 2); x.fill(); }
      const g = x.createRadialGradient(0, 0, 0, 0, 0, s / 2); g.addColorStop(.75, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,1)"); x.fillStyle = g; x.fillRect(-s / 2, -s / 2, s, s);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
}

export function disposeTextures() { for (const v of cache.values()) { if (v?.dispose) v.dispose(); else if (v && typeof v === "object") for (const t of Object.values(v)) t?.dispose?.(); } cache.clear(); }
export function quiltedMaps({color = "#ddd0b4", dark = "#8f7b58", cells = [3, 6], size = 512} = {}) {
  return once(`quilted-${color}-${cells}`, () => {
    const [cx, cy] = cells, w = size, h = Math.round(size * cy / cx * .5);
    const hc = canvas(w, h), hctx = hc.getContext("2d"), img = hctx.createImageData(w, h), D = img.data;
    const cc = canvas(w, h), cctx = cc.getContext("2d"), cimg = cctx.createImageData(w, h), C = cimg.data;
    const col = new THREE.Color(color), dk = new THREE.Color(dark);
    const sx = w / cx, sy = h / cy;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      // Diamond lattice distance: rotate 45° in cell space.
      const u = x / sx, v = y / sy, a = u + v, b = u - v;
      const fa = a - Math.floor(a) - .5, fb = b - Math.floor(b) - .5;
      const edge = Math.min(.5 - Math.abs(fa), .5 - Math.abs(fb)) * 2; // 0 at seams, 1 at centre
      const pillow = Math.pow(Math.max(0, edge), .45);
      const nearest = Math.hypot(fa, fb);
      const button = Math.exp(-Math.pow((Math.hypot(.5 - Math.abs(fa), .5 - Math.abs(fb))) / .06, 2));
      const height = pillow * .85 - button * .4;
      const i = (y * w + x) * 4, hv = Math.max(0, Math.min(255, height * 255));
      D[i] = D[i + 1] = D[i + 2] = hv; D[i + 3] = 255;
      const shade = .55 + .45 * pillow + (nearest < .02 ? 0 : 0);
      const cr = dk.r + (col.r - dk.r) * shade, cg = dk.g + (col.g - dk.g) * shade, cb = dk.b + (col.b - dk.b) * shade;
      C[i] = cr * 255; C[i + 1] = cg * 255; C[i + 2] = cb * 255; C[i + 3] = 255;
    }
    hctx.putImageData(img, 0, 0); cctx.putImageData(cimg, 0, 0);
    return {map: tex(cc), normalMap: tex(normalFromHeight(hc, 3.2), {srgb: false})};
  });
}

// Woven dark wall fabric / textured panel.

