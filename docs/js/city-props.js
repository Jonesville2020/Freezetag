import * as THREE from 'three';
import { registerProps } from './props.js?v=render3';
import { Kit, LAMPS, LIVE, signCell, signal, hash, tint, mix, TPLS, updateLamps, skyTex } from './city-kit.js?v=city1';

// Street Circuit dressing: a small downtown block built from merged-geometry Kits (one draw call per material bucket).
// Solid props keep their collision footprint (tests/maps.test.mjs); everything else is decor: facades that overlay the
// layout walls, ground decals (stacked 0.02 / 0.03 / 0.04), hazard-zone visuals, skyline and animated street life.

const TYPES = {
  cityCar: { w: 1.9, d: 4.2, h: 1.5, cls: 'mid', traverse: 'climb' },
  cityVan: { w: 2.1, d: 4.8, h: 2.2, cls: 'tall' },
  foodTruck: { w: 2.3, d: 5.0, h: 2.7, cls: 'tall' },
  truckAwning: { w: 1.7, d: 3.4, h: 2.2, cls: 'mid', under: 0.95, overhang: true, sight: false },
  newsStand: { w: 1.6, d: 1.0, h: 2.2, cls: 'tall' },
  cityBusStop: { w: 3.2, d: 1.2, h: 2.5, cls: 'tall', sight: false },
  streetTree: { w: 0.8, d: 0.8, h: 3.4, cls: 'tall', overhang: true },
  signalPole: { w: 0.4, d: 0.4, h: 4.4, cls: 'tall', overhang: true, sight: false },
  cityLamp: { w: 0.4, d: 0.4, h: 4.2, cls: 'tall', overhang: true, sight: false },
  cityDumpster: { w: 2.2, d: 1.2, h: 1.4, cls: 'mid', traverse: 'climb' },
  cityPlanter: { w: 1.6, d: 0.8, h: 0.9, cls: 'low', traverse: 'vault' },
  cityBench: { w: 1.8, d: 0.6, h: 0.9, cls: 'low', traverse: 'vault', sight: false },
  jerseyBarrier: { w: 2.4, d: 0.6, h: 0.8, cls: 'low', traverse: 'vault', sight: false },
  cityHydrant: { w: 0.5, d: 0.5, h: 0.8, cls: 'low', traverse: 'vault', sight: false },
  cityBollard: { w: 0.3, d: 0.3, h: 0.8, cls: 'low', traverse: 'vault', sight: false },
  cityFacade: { w: 14, d: 8, h: 5.3, cls: 'decor', decor: true },
  cityGround: { w: 64, d: 64, h: 0.1, cls: 'decor', decor: true },
  cityHazard: { w: 3, d: 2, h: 0.1, cls: 'decor', decor: true },
  cityBackdrop: { w: 64, d: 64, h: 30, cls: 'decor', decor: true },
  cityLife: { w: 4, d: 4, h: 4, cls: 'decor', decor: true },
  landingRails: { w: 1.6, d: 4, h: 2.0, cls: 'decor', decor: true },
  stairRails: { w: 1.6, d: 2.4, h: 2.0, cls: 'decor', decor: true },
  dockDress: { w: 2.4, d: 6, h: 1.0, cls: 'decor', decor: true },
};

const DARK = 0x2a2d33, STEEL = 0x6b7580, PAINT = [0xc2412f, 0x2f6fa8, 0xe0b23a, 0x3b8f64, 0xb9bec4, 0x30343c, 0xd9d4c8, 0x8a4fa0, 0xe07a30, 0x254a7a];
const SHOPS = ['BAKERY', 'BOOKS', 'PIZZA', 'CAFE', 'PHARMACY', 'DELI', 'FLOWERS', 'TAILOR', 'RECORDS', 'NOODLES', 'HARDWARE', 'BIKES', 'NEWS', 'LAUNDRY', 'TOYS', 'OPTICIAN'];
const AWNING = [[0xd94f3d, 0xf4efe2], [0x2f6f9a, 0xf4efe2], [0x3f8f5a, 0xf4efe2], [0xe0a83a, 0xf4efe2], [0x7a4a8a, 0xf4efe2], [0x20262e, 0xe9d38a]];
const kit = (b, fn, o) => { const k = new Kit(); fn(k); const g = k.build(o); b.g.add(g); return g; };
const pick = (arr, v) => arr[Math.floor(v) % arr.length];

// ---------------------------------------------------------------- vehicles (front is -z, roof 1.45 m)
export function carShape(k, c, { glass = 0x25303c, moving = false } = {}) {
  k.box(1.86, 0.56, 4.15, 0, 0.24, 0, c, { grad: tint(c, 1.12) });
  k.box(1.78, 0.1, 1.1, 0, 0.78, -1.35, c);
  k.frus(1.74, 0.6, 2.4, 0.84, 0, 0.78, 0.3, glass, { glass: true });
  k.box(1.46, 0.07, 2.0, 0, 1.38, 0.3, c);
  k.box(1.92, 0.16, 0.12, 0, 0.2, -2.1, DARK); k.box(1.92, 0.16, 0.12, 0, 0.2, 2.1, DARK);
  for (const sx of [-1, 1]) for (const z of [-1.3, 1.3]) k.cylX(0.24, 0.31, sx * 0.86, 0.31, z, 0x15171a, { seg: 12 });
  for (const sx of [-1, 1]) {
    k.box(0.38, 0.14, 0.06, sx * 0.66, 0.56, -2.08, 0xfff1c4, { glow: true });
    k.box(0.38, 0.12, 0.06, sx * 0.66, 0.58, 2.08, 0xff3a2c, { glow: true });
  }
  if (!moving) k.box(0.42, 0.12, 0.03, 0, 0.3, 2.11, 0xe8e8e0);
}

function van(k, c, name) {
  k.box(2.04, 0.95, 4.8, 0, 0.22, 0, c, { grad: tint(c, 1.1) });
  k.box(2.0, 1.1, 3.3, 0, 1.1, 0.75, c);
  k.box(1.96, 0.62, 1.35, 0, 1.17, -1.75, 0x24313d, { glass: true });
  k.box(2.0, 0.07, 1.4, 0, 1.79, -1.75, c);
  k.box(2.1, 0.18, 0.14, 0, 0.2, -2.4, DARK); k.box(2.1, 0.18, 0.14, 0, 0.2, 2.4, DARK);
  for (const sx of [-1, 1]) for (const z of [-1.6, 1.4]) k.cylX(0.26, 0.34, sx * 0.94, 0.34, z, 0x15171a);
  for (const sx of [-1, 1]) { k.box(0.4, 0.16, 0.06, sx * 0.7, 0.6, -2.4, 0xfff1c4, { glow: true }); k.box(0.3, 0.3, 0.06, sx * 0.8, 0.62, 2.4, 0xff3a2c, { glow: true }); }
  for (const sx of [-1, 1]) k.quad(2.3, 0.58, sx * 1.011, 1.55, 0.75, 0xffffff, { mat: 'sign', ry: sx * Math.PI / 2, uv: signCell(name) });
}

// ---------------------------------------------------------------- facades
const sideFrame = (side, w, d) => ({ '+x': [w / 2, 0, Math.PI / 2, d], '-x': [-w / 2, 0, -Math.PI / 2, d], '+z': [0, d / 2, 0, w], '-z': [0, -d / 2, Math.PI, w] }[side]);

// Sloped awning stripe set: width L along local x, from the wall (y0) out to y1 at depth r.
function awning(k, L, y0, y1, r, cols, n = 8) {
  const sw = L / n;
  for (let i = 0; i < n; i++) k.slab(sw * 0.999, 0.05, -L / 2 + sw * (i + 0.5), y0, 0.05, y1, r, cols[i % 2]);
  k.box(L, 0.2, 0.04, 0, y1 - 0.18, r - 0.02, cols[0]);
}

function shopFace(k, L, seed) {
  const nb = Math.max(1, Math.round(L / 3.6)), bw = L / nb;
  for (let i = 0; i < nb; i++) {
    const s = seed * 13 + i, u = -L / 2 + bw * (i + 0.5), name = pick(SHOPS, hash(s, 1) * 16), [ac, ac2] = pick(AWNING, hash(s, 2) * 6);
    const doorSide = hash(s, 3) > 0.5 ? 1 : -1, doorW = 0.95, inner = bw - 0.2;
    const winW = inner - doorW - 0.3, winX = u - doorSide * (doorW + 0.3) / 2, doorX = u + doorSide * (inner - doorW) / 2;
    const lit = hash(s, 4) > 0.3, trim = pick([0x2a2d33, 0x3b2f2a, 0x1f3b3a, 0x40302a], hash(s, 5) * 4);
    k.box(inner + 0.1, 0.48, 0.08, u, 0, 0.04, tint(trim, 1.35));
    // shop window: warm glow pane inside a frame that stands proud of the wall, goods behind the glass
    if (lit) k.quad(winW, 1.45, winX, 1.27, 0.05, 0xffdca0, { glow: true, grad: 0xffb870 });
    else k.quad(winW, 1.45, winX, 1.27, 0.05, 0x39485a, { glass: true, grad: 0x7d92a6 });
    if (lit) for (let g = 0; g < 4; g++) k.box(0.3 + hash(s, g) * 0.35, 0.3 + hash(s, g, 2) * 0.35, 0.16, winX - winW / 2 + (g + 0.5) * winW / 4, 0.55, 0.12, pick(PAINT, hash(s, g, 5) * 10));
    k.box(winW + 0.2, 0.1, 0.14, winX, 1.92, 0.07, trim); k.box(winW + 0.26, 0.09, 0.2, winX, 0.46, 0.1, tint(trim, 1.6));
    for (const sx of [-1, 1]) k.box(0.08, 1.5, 0.12, winX + sx * (winW / 2 + 0.06), 0.5, 0.06, trim);
    k.box(0.05, 1.45, 0.1, winX, 0.52, 0.07, trim);
    // door
    k.box(doorW + 0.14, 2.14, 0.1, doorX, 0, 0.05, trim);
    k.box(doorW - 0.1, 1.98, 0.05, doorX, 0, 0.1, tint(trim, 0.75));
    k.quad(doorW - 0.35, 1.1, doorX, 1.3, 0.13, 0xffe0aa, lit ? { glow: true } : { glass: true });
    k.box(0.05, 0.22, 0.05, doorX + doorSide * -0.3, 0.95, 0.15, 0xd5c28a, { mat: 'metal' });
    awning(k, bw - 0.1, 2.5, 1.92, 1.25, [ac, ac2], Math.max(6, Math.round(bw * 2.2)));
    // projecting sign band: backing box + atlas cell (4:1)
    const sw = Math.min(bw * 0.62, 2.4);
    k.box(sw + 0.12, sw / 4 + 0.12, 0.1, u, 2.66, 0.05, 0x1c1f24);
    k.quad(sw, sw / 4, u, 2.66 + sw / 8 + 0.06, 0.111, 0xffffff, { mat: 'sign', uv: signCell(name) });
    // wall lamp over the door
    k.box(0.14, 0.14, 0.18, doorX, 2.2, 0.09, 0xffe7b0, { glow: true });
  }
  upperWindows(k, L, seed, 3.5, 1.15);
}

function upperWindows(k, L, seed, y, h) {
  const n = Math.max(1, Math.floor(L / 1.9)), sp = L / n;
  for (let i = 0; i < n; i++) {
    const s = seed * 31 + i, u = -L / 2 + sp * (i + 0.5), w = Math.min(1.1, sp - 0.6), r = hash(s, 1);
    k.box(w + 0.3, h + 0.28, 0.07, u, y - 0.14, 0.035, 0xe7e0d2); // surround
    if (r > 0.78) k.quad(w, h, u, y + h / 2, 0.075, 0xffe2a8, { glow: true, grad: 0xffc47a });
    else k.quad(w, h, u, y + h / 2, 0.075, 0x30404f, { glass: true, grad: r > 0.4 ? 0x7e95aa : 0x55697c });
    k.box(0.06, h, 0.04, u, y, 0.09, 0xf1ece0); k.box(w, 0.06, 0.04, u, y + h * 0.58, 0.09, 0xf1ece0);
    k.box(w + 0.4, 0.09, 0.28, u, y - 0.2, 0.15, 0xcfc6b6);
    if (hash(s, 7) > 0.8) { // little balcony with a rail
      k.box(w + 0.5, 0.08, 0.55, u, y - 0.32, 0.3, STEEL);
      for (let p = 0; p <= 4; p++) k.box(0.03, 0.55, 0.03, u - (w + 0.4) / 2 + (w + 0.4) * p / 4, y - 0.26, 0.55, DARK);
      k.box(w + 0.5, 0.04, 0.04, u, y + 0.28, 0.55, DARK);
    }
    if (hash(s, 9) > 0.7) for (const sx of [-1, 1]) k.box(0.34, h, 0.05, u + sx * (w / 2 + 0.22), y, 0.06, 0x3d6b66); // shutters
  }
}

function brickFace(k, L, seed, H, tintC) {
  k.quad(L, H, 0, H / 2, 0.03, tintC, { mat: 'brick', uv: [0, 0, L / 2, H / 2] });
  const n = Math.max(1, Math.floor(L / 3.2));
  for (let i = 0; i < n; i++) {
    const s = seed * 17 + i, u = -L / 2 + (i + 0.5) * L / n;
    if (hash(s, 1) > 0.35) { // barred service window
      k.box(1.1, 0.9, 0.07, u, 1.2, 0.04, 0x40362f); k.quad(0.9, 0.7, u, 1.65, 0.08, 0x1d252d, { glass: true });
      for (let b = -2; b <= 2; b++) k.box(0.03, 0.7, 0.03, u + b * 0.2, 1.3, 0.1, DARK);
    }
    if (H > 4.5) { k.box(1.1, 0.9, 0.07, u, 3.6, 0.04, 0xcfc4b0); k.quad(0.9, 0.7, u, 4.05, 0.08, hash(s, 4) > 0.8 ? 0xffd79a : 0x26323e, hash(s, 4) > 0.8 ? { glow: true } : { glass: true }); }
  }
  const du = -L / 2 + L * (0.25 + hash(seed, 2) * 0.5);
  k.box(1.15, 2.2, 0.12, du, 0, 0.06, 0x58606a, { mat: 'metal' }); k.box(1.3, 0.12, 0.2, du, 2.2, 0.1, 0x3a3f46);
  k.box(0.18, 0.18, 0.2, du + 0.9, 2.5, 0.1, 0xffe7b0, { glow: true });
  for (const p of [-L / 2 + 0.4, L / 2 - 0.4]) { k.cyl(0.07, H - 0.2, 0.07, p, 0, 0.09, 0x55606a, { mat: 'metal' }); k.box(0.16, 0.12, 0.16, p, 0, 0.09, 0x3a3f46); }
  k.box(L, 0.1, 0.1, 0, 2.55, 0.06, tint(tintC, 0.8));
}

function roofUnits(k, w, d, y, seed) {
  k.box(w - 0.2, 0.12, d - 0.2, 0, y - 0.06, 0, 0x4b4f55); // tar roof sits just below the parapet
  const n = 2 + Math.floor(hash(seed, 1) * 3);
  for (let i = 0; i < n; i++) {
    const x = (hash(seed, i, 2) - 0.5) * (w - 3), z = (hash(seed, i, 3) - 0.5) * (d - 2), kind = Math.floor(hash(seed, i, 4) * 3);
    if (kind === 0) { // AC unit with fan
      k.box(1.3, 0.7, 0.9, x, y, z, 0xb7bcc2, { mat: 'metal' }); k.cyl(0.3, 0.04, 0.3, x - 0.25, y + 0.7, z, 0x30343a);
      k.box(0.5, 0.3, 0.5, x + 0.4, y + 0.7, z, 0xa4a9af);
    } else if (kind === 1) { // water tank on legs
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.1, 0.9, 0.1, x + sx * 0.5, y, z + sz * 0.5, 0x5a4636);
      k.cyl(0.8, 1.2, 0.8, x, y + 0.9, z, 0x8b6a4a, { seg: 12 }); k.cone(0.88, 0.45, 0.88, x, y + 2.1, z, 0x5a4636, { seg: 12 });
    } else { // vent stack + antenna
      k.cyl(0.18, 1.0, 0.18, x, y, z, 0x7b838c, { mat: 'metal' }); k.cyl(0.26, 0.12, 0.26, x, y + 1.0, z, 0x555c64);
      k.cyl(0.02, 2.6, 0.02, x + 0.6, y, z + 0.3, 0x30343a);
    }
  }
}

function buildFacade(b, w, d, h) {
  const p = b.prop, faces = p.faces ?? {}, colour = p.colour ?? 0xe6c6a4, H = p.height ?? 5.3, seed = Math.floor(hash(p.x, p.z) * 1000);
  const bounds = { minX: p.x - w / 2, maxX: p.x + w / 2, minZ: p.z - d / 2, maxZ: p.z + d / 2 };
  kit(b, (k) => {
    k.box(w, H - 2.6, d, 0, 2.6, 0, tint(colour, 0.97), { grad: tint(colour, 1.06) }); // upper storeys over the 2.6 m layout wall
    k.box(w + 0.3, 0.22, d + 0.3, 0, H - 0.22, 0, tint(colour, 1.12)); // cornice
    for (const sx of [-1, 1]) { k.box(0.3, 0.5, d + 0.3, sx * (w / 2 + 0.0), H, 0, tint(colour, 1.1)); }
    for (const sz of [-1, 1]) k.box(w - 0.3, 0.5, 0.3, 0, H, sz * (d / 2), tint(colour, 1.1));
    if (Math.min(w, d) >= 3) roofUnits(k, w, d, H, seed);
    for (const [side, style] of Object.entries(faces)) {
      const [fx, fz, ry, L] = sideFrame(side, w, d);
      k.at(fx, 0, fz, ry, () => {
        if (style === 'shop' || style === 'civic') k.quad(L, 2.62, 0, 1.31, 0.025, tint(colour, 0.97));
        if (style === 'shop') shopFace(k, L, seed + side.charCodeAt(0));
        else if (style === 'brick') brickFace(k, L, seed + side.charCodeAt(1), H, tint(colour, 0.92));
        else if (style === 'civic') { shopFace(k, L, seed + 5); }
      });
    }
  }, { fade: { bounds, h: H + 0.8 } });
}

// ---------------------------------------------------------------- hero props
function buildCityCar(b, w, d, h) {
  const c = b.prop.colour ?? pick(PAINT, hash(b.prop.x, b.prop.z, 3) * 10);
  kit(b, (k) => carShape(k, c));
}
function buildCityVan(b) {
  const nm = b.prop.sign ?? pick(['BAKERY', 'FLOWERS', 'LAUNDRY', 'PIZZA', 'GARAGE'], hash(b.prop.x, b.prop.z) * 5);
  kit(b, (k) => van(k, b.prop.colour ?? 0xe9e5da, nm));
}

function buildFoodTruck(b) {
  kit(b, (k) => {
    const c = 0xe8b43a;
    k.box(2.2, 1.0, 5.0, 0, 0.22, 0, c, { grad: tint(c, 1.1) });
    k.box(2.14, 1.4, 3.35, 0, 1.2, 0.85, 0xf3ecd8);
    k.box(2.1, 0.62, 1.4, 0, 1.2, -1.85, 0x24313d, { glass: true }); k.box(2.1, 0.08, 1.45, 0, 1.82, -1.85, c);
    k.box(2.3, 0.2, 0.14, 0, 0.2, -2.5, DARK); k.box(2.3, 0.2, 0.14, 0, 0.2, 2.5, DARK);
    for (const sx of [-1, 1]) for (const z of [-1.7, 1.5]) k.cylX(0.26, 0.36, sx * 1.0, 0.36, z, 0x15171a);
    k.box(2.0, 0.28, 1.4, -0.4, 2.55, 1.0, 0xc9ced4, { mat: 'metal' }); k.cyl(0.14, 0.3, 0.14, 0.7, 2.55, 1.9, 0x7b838c, { mat: 'metal' });
    // serving hatch on +x: dark opening with a shelf, menu boards; +x side carries the awning prop
    k.quad(2.1, 1.0, 1.01, 1.75, 0.85, 0x1d1a16, { ry: Math.PI / 2, glass: true });
    k.quad(2.1, 1.0, 1.012, 1.75, 0.85, 0xffd9a0, { ry: Math.PI / 2, glow: true, grad: 0xffb060 });
    k.quad(0.9, 0.45, 1.013, 2.45, -0.5, 0xffffff, { ry: Math.PI / 2, mat: 'sign', uv: signCell('TACOS') });
    k.quad(2.9, 0.7, -1.082, 2.1, 0.85, 0xffffff, { ry: -Math.PI / 2, mat: 'sign', uv: signCell('FOOD TRUCK') });
    for (const sx of [-1, 1]) { k.box(0.4, 0.14, 0.06, sx * 0.7, 0.62, -2.5, 0xfff1c4, { glow: true }); k.box(0.3, 0.3, 0.06, sx * 0.8, 0.62, 2.5, 0xff3a2c, { glow: true }); }
  });
}

function buildTruckAwning(b, w, d) {
  kit(b, (k) => {
    // local +x is the outward direction: stripes run along z, slope along x (frame turned so the slab slope axis is z)
    k.at(0, 0, 0, Math.PI / 2, () => {
      const n = 10, sw = d / n, y0 = 2.1, y1 = 1.18;
      for (let i = 0; i < n; i++) k.slab(sw * 0.999, 0.06, -d / 2 + sw * (i + 0.5), y0, -w / 2, y1, w / 2, i % 2 ? 0xf4efe2 : 0xd94f3d);
      k.box(d, 0.22, 0.05, 0, 0.97, w / 2 - 0.03, 0xd94f3d);
      for (const sx of [-1, 1]) k.box(0.05, 0.5, w, sx * (d / 2 - 0.03), 1.45, 0, 0xd8d3c8);
      for (const sx of [-1, 1]) k.box(0.05, 1.0, 0.05, sx * (d / 2 - 0.05), 0, w / 2 - 0.05, 0x8d949c);
    });
  });
}

function buildNewsStand(b) {
  kit(b, (k) => {
    k.box(1.5, 1.0, 0.9, 0, 0, 0, 0x2f4a6a); k.box(1.46, 0.08, 0.92, 0, 1.0, 0, 0xd8d0c0);
    k.box(1.5, 1.2, 0.12, 0, 1.0, 0.44, 0x2f4a6a);
    k.box(1.62, 0.08, 1.0, 0, 2.12, 0, 0xd8553a); k.box(1.6, 0.1, 0.12, 0, 2.02, -0.44, 0xd8553a);
    for (const sx of [-1, 1]) k.box(0.07, 1.1, 0.07, sx * 0.7, 1.0, -0.42, 0x25364d);
    for (let i = 0; i < 6; i++) k.box(0.22, 0.3, 0.03, -0.62 + i * 0.25, 1.1, -0.46, pick(PAINT, hash(i, 4) * 10));
    for (let i = 0; i < 5; i++) k.box(0.28, 0.2, 0.03, -0.55 + i * 0.28, 0.65, -0.46, pick(PAINT, hash(i, 9) * 10));
    k.box(1.3, 0.28, 0.04, 0, 1.78, -0.46, 0xffffff, { mat: 'sign', uv: signCell('NEWS') }); k.quad(1.3, 0.32, 0, 1.9, -0.47, 0xffffff, { mat: 'sign', ry: Math.PI, uv: signCell('NEWS') });
  });
}

function buildBusStop(b, w, d) {
  kit(b, (k) => {
    k.box(w, 0.09, d, 0, 2.38, 0, 0x3a6f91); k.box(w + 0.02, 0.06, d + 0.02, 0, 2.47 - 0.01, 0, 0x2b536e);
    for (const sx of [-1, 1]) k.box(0.1, 2.4, 0.1, sx * (w / 2 - 0.07), 0, d / 2 - 0.08, 0x2c3239, { mat: 'metal' });
    for (let i = 0; i < 3; i++) k.quad((w - 0.3) / 3 - 0.06, 1.75, -w / 2 + 0.15 + (i + 0.5) * (w - 0.3) / 3, 1.35, d / 2 - 0.1, 0x7fa8b8, { glass: true, grad: 0xa8cad6 });
    k.quad(w - 0.2, 1.8, 0, 1.35, d / 2 - 0.1, 0x7fa8b8, { glass: true, ry: Math.PI });
    k.box(1.6, 0.08, 0.38, 0.2, 0.46, d / 2 - 0.35, 0x8a5a36); k.box(1.5, 0.4, 0.06, 0.2, 0.5, d / 2 - 0.12, 0x6a3f24);
    k.box(0.9, 1.35, 0.05, -w / 2 + 0.6, 0.35, d / 2 - 0.14, 0xffffff, { mat: 'map' });
    k.box(0.9, 0.2, 0.04, 0, 2.15, -d / 2 + 0.02, 0xffffff, { mat: 'sign', uv: signCell('BUS') });
    k.box(0.55, 1.0, 0.07, w / 2 - 0.3, 0.7, d / 2 - 0.1, 0xfff0d0, { glow: true, grad: 0xffd890 });
  });
}

function buildStreetTree(b) {
  const g = 0x3f8f4a, s = Math.floor(b.rnd(1) * 100);
  kit(b, (k) => {
    k.box(1.3, 0.03, 1.3, 0, 0, 0, 0x2f2f33, { mat: 'decal3' });
    for (let i = -2; i <= 2; i++) k.box(1.2, 0.012, 0.03, 0, 0.03, i * 0.24, 0x77808a, { mat: 'decal3' });
    k.box(1.4, 0.16, 0.1, 0, 0, -0.7, 0x4a4036); k.box(1.4, 0.16, 0.1, 0, 0, 0.7, 0x4a4036); k.box(0.1, 0.16, 1.5, -0.7, 0, 0, 0x4a4036); k.box(0.1, 0.16, 1.5, 0.7, 0, 0, 0x4a4036);
    k.cyl(0.15, 2.2, 0.15, 0, 0.03, 0, 0x6a4a32, { top: 0.7, seg: 8 });
    k.cyl(0.07, 0.9, 0.07, 0.25, 1.5, 0, 0x6a4a32, { rz: -0.7, seg: 6 });
    const puffs = [[0, 2.55, 0, 1.05], [0.55, 2.35, 0.3, 0.8], [-0.5, 2.4, -0.3, 0.85], [0.1, 2.95, -0.3, 0.7], [-0.3, 2.3, 0.6, 0.7]];
    puffs.forEach(([x, y, z, r], i) => k.sph(r, r * 0.85, r, x, y, z, tint(g, 0.85 + hash(s, i) * 0.35)));
  });
}

function buildSignalPole(b) {
  const axis = b.prop.axis ?? 0, A = axis ? 'B' : 'A', arm = b.prop.arm ?? 4.65;
  kit(b, (k) => {
    const pole = 0x2f3a38;
    k.cyl(0.1, 4.4, 0.1, 0, 0, 0, pole, { top: 0.78, seg: 10 }); k.cyl(0.18, 0.25, 0.18, 0, 0, 0, tint(pole, 1.3), { seg: 10 });
    k.box(0.09, 0.09, arm, 0, 4.1, -arm / 2, pole); // mast arm over the lane (local -z)
    // overhead head: faces local -x
    k.box(0.34, 1.2, 0.5, 0, 2.9, -arm + 0.05, 0x15181c);
    for (const [i, col] of ['red', 'amber', 'green'].entries()) {
      k.box(0.04, 0.3, 0.3, -0.19, 3.41 - i * 0.4, -arm + 0.05, 0xffffff, { mat: `lamp${A}${col}` });
      k.box(0.2, 0.05, 0.4, -0.12, 3.62 - i * 0.4, -arm + 0.05, 0x15181c);
    }
    // pedestrian head on the pole, faces local -z
    k.box(0.4, 0.56, 0.22, 0, 2.15, -0.2, 0x15181c); k.box(0.3, 0.3, 0.03, 0, 2.28, -0.32, 0xffffff, { mat: `lamp${A}walk` });
    k.box(0.12, 0.2, 0.08, 0, 1.4, -0.12, 0xffd54a); // push button
  });
}

function buildCityLamp(b) {
  const c = hash(b.prop.x, b.prop.z) > 0.5 ? 0xc43d2f : 0x2f6f9a;
  kit(b, (k) => {
    k.cyl(0.07, 4.0, 0.07, 0, 0, 0, 0x25292e, { top: 0.6, seg: 8 }); k.cyl(0.16, 0.3, 0.16, 0, 0, 0, 0x25292e, { seg: 8 });
    k.box(0.07, 0.07, 0.9, 0, 3.95, -0.4, 0x25292e); k.box(0.5, 0.1, 0.3, 0, 3.9, -0.85, 0x30363c);
    k.box(0.4, 0.04, 0.22, 0, 3.86, -0.85, 0xfff0c4, { glow: true });
    k.box(0.05, 1.1, 0.5, 0.14, 2.2, 0, c); k.box(0.07, 0.12, 0.7, 0.14, 3.35, 0, 0x25292e);
  });
}

function buildDumpster(b, w, d, h) {
  const c = hash(b.prop.x, b.prop.z) > 0.5 ? 0x2e6b46 : 0x34506f;
  kit(b, (k) => {
    k.box(w, h - 0.18, d, 0, 0.16, 0, c, { mat: 'metal' }); k.box(w + 0.04, 0.1, d + 0.04, 0, h - 0.1, 0, tint(c, 0.7));
    k.box(w * 0.55, 0.06, d * 0.9, -w * 0.2, h - 0.03, 0, tint(c, 1.15)); // closed lid half
    for (const sx of [-1, 1]) k.cylX(0.1, 0.07, sx * (w / 2 - 0.2), 0.08, d / 2 - 0.1, 0x15171a);
    k.box(0.5, 0.25, 0.03, 0, 0.7, d / 2 + 0.01, 0xf2d23a, { mat: 'decal3' });
    k.box(w - 0.2, 0.04, 0.03, 0, 1.0, -d / 2 - 0.01, tint(c, 1.4), { mat: 'decal3' });
  });
}

function buildPlanter(b, w, d, h) {
  const s = Math.floor(b.rnd(2) * 100);
  kit(b, (k) => {
    k.box(w, 0.55, d, 0, 0, 0, 0x8c8a82); k.box(w + 0.08, 0.08, d + 0.08, 0, 0.55, 0, 0xb2afa4);
    k.box(w - 0.14, 0.1, d - 0.14, 0, 0.55, 0, 0x4a3a2c);
    const n = Math.max(2, Math.round(w / 0.5));
    for (let i = 0; i < n; i++) k.sph(0.3, 0.24, 0.3, -w / 2 + 0.3 + i * (w - 0.6) / Math.max(1, n - 1), 0.74, 0, tint(0x4a9a52, 0.8 + hash(s, i) * 0.4));
    for (let i = 0; i < 4; i++) k.sph(0.07, 0.07, 0.07, -w / 2 + 0.3 + hash(s, i, 4) * (w - 0.6), 0.9, (hash(s, i, 5) - 0.5) * 0.3, pick([0xf36c8a, 0xf4d44a, 0xffffff, 0xd96cf0], hash(s, i) * 4));
  });
}

function buildBench(b, w, d, h) {
  kit(b, (k) => {
    const wood = 0x9a6a3c;
    for (let i = 0; i < 3; i++) k.box(w, 0.05, 0.16, 0, 0.42, -0.16 + i * 0.17, wood);
    for (let i = 0; i < 3; i++) k.box(w, 0.14, 0.04, 0, 0.55 + i * 0.12, d / 2 - 0.02, wood, { rx: -0.2 });
    for (const sx of [-1, 1]) { k.box(0.06, 0.45, d - 0.05, sx * (w / 2 - 0.1), 0, 0, 0x2a2e33); k.box(0.06, 0.9, 0.06, sx * (w / 2 - 0.1), 0, d / 2 - 0.05, 0x2a2e33); k.box(0.06, 0.05, d, sx * (w / 2 - 0.1), 0.62, 0, 0x2a2e33); }
  });
}

function buildBarrier(b, w, d, h) {
  kit(b, (k) => {
    k.frus(w, h, d, 1, 0, 0, 0, 0xdcd8cc);
    k.box(w, 0.08, d, 0, h - 0.04, 0, 0xe8e4d8);
    for (let i = 0; i < 4; i++) k.box(w * 0.18, 0.2, d + 0.02, -w * 0.375 + i * w * 0.25, 0.38, 0, i % 2 ? 0xf2f2f2 : 0xe2602a, { mat: 'decal3' });
    k.box(0.2, 0.1, 0.06, 0, 0.78, 0, 0xffa030, { glow: true });
  });
}

function buildHydrant(b) {
  const c = 0xd23a2c;
  kit(b, (k) => {
    k.cyl(0.14, 0.55, 0.14, 0, 0, 0, c, { seg: 10 }); k.cyl(0.18, 0.08, 0.18, 0, 0.5, 0, c, { seg: 10 }); k.sph(0.14, 0.12, 0.14, 0, 0.6, 0, c);
    k.cylX(0.5, 0.06, 0, 0.38, 0, 0xe6e0d0); k.cylX(0.1, 0.1, 0.22, 0.38, 0, 0xe6e0d0); k.cylX(0.1, 0.1, -0.22, 0.38, 0, 0xe6e0d0);
    k.cyl(0.22, 0.07, 0.22, 0, 0, 0, 0x5a5e64, { seg: 10 });
  });
}

function buildBollard(b) {
  kit(b, (k) => {
    k.cyl(0.14, 0.78, 0.14, 0, 0, 0, 0x4a4f56, { mat: 'metal', seg: 10 }); k.sph(0.14, 0.1, 0.14, 0, 0.74, 0, 0x4a4f56, { mat: 'metal' });
    k.cyl(0.145, 0.08, 0.145, 0, 0.5, 0, 0xf2c14e, { seg: 10 });
  });
}

// ---------------------------------------------------------------- fire escape / dock dressing (decor)
function rail(k, x0, z0, x1, z1, y, c = DARK) { // posts every ~0.9 m plus a top rail and a mid rail
  const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 0.9));
  for (let i = 0; i <= n; i++) k.box(0.05, 1.0, 0.05, x0 + (x1 - x0) * i / n, y, z0 + (z1 - z0) * i / n, c);
  k.beam(x0, z0, x1, z1, y + 0.95, 0.06, 0.05, c); k.beam(x0, z0, x1, z1, y + 0.5, 0.04, 0.04, c);
}
function buildLandingRails(b, w, d, h) {
  const sides = (b.prop.sides ?? '-x,+z,-z').split(',');
  kit(b, (k) => {
    const y = h;
    k.box(w, 0.04, d, 0, y, 0, 0x30353b, { mat: 'metal' }); // grating skin on the deck
    for (let i = 1; i < 6; i++) k.box(w - 0.1, 0.012, 0.03, 0, y + 0.04, -d / 2 + i * d / 6, 0x4a5058);
    const hw = w / 2, hd = d / 2;
    if (sides.includes('+x')) rail(k, hw, -hd, hw, hd, y);
    if (sides.includes('-x')) rail(k, -hw, -hd, -hw, hd, y);
    if (sides.includes('+z')) rail(k, -hw, hd, hw, hd, y);
    if (sides.includes('-z')) rail(k, -hw, -hd, hw, -hd, y);
    for (const sx of [-1, 1]) k.box(0.08, y, 0.08, sx * (hw - 0.1), 0, hd - 0.1, DARK); // support legs
    if (b.prop.ladder) { k.box(0.5, y + 1.0, 0.04, 0, 0, hd + 0.02, 0x30353b); for (let i = 0; i < 8; i++) k.box(0.5, 0.03, 0.05, 0, 0.3 + i * (y / 8), hd + 0.04, 0x80868e); }
  });
}
function buildStairRails(b, w, d, h) {
  kit(b, (k) => {
    // d runs along local +z, rising toward +z; rails follow the tread slope on both sides
    for (const sx of [-1, 1]) {
      const x = sx * (w / 2 - 0.03);
      k.at(x, 0, 0, 0, () => {
        k.slab(0.05, 0.05, 0, 1.0, -d / 2, h + 1.0, d / 2, DARK);
        k.slab(0.04, 0.04, 0, 0.5, -d / 2, h + 0.5, d / 2, DARK);
        for (let i = 0; i <= 3; i++) k.box(0.05, 1.0 + (h * i) / 3, 0.05, 0, 0, -d / 2 + (d * i) / 3, DARK);
      });
    }
  });
}
function buildDockDress(b, w, d, h) {
  kit(b, (k) => {
    k.box(0.3, 0.04, d, w / 2 - 0.2, h, 0, 0xf2c14e, { mat: 'decal3' }); // safety edge on the front (+x) lip
    for (let i = 0; i < 4; i++) k.box(0.5, 0.4, 0.2, w / 2 + 0.02, 0.4, -d / 2 + 0.8 + i * (d - 1.6) / 3, 0x1b1d20, { rz: 0 }); // rubber bumpers
    for (let i = 0; i < 2; i++) { // roll-up doors in the wall
      const z = -d / 4 + i * d / 2;
      k.box(0.08, 2.0, 2.0, -w / 2 - 0.02, h, z, 0xb9bec4, { mat: 'metal' });
      for (let r = 0; r < 8; r++) k.box(0.1, 0.03, 2.0, -w / 2 - 0.02, h + 0.15 + r * 0.25, z, 0x8f959c);
    }
    k.box(1.0, 0.1, 1.0, 0, h, -d / 2 + 0.7, 0xc9a36a); k.box(1.0, 0.1, 1.0, 0.1, h + 0.62, -d / 2 + 0.7, 0xc9a36a);
    k.box(0.9, 0.5, 0.9, 0, h + 0.1, -d / 2 + 0.7, 0xb89050); k.box(0.8, 0.5, 0.8, 0.1, h + 0.72, -d / 2 + 0.7, 0xc2a060);
  });
}

// ---------------------------------------------------------------- ground decals
function streetGround(b) {
  kit(b, (k) => {
    k.ground('walk', 170, 170, 0, 0.008, 0, 0x8f8c84, 4);
    k.ground('walk', 64, 64, 0, 0.02, 0, 0xe0dacb, 2);
    const R = 5.2, L = 26;
    k.ground('road', 2 * L, 2 * R, 0, 0.03, 0, 0xffffff, 16);
    for (const sz of [-1, 1]) k.ground('road', 2 * R, L - R, 0, 0.03, sz * (R + L) / 2, 0xffffff, 16);
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
      k.box(L - R, 0.1, 0.22, sx * (R + L) / 2, 0, sz * (R + 0.11), 0xcfcabd); k.box(0.22, 0.1, L - R, sz * (R + 0.11), 0, sx * (R + L) / 2, 0xcfcabd);
      k.box(L - R, 0.02, 0.07, sx * (R + L) / 2, 0.1, sz * (R + 0.11) - sz * 0.07, 0xe9e5d8); k.box(0.07, 0.02, L - R, sz * (R + 0.11) - sz * 0.07, 0.1, sx * (R + L) / 2, 0xe9e5d8);
    }
    // centre lines (double yellow) and parking-lane edges
    for (const s of [-1, 1]) for (const o of [-0.1, 0.1]) {
      k.decal(L - 9.6, 0.09, s * (9.6 + L) / 2, 0.04, o, 0xf2c14e, 3); k.decal(0.09, L - 9.6, o, 0.04, s * (9.6 + L) / 2, 0xf2c14e, 3);
      k.decal(L - 11, 0.1, s * (11 + L) / 2, 0.04, 3.15, 0xe9e9e0, 3); k.decal(L - 11, 0.1, s * (11 + L) / 2, 0.04, -3.15, 0xe9e9e0, 3);
      k.decal(0.1, L - 11, 3.15, 0.04, s * (11 + L) / 2, 0xe9e9e0, 3); k.decal(0.1, L - 11, -3.15, 0.04, s * (11 + L) / 2, 0xe9e9e0, 3);
    }
    // zebra crossings: bars parallel to the traffic they cross; stop lines on each approach
    for (const sx of [-1, 1]) for (let i = -4; i <= 4; i++) {
      k.decal(3, 0.5, sx * 7, 0.04, i * 1.1, 0xf0eee4, 3); k.decal(0.5, 3, i * 1.1, 0.04, sx * 7, 0xf0eee4, 3);
    }
    for (const sx of [-1, 1]) {
      k.decal(0.4, 5.0, sx * 9.5, 0.04, -sx * 2.6, 0xf0eee4, 3);
      k.decal(5.0, 0.4, sx * 2.6, 0.04, sx * 9.5, 0xf0eee4, 3);
    }
    // arrows in the approach lanes
    for (const sx of [-1, 1]) { k.decal(1.4, 0.18, sx * 14.5, 0.04, -sx * 1.55, 0xe9e9e0, 3); k.decal(0.18, 1.4, sx * 1.55, 0.04, sx * 14.5, 0xe9e9e0, 3); }
    // patches, manholes, drains, cracks
    for (const [x, z, w, d] of [[-14, 1.2, 2.6, 1.2], [8, -0.9, 1.6, 2.4], [-1.5, 15, 1.2, 3], [2, -19, 1.4, 2.2], [19, 2.3, 2.2, 1.1]]) k.decal(w, d, x, 0.032, z, 0x41464d, 2);
    for (const [x, z] of [[-3.2, -1.5], [13.5, 1.5], [1.6, 12.5], [-1.6, -22.5], [-20, 1.5]]) { k.disc(0.45, 0.45, x, 0.045, z, 0x2f3338, { mat: 'decal3' }); k.disc(0.36, 0.36, x, 0.05, z, 0x4a4f56, { mat: 'decal3' }); }
    for (const [x, z, a] of [[-9.2, 5.3, 0], [9.2, -5.3, 0], [5.3, 10, 1], [-5.3, -10, 1]]) for (let i = -2; i <= 2; i++) k.decal(a ? 0.5 : 0.07, a ? 0.07 : 0.5, x + (a ? 0 : i * 0.1), 0.045, z + (a ? i * 0.1 : 0), 0x20242a, 3); // gutter grates
    // sidewalk plazas and a worn crosswalk-to-shop path
    k.decal(10, 8, -21, 0.025, -13, 0xcdbf9f, 1); k.decal(10, 8, 21, 0.025, 13, 0xcdbf9f, 1);
  });
}

// Hazard visuals: puddle with sheen and ripple, oil slick, sand drift (positioned on `y` for elevated zones).
function hazard(b, w, d) {
  const p = b.prop, kind = p.kind ?? 'puddle', y = p.y ?? 0, seed = Math.floor(hash(p.x, p.z) * 100);
  b.g.position.y = y;
  kit(b, (k) => {
    const blob = (rx, rz, c, yy, mat, o = {}) => {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI, ex = 0.62 + 0.38 * Math.cos(a), ez = 0.62 + 0.38 * Math.sin(a);
        k.disc(rx * ex * 0.5, rz * ez * 0.5, (hash(seed, i, 1) - 0.5) * rx * 0.08, yy, (hash(seed, i, 2) - 0.5) * rz * 0.08, c, { mat, seg: 28, ...o });
      }
    };
    if (kind === 'puddle') {
      blob(w, d, 0x2a3640, 0.05, 'decal2'); blob(w * 0.94, d * 0.92, 0x6a8ba5, 0.056, 'sheen');
      for (let i = 0; i < 3; i++) k.put(TPLS.ring(0.9), 0xdfeaf2, w * (0.14 + i * 0.09), 1, d * (0.1 + i * 0.07), (hash(seed, i, 6) - 0.5) * w * 0.3, 0.062, (hash(seed, i, 7) - 0.5) * d * 0.3, { mat: 'decal3' });
      k.disc(w * 0.18, d * 0.07, -w * 0.18, 0.064, -d * 0.12, 0xeaf4fa, { mat: 'decal3' });
    } else if (kind === 'oil') {
      blob(w, d, 0x15161b, 0.05, 'decal2'); blob(w * 0.9, d * 0.88, 0x24262e, 0.056, 'sheen');
      for (const [i, c] of [0x6a3fa8, 0x2f9a8a, 0xb0568a, 0xc9a23a].entries()) k.put(TPLS.ring(0.7), c, w * (0.18 - i * 0.03), 1, d * (0.16 - i * 0.025), (hash(seed, i, 3) - 0.5) * w * 0.1, 0.064 + i * 0.001, (hash(seed, i, 4) - 0.5) * d * 0.1, { mat: 'decal3' });
      for (let i = 0; i < 4; i++) k.disc(0.1, 0.06, (hash(seed, i, 8) - 0.5) * w * 1.1, 0.05, (hash(seed, i, 9) - 0.5) * d * 1.1, 0x15161b, { mat: 'decal2' });
    } else if (kind === 'sand') {
      blob(w, d, 0xd7bf86, 0.05, 'decal2'); blob(w * 0.7, d * 0.7, 0xe2cc96, 0.056, 'decal3');
      for (let i = -3; i <= 3; i++) k.box(w * 0.7, 0.012, 0.04, 0, 0.065, i * d * 0.11, 0xc4aa70, { mat: 'decal3' });
      k.cone(w * 0.2, 0.34, d * 0.22, w * 0.12, 0.05, -d * 0.1, 0xdcc48c); k.cone(w * 0.12, 0.22, d * 0.14, -w * 0.18, 0.05, d * 0.12, 0xd2ba80);
    } else { // mud
      blob(w, d, 0x4a3524, 0.05, 'decal2'); blob(w * 0.85, d * 0.85, 0x5a4330, 0.056, 'sheen');
    }
  });
}

// ---------------------------------------------------------------- backdrop: sky dome, skyline ring, ground haze
function tower(k, x, z, w, d, h, c, seed, flat = false) {
  k.at(x, 0, z, 0, () => {
    const sides = [[0, d / 2, 0, w], [0, -d / 2, Math.PI, w], [w / 2, 0, Math.PI / 2, d], [-w / 2, 0, -Math.PI / 2, d]];
    for (const [sx, sz, ry, L] of sides) k.at(sx, 0, sz, ry, () => k.quad(L, h, 0, h / 2, 0, c, { mat: 'windows', uv: [0, 0, L / 10, h / 10] }));
    k.box(w * 1.02, 0.5, d * 1.02, 0, h, 0, tint(c, 0.7));
    if (flat) return;
    const t = hash(seed, 1);
    if (t > 0.66) { k.box(w * 0.5, 2.4, d * 0.5, 0, h + 0.5, 0, tint(c, 0.8)); k.cyl(0.05, 6, 0.05, 0, h + 2.9, 0, 0x555a60); }
    else if (t > 0.33) { k.cyl(1.3, 2.2, 1.3, 0, h + 1.6, 0, 0x7a5a42, { seg: 10 }); for (const sx of [-1, 1]) k.box(0.15, 1.6, 0.15, sx * 0.9, h + 0.5, 0, 0x4a3a2c); }
  });
}
function dome(top, mid, hor) {
  const g = new THREE.SphereGeometry(110, 24, 12), p = g.attributes.position, col = [];
  const A = new THREE.Color(top), B = new THREE.Color(mid), Cc = new THREE.Color(hor), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const t = Math.max(0, p.getY(i) / 110);
    if (t < 0.35) c.copy(Cc).lerp(B, t / 0.35); else c.copy(B).lerp(A, (t - 0.35) / 0.65);
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -10; m.frustumCulled = false;
  return m;
}
function buildBackdrop(b) {
  const p = b.prop, pal = p.palette ?? [0x9fb0c0, 0xc9bca8, 0xb8a79a, 0xa6b6a8, 0xc7b3a0, 0x8f9fb2];
  if (p.sky) b.g.add(dome(...p.sky));
  const sun = p.sun ? new THREE.Mesh(new THREE.CircleGeometry(p.sun[3] ?? 7, 24), new THREE.MeshBasicMaterial({ color: p.sun[4] ?? 0xfff2cc, fog: false, transparent: true, opacity: 0.85, depthWrite: false })) : null;
  if (sun) { sun.position.set(p.sun[0], p.sun[1], p.sun[2]); sun.lookAt(0, 0, 0); sun.renderOrder = -9; b.g.add(sun); }
  kit(b, (k) => {
    const rng = (i, n) => hash(i, n, 17);
    let i = 0;
    // two rows of towers around the arena, leaving the diagonal gaps open so the skyline reads as a city, not a box
    for (const ring of [{ r: 42, hmin: 10, hmax: 24 }, { r: 62, hmin: 20, hmax: 44 }]) {
      for (let a = 0; a < 40; a++) {
        const th = (a / 40) * Math.PI * 2 + rng(a, ring.r) * 0.1, w = 7 + rng(a, 2) * 8, d = 7 + rng(a, 3) * 8, h = ring.hmin + rng(a, 4) * (ring.hmax - ring.hmin);
        const x = Math.cos(th) * ring.r * (1 + 0.15 * Math.abs(Math.sin(2 * th))), z = Math.sin(th) * ring.r * (1 + 0.15 * Math.abs(Math.sin(2 * th)));
        if (Math.abs(x) < 36 && Math.abs(z) < 36) continue;
        tower(k, x, z, w, d, h, tint(pick(pal, rng(a, 5) * 6), 0.85 + rng(a, 6) * 0.3), i++);
      }
    }
  }, { cast: false });
}

// ---------------------------------------------------------------- life: moving traffic, signal clock, birds
const CAR_LEN = 4.4;
function buildLife(b) {
  const root = new THREE.Group();
  b.g.add(root);
  const ck = new Kit();
  carShape(ck, 0xffffff, { glass: 0x14181d, moving: true });
  const proto = ck.build(), cars = [];
  const lanes = [{ axis: 0, dir: 1, off: 1.55 }, { axis: 0, dir: -1, off: -1.55 }, { axis: 1, dir: 1, off: -1.55 }, { axis: 1, dir: -1, off: 1.55 }];
  const L = 54, N = 3;
  lanes.forEach((lane, li) => { for (let i = 0; i < N; i++) cars.push({ lane, u: -27 + (i + hash(li, i) * 0.4) * (L / N), v: 2.5 + hash(li, i, 3), vmax: 3.0 + hash(li, i, 2) * 0.9, col: pick(PAINT, hash(li, i, 7) * 10) }); });
  const shared = new THREE.InstancedBufferAttribute(new Float32Array(cars.length * 16), 16);
  shared.setUsage(THREE.DynamicDrawUsage);
  const inst = [];
  for (const m of [...proto.children]) {
    const im = new THREE.InstancedMesh(m.geometry, m.material, cars.length);
    im.instanceMatrix = shared; im.frustumCulled = false;
    im.castShadow = m.castShadow; im.receiveShadow = m.receiveShadow; im.userData.noCast = m.userData.noCast;
    if (m.userData.lamp) im.userData.lamp = m.userData.lamp;
    root.add(im); inst.push(im);
    if (m.material.vertexColors && !m.material.map && m.material.roughness > 0.7 && m.material.metalness < 0.1) cars.forEach((c, i) => im.setColorAt(i, new THREE.Color(c.col)));
  }
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  const place = (c, i) => {
    const { axis, dir, off } = c.lane, a = c.u * dir;
    pos.set(axis === 0 ? a : off, 0.03, axis === 0 ? off : a);
    q.setFromAxisAngle(up, axis === 0 ? (dir > 0 ? -Math.PI / 2 : Math.PI / 2) : dir > 0 ? Math.PI : 0);
    mtx.compose(pos, q, one); mtx.toArray(shared.array, i * 16);
  };
  cars.forEach(place);
  let last = null, lampT = 0;
  b.anims.push((t) => {
    const dt = last == null ? 0 : Math.min(0.1, Math.max(0, t - last)); last = t;
    const sig = signal(t);
    for (const lane of lanes) {
      const mine = cars.filter((c) => c.lane === lane).sort((a, z) => a.u - z.u);
      mine.forEach((c, k) => {
        const front = c.u + CAR_LEN / 2, stopU = -9.5, go = sig[lane.axis] === 'green';
        let target = c.vmax;
        if (!go) { const dist = stopU - front; if (dist > -0.4) target = Math.min(target, Math.sqrt(Math.max(0, 2 * 2.6 * Math.max(0, dist)))); }
        const lead = mine[(k + 1) % mine.length], gap = lead === c ? 99 : (((lead.u - c.u) % L) + L) % L - CAR_LEN - 0.8;
        target = Math.min(target, Math.sqrt(Math.max(0, 2 * 2.6 * Math.max(0, gap))));
        c.v += Math.max(-4 * dt, Math.min(1.6 * dt, target - c.v));
        c.u += c.v * dt;
        if (!go && front < stopU && c.u + CAR_LEN / 2 > stopU) c.u = stopU - CAR_LEN / 2;
        if (c.u > 27) c.u -= L;
      });
    }
    cars.forEach(place);
    shared.needsUpdate = true;
    for (const im of inst) im.instanceMatrix.needsUpdate = true;
    lampT -= dt;
    if (lampT <= 0) { lampT = 0.25; updateLamps(LAMPS.filter((m) => m.parent), t); }
  });
  // flock of birds circling high over the block
  const wing = new THREE.PlaneGeometry(0.5, 0.14);
  const birds = new THREE.InstancedMesh(wing, new THREE.MeshBasicMaterial({ color: 0x252a30, side: THREE.DoubleSide, fog: false }), 7);
  birds.frustumCulled = false; root.add(birds);
  b.anims.push((t) => {
    for (let i = 0; i < 7; i++) {
      const a = t * (0.18 + i * 0.01) + i * 0.9, r = 20 + i * 3, y = 14 + (i % 3) * 2 + Math.sin(t * 0.5 + i) * 0.6;
      pos.set(Math.cos(a) * r, y, Math.sin(a) * r);
      q.setFromEuler(new THREE.Euler(Math.sin(t * 9 + i * 2) * 0.7, -a, 0.2));
      mtx.compose(pos, q, one); birds.setMatrixAt(i, mtx);
    }
    birds.instanceMatrix.needsUpdate = true;
  });
}

registerProps(TYPES, {
  cityCar: buildCityCar, cityVan: buildCityVan, foodTruck: buildFoodTruck, truckAwning: buildTruckAwning, newsStand: buildNewsStand,
  cityBusStop: buildBusStop, streetTree: buildStreetTree, signalPole: buildSignalPole, cityLamp: buildCityLamp, cityDumpster: buildDumpster,
  cityPlanter: buildPlanter, cityBench: buildBench, jerseyBarrier: buildBarrier, cityHydrant: buildHydrant, cityBollard: buildBollard,
  cityFacade: buildFacade, cityGround: streetGround, cityHazard: hazard, cityBackdrop: buildBackdrop, cityLife: buildLife,
  landingRails: buildLandingRails, stairRails: buildStairRails, dockDress: buildDockDress,
});

export { kit, pick, DARK, STEEL, PAINT, rail, roofUnits, upperWindows, awning, sideFrame, tower, dome, skyTex, LIVE, mix };
