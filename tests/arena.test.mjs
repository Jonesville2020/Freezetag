import test from 'node:test';
import assert from 'node:assert/strict';
import { World, LAYOUTS } from '../docs/js/world.js';
import { EDGE } from '../docs/js/navgrid.js';

const arena = LAYOUTS.find((l) => l.name === 'Indoor Arena');
const world = new World(arena);
const { nav, N } = world;
const L = nav.L, cellX = (c) => (c % N) + 0.5 - world.half, cellZ = (c) => ((c / N) | 0) + 0.5 - world.half;

test('arena has two levels above the floor and a clear spawn circle', () => {
  const tops = new Set(arena.platforms.map((p) => p.top ?? p.to));
  assert.ok([...tops].some((t) => t >= 2.3 && t <= 2.5));
  assert.ok([...tops].some((t) => t >= 4.4));
  for (const o of [...arena.props, ...arena.walls.map(([x, z, w, d]) => ({ x, z, w, d }))]) {
    assert.ok(Math.hypot(Math.max(0, Math.abs(o.x) - o.w / 2), Math.max(0, Math.abs(o.z) - o.d / 2)) >= 3, `spawn circle ${o.type}`);
  }
});

test('arena stairs and ramps are walkable slopes', () => {
  for (const p of arena.platforms.filter((q) => q.kind === 'stairs' || q.kind === 'ramp')) {
    const run = p.dir.endsWith('x') ? p.w : p.d, rise = Math.abs(p.to - p.from);
    if (p.kind === 'ramp') assert.ok(rise / run <= 0.45, `ramp slope ${p.x},${p.z}`);
    else assert.ok(rise / p.steps <= 0.25 && run / p.steps >= 0.5, `stairs ${p.x},${p.z}`);
  }
});

test('arena has vaultable and slide-under props', () => {
  assert.ok(arena.props.filter((p) => p.traverse === 'vault' && p.h <= 1.1).length >= 8);
  assert.ok(arena.props.filter((p) => p.under >= 0.9).length >= 2);
});

function reach(from, allowDrops) {
  const seen = new Uint8Array(N * N * L), stack = [from];
  seen[from] = 1;
  while (stack.length) {
    const cur = stack.pop();
    for (let e = nav.start[cur]; e < nav.start[cur + 1]; e++) {
      if (!allowDrops && nav.kind[e] === EDGE.drop) continue;
      const n = nav.to[e];
      if (!seen[n]) { seen[n] = 1; stack.push(n); }
    }
  }
  return seen;
}

const areas = {
  westDeck: (x, z) => x < -26.5 && z > -24 && z < 24,
  eastDeck: (x, z) => x > 26.5 && z > -18 && z < 24,
  northDeck: (x, z) => z < -26.5 && Math.abs(x) < 20,
  bridgeS: (x, z) => Math.abs(z - 9) < 1 && Math.abs(x) < 20,
  bridgeN: (x, z) => Math.abs(z + 9) < 1 && Math.abs(x) < 20,
  tower: (x, z) => x > 25 && z < -24,
};

test('every deck, bridge and the tower is reachable from the centre by walking and climbing', () => {
  const seen = reach(world.nav.start.length && (((N / 2) | 0) * N + ((N / 2) | 0)) * L, false);
  for (const [name, inside] of Object.entries(areas)) {
    let hit = 0;
    for (let c = 0; c < N * N; c++) for (let s = 1; s < L; s++) {
      const n = c * L + s;
      if (nav.open[n] && nav.h[n] > 2 && inside(cellX(c), cellZ(c)) && seen[n]) hit++;
    }
    assert.ok(hit >= 3, `${name} unreachable`);
  }
});

test('every deck area has at least two separate ways down', () => {
  for (const [name, inside] of Object.entries(areas)) {
    if (name.startsWith('bridge')) continue;
    const exits = new Set();
    for (let c = 0; c < N * N; c++) for (let s = 1; s < L; s++) {
      const n = c * L + s;
      if (!nav.open[n] || nav.h[n] < 2 || !inside(cellX(c), cellZ(c))) continue;
      for (let e = nav.start[n]; e < nav.start[n + 1]; e++) {
        const t = nav.to[e];
        if (nav.h[t] < nav.h[n] - 0.9 && nav.h[t] < 3.5 || nav.kind[e] === EDGE.walk && nav.h[t] < nav.h[n] - 0.1 && !inside(cellX((t / L) | 0), cellZ((t / L) | 0))) {
          exits.add(`${Math.floor(cellX(c) / 4)},${Math.floor(cellZ(c) / 4)}`);
        }
      }
    }
    assert.ok(exits.size >= 2, `${name} exits ${exits.size}`);
  }
});
