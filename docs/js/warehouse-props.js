import * as THREE from 'three';
import { registerProps } from './props.js?v=render3';
import { Mesher, canvasTex, texPlane, contactShadows, rng, h2, hexStr, shade, hasDom } from './yard-kit.js?v=yard1';

// Warehouse Run prop family: racking, trucks, conveyors, containers, mezzanine kit, plus decor-only builders for the
// painted concrete floor, wall dressing, lights, skylight shafts, the dock and the outer yard backdrop.
// Solid props fill their w x d footprint; decor stays on the stack ground 0.02 / paths 0.03 / marks 0.04.

const TYPES = {
  rackRun: { w: 8, d: 1.2, h: 3, cls: 'tall' },
  truckRig: { w: 2.6, d: 11.4, h: 3.6, cls: 'tall' },
  cargo: { w: 6, d: 2.4, h: 2.4, cls: 'tall' },
  cargoStack: { w: 6, d: 2.4, h: 4.9, cls: 'tall' },
  conveyor: { w: 8, d: 0.9, h: 0.9, cls: 'low', traverse: 'vault', sight: false },
  overConveyor: { w: 8, d: 0.9, h: 1.9, cls: 'tall', sight: false },
  palletLoad: { w: 1.2, d: 1.2, h: 1.0, cls: 'low', traverse: 'vault' },
  palletJack: { w: 0.6, d: 1.8, h: 0.95, cls: 'low', traverse: 'vault', sight: false },
  rollCart: { w: 0.9, d: 1.2, h: 1, cls: 'low', traverse: 'vault', sight: false },
  yBollard: { w: 0.3, d: 0.3, h: 0.9, cls: 'low', traverse: 'vault', sight: false },
  steelColumn: { w: 0.5, d: 0.5, h: 3.2, cls: 'tall', sight: false },
  catRail: { w: 3, d: 0.12, h: 1.05, cls: 'low', traverse: 'vault', sight: false },
  officeBlock: { w: 6, d: 4.6, h: 2.8, cls: 'tall' },
  fuelTank: { w: 1.6, d: 1.6, h: 1.8, cls: 'mid', traverse: 'climb' },
  // decor
  whFloor: { w: 64, d: 64, h: 0.04, cls: 'decor', decor: true },
  whWalls: { w: 64, d: 64, h: 7.5, cls: 'decor', decor: true },
  whLights: { w: 64, d: 64, h: 8, cls: 'decor', decor: true },
  whDock: { w: 26, d: 4, h: 3, cls: 'decor', decor: true },
  whYard: { w: 64, d: 64, h: 14, cls: 'decor', decor: true },
  whSigns: { w: 64, d: 64, h: 3, cls: 'decor', decor: true },
  whShadows: { w: 64, d: 64, h: 0.03, cls: 'decor', decor: true },
  oilSpill: { w: 4, d: 3, h: 0.08, cls: 'decor', decor: true },
};

const C = {
  blue: 0x2f5fa8, orange: 0xf08a24, steel: 0x7d8794, dark: 0x2a2e36, yellow: 0xf2c230, red: 0xd2453a, white: 0xe8ecf0,
  card: [0xb98c5a, 0xc99a62, 0xa97b4a, 0xd8b078, 0xc2905a], wrap: 0xdfe8ee, pallet: 0x9c7448, rubber: 0x23252a,
};
const pick = (arr, r) => arr[Math.floor(r() * arr.length) % arr.length];

// ---------------------------------------------------------------- textures
const concreteBase = (g, w, h, r, base, light) => {
  g.fillStyle = hexStr(base); g.fillRect(0, 0, w, h);
  for (let i = 0; i < 14000; i++) { g.fillStyle = r() > 0.5 ? `rgba(255,255,255,${0.02 + r() * 0.05})` : `rgba(0,0,0,${0.02 + r() * 0.06})`; g.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 3); }
  for (let i = 0; i < 160; i++) {
    const x = r() * w, y = r() * h, rad = 20 + r() * 90, gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, r() > 0.5 ? `rgba(255,255,255,${0.04 + r() * 0.05})` : `rgba(0,0,0,${0.05 + r() * 0.07})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  if (light) { g.fillStyle = hexStr(light); g.globalAlpha = 0.04; g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
};

function floorTexture(marks, base) {
  return canvasTex(2048, 2048, (g, w, h) => {
    const r = rng(77), S = 32, X = (x) => (x + 32) * S, Z = (z) => (z + 32) * S;
    concreteBase(g, w, h, r, base ?? 0x8a8d94);
    // slab joints every 8 m with a lighter lip, faint saw-cuts every 4 m
    for (let i = 0; i <= 8; i++) {
      g.fillStyle = 'rgba(25,27,34,0.5)'; g.fillRect(i * 256 - 1.5, 0, 3, h); g.fillRect(0, i * 256 - 1.5, w, 3);
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(i * 256 + 1.5, 0, 2, h); g.fillRect(0, i * 256 + 1.5, w, 2);
    }
    g.fillStyle = 'rgba(25,27,34,0.16)';
    for (let i = 0; i < 8; i++) { g.fillRect(i * 256 + 128 - 0.5, 0, 1, h); g.fillRect(0, i * 256 + 128 - 0.5, w, 1); }
    // tyre arcs and skid streaks
    g.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const cx = r() * w, cy = r() * h, rad = 120 + r() * 380, a0 = r() * 6.28, len = 0.5 + r() * 0.9;
      for (const off of [0, 22]) { g.strokeStyle = `rgba(14,15,20,${0.07 + r() * 0.08})`; g.lineWidth = 9 + r() * 5; g.beginPath(); g.arc(cx, cy, rad + off, a0, a0 + len); g.stroke(); }
    }
    for (let i = 0; i < 26; i++) {
      const x = r() * w, y = r() * h, a = r() * 6.28, l = 150 + r() * 400;
      g.strokeStyle = 'rgba(14,15,20,0.1)'; g.lineWidth = 10; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    for (const mk of marks ?? []) drawMark(g, mk, X, Z, S);
  }, { key: `whfloor${base}${(marks ?? []).length}`, aniso: 8 });
}

function drawMark(g, mk, X, Z, S) {
  const [kind] = mk;
  g.save();
  if (kind === 'line') {
    const [, x1, z1, x2, z2, col = 0xf2c230, wd = 0.15, dash] = mk;
    g.strokeStyle = hexStr(col); g.lineWidth = wd * S; g.globalAlpha = 0.92; g.setLineDash(dash ? [dash * S, dash * S * 0.8] : []);
    g.beginPath(); g.moveTo(X(x1), Z(z1)); g.lineTo(X(x2), Z(z2)); g.stroke();
  } else if (kind === 'rect') {
    const [, x, z, w, d, col = 0xf2c230, mode = 'stroke', wd = 0.15] = mk;
    g.globalAlpha = 0.92;
    if (mode === 'fill') { g.fillStyle = hexStr(col); g.fillRect(X(x - w / 2), Z(z - d / 2), w * S, d * S); }
    else if (mode === 'hatch') {
      g.beginPath(); g.rect(X(x - w / 2), Z(z - d / 2), w * S, d * S); g.clip();
      g.fillStyle = '#25272d'; g.fillRect(X(x - w / 2), Z(z - d / 2), w * S, d * S);
      g.strokeStyle = hexStr(col); g.lineWidth = 0.42 * S;
      for (let k = -d * S; k < (w + d) * S; k += 0.9 * S) { g.beginPath(); g.moveTo(X(x - w / 2) + k, Z(z + d / 2)); g.lineTo(X(x - w / 2) + k + d * S, Z(z - d / 2)); g.stroke(); }
    } else { g.strokeStyle = hexStr(col); g.lineWidth = wd * S; g.strokeRect(X(x - w / 2), Z(z - d / 2), w * S, d * S); }
  } else if (kind === 'text') {
    const [, x, z, str, size = 1.2, col = 0xf2f2f2, rot = 0] = mk;
    g.globalAlpha = 0.85; g.translate(X(x), Z(z)); g.rotate(rot); g.fillStyle = hexStr(col);
    g.font = `800 ${size * S}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(str, 0, 0);
  } else if (kind === 'stain') {
    const [, x, z, rad, col = 0x14151a, a = 0.55] = mk;
    const gr = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), rad * S);
    gr.addColorStop(0, `rgba(${(col >> 16) & 255},${(col >> 8) & 255},${col & 255},${a})`); gr.addColorStop(0.7, `rgba(${(col >> 16) & 255},${(col >> 8) & 255},${col & 255},${a * 0.5})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(X(x - rad), Z(z - rad), rad * 2 * S, rad * 2 * S);
  }
  g.restore();
}

const corrugatedTex = (tint = '#ffffff') => canvasTex(128, 128, (g, w, h) => {
  const r = rng(5);
  for (let x = 0; x < w; x += 8) {
    const gr = g.createLinearGradient(x, 0, x + 8, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0.0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(0,0,0,0.28)');
    g.fillStyle = gr; g.fillRect(x, 0, 8, h);
  }
  for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.08})`; g.fillRect(r() * w, r() * h, 1, 4 + r() * 18); }
}, { key: `corr${tint}` });

const slatTex = () => canvasTex(64, 128, (g, w, h) => {
  g.fillStyle = '#d9dde2'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16) {
    const gr = g.createLinearGradient(0, y, 0, y + 16);
    gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(0.8, 'rgba(0,0,0,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0.4)');
    g.fillStyle = gr; g.fillRect(0, y, w, 16);
  }
}, { key: 'slat' });

const beltTex = () => canvasTex(64, 64, (g, w, h) => {
  g.fillStyle = '#34363c'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 8) { g.fillStyle = x % 16 ? '#3c3f46' : '#2b2d33'; g.fillRect(x, 0, 6, h); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x + 6, 0, 1, h); }
  g.strokeStyle = 'rgba(240,200,60,0.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 3); g.lineTo(w, 3); g.moveTo(0, h - 3); g.lineTo(w, h - 3); g.stroke();
}, { key: 'belt' });

// Sign atlas: 5 x 5 cells of 192 px. 0-7 icons, 8-17 door numbers 1..10.
const SIGNS = [['FORKLIFT', '#f2c230', '#111', 'AREA'], ['WET', '#f2c230', '#111', 'FLOOR'], ['EXIT', '#1f9d55', '#fff', '→'], ['HARD', '#2f5fa8', '#fff', 'HAT'], ['CAUTION', '#f2c230', '#111', 'STEP'], ['NO', '#d2453a', '#fff', 'ENTRY'], ['DOCK', '#2f5fa8', '#fff', '▼'], ['FIRST', '#1f9d55', '#fff', 'AID']];
export const SIGN = { forklift: 0, wet: 1, exit: 2, hat: 3, step: 4, noentry: 5, dock: 6, aid: 7, door: (n) => 8 + n - 1 };
const signAtlas = () => canvasTex(960, 960, (g) => {
  g.fillStyle = '#20232a'; g.fillRect(0, 0, 960, 960);
  const cell = (i) => [(i % 5) * 192, Math.floor(i / 5) * 192];
  SIGNS.forEach(([a, bg, fg, b], i) => {
    const [x, y] = cell(i);
    g.fillStyle = bg; g.fillRect(x + 6, y + 6, 180, 180); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(x + 14, y + 14, 164, 164);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 34px Arial, sans-serif'; g.fillText(a, x + 96, y + 64);
    g.font = '800 40px Arial, sans-serif'; g.fillText(b, x + 96, y + 118);
  });
  for (let n = 1; n <= 10; n++) {
    const [x, y] = cell(7 + n);
    g.fillStyle = '#2a2d34'; g.fillRect(x + 6, y + 6, 180, 180);
    g.fillStyle = '#f2c230'; g.font = '800 120px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), x + 96, y + 104);
  }
}, { key: 'signs', repeat: false });

// Quads sampling one atlas cell each: [x, y, z, ry, cell, size, aspect?]
function atlasMesh(list, tex, { y0 = 0 } = {}) {
  const pos = [], uv = [], ix = [];
  list.forEach(([x, y, z, ry, cell, size = 0.6, asp = 1], i) => {
    const hw = size / 2, hh = size * asp / 2, ca = Math.cos(ry), sa = Math.sin(ry);
    const u0 = (cell % 5) / 5, v0 = 1 - (Math.floor(cell / 5) + 1) / 5, e = 1 / 5;
    const corners = [[-hw, -hh, 0, 0], [hw, -hh, 1, 0], [hw, hh, 1, 1], [-hw, hh, 0, 1]];
    for (const [px, py, u, v] of corners) { pos.push(x + px * ca, y + y0 + py, z - px * sa); uv.push(u0 + u * e, v0 + v * e); }
    ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- solid builders
const cartons = (m, r, cx, cy, cz, maxW, maxD, maxH, wrapped) => {
  if (wrapped) {
    m.box(maxW, maxH, maxD, cx, cy, cz, C.wrap, { ao: 0.12 });
    m.box(maxW * 0.96, maxH * 0.55, maxD * 1.01, cx, cy + maxH * 0.2, cz, pick(C.card, r), { k: 0.9 });
    return;
  }
  const nx = maxW > 0.8 ? 2 : 1, nz = maxD > 0.8 ? 2 : 1, layers = maxH > 0.6 ? 2 : 1, bw = maxW / nx, bd = maxD / nz, bh = maxH / layers;
  for (let l = 0; l < layers; l++) for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    if (l && r() < 0.25) continue;
    m.box(bw * 0.94, bh * 0.96, bd * 0.94, cx - maxW / 2 + bw * (i + 0.5), cy + l * bh, cz - maxD / 2 + bd * (k + 0.5), pick(C.card, r), { ao: 0.1, k: 0.92 + r() * 0.14 });
  }
};

const BUILD = {
  rackRun(b, w, d, h) {
    const m = new Mesher(), r = rng(b.v * 3 + 11), bays = Math.max(1, Math.round(w / 2.7)), bw = w / bays, fill = b.prop.fill ?? 0.82;
    const levels = [0.16, 1.08, 2.0], zf = d / 2 - 0.07;
    for (let i = 0; i <= bays; i++) for (const s of [-1, 1]) {
      m.box(0.09, h, 0.09, -w / 2 + i * bw + (i === 0 ? 0.045 : i === bays ? -0.045 : 0), 0, s * zf, C.blue, { layer: 'metal' });
      m.box(0.09, 0.14, 0.2, -w / 2 + i * bw + (i === 0 ? 0.045 : i === bays ? -0.045 : 0), 0, s * zf, C.yellow); // upright guard
    }
    for (let i = 0; i <= bays; i++) for (const y of [0.55, 1.55, 2.55]) m.box(0.05, 0.05, d - 0.14, -w / 2 + i * bw + (i === 0 ? 0.045 : i === bays ? -0.045 : 0), y, 0, C.blue, { layer: 'metal' });
    for (let l = 0; l < 3; l++) for (const s of [-1, 1]) m.box(w - 0.04, 0.13, 0.06, 0, levels[l] - 0.13, s * zf, C.orange, { layer: 'metal' });
    for (let l = 0; l < 3; l++) for (let bay = 0; bay < bays; bay++) {
      if (r() > fill) continue;
      const x0 = -w / 2 + bay * bw + bw / 2, kind = r();
      if (kind < 0.2) { for (let i = 0; i < 4; i++) m.cyl(0.27, 0.8, 0.27, x0 + (i % 2 ? 0.34 : -0.34), levels[l] + 0.02, (i < 2 ? -0.22 : 0.22), pick([0x2f6fb0, 0x3a8d5a, 0xb0403a], r), { ao: 0.1 }); continue; }
      for (const sx of [-1, 1]) {
        if (r() < 0.12) continue;
        const px = x0 + sx * (bw / 4 + 0.02);
        m.box(1.1, 0.12, 0.95, px, levels[l], 0, C.pallet, { ao: 0.25 });
        cartons(m, r, px, levels[l] + 0.12, 0, 1.0, 0.9, 0.55 + r() * 0.25, kind > 0.7);
      }
    }
    m.build(b.g);
  },

  truckRig(b, w, d, h) {
    const m = new Mesher(), col = b.prop.colour ?? 0xe6e9ee, accent = b.prop.accent ?? C.blue, L = 8.6, z0 = -d / 2;
    // trailer: z0 .. z0 + L, bed 0.9 up to roof 3.55
    m.box(w - 0.1, 2.65, L, 0, 0.9, z0 + L / 2, col, { ao: 0.2 });
    m.box(w, 0.18, L + 0.05, 0, 3.5, z0 + L / 2, shade(col, 0.82));
    m.box(w + 0.02, 0.5, L * 0.5, 0, 1.4, z0 + L * 0.5, accent, { k: 1 });
    m.box(w - 0.2, 0.32, L - 0.2, 0, 0.62, z0 + L / 2, C.dark, { layer: 'metal' });
    for (let i = 0; i < 7; i++) m.box(w + 0.02, 2.5, 0.05, 0, 0.95, z0 + 0.4 + i * (L - 0.8) / 6, shade(col, 0.9));
    m.box(w - 0.2, 2.2, 0.08, 0, 1.0, z0 + 0.04, shade(col, 0.7)); // rear doors (face the wall)
    m.box(w - 0.5, 0.2, 0.3, 0, 0.62, z0 + 0.1, C.rubber);
    // axle group + wheels
    for (const z of [z0 + L - 1.0, z0 + L - 2.25, z0 + L - 3.5]) for (const s of [-1, 1]) {
      m.cylX(0.34, 0.48, s * (w / 2 - 0.2), 0.48, z, C.rubber); m.cylX(0.36, 0.26, s * (w / 2 - 0.2), 0.48, z, 0xb7bcc2, { layer: 'metal' });
    }
    // tractor: cab + hood
    const cz = z0 + L + 0.2;
    m.box(w - 0.1, 2.5, 2.1, 0, 0.55, cz + 1.05, accent, { ao: 0.15 });
    m.box(w - 0.3, 0.95, 0.06, 0, 1.75, cz + 2.14, 0x25364a, { layer: 'gloss' });
    m.box(w - 0.4, 0.5, 0.06, 0, 1.15, cz + 2.14, shade(accent, 0.8));
    for (const s of [-1, 1]) { m.box(0.3, 0.18, 0.06, s * (w / 2 - 0.4), 0.8, cz + 2.14, 0xfff3b0, { layer: 'glow' }); m.box(0.06, 0.8, 0.9, s * (w / 2 - 0.04), 1.65, cz + 1.3, 0x25364a, { layer: 'gloss' }); }
    m.box(w - 0.2, 0.2, 0.3, 0, 0.45, cz + 2.2, C.dark, { layer: 'metal' });
    for (const s of [-1, 1]) { m.cylX(0.34, 0.5, s * (w / 2 - 0.2), 0.5, cz + 1.5, C.rubber); m.cylX(0.36, 0.26, s * (w / 2 - 0.2), 0.5, cz + 1.5, 0xb7bcc2, { layer: 'metal' }); }
    m.cyl(0.07, 0.9, 0.07, w / 2 - 0.45, 2.9, cz + 0.4, C.steel, { layer: 'metal' }); // exhaust stack
    m.box(0.3, 0.1, 0.12, 0, 3.0, cz + 1.9, 0xf2a33a, { layer: 'glow' });
    m.build(b.g);
  },

  cargo(b, w, d, h) {
    const m = new Mesher(), col = b.prop.colour ?? 0xc0452f, rib = shade(col, 0.88), ribs = Math.round(w / 0.22);
    m.box(w, 0.1, d, 0, 0, 0, C.dark, { layer: 'metal' });
    m.box(w - 0.1, h - 0.18, d - 0.14, 0, 0.1, 0, col, { ao: 0.18 });
    for (let i = 0; i < ribs; i++) for (const s of [-1, 1]) m.box(0.1, h - 0.32, 0.05, -w / 2 + 0.3 + i * (w - 0.6) / (ribs - 1), 0.16, s * (d / 2 - 0.03), i % 2 ? rib : shade(col, 1.06));
    m.box(w, 0.1, d, 0, h - 0.1, 0, shade(col, 0.78), { layer: 'metal' });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(0.14, h, 0.14, sx * (w / 2 - 0.07), 0, sz * (d / 2 - 0.07), C.dark, { layer: 'metal' });
    // door end (+x): locking bars and handles
    for (const z of [-0.5, 0.5]) { m.cyl(0.03, h - 0.4, 0.03, w / 2 + 0.0, 0.2, z, 0xb9bec4, { layer: 'metal' }); m.box(0.07, 0.24, 0.09, w / 2 - 0.03, 1.0, z, C.steel); }
    m.box(0.04, h - 0.4, 0.04, w / 2 - 0.01, 0.2, 0, shade(col, 0.6));
    m.box(w * 0.35, 0.34, 0.03, -w * 0.12, h * 0.55, d / 2 + 0.002, 0xf2f2ee, { k: 0.95 });
    m.box(w * 0.35, 0.34, 0.03, -w * 0.12, h * 0.55, -d / 2 - 0.002, 0xf2f2ee, { k: 0.95 });
    m.box(w - 0.2, 0.25, d + 0.015, 0, 0.1, 0, shade(col, 0.6), { ao: 0 }); // rust-dark sill
    m.build(b.g);
  },

  cargoStack(b, w, d, h) {
    const bot = new THREE.Group();
    b.g.add(bot);
    const colA = b.prop.colour ?? 0x2f6fb0, colB = b.prop.colour2 ?? 0xe0a030, ch = h / 2 - 0.05;
    for (const [i, c] of [[0, colA], [1, colB]]) {
      const sub = new Builder2(b, { colour: c });
      BUILD.cargo(sub, w, d, ch);
      sub.g.position.y = i * (ch + 0.1);
      bot.add(sub.g);
    }
  },

  conveyor(b, w, d, h) { conveyor(b, w, d, h, false); },
  overConveyor(b, w, d, h) { conveyor(b, w, d, h, true); },

  palletLoad(b, w, d, h) {
    const m = new Mesher(), r = rng(b.v + 5);
    m.box(w, 0.13, d, 0, 0, 0, C.pallet, { ao: 0.25 });
    for (const x of [-0.45, 0, 0.45]) m.box(0.12, 0.1, d - 0.02, x, 0.0, 0, shade(C.pallet, 0.75));
    cartons(m, r, 0, 0.13, 0, w - 0.1, d - 0.1, h - 0.13, r() > 0.45);
    m.box(0.7, 0.28, 0.02, 0, 0.45, d / 2 - 0.0, 0xf4f4f0, { k: 0.95 });
    m.build(b.g);
  },

  palletJack(b, w, d, h) {
    const m = new Mesher();
    for (const s of [-1, 1]) { m.box(0.17, 0.1, 1.0, s * 0.19, 0.0, -0.4, 0xd34a3a, { layer: 'metal' }); m.cylZ(0.14, 0.05, s * 0.19, 0.06, -0.9, C.rubber); }
    m.box(0.55, 0.4, 0.4, 0, 0.1, 0.45, 0xd34a3a, { layer: 'metal', ao: 0.2 });
    m.cyl(0.04, h - 0.5, 0.04, 0, 0.45, 0.62, C.steel, { layer: 'metal', rx: 0.45 });
    m.cylX(0.34, 0.03, 0, h - 0.07, 0.81, C.dark);
    m.box(0.4, 0.04, 0.12, 0, 0.5, 0.35, C.dark);
    m.build(b.g);
  },

  rollCart(b, w, d, h) {
    const m = new Mesher(), r = rng(b.v + 9);
    m.box(w, 0.08, d, 0, 0.12, 0, 0x8d949c, { layer: 'metal' });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { m.box(0.04, h - 0.2, 0.04, sx * (w / 2 - 0.03), 0.2, sz * (d / 2 - 0.03), 0xa0a7ae, { layer: 'metal' }); m.cyl(0.06, 0.08, 0.06, sx * (w / 2 - 0.08), 0.0, sz * (d / 2 - 0.08), C.rubber); }
    for (const z of [-d / 2 + 0.03, d / 2 - 0.03]) m.box(w, 0.03, 0.03, 0, h - 0.03, z, 0xa0a7ae, { layer: 'metal' });
    for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) m.box(0.03, 0.03, d, x, h - 0.03, 0, 0xa0a7ae, { layer: 'metal' });
    cartons(m, r, 0, 0.2, 0, w - 0.14, d - 0.14, h - 0.3, false);
    m.build(b.g);
  },

  yBollard(b, w, d, h) {
    const m = new Mesher();
    m.cyl(0.14, h, 0.14, 0, 0, 0, C.yellow, { ao: 0.2 });
    for (const y of [0.25, 0.58]) m.cyl(0.145, 0.12, 0.145, 0, y, 0, 0x22242a);
    m.cyl(0.12, 0.03, 0.12, 0, h, 0, 0x22242a);
    m.build(b.g);
  },

  steelColumn(b, w, d, h) {
    const m = new Mesher();
    m.box(w, h, d, 0, 0, 0, C.blue, { layer: 'metal', ao: 0.15 });
    m.box(w * 0.7, h - 0.2, d * 0.7, 0, 0.1, 0, shade(C.blue, 0.8), { layer: 'metal' });
    m.box(w + 0.03, 1.2, d + 0.03, 0, 0, 0, C.yellow);
    for (let i = 0; i < 3; i++) m.box(w + 0.05, 0.16, d + 0.05, 0, 0.12 + i * 0.4, 0, 0x22242a);
    m.box(w + 0.06, 0.08, d + 0.06, 0, 0, 0, 0x555a62, { layer: 'metal' });
    m.build(b.g);
  },

  catRail(b, w, d, h) {
    const m = new Mesher(), n = Math.max(2, Math.round(w / 1.5) + 1);
    for (let i = 0; i < n; i++) m.box(0.07, h, 0.07, -w / 2 + 0.04 + i * (w - 0.08) / (n - 1), 0, 0, C.yellow, { layer: 'metal' });
    m.box(w, 0.06, 0.07, 0, h - 0.06, 0, C.yellow, { layer: 'metal' });
    m.box(w, 0.05, 0.05, 0, 0.55, 0, C.yellow, { layer: 'metal' });
    m.box(w, 0.1, d, 0, 0.0, 0, 0x2a2e36);
    m.build(b.g);
  },

  officeBlock(b, w, d, h) {
    const m = new Mesher(), col = b.prop.colour ?? 0xd8dde2;
    m.box(w, h - 0.15, d, 0, 0, 0, col, { ao: 0.18 });
    m.box(w + 0.2, 0.15, d + 0.2, 0, h - 0.15, 0, 0x556070, { layer: 'metal' });
    for (const s of [-1, 1]) {
      m.box(w - 0.7, 1.0, 0.05, 0, 1.15, s * (d / 2 + 0.01), 0x7fb6d6, { layer: 'glow', k: 0.6 });
      for (let i = 0; i < 5; i++) m.box(0.06, 1.06, 0.07, -w / 2 + 0.35 + i * (w - 0.7) / 4, 1.12, s * (d / 2 + 0.015), C.dark);
    }
    for (const s of [-1, 1]) m.box(0.05, 1.0, d - 1.0, s * (w / 2 + 0.01), 1.15, 0, 0x7fb6d6, { layer: 'glow', k: 0.55 });
    m.box(1.0, 2.0, 0.07, w / 2 - 1.2, 0.0, d / 2 + 0.01, 0x4a5563);
    m.box(1.4, 0.3, 0.9, -w / 2 + 1.1, h, -0.4, 0xaeb6be, { layer: 'metal' }); // AC unit
    m.cyl(0.28, 0.04, 0.28, -w / 2 + 1.1, h + 0.3, -0.4, 0x30343a);
    m.box(1.8, 0.34, 0.06, 0, h - 0.62, d / 2 + 0.035, 0x1d2430); // name board
    m.box(1.5, 0.12, 0.07, 0, h - 0.51, d / 2 + 0.04, 0xf2c230, { layer: 'glow' });
    m.build(b.g);
  },

  fuelTank(b, w, d, h) {
    const m = new Mesher();
    m.cyl(0.74, h - 0.3, 0.74, 0, 0.15, 0, 0xd9d5c4, { ao: 0.12 });
    m.box(w, 0.15, d, 0, 0, 0, C.dark, { layer: 'metal' });
    m.cyl(0.4, 0.16, 0.4, 0, h - 0.15, 0, C.red); m.cyl(0.12, 0.14, 0.12, 0.3, h, 0.3, C.yellow);
    m.box(0.5, 0.5, 0.04, 0, 0.9, 0.74, C.yellow);
    m.build(b.g);
  },
};

// Minimal Builder stand-in for composing one builder inside another (same prop position hash, own colour).
class Builder2 {
  constructor(parent, prop) { this.g = new THREE.Group(); this.prop = { ...parent.prop, ...prop }; this.v = parent.v; this.pal = parent.pal; this.anims = parent.anims; }
}

// Belt + legs + end machines; moving cartons are one InstancedMesh wrapped per frame (the machine blocks hide the wrap).
function conveyor(b, w, d, h, raised) {
  const m = new Mesher(), r = rng(b.v * 5 + 3);
  const beltY = raised ? 1.64 : 0.7, cap = 0.8;
  const frame = raised ? 0xe0b02a : 0x4a6fa5;
  for (const s of [-1, 1]) m.box(w - 2 * cap, 0.16, 0.08, 0, beltY - 0.05, s * (d / 2 - 0.04), frame, { layer: 'metal' });
  for (const s of [-1, 1]) m.box(w - 2 * cap, 0.08, 0.03, 0, beltY + 0.08, s * (d / 2 - 0.03), 0xc9ced4, { layer: 'metal' });
  m.box(w - 2 * cap, 0.12, d - 0.16, 0, beltY - 0.12, 0, 0x30343a, { layer: 'metal' });
  const legs = raised ? [-w / 2 + 0.1, w / 2 - 0.1] : [-w / 2 + cap + 0.3, -w / 6, w / 6, w / 2 - cap - 0.3];
  for (const x of legs) for (const s of [-1, 1]) m.box(0.08, beltY - 0.16, 0.08, x, 0, s * (d / 2 - 0.08), 0x555b64, { layer: 'metal' });
  if (raised) for (const x of legs) m.box(0.1, 0.1, d - 0.1, x, beltY - 0.2, 0, 0x555b64, { layer: 'metal' });
  // end machines: scanner / chute blocks, in warning colours
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - cap / 2);
    m.box(cap, raised ? 0.5 : 0.9, d, x, raised ? 1.4 : 0, 0, s > 0 ? 0x4b8f5e : C.orange, { ao: 0.15 });
    m.box(cap * 0.94, 0.06, d * 0.94, x, (raised ? 1.9 : 0.9) - 0.0, 0, 0x30343a, { layer: 'metal' });
    m.box(0.04, 0.12, 0.16, x - s * cap * 0.5, raised ? 1.62 : 0.8, 0, C.red, { layer: 'glow' });
  }
  if (raised) { m.box(0.1, 1.4, 0.1, -w / 2 + cap / 2, 0, 0, 0x555b64, { layer: 'metal' }); m.box(0.1, 1.4, 0.1, w / 2 - cap / 2, 0, 0, 0x555b64, { layer: 'metal' }); }
  m.build(b.g);
  const bl = w - 2 * cap + 0.04;
  const tex = beltTex();
  const belt = texPlane(bl, d - 0.2, tex, { repeatX: bl / 0.8, repeatY: 1, y: beltY + 0.015, offset: 0 });
  belt.receiveShadow = true;
  b.g.add(belt);
  // moving cartons
  const n = Math.max(3, Math.floor(w / 1.7));
  const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const inst = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.85 }), n);
  inst.castShadow = true; inst.frustumCulled = false;
  const items = [];
  const span = w - 0.3;
  for (let i = 0; i < n; i++) {
    const sz = [0.34 + r() * 0.2, 0.18 + r() * 0.08, Math.min(d - 0.28, 0.4 + r() * 0.2)];
    items.push({ x0: -span / 2 + (i + r() * 0.5) * span / n, sz });
    inst.setColorAt(i, new THREE.Color(pick(C.card, r)));
  }
  const tmp = new THREE.Object3D(), speed = raised ? 0.55 : 0.4;
  const place = (t) => {
    items.forEach((it, i) => {
      let x = ((it.x0 + span / 2 + t * speed) % span + span) % span - span / 2;
      tmp.position.set(x, beltY + 0.03, 0);
      tmp.scale.set(...it.sz);
      tmp.updateMatrix();
      inst.setMatrixAt(i, tmp.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (belt.material.map) belt.material.map.offset.x = (t * speed / 0.8) % 1;
  };
  place(0);
  b.g.add(inst);
  b.anims.push(place);
}

// ---------------------------------------------------------------- decor builders
const DECOR = {
  whFloor(b, w, d) {
    const tex = floorTexture(b.prop.marks, b.prop.base);
    const m = texPlane(w, d, tex, { y: 0.02, offset: 1, rough: 0.82, color: 0xffffff });
    m.material.roughness = 0.78;
    b.g.add(m);
  },

  whShadows(b) {
    const s = contactShadows(b.prop.rects ?? [], { y: 0.024, opacity: 0.38, grow: 0.45 });
    b.g.add(s);
  },

  oilSpill(b, w, d) {
    // Opaque dark glossy puddle with an iridescent sheen, hazard rim; the zone decal beneath is hidden by it.
    const m = new Mesher(), r = rng(b.v + 21);
    const blobs = [[0, 0, 0.46, 0.46, 0x15161b], [-0.22, 0.12, 0.3, 0.3, 0x1c1d23], [0.24, -0.1, 0.3, 0.3, 0x15161b], [0.05, 0.28, 0.2, 0.16, 0x1c1d23], [-0.05, -0.3, 0.24, 0.17, 0x17181d]];
    const mkDisc = (rx, rz, x, z, y, col, layer, seg = 22) => {
      const L = m.layer(layer);
      const c = new THREE.Color(col);
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * 6.2832, a1 = ((i + 1) / seg) * 6.2832;
        for (const [px, pz] of [[x, z], [x + Math.cos(a0) * rx, z + Math.sin(a0) * rz], [x + Math.cos(a1) * rx, z + Math.sin(a1) * rz]]) { L.pos.push(px, y, pz); L.nor.push(0, 1, 0); L.col.push(c.r, c.g, c.b); }
      }
    };
    blobs.forEach(([ox, oz, rx, rz, col], i) => mkDisc(w * rx, d * rz, w * ox, d * oz, 0.072 + i * 0.002, col, 'gloss'));
    mkDisc(w * 0.12, d * 0.09, -w * 0.1, -d * 0.06, 0.082, 0x6b5ac0, 'gloss', 14);
    mkDisc(w * 0.09, d * 0.07, w * 0.14, d * 0.1, 0.083, 0x3a9a8c, 'gloss', 14);
    const meshes = m.build(b.g, { cast: false });
    for (const k in meshes) { meshes[k].material = meshes[k].material.clone(); meshes[k].material.polygonOffset = true; meshes[k].material.polygonOffsetFactor = -5; meshes[k].material.polygonOffsetUnits = -5; }
    // caution rim
    const rim = new Mesher();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; rim.box(0.5, 0.01, 0.12, Math.cos(a) * w * 0.52, 0.074, Math.sin(a) * d * 0.52, i % 2 ? C.yellow : 0x222222, { ry: -a + Math.PI / 2, layer: 'decal' }); }
    rim.build(b.g, { cast: false });
  },

  whSigns(b) {
    const tex = signAtlas();
    b.g.add(atlasMesh(b.prop.list ?? [], tex));
    // stand posts for free-standing signs
    const m = new Mesher();
    for (const [x, y, z, , , size = 0.6, , stand] of b.prop.list ?? []) if (stand) { m.cyl(0.03, y + size * 0.4, 0.03, x, 0, z - 0.04, 0x5b6068, { layer: 'metal' }); m.cyl(0.15, 0.04, 0.15, x, 0, z - 0.04, 0x5b6068, { layer: 'metal' }); }
    m.build(b.g, { cast: false });
  },

  whLights(b) {
    const m = new Mesher(), { lamps = [], strips = [], shafts = [] } = b.prop;
    for (const [x, z, hgt = 5.2] of lamps) {
      m.cyl(0.012, 10, 0.012, x, hgt, z, 0x1e2026);
      m.cone(0.62, 0.3, 0.62, x, hgt - 0.2, z, 0x39424e, { layer: 'metal' });
      m.cyl(0.34, 0.18, 0.34, x, hgt + 0.05, z, 0x39424e, { layer: 'metal' });
      m.cyl(0.18, 0.07, 0.18, x, hgt - 0.1, z, 0xffd28a, { layer: 'glow' });
      m.glowCone(0.2, 3.1, hgt - 0.1, x, 0, z, 0xffb060, 0.11);
      m.pool(3.3, x, 0.044, z, 0xff9f48, 0.09, 18);
    }
    for (const [x, z, len = 3, ry = 0, hgt = 5.4] of strips) {
      const c = Math.cos(ry), s = Math.sin(ry);
      m.box(len, 0.1, 0.22, x, hgt, z, 0x2b3038, { layer: 'metal', ry });
      m.box(len * 0.95, 0.05, 0.14, x, hgt - 0.05, z, 0xe6f4ff, { layer: 'glow', ry });
      for (const k of [-0.4, 0.4]) m.cyl(0.01, 9.5, 0.01, x + c * len * k, hgt + 0.1, z - s * len * k, 0x1e2026);
      m.pool(Math.max(2.8, len * 0.9), x, 0.046, z, 0xbfe0ff, 0.1, 18, len / 4.5, 0.8);
    }
    for (const [x, z, dx = 2.5, dz = 1.2] of shafts) {
      for (const ry of [0, Math.PI / 2]) m.shaft(2.8, x, 0.06, z, x - dx, 9.5, z - dz, 0xd8ecff, 0.2, ry + 0.3);
      m.pool(2.2, x, 0.048, z, 0xcfe4ff, 0.15, 18, 1.3, 1);
      m.quad(1.9, 1.9, x, 0.052, z, 0x252a36, { layer: 'shade' });
    }
    const out = m.build(b.g, { cast: false });
    for (const k in out) out[k].receiveShadow = false;
    // gentle flicker on the additive layer (fluorescent hum)
    if (out.add) b.anims.push((t) => { out.add.material.opacity = 0.93 + Math.sin(t * 3.1) * 0.03 + Math.sin(t * 17) * 0.015; });
  },

  whDock(b) {
    const m = new Mesher(), { doors = [], bays = [] } = b.prop;
    // dock levellers (steel plates with hazard front) at the foot of each dock door that sits on the dock deck
    for (const x of bays) {
      m.box(2.3, 0.05, 1.5, x, 1.2, -31.2, 0x6f7783, { layer: 'metal' });
      for (let i = 0; i < 6; i++) m.box(0.2, 0.012, 0.3, x - 1.0 + i * 0.4, 1.25, -30.55, i % 2 ? 0x222222 : C.yellow, { layer: 'decal' });
      for (const s of [-1, 1]) { m.box(0.3, 0.5, 0.18, x + s * 1.35, 0.7, -31.86, C.rubber); }
      m.box(0.14, 0.14, 0.05, x - 1.6, 2.7, -31.85, 0x30e070, { layer: 'glow' });
      m.box(0.14, 0.14, 0.05, x - 1.6, 2.5, -31.85, 0xe03a30, { layer: 'glow' });
    }
    for (const x of doors) {
      m.box(0.38, 0.55, 0.2, x - 1.7, 0.6, -31.8, C.rubber); m.box(0.38, 0.55, 0.2, x + 1.7, 0.6, -31.8, C.rubber);
    }
    // dock edge: kerb with hazard stripe and chain posts
    const x0 = b.prop.edge?.[0] ?? -12, x1 = b.prop.edge?.[1] ?? 12, ez = -28.9;
    m.box(x1 - x0, 0.08, 0.14, (x0 + x1) / 2, 1.2, ez + 0.07, 0x23262c);
    for (let i = 0; i < Math.round((x1 - x0) / 0.6); i++) m.box(0.3, 0.012, 0.3, x0 + 0.3 + i * 0.6, 1.2, ez + 0.3, i % 2 ? 0x222222 : C.yellow, { layer: 'decal' });
    const n = 7;
    for (let i = 0; i <= n; i++) m.cyl(0.04, 0.7, 0.04, x0 + 0.4 + i * (x1 - x0 - 0.8) / n, 1.2, ez + 0.5, C.yellow, { layer: 'metal' });
    for (let i = 0; i < n; i++) { const xa = x0 + 0.4 + i * (x1 - x0 - 0.8) / n, xb = x0 + 0.4 + (i + 1) * (x1 - x0 - 0.8) / n; m.cylX(xb - xa - 0.2, 0.015, (xa + xb) / 2, 1.6, ez + 0.5, 0xc9ced4, { layer: 'metal' }); }
    m.build(b.g);
  },

  whWalls(b, w) {
    const S = 32, face = 0.03;
    const m = new Mesher(), doors = b.prop.doors ?? [], r = rng(31), sides = b.prop.sides ?? ['N', 'S', 'W', 'E'], fadeMats = [];
    // corrugated cladding planes (inner faces) + roll-up doors
    const clad = [
      { s: 'N', pos: [0, 1.6, -S + face], ry: 0 }, { s: 'S', pos: [0, 1.6, S - face], ry: Math.PI }, { s: 'W', pos: [-S + face, 1.6, 0], ry: Math.PI / 2 }, { s: 'E', pos: [S - face, 1.6, 0], ry: -Math.PI / 2 },
    ];
    const ct = corrugatedTex();
    for (const c of clad.filter((q) => sides.includes(q.s))) {
      const mesh = texPlane(64, 3.2, ct, { repeatX: 64 / 1.0, repeatY: 1, flat: false, rough: 0.7, color: b.prop.wallColor ?? 0x8793a3 });
      mesh.position.set(...c.pos); mesh.rotation.y = c.ry; mesh.receiveShadow = true; b.g.add(mesh);
    }
    // wall-frame helper: u along the wall (left to right seen from inside), v inward from the face
    const at = (s, u, v) => (s === 'N' ? [u, -S + v] : s === 'S' ? [-u, S - v] : s === 'W' ? [-S + v, -u] : [S - v, u]);
    const bx = (s, uw, hh, vt, u, y, v, col, o = {}) => {
      const [x, z] = at(s, u, v + vt / 2);
      return (s === 'N' || s === 'S') ? m.box(uw, hh, vt, x, y, z, col, o) : m.box(vt, hh, uw, x, y, z, col, o);
    };
    for (const s of sides) {
      bx(s, 64, 0.22, 0.1, 0, 0, face, 0x2d3139, { layer: 'metal' }); // kick plate
      bx(s, 64, 0.16, 0.1, 0, 1.0, face, C.yellow);                    // safety band at 1 m
      bx(s, 64, 0.1, 0.18, 0, 3.12, face, 0x3a424e, { layer: 'metal' }); // eave
      for (let u = -28; u <= 28; u += 8) {
        bx(s, 0.5, 7.2, 0.42, u, 0, face, C.blue, { layer: 'metal', ao: 0.1 });
        bx(s, 0.58, 1.0, 0.5, u, 0, face - 0.01, C.yellow);
        for (let i = 0; i < 3; i++) bx(s, 0.6, 0.16, 0.52, u, 0.1 + i * 0.35, face - 0.01, 0x22242a);
        bx(s, 0.3, 0.3, 2.3, u, 6.6, face, 0x35568a, { layer: 'metal' });
        const [x, z] = at(s, u, 1.2);
        m.prim('box', 0.12, 1.4, 0.12, x, 5.2, z, 0x35568a, { layer: 'metal', rz: 0 });
      }
      // wall light pods (cool) between pilasters
      for (let u = -24; u <= 24; u += 8) { bx(s, 0.5, 0.18, 0.22, u, 2.65, face, 0x2d3139, { layer: 'metal' }); bx(s, 0.4, 0.08, 0.08, u, 2.7, face + 0.22, 0xe6f4ff, { layer: 'glow' }); }
    }
    // high windows on the west and east walls
    for (const s of ['W', 'E'].filter((q) => sides.includes(q))) for (let u = -24; u <= 24; u += 8) {
      if (Math.abs(u) < 5 && s === 'W') continue;
      bx(s, 5.6, 0.62, 0.05, u, 1.95, face, 0x9dc4e8, { layer: 'glow', k: 0.62 });
      for (let i = -2; i <= 2; i++) bx(s, 0.07, 0.68, 0.08, u + i * 1.12, 1.92, face, 0x2d3139);
      bx(s, 5.7, 0.07, 0.08, u, 1.92, face, 0x2d3139);
    }
    // pipework along the south wall and conduit runs
    if (sides.includes('S')) for (const y of [2.55, 2.75]) { const [x, z] = at('S', 0, 0.16); m.cylX(62, 0.055, x, y, z, y > 2.6 ? 0x3d7bd0 : 0xb4413a, { layer: 'metal' }); }
    if (sides.includes('S')) for (let u = -28; u <= 28; u += 8) for (const y of [2.55, 2.75]) { const [x, z] = at('S', u, 0.09); m.box(0.12, 0.28, 0.1, x, y - 0.14, z, 0x35568a); }
    // exit door (west) and a personnel door south-east
    for (const [s, u] of [['W', 11], ['S', -12], ['E', -10]].filter(([q]) => sides.includes(q))) {
      bx(s, 1.5, 2.15, 0.1, u, 0, face, 0x4e5a68, { layer: 'metal' });
      bx(s, 1.2, 1.95, 0.05, u, 0, face + 0.1, 0x6d7a89);
      bx(s, 0.3, 0.1, 0.1, u + 0.45, 1.0, face + 0.14, 0xc9ced4, { layer: 'metal' });
      bx(s, 0.7, 0.22, 0.06, u, 2.3, face + 0.02, 0x1f9d55, { layer: 'glow' });
    }
    // fire extinguishers
    for (const [s, u] of [['N', -4], ['N', 4], ['W', -20], ['W', 20], ['E', -4], ['E', 14], ['S', 4], ['S', 20]].filter(([q]) => sides.includes(q))) {
      const [x, z] = at(s, u + 0.9, 0.18);
      m.cyl(0.09, 0.45, 0.09, x, 0.65, z, C.red, { layer: 'gloss' }); m.cyl(0.04, 0.12, 0.04, x, 1.1, z, 0x222222);
      bx(s, 0.34, 0.34, 0.03, u + 0.9, 1.3, face, 0xf4f4f0);
    }
    // roll-up doors on the north wall
    const slat = slatTex();
    for (const dr of sides.includes('N') ? doors : []) {
      const sill = dr.sill ?? 0, dh = (dr.h ?? 2.6) - sill * 0.0, openFrac = dr.open ?? 0;
      bx('N', 3.6, dh + 0.3, 0.12, dr.x, sill, face, 0x30353d, { layer: 'metal' });          // frame
      const dark = bx('N', 3.2, dh, 0.06, dr.x, sill, face + 0.12, 0x0c0e12, { layer: 'solid' }); // opening (dark interior)
      void dark;
      if (openFrac < 1) {
        const curtainH = dh * (1 - openFrac);
        const mesh = texPlane(3.2, curtainH, slat, { repeatX: 1, repeatY: curtainH / 0.5, flat: false, rough: 0.6, color: dr.colour ?? 0xe0e4ea });
        mesh.position.set(dr.x, sill + dh - curtainH / 2, -S + face + 0.2); b.g.add(mesh);
        bx('N', 3.3, 0.28, 0.24, dr.x, sill + dh - 0.28 + 0.14, face, 0x30353d, { layer: 'metal' }); // roll housing
      }
      bx('N', 3.4, 0.16, 0.06, dr.x, sill + dh + 0.3, face + 0.1, dr.accent ?? C.yellow);
    }
    // door numbers
    const nums = (sides.includes('N') ? doors : []).map((dr, i) => [dr.x, sill(dr) + (dr.h ?? 2.6) + 0.5, -S + 0.12, 0, SIGN.door(i + 1), 0.55]);
    function sill(dr) { return dr.sill ?? 0; }
    m.build(b.g, { cast: false });
    if (nums.length) b.g.add(atlasMesh(nums, signAtlas()));
    void r;
    // Each side fades like a wall when it blocks the chase camera (private materials, see world.js tall props).
    b.g.traverse((o) => {
      if (!o.isMesh) return;
      o.material = o.material.clone(); o.material.transparent = true; fadeMats.push(o.material);
    });
    const hw = 32.1, t = 1.6, side = sides.length === 1 ? sides[0] : null;
    if (side) {
      const bounds = side === 'N' ? { minX: -33, maxX: 33, minZ: -32 - t, maxZ: -31.9 } : side === 'S' ? { minX: -33, maxX: 33, minZ: 31.9, maxZ: 32 + t }
        : side === 'W' ? { minX: -32 - t, maxX: -31.9, minZ: -33, maxZ: 33 } : { minX: 31.9, maxX: 32 + t, minZ: -33, maxZ: 33 };
      void hw;
      Object.assign(b.g.userData, { bounds, h: 7.5, fadeMats });
    }
  },

  whYard(b) {
    const m = new Mesher(), r = rng(91), Wd = 400;
    // asphalt ground beyond the hall (above the engine's outer plane at -0.02)
    const asphalt = canvasTex(512, 512, (g, w, h) => {
      const q = rng(3);
      g.fillStyle = '#34373e'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { g.fillStyle = q() > 0.5 ? `rgba(255,255,255,${q() * 0.06})` : `rgba(0,0,0,${q() * 0.1})`; g.fillRect(q() * w, q() * h, 2, 2); }
      for (let i = 0; i < 14; i++) { g.strokeStyle = 'rgba(10,10,14,0.35)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(q() * w, q() * h); for (let k = 0; k < 6; k++) g.lineTo(q() * w, q() * h); g.stroke(); }
    }, { key: 'asphalt' });
    const ground = texPlane(Wd, Wd, asphalt, { repeatX: Wd / 16, repeatY: Wd / 16, y: -0.008, rough: 1, color: 0xffffff });
    b.g.add(ground);
    // apron: concrete ring just outside the walls, parking bays and lane lines
    const mk = (x, z, w2, d2, c, y = -0.004, layer = 'decal') => m.quad(w2, d2, x, y, z, c, { layer });
    for (const [x, z, w2, d2] of [[0, -37, 80, 8], [0, 37, 80, 8], [-37, 0, 8, 66], [37, 0, 8, 66]]) mk(x, z, w2, d2, 0x61646c, -0.004);
    for (let i = -34; i <= 34; i += 4) { mk(i, -39.6, 0.12, 3.2, 0xe6e6e0); mk(i, 39.6, 0.12, 3.2, 0xe6e6e0); }
    for (let i = -30; i <= 30; i += 6) { mk(i, -43.6, 2.6, 0.25, C.yellow); mk(i, 43.6, 2.6, 0.25, C.yellow); }
    // chain-link fence ring at +-41
    const FZ = 41;
    const link = canvasTex(32, 32, (g) => { g.strokeStyle = '#c4cad2'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 16); g.lineTo(16, 0); g.lineTo(32, 16); g.lineTo(16, 32); g.closePath(); g.stroke(); }, { key: 'link' });
    for (const [x, z, ry] of [[0, -FZ, 0], [0, FZ, 0], [-FZ, 0, Math.PI / 2], [FZ, 0, Math.PI / 2]]) {
      const f = texPlane(FZ * 2, 2.4, link, { repeatX: FZ * 2 / 0.3, repeatY: 2.4 / 0.3, flat: false, basic: true, color: 0xcfd6de });
      f.material.transparent = true; f.material.alphaTest = 0.4; f.material.side = THREE.DoubleSide; f.material.depthWrite = true;
      f.position.set(x, 1.25, z); f.rotation.y = ry; f.receiveShadow = false; b.g.add(f);
    }
    for (let i = -FZ; i <= FZ; i += 4) for (const [x, z] of [[i, -FZ], [i, FZ], [-FZ, i], [FZ, i]]) m.cyl(0.05, 2.5, 0.05, x, 0, z, 0x8b929a, { layer: 'metal' });
    for (const z of [-FZ, FZ]) { m.box(FZ * 2, 0.06, 0.06, 0, 2.45, z, 0x8b929a, { layer: 'metal' }); m.box(FZ * 2, 0.06, 0.06, 0, 0.1, z, 0x8b929a, { layer: 'metal' }); }
    for (const x of [-FZ, FZ]) { m.box(0.06, 0.06, FZ * 2, x, 2.45, 0, 0x8b929a, { layer: 'metal' }); m.box(0.06, 0.06, FZ * 2, x, 0.1, 0, 0x8b929a, { layer: 'metal' }); }
    // parked trailers & cabs on the apron / lot
    const trailer = (x, z, ry, col, accent) => {
      m.box(2.5, 2.9, 12, x, 0.9, z, col, { ry, ao: 0.1 }); m.box(2.6, 0.5, 6, x, 1.4, z, accent, { ry });
      const ca = Math.cos(ry), sa = Math.sin(ry);
      m.box(2.4, 2.5, 2.2, x + sa * 7.6, 0.55, z + ca * 7.6, accent, { ry });
      for (const k of [-4.6, -3.4, -2.2]) for (const s of [-1, 1]) m.cylX(0.35, 0.48, x + ca * s * 1.2 + sa * k, 0.48, z - sa * s * 1.2 + ca * k, C.rubber, { ry });
    };
    trailer(-30, -46, 0, 0xe6e9ee, 0xc0452f); trailer(-24, -46, 0.03, 0xe0b24a, 0x2f5fa8); trailer(-18, -45.5, 0, 0xd9dde4, 0x1f9d55);
    trailer(12, -46.5, 0.02, 0xc0452f, 0x2a2e36); trailer(28, 47, 3.1, 0xe6e9ee, 0x2f5fa8); trailer(36, 47.5, 3.14, 0xd9dde4, 0xe0b24a);
    trailer(-47, 20, Math.PI / 2, 0xe6e9ee, 0x1f9d55);
    // distant industrial buildings (emissive windows) and lit poles
    const WIN = [0xffe0a0, 0x9fc8ff, 0xffd080];
    const bld = (x, z, w2, d2, hh, col) => {
      m.box(w2, hh, d2, x, 0, z, col, { ao: 0.25 }); m.box(w2 + 0.6, 0.5, d2 + 0.6, x, hh, z, shade(col, 0.7));
      const rows = Math.max(1, Math.floor((hh - 2) / 3)), cols = Math.floor(w2 / 3.2);
      for (const side of [1, -1]) for (let rr = 0; rr < rows; rr++) for (let cc = 0; cc < cols; cc++) if (r() > 0.35) m.box(1.4, 1.1, 0.1, x - w2 / 2 + (cc + 0.5) * w2 / cols, 2 + rr * 3, z + side * (d2 / 2 + 0.02), WIN[Math.floor(r() * 3)], { layer: 'glow', k: 0.85 });
    };
    bld(-62, -10, 18, 40, 11, 0x586272); bld(66, -20, 16, 50, 9, 0x5f5a66); bld(0, -70, 50, 16, 13, 0x4f5868); bld(-18, 72, 36, 14, 10, 0x56607a); bld(48, 66, 26, 16, 12, 0x5a6270);
    bld(-80, 50, 20, 22, 14, 0x475166); bld(82, 30, 18, 20, 16, 0x4a5468);
    // silo cluster as a landmark
    for (const [x, z] of [[58, -58], [66, -58], [62, -66]]) { m.cyl(3.6, 20, 3.6, x, 0, z, 0x8e98a6, { ao: 0.2 }); m.cone(3.7, 3, 3.7, x, 20, z, 0x5c6572); }
    for (const [x, z] of [[-45, -40], [45, -40], [-45, 40], [45, 40], [0, 52], [0, -52]]) {
      m.cyl(0.1, 9, 0.1, x, 0, z, 0x30343a, { layer: 'metal' }); m.box(1.2, 0.2, 0.5, x, 9, z, 0x30343a, { layer: 'metal' });
      m.box(1.0, 0.1, 0.4, x, 8.88, z, 0xffcf8a, { layer: 'glow' });
      m.pool(7, x, 0.0, z, 0xff9f48, 0.2, 20); m.glowCone(0.3, 6.5, 8.8, x, 0, z, 0xffb060, 0.14);
    }
    m.build(b.g, { cast: false });
    // sky dome with a dusk gradient (fog off); a strip of stars in the zenith
    const sky = new THREE.Mesh(new THREE.SphereGeometry(95, 24, 14), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    const p = sky.geometry.attributes.position, col = [];
    const top = new THREE.Color(b.prop.zenith ?? 0x131a2c), hor = new THREE.Color(b.prop.horizon ?? 0x4b5a78), c2 = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const t = Math.max(0, p.getY(i) / 95); c2.copy(hor).lerp(top, Math.pow(t, 0.6)); col.push(c2.r, c2.g, c2.b); }
    sky.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    sky.renderOrder = -10;
    sky.userData.sky = true;
    b.g.add(sky);
    // beacon on the silo and a slow yard truck crossing the lot
    const blink = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3a2a, fog: false }));
    blink.position.set(62, 24.5, -62);
    b.g.add(blink);
    const truck = new THREE.Group();
    const tm = new Mesher();
    tm.box(2.5, 2.9, 9, 0, 0.9, -3, 0xe6e9ee); tm.box(2.4, 2.5, 2.2, 0, 0.55, 3, 0xc0452f); tm.box(0.4, 0.2, 0.06, 0.7, 0.9, 4.15, 0xfff3b0, { layer: 'glow' }); tm.box(0.4, 0.2, 0.06, -0.7, 0.9, 4.15, 0xfff3b0, { layer: 'glow' });
    tm.pool(4, 0, 0.0, 7.5, 0xffe8b0, 0.12, 16, 0.8, 1.6);
    tm.build(truck, { cast: false });
    truck.position.set(-90, 0, 47);
    truck.rotation.y = Math.PI / 2;
    b.g.add(truck);
    b.anims.push((t) => {
      const u = ((t * 0.016) % 1);
      truck.position.x = -95 + u * 190;
      blink.visible = Math.floor(t * 1.2) % 2 === 0;
    });
  },
};

registerProps(TYPES, { ...BUILD, ...DECOR });
export { TYPES as WAREHOUSE_TYPES, SIGN as WH_SIGN };
void hasDom; void h2;
