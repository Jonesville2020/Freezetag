import test from 'node:test';
import assert from 'node:assert/strict';
import { World, LAYOUTS } from '../docs/js/world.js';
import { EDGE } from '../docs/js/navgrid.js';

const chase = LAYOUTS.find((l) => l.name === 'Chase Tag Arena');
const world = new World(chase);
const { nav, N } = world;
const L = nav.L, cellX = (c) => (c % N) + 0.5 - world.half, cellZ = (c) => ((c / N) | 0) + 0.5 - world.half;
const decks = chase.platforms.filter((p) => p.kind === 'floor');
const conns = chase.platforms.filter((p) => p.kind !== 'floor');
const rect = (p) => ({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2 });

test('chase arena has stepped levels and a clear spawn circle', () => {
  const tops = new Set(decks.map((p) => p.top));
  for (const t of [0.6, 1.2, 1.8, 2.4]) assert.ok(tops.has(t), `level ${t}`);
  for (const o of chase.props) assert.ok(Math.hypot(Math.max(0, Math.abs(o.x) - o.w / 2), Math.max(0, Math.abs(o.z) - o.d / 2)) >= 3, `spawn ${o.type}`);
  for (const p of chase.platforms) assert.ok(Math.hypot(Math.max(0, Math.abs(p.x) - p.w / 2), Math.max(0, Math.abs(p.z) - p.d / 2)) >= 3, 'platform near spawn');
});

test('chase arena stairs and ramps are walkable slopes', () => {
  for (const p of conns) {
    const run = p.dir.endsWith('x') ? p.w : p.d, rise = Math.abs(p.to - p.from);
    if (p.kind === 'ramp') assert.ok(rise / run <= 0.45, `ramp ${p.x},${p.z}`);
    else assert.ok(rise / p.steps <= 0.25 && run / p.steps >= 0.5, `stairs ${p.x},${p.z}`);
  }
});

test('chase arena has vault, slide-under and climb obstacles within budget', () => {
  assert.ok(chase.props.filter((p) => p.traverse === 'vault').length >= 12);
  assert.ok(chase.props.filter((p) => p.under >= 0.9).length >= 4);
  assert.ok(chase.props.filter((p) => p.traverse === 'climb').length >= 4);
  assert.ok(chase.props.filter((p) => !p.soft).length <= 70);
});

test('every deck is reachable on foot from the centre and has two connectors', () => {
  const seen = new Uint8Array(N * N * L), start = (((N / 2) | 0) * N + ((N / 2) | 0)) * L, stack = [start];
  seen[start] = 1;
  while (stack.length) {
    const cur = stack.pop();
    for (let e = nav.start[cur]; e < nav.start[cur + 1]; e++) {
      if (nav.kind[e] === EDGE.drop) continue;
      const n = nav.to[e];
      if (!seen[n]) { seen[n] = 1; stack.push(n); }
    }
  }
  for (const d of decks.filter((p) => p.top > 0)) {
    const r = rect(d);
    let hit = 0;
    for (let c = 0; c < N * N; c++) for (let s = 1; s < L; s++) {
      const n = c * L + s, x = cellX(c), z = cellZ(c);
      if (nav.open[n] && seen[n] && Math.abs(nav.h[n] - d.top) < 0.3 && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) hit++;
    }
    assert.ok(hit >= 3, `deck ${d.x},${d.z} top ${d.top} unreachable`);
    const touching = conns.filter((q) => {
      const a = rect(q), gx = Math.max(a.x0, r.x0) <= Math.min(a.x1, r.x1) + 0.05, gz = Math.max(a.z0, r.z0) <= Math.min(a.z1, r.z1) + 0.05;
      return gx && gz && [q.from, q.to].some((v) => Math.abs(v - d.top) < 0.01);
    });
    assert.ok(touching.length >= 2, `deck ${d.x},${d.z} has ${touching.length} connectors`);
  }
});

test('chase arena has 2-3 m gaps between decks at different heights', () => {
  let gaps = 0;
  for (const a of decks) for (const b of decks) {
    if (a === b || a.top === b.top || Math.abs(a.top - b.top) > 1.0 && a.top < b.top) continue;
    const ra = rect(a), rb = rect(b);
    const gx = Math.max(ra.x0 - rb.x1, rb.x0 - ra.x1), gz = Math.max(ra.z0 - rb.z1, rb.z0 - ra.z1);
    const overlapX = Math.min(ra.x1, rb.x1) - Math.max(ra.x0, rb.x0), overlapZ = Math.min(ra.z1, rb.z1) - Math.max(ra.z0, rb.z0);
    if ((gx >= 2 && gx <= 3 && overlapZ > 2) || (gz >= 2 && gz <= 3 && overlapX > 2)) gaps++;
  }
  assert.ok(gaps >= 4, `gaps ${gaps}`);
});
