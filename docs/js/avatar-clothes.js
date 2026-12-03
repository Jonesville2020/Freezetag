import * as THREE from 'three';
import { findSkinnedMesh, attachToBone, registerTint } from './outfit.js?v=avatar7';

// Streetwear / athletic wardrobe. Garments are shells cut from the character's own skinned
// geometry (same skeleton, same weights), pushed outwards along smoothed normals so they follow
// every animation without clipping. Colour-blocking is exact: shells are split along planes /
// rectangles (clip) and every triangle gets a palette role, written to one vertex attribute,
// so a whole garment (panels, stripes, number prints, ribbing) is a single draw call.
// All lengths are in mesh units (bind-pose character, ~1.4 tall).

const cache = new WeakMap();   // source geometry -> prepared data + built garments
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0);

// Palette slots a vertex can use. +RIB adds fine ribbing to a slot.
const R = { main: 0, trim: 1, alt: 2, light: 3, dark: 4, metal: 5, shade: 6, skin: 7, ink: 8 };
const RIB = 10;

// ---------------------------------------------------------------- source data
function prepare(mesh) {
  const geo = mesh.geometry;
  let info = cache.get(geo);
  if (info) return info;
  const { position, normal, uv, skinIndex, skinWeight } = geo.attributes;
  const names = mesh.skeleton.bones.map((b) => b.name);
  const welded = new Map();
  const key = (i) => `${Math.round(position.getX(i) * 2e3)},${Math.round(position.getY(i) * 2e3)},${Math.round(position.getZ(i) * 2e3)}`;
  for (let i = 0; i < position.count; i++) {
    const k = key(i);
    const n = welded.get(k) ?? welded.set(k, new THREE.Vector3()).get(k);
    n.add(new THREE.Vector3().fromBufferAttribute(normal, i));
  }
  const verts = [];
  for (let i = 0; i < position.count; i++) {
    const si = [0, 1, 2, 3].map((k) => skinIndex.getComponent(i, k));
    const sw = [0, 1, 2, 3].map((k) => skinWeight.getComponent(i, k));
    let best = 0;
    for (let k = 1; k < 4; k++) if (sw[k] > sw[best]) best = k;
    verts.push({
      p: new THREE.Vector3().fromBufferAttribute(position, i),
      n: welded.get(key(i)).clone().normalize(),
      uv: [uv.getX(i), uv.getY(i)], si, sw, bone: names[si[best]],
      aw: si.reduce((acc, j, k) => acc + (/(Arm|Hand)$/.test(names[j]) ? sw[k] : 0), 0),
    });
  }
  const index = geo.index ? Array.from(geo.index.array) : verts.map((_, i) => i);
  const bones = {};
  mesh.skeleton.bones.forEach((b, i) => {
    bones[b.name] = new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert());
  });
  info = { verts, index, bones, names, built: new Map() };
  cache.set(geo, info);
  return info;
}

const regionTris = (info, tagOf) => {
  const tags = info.verts.map(tagOf);
  const tris = [];
  for (let i = 0; i < info.index.length; i += 3) {
    const t = [info.index[i], info.index[i + 1], info.index[i + 2]];
    if (t.some((k) => !tags[k])) continue;
    tris.push(t.map((k) => ({ ...info.verts[k], tag: tags[k] })));
  }
  return tris;
};

// ---------------------------------------------------------------- geometry ops
function mixSkin(a, b, t) {
  const acc = new Map();
  for (let k = 0; k < 4; k++) {
    acc.set(a.si[k], (acc.get(a.si[k]) ?? 0) + a.sw[k] * (1 - t));
    acc.set(b.si[k], (acc.get(b.si[k]) ?? 0) + b.sw[k] * t);
  }
  const top = [...acc].sort((x, y) => y[1] - x[1]).slice(0, 4);
  const sum = top.reduce((s, e) => s + e[1], 0) || 1;
  while (top.length < 4) top.push([0, 0]);
  return { si: top.map((e) => e[0]), sw: top.map((e) => e[1] / sum) };
}

function lerpVert(a, b, t, cut) {
  return {
    p: a.p.clone().lerp(b.p, t), n: a.n.clone().lerp(b.n, t).normalize(),
    uv: [lerp(a.uv[0], b.uv[0], t), lerp(a.uv[1], b.uv[1], t)],
    aw: lerp(a.aw, b.aw, t), ...(a.p0 && b.p0 ? { p0: a.p0.clone().lerp(b.p0, t) } : {}), ...mixSkin(a, b, t), bone: t < 0.5 ? a.bone : b.bone, tag: t < 0.5 ? a.tag : b.tag, cut,
  };
}

let cutCounter = 1;
// Splits triangles by f(v) >= 0 (keep) / < 0 (drop). New vertices carry a cut id; roles carry over.
function clip(tris, f) {
  const cut = cutCounter++;
  const keep = [], drop = [];
  const fan = (poly, out, role) => {
    for (let i = 1; i < poly.length - 1; i++) { const t = [poly[0], poly[i], poly[i + 1]]; t.role = role; out.push(t); }
  };
  for (const t of tris) {
    const fv = t.map(f);
    if (fv.every((x) => x >= 0)) { keep.push(t); continue; }
    if (fv.every((x) => x < 0)) { drop.push(t); continue; }
    const pk = [], pd = [];
    for (let i = 0; i < 3; i++) {
      const a = t[i], b = t[(i + 1) % 3], fa = fv[i], fb = fv[(i + 1) % 3];
      (fa >= 0 ? pk : pd).push(a);
      if ((fa >= 0) !== (fb >= 0)) {
        const c = lerpVert(a, b, fa / (fa - fb), cut);
        pk.push(c); pd.push(c);
      }
    }
    fan(pk, keep, t.role); fan(pd, drop, t.role);
  }
  return { keep, drop, cut };
}

function clipAll(tris, fns) {
  const cuts = [];
  for (const f of fns) { const r = clip(tris, f); tris = r.keep; cuts.push(r.cut); }
  return { tris, cuts };
}

function finish(tris, offset, move) {
  // Seam vertices are duplicated with different normals; pushing them apart tears shards, so coincident ones share one normal.
  const key = (v) => `${Math.round(v.p.x * 2e4)},${Math.round(v.p.y * 2e4)},${Math.round(v.p.z * 2e4)}`;
  const shared = new Map();
  for (const t of tris) for (const v of t) {
    const k = key(v);
    if (!shared.has(k)) shared.set(k, new THREE.Vector3());
    shared.get(k).add(v.n);
  }
  return tris.map((t) => {
    const out = t.map((v) => {
      const n = shared.get(key(v)).clone();
      const c = { ...v, p: v.p.clone(), p0: v.p.clone(), n: n.lengthSq() > 1e-8 ? n.normalize() : v.n.clone(), uv: [...v.uv] };
      c.p.addScaledVector(c.n, offset(v));
      move?.(c, v);
      return c;
    });
    out.role = t.role;
    return out;
  });
}

// Splits the longest edge of every triangle until all edges are <= maxEdge.
function subdivide(tris, maxEdge) {
  const out = [];
  const stack = [...tris];
  while (stack.length) {
    const t = stack.pop();
    let k = 0, best = 0;
    for (let i = 0; i < 3; i++) {
      const d = t[i].p.distanceTo(t[(i + 1) % 3].p);
      if (d > best) { best = d; k = i; }
    }
    if (best <= maxEdge) { out.push(t); continue; }
    const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3];
    const m = lerpVert(a, b, 0.5, 0);
    const t1 = [a, m, c], t2 = [m, b, c];
    t1.role = t2.role = t.role;
    stack.push(t1, t2);
  }
  return out;
}

// Closes the open edge left by clip(): a thin strip folded back towards the body.
function rim(tris, cuts, depth, role = R.main) {
  const out = [];
  const set = new Set(cuts);
  for (const t of tris) {
    const c = t.reduce((s, v) => s.add(v.p), new THREE.Vector3()).multiplyScalar(1 / 3);
    for (let i = 0; i < 3; i++) {
      const a = t[i], b = t[(i + 1) % 3];
      if (!a.cut || a.cut !== b.cut || !set.has(a.cut)) continue;
      const edge = b.p.clone().sub(a.p).normalize();
      const o = a.p.clone().add(b.p).multiplyScalar(0.5).sub(c);
      o.addScaledVector(edge, -o.dot(edge)).normalize();
      const mk = (v, inner) => ({
        p: inner ? v.p.clone().addScaledVector(v.n, -depth) : v.p.clone(), n: o.clone(),
        uv: [...v.uv], si: v.si, sw: v.sw,
      });
      const q = [mk(a, 0), mk(b, 0), mk(b, 1), mk(a, 1)];
      const nrm = q[1].p.clone().sub(q[0].p).cross(q[3].p.clone().sub(q[0].p));
      if (nrm.dot(o) < 0) q.reverse();
      const t1 = [q[0], q[1], q[2]], t2 = [q[0], q[2], q[3]];
      t1.role = t2.role = role;
      out.push(t1, t2);
    }
  }
  return out;
}

const setRole = (tris, role) => { for (const t of tris) t.role = role; return tris; };

// Applies colour rules in order: triangles fully inside f >= 0 take the role, edges are cut exactly.
function paint(tris, rules) {
  let rest = tris;
  const done = [];
  for (const r of rules) {
    // Paint boundaries use the unfitted surface so sleeve pulling never makes them ragged.
    const { keep, drop } = clip(rest, (v) => r.f(v.p0 ? { ...v, p: v.p0 } : v));
    done.push(...setRole(keep, r.role));
    rest = drop;
  }
  return [...done, ...rest];
}

// u wraps around `axis` so ribbing runs along the garment edge.
function cylinderUV(tris, origin, axis, ref, cols) {
  const ax = axis.clone().normalize();
  const e1 = ref.clone().addScaledVector(ax, -ref.dot(ax)).normalize();
  const e2 = ax.clone().cross(e1);
  for (const t of tris) {
    const us = t.map((v) => {
      const d = v.p.clone().sub(origin);
      return Math.atan2(d.dot(e2), d.dot(e1)) / (Math.PI * 2) * cols;
    });
    if (Math.max(...us) - Math.min(...us) > cols / 2) us.forEach((u, i) => { if (u < 0) us[i] += cols; });
    t.forEach((v, i) => { v.uv = [us[i], 0]; });
  }
}

function toGeometry(tris) {
  const n = tris.length * 3;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), role = new Float32Array(n);
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  let i = 0;
  for (const t of tris) for (const v of t) {
    pos.set([v.p.x, v.p.y, v.p.z], i * 3); nor.set([v.n.x, v.n.y, v.n.z], i * 3);
    uv.set(v.uv, i * 2); si.set(v.si, i * 4); sw.set(v.sw, i * 4); role[i] = t.role ?? 0;
    i++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setAttribute('aRole', new THREE.BufferAttribute(role, 1));
  g.computeBoundingSphere();
  return g;
}

// Surface sampling: project (a, b) along `axis` ('z' front-most, 'x' outermost on `side`).
function surfacePoint(tris, axis, a, b, side = 1) {
  const [i, j, k] = axis === 'z' ? ['x', 'y', 'z'] : ['y', 'z', 'x'];
  let best = null;
  for (const t of tris) {
    const [p0, p1, p2] = t.map((v) => v.p);
    const d = (p1[i] - p0[i]) * (p2[j] - p0[j]) - (p2[i] - p0[i]) * (p1[j] - p0[j]);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((a - p0[i]) * (p2[j] - p0[j]) - (p2[i] - p0[i]) * (b - p0[j])) / d;
    const v = ((p1[i] - p0[i]) * (b - p0[j]) - (a - p0[i]) * (p1[j] - p0[j])) / d;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const c = p0[k] + u * (p1[k] - p0[k]) + v * (p2[k] - p0[k]);
    if (c * side <= 0 || (best && c * side <= best.c * side)) continue;
    const n = t[0].n.clone().multiplyScalar(1 - u - v).addScaledVector(t[1].n, u).addScaledVector(t[2].n, v).normalize();
    best = { c, n };
  }
  if (!best) return null;
  const p = new THREE.Vector3();
  p[i] = a; p[j] = b; p[k] = best.c;
  return { p, n: best.n };
}

// Flat ribbon lying on a surface (zippers, drawstrings), skinned like the nearest body vertex.
function ribbon(info, pts, wdir, width, lift, role) {
  const tris = [];
  const mk = (pt, s) => {
    const p = pt.p.clone().addScaledVector(wdir, s * width / 2).addScaledVector(pt.n, lift);
    let near = info.verts[0], bd = Infinity;
    for (const v of info.verts) { const d = v.p.distanceToSquared(pt.p); if (d < bd) { bd = d; near = v; } }
    return { p, n: pt.n.clone(), uv: [s > 0 ? 1 : 0, 0], si: near.si, sw: near.sw };
  };
  const rows = pts.map((pt) => [mk(pt, -1), mk(pt, 1)]);
  for (let i = 0; i + 1 < rows.length; i++) {
    const [l0, r0] = rows[i], [l1, r1] = rows[i + 1];
    for (const t of [[l0, r0, l1], [r0, r1, l1]]) {
      const nrm = t[1].p.clone().sub(t[0].p).cross(t[2].p.clone().sub(t[0].p));
      if (nrm.dot(pts[i].n) < 0) t.reverse();
      t.role = role;
      tris.push(t);
    }
  }
  return tris;
}

// A raised patch (pocket, badge): the part of `tris` inside f, lifted off the surface with a closed edge.
function patch(tris, f, lift, role, depth = 0.008) {
  const { keep, cut } = clip(tris, f);
  const raised = finish(keep, () => lift);
  setRole(raised, role);
  return [...raised, ...rim(raised, [cut], depth, role)];
}

// ---------------------------------------------------------------- colour helpers
const INK = new THREE.Color('#1c2130'), CREAM = new THREE.Color('#f3f0e8'), STEEL = new THREE.Color('#c9ced6');
const lumOf = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const hsl = new THREE.Color();

// Second tone of a colour: lighter for dark colours, deeper for light ones, hue kept.
function toneOf(c) {
  c.getHSL(hsl);
  const out = new THREE.Color();
  if (hsl.l > 0.52) out.setHSL(hsl.h, Math.min(1, hsl.s * 1.05), hsl.l * 0.62);
  else out.setHSL(hsl.h, hsl.s * 0.9, Math.min(0.82, hsl.l + 0.3));
  return out;
}

// Accent that always reads against `base`.
function trimFor(accent, base) {
  const d = Math.abs(lumOf(accent) - lumOf(base));
  const hue = (c) => { c.getHSL(hsl); return [hsl.h, hsl.s]; };
  const [ha, sa] = hue(accent), [hb, sb] = hue(base);
  const close = Math.min(Math.abs(ha - hb), 1 - Math.abs(ha - hb)) < 0.06 && sa > 0.2 && sb > 0.2;
  if (d < 0.1 || (close && d < 0.2)) return (lumOf(base) > 0.3 ? INK : CREAM).clone();
  return accent.clone();
}

function makePalette(avatar, group) {
  const look = avatar.look;
  const main = new THREE.Color(group === 'top' ? look.shirt : group === 'shoe' ? look.shoe : look.pants);
  const accent = new THREE.Color(look.accent);
  const pal = [
    main, trimFor(accent, main), toneOf(main), CREAM.clone(), INK.clone(), STEEL.clone(),
    main.clone().multiplyScalar(0.84), new THREE.Color(look.skin), (lumOf(main) > 0.32 ? INK : CREAM).clone(),
  ];
  if (group === 'top') {
    // Seekers: the shirt becomes red, its second tone a deep red, accents cream (see outfit.js).
    registerTint(avatar, 'shirt', pal[R.main]);
    registerTint(avatar, 'trim', pal[R.trim]);
    registerTint(avatar, 'shirt', pal[R.alt], 0.58);
    registerTint(avatar, 'shirt', pal[R.shade], 0.86);
    registerTint(avatar, 'ink', pal[R.ink]);
  }
  return pal;
}

function makeMaterial(avatar, group, pal, double) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0, side: double ? THREE.DoubleSide : THREE.FrontSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uPal = { value: pal };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aRole;\nvarying float vRole;\nvarying float vRibU;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRole = aRole; vRibU = uv.x;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vRole;\nvarying float vRibU;\nuniform vec3 uPal[9];')
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  int code = int(vRole + 0.5);
  int rib = code / 10;
  int slot = code - rib * 10;
  vec3 c = uPal[slot];
  if (rib == 1) c *= 0.9 + 0.1 * sin(vRibU * 6.2831853 * 1.0);
  diffuseColor.rgb = c;
}`);
  };
  m.customProgramCacheKey = () => 'garment-v2';
  return m;
}

function skinnedMesh(source, geometry, material) {
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.position.copy(source.position); mesh.quaternion.copy(source.quaternion); mesh.scale.copy(source.scale);
  mesh.bind(source.skeleton, source.bindMatrix);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.userData.shared = true;   // geometry is cached across avatars; materials are per avatar
  source.parent.add(mesh);
  return mesh;
}

// ---------------------------------------------------------------- region tests / patterns
const rect = (cx, cy, w, h, face) => (v) => Math.min(w / 2 - Math.abs(v.p.x - cx), h / 2 - Math.abs(v.p.y - cy), face * (v.p.z + 0.045) - 0.02);
const band = (lo, hi, fn) => (v) => Math.min(fn(v) - lo, hi - fn(v));

const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
// Seven-segment number print; sx is the screen-space centre so it reads left to right for a viewer facing that side.
function numberRules(text, sx, cy, h, face, role) {
  const w = h * 0.56, t = h * 0.2, gap = w * 0.4, rules = [];
  const total = text.length * w + (text.length - 1) * gap;
  [...text].forEach((ch, i) => {
    const c0 = sx - total / 2 + w / 2 + i * (w + gap);
    const seg = {
      a: [0, h / 2 - t / 2, w, t], d: [0, -h / 2 + t / 2, w, t], g: [0, 0, w, t],
      f: [-w / 2 + t / 2, h / 4, t, h / 2], b: [w / 2 - t / 2, h / 4, t, h / 2],
      e: [-w / 2 + t / 2, -h / 4, t, h / 2], c: [w / 2 - t / 2, -h / 4, t, h / 2],
    };
    for (const k of SEG[ch]) {
      const [ox, oy, sw, sh] = seg[k];
      const x = face > 0 ? -(c0 + ox) : c0 + ox;
      rules.push({ f: rect(x, cy + oy, sw, sh, face), role });
    }
  });
  return rules;
}

const numberFor = (look) => {
  let h = 7;
  for (const ch of `${look.preset}${look.skin}${look.hair}`) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return String(1 + (h % 98));
};

// ---------------------------------------------------------------- tops
const TORSO_BONES = new Set(['Hips', 'Spine', 'Spine01', 'Spine02', 'neck']);
const ARM_PARTS = ['Shoulder', 'Arm', 'ForeArm', 'Hand'];
const upperTag = (v) => {
  if (TORSO_BONES.has(v.bone)) return 'torso';
  if (/^(Left|Right)UpLeg$/.test(v.bone) && v.p.y > 0.62) return 'torso';
  for (const side of ['Left', 'Right']) if (ARM_PARTS.some((a) => v.bone === side + a)) return side;
  return null;
};

function armFrame(info, side) {
  const a = info.bones[`${side}Arm`], e = info.bones[`${side}ForeArm`], h = info.bones[`${side}Hand`];
  const axis = h.clone().sub(e).normalize();
  return { origin: a, elbow: e, hand: h, axis, length: h.distanceTo(e), upper: e.clone().sub(a).normalize() };
}

// Sleeve radius around the arm line by arm parameter s (0 shoulder .. 1 wrist); smooths over the baked sleeve step.
const ARM_RADIUS = [[0, 0.055], [0.12, 0.062], [0.25, 0.058], [0.4, 0.045], [0.5, 0.038], [0.65, 0.033], [0.8, 0.028], [1, 0.026]];
const profile = (table) => (s) => {
  if (s <= 0) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    if (s <= table[i][0]) return lerp(table[i - 1][1], table[i][1], (s - table[i - 1][0]) / (table[i][0] - table[i - 1][0]));
  }
  return table.at(-1)[1];
};
const armRadius = profile(ARM_RADIUS);
// Bare arm under a sleeveless top: a smooth deltoid-to-forearm taper that hides the baked sleeve.
const bareArmRadius = profile([[0, 0.05], [0.12, 0.058], [0.25, 0.056], [0.33, 0.052], [0.38, 0.048], [0.5, 0.036], [0.6, 0.034], [0.75, 0.031], [1, 0.026]]);
const _d = new THREE.Vector3();
// Distance from the arm centre line (upper arm, then forearm).
function armDist(f, p) {
  const L1 = f.elbow.distanceTo(f.origin);
  let t = _d.copy(p).sub(f.origin).dot(f.upper), base = f.origin, axis = f.upper;
  if (t >= L1) { base = f.elbow; axis = f.axis; t = _d.copy(p).sub(f.elbow).dot(f.axis); }
  return p.clone().sub(base).addScaledVector(axis, -t).length();
}
function armTube(c, v, f, extra, radius = armRadius, bodyExtra = extra) {
  const L1 = f.elbow.distanceTo(f.origin), L2 = f.length;
  let t = _d.copy(v.p).sub(f.origin).dot(f.upper);
  let s, base, axis;
  if (t < L1) { base = f.origin; axis = f.upper; s = t / (L1 + L2); } else {
    base = f.elbow; axis = f.axis; t = _d.copy(v.p).sub(f.elbow).dot(f.axis); s = (L1 + t) / (L1 + L2);
  }
  const centre = base.clone().addScaledVector(axis, t);
  const dir = v.p.clone().sub(centre);
  dir.addScaledVector(axis, -dir.dot(axis));
  if (dir.lengthSq() < 1e-8) return;
  const dist = dir.length();
  dir.normalize();
  // Chest verts that merely carry arm weights sit far from the arm line and keep their own surface;
  // the armpit side of the sleeve likewise relaxes towards the skin normal instead of cutting into the ribcage shell.
  const prox = 1 - smooth(radius(s) * 1.15, radius(s) * 1.5, dist);
  const inner = clamp01(-dir.x * Math.sign(f.origin.x) * 1.4);
  const w = prox * smooth(0.03, 0.16, s) * (1 - inner * (1 - smooth(0.2, 0.34, s)));
  const target = centre.addScaledVector(dir, radius(s) + extra);
  c.p.copy(v.p).addScaledVector(v.n, bodyExtra).lerp(target, w);
  c.n.lerp(dir, w).normalize();
}

const raglan = (v) => Math.abs(v.p.x) - (0.04 + (1.065 - v.p.y) * 0.58);
const stripesY = (y0, period, count, role, fill = 0.5) => Array.from({ length: count }, (_, i) => ({
  f: band(y0 + i * period, y0 + i * period + period * fill, (v) => v.p.y), role,
}));

// Style table. sleeve: 'short' | 'long'; bands: ribbed hem / collar / cuffs (role + pattern).
const TOPS = {
  tee: { sleeve: 'short', len: 0.15, hem: 0.69, neck: 'crew', dip: 0.028, off: 0.011, hemOff: 0.0175, neckOff: 0.007, cuffOff: 0.009,
    hemBand: 0.015, neckBand: 0.016, cuffBand: 0.024, hemRole: R.main, neckRole: R.trim, cuffRole: R.alt, fine: 0.0065,
    paint: ({ ctx, look }) => [
      { f: (v) => Math.min(ctx.sleeveX(v), ctx.isArm(v) ? ctx.sd(v) - 0.04 : 1), role: R.alt },
      ...numberRules(numberFor(look), -0.052, 0.955, 0.07, 1, R.ink),
    ] },
  striped: { sleeve: 'short', len: 0.15, hem: 0.69, neck: 'crew', dip: 0.02, off: 0.011, hemOff: 0.0175, neckOff: 0.007, cuffOff: 0.009,
    hemBand: 0.03, neckBand: 0.02, cuffBand: 0.03, hemRole: R.alt, neckRole: R.light, cuffRole: R.light,
    paint: () => stripesY(0.745, 0.075, 5, R.trim, 0.5) },
  jersey: { sleeve: 'short', len: 0.17, hem: 0.69, neck: 'v', dip: 0.09, vw: 0.07, off: 0.013, hemOff: 0.0175, neckOff: 0.007, cuffOff: 0.011,
    hemBand: 0.02, neckBand: 0.016, cuffBand: 0.03, hemRole: R.trim, neckRole: R.trim, cuffRole: R.trim, fine: 0.0065,
    paint: ({ look, ctx }) => [
      { f: (v) => Math.min(Math.abs(v.p.x) - 0.095, 0.145 - Math.abs(v.p.x), v.p.y - 0.72, 1.0 - v.p.y), role: R.alt },
      { f: (v) => Math.min(ctx.sleeveX(v), ctx.isArm(v) ? ctx.sd(v) - 0.044 : 1), role: R.light },
      ...numberRules(numberFor(look), 0, 0.885, 0.125, 1, R.trim),
      ...numberRules(numberFor(look), 0, 0.89, 0.17, -1, R.trim),
    ] },
  sweater: { sleeve: 'long', wrist: 0.9, hem: 0.69, neck: 'crew', dip: 0.015, off: 0.015, hemOff: 0.0175, neckOff: 0.011, cuffOff: 0.01,
    hemBand: 0.04, neckBand: 0.03, cuffBand: 0.04, hemRole: R.alt + RIB, neckRole: R.alt + RIB, cuffRole: R.alt + RIB,
    paint: () => [
      { f: band(0.935, 0.95, (v) => v.p.y), role: R.light }, { f: band(0.905, 0.925, (v) => v.p.y), role: R.trim },
      { f: band(0.955, 1.06, (v) => v.p.y), role: R.shade },
    ] },
  hoodie: { sleeve: 'long', wrist: 0.9, hem: 0.69, neck: 'hood', dip: 0, off: 0.019, hemOff: 0.0175, neckOff: 0.012, cuffOff: 0.01,
    hemBand: 0.04, neckBand: 0.02, cuffBand: 0.04, hemRole: R.alt + RIB, neckRole: R.alt, cuffRole: R.alt + RIB,
    pocket: true, hood: true, cords: true,
    paint: ({ ctx }) => [
      { f: (v) => (ctx.isTorso(v) ? Math.min(0.82 - v.p.y, v.p.y - 0.7, v.p.z + 0.04) : -1), role: R.shade },
    ] },
  jacket: { sleeve: 'long', wrist: 0.9, hem: 0.69, neck: 'collar', dip: 0, off: 0.02, hemOff: 0.0175, neckOff: 0.012, cuffOff: 0.01,
    hemBand: 0.045, neckBand: 0.02, cuffBand: 0.045, hemRole: R.alt + RIB, neckRole: R.alt + RIB, cuffRole: R.alt + RIB,
    zip: true, collar: true,
    paint: ({ ctx }) => [
      { f: (v) => (ctx.isTorso(v) ? band(0.745, 0.757, (u) => u.p.y)(v) : ctx.sd(v) - 0.045 - 0.0 > 0 && ctx.sd(v) < 0.045 + 0.012 ? 1 : -1), role: R.trim },
      { f: (v) => (ctx.isTorso(v) ? band(0.757, 0.764, (u) => u.p.y)(v) : -1), role: R.light },
      { f: (v) => (ctx.isArm(v) ? Math.min(0.13 - ctx.sd(v) * 0 - Math.abs(v.p.z + 0.045), ctx.up(v) - 0.07, 0.17 - ctx.up(v)) : -1), role: R.light },
    ] },
  varsity: { sleeve: 'long', wrist: 0.9, hem: 0.69, neck: 'collar', dip: 0, off: 0.019, hemOff: 0.0175, neckOff: 0.012, cuffOff: 0.01,
    hemBand: 0.04, neckBand: 0.022, cuffBand: 0.042, hemRole: R.trim + RIB, neckRole: R.trim + RIB, cuffRole: R.trim + RIB,
    zip: 'snaps', collar: true, fine: 0.0065,
    paint: ({ ctx, look }) => [
      { f: (v) => (ctx.isTorso(v) ? band(0.742, 0.754, (u) => u.p.y)(v) : -1), role: R.light },
      { f: (v) => (ctx.isArm(v) && ctx.sd(v) > 0.042 && ctx.sd(v) < 0.056 ? 1 : -1), role: R.light },
      { f: rect(-0.065, 0.945, 0.07, 0.08, 1), role: R.trim },
      { f: (v) => ctx.sleeveX(v), role: R.alt },
      ...numberRules(numberFor(look).slice(-1), -0.065, 0.945, 0.05, 1, R.ink),
    ] },
  crop: { sleeve: 'short', len: 0.14, hem: 0.86, neck: 'crew', dip: 0.02, off: 0.008, hemOff: 0.007, neckOff: 0.006, cuffOff: 0.007,
    hemBand: 0.022, neckBand: 0.016, cuffBand: 0.022, hemRole: R.trim + RIB, neckRole: R.trim, cuffRole: R.trim, belly: true, fine: 0.0065,
    paint: ({ ctx }) => [
      { f: (v) => (ctx.isTorso(v) ? band(0.9, 0.915, (u) => u.p.y)(v) : -1), role: R.light },
      { f: (v) => Math.min(ctx.sleeveX(v), ctx.isArm(v) ? ctx.sd(v) - 0.032 : 1), role: R.alt },
    ] },
};

const GRAPHIC = new Set(['tee', 'jersey', 'varsity']);

function topPieces(info, style, look) {
  const S = TOPS[style];
  const frames = { Left: armFrame(info, 'Left'), Right: armFrame(info, 'Right') };
  const isTorso = (v) => v.tag === 'torso';
  const isArm = (v) => v.tag === 'Left' || v.tag === 'Right';
  const wristDist = (v) => {
    const f = frames[v.tag];
    return f.elbow.clone().addScaledVector(f.axis, f.length * S.wrist).sub(v.p).dot(f.axis);
  };
  const up = (v) => { const f = frames[v.tag]; return v.p.clone().sub(f.origin).dot(f.upper); };
  const sd = (v) => (!isArm(v) ? 1 : S.sleeve === 'short' ? S.len - up(v) : wristDist(v));
  const neckCut = (v) => {
    const front = smooth(-0.02, 0.05, v.p.z);
    if (S.neck === 'v') return 1.07 - S.dip * front * Math.max(0, 1 - Math.abs(v.p.x) / S.vw);
    return 1.07 - S.dip * front;
  };
  const neckRadial = (v) => Math.hypot(v.p.x, v.p.z + 0.05);
  // Sleeve colour applies to arm vertices only, never torso bulges.
  const sleeveX = (v) => (isArm(v) ? Math.abs(v.p.x) - 0.145 : -1);
  const ctx = { isTorso, isArm, sd, up, frames, sleeveX };
  let src = regionTris(info, upperTag);
  src = subdivide(src, S.fine ?? 0.013);
  // Chest vertices that only carry arm weights belong to the torso; keeping them arm-tagged tears ragged cuts through the chest.
  const chest = new Map();
  src = src.map((t) => {
    const out = t.map((v) => {
      if (!isArm(v) || armDist(frames[v.tag], v.p) < 0.09) return v;
      const k = `${v.p.x},${v.p.y},${v.p.z}`;
      if (!chest.has(k)) chest.set(k, { ...v, tag: 'torso' });
      return chest.get(k);
    });
    out.role = t.role;
    return out;
  });
  const fns = [
    (v) => (isTorso(v) || S.sleeve === 'short' ? v.p.y - S.hem : 1),
    (v) => (isTorso(v) ? neckCut(v) - v.p.y : 1),
    (v) => (isArm(v) ? sd(v) : 1),
  ];
  const { tris, cuts } = clipAll(src, fns);
  const split = clip(tris, (v) => (isTorso(v)
    ? Math.min(v.p.y - (S.hem + S.hemBand), Math.max(neckCut(v) - S.neckBand - v.p.y, neckRadial(v) - 0.082))
    : sd(v) - S.cuffBand));
  const torsoOff = (v) => {
    const o = lerp(S.hemOff, S.off, smooth(S.hem + S.hemBand, S.hem + S.hemBand + 0.09, v.p.y));
    return lerp(S.neckOff, o, smooth(neckCut(v) - S.neckBand, neckCut(v) - S.neckBand - 0.05, v.p.y));
  };
  const sleeveOff = (v) => lerp(S.cuffOff, S.off * 0.78, smooth(S.cuffBand, S.cuffBand + 0.06, sd(v)));
  const bandTorso = (v) => 0.0015 + (v.p.y < (S.hem + 1.07) / 2 ? S.hemOff : S.neckOff);
  // Arm-weighted chest verts share the torso's offset so the two surfaces never cross at the armhole.
  const fit = (sleeve, torso) => (c, v) => { if (isArm(v)) armTube(c, v, frames[v.tag], sleeve(v), armRadius, torso(v)); };
  let body = finish(split.keep, (v) => (isArm(v) ? 0 : torsoOff(v)), fit(sleeveOff, torsoOff));
  const bands = finish(split.drop, (v) => (isArm(v) ? 0 : bandTorso(v)), fit((v) => 0.0015 + S.cuffOff, bandTorso));
  setRole(body, R.main);
  for (const t of bands) {
    t.role = isArm(t[0]) ? S.cuffRole : t[0].p.y < (S.hem + 1.07) / 2 ? S.hemRole : S.neckRole;
  }
  body = paint(body, S.paint({ ctx, look }));
  cylinderUV(bands.filter((t) => isTorso(t[0])), new THREE.Vector3(0, 0, -0.03), Y, Z, 44);
  for (const side of ['Left', 'Right']) {
    cylinderUV(bands.filter((t) => t[0].tag === side), frames[side].origin, frames[side].axis, Z, 14);
  }
  const pieces = [...body, ...bands];
  pieces.push(...rim(bands, cuts, 0.012, S.hemRole));

  const torso = [...body, ...bands].filter((t) => isTorso(t[0]));
  if (S.belly) {
    const skin = clipAll(regionTris(info, upperTag).filter((t) => t.every((v) => isTorso(v) && v.p.y > 0.66)),
      [(v) => S.hem + 0.004 - v.p.y, (v) => v.p.y - 0.68]);
    const fin = finish(skin.tris, (v) => lerp(0.005, 0.006, smooth(0.7, 0.86, v.p.y)));
    pieces.push(...setRole(fin, R.skin), ...rim(fin, skin.cuts, 0.006, R.skin));
  }
  if (S.pocket) {
    const pocket = subdivide(regionTris(info, (v) => (upperTag(v) === 'torso' && v.p.y > 0.66 ? 'torso' : null)).filter((t) => t.every((v) => v.p.z > -0.02)), 0.02);
    const half = (v) => 0.075 + (0.885 - v.p.y) * 0.45;
    pieces.push(...patch(finish(pocket, () => S.off), (v) => Math.min(v.p.y - 0.755, 0.865 - v.p.y, half(v) - Math.abs(v.p.x)), 0.006, R.alt, 0.01));
  }
  if (S.cords) {
    for (const x of [-0.03, 0.03]) {
      const pts = [1.04, 1.0, 0.965, 0.925, 0.9].map((y, i) => {
        const h = surfacePoint(torso, 'z', x * (1 + i * 0.12), y);
        return h;
      }).filter(Boolean);
      if (pts.length > 1) {
        pieces.push(...ribbon(info, pts, X, 0.011, 0.004, R.light));
        const end = pts.slice(-2);
        pieces.push(...ribbon(info, end, X, 0.013, 0.005, R.trim));
      }
    }
  }
  if (S.zip) {
    const pts = [];
    for (let y = S.hem + 0.005; y <= 1.04; y += 0.02) {
      const h = surfacePoint(torso, 'z', 0, y);
      if (h) pts.push(h);
    }
    pieces.push(...ribbon(info, pts, X, S.zip === 'snaps' ? 0.016 : 0.012, 0.003, S.zip === 'snaps' ? R.alt : R.metal));
    if (S.zip === 'snaps') {
      for (let y = 0.78; y <= 1.02; y += 0.05) {
        const h = surfacePoint(torso, 'z', 0, y);
        if (h) pieces.push(...ribbon(info, [{ p: h.p.clone().add(new THREE.Vector3(0, -0.005, 0)), n: h.n }, { p: h.p.clone().add(new THREE.Vector3(0, 0.005, 0)), n: h.n }], X, 0.011, 0.005, R.metal));
      }
    }
  }
  return { pieces };
}

function tankPieces(info) {
  const frames = { Left: armFrame(info, 'Left'), Right: armFrame(info, 'Right') };
  const pieces = [];
  const sleeve = (v) => (v.tag === 'torso' ? 1 : 0.25 - v.p.clone().sub(frames[v.tag].origin).dot(frames[v.tag].upper));
  const covered = regionTris(info, upperTag).filter((t) => t.every((v) => v.tag !== 'torso' || v.p.y > 0.85));
  const neckDist = (v) => Math.hypot(v.p.x, v.p.z + 0.05) - 0.053;
  const skin = clipAll(covered, [(v) => (v.tag === 'torso' ? v.p.y - 0.88 : 1), neckDist, sleeve]);
  const skinExtra = (v) => 0.0012 + 0.0045 * smooth(0, 0.1, sleeve(v));
  const skinFin = finish(skin.tris, (v) => (v.tag === 'torso' ? 0.006 : 0),
    (c, v) => { if (v.tag !== 'torso') armTube(c, v, frames[v.tag], skinExtra(v), bareArmRadius); });
  setRole(skinFin, R.skin);
  pieces.push(...skinFin, ...rim(skinFin, skin.cuts, 0.006, R.skin));
  // Armhole follows a smooth curve rather than the noisy arm skin weights.
  const armhole = (v) => lerp(0.14, 0.098, smooth(0.86, 1.03, v.p.y)) + 0.25 * smooth(0.87, 0.8, v.p.y) - Math.abs(v.p.x);
  const neckline = (v) => {
    const x = Math.abs(v.p.x);
    return v.p.z > -0.03 ? 0.955 + 0.14 * Math.min(1, x / 0.07) ** 2 : 1.01 + 0.08 * smooth(0.02, 0.06, x);
  };
  const torso = regionTris(info, (v) => (upperTag(v) ? 'torso' : null));
  const bodyFns = [
    (v) => Math.min(armhole(v), 0.8 - v.aw), (v) => v.p.y - 0.72, neckDist,
    (v) => Math.min(neckline(v) - v.p.y, Math.max(0.97 - v.p.y, 0.09 - Math.abs(v.p.x))),
  ];
  const body = clipAll(subdivide(torso.filter((t) => t.every((v) => v.p.y > 0.66)), 0.008), bodyFns);
  const fin = finish(body.tris, (v) => lerp(0.008, 0.013, smooth(0.72, 0.85, v.p.y)));
  setRole(fin, R.main);
  const painted = paint(fin, [
    { f: (v) => Math.min(0.014 - armhole(v), v.p.y - 0.83), role: R.trim },
    { f: band(0.72, 0.745, (v) => v.p.y), role: R.trim },
    { f: (v) => 0.016 - Math.max(0, neckline(v) - v.p.y) * 0 - (neckline(v) - v.p.y), role: R.trim },
    { f: band(0.8, 0.8 + 0.012, (v) => v.p.y), role: R.light },
  ]);
  pieces.push(...painted, ...rim(painted, body.cuts, 0.012, R.trim));
  return { pieces };
}

// ---------------------------------------------------------------- bottoms
const lowerTag = (v) => (v.bone === 'Hips' || v.bone === 'Spine02' || /^(Left|Right)(UpLeg|Leg|Foot|ToeBase)$/.test(v.bone) ? 'leg' : null);

// Trouser tube radius (around the leg axis) by height: [y, radius] pairs.
const BOTTOMS = {
  pants: { top: 0.745, hem: 0.1, waist: 0.026, cuff: 0, off: 0.008, hemOff: 0.007, belt: true,
    radius: [[0.1, 0.056], [0.2, 0.061], [0.3, 0.068], [0.4, 0.075], [0.5, 0.086], [0.6, 0.1]] },
  cargo: { top: 0.745, hem: 0.12, waist: 0.026, cuff: 0.035, off: 0.014, hemOff: 0.009, belt: true, pockets: true,
    radius: [[0.12, 0.062], [0.2, 0.068], [0.3, 0.082], [0.4, 0.09], [0.5, 0.1], [0.6, 0.108]] },
  joggers: { top: 0.745, hem: 0.16, waist: 0.034, cuff: 0.04, off: 0.014, hemOff: 0.008, cords: true, stripe: true,
    radius: [[0.16, 0.054], [0.24, 0.07], [0.3, 0.082], [0.4, 0.092], [0.5, 0.1], [0.6, 0.108]] },
  shorts: { top: 0.745, hem: 0.42, waist: 0.034, cuff: 0, off: 0.012, hemOff: 0.012, cords: true, stripe: true, hemStripe: true,
    radius: [[0.42, 0.088], [0.5, 0.094], [0.6, 0.104]] },
  leggings: { top: 0.745, hem: 0.1, waist: 0.05, cuff: 0, off: 0.007, hemOff: 0.006, stripe: true, panels: true,
    radius: [[0.1, 0.048], [0.2, 0.054], [0.3, 0.064], [0.4, 0.072], [0.5, 0.088], [0.6, 0.104]] },
};

function trouserPieces(info, style) {
  const S = BOTTOMS[style];
  const hip = info.bones.LeftUpLeg, knee = info.bones.LeftLeg, ankle = info.bones.LeftFoot;
  const axisAt = (y) => {
    const [a, b] = y > knee.y ? [hip, knee] : [knee, ankle];
    const t = (a.y - y) / (a.y - b.y);
    return [lerp(a.x, b.x, t), lerp(a.z, b.z, t)];
  };
  const radiusAt = (y) => {
    const r = S.radius;
    if (y <= r[0][0]) return r[0][1];
    for (let i = 1; i < r.length; i++) if (y <= r[i][0]) return lerp(r[i - 1][1], r[i][1], smooth(r[i - 1][0], r[i][0], y));
    return r[r.length - 1][1];
  };
  // Legs become clean tubes around the leg axis (the baked shorts bulge is ignored); they blend into the hip surface.
  const tube = (c, v, extra = 0) => {
    const w = 1 - smooth(0.58, 0.7, v.p.y);
    if (w <= 0) return;
    const side = v.p.x >= 0 ? 1 : -1;
    const [ax, az] = axisAt(Math.min(v.p.y, hip.y));
    const dx = Math.abs(v.p.x) - ax, dz = v.p.z - az, len = Math.hypot(dx, dz) || 1;
    const Rr = radiusAt(v.p.y) + extra;
    const target = new THREE.Vector3(side * (ax + dx / len * Rr), v.p.y, az + dz / len * Rr);
    c.p.lerp(target, w);
    c.n.lerp(new THREE.Vector3(side * dx / len, 0, dz / len), w).normalize();
  };
  const { tris, cuts } = clipAll(subdivide(regionTris(info, lowerTag), 0.03), [(v) => S.top - v.p.y, (v) => (v.p.y < 0.66 ? v.p.y - S.hem : 1)]);
  const waist = clip(tris, (v) => S.top - S.waist - v.p.y);
  const cuff = clip(waist.keep, (v) => (v.p.y < 0.66 && S.cuff ? v.p.y - (S.hem + S.cuff) : 1));
  const hipOff = () => 0.011;
  let body = finish(cuff.keep, hipOff, (c, v) => tube(c, v));
  const waistFin = finish(waist.drop, () => 0.0125);
  const cuffFin = finish(cuff.drop, () => 0, (c, v) => tube(c, v, 0.004));
  setRole(body, R.main);
  setRole(waistFin, S.belt ? R.dark : R.alt + RIB);
  setRole(cuffFin, R.alt + RIB);
  for (const t of waistFin) for (const v of t) v.uv = [Math.atan2(v.p.x, v.p.z + 0.02) / (Math.PI * 2) * 40, 0];
  for (const t of cuffFin) for (const v of t) v.uv = [Math.atan2(v.p.x - (v.p.x > 0 ? 0.13 : -0.13), v.p.z) / (Math.PI * 2) * 14, 0];

  const stripe = (w, off) => (v) => {
    if (v.p.y > S.top - S.waist - 0.004) return -1;
    const [ax, az] = axisAt(Math.min(v.p.y, hip.y));
    return Math.min(w / 2 - Math.abs(v.p.z - az - off), Math.abs(v.p.x) - ax - 0.015);
  };
  const rules = [];
  if (S.stripe) {
    rules.push({ f: stripe(0.016, 0.0), role: R.trim }, { f: stripe(0.008, -0.019), role: R.light });
  }
  if (S.hemStripe) rules.push({ f: band(S.hem, S.hem + 0.012, (v) => v.p.y), role: R.trim });
  if (S.panels) {
    // knee-to-ankle calf panels in the second tone
    rules.push({ f: (v) => (v.p.z < axisAt(v.p.y)[1] - 0.01 ? band(0.12, 0.38, (u) => u.p.y)(v) : -1), role: R.alt });
  }
  body = paint(body, rules);
  const pieces = [...body, ...waistFin, ...cuffFin];
  pieces.push(...rim(body, cuts, 0.01, R.main), ...rim(waistFin, cuts, 0.01, S.belt ? R.dark : R.alt), ...rim(cuffFin, cuts, 0.01, R.alt));

  if (S.pockets) {
    const base = [...body, ...waistFin];
    for (const side of [1, -1]) {
      const f = (v) => {
        const [ax, az] = axisAt(Math.min(v.p.y, hip.y));
        const outward = (v.p.x * side - ax);
        return Math.min(v.p.y - 0.47, 0.6 - v.p.y, 0.048, outward + 0.02, v.p.z - az + 0.045, 0.06 - (v.p.z - az));
      };
      pieces.push(...patch(finish(base.filter((t) => t[0].p.x * side > 0), () => 0.003), f, 0.012, R.alt, 0.008));
    }
  }
  if (S.belt) {
    const f = rect(0, S.top - S.waist / 2, 0.032, 0.02, 1);
    const painted = paint(waistFin, [{ f, role: R.metal }]);
    pieces.splice(pieces.indexOf(waistFin[0]), waistFin.length);
    pieces.push(...painted);
  }
  if (S.cords) {
    const base = [...body, ...waistFin];
    for (const x of [-0.016, 0.016]) {
      const pts = [S.top - 0.012, S.top - 0.04, S.top - 0.075].map((y, i) => surfacePoint(base, 'z', x * (1 + i * 0.7), y)).filter(Boolean);
      if (pts.length > 1) pieces.push(...ribbon(info, pts, X, 0.009, 0.004, R.light));
    }
  }
  return { pieces };
}

function skirtPieces(info) {
  const pieces = [];
  const [H, L, Rr] = ['Hips', 'LeftUpLeg', 'RightUpLeg'].map((n) => info.names.indexOf(n));
  const yTop = 0.775, yHem = 0.5, rings = 10, seg = 56;
  const vert = (t, a) => {
    const flare = Math.pow(t, 0.9), pleat = 1 + Math.sin(a * 14) * t * 0.035;
    const x = Math.sin(a) * lerp(0.132, 0.24, flare) * pleat, z = -0.02 + Math.cos(a) * lerp(0.115, 0.2, flare) * pleat;
    const lw = Math.pow(smooth(0.1, 1, t), 1.1) * 0.75;
    const side = Math.max(-1, Math.min(1, x / (0.06 + 0.1 * (1 - t))));
    const wl = lw * (1 + side) / 2, wr = lw * (1 - side) / 2;
    return {
      p: new THREE.Vector3(x, lerp(yTop, yHem, t), z), n: new THREE.Vector3(Math.sin(a) * 0.9, 0.45, Math.cos(a) * 0.9).normalize(),
      uv: [0, 0], si: [H, L, Rr, 0], sw: [1 - wl - wr, wl, wr, 0],
    };
  };
  const tris = [];
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * Math.PI * 2, a1 = ((s + 1) / seg) * Math.PI * 2;
      const a = vert(r / rings, a0), b = vert(r / rings, a1), c = vert((r + 1) / rings, a0), d = vert((r + 1) / rings, a1);
      const role = r === rings - 1 ? R.trim : Math.floor(s / 2) % 2 ? R.shade : R.main;
      const t1 = [a, c, b], t2 = [b, c, d];
      t1.role = t2.role = role;
      tris.push(t1, t2);
    }
  }
  const mk = (a, y, rad) => ({
    p: new THREE.Vector3(Math.sin(a) * rad, y, -0.02 + Math.cos(a) * rad * 0.88), n: new THREE.Vector3(Math.sin(a), 0, Math.cos(a)),
    uv: [a / (Math.PI * 2) * 40, 0], si: [H, 0, 0, 0], sw: [1, 0, 0, 0],
  });
  const bandTris = [];
  for (let s = 0; s < seg; s++) {
    const a0 = (s / seg) * Math.PI * 2, a1 = ((s + 1) / seg) * Math.PI * 2;
    const a = mk(a0, yTop + 0.012, 0.138), b = mk(a1, yTop + 0.012, 0.138), c = mk(a0, yTop - 0.034, 0.141), d = mk(a1, yTop - 0.034, 0.141);
    const t1 = [a, c, b], t2 = [b, c, d];
    t1.role = t2.role = R.alt + RIB;
    bandTris.push(t1, t2);
  }
  return { pieces: [], double: [...tris, ...bandTris] };
}

// ---------------------------------------------------------------- shoes (high-top sneakers)
const shoeTag = (v) => (/^(Left|Right)(Foot|ToeBase)$/.test(v.bone) || (/^(Left|Right)Leg$/.test(v.bone) && v.p.y < 0.19) ? 'foot' : null);

function shoePieces(info) {
  const collar = 0.17;
  const src = subdivide(regionTris(info, shoeTag), 0.02);
  const { tris, cuts } = clipAll(src, [(v) => collar - v.p.y]);
  const sole = 0.026;
  let fin = finish(tris, (v) => lerp(0.016, 0.01, smooth(0.0, 0.06, v.p.y)) + (v.p.y < sole ? 0.004 : 0));
  setRole(fin, R.main);
  fin = paint(fin, [
    { f: (v) => sole - v.p.y, role: R.light },
    { f: (v) => band(collar - 0.03, collar, (u) => u.p.y)(v), role: R.alt + RIB },
    { f: (v) => (v.p.y > 0.05 ? Math.min(v.p.z - 0.075, 0.2 - v.p.y) : -1), role: R.light },
    { f: (v) => Math.min(-0.03 - v.p.z, v.p.y - 0.06, 0.13 - v.p.y), role: R.trim },
  ]);
  const pieces = [...fin, ...rim(fin, cuts, 0.01, R.alt)];
  return { pieces };
}

// ---------------------------------------------------------------- rigid details
function rigid(avatar, mesh, bone, geometry, material, pos) {
  const mount = attachToBone(avatar, bone);
  const m = new THREE.Mesh(geometry, material);
  m.position.copy(pos).sub(prepare(mesh).bones[bone]).multiplyScalar(avatar.model.scale.x);
  m.castShadow = true;
  mount.add(m);
  return m;
}

function hoodExtras(avatar, mesh, pal) {
  const s = avatar.model.scale.x;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  mat.color = pal[R.main];
  const lining = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
  lining.color = pal[R.alt];
  // bunched hood: a collar roll around the neck base plus a slumped pouch behind
  const roll = new THREE.TorusGeometry(0.066 * s, 0.024 * s, 10, 28, Math.PI * 1.5);
  roll.rotateX(Math.PI / 2);
  roll.rotateY(Math.PI * 1.25);
  rigid(avatar, mesh, 'Spine', roll, mat, new THREE.Vector3(0, 1.05, -0.05));
  const back = new THREE.SphereGeometry(0.078 * s, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62);
  back.scale(1.3, 0.85, 0.75);
  back.rotateX(Math.PI * 0.62);
  rigid(avatar, mesh, 'Spine', back, lining, new THREE.Vector3(0, 1.01, -0.118));
  const pouch = new THREE.SphereGeometry(0.082 * s, 18, 12);
  pouch.scale(1.28, 0.8, 0.62);
  rigid(avatar, mesh, 'Spine', pouch, mat, new THREE.Vector3(0, 0.995, -0.125));
}

function collarExtras(avatar, mesh, pal) {
  const s = avatar.model.scale.x;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });
  mat.color = pal[R.alt];
  const stripe = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });
  stripe.color = pal[R.trim];
  const g = new THREE.CylinderGeometry(0.076 * s, 0.09 * s, 0.056 * s, 24, 1, true, Math.PI * 0.12, Math.PI * 1.76);
  rigid(avatar, mesh, 'Spine', g, mat, new THREE.Vector3(0, 1.078, -0.05));
  const g2 = new THREE.CylinderGeometry(0.0765 * s, 0.0765 * s, 0.01 * s, 24, 1, true, Math.PI * 0.12, Math.PI * 1.76);
  rigid(avatar, mesh, 'Spine', g2, stripe, new THREE.Vector3(0, 1.1, -0.05));
}

// ---------------------------------------------------------------- entry points
function dress(avatar, group, key, builder, extras, palGroup = group) {
  const mesh = findSkinnedMesh(avatar);
  if (!mesh || !mesh.skeleton || !mesh.parent) return;
  const info = prepare(mesh);
  if (!info.built.has(key)) {
    const { pieces, double } = builder(info);
    const out = [];
    if (pieces?.length) out.push({ geo: toGeometry(pieces), double: false });
    if (double?.length) out.push({ geo: toGeometry(double), double: true });
    info.built.set(key, out);
  }
  const pal = makePalette(avatar, palGroup);
  avatar.clothes ??= {};
  avatar.clothes[group] = info.built.get(key).map((piece) => skinnedMesh(mesh, piece.geo, makeMaterial(avatar, group, pal, piece.double)));
  extras?.(avatar, mesh, pal);
}

export function buildTop(avatar) {
  const style = avatar.look?.top;
  if (style === 'tank') return dress(avatar, 'top', 'top:tank', (info) => tankPieces(info));
  if (!TOPS[style]) return;
  const look = avatar.look;
  const key = `top:${style}${GRAPHIC.has(style) ? `:${numberFor(look)}` : ''}`;
  dress(avatar, 'top', key, (info) => topPieces(info, style, look), (a, m, pal) => {
    if (TOPS[style].hood) hoodExtras(a, m, pal);
    if (TOPS[style].collar) collarExtras(a, m, pal);
  });
}

export function buildBottom(avatar) {
  const style = avatar.look?.bottom;
  if (style === 'skirt') dress(avatar, 'bottom', 'bottom:skirt', skirtPieces, null, 'bottom');
  else if (BOTTOMS[style]) dress(avatar, 'bottom', `bottom:${style}`, (info) => trouserPieces(info, style), null, 'bottom');
  dress(avatar, 'shoes', 'shoes', shoePieces, null, 'shoe');
}
