import * as THREE from 'three';
import { registerProps, tint, hash } from './props.js?v=render3';

// Ambient life and backdrops for Playground Park and the Gymnasium: sky dome, tree line and skyline beyond the walls,
// birds, butterflies, falling leaves, windsock, pond ducks, hall dust motes, light shafts, bouncing balls, exit signs.
// Everything is decor (no footprint) and either merged static meshes or a handful of animated ones.

const TYPES = {
  parkSky: { w: 4, d: 4, h: 4, cls: 'decor', decor: true },
  parkBackdrop: { w: 4, d: 4, h: 4, cls: 'decor', decor: true },
  parkAmbient: { w: 4, d: 4, h: 4, cls: 'decor', decor: true },
  pondLife: { w: 8.4, d: 5.2, h: 1, cls: 'decor', decor: true },
  gymAmbient: { w: 4, d: 4, h: 4, cls: 'decor', decor: true },
};

const basic = (color, o = {}) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: false, ...o });
const canvasTex = (w, h, draw) => {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return { t, c };
};

// Hemisphere shell that follows the camera: horizon colour matches the fog so distant props melt into it.
function skyDome(horizon, mid, top) {
  const g = new THREE.SphereGeometry(55, 24, 12);
  const p = g.attributes.position, col = [];
  const [a, m, z] = [horizon, mid, top].map((h) => new THREE.Color(h)), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const k = Math.max(0, p.getY(i) / 55);
    if (k < 0.25) c.copy(a).lerp(m, k / 0.25); else c.copy(m).lerp(z, Math.min(1, (k - 0.25) / 0.6));
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, depthTest: false }));
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  mesh.onBeforeRender = (r, s, cam) => mesh.position.copy(cam.position);
  return mesh;
}

// Flat low-poly cloud: a few squashed icospheres merged into one geometry.
function cloudGeometry() {
  const parts = [[0, 0, 0, 1.2], [1.3, -0.1, 0.3, 0.9], [-1.3, -0.15, -0.2, 0.85], [0.5, 0.35, -0.3, 0.8], [-0.4, 0.3, 0.3, 0.7]];
  const pos = [], nor = [];
  for (const [x, y, z, r] of parts) {
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.scale(1.4, 0.55, 1);
    g.translate(x, y, z);
    g.computeVertexNormals();
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

const B = {
  parkSky(b) {
    const dome = skyDome(0xa9cfe0, 0x8bbfe6, 0x5b9bd8);
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: 0.92, depthWrite: false, depthTest: false });
    const cg = cloudGeometry();
    const clouds = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + hash(i, 1) * 0.6, el = 0.32 + hash(i, 2) * 0.35, s = 2.2 + hash(i, 3) * 2.4;
      const m = new THREE.Mesh(cg, cloudMat);
      m.position.set(Math.cos(a) * 50 * Math.cos(el), Math.sin(el) * 50, Math.sin(a) * 50 * Math.cos(el));
      m.scale.setScalar(s);
      m.lookAt(0, 0, 0);
      m.renderOrder = -9;
      m.frustumCulled = false;
      clouds.add(m);
    }
    dome.add(clouds);
    b.g.add(dome);
    b.anims.push((t) => { clouds.rotation.y = t * 0.006; });
  },

  // Tall tree line just beyond the walls and a distant hazy city skyline.
  parkBackdrop(b) {
    const fog = new THREE.Color(0xa9cfe0);
    const trunk = tint(b.pal.wood, 0.6);
    const addTree = (x, z, s, k) => {
      const lean = (hash(k, 7) - 0.5) * 0.1;
      b.cyl(0.45 * s, 3.2 * s, 0.45 * s, x, 0, z, trunk, { seg: 6, cast: false, recv: false, rx: lean });
      const leaf = (f) => tint(b.pal.leaf, f * (0.8 + hash(k, 3) * 0.3));
      b.cone(2.6 * s, 5 * s, 2.6 * s, x, 2.6 * s, z, leaf(0.8), { seg: 7, cast: false, recv: false });
      b.cone(2.1 * s, 4.2 * s, 2.1 * s, x, 5.4 * s, z, leaf(0.95), { seg: 7, cast: false, recv: false });
      b.cone(1.4 * s, 3.2 * s, 1.4 * s, x, 8.0 * s, z, leaf(1.1), { seg: 7, cast: false, recv: false });
    };
    let k = 0;
    for (let u = -52; u <= 52; u += 5.2) {
      for (const [x, z, row] of [[u, -42, 0], [u, 42, 0], [-42, u, 0], [42, u, 0], [u + 2.4, -51, 1], [u + 2.4, 51, 1], [-51, u + 2.4, 1], [51, u + 2.4, 1]]) {
        k++;
        const s = 0.6 + hash(k, 1) * 0.4 + row * 0.25;
        addTree(x + (hash(k, 2) - 0.5) * 3, z + (hash(k, 4) - 0.5) * 3, s, k);
      }
    }
    // skyline: boxy towers on a ring, tinted toward the fog so they read as far away
    const tone = (f) => new THREE.Color(0x7d9bb4).lerp(fog, f).getHex();
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + hash(i, 1) * 0.1, r = 84 + hash(i, 2) * 10;
      const w = 6 + hash(i, 3) * 9, d = 6 + hash(i, 4) * 8, h = 10 + hash(i, 5) * 22 * (hash(i, 6) > 0.7 ? 1.4 : 1);
      const x = Math.cos(a) * r, z = Math.sin(a) * r, c = tone(0.5 + hash(i, 7) * 0.25);
      b.box(w, h, d, x, 0, z, c, { cast: false, recv: false, ry: -a });
      if (hash(i, 8) > 0.55) b.box(w * 0.5, h * 0.25, d * 0.5, x, h, z, tint(c, 0.92), { cast: false, recv: false, ry: -a });
      if (hash(i, 9) > 0.85) b.cyl(0.25, 9, 0.25, x, h, z, tint(c, 0.8), { seg: 4, cast: false, recv: false });
    }
  },

  parkAmbient(b) {
    const anims = [];
    const wingMat = (c) => basic(c, { fog: true });
    const wingGeo = new THREE.PlaneGeometry(0.2, 0.15).translate(0.1, 0, 0);
    // butterflies around the flower beds
    const bed = [[-13, 9.8, 0xf6a5c0], [8, 7, 0xffd24a], [29.5, 11.5, 0xffffff], [-12, 9.2, 0xa38cf0], [8.8, 7.5, 0xff8a5c], [28.8, 11, 0xffd24a]];
    bed.forEach(([cx, cz, c], i) => {
      const g = new THREE.Group(), m = wingMat(c);
      const l = new THREE.Mesh(wingGeo, m), r = new THREE.Mesh(wingGeo, m);
      r.rotation.y = Math.PI; r.scale.x = 1;
      g.add(l, r); b.g.add(g);
      const ph = hash(i, 3) * 6.28, sp = 0.5 + hash(i, 4) * 0.4;
      anims.push((t) => {
        const q = t * sp + ph;
        g.position.set(cx + Math.sin(q) * 1.6 + Math.sin(q * 2.3) * 0.4, 0.9 + Math.sin(q * 1.7) * 0.35, cz + Math.cos(q * 0.9) * 1.3);
        g.rotation.y = q + Math.PI / 2;
        const f = Math.sin(t * 16 + ph) * 0.9;
        l.rotation.z = f; r.rotation.z = -f;
      });
    });
    // birds circling high above, tiny V shapes
    const birdMat = basic(0x2e3440, { fog: true });
    const wing = new THREE.PlaneGeometry(0.7, 0.22).translate(0.35, 0, 0);
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group(), l = new THREE.Mesh(wing, birdMat), r = new THREE.Mesh(wing, birdMat);
      r.scale.x = -1;
      g.add(l, r); b.g.add(g);
      const R = 16 + hash(i, 1) * 12, H = 13 + hash(i, 2) * 5, sp = 0.18 + hash(i, 3) * 0.08, ph = hash(i, 4) * 6.28, cx = (hash(i, 5) - 0.5) * 20, cz = (hash(i, 6) - 0.5) * 20;
      anims.push((t) => {
        const q = t * sp + ph;
        g.position.set(cx + Math.cos(q) * R, H + Math.sin(q * 3) * 0.8, cz + Math.sin(q) * R);
        g.rotation.y = -q;
        l.rotation.z = r.rotation.z = 0;
        l.rotation.x = r.rotation.x = Math.PI / 2;
        const f = Math.sin(t * 5 + ph) * 0.5;
        l.rotation.z = f; r.rotation.z = -f;
      });
    }
    // falling leaves
    const leafMats = [0xe0a43a, 0xc7683a, 0x8fbf4a].map((c) => basic(c, { fog: true }));
    const leafGeo = new THREE.PlaneGeometry(0.16, 0.1);
    const trees = [[-22, 22], [24, -6], [-8, -26], [26, 24], [-27, -6], [9, 29]];
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(leafGeo, leafMats[i % 3]);
      b.g.add(m);
      const [tx, tz] = trees[i % trees.length], ph = hash(i, 9), sp = 0.07 + hash(i, 3) * 0.05;
      anims.push((t) => {
        const f = (t * sp + ph) % 1;
        m.position.set(tx + Math.sin(f * 11 + i) * 1.4 + f * 1.8, 4.2 * (1 - f) + 0.05, tz + Math.cos(f * 9 + i) * 1.2);
        m.rotation.set(f * 14 + i, f * 9, f * 5);
      });
    }
    // windsock on a pole
    const [wx, wz] = [30.4, -8.5];
    b.cyl(0.04, 3.4, 0.04, wx, 0, wz, 0xc9ced4, { seg: 6, metal: 0.5 });
    const sock = b.group(wx, 3.3, wz);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.28, 1.1, 8, 1, true).rotateZ(Math.PI / 2).translate(0.55, 0, 0), b.mat(0xf2733a, { side: true }));
    sock.add(cone);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.28, 8, 1, true).rotateZ(Math.PI / 2).translate(0.5, 0, 0), b.mat(0xffffff, { side: true }));
    sock.add(stripe);
    b.anims.push((t) => {
      for (const fn of anims) fn(t);
      sock.rotation.y = -2.2 + Math.sin(t * 0.4) * 0.25;
      sock.rotation.z = -0.35 + Math.sin(t * 1.9) * 0.12;
    });
  },

  // Ducks drifting on the pond (local origin = pond centre).
  pondLife(b, w, d) {
    const rx = w / 2 - 1.1, rz = d / 2 - 0.8;
    const ducks = [];
    for (let i = 0; i < 3; i++) {
      const g = b.group(0, 0.045, 0), body = i === 1 ? 0xf1ead8 : 0x8a6a46;
      b.sph(0.2, 0.12, 0.13, 0, 0.1, 0, body, { to: g, cast: false });
      b.sph(0.09, 0.09, 0.09, 0.2, 0.25, 0, i === 1 ? 0xf1ead8 : 0x2f6b4e, { to: g, cast: false });
      b.box(0.1, 0.03, 0.06, 0.3, 0.24, 0, 0xf2a93a, { to: g, cast: false });
      b.box(0.08, 0.1, 0.12, -0.2, 0.15, 0, tint(body, 0.85), { to: g, cast: false, rz: 0.4 });
      ducks.push({ g, ph: i * 2.1, sp: 0.07 + i * 0.015, k: 0.7 + i * 0.12, dir: i === 1 ? -1 : 1 });
    }
    b.anims.push((t) => {
      for (const o of ducks) {
        const q = t * o.sp * o.dir + o.ph;
        o.g.position.set(Math.cos(q) * rx * o.k, 0.045 + Math.sin(t * 1.6 + o.ph) * 0.008, Math.sin(q) * rz * o.k);
        o.g.rotation.y = -q + (o.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
        o.g.rotation.z = Math.sin(t * 1.3 + o.ph) * 0.05;
      }
    });
  },

  gymAmbient(b) {
    // dust motes floating in the light-rig beams
    const N = 90, pts = new Float32Array(N * 3), seed = [];
    const rigs = [[0, -37, 1], [0, 37, 1], [37, 0, 0], [-37, 0, 0]];
    for (let i = 0; i < N; i++) {
      const [rx, rz, alongX] = rigs[i % 4], u = (hash(i, 1) - 0.5) * 36;
      seed.push({ x: alongX ? u : rx + (hash(i, 2) - 0.5) * 3, z: alongX ? rz + (hash(i, 2) - 0.5) * 3 : u, y: 1 + hash(i, 3) * 7, ph: hash(i, 4) * 6.28, sp: 0.2 + hash(i, 5) * 0.3 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const dots = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xfff1cc, size: 0.14, transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true }));
    dots.frustumCulled = false;
    b.g.add(dots);
    // faint light shafts under the lamps
    const shaftMat = new THREE.MeshBasicMaterial({ color: 0xfff1cc, transparent: true, opacity: 0.045, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const shaft = new THREE.CylinderGeometry(0.5, 2.6, 8.4, 10, 1, true).translate(0, 4.2, 0);
    for (const [rx, rz, alongX] of rigs) for (let k = -2; k <= 2; k++) {
      const m = new THREE.Mesh(shaft, shaftMat);
      m.position.set(alongX ? k * 8 : rx * 0.85, 0, alongX ? rz * 0.85 : k * 8);
      m.renderOrder = 2;
      b.g.add(m);
    }
    // basketballs bouncing on the trampolines
    const balls = [[-4, -6, 0xe8742a], [4, 6.5, 0xf2c14e], [7.5, -6, 0xe8742a], [-7.5, 6.5, 0x2fa6a8]].map(([x, z, c], i) => {
      const m = b.sph(0.24, 0.24, 0.24, x, 0.3, z, c, { rough: 0.6, cast: true });
      b.cyl(0.245, 0.01, 0.245, 0, 0, 0, 0x1b1b1b, { seg: 12, to: m, cast: false }).scale.set(1.01, 0.04, 1.01);
      return { m, x, z, ph: i * 1.3 };
    });
    // exit signs above the stands
    const sign = canvasTex(128, 48, (c, W, H) => {
      c.fillStyle = '#0e7a43'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#e9ffe9'; c.font = 'bold 34px sans-serif'; c.textAlign = 'center'; c.fillText('EXIT', W / 2, 36);
    });
    const signMat = sign ? new THREE.MeshBasicMaterial({ map: sign.t, fog: false }) : basic(0x0e7a43);
    for (const [x, z, ry] of [[-44.2, -26, Math.PI / 2], [-44.2, 26, Math.PI / 2], [44.2, -26, -Math.PI / 2], [44.2, 26, -Math.PI / 2]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.6), signMat);
      m.position.set(x, 6.4, z); m.rotation.y = ry;
      b.g.add(m);
    }
    // LED scoreboard ticker: a second face drawn over the static one, redrawn once a second
    const led = canvasTex(512, 96, () => {});
    let last = -1;
    const draw = (sec) => {
      if (!led) return;
      const c = led.c.getContext('2d'), W = 512, H = 96;
      c.fillStyle = '#10151f'; c.fillRect(0, 0, W, H);
      const phase = sec % 6, txt = ['TAG  YOU ARE IT', 'FREEZE!  THAW  FRIENDS', 'GO  GO  GO'][Math.floor(sec / 6) % 3];
      c.fillStyle = phase < 3 || sec % 2 ? '#ffb347' : '#ff7a2f';
      c.font = 'bold 36px monospace'; c.textAlign = 'center';
      c.fillText(txt, W / 2, 66);
      c.fillStyle = 'rgba(0,0,0,0.25)';
      for (let y = 0; y < H; y += 4) c.fillRect(0, y, W, 1);
      led.t.needsUpdate = true;
    };
    if (led) {
      draw(0);
      for (const [z, ry, y] of [[-43.75, 0, 5.5], [43.75, Math.PI, 5.5]]) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(12, 1.1), new THREE.MeshBasicMaterial({ map: led.t, fog: false }));
        m.position.set(0, y, z); m.rotation.y = ry;
        b.g.add(m);
      }
    }
    b.anims.push((t) => {
      const p = geo.attributes.position;
      seed.forEach((s, i) => p.setXYZ(i, s.x + Math.sin(t * s.sp + s.ph) * 0.8, s.y + Math.sin(t * s.sp * 1.7 + s.ph) * 0.5, s.z + Math.cos(t * s.sp + s.ph) * 0.8));
      p.needsUpdate = true;
      for (const o of balls) {
        const f = Math.abs(Math.sin(t * 2.4 + o.ph));
        o.m.position.set(o.x, 0.3 + f * 1.8 + 0.3, o.z);
        o.m.rotation.x = t * 3 + o.ph;
        o.m.scale.set(0.24, 0.24 * (f < 0.06 ? 0.85 : 1), 0.24);
      }
      const sec = Math.floor(t);
      if (sec !== last) { last = sec; draw(sec); }
    });
  },
};

registerProps(TYPES, B);
