import * as THREE from 'three';

// Shared helpers for the Warehouse Run and Harbor Docks prop families: a merging mesh builder (many coloured boxes /
// cylinders become one draw call per material layer), guarded canvas textures (Node tests have no DOM) and tiny RNG.

export const hasDom = typeof document !== 'undefined';
export const rng = (seed) => {
  let s = (seed >>> 0) || 1;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};
export const frac = (v) => v - Math.floor(v);
export const h2 = (x, z, n = 0) => frac(Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453);
export const hexStr = (c) => `#${(c & 0xffffff).toString(16).padStart(6, '0')}`;
export const shade = (hex, f) => new THREE.Color(hex).multiplyScalar(f).getHex();

// Canvas texture, or null without a DOM. `draw(ctx, w, h)`.
export function canvasTex(w, h, draw, { repeat = true, srgb = true, aniso = 8, key } = {}) {
  if (!hasDom) return null;
  if (key && TEX.has(key)) return TEX.get(key);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  if (key) TEX.set(key, t);
  return t;
}
const TEX = new Map();

// Radial blob (soft shadow / glow): white centre fading out.
export const blobTex = () => canvasTex(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.5, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
}, { repeat: false, key: 'blob' });

const unit = new Map();
const nonIndexed = (key, make) => {
  if (!unit.has(key)) { const g = make().toNonIndexed(); unit.set(key, { pos: g.attributes.position.array, nor: g.attributes.normal.array }); }
  return unit.get(key);
};
const UNIT = {
  box: () => nonIndexed('box', () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)),
  cyl: () => nonIndexed('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 10).translate(0, 0.5, 0)),
  cone: () => nonIndexed('cone', () => new THREE.ConeGeometry(1, 1, 10).translate(0, 0.5, 0)),
  sph: () => nonIndexed('sph', () => new THREE.SphereGeometry(1, 10, 7)),
};

const LAYERS = {
  solid: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.04 }),
  metal: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.55 }),
  gloss: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.1 }),
  glow: () => new THREE.MeshBasicMaterial({ vertexColors: true }),
  glass: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.38, depthWrite: false }),
  // Flat ground marks: opaque with a depth offset so they never tie with the floor.
  decal: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  shade: () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -1.5 }),
  add: () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true }),
};
const LAYER_MATS = {};
const layerMat = (k) => (LAYER_MATS[k] ??= LAYERS[k]());
const CASTERS = new Set(['solid', 'metal', 'gloss']);

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), N3 = new THREE.Matrix3(), V = new THREE.Vector3(), C = new THREE.Color();

export class Mesher {
  constructor() { this.l = {}; }

  layer(k) { return (this.l[k] ??= { pos: [], nor: [], col: [], uv: null }); }

  // Append a unit primitive transformed by scale/rotation/position, flat-coloured (with optional per-primitive jitter).
  prim(kind, sx, sy, sz, x, y, z, color, o = {}) {
    const L = this.layer(o.layer ?? 'solid'), u = UNIT[kind]();
    E.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ');
    Q.setFromEuler(E);
    M.compose(P3.set(x, y, z), Q, S3.set(sx, sy, sz));
    N3.getNormalMatrix(M);
    C.set(color);
    if (o.k) C.multiplyScalar(o.k);
    const top = o.top;
    for (let i = 0; i < u.pos.length; i += 3) {
      V.set(u.pos[i], u.pos[i + 1], u.pos[i + 2]);
      if (top != null && (kind === 'cyl' || kind === 'box')) { const f = 1 + (top - 1) * V.y; V.x *= f; V.z *= f; }
      V.applyMatrix4(M);
      L.pos.push(V.x, V.y, V.z);
      V.set(u.nor[i], u.nor[i + 1], u.nor[i + 2]).applyMatrix3(N3).normalize();
      L.nor.push(V.x, V.y, V.z);
      // `shade` factor darkens the lower vertices a touch for cheap ambient occlusion.
      const ao = o.ao ? 1 - o.ao * (1 - Math.min(1, u.pos[i + 1])) : 1;
      L.col.push(C.r * ao, C.g * ao, C.b * ao);
    }
    return this;
  }

  // Bottom-centred box (w, h, d) at (x, y = base, z).
  box(w, h, d, x, y, z, c, o) { return this.prim('box', w, h, d, x, y, z, c, o); }
  // Vertical cylinder, bottom-centred; `top` ratio tapers it.
  cyl(rx, h, rz, x, y, z, c, o) { return this.prim('cyl', rx, h, rz, x, y, z, c, o); }
  cone(rx, h, rz, x, y, z, c, o) { return this.prim('cone', rx, h, rz, x, y, z, c, o); }
  sph(rx, ry, rz, x, y, z, c, o) { return this.prim('sph', rx, ry, rz, x, y, z, c, o); }
  // Cylinder lying along x / z, centred at (x, y, z).
  cylX(len, r, x, y, z, c, o = {}) { return this.prim('cyl', r, len, r, x - len / 2, y, z, c, { ...o, rz: -Math.PI / 2, pivot: true }); }
  cylZ(len, r, x, y, z, c, o = {}) { return this.prim('cyl', r, len, r, x, y, z - len / 2, c, { ...o, rx: Math.PI / 2 }); }

  // Flat horizontal quad (w x d) on the ground at height y; drawn in `layer` (default decal).
  quad(w, d, x, y, z, c, o = {}) {
    const L = this.layer(o.layer ?? 'decal');
    C.set(c);
    const hw = w / 2, hd = d / 2, ca = Math.cos(o.ry ?? 0), sa = Math.sin(o.ry ?? 0);
    const pt = (px, pz) => [x + px * ca + pz * sa, y, z - px * sa + pz * ca];
    const [a, b, e, f] = [pt(-hw, -hd), pt(hw, -hd), pt(hw, hd), pt(-hw, hd)];
    for (const v of [a, f, e, a, e, b]) { L.pos.push(...v); L.nor.push(0, 1, 0); L.col.push(C.r, C.g, C.b); }
    return this;
  }

  // Additive light cone: bright at the top, fading to nothing at the bottom (rTop/rBot radii, height h, base y).
  glowCone(rTop, rBot, h, x, y, z, c, power = 1, seg = 10) {
    const L = this.layer('add');
    C.set(c).multiplyScalar(power);
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const t0 = [x + Math.cos(a0) * rTop, y + h, z + Math.sin(a0) * rTop], t1 = [x + Math.cos(a1) * rTop, y + h, z + Math.sin(a1) * rTop];
      const b0 = [x + Math.cos(a0) * rBot, y, z + Math.sin(a0) * rBot], b1 = [x + Math.cos(a1) * rBot, y, z + Math.sin(a1) * rBot];
      for (const [v, k] of [[t0, 1], [b0, 0], [b1, 0], [t0, 1], [b1, 0], [t1, 1]]) { L.pos.push(...v); L.nor.push(0, 1, 0); L.col.push(C.r * k, C.g * k, C.b * k); }
    }
    return this;
  }

  // Additive floor pool: full colour in the centre, fading to nothing at radius r.
  pool(r, x, y, z, c, power = 1, seg = 16, sx = 1, sz = 1) {
    const L = this.layer('add');
    C.set(c).multiplyScalar(power);
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      for (const [px, pz, k] of [[x, z, 1], [x + Math.cos(a0) * r * sx, z + Math.sin(a0) * r * sz, 0], [x + Math.cos(a1) * r * sx, z + Math.sin(a1) * r * sz, 0]]) {
        L.pos.push(px, y, pz); L.nor.push(0, 1, 0); L.col.push(C.r * k, C.g * k, C.b * k);
      }
    }
    return this;
  }

  // Additive vertical quad (shaft) from (x0, y0, z0) to (x1, y1, z1) over `width`: bright at the top end, 0 at the bottom.
  shaft(width, x0, y0, z0, x1, y1, z1, c, power = 1, ry = 0) {
    const L = this.layer('add');
    C.set(c).multiplyScalar(power);
    const ca = Math.cos(ry) * width / 2, sa = Math.sin(ry) * width / 2;
    const top = [[x1 - ca, y1, z1 + sa], [x1 + ca, y1, z1 - sa]], bot = [[x0 - ca, y0, z0 + sa], [x0 + ca, y0, z0 - sa]];
    for (const [v, k] of [[top[0], 1], [bot[0], 0], [bot[1], 0], [top[0], 1], [bot[1], 0], [top[1], 1]]) { L.pos.push(...v); L.nor.push(0, 1, 0); L.col.push(C.r * k, C.g * k, C.b * k); }
    return this;
  }

  // Add all layers to `group`; returns the meshes by layer name.
  build(group, { cast = true } = {}) {
    const out = {};
    for (const [k, L] of Object.entries(this.l)) {
      if (!L.pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(L.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(L.nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(L.col, 3));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, layerMat(k));
      m.castShadow = cast && CASTERS.has(k);
      m.receiveShadow = k === 'solid' || k === 'metal' || k === 'gloss';
      m.name = `merged-${k}`;
      group.add(m);
      out[k] = m;
    }
    return out;
  }
}

// Plane mesh with a texture (flat on the ground when `flat`), UVs spanning repeat x/y; materials are per-call.
export function texPlane(w, d, tex, { repeatX = 1, repeatY = 1, flat = true, offset = 0, y = 0, rough = 0.9, opacity = 1, color = 0xffffff, basic = false, emissive } = {}) {
  const geo = new THREE.PlaneGeometry(w, d);
  if (flat) geo.rotateX(-Math.PI / 2);
  const map = tex ? tex.clone() : null;
  if (map) { map.repeat.set(repeatX, repeatY); map.needsUpdate = true; }
  const mat = basic ? new THREE.MeshBasicMaterial({ color, map }) : new THREE.MeshStandardMaterial({ color, map, roughness: rough, metalness: 0.02 });
  if (emissive != null && !basic) { mat.emissive = new THREE.Color(emissive); mat.emissiveMap = map; mat.emissiveIntensity = 0.5; }
  if (opacity < 1) { mat.transparent = true; mat.opacity = opacity; mat.depthWrite = false; }
  if (offset) { mat.polygonOffset = true; mat.polygonOffsetFactor = -offset; mat.polygonOffsetUnits = -offset; }
  const m = new THREE.Mesh(geo, mat);
  m.position.y = y;
  m.receiveShadow = true;
  return m;
}

// Soft contact-shadow blobs under a list of rects [x, z, w, d] (one merged mesh, texture alpha).
export function contactShadows(rects, { y = 0.026, opacity = 0.34, grow = 0.5 } = {}) {
  const pos = [], uv = [];
  for (const [x, z, w, d] of rects) {
    const hw = w / 2 + grow, hd = d / 2 + grow;
    const v = [[x - hw, z - hd, 0, 0], [x + hw, z - hd, 1, 0], [x + hw, z + hd, 1, 1], [x - hw, z + hd, 0, 1]];
    for (const i of [0, 3, 2, 0, 2, 1]) { pos.push(v[i][0], y, v[i][1]); uv.push(v[i][2], 1 - v[i][3]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const mat = new THREE.MeshBasicMaterial({ color: 0x0b0d14, map: blobTex(), transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -1.5 });
  return new THREE.Mesh(g, mat);
}
