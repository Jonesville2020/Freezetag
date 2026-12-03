// Support-surface model for multi-level arenas (pure maths, no three.js).
//
// Layout schema (all optional; a layout without `platforms` behaves exactly like the flat arena):
//   platforms: [{ x, z, w, d, top, kind: 'floor'|'ramp'|'stairs', dir?: '+x'|'-x'|'+z'|'-z', from?, to?, steps?, bottom? }]
//     x,z,w,d  centre and footprint (metres)
//     top      walkable surface height. For a ramp / stairs it is the high end (`to` defaults to top, `from` to 0).
//     dir      direction the surface rises: a ramp climbs toward `dir`, from `from` up to `to`.
//     steps    stair treads (default: one per 0.25 m of rise).
//     bottom   underside height (default 0 = solid block). A balcony you can walk beneath sets bottom ≈ top - 0.3.
//   props: [{ ..., y?: base elevation (stand a prop on a platform), under?: clearance beneath it }]
//     `under` is the gap beneath a table / pipe: you can pass below it only while sliding or crouching (0.9 m tall).
export const STEP_UP = 0.5;        // surfaces up to this far above your feet are walked up without jumping
export const STAND_H = 1.7, SLIDE_H = 0.9;
const PROP_TOL = 0.05;             // feet this close below a prop's top already count as standing on it
const STAIR_RISE = 0.25;
const EPS = 1e-6;

export const DIRS = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] };

export function makePlatform(p) {
  const shape = p.kind === 'ramp' || p.kind === 'stairs' ? p.kind : 'floor';
  const to = p.to ?? p.top ?? 0;
  const from = shape === 'floor' ? to : p.from ?? 0;
  const dir = DIRS[p.dir] ? p.dir : '+x';
  const top = Math.max(from, to);
  const steps = shape === 'stairs' ? Math.max(1, p.steps ?? Math.round(Math.abs(to - from) / STAIR_RISE)) : 0;
  return {
    minX: p.x - p.w / 2, maxX: p.x + p.w / 2, minZ: p.z - p.d / 2, maxZ: p.z + p.d / 2, x: p.x, z: p.z, w: p.w, d: p.d,
    kind: 'platform', shape, dir, from, to, top, steps, bot: Math.min(p.bottom ?? 0, top), blocksSight: true, source: p,
  };
}

// Surface height of a platform at (x, z), clamped to its footprint.
export function platformHeight(o, x, z) {
  if (o.shape === 'floor') return o.top;
  const cx = Math.max(o.minX, Math.min(o.maxX, x)), cz = Math.max(o.minZ, Math.min(o.maxZ, z));
  const [dx, dz] = DIRS[o.dir];
  const t = dx ? (dx > 0 ? (cx - o.minX) / o.w : (o.maxX - cx) / o.w) : (dz > 0 ? (cz - o.minZ) / o.d : (o.maxZ - cz) / o.d);
  if (o.shape === 'ramp') return o.from + (o.to - o.from) * t;
  const i = Math.min(o.steps - 1, Math.floor(t * o.steps + 1e-9));
  return o.from + (o.to - o.from) * (i + 1) / o.steps;
}

// Does obstacle `o` stop a body whose feet are at y and which is h tall? (cx, cz) is the point of `o` nearest the body.
// Props block unless the feet are on top; platforms also let you step up onto them; `under` gaps pass shorter bodies.
export function blocksAt(o, cx, cz, y, h) {
  if (y + h <= o.bot + EPS) return false;
  if (o.kind === 'platform') return y < platformHeight(o, cx, cz) - STEP_UP;
  return y < o.top - PROP_TOL;
}

// Highest surface at / below `y + step allowance` under (x, z): platforms, then props you could stand on, else the floor (0).
export function groundHeight(world, x, z, y = 0) {
  let best = 0;
  for (const o of world.nearby(x, z, 0.2)) {
    if (o.kind === 'wall') continue;
    if (o.kind === 'platform') {
      if (x < o.minX || x > o.maxX || z < o.minZ || z > o.maxZ) continue;
      const h = platformHeight(o, x, z);
      if (h <= y + STEP_UP + EPS && h > best) best = h;
    } else {
      if (x < o.minX - 0.12 || x > o.maxX + 0.12 || z < o.minZ - 0.12 || z > o.maxZ + 0.12) continue;
      if (o.top <= y + PROP_TOL + EPS && o.top > best && o.top < 2.5) best = o.top;
    }
  }
  return best;
}

// Lowest underside above `y` at (x, z): the ceiling a head would hit. Infinity when open sky.
export function ceilingAt(world, x, z, y = 0) {
  let best = Infinity;
  for (const o of world.nearby(x, z, 0.1)) {
    if (o.kind === 'wall' || o.bot <= y + PROP_TOL) continue;
    if (x < o.minX - 0.05 || x > o.maxX + 0.05 || z < o.minZ - 0.05 || z > o.maxZ + 0.05) continue;
    if (o.bot < best) best = o.bot;
  }
  return best;
}

// True when a body (radius r, feet y, height h) overlaps nothing solid at (x, z).
export function fits(world, x, z, r, y, h) {
  if (Math.abs(x) > world.half - r + 1e-6 || Math.abs(z) > world.half - r + 1e-6) return false;
  for (const o of world.nearby(x, z, r + 0.1)) {
    const cx = Math.max(o.minX, Math.min(x, o.maxX)), cz = Math.max(o.minZ, Math.min(z, o.maxZ));
    if ((x - cx) ** 2 + (z - cz) ** 2 < r * r - 1e-9 && blocksAt(o, cx, cz, y, h)) return false;
  }
  return true;
}
