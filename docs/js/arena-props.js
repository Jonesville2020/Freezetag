import * as THREE from 'three';
import { registerProps, tint, lerpHex, hash } from './props.js?v=render3';

// Props and decor for the Indoor Arena (a trampoline-park / ninja-gym hall). Registered into props.js on import.
// Palette: neutral light maple floor with teal / orange / yellow / purple accents on navy and white.
export const TEAL = 0x2fa6a8, ORANGE = 0xf2994a, YELLOW = 0xf5cf47, PURPLE = 0x7b5fc7, NAVY = 0x2b3350, WHITE = 0xf4f1ea, RED = 0xe0524a, GREY = 0x8d97a8;
export const ACCENTS = [TEAL, ORANGE, YELLOW, PURPLE];
const accent = (b, i = 0) => b.prop.accent ?? ACCENTS[(b.v + i) % 4];
const HALL_Y = 12; // top of the hall walls

export const ARENA_TYPES = {
  foam: { w: 1.2, d: 1.2, h: 0.9, cls: 'low', auto: true },
  padWall: { w: 3, d: 0.5, h: 0.9, cls: 'low', traverse: 'vault', sight: false },
  hurdle: { w: 2.6, d: 0.3, h: 0.8, cls: 'low', traverse: 'vault', sight: false },
  balanceBeam: { w: 4, d: 0.5, h: 0.5, cls: 'low', traverse: 'vault', sight: false },
  padBench: { w: 2.4, d: 0.6, h: 0.5, cls: 'low', traverse: 'vault', sight: false },
  slideTube: { w: 3, d: 1.4, h: 1.25, cls: 'mid', traverse: 'slide', sight: false },
  column: { w: 0.7, d: 0.7, h: 2.1, cls: 'tall' },
  rockWall: { w: 4, d: 0.6, h: 2.6, cls: 'tall' },
  lockers: { w: 2.4, d: 0.6, h: 1.9, cls: 'tall' },
  arenaVending: { w: 1, d: 0.9, h: 1.9, cls: 'tall' },
  speaker: { w: 0.9, d: 0.8, h: 1.6, cls: 'mid', auto: true },
  rail: { w: 6, d: 0.1, h: 1, cls: 'low', traverse: 'vault', sight: false },
  // decor
  courtFloor: { w: 52, d: 52, h: 0.05, cls: 'decor', decor: true },
  safetyPad: { w: 64, d: 64, h: 1.6, cls: 'decor', decor: true },
  trampoline: { w: 3, d: 3, h: 0.14, cls: 'decor', decor: true },
  ballPit: { w: 6, d: 5, h: 0.3, cls: 'decor', decor: true },
  foamPit: { w: 5, d: 4, h: 0.3, cls: 'decor', decor: true },
  bleachers: { w: 44, d: 9, h: 3.6, cls: 'decor', decor: true },
  scoreboard: { w: 11, d: 0.9, h: 4, cls: 'decor', decor: true },
  lightRig: { w: 40, d: 1.2, h: 8.5, cls: 'decor', decor: true },
  hall: { w: 91, d: 91, h: HALL_Y, cls: 'decor', decor: true },
  banner: { w: 3, d: 0.1, h: 5, cls: 'decor', decor: true },
  hangNet: { w: 6, d: 0.2, h: 3.5, cls: 'decor', decor: true },
  goalPad: { w: 6, d: 6, h: 2.6, cls: 'decor', decor: true },
};

const box = new THREE.BoxGeometry(1, 1, 1);
const standard = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.7, metalness: o.metal ?? 0.04 });

// Browser-only text textures; Node tests (no DOM) fall back to plain colour.
function canvasTexture(w, h, draw) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const texCache = {};
function dataTexture(key, n, fill, repeatMips = true) {
  if (!texCache[key]) {
    const data = new Uint8Array(n * n * 4);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const c = fill(i, j), k = (j * n + i) * 4;
      data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2]; data[k + 3] = 255;
    }
    const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = repeatMips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    t.generateMipmaps = repeatMips;
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    texCache[key] = t;
  }
  return texCache[key].clone();
}

// 8 planks per 2 m tile with staggered joints and a slight tone variation per plank.
const woodTexture = () => dataTexture('wood', 64, (i, j) => {
  const plank = j >> 3, tone = 0.93 + hash(plank, 3) * 0.07 + hash(plank, (i + plank * 19) >> 5) * 0.03;
  const seam = j % 8 === 0 || (i + plank * 19) % 32 === 0 ? 0.84 : 1;
  const grain = 1 - 0.025 * Math.sin((i + plank * 9) * 0.6);
  const k = tone * seam * grain;
  return [232 * k, 203 * k, 150 * k];
});

const BALLS = [TEAL, ORANGE, YELLOW, PURPLE, RED, WHITE];
const ballTexture = () => dataTexture('balls', 64, (i, j) => {
  const cx = (i % 8) - 3.5, cy = (j % 8) - 3.5, r = Math.hypot(cx, cy);
  const col = new THREE.Color(BALLS[Math.floor(hash(i >> 3, j >> 3, 1) * BALLS.length)]);
  if (r > 4.2) return [30, 36, 60];
  const k = 0.75 + 0.35 * Math.max(0, 1 - Math.hypot(cx + 1.2, cy + 1.2) / 3.5);
  return [col.r * 255 * k, col.g * 255 * k, col.b * 255 * k];
});
const foamTexture = () => dataTexture('foam', 32, (i, j) => {
  const cx = i % 8, cy = j % 8, col = new THREE.Color([PURPLE, TEAL, 0x5a79d8, ORANGE][Math.floor(hash(i >> 3, j >> 3, 2) * 4)]);
  const k = cx === 0 || cy === 0 ? 0.55 : 0.85 + 0.2 * hash(i, j);
  return [col.r * 255 * k, col.g * 255 * k, col.b * 255 * k];
});

function textured(map, repX, repY, o = {}) {
  map.repeat.set(repX, repY);
  const m = new THREE.MeshStandardMaterial({ map, roughness: o.rough ?? 0.5, metalness: o.metal ?? 0.05 });
  if (o.offset) { m.polygonOffset = true; m.polygonOffsetFactor = -o.offset; m.polygonOffsetUnits = -o.offset; }
  return m;
}

function groundPlane(b, w, d, y, material, receive = true) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.castShadow = false;
  m.receiveShadow = receive;
  b.g.add(m);
  return m;
}

// Flat ring / disc decal (inner = 0 for a disc).
function disc(b, inner, outer, y, color, offset, o = {}) {
  const m = new THREE.Mesh(
    inner > 0 ? new THREE.RingGeometry(inner, outer, 64) : new THREE.CircleGeometry(outer, 64),
    new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.5, metalness: 0.04, polygonOffset: true, polygonOffsetFactor: -offset, polygonOffsetUnits: -offset }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(o.x ?? 0, y, o.z ?? 0);
  m.receiveShadow = true;
  b.g.add(m);
  return m;
}

function instanced(parent, geo, mat, items, o = {}) {
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  items.forEach((it, i) => {
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0);
    dummy.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (it.c != null) mesh.setColorAt(i, col.set(it.c));
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = o.cast ?? false;
  mesh.receiveShadow = o.recv ?? false;
  mesh.frustumCulled = false;
  parent.add(mesh);
  return mesh;
}

// Pad-wrapped block: body, lighter top, plinth and a seam stripe. Plinth / stripe stand 1.5 cm proud so no face is coplanar.
function paddedBlock(b, w, d, h, c) {
  const cap = lerpHex(c, 0xffffff, 0.28);
  b.box(w, h - 0.04, d, 0, 0, 0, c, { rough: 0.55 });
  b.box(w - 0.08, 0.04, d - 0.08, 0, h - 0.04, 0, cap, { rough: 0.5 });
  const plinth = Math.min(0.14, h * 0.22);
  b.box(w + 0.03, plinth, d + 0.03, 0, 0, 0, tint(c, 0.66), { rough: 0.8 });
  if (h >= 0.7) b.box(w + 0.03, 0.045, d + 0.03, 0, Math.max(plinth + 0.08, h * 0.55), 0, WHITE, { rough: 0.6 });
}

const B = {
  foam(b, w, d, h) { paddedBlock(b, w, d, h, accent(b)); },

  padWall(b, w, d, h) {
    const c = accent(b, 1), long = w >= d;
    paddedBlock(b, w, d, h, c);
    for (const s of [-1, 0, 1]) {
      if (long ? Math.abs(s) * w * 0.33 > w / 2 - 0.1 : false) continue;
      long ? b.box(0.05, h - 0.03, d + 0.03, s * w * 0.3, 0, 0, tint(c, 0.7), { rough: 0.8 })
        : b.box(w + 0.03, h - 0.03, 0.05, 0, 0, s * d * 0.3, tint(c, 0.7), { rough: 0.8 });
    }
  },

  hurdle(b, w, d, h) {
    const c = accent(b, 2);
    for (const s of [-1, 1]) b.box(0.22, h - 0.05, d, s * (w / 2 - 0.11), 0, 0, NAVY);
    b.box(w - 0.44, 0.16, d - 0.06, 0, h - 0.2, 0, c, { rough: 0.55 });
    b.box(w - 0.44, 0.16, d - 0.06, 0, h * 0.45, 0, lerpHex(c, WHITE, 0.4), { rough: 0.55 });
  },

  balanceBeam(b, w, d, h) {
    for (const s of [-1, 1]) {
      b.box(0.5, h * 0.62, d, s * (w / 2 - 0.35), 0, 0, NAVY);
      b.box(0.5, 0.05, d, s * (w / 2 - 0.35), h * 0.62, 0, GREY);
    }
    b.box(w, 0.16, d - 0.12, 0, h - 0.16, 0, YELLOW, { rough: 0.55 });
    for (let i = 0; i < 5; i++) b.box(0.18, 0.165, d - 0.1, -w / 2 + 0.5 + i * (w - 1) / 4, h - 0.16, 0, ORANGE, { rough: 0.55 });
  },

  padBench(b, w, d, h) {
    for (const s of [-1, 1]) b.box(0.3, h - 0.12, d - 0.1, s * (w / 2 - 0.25), 0, 0, NAVY);
    b.box(w, 0.12, d, 0, h - 0.12, 0, accent(b), { rough: 0.6 });
  },

  slideTube(b, w, d, h) {
    const c = accent(b, 3), under = b.prop.under ?? 0.9;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.2, under, 0.2, sx * (w / 2 - 0.12), 0, sz * (d / 2 - 0.12), NAVY);
    b.box(w, h - under, d, 0, under, 0, c, { rough: 0.55 });
    b.box(w - 0.1, 0.03, d - 0.1, 0, h, 0, lerpHex(c, WHITE, 0.3), { rough: 0.5 });
    for (let i = -1; i <= 1; i += 2) b.box(0.3, h - under - 0.1, d + 0.03, i * w * 0.28, under + 0.05, 0, YELLOW, { rough: 0.6 });
    b.box(w - 0.1, 0.05, d - 0.1, 0, under - 0.05, 0, tint(c, 0.5), { rough: 0.8 });
  },

  column(b, w, d, h) {
    const c = accent(b);
    b.box(w, h - 0.1, d, 0, 0, 0, WHITE, { rough: 0.6 });
    b.box(w + 0.03, 1.25, d + 0.03, 0, 0.12, 0, c, { rough: 0.55 });
    b.box(w + 0.03, 0.12, d + 0.03, 0, 0, 0, NAVY);
    b.box(w + 0.03, 0.1, d + 0.03, 0, h - 0.1, 0, NAVY);
    b.box(w + 0.03, 0.06, d + 0.03, 0, 1.55, 0, tint(c, 0.7), { rough: 0.7 });
  },

  rockWall(b, w, d, h) {
    const c = accent(b);
    b.box(w, h, d - 0.25, 0, 0, -0.125, tint(0x6d7280, 1), { rough: 0.9 });
    b.box(w, 0.3, 0.2, 0, 0, d / 2 - 0.1, c, { rough: 0.6 });
    b.box(w + 0.03, 0.1, d - 0.2, 0, h - 0.1, -0.1, NAVY);
    for (let i = 0; i < 20; i++) {
      const x = (hash(i, 1, b.v) - 0.5) * (w - 0.5), y = 0.55 + hash(i, 2, b.v) * (h - 0.9), s = 0.12 + hash(i, 3, b.v) * 0.12;
      b.box(s, s * 0.8, 0.11, x, y, d / 2 - 0.19 + 0.02, [TEAL, ORANGE, YELLOW, PURPLE, RED, WHITE][Math.floor(hash(i, 4, b.v) * 6)], { rough: 0.7 });
    }
  },

  lockers(b, w, d, h) {
    b.box(w, h, d, 0, 0, 0, NAVY, { rough: 0.6 });
    const n = Math.max(2, Math.round(w / 0.6)), dw = w / n;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + dw * (i + 0.5), c = ACCENTS[i % 4];
      b.box(dw - 0.06, h * 0.45, 0.03, x, 0.1, d / 2 - 0.0, c, { rough: 0.5 });
      b.box(dw - 0.06, h * 0.4, 0.03, x, h * 0.55, d / 2 - 0.0, tint(c, 0.82), { rough: 0.5 });
      b.box(0.04, 0.12, 0.04, x + dw * 0.28, h * 0.5, d / 2 + 0.03, GREY, { metal: 0.5 });
    }
    b.box(w + 0.03, 0.06, d + 0.03, 0, h - 0.06, 0, GREY, { rough: 0.5 });
  },

  arenaVending(b, w, d, h) {
    const c = accent(b);
    b.box(w, h, d - 0.04, 0, 0, -0.02, c, { rough: 0.5 });
    b.box(w * 0.68, h * 0.62, 0.04, -w * 0.08, h * 0.28, d / 2 - 0.02, 0x1a2230, { rough: 0.25 });
    for (let r = 0; r < 4; r++) for (let i = 0; i < 3; i++) {
      b.box(0.14, 0.14, 0.03, -w * 0.08 + (i - 1) * 0.2, h * 0.34 + r * 0.26, d / 2 + 0.01, BALLS[(r * 3 + i) % 6], { rough: 0.5 });
    }
    b.box(w * 0.18, h * 0.45, 0.04, w * 0.36, h * 0.3, d / 2 - 0.02, 0x2a303c);
    b.box(w * 0.7, 0.14, 0.03, 0, h * 0.06, d / 2 + 0.0, 0x161b24);
    b.box(w * 0.9, 0.12, 0.04, 0, h * 0.9, d / 2 - 0.02, 0xfff3b0, { emissive: 0xffe28a });
  },

  speaker(b, w, d, h) {
    b.box(w, h, d, 0, 0, 0, 0x1d2230, { rough: 0.6 });
    b.cylZ(0.04, w * 0.3, w * 0.3, 0, h * 0.28, d / 2 + 0.0, 0x3b4252, { rough: 0.4 });
    b.cylZ(0.04, w * 0.17, w * 0.17, 0, h * 0.72, d / 2 + 0.0, 0x3b4252, { rough: 0.4 });
    b.box(w * 0.2, 0.05, 0.04, 0, h * 0.5, d / 2 - 0.02, ORANGE);
  },

  rail(b, w, d, h) {
    const alongX = w >= d, len = alongX ? w : d, t = Math.min(w, d), n = Math.max(2, Math.round(len / 1.5) + 1);
    for (let i = 0; i < n; i++) {
      const u = -len / 2 + t / 2 + (len - t) * i / (n - 1);
      b.box(t, h - 0.05, t, alongX ? u : 0, 0, alongX ? 0 : u, NAVY);
    }
    const bar = (y, c) => alongX ? b.box(len, 0.06, t * 0.8, 0, y, 0, c) : b.box(t * 0.8, 0.06, len, 0, y, 0, c);
    bar(h - 0.06, YELLOW);
    bar(h * 0.5, TEAL);
    bar(0.12, TEAL);
  },

  // ---- decor ------------------------------------------------------------------------
  courtFloor(b, w, d) {
    // Decal stack: wood (0.02) < painted fills (0.03) < lines (0.04), each with a stronger depth offset.
    groundPlane(b, w, d, 0.02, textured(woodTexture(), w / 2, d / 2, { rough: 0.38, metal: 0.08, offset: 1 }));
    const fillY = 0.03, lineY = 0.04, white = WHITE;
    disc(b, 3.4, 5.6, fillY, ORANGE, 2.5);
    disc(b, 0, 3.4, fillY, TEAL, 2.5);
    disc(b, 5.6, 5.74, lineY, white, 4);
    disc(b, 3.34, 3.46, lineY, white, 4);
    disc(b, 0, 0.5, lineY, white, 4);
    const half = w / 2 - 0.2;
    const line = (lw, ld, x, z, c = white) => b.box(lw, 0.01, ld, x, lineY - 0.005, z, c, { cast: false, offset: 4, rough: 0.45 });
    const fill = (fw, fd, x, z, c) => b.box(fw, 0.01, fd, x, fillY - 0.005, z, c, { cast: false, offset: 2.5, rough: 0.5 });
    // frame, mid lines (stopping at the centre circle) and goal boxes
    for (const s of [-1, 1]) { line(w - 0.4, 0.15, 0, s * half); line(0.15, d - 0.4, s * half, 0); }
    for (const s of [-1, 1]) { line(0.15, half - 5.8, 0, s * ((half + 5.8) / 2)); line(half - 5.8, 0.15, s * ((half + 5.8) / 2), 0); }
    fill(18, 7, 0, -half + 3.8, TEAL); line(18, 0.15, 0, -half + 7.3); line(0.15, 7, -9, -half + 3.8); line(0.15, 7, 9, -half + 3.8);
    fill(14, 4.5, 0, half - 13.2, PURPLE);
    // painted start pads in the four quadrants
    for (const [sx, sz, c] of [[-1, -1, YELLOW], [1, -1, PURPLE], [-1, 1, ORANGE], [1, 1, TEAL]]) {
      disc(b, 0, 2.3, fillY, c, 2.5, { x: sx * 19, z: sz * 6 });
      disc(b, 2.2, 2.34, lineY, white, 4, { x: sx * 19, z: sz * 6 });
    }
  },

  // Coloured padding panels round the inside of the perimeter wall.
  safetyPad(b, w, d, h) {
    const half = w / 2, panel = 2, n = Math.round(w / panel);
    const at = (x, z, sx, sz, i) => {
      const c = ACCENTS[i % 4];
      b.box(sx, h, sz, x, 0, z, c, { rough: 0.6 });
      b.box(sx + (sx > sz ? 0 : 0.03), 0.1, sz + (sx > sz ? 0.03 : 0), x, h, z, tint(c, 0.7), { rough: 0.8 });
    };
    for (let i = 0; i < n; i++) {
      const u = -half + panel * (i + 0.5);
      at(u, -half + 0.15, panel - 0.06, 0.3, i);
      at(u, half - 0.15, panel - 0.06, 0.3, i + 2);
      at(-half + 0.15, u, 0.3, panel - 0.06, i + 1);
      at(half - 0.15, u, 0.3, panel - 0.06, i + 3);
    }
  },

  trampoline(b, w, d) {
    const frame = b.prop.accent ?? NAVY;
    b.box(w, 0.14, 0.3, 0, 0, -d / 2 + 0.15, frame, { cast: false });
    b.box(w, 0.14, 0.3, 0, 0, d / 2 - 0.15, frame, { cast: false });
    b.box(0.3, 0.14, d - 0.6, -w / 2 + 0.15, 0, 0, frame, { cast: false });
    b.box(0.3, 0.14, d - 0.6, w / 2 - 0.15, 0, 0, frame, { cast: false });
    b.box(w - 0.6, 0.1, d - 0.6, 0, 0, 0, 0x2a2f3a, { rough: 0.35, cast: false });
    b.box(w - 0.6, 0.03, 0.06, 0, 0.1, 0, YELLOW, { cast: false });
    b.box(0.06, 0.03, d - 0.6, 0, 0.1, 0, YELLOW, { cast: false });
  },

  ballPit(b, w, d) {
    const rim = (x, z, sx, sz) => b.box(sx, 0.32, sz, x, 0, z, b.prop.accent ?? PURPLE, { rough: 0.55 });
    rim(0, -d / 2 + 0.14, w, 0.28); rim(0, d / 2 - 0.14, w, 0.28); rim(-w / 2 + 0.14, 0, 0.28, d - 0.56); rim(w / 2 - 0.14, 0, 0.28, d - 0.56);
    groundPlane(b, w - 0.56, d - 0.56, 0.24, textured(ballTexture(), (w - 0.56) / 0.7, (d - 0.56) / 0.7, { rough: 0.4 }));
    for (let i = 0; i < 14; i++) {
      b.sph(0.11, 0.11, 0.11, (hash(i, 1, b.v) - 0.5) * (w - 0.9), 0.3, (hash(i, 2, b.v) - 0.5) * (d - 0.9), BALLS[i % 6], { rough: 0.35, cast: false });
    }
  },

  foamPit(b, w, d) {
    const rim = (x, z, sx, sz) => b.box(sx, 0.3, sz, x, 0, z, b.prop.accent ?? ORANGE, { rough: 0.55 });
    rim(0, -d / 2 + 0.14, w, 0.28); rim(0, d / 2 - 0.14, w, 0.28); rim(-w / 2 + 0.14, 0, 0.28, d - 0.56); rim(w / 2 - 0.14, 0, 0.28, d - 0.56);
    groundPlane(b, w - 0.56, d - 0.56, 0.22, textured(foamTexture(), (w - 0.56) / 0.8, (d - 0.56) / 0.8, { rough: 0.7 }));
    for (let i = 0; i < 10; i++) {
      const s = 0.3 + hash(i, 3, b.v) * 0.2;
      b.box(s, s, s, (hash(i, 1, b.v) - 0.5) * (w - 1), 0.2, (hash(i, 2, b.v) - 0.5) * (d - 1), [PURPLE, TEAL, 0x5a79d8, ORANGE][i % 4], { rough: 0.7, ry: hash(i, 4, b.v) * 3, cast: false });
    }
  },

  // Tiered seating rising away from the arena (local +z is the front row). Fades when it blocks the camera.
  bleachers(b, w, d, h) {
    const rows = 6, rd = d / rows, mats = [];
    const mat = (c, o) => { const m = standard(c, o); m.transparent = true; mats.push(m); return m; };
    const seat = mat(0xd9dde8, { rough: 0.6 }), riser = mat(NAVY, { rough: 0.7 }), stripe = mat(accent(b), { rough: 0.6 });
    const people = [];
    for (let i = 0; i < rows; i++) {
      const top = ((i + 1) * h) / rows, z = d / 2 - rd * (i + 0.5);
      const step = new THREE.Mesh(box, riser);
      step.scale.set(w, top, rd); step.position.set(0, top / 2, z);
      const slab = new THREE.Mesh(box, seat);
      slab.scale.set(w - 0.2, 0.06, rd - 0.05); slab.position.set(0, top + 0.03, z);
      const band = new THREE.Mesh(box, stripe);
      band.scale.set(w + 0.03, 0.2, rd + 0.03); band.position.set(0, top - 0.3, z + 0.0);
      for (const m of [step, slab, band]) { m.castShadow = m === step; m.receiveShadow = true; b.g.add(m); }
      for (let k = 0; k < Math.floor(w / 1.1); k++) {
        if (hash(i, k, b.v) < 0.45) continue;
        people.push({ x: -w / 2 + 0.7 + k * 1.1 + (hash(k, i, 9) - 0.5) * 0.2, y: top + 0.06, z: z - 0.1, c: [TEAL, ORANGE, YELLOW, PURPLE, RED, WHITE, 0x5a79d8][Math.floor(hash(i, k, 5) * 7)], s: 0.9 + hash(i, k, 6) * 0.25 });
      }
    }
    const shirt = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }); shirt.transparent = true; mats.push(shirt);
    const skin = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }); skin.transparent = true; mats.push(skin);
    const tones = [0xf1c9a5, 0xd9a47a, 0x9a6a47, 0xf6d7bd];
    instanced(b.g, box, shirt, people.map((p) => ({ x: p.x, y: p.y + 0.35 * p.s, z: p.z, sx: 0.45 * p.s, sy: 0.7 * p.s, sz: 0.3, c: p.c })), { cast: true });
    instanced(b.g, new THREE.SphereGeometry(1, 8, 6), skin, people.map((p, i) => ({ x: p.x, y: p.y + 0.9 * p.s, z: p.z, sx: 0.15 * p.s, sy: 0.17 * p.s, sz: 0.15 * p.s, c: tones[i % 4] })));
    const rot = (((b.prop.rot ?? 0) % 360) + 360) % 360, swap = rot === 90 || rot === 270;
    const bw = (swap ? d : w) / 2, bd = (swap ? w : d) / 2;
    b.g.userData.bounds = { minX: b.prop.x - bw, maxX: b.prop.x + bw, minZ: b.prop.z - bd, maxZ: b.prop.z + bd };
    b.g.userData.h = h;
    b.g.userData.fadeMats = mats;
  },

  // Hanging scoreboard (faces local +z).
  scoreboard(b, w, d, h) {
    const y0 = b.prop.lift ?? 6.4;
    b.box(w, h, d, 0, y0, 0, 0x1b2030, { rough: 0.5 });
    b.box(w + 0.3, 0.3, d + 0.2, 0, y0 + h, 0, NAVY);
    for (const s of [-1, 1]) b.box(0.08, 1.4, 0.08, s * (w / 2 - 0.6), y0 + h, 0, GREY);
    const tex = canvasTexture(1024, 380, (c, W, H) => {
      c.fillStyle = '#10151f'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#f2994a'; c.font = 'bold 54px sans-serif'; c.textAlign = 'center';
      c.fillText('HOME', W * 0.17, 80); c.fillText('FREEZE TAG', W * 0.5, 80); c.fillText('GUEST', W * 0.83, 80);
      c.fillStyle = '#ffe28a'; c.font = 'bold 190px monospace';
      c.fillText('03', W * 0.17, 270); c.fillText('2:00', W * 0.5, 270); c.fillText('04', W * 0.83, 270);
      c.fillStyle = '#2fa6a8'; c.fillRect(W * 0.34, 305, W * 0.32, 10);
    });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.5, h - 0.5), new THREE.MeshBasicMaterial(tex ? { map: tex } : { color: 0x2a3550 }));
    face.position.set(0, y0 + h / 2, d / 2 + 0.02);
    b.g.add(face);
  },

  // Truss bar with spot lamps; runs along the longer footprint side. Hangs at y = h.
  lightRig(b, w, d, h) {
    const alongX = w >= d, len = alongX ? w : d, y = h;
    const rig = b.group(0, 0, 0, alongX ? 0 : Math.PI / 2), cx = len;
    const top = 0.5, items = [], chord = (yy) => b.box(cx, 0.12, 0.12, 0, yy, 0, GREY, { to: rig, metal: 0.4 });
    chord(y); chord(y + top);
    for (let x = -len / 2 + 1; x < len / 2 - 0.5; x += 1.5) items.push({ x, y: y + top / 2, z: 0, rz: ((Math.round((x + len / 2) / 1.5) % 2) ? 1 : -1) * 0.75, sx: 0.07, sy: 0.75, sz: 0.07 });
    instanced(rig, box, standard(GREY, { metal: 0.4 }), items);
    const lamp = new THREE.MeshBasicMaterial({ color: 0xfff3cf });
    for (let x = -len / 2 + 2; x < len / 2 - 1; x += 3) {
      b.box(0.5, 0.4, 0.5, x, y - 0.4, 0, 0x20242e, { to: rig, cast: false });
      const glow = new THREE.Mesh(box, lamp);
      glow.scale.set(0.36, 0.03, 0.36); glow.position.set(x, y - 0.42, 0);
      rig.add(glow);
    }
    for (const s of [-1, 1]) b.box(0.05, 3, 0.05, s * (len / 2 - 2), y + top, 0, GREY, { to: rig, cast: false });
  },

  // Walls, clerestory windows, roof ring truss, hanging banners. Local space = world (centred on the arena).
  hall(b, w, d, h) {
    const half = w / 2 + 0.5, wallMat = standard(0xe8e4da, { rough: 0.9 }), navy = standard(NAVY, { rough: 0.8 });
    const glass = new THREE.MeshBasicMaterial({ color: 0xd6ecff }), trussMat = standard(0x5a6376, { metal: 0.4, rough: 0.5 });
    const paneItems = [], mullion = [], diag = [], posts = [];
    for (let k = 0; k < 4; k++) {
      const side = b.group(0, 0, 0, (k * Math.PI) / 2);
      const wall = new THREE.Mesh(box, wallMat);
      wall.scale.set(w + 2, h, 1); wall.position.set(0, h / 2, -half - 0.5 + 0.0);
      wall.receiveShadow = true;
      side.add(wall);
      const base = new THREE.Mesh(box, navy);
      base.scale.set(w + 2.1, 2.4, 1.06); base.position.set(0, 1.2, -half - 0.5 + 0.0);
      side.add(base);
      const frieze = new THREE.Mesh(box, standard(ACCENTS[k % 4], { rough: 0.6 }));
      frieze.scale.set(w + 2.1, 0.5, 0.06); frieze.position.set(0, 2.65, -half + 0.03);
      side.add(frieze);
      const beam = new THREE.Mesh(box, trussMat);
      beam.scale.set(w + 2, 0.5, 0.9); beam.position.set(0, h - 0.25, -half + 0.45);
      side.add(beam);
      for (let x = -w / 2 + 3; x < w / 2 - 2; x += 5) {
        paneItems.push({ k, x, y: 8.9, z: -half + 0.04, sx: 3.6, sy: 3.4, sz: 0.05 });
        mullion.push({ k, x: x - 2.5, y: 8.9, z: -half + 0.05, sx: 0.28, sy: 3.7, sz: 0.1 });
      }
      for (let x = -w / 2 + 1.25; x < w / 2; x += 2.5) {
        const up = Math.round((x + w / 2) / 2.5) % 2 ? 1 : -1;
        diag.push({ k, x, y: h - 1.0, z: -half + 1.3, rz: up * 0.68, sx: 0.09, sy: 2.0, sz: 0.09 });
        posts.push({ k, x, y: h - 1.0, z: -half + 1.3, sx: 0.09, sy: 1.5, sz: 0.09 });
      }
      for (const yy of [h - 0.4, h - 1.6]) {
        const chord = new THREE.Mesh(box, trussMat);
        chord.scale.set(w + 2, 0.14, 0.14); chord.position.set(0, yy, -half + 1.3);
        side.add(chord);
      }
      side.userData.k = k;
    }
    // Instanced window panes / truss members per side (each side is its own rotated group).
    const sides = b.g.children.filter((o) => o.userData.k !== undefined);
    sides.forEach((side) => {
      const k = side.userData.k, pick = (list) => list.filter((q) => q.k === k);
      instanced(side, box, glass, pick(paneItems));
      instanced(side, box, navy, pick(mullion));
      instanced(side, box, trussMat, [...pick(diag), ...pick(posts)]);
    });
  },

  banner(b, w, d, h) {
    const c = accent(b), y0 = b.prop.lift ?? 4.2;
    b.box(w + 0.4, 0.1, 0.14, 0, y0 + h, 0, GREY, { cast: false });
    b.box(w, h, d, 0, y0, 0, c, { cast: false, rough: 0.8 });
    b.box(w * 0.7, 0.4, d + 0.03, 0, y0 + h * 0.62, 0, WHITE, { cast: false });
    b.box(w * 0.7, 0.4, d + 0.03, 0, y0 + h * 0.38, 0, tint(c, 0.6), { cast: false });
    b.box(w, 0.35, d + 0.03, 0, y0 - 0.01, 0, NAVY, { cast: false });
    const tex = canvasTexture(256, 128, (g, W, H) => {
      g.clearRect(0, 0, W, H); g.fillStyle = '#2b3350'; g.font = 'bold 76px sans-serif'; g.textAlign = 'center';
      g.fillText(b.prop.text ?? 'TAG', W / 2, H * 0.72);
    });
    if (tex) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.7, 0.4 * 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
      m.position.set(0, y0 + h * 0.5, d / 2 + 0.05);
      b.g.add(m);
    }
  },

  hangNet(b, w, d, h) {
    const y0 = b.prop.lift ?? 4.5, rope = 0xd8c9a0;
    const items = [];
    for (let x = -w / 2; x <= w / 2 + 0.01; x += 0.5) items.push({ x, y: y0 + h / 2, z: 0, sx: 0.04, sy: h, sz: 0.04 });
    for (let y = 0; y <= h + 0.01; y += 0.5) items.push({ x: 0, y: y0 + y, z: 0, sx: w, sy: 0.04, sz: 0.04 });
    instanced(b.g, box, standard(rope, { rough: 0.9 }), items);
    b.box(w + 0.3, 0.12, 0.2, 0, y0 + h, 0, NAVY, { cast: false });
  },

  // Tower top: painted pad, flag pole and pennant. `lift` is the surface height it sits on.
  goalPad(b, w, d, h) {
    const y = (b.prop.lift ?? 4.6) + 0.02;
    disc(b, 0, 2.6, y, YELLOW, 1.5, { rough: 0.5 }).position.y = y;
    disc(b, 1.7, 1.84, y + 0.01, WHITE, 3).position.y = y + 0.01;
    disc(b, 0, 1.0, y + 0.01, ORANGE, 3).position.y = y + 0.01;
    b.cyl(0.05, h, 0.05, 2.0, y, -2.0, GREY, { metal: 0.5, seg: 8 });
    b.box(0.9, 0.55, 0.05, 2.45, y + h - 0.6, -2.0, RED, { cast: false });
    b.box(0.9, 0.2, 0.06, 2.45, y + h - 0.45, -2.0, WHITE, { cast: false });
  },
};

registerProps(ARENA_TYPES, B);
