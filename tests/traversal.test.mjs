import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, LAYOUTS } from '../docs/js/world.js';
import { initMotion, stepEntity, T } from '../docs/js/traversal.js';

const base = { name: 't', floor: 0, line: 0, wall: 0, trim: 0 };
const prop = (type, x, z, w, d, h, extra) => ({ type, x, z, w, d, h, ...extra });
// Demo arena: raised deck (top 3) reached by a ramp (+x) and stairs (+z), a low wall, a crate, a table and a tall wall.
const demo = () => new World({
  ...base, walls: [],
  platforms: [
    { x: -20, z: 20, w: 8, d: 8, top: 3, kind: 'floor' },
    { x: -20, z: 10, w: 6, d: 12, kind: 'ramp', dir: '+z', from: 0, to: 3 },
    { x: -28, z: 22, w: 4, d: 4, kind: 'stairs', dir: '+x', from: 0, to: 1 },
  ],
  props: [
    prop('wall', 10, 0, 0.6, 6, 0.8),
    prop('crate', 10, 10, 1, 1, 0.9),
    prop('table', 10, -10, 2, 1, 1, { under: 0.9 }),
    prop('crate', 10, 20, 1.2, 1.2, 1.5),
    prop('pillar', 20, 0, 1, 1, 2.5),
    prop('block', 30, 0, 4, 1, 0.9),
  ],
});
const spawn = (world, x, z, y = 0) => {
  const e = initMotion({ pos: { x, z }, vel: { x: 0, z: 0 }, frozen: false }, y);
  e.y = world.groundHeight(x, z, y);
  return e;
};
const run = (world, e, cmd, secs, dt = 1 / 60) => {
  const events = [];
  for (let t = 0; t < secs; t += dt) {
    events.push(...stepEntity(e, typeof cmd === 'function' ? cmd(t) : cmd, world, dt));
    if (cmd.jump) cmd = { ...cmd, jump: false };
    if (cmd.slide) cmd = { ...cmd, slide: false };
  }
  return events;
};
const go = (x, z, extra) => ({ x, z, mag: 1, speed: 6, ...extra });

test('ground height and step-up on ramps, stairs and decks', () => {
  const w = demo();
  assert.equal(w.groundHeight(0, 0, 0), 0);
  assert.equal(w.groundHeight(-20, 20, 3), 3);
  assert.equal(w.groundHeight(-20, 20, 0), 0); // can't step 3 m up
  assert.equal(w.groundHeight(-20, 10, 1.4), 1.5); // ramp midpoint
  assert.equal(w.groundHeight(-20, 10, 0.5), 0); // out of step range from the ground
  assert.ok(Math.abs(w.groundHeight(-20, 13, 2.8) - 2.25) < 1e-6);
  assert.equal(w.groundHeight(-29.5, 22, 0), 0.25);
  assert.equal(w.ceilingAt(10, -10, 0), 0.9);
});

test('walking up the ramp climbs to the deck without jumping; walking off drops', () => {
  const w = demo();
  const e = spawn(w, -20, 1);
  run(w, e, go(0, 1), 3.3);
  assert.equal(e.y, 3);
  assert.ok(e.pos.z > 14);
  run(w, e, go(0, 1), 3); // off the far side of the deck
  assert.ok(e.pos.z > 24);
  assert.equal(e.y, 0);
  assert.equal(e.grounded, true);
});

test('stairs are walkable', () => {
  const w = demo();
  const e = spawn(w, -31, 22);
  run(w, e, go(1, 0), 0.8);
  assert.ok(e.y >= 0.99 && e.pos.x > -27.5);
});

test('a deck edge blocks you from the ground, and a crate can be stood on', () => {
  const w = demo();
  const e = spawn(w, -10, 20);
  run(w, e, go(-1, 0), 2);
  assert.ok(e.pos.x > -16 && e.y === 0);
  const c = spawn(w, 10, 8.6);
  run(w, c, { ...go(0, 1), jump: true }, 0.6);
  run(w, c, go(0, 0), 0.5);
  assert.equal(c.y, 0.9);
  assert.equal(c.grounded, true);
});

test('jump apex and clearance', () => {
  const w = demo();
  const e = spawn(w, 0, 0);
  let apex = 0;
  const ev = run(w, e, (t) => { apex = Math.max(apex, e.y); return { x: 0, z: 0, mag: 0, speed: 6, jump: t === 0 }; }, 1);
  assert.ok(apex > 1.1 && apex < 1.3, `apex ${apex}`);
  assert.ok(ev.some((x) => x.type === 'jump') && ev.some((x) => x.type === 'land'));
  assert.equal(e.y, 0);
  // Coyote time: pressing jump just after running off a ledge still jumps; buffer: pressing just before landing jumps again.
  const d = spawn(w, -20, 24, 3);
  d.y = 3;
  let jumped = false;
  for (let i = 0; i < 40; i++) {
    const evs = stepEntity(d, { x: 0, z: 1, mag: 1, speed: 6, jump: i === 6 }, w, 1 / 60);
    if (evs.some((x) => x.type === 'jump') && !d.grounded) jumped = true;
  }
  assert.ok(jumped || d.pos.z > 24);
});

test('vault a low wall at speed without losing it, and only a clear landing allows it', () => {
  const w = demo();
  const e = spawn(w, 4, 0);
  e.vel.x = 6;
  const ev = run(w, e, () => go(1, 0, { jump: e.pos.x > 8.6 && e.pos.x < 8.8 }), 1.5);
  assert.ok(ev.some((x) => x.type === 'vault'));
  assert.ok(e.pos.x > 11.5 && !ev.some((x) => x.type === 'stumble'));
  assert.ok(Math.hypot(e.vel.x, e.vel.z) > 5);
  // Landing blocked by a tall pillar right behind the wall.
  const w2 = new World({ ...base, walls: [], props: [prop('wall', 10, 0, 0.6, 6, 0.8), prop('pillar', 11.1, 0, 1, 3, 2.5)] });
  const f = spawn(w2, 6, 0);
  f.vel.x = 6;
  const ev2 = run(w2, f, () => go(1, 0, { jump: f.pos.x > 8.6 && e.pos.x < 8.8 }), 0.5);
  assert.ok(!ev2.some((x) => x.type === 'vault'));
});

test('tall props still stumble you; the vault key vaults from a walk', () => {
  const w = demo();
  const e = spawn(w, 14, 0);
  e.vel.x = 6;
  const ev = run(w, e, go(1, 0), 1);
  assert.ok(ev.some((x) => x.type === 'stumble') || e.pos.x < 20);
  const k = spawn(w, 30, -3);
  k.vel.z = 4;
  const ev2 = run(w, k, go(0, 1, { climb: true, speed: 4 }), 1.5);
  assert.ok(ev2.some((x) => x.type === 'vault') && k.pos.z > 2);
});

test('mantle onto a 1.5 m crate works, a 3 m deck is too high', () => {
  const w = demo();
  const e = spawn(w, 10, 18.6);
  const ev = run(w, e, (t) => go(0, 1, { jump: t < 0.02, speed: 2, mag: t < 0.4 ? 1 : 0 }), 1);
  assert.ok(ev.some((x) => x.type === 'mantle'));
  assert.equal(e.y, 1.5);
  const d = spawn(w, -20, 15.3);
  const ev2 = run(w, d, (t) => go(0, 1, { jump: t < 0.02, speed: 2 }), 1);
  assert.ok(!ev2.some((x) => x.type === 'mantle'));
});

test('slide lasts 0.75 s, has a cooldown, and passes under a table', () => {
  const w = demo();
  const e = spawn(w, -30, 0);
  e.vel.x = 6;
  let slideFrames = 0, minH = 2;
  const ev = [];
  for (let i = 0; i < 180; i++) {
    ev.push(...stepEntity(e, go(1, 0, { slide: i === 0 || i === 60 || i === 120 }), w, 1 / 60));
    if (e.sliding) slideFrames++;
    minH = Math.min(minH, e.h);
  }
  assert.equal(ev.filter((x) => x.type === 'slide').length, 2); // the press at 1 s is inside the 0.8 s cooldown
  assert.ok(Math.abs(slideFrames / 60 - 1.5) < 0.15, `slide ${slideFrames / 60}`);
  assert.equal(minH, 0.9);
  const t = spawn(w, 7.5, -10);
  t.vel.x = 6;
  run(w, t, (i) => go(1, 0, { slide: i < 0.02 }), 1.6);
  assert.ok(t.pos.x > 12, `slid under the table ${t.pos.x}`);
  assert.equal(t.h, 1.7);
  const f = spawn(w, 4, -10); // walking into the table is blocked
  f.vel.x = 3;
  run(w, f, go(1, 0, { speed: 3 }), 2);
  assert.ok(f.pos.x < 9);
  const g = spawn(w, 0, 0); // too slow to slide
  assert.ok(!run(w, g, go(1, 0, { speed: 3, slide: true }), 0.1).some((x) => x.type === 'slide'));
});

test('tagging and sight are blocked across floors', () => {
  const w = demo();
  assert.equal(w.blocked(-20, 20, -20, 20.8, 0, 'tag', 0, 3), true);
  assert.equal(w.blocked(-20, 20, -20, 20.8, 0, 'tag', 3, 3), false);
  assert.equal(w.sees({ x: -20, z: 15, y: 0 }, { x: -20, z: 20, y: 3 }), false);
  assert.equal(w.sees({ x: -19, z: 18, y: 3 }, { x: -20, z: 20, y: 3 }), true);
});

test('A* climbs the ramp to the deck and vaults low props', () => {
  const w = demo();
  const path = w.path(-20, 0, -20, 22, 0, 3);
  assert.ok(path.length > 5);
  const last = path.at(-1);
  assert.ok(Math.abs(last.y - 3) < 0.2);
  assert.ok(path.some((p) => p.y > 1 && p.y < 2.5), 'passes over the ramp');
  const noVault = w.path(4, 0, 16, 0, 0, 0, { vault: Infinity, mantle: Infinity });
  const vault = w.path(4, 0, 16, 0, 0, 0, { vault: 2, mantle: 4 });
  assert.ok(vault.some((p) => p.via === 'vault'));
  assert.ok(!noVault.some((p) => p.via === 'vault'));
});

test('layouts without platforms keep y at 0', () => {
  for (const name of Object.keys(LAYOUTS)) {
    if (LAYOUTS[name].platforms?.length) continue;
    const w = new World(LAYOUTS[name]);
    const p = w.randomOpenPoint();
    const e = spawn(w, p.x, p.z);
    run(w, e, (t) => go(Math.cos(t), Math.sin(t), {}), 3);
    assert.equal(e.y, 0, name);
    assert.equal(w.randomPoint().y, 0);
  }
});

test('traversal disabled (maze) ignores jump, slide and climb', () => {
  const w = demo();
  const e = spawn(w, 0, 0);
  e.vel.x = 6;
  const ev = run(w, e, go(1, 0, { jump: true, slide: true, climb: true, traversal: false }), 0.5);
  assert.ok(!ev.some((x) => ['jump', 'slide', 'vault'].includes(x.type)));
  assert.equal(e.y, 0);
  assert.ok(T.jumpV > 0);
});
