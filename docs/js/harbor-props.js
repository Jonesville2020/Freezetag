import * as THREE from 'three';
import { registerProps } from './props.js?v=render3';
import { Mesher, canvasTex, texPlane, contactShadows, rng, hexStr, shade } from './yard-kit.js?v=yard1';

// Harbor Docks prop family: a working harbour. Solids: lighthouse, crane legs / jib crane, fish stalls, boat cabins, nets, rods.
// Decor: sea + basin water (animated shimmer), quay coping + foam, plank piers, bobbing boats, mooring ropes, portal-crane beam,
// golden-hour sky dome with hills, distant ships and seagulls. Water sits at y 0.07 with a depth offset (no flicker, no shadows).

const WATER_Y = 0.07;
const TYPES = {
  lighthouse: { w: 3.2, d: 3.2, h: 12, cls: 'tall', overhang: true },
  craneLeg: { w: 1, d: 1, h: 8.5, cls: 'tall', sight: false },
  jibCrane: { w: 2, d: 2, h: 11, cls: 'tall', overhang: true, sight: false },
  fishStall: { w: 3.2, d: 1.8, h: 2.4, cls: 'tall' },
  boatCabin: { w: 2.4, d: 2.2, h: 2.2, cls: 'tall' },
  netPile: { w: 1.6, d: 1.2, h: 0.6, cls: 'low', traverse: 'vault', sight: false },
  rodRack: { w: 2.4, d: 0.4, h: 1.0, cls: 'low', traverse: 'vault', sight: false },
  mooring: { w: 0.5, d: 0.5, h: 0.7, cls: 'low', traverse: 'vault', sight: false },
  hbSea: { w: 64, d: 64, h: 0.1, cls: 'decor', decor: true },
  hbPiers: { w: 64, d: 64, h: 1, cls: 'decor', decor: true },
  hbBoats: { w: 64, d: 64, h: 3, cls: 'decor', decor: true },
  hbRopes: { w: 64, d: 64, h: 1, cls: 'decor', decor: true },
  hbCrane: { w: 8, d: 2, h: 9.5, cls: 'decor', decor: true },
  hbSky: { w: 64, d: 64, h: 40, cls: 'decor', decor: true },
  hbShadows: { w: 64, d: 64, h: 0.03, cls: 'decor', decor: true },
};

const COL = { wood: 0x9a7048, woodDark: 0x6d4c2e, stone: 0xb9b2a2, stoneDark: 0x7d776b, steel: 0x6b747e, yellow: 0xf0b92c, red: 0xc9412f, white: 0xf1ede2, navy: 0x2a4666, teal: 0x3f8f9b };

const rippleTex = (key, seed) => canvasTex(256, 256, (g, w, h) => {
  const r = rng(seed);
  g.clearRect(0, 0, w, h);
  g.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const x = r() * w, y = r() * h, len = 14 + r() * 36;
    g.strokeStyle = `rgba(255,244,214,${0.18 + r() * 0.3})`; g.lineWidth = 1.2 + r() * 1.8;
    // wrap each streak so the tile repeats seamlessly
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { g.beginPath(); g.moveTo(x + ox - len / 2, y + oy); g.quadraticCurveTo(x + ox, y + oy - 3 - r() * 3, x + ox + len / 2, y + oy); g.stroke(); }
  }
}, { key });

const plankTex = () => canvasTex(256, 256, (g, w, h) => {
  const r = rng(11);
  g.fillStyle = '#7a5836'; g.fillRect(0, 0, w, h);
  const n = 8, pw = w / n;
  for (let i = 0; i < n; i++) {
    const tone = 0.82 + r() * 0.3;
    g.fillStyle = `rgb(${Math.round(150 * tone)},${Math.round(108 * tone)},${Math.round(68 * tone)})`; g.fillRect(i * pw + 2, 0, pw - 4, h);
    for (let k = 0; k < 14; k++) { g.strokeStyle = `rgba(60,38,20,${0.08 + r() * 0.12})`; g.lineWidth = 1; g.beginPath(); const x = i * pw + 4 + r() * (pw - 8); g.moveTo(x, 0); g.lineTo(x + (r() - 0.5) * 4, h); g.stroke(); }
    const by = (i * 97 % 4) * 64 + r() * 30;
    g.fillStyle = 'rgba(40,26,14,0.55)'; g.fillRect(i * pw + 2, by, pw - 4, 2.5);
    g.fillStyle = 'rgba(30,20,12,0.5)'; for (const x of [i * pw + 8, i * pw + pw - 8]) { g.fillRect(x, 10, 2.5, 2.5); g.fillRect(x, h - 14, 2.5, 2.5); }
  }
  g.fillStyle = 'rgba(15,10,6,0.6)'; for (let i = 0; i <= n; i++) g.fillRect(i * pw - 1.5, 0, 3, h);
}, { key: 'hbplanks', aniso: 8 });

// ---------------------------------------------------------------- solid builders
const BUILD = {
  lighthouse(b, w, d, h) {
    const m = new Mesher();
    m.cyl(w / 2, 0.7, w / 2, 0, 0, 0, COL.stoneDark, { top: 0.92 });
    for (let i = 0; i < 5; i++) {
      const r0 = 1.4 - i * 0.11, r1 = 1.4 - (i + 1) * 0.11;
      m.cyl(r0, 1.8, r0, 0, 0.7 + i * 1.8, 0, i % 2 ? COL.red : COL.white, { top: r1 / r0, ao: 0.12 });
    }
    m.cyl(1.25, 0.18, 1.25, 0, 9.7, 0, 0x30353d, { layer: 'metal' });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; m.cyl(0.025, 0.55, 0.025, Math.cos(a) * 1.22, 9.88, Math.sin(a) * 1.22, 0x30353d, { layer: 'metal' }); }
    m.cyl(0.62, 0.95, 0.62, 0, 9.88, 0, 0xffe6a0, { layer: 'glass' });
    m.cyl(0.26, 0.5, 0.26, 0, 10.1, 0, 0xfff2c0, { layer: 'glow' });
    m.cone(0.85, 1.0, 0.85, 0, 10.83, 0, COL.red, { layer: 'metal' });
    m.sph(0.1, 0.1, 0.1, 0, 11.85, 0, 0x30353d);
    // door and windows
    m.box(0.5, 0.95, 0.12, 0, 0.7, 1.3, 0x4a3524); m.box(0.28, 0.4, 0.1, 0, 3.4, 1.22, 0x1f2b3a, { layer: 'glass' }); m.box(0.28, 0.4, 0.1, 0, 6.2, 1.1, 0x1f2b3a, { layer: 'glass' });
    m.build(b.g);
    // slowly rotating twin beams
    const beam = new THREE.ConeGeometry(1.7, 20, 14, 1, true).translate(0, -10, 0).rotateZ(Math.PI / 2);
    const p = beam.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) { const k = Math.max(0, 1 - p.getX(i) / 20) * 0.55; col.push(1 * k, 0.93 * k, 0.66 * k); }
    beam.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const pivot = new THREE.Group(); pivot.position.y = 10.35;
    const b1 = new THREE.Mesh(beam, mat), b2 = new THREE.Mesh(beam, mat); b2.rotation.y = Math.PI;
    b1.castShadow = b2.castShadow = false; b1.receiveShadow = b2.receiveShadow = false;
    pivot.add(b1, b2); b.g.add(pivot);
    b.anims.push((t) => { pivot.rotation.y = t * 0.7; });
  },

  craneLeg(b, w, d, h) {
    const m = new Mesher(), y = COL.yellow, st = 0x40454c;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(0.14, h, 0.14, sx * (w / 2 - 0.07), 0, sz * (d / 2 - 0.07), y, { layer: 'metal' });
    for (let i = 0; i <= 6; i++) {
      const yy = 0.3 + i * (h - 0.6) / 6;
      m.box(w - 0.1, 0.07, 0.07, 0, yy, w / 2 - 0.07, y, { layer: 'metal' }); m.box(w - 0.1, 0.07, 0.07, 0, yy, -(w / 2 - 0.07), y, { layer: 'metal' });
      m.box(0.07, 0.07, d - 0.1, w / 2 - 0.07, yy, 0, y, { layer: 'metal' }); m.box(0.07, 0.07, d - 0.1, -(w / 2 - 0.07), yy, 0, y, { layer: 'metal' });
    }
    for (let i = 0; i < 6; i++) { const seg = (h - 0.6) / 6, yy = 0.3 + i * seg, ww = w - 0.2, sg = i % 2 ? 1 : -1, a = Math.atan(ww / seg) * sg; m.box(0.05, Math.hypot(ww, seg), 0.05, sg * ww / 2, yy, w / 2 - 0.07, st, { layer: 'metal', rz: a }); }
    m.box(w + 0.1, 0.3, d + 0.1, 0, 0, 0, 0x555a62, { layer: 'metal' });
    m.box(w + 0.1, 0.12, d + 0.1, 0, h - 0.12, 0, 0x555a62, { layer: 'metal' });
    for (let i = 0; i < 4; i++) m.box(w + 0.1, 0.14, d + 0.1, 0, 0.3 + i * 0.28, 0, i % 2 ? 0x222222 : y);
    m.build(b.g);
  },

  jibCrane(b, w, d, h) {
    const m = new Mesher(), y = COL.yellow, th = h - 1.6;
    m.box(w + 0.2, 0.4, d + 0.2, 0, 0, 0, 0x555a62, { layer: 'metal' });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(0.12, th, 0.12, sx * (w / 2 - 0.06), 0.4, sz * (d / 2 - 0.06), y, { layer: 'metal' });
    for (let i = 0; i <= 8; i++) { const yy = 0.5 + i * (th - 0.2) / 8; for (const s of [-1, 1]) { m.box(w - 0.1, 0.06, 0.06, 0, yy, s * (d / 2 - 0.06), y, { layer: 'metal' }); m.box(0.06, 0.06, d - 0.1, s * (w / 2 - 0.06), yy, 0, y, { layer: 'metal' }); } }
    m.box(w + 0.2, 0.2, d + 0.2, 0, 0.4 + th, 0, 0x40454c, { layer: 'metal' });
    for (let i = 0; i < 3; i++) m.box(w + 0.22, 0.16, d + 0.22, 0, 0.5 + i * 0.3, 0, i % 2 ? 0x222222 : y);
    m.build(b.g);
    const slew = new THREE.Group(); slew.position.y = h - 1.0; b.g.add(slew);
    const j = new Mesher();
    j.box(0.3, 0.8, 0.3, 0, 0, 0, y, { layer: 'metal' });
    j.box(10.5, 0.14, 0.14, 3.5, 0.7, 0.2, y, { layer: 'metal' }); j.box(10.5, 0.14, 0.14, 3.5, 0.7, -0.2, y, { layer: 'metal' });
    for (let i = 0; i < 16; i++) j.box(0.8, 0.05, 0.05, -1.5 + i * 0.62, 0.77, 0, y, { layer: 'metal', ry: 0.65 * (i % 2 ? 1 : -1) });
    j.box(2.6, 0.12, 0.12, -2.4, 0.7, 0.2, y, { layer: 'metal' }); j.box(2.6, 0.12, 0.12, -2.4, 0.7, -0.2, y, { layer: 'metal' });
    j.box(1.4, 1.2, 1.1, -3.4, 0.0, 0, 0x6b6e75); j.box(1.1, 0.7, 0.9, 0.6, 0.05, 0.9, 0xe8e4d8); j.box(0.7, 0.4, 0.04, 0.6, 0.3, 1.36, 0x9dc4e8, { layer: 'glass' });
    j.box(0.1, 1.2, 0.1, 5.2, 0.8, 0, y, { layer: 'metal', rz: 0.6 });
    j.build(slew);
    const hook = new THREE.Group(); hook.position.set(7.2, 0.7, 0); slew.add(hook);
    const hm = new Mesher();
    hm.cyl(0.02, 4.2, 0.02, 0, -4.2, 0, 0x2a2c30); hm.box(0.4, 0.3, 0.3, 0, -4.5, 0, COL.red, { layer: 'metal' }); hm.cyl(0.06, 0.25, 0.06, 0, -4.7, 0, 0x30353d, { layer: 'metal' });
    hm.build(hook);
    b.anims.push((t) => { slew.rotation.y = 0.5 + Math.sin(t * 0.05) * 0.5; hook.rotation.z = Math.sin(t * 0.9) * 0.05; });
  },

  fishStall(b, w, d, h) {
    const m = new Mesher(), r = rng(b.v + 3), stripe = [COL.red, COL.teal, COL.yellow, COL.navy][b.v % 4];
    m.box(w, 0.95, d * 0.55, 0, 0, d * 0.2, COL.wood, { ao: 0.2 });
    m.box(w, 0.1, d * 0.6, 0, 0.95, d * 0.2, 0xd8d4c8);
    // ice tray with fish
    m.box(w - 0.5, 0.12, d * 0.4, 0, 1.05, d * 0.2, 0xe8f2f6);
    for (let i = 0; i < 7; i++) { const c = [0x9fb2c2, 0xc8a690, 0x8a98a8, 0xd9b48a][i % 4]; m.sph(0.17, 0.05, 0.07, -w / 2 + 0.5 + i * (w - 1) / 6, 1.19, d * 0.2 + (r() - 0.5) * 0.35, c, { ry: r() * 3 }); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.cyl(0.05, h - 0.1, 0.05, sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08), COL.woodDark);
    // striped awning, tilted down towards the customers (front = +z)
    for (let i = 0; i < 8; i++) m.box(w / 8 + 0.01, 0.07, d - 0.2, -w / 2 + (i + 0.5) * w / 8, h - 0.48 + (i % 2) * 0.004, 0.07, i % 2 ? COL.white : stripe, { rx: 0.2 });
    m.box(w, 0.2, 0.05, 0, h - 0.5, d / 2 - 0.06, stripe, { rx: 0.05 });
    m.box(w * 0.7, 0.35, 0.05, 0, h - 0.05, -d / 2 + 0.05, 0x2d3b4c); m.box(w * 0.62, 0.22, 0.02, 0, h, -d / 2 + 0.08, 0xf2dfa8, { layer: 'glow', k: 0.8 });
    // crates at the side and back
    for (const [x, z, k] of [[w / 2 - 0.25, -d / 2 + 0.3, 0], [-w / 2 + 0.25, -d / 2 + 0.3, 1]]) { m.box(0.45, 0.4, 0.45, x, 0, z, COL.wood); m.box(0.47, 0.06, 0.47, x, 0.4, z, COL.woodDark); if (k) m.box(0.45, 0.4, 0.45, x, 0.46, z, COL.wood); }
    m.cyl(0.18, 0.42, 0.18, -w / 2 + 0.5, 0, -d / 2 + 0.9, 0x3d7bd0, { layer: 'gloss' });
    m.build(b.g);
  },

  boatCabin(b, w, d, h0) {
    const m = new Mesher(), h = h0 * 0.8;
    m.box(w, h * 0.62, d, 0, 0, 0, COL.white, { ao: 0.15 });
    m.box(w + 0.12, 0.12, d + 0.12, 0, h * 0.62, 0, COL.red, { layer: 'metal' });
    for (const sx of [-1, 1]) m.box(0.04, 0.45, d * 0.62, sx * (w / 2 + 0.005), h * 0.28, 0, 0x2b4258, { layer: 'glass', k: 1 });
    m.box(w * 0.62, 0.45, 0.04, 0, h * 0.28, d / 2 + 0.005, 0x2b4258, { layer: 'glass' });
    // wheelhouse on top
    m.box(w * 0.7, h * 0.3, d * 0.7, 0, h * 0.74, 0, 0xe6e1d3, { ao: 0.1 });
    m.box(w * 0.74, 0.07, d * 0.74, 0, h * 1.04 - 0.07, 0, 0x30353d, { layer: 'metal' });
    m.box(w * 0.6, 0.2, 0.04, 0, h * 0.84, d * 0.35 + 0.01, 0x2b4258, { layer: 'glass' });
    m.cyl(0.03, h * 0.18, 0.03, w * 0.25, h * 1.02 - 0.02, -d * 0.2, 0x30353d, { layer: 'metal' });
    m.cyl(0.13, 0.6, 0.13, -w * 0.28, h * 0.62 + 0.1, -d * 0.18, 0x3a3d44, { layer: 'metal' });
    m.sph(0.07, 0.07, 0.07, w * 0.25, h * 1.2, -d * 0.2, 0xffe49a, { layer: 'glow' });
    m.build(b.g);
  },

  netPile(b, w, d, h) {
    const m = new Mesher(), r = rng(b.v + 5);
    for (let i = 0; i < 12; i++) m.sph(0.34 + r() * 0.16, 0.16 + r() * 0.08, 0.3 + r() * 0.1, (r() - 0.5) * (w - 0.9), 0.14 + r() * 0.12, (r() - 0.5) * (d - 0.7), i % 3 ? 0x3d6b72 : 0x335962, { k: 0.8 + r() * 0.35 });
    for (let i = 0; i < 6; i++) m.sph(0.1, 0.1, 0.1, (r() - 0.5) * (w - 0.3), 0.3 + r() * 0.1, (r() - 0.5) * (d - 0.3), i % 2 ? 0xf0872c : 0xe8e0c8, { layer: 'gloss' });
    m.box(w, 0.04, d, 0, 0, 0, 0x30353d);
    m.build(b.g);
  },

  rodRack(b, w, d, h) {
    const m = new Mesher(), r = rng(b.v + 9);
    for (const sx of [-1, 1]) m.box(0.08, h * 0.55, d, sx * (w / 2 - 0.08), 0, 0, COL.woodDark);
    m.box(w, 0.07, d, 0, h * 0.5, 0, COL.wood);
    const n = 7;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.25 + i * (w - 0.5) / (n - 1), lean = (r() - 0.5) * 0.12;
      m.prim('cyl', 0.012, h * 1.0, 0.012, x, 0.02, 0, [0x2a2a2e, 0x6b4a2a, 0x2c5a6b][i % 3], { rz: lean, rx: -0.08 });
      m.sph(0.035, 0.035, 0.035, x + lean * -h * 0.45, h * 0.52, 0.1, 0x30353d);
    }
    m.build(b.g);
  },

  mooring(b, w, d, h) {
    const m = new Mesher();
    m.cyl(w * 0.5, 0.12, w * 0.5, 0, 0, 0, 0x30353d, { layer: 'metal' });
    m.cyl(w * 0.32, h - 0.12, w * 0.32, 0, 0.12, 0, 0x3a3f46, { top: 0.82, layer: 'metal' });
    m.cyl(w * 0.45, 0.1, w * 0.45, 0, h - 0.1, 0, 0x2a2e34, { layer: 'metal' });
    m.cyl(w * 0.5, 0.05, w * 0.5, 0, 0.35, 0, COL.yellow);
    m.build(b.g);
  },
};

// ---------------------------------------------------------------- decor helpers
// Cylinder from A to B (+y primitive oriented along the segment).
const seg = (m, a, c, r, col, layer = 'solid') => {
  const dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2], hz = Math.hypot(dx, dz), len = Math.hypot(hz, dy);
  m.prim('cyl', r, len, r, a[0], a[1], a[2], col, { rx: Math.atan2(hz, dy), ry: Math.atan2(dx, dz), layer });
};

const hexAdd = (c) => new THREE.Color(c);

const DECOR = {
  // props: basin [x, z, w, d]; The sea ring starts at the arena edge (+-32).
  hbSea(b) {
    const [bx, bz, bw, bd] = b.prop.basin ?? [0, 26, 22, 12];
    const ripple = rippleTex('hbripple', 7);
    // base water colour with vertex tint: shallow turquoise near the edge, deep blue far away
    const mkRing = () => {
      const S = 32, F = 360, g = new THREE.BufferGeometry(), pos = [], col = [], idx = [];
      const ring = [[-F, -F], [F, -F], [F, F], [-F, F]], inner = [[-S, -S], [S, -S], [S, S], [-S, S]];
      const shallow = new THREE.Color(0x58b3b4), deep = new THREE.Color(0x1f5f86), haze = new THREE.Color(0xe9c79a);
      // 4 trapezoids between the hole and the outer square, with an extra mid ring to grade colour with distance
      const levels = [[S, shallow], [S + 10, new THREE.Color(0x3a97aa)], [S + 40, deep], [F, haze.clone().lerp(deep, 0.35)]];
      const corners = (s) => [[-s, -s], [s, -s], [s, s], [-s, s]];
      levels.forEach(([s, c]) => corners(s).forEach(([x, z]) => { pos.push(x, WATER_Y, z); col.push(c.r, c.g, c.b); }));
      for (let l = 0; l < levels.length - 1; l++) for (let k = 0; k < 4; k++) {
        const a = l * 4 + k, a2 = l * 4 + (k + 1) % 4, c = (l + 1) * 4 + k, c2 = (l + 1) * 4 + (k + 1) % 4;
        idx.push(a, c, c2, a, c2, a2);
      }
      void ring; void inner;
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    const waterMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.15, emissive: 0x3b5c6a, emissiveIntensity: 0.55 });
    const ring = new THREE.Mesh(mkRing(), waterMat);
    ring.receiveShadow = false; ring.castShadow = false; ring.userData.noCast = true;
    // index winding makes normals face down for some quads; force up-facing normals
    const nr = ring.geometry.attributes.normal;
    for (let i = 0; i < nr.count; i++) nr.setXYZ(i, 0, 1, 0);
    b.g.add(ring);
    // basin: a graded grid so it reads as shallow turquoise at the edges and deeper blue in the middle
    const nx = Math.round(bw), nz = Math.round(bd), bp = [], bc = [], bi = [];
    const edge = new THREE.Color(0x6fc3b8), mid = new THREE.Color(0x2a7fa0);
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx, v = j / nz, e = Math.min(u, 1 - u, v * 0.5 + 0.0, 1) * 2;
      const t = Math.min(1, Math.max(0, e * 2.2)), c = edge.clone().lerp(mid, t);
      bp.push(bx - bw / 2 + u * bw, WATER_Y + 0.002, bz - bd / 2 + v * bd); bc.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; bi.push(a, a + nx + 1, a + nx + 2, a, a + nx + 2, a + 1); }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3));
    bg.setAttribute('normal', new THREE.Float32BufferAttribute(bp.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); bg.setIndex(bi);
    const basinMat = waterMat.clone();
    basinMat.polygonOffset = true; basinMat.polygonOffsetFactor = -6; basinMat.polygonOffsetUnits = -6;
    const basin = new THREE.Mesh(bg, basinMat);
    basin.receiveShadow = false; basin.castShadow = false;
    b.g.add(basin);
    // shimmer: two additive ripple layers scrolling in opposite directions over basin and sea
    const mkShimmer = (w2, d2, x, z, y, rx, rz, speed, op, off) => {
      const m = texPlane(w2, d2, ripple, { repeatX: rx, repeatY: rz, y, opacity: op, basic: true, color: 0xffffff, offset: off });
      m.material.blending = THREE.AdditiveBlending; m.material.fog = true; if (m.material.map) m.material.map.wrapS = m.material.map.wrapT = THREE.RepeatWrapping;
      m.position.x = x; m.position.z = z; m.receiveShadow = false; m.castShadow = false;
      return [m, speed];
    };
    const sh = [
      mkShimmer(bw, bd, bx, bz, WATER_Y + 0.006, bw / 5, bd / 5, 0.05, 0.55, 7),
      mkShimmer(bw, bd, bx, bz, WATER_Y + 0.008, bw / 3.4, bd / 3.4, -0.035, 0.4, 8),
    ];
    for (const [m] of sh) b.g.add(m);
    // sea beyond: a few large shimmer planes around the hole
    const sea = [];
    for (const [w2, d2, x, z] of [[170, 120, 0, -92], [170, 120, 0, 92], [120, 70, -92, 0], [120, 70, 92, 0]]) {
      const [m, sp] = mkShimmer(w2, d2, x, z, WATER_Y + 0.004, w2 / 9, d2 / 9, 0.025, 0.28, 4);
      sea.push([m, sp]); b.g.add(m);
    }
    // quay coping + foam: stone lip around the arena, skipping the basin inlet on the south edge
    const q = new Mesher();
    const lip = (x0, z0, x1, z1) => {
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w2 = Math.abs(x1 - x0), d2 = Math.abs(z1 - z0);
      q.box(w2, 0.2, d2, cx, 0, cz, COL.stone, { ao: 0.15, layer: 'solid' });
    };
    const bx0 = bx - bw / 2, bx1 = bx + bw / 2;
    lip(-32.4, -32.4, 32.4, -31.6); lip(-32.4, -32.4, -31.6, 32.4); lip(31.6, -32.4, 32.4, 32.4);
    lip(-32.4, 31.6, bx0, 32.4); lip(bx1, 31.6, 32.4, 32.4);
    // basin kerb on its land sides (north edge and the two sides it meets the quay)
    lip(bx0 - 0.3, bz - bd / 2 - 0.3, bx1 + 0.3, bz - bd / 2); lip(bx0 - 0.3, bz - bd / 2, bx0, 32); lip(bx1, bz - bd / 2, bx1 + 0.3, 32);
    // dark stone tops stripe and joint marks
    for (let x = -31; x < 32; x += 2) q.box(0.05, 0.005, 0.6, x, 0.2, -32, COL.stoneDark, { layer: 'decal' });
    q.build(b.g);
    // foam: soft white fringe along the quay waterline (outside the arena) and around the basin shore
    const foam = new Mesher();
    const strip = (x0, z0, x1, z1, wd) => foam.quad(Math.abs(x1 - x0) + (x1 === x0 ? wd : 0), Math.abs(z1 - z0) + (z1 === z0 ? wd : 0), (x0 + x1) / 2, WATER_Y + 0.01, (z0 + z1) / 2, 0xf4f1e6, { layer: 'add' });
    for (const [x0, z0, x1, z1] of [[-33, -32.6, 33, -32.6], [-32.6, -33, -32.6, 33], [32.6, -33, 32.6, 33], [-33, 32.6, bx0, 32.6], [bx1, 32.6, 33, 32.6], [bx0 - 0.5, bz - bd / 2 + 0.5, bx1 + 0.5, bz - bd / 2 + 0.5], [bx0 - 0.5, bz - bd / 2, bx0 - 0.5, 32], [bx1 + 0.5, bz - bd / 2, bx1 + 0.5, 32]]) strip(x0, z0, x1, z1, 1.1);
    const fm = foam.build(b.g, { cast: false });
    if (fm.add) { fm.add.material = fm.add.material.clone(); fm.add.material.opacity = 0.5; fm.add.material.color = hexAdd(0xffffff); }
    b.anims.push((t) => {
      for (const [m, sp] of sh) { m.material.map.offset.x = (t * sp) % 1; m.material.map.offset.y = (t * sp * 0.6) % 1; }
      for (const [m, sp] of sea) { m.material.map.offset.x = (t * sp) % 1; m.material.map.offset.y = (t * sp * 0.5) % 1; }
      if (fm.add) fm.add.material.opacity = 0.42 + Math.sin(t * 0.9) * 0.1;
      waterMat.emissiveIntensity = 0.55 + Math.sin(t * 0.7) * 0.05;
    });
  },

  // props: decks [[x, z, w, d, top, bottom]] — plank overlays + piles + rails for each walkway platform.
  hbPiers(b) {
    const tex = plankTex();
    const m = new Mesher();
    for (const [x, z, w, d, top, bottom = top - 0.2, rail = 1] of b.prop.decks ?? []) {
      const long = d >= w;
      const pl = texPlane(w - 0.04, d - 0.04, tex, { repeatX: long ? (w - 0.04) / 1.0 : (d - 0.04) / 1.0, repeatY: long ? (d - 0.04) / 1.0 : (w - 0.04) / 1.0, y: top + 0.012, rough: 0.9, offset: 4 });
      if (!long) pl.rotation.y = Math.PI / 2;
      pl.position.x = x; pl.position.z = z; pl.receiveShadow = true; b.g.add(pl);
      // piles under the corners and every ~3 m along the sides
      const n = Math.max(2, Math.round((long ? d : w) / 3) + 1);
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
        const u = -(long ? d : w) / 2 + 0.2 + i * ((long ? d : w) - 0.4) / (n - 1);
        const px = long ? x + s * (w / 2 - 0.12) : x + u, pz = long ? z + u : z + s * (d / 2 - 0.12);
        m.cyl(0.14, top + 0.9, 0.14, px, -0.8, pz, 0x4d3822, { layer: 'solid' });
        m.cyl(0.15, 0.05, 0.15, px, top + 0.02, pz, 0x30353d, { layer: 'metal' });
      }
      // low rail posts + rope on the outer edge
      if (rail) for (const s of [-1, 1]) for (let i = 0; i < n; i += 1) {
        const u = -(long ? d : w) / 2 + 0.2 + i * ((long ? d : w) - 0.4) / (n - 1);
        const px = long ? x + s * (w / 2 - 0.08) : x + u, pz = long ? z + u : z + s * (d / 2 - 0.08);
        if (i % 2 === 0) m.cyl(0.035, 0.3, 0.035, px, top, pz, COL.woodDark);
      }
      m.box(w, 0.12, d, x, top - 0.12, z, 0x4d3822, { layer: 'solid', ao: 0 });
    }
    m.build(b.g);
  },

  // props: boats [[x, z, w, d, deck, colour, phase]] — hull decor bobbing with the swell. Bow points +z.
  hbBoats(b) {
    for (const [x, z, w, d, deck, col = COL.navy, phase = 0, kind = 'trawler'] of b.prop.boats ?? []) {
      const hull = new THREE.Group(), m = new Mesher();
      const hy = deck - 1.1, bodyD = d - w * 0.5, sh = 1.12;
      m.box(w, 1.15, bodyD, 0, hy, -w * 0.25, col, { top: sh, ao: 0.22 });
      m.box(w * 0.7, 1.15, w * 0.7, 0, hy, bodyD / 2 - w * 0.25, col, { top: sh, ao: 0.22, ry: Math.PI / 4 });
      m.box(w * 1.03, 0.14, bodyD, 0, deck - 0.15, -w * 0.25, COL.white, { top: 1.0 });
      m.box(w * 0.74, 0.14, w * 0.74, 0, deck - 0.15, bodyD / 2 - w * 0.25, COL.white, { ry: Math.PI / 4 });
      m.box(w * 1.02, 0.1, bodyD, 0, hy + 0.1, -w * 0.25, COL.red, { top: 1.0 });
      // rub rail, fenders, mast
      for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) m.cyl(0.1, 0.4, 0.1, sx * (w / 2 + 0.07), deck - 0.7, -bodyD / 2 + 0.6 + i * (bodyD / 3), 0x222428, { layer: 'solid' });
      if (kind === 'trawler') {
        m.cyl(0.07, 4.2, 0.07, 0, deck, -d * 0.18, 0x3a3d44, { layer: 'metal' });
        m.box(2.2, 0.06, 0.06, 0, deck + 3.3, -d * 0.18, 0x3a3d44, { layer: 'metal' });
        m.box(0.06, 0.06, 2.4, 0, deck + 2.2, d * 0.1, 0x3a3d44, { layer: 'metal', rx: 0.4 });
        for (const s of [-1, 1]) m.sph(0.06, 0.06, 0.06, s * 1.1, deck + 3.3, -d * 0.18, s > 0 ? 0x3ae070 : 0xe03a30, { layer: 'glow' });
      } else {
        m.box(w * 0.7, 0.07, 0.5, 0, deck - 0.25, 0.1, COL.wood); m.box(w * 0.7, 0.07, 0.5, 0, deck - 0.25, -bodyD * 0.3, COL.wood);
      }
      m.build(hull, { cast: true });
      hull.position.set(x, 0, z);
      b.g.add(hull);
      const base = hull.position.y;
      b.anims.push((t) => { hull.position.y = base + Math.sin(t * 1.1 + phase) * 0.03; hull.rotation.z = Math.sin(t * 0.8 + phase) * 0.012; hull.rotation.x = Math.sin(t * 0.6 + phase * 1.7) * 0.01; });
      // water ring where the hull meets the surface
      const foam = new Mesher();
      foam.pool(Math.max(w, d) * 0.62, 0, WATER_Y + 0.012, 0, 0xffffff, 0.22, 16, w / Math.max(w, d) * 1.1, d / Math.max(w, d));
      const fm = foam.build(hull, { cast: false });
      void fm;
    }
  },

  // props: ropes [[x0, y0, z0, x1, y1, z1]] mooring lines with a slight sag
  hbRopes(b) {
    const m = new Mesher();
    for (const [x0, y0, z0, x1, y1, z1] of b.prop.ropes ?? []) {
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, my = Math.min(y0, y1) - 0.15;
      seg(m, [x0, y0, z0], [mx, my, mz], 0.025, 0xc9b78a); seg(m, [mx, my, mz], [x1, y1, z1], 0.025, 0xc9b78a);
    }
    m.build(b.g, { cast: false });
  },

  // Portal crane beam between two craneLeg props at x +-w/2; trolley, load and hook swing slowly.
  hbCrane(b, w) {
    const y = COL.yellow, top = 8.6, g = new Mesher();
    g.box(w + 2.0, 0.3, 0.3, 0, top, 0.55, y, { layer: 'metal' }); g.box(w + 2.0, 0.3, 0.3, 0, top, -0.55, y, { layer: 'metal' });
    for (let i = 0; i < Math.round(w + 2); i++) g.box(0.9, 0.06, 0.06, -(w + 2) / 2 + 0.5 + i * (w + 1) / Math.round(w + 2), top + 0.1, 0, y, { layer: 'metal', ry: 0.9 * (i % 2 ? 1 : -1) });
    g.box(w + 2.0, 0.08, 1.3, 0, top + 0.3, 0, 0x40454c, { layer: 'metal' });
    g.box(1.2, 1.1, 1.0, -w / 2 - 0.5, top - 1.05, 0.6, 0xe8e4d8); g.box(0.04, 0.5, 0.7, -w / 2 - 0.5 + 0.61, top - 0.8, 0.6, 0x9dc4e8, { layer: 'glass' });
    g.box(0.8, 0.4, 0.5, w / 2 + 0.6, top + 0.3, 0, 0x6b6e75);
    g.build(b.g);
    const trolley = new THREE.Group(); trolley.position.set(0, top, 0); b.g.add(trolley);
    const t = new Mesher();
    t.box(0.9, 0.3, 0.9, 0, -0.1, 0, 0x40454c, { layer: 'metal' });
    t.build(trolley);
    const load = new THREE.Group(); trolley.add(load);
    const l = new Mesher();
    l.cyl(0.02, 3.0, 0.02, 0, -3.1, 0, 0x2a2c30);
    l.box(1.6, 0.14, 0.8, 0, -3.25, 0, 0x30353d, { layer: 'metal' });
    l.box(1.4, 0.9, 0.7, 0, -4.15, 0, [0xc2543d, 0x2f6aa8, 0x3f8a5f][b.v % 3], { ao: 0.2 });
    for (const s of [-1, 1]) seg(l, [s * 0.75, -3.25, 0], [s * 0.7, -3.25, 0], 0.01, 0x2a2c30);
    l.build(load);
    b.anims.push((tt) => { trolley.position.x = Math.sin(tt * 0.09) * (w / 2 - 0.8); load.rotation.z = Math.sin(tt * 0.8) * 0.04; load.rotation.x = Math.sin(tt * 0.6) * 0.03; });
  },

  // props: sun [x,y,z] direction (default SW), horizon / zenith colours.
  hbSky(b) {
    const top = new THREE.Color(b.prop.zenith ?? 0x5c8dc2), hor = new THREE.Color(b.prop.horizon ?? 0xe9c79a), warm = new THREE.Color(0xffa860), c = new THREE.Color();
    const R = 95, g = new THREE.SphereGeometry(R, 28, 14), p = g.attributes.position, col = [];
    const sun = new THREE.Vector3(...(b.prop.sun ?? [-34, 20, 22])).normalize();
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)), e = Math.max(0, v.y / R), tt = Math.pow(e, 0.55);
      c.copy(hor).lerp(top, Math.min(1, tt * 1.15));
      const s = Math.max(0, v.clone().normalize().dot(sun));
      c.lerp(warm, Math.pow(s, 6) * 0.55);
      if (v.y < 0) c.copy(hor);
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const dome = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    dome.renderOrder = -10; b.g.add(dome);
    // sun disc + glow
    const disc = new THREE.Mesh(new THREE.CircleGeometry(5.2, 24), new THREE.MeshBasicMaterial({ color: 0xfff1c8, fog: false, depthWrite: false }));
    disc.position.copy(sun.clone().multiplyScalar(R * 0.96)); disc.lookAt(0, 0, 0); b.g.add(disc);
    const halo = new THREE.Mesh(new THREE.CircleGeometry(16, 28), new THREE.MeshBasicMaterial({ color: 0xffb36a, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, fog: false, depthWrite: false }));
    halo.position.copy(sun.clone().multiplyScalar(R * 0.95)); halo.lookAt(0, 0, 0); b.g.add(halo);
    // hills on the northern horizon and distant ships
    const r = rng(41), far = new Mesher();
    for (let i = 0; i < 16; i++) {
      const a = Math.PI * (1.12 + i * 0.0475) + (r() - 0.5) * 0.04, rad = 84 + r() * 6, hh = 7 + r() * 9, wd = 14 + r() * 14;
      far.cone(wd, hh, wd * 0.8, Math.cos(a) * rad, -0.5, Math.sin(a) * rad, i % 2 ? 0x7e9a86 : 0x93ad94, { k: 0.8 + r() * 0.3, layer: 'glow' });
    }
    for (const [x, z, sc, col] of [[-48, -62, 1.2, 0x39414d], [38, -70, 1.6, 0x5a3a36], [60, 46, 1.0, 0x3b4a5c], [-66, 40, 1.4, 0x4a5058], [20, 76, 1.3, 0x2f3a46]]) {
      far.box(9 * sc, 2.6 * sc, 2.4 * sc, x, WATER_Y, z, col, { layer: 'glow', k: 0.75 }); far.box(2.4 * sc, 2.6 * sc, 1.9 * sc, x - 2.6 * sc, WATER_Y + 2.6 * sc, z, 0xd8d3c6, { layer: 'glow', k: 0.8 });
      far.cyl(0.4 * sc, 2 * sc, 0.4 * sc, x - 1 * sc, WATER_Y + 2.6 * sc, z, 0x9a3f35, { layer: 'glow', k: 0.75 });
      for (let k = 0; k < 4; k++) far.box(1.8 * sc, 1.3 * sc, 2.0 * sc, x + (k - 0.5) * 1.9 * sc + 1.2 * sc, WATER_Y + 2.6 * sc, z, [0xc2543d, 0x2f6aa8, 0xd0a030, 0x3f8a5f][k], { layer: 'glow', k: 0.72 });
    }
    far.build(b.g, { cast: false });
    // seagulls circling
    const gull = new THREE.BufferGeometry();
    gull.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, -0.7, 0.18, -0.1, 0, 0, -0.14, 0, 0, 0.12, 0, 0, -0.14, 0.7, 0.18, -0.1], 3));
    gull.computeVertexNormals();
    const gm = new THREE.MeshBasicMaterial({ color: 0xfaf8f0, side: THREE.DoubleSide, fog: true });
    const N = 9, inst = new THREE.InstancedMesh(gull, gm, N);
    inst.frustumCulled = false; inst.castShadow = false;
    const o = new THREE.Object3D(), gr = rng(77);
    const params = Array.from({ length: N }, (_, i) => ({ cx: [-16, 8, 22][i % 3] + (gr() - 0.5) * 8, cz: [12, -14, 24][(i + 1) % 3] + (gr() - 0.5) * 8, rad: 5 + gr() * 7, h: 9 + gr() * 6, sp: (0.18 + gr() * 0.16) * (i % 2 ? 1 : -1), ph: gr() * 6.28, fl: 3 + gr() * 2 }));
    const place = (t) => {
      params.forEach((q, i) => {
        const a = q.ph + t * q.sp;
        o.position.set(q.cx + Math.cos(a) * q.rad, q.h + Math.sin(t * 0.5 + q.ph) * 0.8, q.cz + Math.sin(a) * q.rad);
        o.rotation.set(0, -a + (q.sp > 0 ? Math.PI : 0), Math.sin(t * 0.3 + q.ph) * 0.25 * (q.sp > 0 ? 1 : -1));
        o.scale.set(1, 0.5 + 0.9 * Math.abs(Math.sin(t * q.fl + q.ph)), 1);
        o.updateMatrix(); inst.setMatrixAt(i, o.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
    };
    place(0); b.g.add(inst); b.anims.push(place);
  },

  hbShadows(b) {
    b.g.add(contactShadows(b.prop.rects ?? [], { y: 0.026, opacity: 0.36, grow: 0.4 }));
  },
};

registerProps(TYPES, { ...BUILD, ...DECOR });
export { TYPES as HARBOR_TYPES };
void shade; void hexStr;
