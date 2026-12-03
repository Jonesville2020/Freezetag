import * as THREE from 'three';
import { registerProps, Builder, GEO, tint, hash } from './props.js?v=render3';

// Playground Park prop family: solid props (footprint = collision rect), plus decor-only builders for paths, ground
// patches, the pond, play-structure dressing, the bridge and the perimeter fence. Decals follow the props.js stack:
// ground y 0.02 / offset 1, paths 0.03 / 2.5, markings 0.04 / 3 (kept at or below the zone decals' offset of 3).

const geo = new Map();
const cached = (key, make) => {
  if (!geo.has(key)) geo.set(key, make());
  return geo.get(key);
};
const G = {
  disc: () => cached('disc', () => new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2)),
  ring: (k) => cached(`ring${k}`, () => new THREE.RingGeometry(k, 1, 48).rotateX(-Math.PI / 2)),
  tube: (seg = 20) => cached(`tube${seg}`, () => new THREE.CylinderGeometry(1, 1, 1, seg, 1, true).translate(0, 0.5, 0)),
  tubeX: () => cached('tubeX', () => new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).rotateZ(Math.PI / 2)),
  // Flat-topped faceted boulder filling x -0.5..0.5, y 0..1, z -0.5..0.5.
  rock: (n) => cached(`rock${n}`, () => {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const s = 1 + (hash(Math.round(p.getX(i) * 20), Math.round(p.getZ(i) * 20), n) - 0.5) * 0.18;
      p.setXYZ(i, p.getX(i) * s, Math.min(p.getY(i) * s, 0.75), p.getZ(i) * s);
    }
    g.computeBoundingBox();
    const bb = g.boundingBox;
    for (let i = 0; i < p.count; i++) {
      p.setXYZ(i, (p.getX(i) - (bb.max.x + bb.min.x) / 2) / (bb.max.x - bb.min.x), (p.getY(i) - bb.min.y) / (bb.max.y - bb.min.y), (p.getZ(i) - (bb.max.z + bb.min.z) / 2) / (bb.max.z - bb.min.z));
    }
    g.computeVertexNormals();
    g.computeBoundingBox();
    return g;
  }),
};

const TYPES = {
  parkFountain: { w: 4.4, d: 4.4, h: 2.1, cls: 'tall', sight: false },
  parkSwings: { w: 3.8, d: 1.6, h: 2.4, cls: 'tall', sight: false },
  parkSeesaw: { w: 3, d: 0.6, h: 0.8, cls: 'low', traverse: 'vault', sight: false },
  parkMonkey: { w: 3.2, d: 1, h: 2.1, cls: 'tall', sight: false },
  parkTunnel: { w: 3.2, d: 1.5, h: 1.4, cls: 'mid', traverse: 'slide', sight: false },
  springRider: { w: 0.7, d: 0.9, h: 0.9, cls: 'low', traverse: 'vault', sight: false },
  parkPicnic: { w: 1.9, d: 1.7, h: 0.78, cls: 'low', traverse: 'vault', sight: false },
  parkLongTable: { w: 2.6, d: 0.9, h: 1.0, cls: 'low', traverse: 'vault', sight: false },
  bbqGrill: { w: 0.9, d: 0.7, h: 1.0, cls: 'low', traverse: 'vault', sight: false },
  parkLamp: { w: 0.4, d: 0.4, h: 4.2, cls: 'tall', sight: false },
  flowerBed: { w: 2.4, d: 1, h: 0.6, cls: 'low', traverse: 'vault', sight: false },
  parkTree: { w: 0.8, d: 0.8, h: 3.4, cls: 'tall', overhang: true },
  parkRock: { w: 1.6, d: 1.4, h: 1.3, cls: 'mid' },
  stoneStep: { w: 0.9, d: 0.9, h: 0.4, cls: 'low', sight: false },
  parkHoop: { w: 0.5, d: 0.5, h: 3.2, cls: 'tall', sight: false, overhang: true },
  parkBin: { w: 0.7, d: 0.7, h: 1, cls: 'low', traverse: 'vault' },
  parkMailbox: { w: 0.55, d: 0.55, h: 1.3, cls: 'mid', traverse: 'climb' },
  parkHedge: { w: 4, d: 1.2, h: 1.5, cls: 'soft', soft: true },
  parkBush: { w: 1.6, d: 1.6, h: 1.3, cls: 'soft', soft: true },
  reeds: { w: 1.6, d: 1.2, h: 1.5, cls: 'soft', soft: true },
  topiary: { w: 1.3, d: 1.3, h: 1.9, cls: 'soft', soft: true },
  parkWall: { w: 3, d: 0.5, h: 0.9, cls: 'low', traverse: 'vault', sight: false },
  parkStatue: { w: 1.2, d: 1.2, h: 2.2, cls: 'tall' },
  // decor-only
  parkPath: { w: 64, d: 64, h: 0.03, cls: 'decor', decor: true },
  groundPatch: { w: 8, d: 8, h: 0.03, cls: 'decor', decor: true },
  plazaStar: { w: 16, d: 16, h: 0.04, cls: 'decor', decor: true },
  pondDecor: { w: 14, d: 9, h: 0.1, cls: 'decor', decor: true },
  fortDecor: { w: 3.2, d: 3.2, h: 3, cls: 'decor', decor: true },
  slideDecor: { w: 2, d: 2, h: 3, cls: 'decor', decor: true },
  bridgeDecor: { w: 16, d: 2, h: 2, cls: 'decor', decor: true },
  parkFence: { w: 64, d: 64, h: 1.2, cls: 'decor', decor: true },
  gateArch: { w: 5, d: 0.6, h: 3.4, cls: 'decor', decor: true },
  roseArch: { w: 2, d: 0.8, h: 2.4, cls: 'decor', decor: true },
  quarterPipeDecor: { w: 4, d: 3, h: 1.3, cls: 'decor', decor: true },
};

const wood = (b, k = 1) => tint(b.pal.wood, k);
const IRON = 0x3f4650, WHITE = 0xf4f1e4;
const leafCol = (b, i, k = 1) => tint(b.pal.leaf, k * (0.88 + hash(b.v, i) * 0.26));

// Flat decals: lvl 0 ground, 1 path, 2 markings.
const LVL_OFFSET = [1, 2.5, 3];
const dec = (b, w, d, x, z, c, lvl = 0, ry = 0) => b.box(w, 0.01, d, x, 0.02 + lvl * 0.01, z, c, { cast: false, recv: false, offset: LVL_OFFSET[lvl], ry });
const disc = (b, rx, rz, x, z, c, lvl = 0, o = {}) => b.put(G.disc(), c, rx, 1, rz, x, 0.02 + lvl * 0.01, z, { cast: false, recv: false, offset: LVL_OFFSET[lvl], ...o });
const ring = (b, k, rx, rz, x, z, c, lvl = 1, o = {}) => b.put(G.ring(k), c, rx, 1, rz, x, 0.02 + lvl * 0.01, z, { cast: false, recv: false, offset: LVL_OFFSET[lvl], ...o });
// Box between two points in plan view at height y.
const beam = (b, x1, z1, x2, z2, y, th, hgt, c, o = {}) => {
  const len = Math.hypot(x2 - x1, z2 - z1);
  return b.box(len, hgt, th, (x1 + x2) / 2, y, (z1 + z2) / 2, c, { ry: Math.atan2(-(z2 - z1), x2 - x1), ...o });
};
// Strut between two 3D points in the x/y plane of a group (slopes up toward +x for rz > 0).
const strut = (b, x1, y1, x2, y2, z, th, c, o = {}) => {
  const len = Math.hypot(x2 - x1, y2 - y1);
  return b.box(len, th, th, (x1 + x2) / 2, (y1 + y2) / 2 - th / 2, z, c, { rz: Math.atan2(y2 - y1, x2 - x1), ...o });
};
// Catmull-Rom through control points (open), sampled about every 1.4 m.
function catmull(pts) {
  const out = [], P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    const n = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 1.4));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
const rotY = { '+x': 0, '-x': Math.PI, '+z': -Math.PI / 2, '-z': Math.PI / 2 };

const S = {
  parkFountain(b, w, d, h) {
    const r = w / 2, stone = b.pal.stone, rim = 0.6, wall = 0.45;
    const water = b.mat(b.pal.water, { rough: 0.15, metal: 0.1, emissive: 0x1a5a78 }); // shared by every water surface below
    b.put(G.tube(32), tint(stone, 0.95), r, rim, r, 0, 0, 0, { side: true });
    b.put(G.tube(32), tint(stone, 0.8), r - wall, rim, r - wall, 0, 0, 0, { side: true });
    b.put(G.ring((r - wall) / r), tint(stone, 1.1), r, 1, r, 0, rim, 0, { cast: false });
    b.put(G.ring(0.9 * (r - wall) / r), tint(stone, 0.7), r - 0.05, 1, r - 0.05, 0, 0.02, 0, { cast: false });
    b.put(G.disc(), b.pal.water, r - wall - 0.02, 1, r - wall - 0.02, 0, 0.46, 0, { cast: false, rough: 0.15, metal: 0.1, emissive: 0x1a5a78 });
    // pedestal and two tiers
    b.cyl(0.5, 0.9, 0.5, 0, 0, 0, tint(stone, 0.9), { seg: 16, top: 0.7 });
    b.cyl(1.15, 0.12, 1.15, 0, 0.9, 0, tint(stone, 1.05), { seg: 24 });
    b.put(G.disc(), b.pal.water, 1.0, 1, 1.0, 0, 1.03, 0, { cast: false, rough: 0.15, metal: 0.1, emissive: 0x1a5a78 });
    b.cyl(0.18, 0.7, 0.18, 0, 1.0, 0, stone, { seg: 12 });
    b.cyl(0.62, 0.1, 0.62, 0, 1.6, 0, tint(stone, 1.05), { seg: 20 });
    b.sph(0.2, 0.2, 0.2, 0, 1.78, 0, tint(stone, 0.9));
    const jet = b.cone(0.1, h - 1.8, 0.1, 0, 1.78, 0, 0xcdeefa, { seg: 8, opacity: 0.7, cast: false, emissive: 0x3a7a98 });
    const drops = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      drops.push(b.sph(0.06, 0.08, 0.06, Math.cos(a) * 0.8, 1.1, Math.sin(a) * 0.8, 0xcdeefa, { opacity: 0.75, cast: false, emissive: 0x3a7a98 }));
    }
    const rings = [0, 1, 2].map((i) => b.put(G.ring(0.88), 0xeafaff, r - wall - 0.05, 1, r - wall - 0.05, 0, 0.47 + i * 0.002, 0, { cast: false, recv: false, opacity: 0.5, offset: 1 + i }));
    const ph = b.rnd(3) * 6;
    b.anims.push((t) => {
      water.emissiveIntensity = 0.65 + Math.sin(t * 1.7 + ph) * 0.2;
      jet.scale.y = (h - 1.8) * (0.9 + Math.sin(t * 5 + ph) * 0.1);
      drops.forEach((m, i) => {
        const f = (t * 0.9 + i / 8) % 1, a = (i / 8) * Math.PI * 2, rr = 0.25 + f * 0.7;
        m.position.set(Math.cos(a) * rr, 1.75 - f * f * 0.7, Math.sin(a) * rr);
      });
      rings.forEach((m, i) => {
        const f = (t * 0.35 + i / 3) % 1;
        m.scale.set((r - wall - 0.05) * (0.25 + f * 0.75), 1, (r - wall - 0.05) * (0.25 + f * 0.75));
        m.material.opacity = 0.55 * (1 - f);
      });
    });
  },

  parkSwings(b, w, d, h) {
    const col = b.pal.paint[2], seatCols = [b.pal.paint[1], b.pal.paint[0]];
    const tilt = Math.atan((d / 2 - 0.08) / h);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      b.box(0.1, h / Math.cos(tilt) + 0.05, 0.1, sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.1), col, { rx: sz * tilt * -1 });
      b.cyl(0.09, 0.05, 0.09, sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.1), 0x888888, { seg: 8 });
    }
    b.cylX(w, 0.06, 0.06, 0, h - 0.06, 0, tint(col, 0.9));
    const swings = [-0.2, 0.2].map((f, i) => {
      const g = b.group(f * w * 1.7, h - 0.06, 0);
      for (const s of [-1, 1]) b.box(0.025, 1.6, 0.025, s * 0.22, -1.6, 0, 0x9aa3ab, { to: g });
      b.box(0.52, 0.06, 0.22, 0, -1.62, 0, seatCols[i], { to: g });
      return g;
    });
    const ph = b.rnd(4) * 6;
    b.anims.push((t) => swings.forEach((g, i) => { g.rotation.x = Math.sin(t * 1.6 + ph + i * 1.7) * 0.3; }));
  },

  parkSeesaw(b, w, d) {
    const [c0, c1] = [b.pal.paint[1], b.pal.paint[0]];
    for (const s of [-1, 1]) b.cylZ(d, 0.19, 0.19, s * (w / 2 - 0.3), 0.19, 0, 0x30343a, { rough: 0.9 });
    b.frus(0.5, 0.32, d * 0.7, 0.4, 0, 0, 0, IRON);
    const g = b.group(0, 0.38, 0);
    b.box(w - 0.2, 0.07, d * 0.78, 0, -0.035, 0, c0, { to: g });
    b.box(0.05, 0.3, 0.05, -w / 2 + 0.55, 0, 0, 0xc8ccd2, { to: g });
    b.box(0.05, 0.3, 0.05, w / 2 - 0.55, 0, 0, 0xc8ccd2, { to: g });
    b.box(0.46, 0.04, 0.05, -w / 2 + 0.55, 0.3, 0, c1, { to: g });
    b.box(0.46, 0.04, 0.05, w / 2 - 0.55, 0.3, 0, c1, { to: g });
    g.rotation.z = 0.12;
    const ph = b.rnd(5) * 6;
    b.anims.push((t) => { g.rotation.z = Math.sin(t * 0.9 + ph) * 0.12; });
  },

  parkMonkey(b, w, d, h) {
    const col = b.pal.paint[1], rung = 0xe8e4d4;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(0.05, h, 0.05, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), col, { seg: 8 });
    for (const sz of [-1, 1]) {
      b.cylX(w, 0.045, 0.045, 0, h - 0.05, sz * (d / 2 - 0.05), col);
      b.cylX(w, 0.035, 0.035, 0, h * 0.55, sz * (d / 2 - 0.05), tint(col, 0.85));
    }
    const n = Math.floor((w - 0.5) / 0.4);
    for (let i = 0; i <= n; i++) b.cylZ(d - 0.1, 0.03, 0.03, -w / 2 + 0.25 + i * ((w - 0.5) / n), h - 0.08, 0, rung);
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) b.cylZ(d - 0.1, 0.025, 0.025, sx * (w / 2 - 0.05), 0.3 + i * 0.4, 0, rung);
  },

  parkTunnel(b, w, d, h) {
    const r = h / 2, cols = [b.pal.paint[2], b.pal.paint[0], b.pal.paint[1]];
    b.put(G.tubeX(), tint(cols[0], 0.9), w - 0.3, r - 0.02, r - 0.02, 0, r, 0, { side: true });
    const n = 5;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.06 + (i * (w - 0.12)) / (n - 1);
      b.cylX(0.12, r + 0.08, r + 0.08, x, r, 0, cols[i % 3]);
    }
    b.box(w - 0.3, 0.04, 0.6, 0, 0, 0, 0x6d7278, { cast: false });
  },

  springRider(b, w, d, h) {
    const col = b.pal.paint[(b.v % 3) + 1];
    b.cyl(0.33, 0.05, 0.33, 0, 0, 0, 0x4a4f56, { seg: 12 });
    b.cyl(0.07, 0.32, 0.07, 0, 0.05, 0, 0xb7bcc4, { seg: 8 });
    const g = b.group(0, 0.37, 0);
    b.box(0.34, 0.26, 0.55, 0, 0, 0, col, { to: g });
    b.sph(0.17, 0.2, 0.2, 0, 0.18, -0.34, col, { to: g });
    b.box(0.07, 0.07, 0.28, 0.2, 0.06, -0.18, 0xe8e4d4, { to: g });
    b.cone(0.1, 0.35, 0.1, 0, 0.05, 0.4, tint(col, 0.8), { seg: 6, to: g, rx: -1.2 });
    b.box(0.4, 0.05, 0.05, 0, 0.45, -0.3, 0xe8e4d4, { to: g });
    b.box(0.07, 0.3, 0.07, 0, 0.26, -0.3, 0xe8e4d4, { to: g });
    const ph = b.rnd(6) * 6;
    b.anims.push((t) => { g.rotation.x = Math.sin(t * 2.2 + ph) * 0.1; });
  },

  parkPicnic(b, w, d, h) {
    const plank = wood(b, 1 + b.rnd(2) * 0.08), dark = tint(plank, 0.78);
    const top = h - 0.05;
    for (let i = 0; i < 3; i++) b.box(w, 0.05, d * 0.3 * 0.94, 0, top, -d * 0.3 + i * d * 0.3, i % 2 ? plank : tint(plank, 1.06));
    for (const s of [-1, 1]) {
      b.box(0.1, top, d * 0.62, s * (w / 2 - 0.35), 0, 0, dark);
      const z = s * (d / 2 - 0.2);
      b.box(w, 0.05, 0.4, 0, 0.42, z, tint(plank, 1.04));
      for (const sx of [-1, 1]) b.box(0.08, 0.42, 0.34, sx * (w / 2 - 0.35), 0, z, dark);
    }
    b.box(1.2, 0.012, 0.9, 0, top + 0.052, 0, b.pal.paint[2], { cast: false });
    b.box(1.2, 0.013, 0.12, 0, top + 0.052, 0, WHITE, { cast: false });
  },

  parkLongTable(b, w, d, h) {
    const plank = wood(b, 1.05), dark = tint(plank, 0.75);
    b.box(w, 0.1, d, 0, h - 0.1, 0, plank);
    b.box(w - 0.2, 0.02, 0.1, 0, h, 0, dark);
    for (const s of [-1, 1]) {
      b.box(0.1, h - 0.1, d - 0.16, s * (w / 2 - 0.12), 0, 0, dark);
      b.box(0.5, 0.06, d - 0.1, s * (w / 2 - 0.35), 0, 0, tint(dark, 0.9));
    }
    b.box(w * 0.5, 0.012, d * 0.6, 0, h + 0.012, 0, b.pal.paint[0], { cast: false });
  },

  bbqGrill(b, w, d, h) {
    const body = 0x2f3338;
    b.cylX(w - 0.1, 0.28, 0.28, 0, 0.71, 0, body, { rough: 0.5, metal: 0.3 });
    b.box(w - 0.08, 0.05, 0.1, 0, 0.74, 0.02, b.pal.paint[2]);
    b.box(0.05, 0.2, 0.05, 0, 0.93, d / 2 - 0.1, 0x9aa3ab);
    for (const sx of [-1, 1]) {
      b.box(0.04, 0.5, 0.04, sx * (w / 2 - 0.12), 0, -0.1, IRON);
      b.box(0.04, 0.5, 0.04, sx * (w / 2 - 0.12), 0, 0.15, IRON);
      b.cyl(0.06, 0.03, 0.06, sx * (w / 2 - 0.1), 0, d / 2 - 0.1, 0x30343a, { seg: 8 });
    }
    b.box(w - 0.1, 0.04, 0.2, 0, 0.52, d / 2 - 0.1, wood(b));
    b.cyl(0.04, 0.2, 0.04, w / 2 - 0.12, 0.8, -d / 2 + 0.1, IRON, { seg: 6 });
    const puffs = [0, 1, 2].map(() => b.sph(0.08, 0.08, 0.08, w / 2 - 0.12, 0.95, -d / 2 + 0.1, 0xd8dce0, { opacity: 0.4, cast: false }));
    puffs.forEach((m) => m.scale.setScalar(0.001));
    b.anims.push((t) => puffs.forEach((m, i) => {
      const f = (t * 0.4 + i / 3) % 1;
      m.position.y = 0.95 + f * 0.6;
      m.scale.setScalar(0.05 + f * 0.14);
      m.material.opacity = 0.4 * (1 - f);
    }));
  },

  parkLamp(b, w, d, h) {
    const col = 0x2f4a3a;
    b.box(0.4, 0.2, 0.4, 0, 0, 0, tint(col, 0.8));
    b.cyl(0.15, 0.5, 0.15, 0, 0.2, 0, col, { seg: 10, top: 0.7 });
    b.cyl(0.055, h - 1.0, 0.055, 0, 0.7, 0, col, { seg: 8 });
    b.cyl(0.11, 0.07, 0.11, 0, h - 0.92, 0, tint(col, 1.2), { seg: 10 });
    b.box(0.32, 0.5, 0.32, 0, h - 0.82, 0, 0xfff0b8, { emissive: 0x7a6a20, opacity: 0.92 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.03, 0.5, 0.03, sx * 0.16, h - 0.82, sz * 0.16, col);
    b.cone(0.19, 0.22, 0.19, 0, h - 0.32, 0, col, { seg: 4 });
    b.sph(0.05, 0.05, 0.05, 0, h - 0.1, 0, tint(col, 1.3));
  },

  flowerBed(b, w, d, h) {
    const soil = 0x5b4030, brick = tint(b.pal.stone, 0.85), t = 0.14;
    b.box(w, h * 0.55, d, 0, 0, 0, brick);
    b.box(w - t * 2, 0.04, d - t * 2, 0, h * 0.55, 0, soil);
    const cols = [b.pal.paint[2], 0xf08fb0, b.pal.paint[0], 0xffffff];
    const nx = Math.max(2, Math.floor((w - 0.4) / 0.3)), nz = Math.max(1, Math.floor((d - 0.4) / 0.3));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = -w / 2 + 0.25 + (i * (w - 0.5)) / Math.max(1, nx - 1), z = nz === 1 ? 0 : -d / 2 + 0.25 + (j * (d - 0.5)) / (nz - 1);
      const hh = h * 0.55 + 0.04, up = (h - hh) * (0.55 + hash(i, j, b.v) * 0.45);
      b.box(0.02, up, 0.02, x, hh, z, 0x4d8f58, { cast: false });
      b.sph(0.1, 0.07, 0.1, x, hh + up - 0.04, z, cols[(i + j + b.v) % cols.length], { cast: false });
    }
    b.box(w + 0.06, 0.05, d + 0.06, 0, h * 0.55 - 0.03, 0, tint(brick, 1.15), { cast: false });
  },

  parkTree(b, w, d, h) {
    const kind = b.prop.kind ?? 'oak', trunkC = kind === 'birch' ? 0xe8e4d4 : tint(b.pal.wood, 0.6);
    const tr = w / 2;
    if (kind === 'pine') {
      b.cyl(tr, h * 0.3, tr, 0, 0, 0, trunkC, { seg: 8, top: 0.7 });
      for (let i = 0; i < 4; i++) b.cone(1.2 - i * 0.22, h * 0.32, 1.2 - i * 0.22, 0, h * (0.18 + i * 0.17), 0, tint(0x3f8f5a, 0.9 + i * 0.07), { seg: 9 });
      return;
    }
    b.cyl(tr, h * 0.62, tr, 0, 0, 0, trunkC, { seg: 8, top: kind === 'willow' ? 0.8 : 0.6 });
    if (kind === 'birch') for (let i = 0; i < 4; i++) b.box(tr * 1.9, 0.05, 0.12, 0, 0.5 + i * 0.5, tr * 0.7, 0x30343a, { cast: false });
    const crown = kind === 'blossom' ? 0xf2a6c0 : kind === 'birch' ? 0x9bd36b : b.pal.leaf, big = kind === 'willow' ? 1.7 : 1.5;
    const k = h * 0.3;
    b.sph(big, k, big, 0, h - k, 0, tint(crown, 0.95));
    b.sph(big * 0.7, k * 0.8, big * 0.7, 0.7, h - k * 1.25, 0.2, tint(crown, 1.08));
    b.sph(big * 0.65, k * 0.75, big * 0.65, -0.6, h - k * 1.35, -0.4, tint(crown, 0.88));
    if (kind === 'willow') for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      b.box(0.06, h * 0.45, 0.06, Math.cos(a) * big * 0.85, h * 0.2, Math.sin(a) * big * 0.85, tint(crown, 0.8), { cast: false });
    }
  },

  parkRock(b, w, d, h) {
    const c = [0x9a968c, 0x8c8a82, 0xa8a398][b.v % 3];
    b.put(G.rock(b.v % 4), c, w, h, d, 0, 0, 0);
    b.put(G.rock((b.v + 1) % 4), tint(c, 1.12), w * 0.36, h * 0.55, d * 0.34, -w * 0.28, 0, d * 0.3, { ry: 0.6 });
    b.put(G.rock((b.v + 2) % 4), tint(c, 0.9), w * 0.3, h * 0.4, d * 0.3, w * 0.3, 0, -d * 0.3, { ry: 0.6 });
    b.sph(w * 0.24, 0.04, d * 0.22, w * 0.05, h * 0.74, d * 0.05, 0x6fa05a, { cast: false });
  },

  stoneStep(b, w, d, h) {
    b.put(GEO.cyl(8), 0x9a968c, w / 2, h, d / 2, 0, 0, 0, { rough: 0.95 });
    b.put(GEO.cyl(8), 0xb0ab9f, w / 2 * 0.86, 0.03, d / 2 * 0.86, 0, h, 0, { cast: false });
  },

  parkHoop(b, w, d, h) {
    const col = 0x4a4f56;
    b.box(0.5, 0.35, 0.5, 0, 0, 0, tint(col, 0.9));
    b.cyl(0.07, h - 0.4, 0.07, 0, 0.35, 0, col, { seg: 8 });
    b.box(0.07, 0.07, 0.6, 0, h - 0.75, 0.3, col);
    b.box(1.2, 0.75, 0.05, 0, h - 0.8, 0.62, 0xeef1f4, { opacity: 0.9, cast: false });
    b.box(0.5, 0.35, 0.02, 0, h - 0.6, 0.65, 0xd9534f, { cast: false });
    b.put(G.ring(0.88), 0xf26a3a, 0.22, 1, 0.22, 0, h - 0.95, 0.85, { side: true, cast: false });
  },

  parkBin(b, w, d, h) {
    const r = w / 2, col = 0x3f7a58;
    b.cyl(r, h * 0.82, r, 0, 0, 0, col, { seg: 14, top: 0.88 });
    for (const y of [0.25, 0.55]) b.cyl(r * 0.93, 0.05, r * 0.93, 0, y, 0, tint(col, 0.8), { seg: 14 });
    b.cyl(r * 1.02, 0.1, r * 1.02, 0, h * 0.82, 0, tint(col, 1.18), { seg: 14, top: 0.7 });
    b.cyl(r * 0.5, h * 0.08, r * 0.5, 0, h * 0.92, 0, tint(col, 0.7), { seg: 12 });
  },

  parkMailbox(b, w, d, h) {
    const col = b.pal.paint[1];
    b.cyl(0.06, h * 0.6, 0.06, 0, 0, 0, IRON, { seg: 8 });
    b.box(w * 0.85, 0.4, d * 0.85, 0, h - 0.5, 0, col);
    b.cylZ(d * 0.85, w * 0.43, 0.2, 0, h - 0.3, 0, col);
    b.box(w * 0.6, 0.04, 0.02, 0, h - 0.32, d * 0.43 + 0.02, 0x1d2b38, { cast: false });
    b.box(w * 0.6, 0.12, d * 0.85, 0, 0, 0, tint(col, 0.7));
  },

  parkHedge(b, w, d, h) {
    const long = w >= d, len = long ? w : d, th = long ? d : w, c = leafCol(b, 1, 0.82);
    const base = h - th * 0.45;
    b.box(long ? len : th, base, long ? th : len, 0, 0, 0, tint(c, 0.9));
    if (long) b.cylX(len, th * 0.5, th * 0.45, 0, base, 0, c); else b.cylZ(len, th * 0.5, th * 0.45, 0, base, 0, c);
    const n = Math.max(2, Math.round(len / 0.9));
    for (let i = 0; i < n; i++) {
      const t = -len / 2 + (i + 0.5) * (len / n), a = long ? t : 0, z = long ? 0 : t;
      b.sph(th * 0.3, th * 0.28, th * 0.3, a, base + th * 0.28, z, tint(c, 1.1 + hash(i, b.v) * 0.12), { cast: false });
    }
  },

  parkBush(b, w, d, h) {
    const c = leafCol(b, 2, 0.9), spots = [[0, 0, 0.5, 1], [-0.22, 0.18, 0.3, 0.7], [0.24, -0.16, 0.3, 0.75], [0.18, 0.24, 0.26, 0.6], [-0.2, -0.2, 0.26, 0.65]];
    spots.forEach(([x, z, r, k], i) => b.sph(w * r, h * k * 0.5, d * r, w * x, h * k * 0.5, d * z, tint(c, 0.9 + i * 0.05)));
    for (let i = 0; i < 5; i++) b.sph(0.05, 0.05, 0.05, (hash(i, 1, b.v) - 0.5) * w * 0.6, h * (0.4 + hash(i, 2, b.v) * 0.3), (hash(i, 3, b.v) - 0.5) * d * 0.6 + d * 0.3, b.pal.paint[(i + b.v) % 4], { cast: false });
  },

  reeds(b, w, d, h) {
    const n = 16;
    for (let i = 0; i < n; i++) {
      const x = (hash(i, 1, b.v) - 0.5) * (w - 0.2), z = (hash(i, 2, b.v) - 0.5) * (d - 0.2), hh = h * (0.55 + hash(i, 3, b.v) * 0.45);
      b.box(0.035, hh, 0.035, x, 0, z, tint(0x7fa05a, 0.85 + hash(i, 4, b.v) * 0.3), { cast: false, rz: (hash(i, 5, b.v) - 0.5) * 0.15 });
      if (i % 3 === 0) b.cyl(0.04, 0.2, 0.04, x, hh - 0.2, z, 0x6b4a2f, { seg: 6, cast: false });
    }
    b.box(w - 0.1, 0.04, d - 0.1, 0, 0, 0, 0x5f8a4a, { cast: false });
  },

  topiary(b, w, d, h) {
    const c = leafCol(b, 3, 0.75), r = w / 2;
    b.cyl(0.12, 0.35, 0.12, 0, 0, 0, wood(b, 0.7), { seg: 8 });
    b.sph(r, h * 0.2, r, 0, h * 0.33, 0, c);
    b.sph(r * 0.72, h * 0.17, r * 0.72, 0, h * 0.62, 0, tint(c, 1.08));
    b.sph(r * 0.45, h * 0.12, r * 0.45, 0, h * 0.88, 0, tint(c, 1.16));
  },

  parkWall(b, w, d, h) {
    const brick = tint(b.pal.stone, 0.95);
    b.box(w, h - 0.1, d, 0, 0, 0, brick);
    b.box(w + 0.04, 0.1, d + 0.04, 0, h - 0.1, 0, tint(brick, 1.2));
    b.box(w - 0.02, 0.16, d + 0.01, 0, h * 0.45, 0, b.pal.paint[1], { cast: false });
  },

  parkStatue(b, w, d, h) {
    const st = tint(b.pal.stone, 1.1);
    b.box(w, 0.35, d, 0, 0, 0, tint(st, 0.85));
    b.box(w * 0.75, 0.9, d * 0.75, 0, 0.35, 0, st);
    b.box(w * 0.85, 0.1, d * 0.85, 0, 1.25, 0, tint(st, 0.9));
    b.cyl(0.28, 0.6, 0.22, 0, 1.35, 0, st, { seg: 10, top: 0.7 });
    b.sph(0.2, 0.2, 0.2, 0, 2.0, 0, st);
    b.cone(0.08, 0.45, 0.08, 0.28, 1.5, 0, tint(st, 0.9), { seg: 6, rz: -0.9 });
  },
};

const D = {
  parkPath(b, w, d) {
    const pts = b.prop.smooth ? catmull(b.prop.pts ?? []) : b.prop.pts ?? [], width = b.prop.width ?? 2.4, col = b.prop.colour ?? 0xe3d3a6, edge = tint(col, 0.86);
    const closed = !!b.prop.closed, n = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) {
      const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length];
      const len = Math.hypot(x2 - x1, z2 - z1) + 0.04, ang = Math.atan2(-(z2 - z1), x2 - x1);
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      b.box(len, 0.01, width + 0.28, mx, 0.03 - 0.005, mz, edge, { cast: false, recv: false, offset: 2, ry: ang });
      b.box(len, 0.01, width, mx, 0.03, mz, col, { cast: false, recv: false, offset: 2.5, ry: ang });
    }
    const joints = closed ? pts : pts.slice(1, -1);
    for (const [x, z] of joints) {
      disc(b, width / 2 + 0.14, width / 2 + 0.14, x, z, edge, 1, { offset: 2 }).position.y = 0.025;
      disc(b, width / 2, width / 2, x, z, col, 1);
    }
    if (!closed) for (const [x, z] of [pts[0], pts[pts.length - 1]]) {
      disc(b, width / 2 + 0.14, width / 2 + 0.14, x, z, edge, 1, { offset: 2 }).position.y = 0.025;
      disc(b, width / 2, width / 2, x, z, col, 1);
    }
  },

  groundPatch(b, w, d) {
    const p = b.prop, col = p.colour ?? 0xc8735a, edge = p.edge ?? tint(col, 0.82), style = p.style ?? 'rect';
    if (style === 'ellipse') {
      disc(b, w / 2 + 0.12, d / 2 + 0.12, 0, 0, edge, 0, { offset: 0.8 });
      disc(b, w / 2, d / 2, 0, 0, col, 0);
      return;
    }
    dec(b, w + 0.3, d + 0.3, 0, 0, edge, 0).position.y = 0.019;
    dec(b, w, d, 0, 0, col, 0);
    if (style === 'check') {
      const n = Math.max(2, Math.round(Math.max(w, d) / 0.5)), cs = Math.max(w, d) / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        if ((i + j) % 2 || (i + 0.5) * cs > w || (j + 0.5) * cs > d) continue;
        dec(b, cs, cs, -w / 2 + (i + 0.5) * cs, -d / 2 + (j + 0.5) * cs, WHITE, 1);
      }
    } else if (style === 'court') {
      const lc = WHITE, t = 0.12;
      dec(b, w - 0.6, t, 0, -d / 2 + 0.3, lc, 2); dec(b, w - 0.6, t, 0, d / 2 - 0.3, lc, 2);
      dec(b, t, d - 0.6, -w / 2 + 0.3, 0, lc, 2); dec(b, t, d - 0.6, w / 2 - 0.3, 0, lc, 2);
      dec(b, t, d - 0.6, 0, 0, lc, 2);
      ring(b, 0.93, 1.6, 1.6, 0, 0, lc, 2);
      for (const s of [-1, 1]) { dec(b, 3.4, t, s * (w / 2 - 2.2), -1.6, lc, 2); dec(b, 3.4, t, s * (w / 2 - 2.2), 1.6, lc, 2); dec(b, t, 3.2, s * (w / 2 - 3.9), 0, lc, 2); }
    }
  },

  plazaStar(b, w) {
    const r = w / 2, col = b.prop.colour ?? 0xe6ddb8, dark = tint(col, 0.8);
    disc(b, r + 0.2, r + 0.2, 0, 0, dark, 0);
    disc(b, r, r, 0, 0, col, 1, { offset: 2.8 }).position.y = 0.034;
    ring(b, 0.93, r - 0.4, r - 0.4, 0, 0, tint(col, 0.74), 2);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      beam(b, c * 3.4, s * 3.4, c * (r - 0.6), s * (r - 0.6), 0.04, 0.16, 0.01, dark, { cast: false, recv: false, offset: 3 });
    }
    disc(b, 3.4, 3.4, 0, 0, tint(col, 0.9), 2);
    ring(b, 0.9, 3.4, 3.4, 0, 0, b.pal.paint[2], 2, { offset: 3.5 });
    ring(b, 0.8, 1.2, 1.2, 0, 0, b.pal.paint[1], 2, { offset: 3.5 });
  },

  pondDecor(b, w, d) {
    const rx = w / 2, rz = d / 2, stone = tint(b.pal.stone, 0.95);
    disc(b, rx + 0.45, rz + 0.45, 0, 0, tint(b.pal.leaf, 0.85), 0, { offset: 0.6 }); // soggy grass margin
    ring(b, 1 - 0.5 / rx, rx + 0.45, rz + 0.45, 0, 0, stone, 0, { offset: 0.8 });
    const waterMat = b.mat(0x3f93b8, { rough: 0.15, metal: 0.1, emissive: 0x0d3a52 });
    const sheet = disc(b, rx, rz, 0, 0, 0x3f93b8, 0, { offset: 1.2 });
    sheet.material = waterMat;
    sheet.position.y = 0.03;
    disc(b, rx * 0.72, rz * 0.7, rx * 0.06, -rz * 0.04, 0x4aa6cb, 1, { offset: 1.6, emissive: 0x0d3a52 }).position.y = 0.034;
    const shimmers = [0, 1, 2, 3].map((i) => ring(b, 0.86, rx * 0.5, rz * 0.5, (hash(i, 1, b.v) - 0.5) * rx, (hash(i, 2, b.v) - 0.5) * rz, 0xe4f6ff, 1, { opacity: 0.4, offset: 2 }));
    shimmers.forEach((m) => { m.position.y = 0.04; });
    for (let i = 0; i < 6; i++) {
      const a = hash(i, 4, b.v) * 6.28, rr = Math.sqrt(hash(i, 5, b.v)) * 0.7;
      const x = Math.cos(a) * rx * rr, z = Math.sin(a) * rz * rr;
      disc(b, 0.32, 0.32, x, z, 0x4f9a52, 1, { offset: 2.2 }).position.y = 0.036;
      if (i % 2 === 0) b.sph(0.08, 0.05, 0.08, x + 0.05, 0.065, z, 0xf7b6d2, { cast: false });
    }
    const ph = b.rnd(7) * 6;
    b.anims.push((t) => {
      waterMat.emissiveIntensity = 0.7 + Math.sin(t * 1.1 + ph) * 0.2;
      shimmers.forEach((m, i) => {
        const f = (t * 0.22 + i / 4) % 1;
        m.scale.set(rx * (0.1 + f * 0.4), 1, rz * (0.1 + f * 0.4));
        m.material.opacity = 0.5 * (1 - f);
      });
    });
  },

  // Deck dressing for a raised play platform: posts, roof, rails, flag. Params: top (deck height), open (sides without rails).
  fortDecor(b, w, d, h) {
    const top = b.prop.top ?? 1.6, open = b.prop.open ?? ['+z'], [red, blue, yellow] = [b.pal.paint[2], b.pal.paint[1], b.pal.paint[0]];
    const postH = 1.5, hx = w / 2 - 0.08, hz = d / 2 - 0.08;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.14, postH + 0.1, 0.14, sx * hx, top - 0.05, sz * hz, yellow);
    const sides = { '-x': [-hx, 0, 0.06, d - 0.3], '+x': [hx, 0, 0.06, d - 0.3], '-z': [0, -hz, w - 0.3, 0.06], '+z': [0, hz, w - 0.3, 0.06] };
    for (const [k, [x, z, sw, sd]] of Object.entries(sides)) {
      if (open.includes(k)) continue;
      b.box(sw, 0.5, sd, x, top + 0.35, z, wood(b, 0.95));
      b.box(sw + (sw > sd ? 0 : 0.04), 0.05, sd + (sd > sw ? 0 : 0.04), x, top + 0.82, z, tint(blue, 0.95));
    }
    b.frus(w + 0.5, 0.65, d + 0.5, 0.15, 0, top + postH, 0, red);
    b.cyl(0.03, 0.55, 0.03, 0, top + postH + 0.65, 0, 0xe8e4d4, { seg: 6 });
    b.box(0.4, 0.25, 0.02, 0.2, top + postH + 0.95, 0, blue, { cast: false });
    b.box(w - 0.3, 0.06, 0.04, 0, top + 0.35, -hz, tint(wood(b), 1.2), { cast: false });
    for (const [x, z] of [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]]) b.box(0.16, top, 0.16, x, 0, z, tint(wood(b), 0.8));
  },

  // Slide tower dressing; the chute itself is the ramp platform. Params: top, dir (chute direction), len (chute length).
  slideDecor(b, w, d, h) {
    const top = b.prop.top ?? 1.6, dir = b.prop.dir ?? '+x', len = b.prop.len ?? 4.4, [red, blue, yellow] = [b.pal.paint[2], b.pal.paint[1], b.pal.paint[0]];
    const g = b.group(0, 0, 0, rotY[dir]);
    const hw = w / 2 - 0.07, hd = d / 2 - 0.07;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.13, 1.45, 0.13, sx * hw, top - 0.05, sz * hd, yellow, { to: g });
    b.box(0.05, 0.05, d - 0.2, -hw, top + 0.62, 0, tint(blue, 1), { to: g });
    b.box(w - 0.2, 0.05, 0.05, 0, top + 0.62, -hd, blue, { to: g });
    b.box(w - 0.2, 0.05, 0.05, 0, top + 0.62, hd, blue, { to: g });
    b.frus(w + 0.4, 0.55, d + 0.4, 0.1, 0, top + 1.4, 0, red, { to: g });
    // chute: side rails and a lip along the slope, plus a hood at the top
    const tx = w / 2;
    for (const s of [-1, 1]) {
      strut(b, tx, top + 0.25, tx + len, 0.25, s * 0.62, 0.08, 0xc8ccd2, { to: g });
    }
  },

  // Arched footbridge rails. Params: rise, ramp (ramp length), deck (flat deck length), axis along x; width = d.
  bridgeDecor(b, w, d) {
    const rise = b.prop.rise ?? 1, ramp = b.prop.ramp ?? 3.5, deck = b.prop.deck ?? 9, hw = d / 2 - 0.05, plank = wood(b, 1), rail = tint(b.pal.wood, 0.7);
    const x0 = -(deck / 2 + ramp), pts = [[x0, 0], [x0 + ramp, rise], [x0 + ramp + deck, rise], [x0 + 2 * ramp + deck, 0]];
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
        strut(b, ax, ay + 0.95, bx, by + 0.95, s * hw, 0.07, rail);
        strut(b, ax, ay + 0.5, bx, by + 0.5, s * hw, 0.05, rail);
      }
      const surf = (x) => (x < pts[1][0] ? ((x - x0) / ramp) * rise : x < pts[2][0] ? rise : (1 - (x - pts[2][0]) / ramp) * rise);
      for (let x = x0; x <= -x0 + 0.01; x += 1.25) b.box(0.12, 1.0, 0.12, x, surf(x), s * hw, tint(rail, 0.9));
    }
    for (let x = pts[1][0] + 0.25; x < pts[2][0]; x += 0.5) b.box(0.03, 0.012, d - 0.2, x, rise + 0.001, 0, tint(plank, 0.7), { cast: false, offset: 2 });
    for (const s of [-1, 1]) for (const x of [pts[1][0], pts[2][0]]) {
      b.box(0.2, 0.2, 0.2, x, rise + 0.95, s * hw, 0xfff0b8, { emissive: 0x7a6a20 });
    }
  },

  parkFence(b) {
    const segs = b.prop.segs ?? [], col = b.prop.colour ?? 0xe8dcc0, post = tint(col, 0.8);
    for (const [x1, z1, x2, z2] of segs) {
      const len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(len / 2.2));
      beam(b, x1, z1, x2, z2, 0.72, 0.07, 0.1, col);
      beam(b, x1, z1, x2, z2, 0.32, 0.07, 0.1, col);
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        b.box(0.14, 1.0, 0.14, x1 + (x2 - x1) * t, 0, z1 + (z2 - z1) * t, post);
        b.box(0.2, 0.05, 0.2, x1 + (x2 - x1) * t, 1.0, z1 + (z2 - z1) * t, tint(post, 1.2));
      }
    }
  },

  gateArch(b, w, d, h) {
    const col = 0x2f4a3a, gold = 0xe9c15a;
    for (const s of [-1, 1]) {
      b.box(0.5, 2.6, 0.5, s * (w / 2 - 0.25), 0, 0, tint(b.pal.stone, 0.9));
      b.box(0.6, 0.15, 0.6, s * (w / 2 - 0.25), 2.6, 0, tint(b.pal.stone, 1.1));
      b.sph(0.18, 0.18, 0.18, s * (w / 2 - 0.25), 2.9, 0, 0xfff0b8, { emissive: 0x7a6a20 });
    }
    b.box(w - 0.2, 0.2, 0.2, 0, 3.0, 0, col);
    b.box(w - 1.4, 0.45, 0.1, 0, 3.3 - 0.05, 0, b.pal.paint[3]);
    for (let i = 0; i < 6; i++) b.box(0.22, 0.2, 0.04, -0.55 + i * 0.22, 3.15, 0.07, gold, { cast: false });
  },

  roseArch(b, w, d, h) {
    const col = b.pal.wood;
    for (const s of [-1, 1]) {
      b.box(0.08, h - 0.3, 0.08, s * (w / 2 - 0.1), 0, 0, tint(col, 0.9));
      for (let i = 0; i < 5; i++) b.sph(0.11, 0.1, 0.11, s * (w / 2 - 0.1) + (hash(i, s, b.v) - 0.5) * 0.1, 0.4 + i * 0.4, (hash(i, 3, b.v) - 0.5) * 0.14, i % 2 ? b.pal.paint[2] : 0xf08fb0, { cast: false });
    }
    b.cylX(w - 0.1, 0.06, 0.06, 0, h - 0.3, 0, col);
    for (let i = 0; i < 6; i++) b.sph(0.13, 0.1, 0.13, -w / 2 + 0.3 + i * ((w - 0.6) / 5), h - 0.22, 0, i % 2 ? 0xf08fb0 : b.pal.paint[2], { cast: false });
  },

  // Quarter-pipe dressing: steel coping on the high edge and a painted back plate. Params: dir (rise direction), top.
  quarterPipeDecor(b, w, d) {
    const dir = b.prop.dir ?? '-x', top = b.prop.top ?? 1.2, blue = b.pal.paint[1];
    if (dir === '-x' || dir === '+x') {
      const x = (dir === '+x' ? 1 : -1) * w / 2;
      b.cylZ(d, 0.05, 0.05, x, top, 0, 0xc8ccd2, { metal: 0.4 });
      b.box(0.06, 0.3, d, x + (dir === '+x' ? 0.03 : -0.03), top - 0.3, 0, blue);
    } else {
      const z = (dir === '+z' ? 1 : -1) * d / 2;
      b.cylX(w, 0.05, 0.05, 0, top, z, 0xc8ccd2, { metal: 0.4 });
      b.box(w, 0.3, 0.06, 0, top - 0.3, z + (dir === '+z' ? 0.03 : -0.03), blue);
    }
  },
};

registerProps(TYPES, { ...S, ...D });
