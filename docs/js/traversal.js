// Pure movement for one character: walking with auto step-up, jumping, vaulting, mantling and sliding.
// main.js feeds it a command each fixed step; nothing here touches three.js so it is fully unit-testable.
import { STEP_UP, STAND_H, SLIDE_H, platformHeight } from './heightfield.js?v=trav1';

export const T = {
  gravity: 22, jumpV: 7.2, coyote: 0.1, buffer: 0.12, airControl: 0.6,
  hardFall: 2, landSlow: 0.08,
  vaultMinSpeed: 3.5, vaultReach: 0.9, vaultMaxRise: 1.35, vaultMaxThick: 2.2, vaultMin: 0.38, vaultMax: 0.6,
  mantleReach: 0.7, mantleMaxRise: 1.9, mantleTime: 0.5,
  slideMinSpeed: 4.5, slideTime: 0.75, slideCooldown: 0.8, slideBoost: 1.15, slideEnd: 0.6, slideTurn: 1.5, slideRecover: 0.25,
  stumbleSpeed: 3.2, stumbleTime: 0.25,
};
const R = 0.45;
const ease = (u) => u * u * (3 - 2 * u);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function initMotion(e, y = 0) {
  e.y = y; e.vy = 0; e.grounded = true; e.floorY = y; e.h = STAND_H; e.sliding = false;
  e.events = [];
  e.pose = { air: false, vy: 0, vault: null, mantle: null, slide: null, crouch: false, land: 0 };
  e.m = { coyote: 0, buf: 0, cd: 0, landSlow: 0, recover: 0, slide: null, script: null, crouch: false, peak: y, climbCool: 0, landT: 0, contact: {}, jumpT: 0 };
  e.stumble = e.stumble ?? 0; e.stumbleCool = e.stumbleCool ?? 0;
  e.pos.y = y;
  return e;
}

// Put an entity on whatever surface lies under it (use after teleporting it).
export function settle(e, world, y = e.y ?? 0) {
  if (!e.m) initMotion(e, y);
  e.y = world.groundHeight(e.pos.x, e.pos.z, y); e.vy = 0; e.grounded = true; e.floorY = e.y; e.pos.y = e.y;
  e.m.script = null; e.m.slide = null; e.m.crouch = false; e.h = STAND_H; e.sliding = false;
}

// First thing in front of (x, z, y) along (dx, dz) with a surface above the feet. Casts three rays 0.25 m apart.
// Returns { o, entry, exit, surf } with distances from the centre, or null.
function probe(world, e, dx, dz, reach, pred) {
  let best = null;
  for (const lat of [0, 0.25, -0.25]) {
    const ox = e.pos.x - dz * lat, oz = e.pos.z + dx * lat;
    let hit = null;
    for (let d = 0.15; d <= R + reach; d += 0.1) {
      const px = ox + dx * d, pz = oz + dz * d;
      for (const o of world.nearby(px, pz, 0.05)) {
        if (o.kind === 'wall' || px < o.minX || px > o.maxX || pz < o.minZ || pz > o.maxZ) continue;
        const surf = o.kind === 'platform' ? platformHeight(o, px, pz) : o.top;
        if (!pred(o, surf)) continue;
        hit = { o, entry: d, surf };
        break;
      }
      if (hit) break;
    }
    if (!hit) continue;
    let exit = hit.entry;
    for (let d = hit.entry; d < hit.entry + 4; d += 0.1) {
      const px = ox + dx * d, pz = oz + dz * d;
      if (px < hit.o.minX || px > hit.o.maxX || pz < hit.o.minZ || pz > hit.o.maxZ) break;
      exit = d;
    }
    hit.exit = exit + 0.1; hit.lat = lat;
    if (!best || hit.entry < best.entry) best = hit;
  }
  return best;
}

function tryVault(e, world, dx, dz, speed) {
  const hit = probe(world, e, dx, dz, T.vaultReach, (o, surf) => o.kind === 'prop' && o.vault && surf > e.y + 0.1 && surf - e.y <= T.vaultMaxRise);
  if (!hit || hit.entry - R > T.vaultReach || hit.exit - hit.entry > T.vaultMaxThick) return false;
  const dist = hit.exit + R + 0.25;
  const lx = e.pos.x + dx * dist, lz = e.pos.z + dz * dist;
  const floor = world.groundHeight(lx, lz, e.y);
  if (Math.abs(floor - e.y) > 0.6 || !world.fits(lx, lz, R, floor, STAND_H)) return false;
  const D = clamp(dist / Math.max(speed, 5), T.vaultMin, T.vaultMax);
  e.m.script = { type: 'vault', t: 0, D, sx: e.pos.x, sz: e.pos.z, ex: lx, ez: lz, y0: e.y, y1: floor, peak: hit.surf + 0.22, a: clamp((hit.entry - R) / dist, 0.2, 0.5), b: clamp(hit.exit / dist, 0.6, 0.9), dx, dz, speed };
  return true;
}

function tryMantle(e, world, dx, dz, minRise) {
  const hit = probe(world, e, dx, dz, T.mantleReach, (o, surf) => {
    if (o.kind === 'platform' ? o.shape !== 'floor' : o.soft) return false;
    return surf - e.y > minRise && surf - e.y <= T.mantleMaxRise;
  });
  if (!hit || hit.exit - hit.entry < 0.5) return false;
  const dist = hit.entry + 0.35;
  const lx = e.pos.x + dx * dist, lz = e.pos.z + dz * dist;
  if (Math.abs(world.groundHeight(lx, lz, hit.surf) - hit.surf) > 0.1 || !world.fits(lx, lz, R, hit.surf, STAND_H)) return false;
  e.m.script = { type: 'mantle', t: 0, D: T.mantleTime, sx: e.pos.x, sz: e.pos.z, ex: lx, ez: lz, y0: e.y, y1: hit.surf, dx, dz };
  return true;
}

function stepScript(e, world, dt, ev) {
  const s = e.m.script, m = e.m;
  s.t += dt;
  const u = clamp(s.t / s.D, 0, 1);
  let k = 0, y;
  if (s.type === 'vault') {
    const rise = ease(clamp(u / s.a, 0, 1)), fall = ease(clamp((u - s.b) / (1 - s.b), 0, 1));
    y = s.y0 + (s.peak - s.y0) * rise;
    if (u > s.b) y = s.peak + (s.y1 - s.peak) * fall;
    else if (u > s.a) y = s.peak;
  } else {
    k = clamp((u - 0.35) / 0.65, 0, 1);
    y = s.y0 + (s.y1 - s.y0) * ease(clamp(u / 0.75, 0, 1));
  }
  const f = s.type === 'vault' ? u : ease(k);
  e.pos.x = s.sx + (s.ex - s.sx) * f;
  e.pos.z = s.sz + (s.ez - s.sz) * f;
  e.y = y; e.vy = 0; e.grounded = true; e.floorY = y;
  const carry = s.type === 'vault' ? Math.max(s.speed, 5) : 0;
  e.vel.x = s.dx * carry; e.vel.z = s.dz * carry;
  if (u >= 1) {
    const v = s.type === 'vault' ? Math.max(s.speed * 0.95, 4.5) : 1.5;
    e.vel.x = s.dx * v; e.vel.z = s.dz * v;
    e.y = s.y1; e.floorY = s.y1;
    m.script = null; m.climbCool = 0.25;
    ev.push({ type: 'scriptEnd', kind: s.type });
  }
  e.pos.y = e.y;
  e.pose.vault = m.script && s.type === 'vault' ? u : null;
  e.pose.mantle = m.script && s.type === 'mantle' ? u : null;
}

// Advance one character by dt. cmd = { x, z, mag, speed, jump, slide, climb, traversal, faceX, faceZ }:
// (x, z) is the unit move direction, mag 0..1 its strength, speed the top speed (zone / stumble already applied),
// jump / slide are one-shot presses, climb is the vault key held. Returns e.events (reused array):
// jump, land{hard,fall}, vault, mantle, slide, slideEnd, stumble{nx,nz}.
export function stepEntity(e, cmd, world, dt) {
  const m = e.m, ev = e.events, pose = e.pose;
  ev.length = 0;
  const trav = cmd.traversal !== false;
  m.cd -= dt; m.coyote -= dt; m.buf -= dt; m.landSlow -= dt; m.recover -= dt; m.climbCool -= dt; m.landT -= dt; m.jumpT += dt;
  e.stumble = Math.max(0, e.stumble - dt); e.stumbleCool = Math.max(0, e.stumbleCool - dt);
  if (cmd.jump && trav) m.buf = T.buffer;
  const frozen = !!e.frozen;
  if (frozen) { m.script = null; m.buf = 0; if (m.slide) { m.slide = null; ev.push({ type: 'slideEnd' }); } }

  if (m.script) {
    stepScript(e, world, dt, ev);
    pose.air = false; pose.slide = null; pose.crouch = false; pose.land = 0; pose.vy = 0;
    e.sliding = false; e.h = STAND_H;
    return ev;
  }
  pose.vault = pose.mantle = null;

  // Facing direction for ledge probes: current motion, else the command, else the way we face.
  const sp = Math.hypot(e.vel.x, e.vel.z);
  let fx, fz;
  if (sp > 0.5) { fx = e.vel.x / sp; fz = e.vel.z / sp; }
  else if (cmd.mag > 0.1) { fx = cmd.x; fz = cmd.z; }
  else { fx = cmd.faceX ?? 0; fz = cmd.faceZ ?? 1; }

  // Vault key held while running into something low.
  if (trav && !frozen && cmd.climb && e.grounded && !m.slide && !m.crouch && m.climbCool <= 0 && sp >= 1.5) {
    if (tryVault(e, world, fx, fz, sp)) { ev.push({ type: 'vault' }); m.buf = 0; }
    else m.climbCool = 0.15;
  }
  // Jump press: vault > mantle > plain jump.
  if (!m.script && m.buf > 0 && trav && !frozen && !m.crouch) {
    const canGround = e.grounded || m.coyote > 0;
    if (canGround && !m.slide || (m.slide && m.slide.t > 0.15)) {
      if (m.climbCool <= 0 && sp >= T.vaultMinSpeed && tryVault(e, world, fx, fz, sp)) { ev.push({ type: 'vault' }); m.buf = 0; }
      else if (m.climbCool <= 0 && tryMantle(e, world, fx, fz, e.grounded ? STEP_UP : 0.2)) { ev.push({ type: 'mantle' }); m.buf = 0; }
      else if (canGround && (!m.slide || world.fits(e.pos.x, e.pos.z, R, e.y, STAND_H))) {
        e.vy = T.jumpV; e.grounded = false; m.coyote = 0; m.buf = 0; m.jumpT = 0; m.peak = e.y;
        if (m.slide) { m.slide = null; m.cd = T.slideCooldown * 0.5; ev.push({ type: 'slideEnd' }); }
        ev.push({ type: 'jump' });
      }
    } else if (!e.grounded && m.climbCool <= 0 && e.vy < 3 && tryMantle(e, world, fx, fz, 0.2)) {
      ev.push({ type: 'mantle' }); m.buf = 0;
    }
  }
  if (m.script) {
    stepScript(e, world, 0, ev);
    pose.air = false; e.sliding = false; e.h = STAND_H; m.slide = null;
    return ev;
  }

  // Slide start.
  if (trav && !frozen && cmd.slide && e.grounded && !m.slide && m.cd <= 0 && sp > T.slideMinSpeed) {
    m.slide = { t: 0, v0: sp, hx: e.vel.x / sp, hz: e.vel.z / sp, x0: e.pos.x, z0: e.pos.z };
    ev.push({ type: 'slide' });
  }

  // Horizontal velocity.
  if (m.slide) {
    const s = m.slide;
    s.t += dt;
    if (cmd.mag > 0.1) {
      const cur = Math.atan2(s.hx, s.hz);
      let d = Math.atan2(cmd.x, cmd.z) - cur;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const a = cur + clamp(d, -T.slideTurn * dt, T.slideTurn * dt);
      s.hx = Math.sin(a); s.hz = Math.cos(a);
    }
    const u = clamp(s.t / T.slideTime, 0, 1);
    let v = s.v0 * (T.slideBoost + (T.slideEnd - T.slideBoost) * u);
    const ahead = world.groundHeight(e.pos.x + s.hx * 0.6, e.pos.z + s.hz * 0.6, e.y);
    v += clamp((e.floorY - ahead) / 0.6, 0, 0.6) * 6; // downhill carries you further
    e.vel.x = s.hx * v; e.vel.z = s.hz * v;
  } else {
    let top = cmd.speed;
    if (m.landSlow > 0) top *= 0.5;
    if (m.crouch) top *= 0.6;
    const mag = Math.min(1, cmd.mag);
    const tvx = cmd.x * top * mag, tvz = cmd.z * top * mag;
    const along = e.vel.x * tvx + e.vel.z * tvz;
    let rate = (along < 0 || mag === 0 ? 55 : 32) * dt;
    if (!e.grounded) rate *= T.airControl;
    else if (m.recover > 0) rate *= 0.5;
    const dx = tvx - e.vel.x, dz = tvz - e.vel.z, dl = Math.hypot(dx, dz);
    if (dl > rate) { e.vel.x += (dx / dl) * rate; e.vel.z += (dz / dl) * rate; } else { e.vel.x = tvx; e.vel.z = tvz; }
  }
  e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt;

  // Vertical motion.
  const wasGrounded = e.grounded;
  let floor = world.groundHeight(e.pos.x, e.pos.z, e.y);
  if (e.grounded) {
    if (e.y - floor > 0.4) { e.grounded = false; e.vy = 0; m.coyote = T.coyote; m.peak = e.y; }
    else { e.y = floor; e.vy = 0; }
  }
  if (!e.grounded) {
    const vy0 = e.vy;
    e.vy -= T.gravity * dt;
    const ny = e.y + (vy0 + e.vy) * 0.5 * dt;
    m.peak = Math.max(m.peak, e.y);
    if (e.vy <= 0 && ny <= floor + 1e-4) {
      const fall = m.peak - floor;
      e.y = floor; e.grounded = true; e.vy = 0;
      const hard = fall > T.hardFall;
      if (hard) m.landSlow = T.landSlow;
      if (fall > 0.25 && wasGrounded === false) { m.landT = 0.18; ev.push({ type: 'land', hard, fall }); }
    } else {
      e.y = ny;
      const ceil = world.ceilingAt(e.pos.x, e.pos.z, e.y - 0.1);
      if (e.y + e.h > ceil) { e.y = Math.max(floor, ceil - e.h); if (e.vy > 0) e.vy = 0; }
    }
  }
  e.floorY = e.grounded ? e.y : floor;

  // Collisions at the new height.
  const contact = m.contact;
  world.resolve(e.pos, R, contact, e.y, e.h);
  if (contact.obstacle && contact.depth >= 0.01) {
    const into = -(e.vel.x * contact.nx + e.vel.z * contact.nz);
    if (into > 0) {
      if (m.slide && into > 1.5) { m.slide.t = T.slideTime; }
      else if (contact.obstacle.kind === 'prop' && into > T.stumbleSpeed && e.grounded && !e.stumble && !e.stumbleCool && !frozen && !m.slide) {
        e.stumble = T.stumbleTime; e.stumbleCool = T.stumbleTime + 0.5;
        ev.push({ type: 'stumble', nx: contact.nx, nz: contact.nz });
      }
      e.vel.x += contact.nx * into; e.vel.z += contact.nz * into;
    }
  }

  // Slide end / crouch.
  if (m.slide && m.slide.t >= T.slideTime) {
    m.slide = null; m.cd = T.slideCooldown; m.recover = T.slideRecover;
    m.crouch = !world.fits(e.pos.x, e.pos.z, R, e.y, STAND_H);
    ev.push({ type: 'slideEnd' });
  } else if (m.crouch && world.fits(e.pos.x, e.pos.z, R, e.y, STAND_H)) m.crouch = false;
  e.sliding = !!m.slide;
  e.h = m.slide || m.crouch ? SLIDE_H : STAND_H;

  if (e.grounded) m.coyote = T.coyote;
  e.pos.y = e.y;
  pose.air = !e.grounded; pose.vy = e.vy; pose.slide = m.slide ? m.slide.t / T.slideTime : null; pose.crouch = m.crouch;
  pose.land = Math.max(0, m.landT / 0.18); pose.jumpT = m.jumpT;
  return ev;
}

// After soft separation: keep a (non-scripted) body out of geometry at its current height.
export function fixup(e, world) {
  if (e.m.script) return;
  world.resolve(e.pos, R, null, e.y, e.h);
}
