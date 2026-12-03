import * as THREE from 'three';
import { registerProps, hash } from './props.js?v=render3';

// Props and decor for 'Chase Tag Arena': an indoor sports-hall course in the style of pro chase-tag venues.
// Black scaffold-tube frames with silver clamps, white padded decks and black padded boxes with a fictional
// FREEZE TAG LEAGUE brand, on a polished grey floor in a dark, spot-lit hall. Registered into props.js on import.
// Palette: black / white / grey with red accents only.
export const BLACK = 0x15171c, PAD = 0x262a33, STEEL = 0x666d7a, SILVER = 0xc6cbd4, WHITE = 0xf2f3f6, RED = 0xd8322c, NAVY = 0x0c111d;
export const DECK_TOP = 0xeceef2, DECK_SIDE = 0x14161b, STAIR_TOP = 0x30343d, RAMP_TOP = 0xc92f2a;
const BRAND = 'FREEZE TAG LEAGUE';

export const WCT_TYPES = {
  chaseBox: { w: 1.2, d: 1.2, h: 1.0, cls: 'low', auto: true },
  chaseGate: { w: 2.4, d: 0.3, h: 1.0, cls: 'low', traverse: 'vault', sight: false },
  chaseBar: { w: 3, d: 0.3, h: 1.3, cls: 'mid', traverse: 'slide', sight: false },
  chaseTable: { w: 2.4, d: 1, h: 1, cls: 'low', traverse: 'vault', sight: false },
  chaseBench: { w: 2.4, d: 0.6, h: 0.5, cls: 'low', traverse: 'vault', sight: false },
  chaseNet: { w: 3, d: 0.3, h: 1.4, cls: 'mid', traverse: 'climb', sight: false },
  chaseRail: { w: 6, d: 0.16, h: 1, cls: 'low', traverse: 'vault', sight: false },
  // decor
  chaseCourt: { w: 64, d: 64, h: 0.05, cls: 'decor', decor: true },
  chaseMat: { w: 4, d: 3, h: 0.09, cls: 'decor', decor: true },
  chaseFrame: { w: 6, d: 6, h: 1, cls: 'decor', decor: true },
  chaseHand: { w: 3, d: 3, h: 1, cls: 'decor', decor: true },
  chaseStands: { w: 66, d: 8.5, h: 3.4, cls: 'decor', decor: true },
  chaseLed: { w: 62, d: 0.06, h: 0.7, cls: 'decor', decor: true },
  chaseScreen: { w: 16, d: 0.6, h: 5, cls: 'decor', decor: true },
  chaseTruss: { w: 60, d: 1, h: 9, cls: 'decor', decor: true },
  chaseHall: { w: 100, d: 100, h: 15, cls: 'decor', decor: true },
};

// ---- merged-geometry helper -------------------------------------------------------------------
// Collects transformed unit shapes with a per-part vertex colour and builds one mesh (1 draw call).
const unit = {};
const base = (key, make) => (unit[key] ??= ((g) => (g.index ? g.toNonIndexed() : g))(make()));
const BOX = () => base('box', () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
const CYL = (seg) => base(`cyl${seg}`, () => new THREE.CylinderGeometry(1, 1, 1, seg, 1).translate(0, 0.5, 0));
const ICO = () => base('ico', () => new THREE.IcosahedronGeometry(1, 0));
const UP = new THREE.Vector3(0, 1, 0);

class Bag {
  constructor() { this.items = []; }

  add(geo, m, hex) { this.items.push({ geo, m, c: new THREE.Color(hex) }); }

  // Bottom-centred box w x h x d at (x, y, z), rotated ry about its own vertical axis.
  box(w, h, d, x, y, z, hex, ry = 0) {
    const q = new THREE.Quaternion().setFromAxisAngle(UP, ry);
    this.add(BOX(), new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(w, h, d)), hex);
  }

  // Cylinder of radius r between two points.
  tube(ax, ay, az, bx, by, bz, r, hex, seg = 6) {
    const a = new THREE.Vector3(ax, ay, az), v = new THREE.Vector3(bx - ax, by - ay, bz - az), len = v.length();
    if (len < 1e-4) return;
    const q = new THREE.Quaternion().setFromUnitVectors(UP, v.normalize());
    this.add(CYL(seg), new THREE.Matrix4().compose(a, q, new THREE.Vector3(r, len, r)), hex);
  }

  sph(r, x, y, z, hex) {
    this.add(ICO(), new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(r, r, r)), hex);
  }

  get empty() { return !this.items.length; }

  geometry() {
    let n = 0;
    for (const it of this.items) n += it.geo.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const v = new THREE.Vector3(), nm = new THREE.Matrix3();
    let o = 0;
    for (const { geo, m, c } of this.items) {
      const P = geo.attributes.position, N = geo.attributes.normal;
      nm.getNormalMatrix(m);
      for (let i = 0; i < P.count; i++, o += 3) {
        v.fromBufferAttribute(P, i).applyMatrix4(m);
        pos[o] = v.x; pos[o + 1] = v.y; pos[o + 2] = v.z;
        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
        nor[o] = v.x; nor[o + 1] = v.y; nor[o + 2] = v.z;
        col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }

  // o: rough, metal, offset (polygon offset), fade (transparent), basic (unlit), cast, recv.
  mesh(o = {}) {
    const opts = { vertexColors: true, flatShading: true };
    const mat = o.basic ? new THREE.MeshBasicMaterial({ vertexColors: true })
      : new THREE.MeshStandardMaterial({ ...opts, roughness: o.rough ?? 0.6, metalness: o.metal ?? 0.12 });
    if (o.offset) { mat.polygonOffset = true; mat.polygonOffsetFactor = -o.offset; mat.polygonOffsetUnits = -o.offset; }
    if (o.fade) mat.transparent = true;
    const m = new THREE.Mesh(this.geometry(), mat);
    m.castShadow = o.cast ?? true;
    m.receiveShadow = o.recv ?? true;
    return m;
  }
}

const add = (b, bag, o) => { if (!bag.empty) b.g.add(bag.mesh(o)); };

// Browser-only text textures; Node tests (no DOM) skip them.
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

// Rotates (x, z) about the vertical axis by ry (matches Object3D.rotation.y).
const turn = (x, z, ry) => [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];

// Padded boxes carry a white logo panel with a red 'F' on every side and a red kick stripe.
function logoFaces(bag, w, d, h) {
  const ph = Math.min(h * 0.5, 0.5), y0 = h * 0.55 - ph / 2, t = 0.012;
  for (let k = 0; k < 4; k++) {
    const ry = (k * Math.PI) / 2, wide = k % 2 ? d : w, off = (k % 2 ? w : d) / 2;
    const face = (fw, fh, lat, y, thick, gap, hex) => {
      const [px, pz] = turn(lat, off + gap + thick / 2, ry);
      bag.box(fw, fh, thick, px, y, pz, hex, ry);
    };
    const pw = Math.min(wide * 0.62, ph * 1.5);
    face(pw, ph, 0, y0, t, 0, WHITE);
    const u = ph * 0.72;
    face(u * 0.17, u, -u * 0.28, y0 + (ph - u) / 2, 0.01, t, RED);
    face(u * 0.5, u * 0.17, -u * 0.28 + u * 0.33, y0 + (ph - u) / 2 + u * 0.83, 0.01, t, RED);
    face(u * 0.36, u * 0.15, -u * 0.28 + u * 0.27, y0 + (ph - u) / 2 + u * 0.46, 0.01, t, RED);
    face(wide - 0.06, 0.05, 0, 0.07, 0.01, 0, RED);
  }
}

const B = {
  // Black padded box with a light top pad and logo panels (low / mid / high / tall by height).
  chaseBox(b, w, d, h) {
    const s = new Bag();
    s.box(w, h - 0.05, d, 0, 0, 0, BLACK);
    s.box(w - 0.05, 0.05, d - 0.05, 0, h - 0.05, 0, PAD);
    if (h >= 0.5) logoFaces(s, w, d, h);
    add(b, s, { rough: 0.7, metal: 0.04 });
  },

  // Vault gate: two posts with a padded top rail and a mid rail on tube feet.
  chaseGate(b, w, d, h) {
    const s = new Bag(), px = w / 2 - 0.06, r = 0.04;
    for (const sx of [-1, 1]) {
      s.tube(sx * px, 0, 0, sx * px, h - 0.06, 0, r, BLACK);
      s.box(0.1, 0.05, d, sx * px, 0, 0, BLACK);
      for (const y of [h - 0.055, 0.5]) s.box(0.11, 0.11, 0.11, sx * px, y - 0.055, 0, SILVER);
    }
    s.tube(-w / 2, h - 0.055, 0, w / 2, h - 0.055, 0, 0.045, BLACK);
    s.tube(-w / 2 + 0.06, 0.5, 0, w / 2 - 0.06, 0.5, 0, 0.035, BLACK);
    s.tube(-w * 0.22, h - 0.055, 0, w * 0.22, h - 0.055, 0, 0.055, WHITE, 8);
    add(b, s, { metal: 0.3, rough: 0.45 });
  },

  // Slide-under bar: a striped padded beam (0.9 m clearance) between two padded posts.
  chaseBar(b, w, d, h) {
    const s = new Bag(), pw = 0.18;
    for (const sx of [-1, 1]) {
      s.box(pw, h, d, sx * (w / 2 - pw / 2), 0, 0, BLACK);
      s.box(pw + 0.02, 0.05, d + 0.02, sx * (w / 2 - pw / 2), h - 0.05, 0, SILVER);
    }
    const bw = w - pw * 2, bh = h - 0.9;
    s.box(bw, bh, d * 0.8, 0, 0.9, 0, WHITE);
    const n = Math.max(2, Math.round(bw / 0.5));
    for (let i = 0; i < n; i++) s.box(bw / n * 0.45, bh, d * 0.8 + 0.02, -bw / 2 + (i + 0.5) * bw / n, 0.9, 0, RED);
    add(b, s, { rough: 0.6, metal: 0.08 });
  },

  // Padded table top on four tube legs: vault over it or slide beneath (0.9 m under).
  chaseTable(b, w, d, h) {
    const s = new Bag(), lx = w / 2 - 0.15, lz = d / 2 - 0.15, top = h - 0.1;
    s.box(w, 0.1, d, 0, top, 0, WHITE);
    s.box(w - 0.1, 0.03, d - 0.1, 0, top - 0.03, 0, BLACK);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      s.tube(sx * lx, 0, sz * lz, sx * lx, top - 0.02, sz * lz, 0.04, BLACK);
      s.box(0.12, 0.12, 0.12, sx * lx, top - 0.18, sz * lz, SILVER);
      s.box(0.12, 0.12, 0.12, sx * lx, 0.25, sz * lz, SILVER);
    }
    for (const sz of [-1, 1]) s.tube(-lx, 0.31, sz * lz, lx, 0.31, sz * lz, 0.03, BLACK);
    for (const sx of [-1, 1]) s.tube(sx * lx, 0.31, -lz, sx * lx, 0.31, lz, 0.03, BLACK);
    add(b, s, { metal: 0.25, rough: 0.5 });
  },

  // Low padded bench on tube legs.
  chaseBench(b, w, d, h) {
    const s = new Bag(), lx = w / 2 - 0.12, lz = d / 2 - 0.1;
    s.box(w, 0.08, d, 0, h - 0.08, 0, WHITE);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.tube(sx * lx, 0, sz * lz, sx * lx, h - 0.08, sz * lz, 0.035, BLACK);
    for (const sx of [-1, 1]) {
      s.tube(sx * lx, 0.2, -lz, sx * lx, 0.2, lz, 0.03, BLACK);
      s.box(0.1, 0.1, 0.1, sx * lx, 0.15, -lz, SILVER);
      s.box(0.1, 0.1, 0.1, sx * lx, 0.15, lz, SILVER);
    }
    add(b, s, { metal: 0.25, rough: 0.5 });
  },

  // Cargo-net climbing frame: tube posts, top and bottom beam, rope grid.
  chaseNet(b, w, d, h) {
    const s = new Bag(), rope = 0xd9dde6, px = w / 2 - 0.05;
    for (const x of [-px, 0, px]) {
      s.tube(x, 0, 0, x, h - 0.04, 0, 0.045, BLACK);
      s.box(0.1, 0.05, d, x, 0, 0, BLACK);
      s.box(0.12, 0.12, 0.12, x, h - 0.1, 0, SILVER);
    }
    s.tube(-w / 2, h - 0.04, 0, w / 2, h - 0.04, 0, 0.04, BLACK);
    s.tube(-px, 0.1, 0, px, 0.1, 0, 0.035, BLACK);
    for (let x = -px + 0.3; x < px - 0.1; x += 0.3) s.box(0.025, h - 0.2, 0.025, x, 0.1, 0, rope);
    for (let y = 0.4; y < h - 0.2; y += 0.3) s.box(px * 2 - 0.1, 0.025, 0.025, 0, y, 0, rope);
    add(b, s, { metal: 0.2, rough: 0.6 });
  },

  // Thin tube rail (top + mid tubes on posts) for deck edges.
  chaseRail(b, w, d, h) {
    const s = new Bag(), n = Math.max(2, Math.ceil(w / 2) + 1), r = 0.04, t = Math.min(d, 0.13);
    const x0 = -w / 2 + r, x1 = w / 2 - r;
    for (let i = 0; i < n; i++) {
      const x = x0 + (x1 - x0) * i / (n - 1);
      s.tube(x, 0, 0, x, h - 0.08, 0, r, BLACK);
      for (const y of [h - 0.08, h * 0.5]) s.box(t, t, t, x - t / 2, y - t / 2, -t / 2, SILVER);
    }
    s.tube(-w / 2, h - 0.04, 0, w / 2, h - 0.04, 0, r, BLACK);
    s.tube(x0, h * 0.5, 0, x1, h * 0.5, 0, 0.03, BLACK);
    add(b, s, { metal: 0.3, rough: 0.45 });
  },

  // ---- decor ----------------------------------------------------------------------------------
  // Crash mat on a slow zone: black pad with a red ring (sits above the zone decal).
  chaseMat(b, w, d, h) {
    const s = new Bag(), t = 0.07;
    s.box(w, t, d, 0, 0, 0, 0x1b202c);
    s.box(w - 0.12, h - t, d - 0.12, 0, t, 0, 0x2a3142);
    const e = 0.3, y = h, k = 0.12;
    for (const sz of [-1, 1]) s.box(w - 2 * e, 0.006, k, 0, y, sz * (d / 2 - e), RED);
    for (const sx of [-1, 1]) s.box(k, 0.006, d - 2 * e + k, sx * (w / 2 - e), y, 0, RED);
    add(b, s, { rough: 0.8, metal: 0.02, offset: 4, cast: false });
  },

  // Polished grey floor with painted boundary, central-lane lines, spawn circle and sponsor decals.
  // Decal stack: floor 0.02 < fills 0.03 < lines 0.04, each with a stronger depth offset.
  chaseCourt(b, w, d) {
    const tex = floorTexture();
    tex.repeat.set(w / 8, d / 8);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.3, metalness: 0.12, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = 0.02; floor.receiveShadow = true;
    b.g.add(floor);
    const line = (lw, ld, x, z, c, y = 0.04, off = 4) => b.box(lw, 0.01, ld, x, y - 0.005, z, c, { cast: false, offset: off, rough: 0.4 });
    const disc = (inner, outer, y, c, off) => {
      const m = new THREE.Mesh(inner > 0 ? new THREE.RingGeometry(inner, outer, 64) : new THREE.CircleGeometry(outer, 64),
        new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -off, polygonOffsetUnits: -off }));
      m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true;
      b.g.add(m);
    };
    const e = w / 2 - 0.8;
    for (const s of [-1, 1]) { line(w - 1.6, 0.2, 0, s * e, WHITE); line(0.2, d - 1.6, s * e, 0, WHITE); }
    for (const s of [-1, 1]) line(0.14, d - 2.4, s * 5.6, 0, RED);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) line(0.14, 0.6, sx * 5.6, sz * (e - 0.3), RED);
    disc(0, 3, 0.03, 0x1b1f27, 2.5);
    disc(2.85, 3, 0.04, RED, 4);
    disc(0, 0.5, 0.04, WHITE, 4);
    const logo = canvasTexture(1024, 160, (c, W, H) => {
      c.clearRect(0, 0, W, H);
      c.fillStyle = '#f2f3f6'; c.font = '900 110px "Arial Black", Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(BRAND, W / 2, H / 2);
      c.fillStyle = '#d8322c'; c.fillRect(W * 0.04, H - 12, W * 0.92, 8);
    });
    if (logo) {
      for (const s of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(12, 1.875),
          new THREE.MeshBasicMaterial({ map: logo, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
        m.rotation.set(-Math.PI / 2, 0, s > 0 ? Math.PI : 0);
        m.position.set(0, 0.035, s * 15);
        b.g.add(m);
      }
    }
  },

  // Tube frame around a deck: corner and span posts, rails, silver clamps, foot plates, a red inner edge stripe.
  // Solid decks get a lattice skirt; raised bridges (bottom > 0) get legs with X braces.
  chaseFrame(b, w, d, h) {
    const top = b.prop.top ?? h, bot = b.prop.bottom ?? 0, o = 0.07, r = 0.035;
    const hw = w / 2 + o, hd = d / 2 + o, s = new Bag(), strip = new Bag();
    const span = (len) => Math.max(1, Math.ceil(len / 3.5));
    const xs = Array.from({ length: span(w) + 1 }, (_, i) => -hw + (2 * hw * i) / span(w));
    const zs = Array.from({ length: span(d) + 1 }, (_, i) => -hd + (2 * hd * i) / span(d));
    const sideTop = bot > 0 ? bot - 0.08 : top - 0.09;
    const levels = bot > 0 ? [sideTop, 0.12] : top > 0.9 ? [sideTop, sideTop / 2] : [sideTop];
    const posts = [];
    for (const x of xs) for (const z of [-hd, hd]) posts.push([x, z]);
    for (const z of zs) for (const x of [-hw, hw]) if (!posts.some(([px, pz]) => px === x && pz === z)) posts.push([x, z]);
    const isCorner = (x, z) => Math.abs(x) === hw && Math.abs(z) === hd;
    for (const [x, z] of posts) {
      if (bot > 0 && !isCorner(x, z) && Math.abs(x) !== hw && Math.abs(z) !== hd) continue;
      s.tube(x, 0, z, x, bot > 0 ? bot : top - 0.04, z, r + 0.01, STEEL);
      s.box(0.22, 0.03, 0.22, x, 0, z, BLACK);
      for (const y of levels) s.box(0.13, 0.13, 0.13, x, y - 0.065, z, SILVER);
    }
    for (const y of levels) {
      for (const z of [-hd, hd]) s.tube(-hw, y, z, hw, y, z, r, STEEL);
      for (const x of [-hw, hw]) s.tube(x, y, -hd, x, y, hd, r, STEEL);
    }
    if (bot > 0) {
      const pts = (axis, side) => (axis === 'x' ? xs : zs).map((v) => (axis === 'x' ? [v, side] : [side, v]));
      for (const [axis, sides] of [['x', [-hd, hd]], ['z', [-hw, hw]]]) for (const side of sides) {
        const p = pts(axis, side);
        for (let i = 0; i < p.length - 1; i++) {
          const [ax, az] = p[i], [bx, bz] = p[i + 1], up = i % 2 === 0;
          s.tube(ax, up ? 0.12 : sideTop, az, bx, up ? sideTop : 0.12, bz, 0.025, STEEL);
        }
      }
    }
    add(b, s, { metal: 0.45, rough: 0.4 });
    // red stripe inset from the deck edge, on the top surface
    const iw = w / 2 - 0.18, id = d / 2 - 0.18, k = 0.1, y = top + 0.006;
    for (const sz of [-1, 1]) strip.box(iw * 2 + k, 0.012, k, 0, y, sz * id, RED);
    for (const sx of [-1, 1]) strip.box(k, 0.012, id * 2 - k, sx * iw, y, 0, RED);
    add(b, strip, { rough: 0.5, metal: 0.04, offset: 3, cast: false });
  },

  // Tube handrails alongside a staircase or ramp (outside its footprint, so they never collide).
  chaseHand(b, w, d, h) {
    const { dir = '+x', from = 0, to = h } = b.prop;
    const [dx, dz] = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] }[dir];
    const len = dx ? w : d, wide = dx ? d : w, s = new Bag(), r = 0.035;
    const at = (a, l, y) => [dx * a - dz * l, y, dz * a + dx * l];
    const yAt = (a) => from + (to - from) * ((a + len / 2) / len);
    const n = Math.max(2, Math.round(len / 1.6) + 1), lat = wide / 2 + 0.08;
    for (const side of [-1, 1]) {
      const l = side * lat;
      for (const rail of [0.92, 0.46]) {
        const p = at(-len / 2, l, yAt(-len / 2) + rail), q = at(len / 2, l, yAt(len / 2) + rail);
        s.tube(...p, ...q, r, STEEL);
      }
      for (let i = 0; i < n; i++) {
        const a = -len / 2 + 0.06 + (len - 0.12) * i / (n - 1), top = yAt(a) + 0.92;
        const [x, , z] = at(a, l, 0);
        s.tube(x, 0, z, x, top, z, r + 0.008, STEEL);
        s.box(0.12, 0.12, 0.12, x, top - 0.06, z, SILVER);
        s.box(0.2, 0.03, 0.2, x, 0, z, BLACK);
      }
    }
    add(b, s, { metal: 0.45, rough: 0.4 });
  },

  // Dark spectator balcony: tiered risers, a railed front wall and a seated low-poly crowd with subtle bobbing.
  // Faces local +z (towards the court); rot places it on the other sides.
  chaseStands(b, w, d, h) {
    const rows = 5, rd = d / rows, st = new Bag(), rail = new Bag();
    for (let i = 0; i < rows; i++) {
      const top = ((i + 1) * h) / rows, z = d / 2 - rd * (i + 0.5);
      st.box(w, top, rd, 0, 0, z, 0x10131a);
      st.box(w - 0.2, 0.05, rd - 0.1, 0, top, z, 0x1f2430);
      st.box(w - 0.4, 0.55, 0.1, 0, top, z - rd / 2 + 0.12, 0x1a1f2a);
      st.box(w + 0.03, 0.12, rd + 0.03, 0, top - 0.28, z, i % 2 ? 0x2a0f10 : 0x161a22);
    }
    const front = d / 2 + 0.05;
    st.box(w, 1.05, 0.14, 0, 0, front, 0x0a0c11);
    st.box(w + 0.04, 0.04, 0.2, 0, 1.05, front, 0x30343d);
    st.box(w - 0.5, 0.05, 0.04, 0, 0.62, front + 0.09, RED);
    for (let x = -w / 2 + 1; x <= w / 2 - 0.5; x += 2) {
      rail.tube(x, 1.05, front, x, 1.5, front, 0.03, STEEL);
      rail.box(0.1, 0.1, 0.1, x, 1.05, front, SILVER);
    }
    rail.tube(-w / 2 + 0.4, 1.5, front, w / 2 - 0.4, 1.5, front, 0.03, STEEL);
    rail.tube(-w / 2 + 0.4, 1.28, front, w / 2 - 0.4, 1.28, front, 0.025, STEEL);
    const shirts = [0x232a3a, 0x3a1f23, 0x2d3038, 0x454a58, 0x1b2333, 0x5a2a2c], skins = [0x6a5042, 0x8a6650, 0x4a372e, 0x9b7a62];
    const groups = [new Bag(), new Bag(), new Bag()];
    for (let i = 0; i < rows; i++) {
      const top = ((i + 1) * h) / rows, z = d / 2 - rd * (i + 0.5) + 0.05;
      for (let k = 0; k < Math.floor((w - 1) / 1.05); k++) {
        if (hash(i, k, 11) < 0.3) continue;
        const x = -w / 2 + 0.9 + k * 1.05 + (hash(k, i, 9) - 0.5) * 0.2, g = groups[(k + i) % 3];
        const sc = 0.92 + hash(i, k, 6) * 0.2, shirt = shirts[Math.floor(hash(i, k, 5) * shirts.length)];
        g.box(0.4 * sc, 0.5 * sc, 0.28, x, top + 0.28, z - 0.14, shirt);
        g.box(0.34 * sc, 0.14, 0.4, x, top + 0.3, z + 0.1, 0x14171d);
        g.sph(0.15 * sc, x, top + 0.98 * sc, z, skins[Math.floor(hash(k, i, 3) * skins.length)]);
      }
    }
    const fadeMats = [];
    const struct = st.mesh({ rough: 0.8, metal: 0.05, fade: true }), railM = rail.mesh({ metal: 0.45, rough: 0.4, fade: true });
    b.g.add(struct, railM);
    fadeMats.push(struct.material, railM.material);
    const crowd = groups.map((g) => {
      const m = g.mesh({ rough: 0.9, metal: 0, fade: true, cast: false });
      b.g.add(m); fadeMats.push(m.material);
      return m;
    });
    b.anims.push((t) => crowd.forEach((m, i) => { m.position.y = 0.035 * Math.max(0, Math.sin(t * 2.3 + i * 2.1)); }));
    // The wall-fade system needs bounds / height / materials on the group buildProp returns.
    const rot = (((b.prop.rot ?? 0) % 360) + 360) % 360, swap = rot === 90 || rot === 270;
    const bw = (swap ? d : w) / 2, bd = (swap ? w : d) / 2, p = b.prop;
    const info = { bounds: { minX: p.x - bw, maxX: p.x + bw, minZ: p.z - bd, maxZ: p.z + bd }, h, fadeMats };
    b.g.addEventListener('added', (e) => { if (e.target.parent) Object.assign(e.target.parent.userData, info); });
  },

  // Scrolling LED ribbon board on the inside face of a perimeter wall (faces local +z).
  chaseLed(b, w, d, h) {
    const y0 = b.prop.lift ?? 0.55;
    b.box(w, h + 0.1, d, 0, y0 - 0.05, 0, BLACK, { cast: false, rough: 0.5 });
    const tex = canvasTexture(1024, 64, (c, W, H) => {
      c.fillStyle = '#0b0d12'; c.fillRect(0, 0, W, H);
      c.font = '900 40px "Arial Black", Impact, sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'center';
      for (let i = 0; i < 2; i++) {
        const cx = W / 4 + i * W / 2;
        c.fillStyle = '#f2f3f6'; c.fillText(BRAND, cx, H / 2 + 2);
        c.fillStyle = '#d8322c'; c.fillText('\u25C6', cx + W / 4, H / 2 + 2);
      }
    });
    if (!tex) return;
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(w / 16, 1);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.2, h), new THREE.MeshBasicMaterial({ map: tex }));
    face.position.set(0, y0 + h / 2 - 0.05, d / 2 + 0.015);
    b.g.add(face);
    b.anims.push((t) => { tex.offset.x = -(t * 0.05) % 1; });
  },

  // Hanging LED scoreboard / video wall (faces local +z) with a scrolling ticker.
  chaseScreen(b, w, d, h) {
    const y0 = b.prop.lift ?? 7;
    b.box(w, h, d, 0, y0, 0, BLACK, { rough: 0.4 });
    b.box(w + 0.4, 0.3, d + 0.2, 0, y0 + h, 0, PAD);
    for (const s of [-1, 1]) b.cyl(0.05, 2.2, 0.05, s * (w / 2 - 0.8), y0 + h, 0, STEEL, { seg: 6, cast: false });
    const face = canvasTexture(1024, 320, (c, W, H) => {
      c.fillStyle = '#0a0c11'; c.fillRect(0, 0, W, H);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#f2f3f6'; c.font = '900 118px "Arial Black", Impact, sans-serif'; c.fillText(BRAND, W / 2, H * 0.34);
      c.fillStyle = '#d8322c'; c.fillRect(W * 0.08, H * 0.56, W * 0.84, 10);
      c.fillStyle = '#9aa1ad'; c.font = '700 54px "Arial Black", Impact, sans-serif'; c.fillText('CHASE TAG ARENA', W / 2, H * 0.78);
    });
    const ticker = canvasTexture(1024, 48, (c, W, H) => {
      c.fillStyle = '#d8322c'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#fff'; c.font = '800 30px "Arial Black", Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(`FREEZE  \u25C6  THAW  \u25C6  RUN  \u25C6  ${BRAND}  \u25C6`, W / 2, H / 2 + 1);
    });
    const tile = (tx, wid, hei, y) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(wid, hei), new THREE.MeshBasicMaterial(tx ? { map: tx } : { color: 0x2a3550 }));
      m.position.set(0, y, d / 2 + 0.02);
      b.g.add(m);
    };
    tile(face, w - 0.5, h - 1.0, y0 + 0.7 + (h - 1.0) / 2);
    tile(ticker, w - 0.5, 0.5, y0 + 0.45);
    if (ticker) {
      ticker.wrapS = THREE.RepeatWrapping;
      ticker.repeat.set(1, 1);
      b.anims.push((t) => { ticker.offset.x = -(t * 0.07) % 1; });
    }
  },

  // Truss lighting rig with spot cans and faint light shafts, hung outside the play area. Long axis = footprint's longer side.
  chaseTruss(b, w, d, h) {
    const alongX = w >= d, len = alongX ? w : d, s = new Bag(), lamp = new Bag(), beam = new Bag();
    const lensY = h - 0.45, top = 0.55;
    const P = (a, y, l = 0) => (alongX ? [a, y, l] : [l, y, a]);
    for (const l of [-0.3, 0.3]) for (const y of [h, h + top]) s.tube(...P(-len / 2, y, l), ...P(len / 2, y, l), 0.05, STEEL);
    for (let a = -len / 2 + 0.75, i = 0; a < len / 2 - 0.4; a += 1.5, i++) {
      s.tube(...P(a, h, -0.3), ...P(a + 0.75, h + top, 0.3), 0.025, STEEL);
      s.tube(...P(a + 0.75, h + top, 0.3), ...P(a + 1.5, h, -0.3), 0.025, STEEL);
    }
    for (let a = -len / 2 + 2; a < len / 2 - 1; a += 3.2) {
      const [x, , z] = P(a, 0);
      s.box(0.4, 0.4, 0.4, x, lensY, z, BLACK);
      lamp.box(0.3, 0.04, 0.3, x, lensY - 0.03, z, 0xfff6dc);
    }
    for (const sgn of [-1, 1]) {
      const [x, , z] = P(sgn * (len / 2 - 3), 0);
      s.tube(x, h + top, z, x, h + top + 3.5, z, 0.03, STEEL);
    }
    add(b, s, { metal: 0.5, rough: 0.4 });
    add(b, lamp, { basic: true, cast: false, recv: false });
    // faint volumetric cones aimed at the court
    const cone = new THREE.ConeGeometry(2.4, 11, 12, 1, true).translate(0, -5.5, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xcfe0ff, transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    for (let a = -len / 2 + 5; a < len / 2 - 4; a += 12.8) {
      const m = new THREE.Mesh(cone, mat);
      const [x, , z] = P(a, 0);
      m.position.set(x, lensY, z);
      m.rotation.set(alongX ? 0.3 : 0, 0, alongX ? 0 : -0.3);
      b.g.add(m);
    }
  },

  // Dark hall shell: tall walls with pilasters and a red neon band. No roof, so the top-down camera is never blocked.
  chaseHall(b, w, d, h) {
    const s = new Bag(), glow = new Bag(), half = w / 2;
    for (let k = 0; k < 4; k++) {
      const ry = (k * Math.PI) / 2;
      const put = (bw, bh, bd, x, y, z, c, tgt = s) => { const [px, pz] = turn(x, z, ry); tgt.box(bw, bh, bd, px, y, pz, c, ry); };
      put(w + 2, h, 1, 0, 0, -half - 0.5, 0x0d111b);
      for (let x = -half + 4; x < half - 2; x += 8) put(1.2, h, 0.5, x, 0, -half + 0.25, 0x151a27);
      put(w + 2, 0.5, 0.2, 0, 8.6, -half + 0.1, 0xff4a40, glow);
      put(w + 2, 0.3, 0.6, 0, h - 0.3, -half + 0.3, 0x1b2030);
    }
    add(b, s, { rough: 0.9, metal: 0.05, cast: false });
    add(b, glow, { basic: true, cast: false, recv: false });
  },
};

// Soft light-grey tile floor: 2 m tiles with faint grooves, repeating every 8 m.
let floorTex = null;
function floorTexture() {
  if (!floorTex) {
    const n = 64, data = new Uint8Array(n * n * 4);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const groove = i % 16 === 0 || j % 16 === 0 ? 0.9 : 1, tone = (0.97 + hash(i >> 4, j >> 4, 4) * 0.05) * groove, k = (j * n + i) * 4;
      data[k] = 205 * tone; data[k + 1] = 210 * tone; data[k + 2] = 219 * tone; data[k + 3] = 255;
    }
    floorTex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.magFilter = THREE.LinearFilter;
    floorTex.minFilter = THREE.LinearMipmapLinearFilter;
    floorTex.generateMipmaps = true;
    floorTex.colorSpace = THREE.SRGBColorSpace;
    floorTex.needsUpdate = true;
  }
  return floorTex.clone();
}

registerProps(WCT_TYPES, B);
