import * as THREE from 'three';

// Shared toolkit for the Street Circuit / Metro Plaza polish: a merged-geometry builder (one draw call per material
// bucket instead of one per box), procedural canvas textures (asphalt, concrete, tiles, brick, windows, signs, maps)
// and the shared traffic-light clock. Textures are skipped when there is no DOM (node tests) so builders still run.

const HAS_DOM = typeof document !== 'undefined';
export const frac = (v) => v - Math.floor(v);
export const hash = (x, z = 0, n = 0) => frac(Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453);
export const tint = (hex, f) => new THREE.Color(hex).multiplyScalar(f).getHex();
export const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

// ---------------------------------------------------------------- canvas textures
const texCache = new Map();
function canvasTexture(key, w, h, draw, { repeat = true, aniso = 8 } = {}) {
  if (!HAS_DOM) return null;
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set(key, t);
  return t;
}
// Per-pixel speckle noise layered on whatever is already drawn.
function speckle(ctx, w, h, amount, seed = 1) {
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < w * h; i++) {
    const n = (hash(i % w, (i / w) | 0, seed) - 0.5) * amount;
    d[i * 4] += n; d[i * 4 + 1] += n; d[i * 4 + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

// 16 m repeat of worn asphalt: base grey, speckle, a few cracks and patch rectangles.
export const asphaltTex = () => canvasTexture('asphalt', 512, 512, (g, w, h) => {
  g.fillStyle = '#4a4f57'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i++) {
    g.fillStyle = `rgba(${hash(i, 1) > 0.5 ? '30,34,40' : '86,90,96'},0.16)`;
    g.fillRect(hash(i, 2) * w, hash(i, 3) * h, 40 + hash(i, 4) * 120, 30 + hash(i, 5) * 90);
  }
  speckle(g, w, h, 26, 3);
  g.strokeStyle = 'rgba(20,22,26,0.5)'; g.lineWidth = 1.2;
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    let x = hash(i, 9) * w, y = hash(i, 8) * h;
    g.moveTo(x, y);
    for (let k = 0; k < 7; k++) { x += (hash(i, k, 7) - 0.4) * 38; y += (hash(i, k, 6) - 0.5) * 30; g.lineTo(x, y); }
    g.stroke();
  }
});

// Sidewalk slabs: 2 m squares (256 px per 2 m), subtle per-slab tone, hairline joints, speckle.
export const concreteTex = (tone = '#b8b4a8') => canvasTexture(`concrete${tone}`, 512, 512, (g, w, h) => {
  g.fillStyle = tone; g.fillRect(0, 0, w, h);
  const n = 4, s = w / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${hash(i, j) > 0.5 ? '255,255,255' : '40,40,50'},${0.02 + hash(i, j, 2) * 0.07})`;
    g.fillRect(i * s, j * s, s, s);
  }
  speckle(g, w, h, 16, 5);
  g.strokeStyle = 'rgba(70,68,64,0.55)'; g.lineWidth = 2;
  for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); }
});

// Plaza paving: 2 m repeat of a 4x4 tile grid with alternating light/dark tones, grout and wear.
export const tileTex = (a = '#cfcbbd', b = '#bcb8aa') => canvasTexture(`tile${a}${b}`, 512, 512, (g, w, h) => {
  const n = 4, s = w / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    g.fillStyle = (i + j) % 2 ? a : b; g.fillRect(i * s, j * s, s, s);
    g.fillStyle = `rgba(255,255,255,${hash(i, j, 3) * 0.08})`; g.fillRect(i * s, j * s, s, s);
    g.fillStyle = `rgba(0,0,0,${hash(i, j, 4) * 0.06})`; g.fillRect(i * s + 6, j * s + 6, s - 12, s - 12);
  }
  speckle(g, w, h, 14, 7);
  g.strokeStyle = 'rgba(90,86,78,0.7)'; g.lineWidth = 3;
  for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); }
});

// Plaza centrepiece: compass rose / concentric rings in two stone tones on a 512 square (maps onto one decal).
export const plazaInlayTex = () => canvasTexture('inlay', 1024, 1024, (g, w) => {
  const c = w / 2;
  g.fillStyle = '#d6d0bf'; g.fillRect(0, 0, w, w);
  speckle(g, w, w, 10, 11);
  const ring = (r0, r1, col) => { g.fillStyle = col; g.beginPath(); g.arc(c, c, r1, 0, Math.PI * 2); g.arc(c, c, r0, 0, Math.PI * 2, true); g.fill('evenodd'); };
  ring(c * 0.93, c * 0.99, '#6d7f86'); ring(c * 0.8, c * 0.86, '#a49a84'); ring(c * 0.46, c * 0.5, '#6d7f86'); ring(c * 0.18, c * 0.22, '#a49a84');
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2, long = k % 4 === 0, r1 = long ? c * 0.78 : c * 0.62;
    g.fillStyle = long ? '#6d7f86' : '#b9ae92';
    g.beginPath(); g.moveTo(c + Math.cos(a - 0.07) * c * 0.22, c + Math.sin(a - 0.07) * c * 0.22); g.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1); g.lineTo(c + Math.cos(a + 0.07) * c * 0.22, c + Math.sin(a + 0.07) * c * 0.22); g.fill();
  }
  g.strokeStyle = 'rgba(90,86,78,0.35)'; g.lineWidth = 2;
  for (let i = 0; i <= 16; i++) { g.beginPath(); g.moveTo(i * w / 16, 0); g.lineTo(i * w / 16, w); g.stroke(); g.beginPath(); g.moveTo(0, i * w / 16); g.lineTo(w, i * w / 16); g.stroke(); }
}, { repeat: false });

// Running-bond brick, 2 m x 2 m repeat (tinted by vertex colour).
export const brickTex = () => canvasTexture('brick', 512, 512, (g, w, h) => {
  g.fillStyle = '#c9c0b4'; g.fillRect(0, 0, w, h);
  const rows = 16, bw = w / 6, bh = h / rows;
  for (let r = 0; r < rows; r++) for (let i = -1; i < 7; i++) {
    const x = i * bw + (r % 2 ? bw / 2 : 0), tone = 0.78 + hash(i, r, 5) * 0.34;
    g.fillStyle = `rgb(${200 * tone},${150 * tone},${128 * tone})`;
    g.fillRect(x + 2, r * bh + 2, bw - 4, bh - 4);
  }
  speckle(g, w, h, 14, 13);
});

// Tower windows for distant buildings: 4 m x 3.6 m cell with a dark pane and a few warm lit ones.
export const windowTex = () => canvasTexture('windows', 256, 256, (g, w, h) => {
  g.fillStyle = '#9aa4ae'; g.fillRect(0, 0, w, h);
  const cols = 4, rows = 4, cw = w / cols, ch = h / rows;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const lit = hash(i, j, 3) > 0.82;
    g.fillStyle = lit ? '#ffe6a8' : `rgb(${52 + hash(i, j) * 26},${70 + hash(i, j) * 28},${92 + hash(i, j) * 30})`;
    g.fillRect(i * cw + cw * 0.18, j * ch + ch * 0.2, cw * 0.64, ch * 0.6);
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(i * cw + cw * 0.18, j * ch + ch * 0.2, cw * 0.64, ch * 0.12);
  }
});

// Shop / station signage atlas: 4 columns x 8 rows of 256 x 64 cells.
export const SIGNS = [
  ['BAKERY', '#f2c14e', '#5a2d0c'], ['BOOKS', '#2f5d62', '#f4ead2'], ['PIZZA', '#d94f3d', '#fff4dc'], ['CAFE', '#4a3426', '#f6e3c3'],
  ['PHARMACY', '#f4f4f0', '#2a8a4a'], ['DELI', '#e8665c', '#fff6e8'], ['FLOWERS', '#e48fb0', '#3a2a40'], ['TAILOR', '#3f4f7a', '#f2e8d0'],
  ['RECORDS', '#1d1f26', '#f2c14e'], ['NOODLES', '#c43d2f', '#ffe9a8'], ['HARDWARE', '#2e6b3a', '#f6f3e2'], ['BIKES', '#3fa3a5', '#102a2c'],
  ['NEWS', '#e9e2d0', '#243a5a'], ['LAUNDRY', '#8fc1e3', '#16324a'], ['TOYS', '#f08f4a', '#3a1d0a'], ['OPTICIAN', '#5a4a8a', '#f4f0ff'],
  ['METRO', '#1f4aa8', '#ffffff'], ['EXIT', '#1c7a46', '#ffffff'], ['TICKETS', '#e2e6ea', '#243a5a'], ['TRAINS', '#243a5a', '#ffd54a'],
  ['FOOD TRUCK', '#e8d44a', '#4a1c10'], ['TACOS', '#d9482f', '#fff1c8'], ['STAGE', '#2a2438', '#ffd54a'], ['MARKET', '#4f8f4a', '#fff7e0'],
  ['BUS', '#e8c63a', '#1a1a1a'], ['TAXI', '#f2c933', '#1a1a1a'], ['GARAGE', '#6c7480', '#f4f4f4'], ['HOTEL', '#7a2f3a', '#f6e4b0'],
  ['BANK', '#2c4a38', '#e8d9a0'], ['BAR', '#2a1f1a', '#ff9d5c'], ['GALLERY', '#f1f1ee', '#222222'], ['DINER', '#cf3a3a', '#fff'],
];
const SC = 4, SR = 8;
export const signCell = (name) => {
  const i = Math.max(0, SIGNS.findIndex((s) => s[0] === name));
  return [(i % SC) / SC, 1 - (Math.floor(i / SC) + 1) / SR, (i % SC + 1) / SC, 1 - Math.floor(i / SC) / SR];
};
export const signAtlas = () => canvasTexture('signs', 1024, 512, (g, w, h) => {
  const cw = w / SC, ch = h / SR;
  SIGNS.forEach(([name, bg, fg], k) => {
    const x = (k % SC) * cw, y = Math.floor(k / SC) * ch;
    g.fillStyle = bg; g.fillRect(x, y, cw, ch);
    g.strokeStyle = fg; g.lineWidth = 3; g.strokeRect(x + 5, y + 5, cw - 10, ch - 10);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 40;
    g.font = `800 ${size}px Georgia, 'Trebuchet MS', sans-serif`;
    while (g.measureText(name).width > cw - 30 && size > 14) { size -= 2; g.font = `800 ${size}px Georgia, 'Trebuchet MS', sans-serif`; }
    g.fillText(name, x + cw / 2, y + ch / 2 + 2);
  });
}, { repeat: false });

// Clock face (white dial, roman-style ticks) and a stylised subway map.
export const clockTex = () => canvasTexture('clock', 256, 256, (g) => {
  g.fillStyle = '#f6f1df'; g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#2b3138'; g.lineWidth = 8; g.stroke();
  g.lineWidth = 6;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2, r0 = k % 3 === 0 ? 92 : 104;
    g.beginPath(); g.moveTo(128 + Math.sin(a) * r0, 128 - Math.cos(a) * r0); g.lineTo(128 + Math.sin(a) * 114, 128 - Math.cos(a) * 114); g.stroke();
  }
}, { repeat: false });

export const mapTex = () => canvasTexture('subwaymap', 512, 320, (g, w, h) => {
  g.fillStyle = '#f4f1e6'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1f4aa8'; g.fillRect(0, 0, w, 44);
  g.fillStyle = '#fff'; g.font = '800 28px Georgia, sans-serif'; g.textBaseline = 'middle'; g.fillText('METRO', 16, 24);
  const lines = [['#e8483a', [[40, 270], [150, 190], [260, 190], [340, 110], [470, 110]]], ['#2fa05a', [[60, 100], [160, 150], [260, 190], [330, 260], [470, 280]]], ['#f2b632', [[40, 190], [120, 230], [260, 190], [380, 190], [470, 200]]], ['#8a58c8', [[250, 70], [260, 190], [250, 300]]]];
  g.lineWidth = 10; g.lineCap = g.lineJoin = 'round';
  for (const [col, pts] of lines) {
    g.strokeStyle = col; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  }
  g.fillStyle = '#fff'; g.strokeStyle = '#222'; g.lineWidth = 4;
  for (const [, pts] of lines) for (const [x, y] of pts) { g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill(); g.stroke(); }
  g.beginPath(); g.arc(260, 190, 12, 0, Math.PI * 2); g.fill(); g.stroke();
}, { repeat: false });

// Dashed-sky equirect backdrop: vertical gradient, a soft sun bloom and a few cloud puffs.
export const skyTex = (top, mid, horizon, glow, sunU = 0.3) => canvasTexture(`sky${top}${mid}${horizon}${glow}`, 1024, 512, (g, w, h) => {
  const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, hex(top)); gr.addColorStop(0.32, hex(mid)); gr.addColorStop(0.5, hex(horizon)); gr.addColorStop(0.58, hex(horizon)); gr.addColorStop(1, hex(mix(horizon, 0x6a625a, 0.5)));
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const bloom = g.createRadialGradient(w * sunU, h * 0.4, 4, w * sunU, h * 0.4, h * 0.42);
  bloom.addColorStop(0, `${hex(glow)}`); bloom.addColorStop(1, 'rgba(255,255,255,0)');
  g.globalAlpha = 0.55; g.fillStyle = bloom; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
  for (let i = 0; i < 16; i++) {
    const x = hash(i, 1) * w, y = h * (0.22 + hash(i, 2) * 0.2), s = 30 + hash(i, 3) * 60;
    g.fillStyle = 'rgba(255,255,255,0.11)';
    for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(x + (k - 2) * s * 0.5, y + hash(i, k) * 6, s * 0.8, s * 0.22, 0, 0, Math.PI * 2); g.fill(); }
  }
}, { repeat: false, aniso: 1 });

// ---------------------------------------------------------------- materials
// Every bucket name maps to a shared material; `build({ fade })` clones them so wall-fading stays per object.
const M = {};
const stdVC = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.04, ...o });
function mats() {
  if (M.solid) return M;
  M.solid = stdVC();
  M.metal = stdVC({ roughness: 0.4, metalness: 0.55 });
  M.glass = stdVC({ roughness: 0.12, metalness: 0.35 });
  M.glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  M.brick = stdVC({ map: brickTex(), roughness: 0.92 });
  M.sign = new THREE.MeshStandardMaterial({ map: signAtlas(), emissiveMap: signAtlas(), emissive: 0xffffff, emissiveIntensity: 0.28, roughness: 0.6 });
  M.clock = new THREE.MeshStandardMaterial({ map: clockTex(), emissiveMap: clockTex(), emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.5 });
  M.map = new THREE.MeshStandardMaterial({ map: mapTex(), emissiveMap: mapTex(), emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.55 });
  M.windows = stdVC({ map: windowTex(), roughness: 0.7 });
  for (const [k, off] of [['decal1', 2.2], ['decal2', 2.5], ['decal3', 2.8]]) {
    M[k] = stdVC({ roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -off, polygonOffsetUnits: -off });
  }
  for (const [k, map, off] of [['walk', concreteTex(), 2.2], ['road', asphaltTex(), 2.5], ['tiles', tileTex(), 2.2], ['inlay', plazaInlayTex(), 2.5]]) {
    M[k] = stdVC({ map, roughness: k === 'road' ? 0.88 : 0.78, polygonOffset: true, polygonOffsetFactor: -off, polygonOffsetUnits: -off });
  }
  M.sheen = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.55, polygonOffset: true, polygonOffsetFactor: -2.9, polygonOffsetUnits: -2.9 });
  return M;
}
const NO_CAST = new Set(['glass', 'glow', 'decal1', 'decal2', 'decal3', 'sheen', 'walk', 'road', 'tiles', 'inlay']);
// Extra shared materials (traffic lamps, ...) are registered by name; they are never cloned.
export function registerMaterial(name, material) { mats(); M[name] = material; }

// ---------------------------------------------------------------- Kit
const TPL = {};
function tpl(key, make) {
  if (!TPL[key]) { const g = make(); g.computeBoundingBox(); TPL[key] = g; }
  return TPL[key];
}
const T = {
  box: () => tpl('box', () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)),
  cyl: (seg = 12, top = 1) => tpl(`cyl${seg}:${top}`, () => new THREE.CylinderGeometry(top, 1, 1, seg).translate(0, 0.5, 0)),
  frus: (top) => tpl(`frus${top}`, () => new THREE.CylinderGeometry(top, 1, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0)),
  cone: (seg = 8) => tpl(`cone${seg}`, () => new THREE.ConeGeometry(1, 1, seg).translate(0, 0.5, 0)),
  sph: () => tpl('sph', () => new THREE.SphereGeometry(1, 10, 7)),
  quad: () => tpl('quad', () => new THREE.PlaneGeometry(1, 1)),
  flat: () => tpl('flat', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)),
  disc: (seg = 32) => tpl(`disc${seg}`, () => new THREE.CircleGeometry(1, seg).rotateX(-Math.PI / 2)),
  ring: (k, seg = 40) => tpl(`ring${k}:${seg}`, () => new THREE.RingGeometry(k, 1, seg).rotateX(-Math.PI / 2)),
};
export { T as TPLS };

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color(), _c2 = new THREE.Color();

// Lamp meshes created since the last clearLive(); the city 'life' decor animates them.
export const LAMPS = [];
export const LIVE = [];
export const clearLive = () => { LAMPS.length = 0; LIVE.length = 0; };

export class Kit {
  constructor() {
    this.buckets = new Map();
    this.base = new THREE.Matrix4();
    this.stack = [];
    this.lit = [];
  }

  // Everything added inside fn() is placed in a frame at (x, y, z) rotated by ry (radians) about y.
  at(x, y, z, ry, fn) {
    this.stack.push(this.base.clone());
    this.base.multiply(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(1, 1, 1)));
    fn(this);
    this.base.copy(this.stack.pop());
    return this;
  }

  #bucket(name) {
    let b = this.buckets.get(name);
    if (!b) { b = { pos: [], nor: [], uv: [], col: [], idx: [] }; this.buckets.set(name, b); }
    return b;
  }

  // Adds a transformed copy of `geo`. o: mat (bucket), rx/ry/rz, grad (top colour), uv [u0,v0,u1,v1] to remap 0..1 uvs.
  put(geo, color, sx, sy, sz, x, y, z, o = {}) {
    const b = this.#bucket(o.mat ?? (o.glow ? 'glow' : o.glass ? 'glass' : 'solid'));
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), _s.set(sx, sy, sz));
    _m.premultiply(this.base);
    _n.getNormalMatrix(_m);
    const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, base = b.pos.length / 3;
    _c.set(color);
    if (o.grad != null) _c2.set(o.grad);
    const y0 = geo.boundingBox.min.y, y1 = geo.boundingBox.max.y;
    for (let i = 0; i < P.count; i++) {
      _p.fromBufferAttribute(P, i).applyMatrix4(_m);
      b.pos.push(_p.x, _p.y, _p.z);
      _p.fromBufferAttribute(N, i).applyMatrix3(_n).normalize();
      b.nor.push(_p.x, _p.y, _p.z);
      if (U) b.uv.push(o.uv ? o.uv[0] + U.getX(i) * (o.uv[2] - o.uv[0]) : U.getX(i), o.uv ? o.uv[1] + U.getY(i) * (o.uv[3] - o.uv[1]) : U.getY(i));
      else b.uv.push(0, 0);
      if (o.grad != null) {
        const t = (P.getY(i) - y0) / Math.max(1e-6, y1 - y0);
        b.col.push(_c.r + (_c2.r - _c.r) * t, _c.g + (_c2.g - _c.g) * t, _c.b + (_c2.b - _c.b) * t);
      } else b.col.push(_c.r, _c.g, _c.b);
    }
    for (const k of geo.index.array) b.idx.push(base + k);
  }

  // Bottom-centred box w x h x d at (x, y, z).
  box(w, h, d, x, y, z, c, o) { this.put(T.box(), c, w, h, d, x, y, z, o); }
  cyl(rx, h, rz, x, y, z, c, o = {}) { this.put(T.cyl(o.seg ?? 12, o.top ?? 1), c, rx, h, rz, x, y, z, o); }
  // Four-sided frustum: full footprint w x d at the base, `top` = top/base ratio.
  frus(w, h, d, top, x, y, z, c, o) { this.put(T.frus(top), c, w * Math.SQRT1_2, h, d * Math.SQRT1_2, x, y, z, o); }
  // Cylinder lying along x (length len, centred on x), radius r.
  cylX(len, r, x, y, z, c, o = {}) { this.put(T.cyl(o.seg ?? 14), c, r, len, r, x + len / 2, y, z, { rz: Math.PI / 2, ...o }); }
  // Plank of thickness th between two points of the (y, z) profile; width w along x.
  slab(w, th, x, y0, z0, y1, z1, c, o) {
    const len = Math.hypot(y1 - y0, z1 - z0);
    this.box(w, th, len, x, (y0 + y1) / 2 - th / 2, (z0 + z1) / 2, c, { rx: -Math.atan2(y1 - y0, z1 - z0), ...o });
  }
  cone(rx, h, rz, x, y, z, c, o = {}) { this.put(T.cone(o.seg ?? 8), c, rx, h, rz, x, y, z, o); }
  sph(rx, ry, rz, x, y, z, c, o) { this.put(T.sph(), c, rx, ry, rz, x, y, z, o); }
  // Vertical quad facing +z (rotate with ry), centred at (x, y); `mat` selects the textured bucket.
  quad(w, h, x, y, z, c, o) { this.put(T.quad(), c, w, h, 1, x, y, z, o); }
  // Textured ground quad (bucket walk/road/tiles/inlay) tiled every `tile` metres.
  ground(mat, w, d, x, y, z, c, tile = 2, o = {}) { this.put(T.flat(), c, w, 1, d, x, y, z, { mat, uv: [0, 0, w / tile, d / tile], ...o }); }
  // Flat decal slab: thickness 1 cm, offset levels 1 / 2 / 3 map to the decal buckets (see the stack in props.js).
  decal(w, d, x, y, z, c, lvl = 1, o = {}) { this.box(w, 0.01, d, x, y, z, c, { mat: `decal${lvl}`, ...o }); }
  disc(rx, rz, x, y, z, c, o = {}) { this.put(T.disc(o.seg ?? 32), c, rx, 1, rz, x, y, z, o); }
  // Beam between two plan points at height y (width th, height hgt).
  beam(x1, z1, x2, z2, y, th, hgt, c, o = {}) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    this.box(len, hgt, th, (x1 + x2) / 2, y, (z1 + z2) / 2, c, { ry: Math.atan2(-(z2 - z1), x2 - x1), ...o });
  }

  // Finished group: one mesh per bucket. fade = { bounds, h } makes private transparent materials (wall-fade support).
  build({ fade = null, cast = true, shared = false } = {}) {
    const group = new THREE.Group(), M2 = mats(), fadeMats = [];
    for (const [name, b] of this.buckets) {
      if (!b.idx.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      g.setIndex(b.idx);
      let mat = name.startsWith('lamp') ? new THREE.MeshBasicMaterial({ color: lampColour(name, 0) }) : M2[name] ?? M2.solid;
      if (fade && !name.startsWith('lamp')) { mat = mat.clone(); mat.transparent = true; fadeMats.push(mat); }
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = cast && !NO_CAST.has(name);
      mesh.receiveShadow = !name.startsWith('decal') && name !== 'glow';
      if (name.startsWith('lamp')) LAMPS.push(mesh);
      mesh.userData.noCast = !mesh.castShadow;
      if (name.startsWith('lamp')) { mesh.userData.lamp = name; mesh.castShadow = false; mesh.userData.noCast = true; }
      if (shared) mesh.userData.shared = true;
      group.add(mesh);
    }
    if (fade) { group.userData.bounds = fade.bounds; group.userData.h = fade.h; group.userData.fadeMats = fadeMats; }
    return group;
  }
}

// ---------------------------------------------------------------- traffic clock (shared by lights and cars)
// 20 s cycle: axis 0 (east-west) green, amber, all-red; axis 1 (north-south) green, amber, all-red.
export const CYCLE = 20;
export function signal(t) {
  const c = ((t % CYCLE) + CYCLE) % CYCLE;
  const state = (start) => {
    const k = (c - start + CYCLE) % CYCLE;
    return k < 7 ? 'green' : k < 9 ? 'amber' : 'red';
  };
  return [state(0), state(10)];
}
const LAMP_ON = { red: 0xff3b2a, amber: 0xffb020, green: 0x2cf06a };
const LAMP_OFF = { red: 0x3a1410, amber: 0x3a2a0c, green: 0x0e2f1a };
// Lamp bucket names are `lamp<axis><colour>` ('A' = east-west traffic, 'B' = north-south; colour red/amber/green/walk).
export function lampColour(name, t) {
  const axis = name[4] === 'A' ? 0 : 1, kind = name.slice(5), s = signal(t);
  if (kind === 'walk') return s[axis] === 'red' && s[1 - axis] === 'green' ? 0xe8f4ff : 0xff3b2a;
  return s[axis] === kind ? LAMP_ON[kind] : LAMP_OFF[kind];
}
// Sets the colour of every lamp mesh in `meshes` (their materials may have been cloned by the world, so go through the mesh).
export function updateLamps(meshes, t) { for (const m of meshes) m.material.color.setHex(lampColour(m.userData.lamp, t)); }

// Registers `fadeMats`-style bounds on an existing object so it fades like a wall when it blocks the chase camera.
export function makeFadeable(obj, bounds, h) {
  const mats = [];
  obj.traverse((m) => {
    if (!m.isMesh) return;
    m.material = m.material.clone();
    m.material.transparent = true;
    mats.push(m.material);
  });
  obj.userData.bounds = bounds; obj.userData.h = h; obj.userData.fadeMats = mats;
  return obj;
}
