// Multi-layer navigation graph: every 1 m cell has a ground node plus one node per platform surface above it.
// Edges: walk (step height <= STEP_UP, includes ramps and stairs), vault (over a low prop), mantle (up a ledge)
// and drop (off a ledge). Special edges cost extra so CPUs only use them when they save real distance.
import { STEP_UP, STAND_H, blocksAt, groundHeight, ceilingAt, platformHeight } from './heightfield.js?v=trav1';

const CLEAR = 0.8;
const MAX_LAYERS = 4, MANTLE_MAX = 1.9, DROP_MAX = 3.5, VAULT_SPAN = 4;
export const EDGE = { walk: 0, vault: 1, mantle: 2, drop: 3 };
export const EDGE_NAMES = ['walk', 'vault', 'mantle', 'drop'];
const D8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
const CARD = [1, 3, 4, 6]; // indices of the four cardinal directions in D8

// 0 = standable at (x, z, y); 1 = blocked only by vaultable props; 2 = blocked (or no headroom).
export function cellStatus(world, x, z, y) {
  if (Math.abs(x) >= world.half - 0.7 || Math.abs(z) >= world.half - 0.7) return 2;
  let status = 0;
  for (const o of world.nearby(x, z, 0.9)) {
    const cx = Math.max(o.minX, Math.min(x, o.maxX)), cz = Math.max(o.minZ, Math.min(z, o.maxZ));
    if ((x - cx) ** 2 + (z - cz) ** 2 >= CLEAR * CLEAR || !blocksAt(o, cx, cz, y, STAND_H)) continue;
    if (o.kind === 'prop' && o.vault) status = 1; else return 2;
  }
  if (status === 0 && ceilingAt(world, x, z, y) < y + STAND_H) return 2;
  return status;
}

export function buildNav(world) {
  const N = world.N, cells = N * N;
  const L = world.platforms.length ? MAX_LAYERS : 1;
  const h = new Float32Array(cells * L).fill(NaN), open = new Uint8Array(cells * L);
  const cx = (i) => i + 0.5 - world.half, cz = (j) => j + 0.5 - world.half;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const c = j * N + i, x = cx(i), z = cz(j);
    h[c * L] = groundHeight(world, x, z, 0);
    open[c * L] = world.open[c];
    if (L === 1) continue;
    const heights = [];
    for (const p of world.platforms) {
      if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue;
      const v = platformHeight(p, x, z);
      if (v > h[c * L] + 0.15 && !heights.some((q) => Math.abs(q - v) < 0.15)) heights.push(v);
    }
    heights.sort((a, b) => a - b);
    for (let s = 1; s < L && s - 1 < heights.length; s++) {
      h[c * L + s] = heights[s - 1];
      open[c * L + s] = cellStatus(world, x, z, heights[s - 1]) === 0 ? 1 : 0;
    }
  }

  // Walkable neighbour of node (cell, slot) in cell nb: the open slot closest in height, within a step.
  const walkNode = (nb, ha) => {
    let best = -1, bd = STEP_UP + 1e-6;
    for (let s = 0; s < L; s++) {
      const n = nb * L + s;
      if (!open[n]) continue;
      const d = Math.abs(h[n] - ha);
      if (d <= bd) { bd = d; best = n; }
    }
    return best;
  };
  const start = new Int32Array(cells * L + 1), to = [], kind = [], dh = [], span = [];
  for (let n = 0; n < cells * L; n++) {
    start[n] = to.length;
    if (!open[n]) continue;
    const c = (n / L) | 0, i = c % N, j = (c / N) | 0, ha = h[n];
    const walk = D8.map(([di, dj]) => {
      const ni = i + di, nj = j + dj;
      return ni < 0 || nj < 0 || ni >= N || nj >= N ? -1 : walkNode(nj * N + ni, ha);
    });
    D8.forEach(([di, dj], k) => {
      if (walk[k] < 0) return;
      if (di && dj) {
        const a = walk[D8.findIndex(([x, y]) => x === di && y === 0)], b = walk[D8.findIndex(([x, y]) => x === 0 && y === dj)];
        if (a < 0 || b < 0) return;
      }
      to.push(walk[k]); kind.push(EDGE.walk); dh.push(h[walk[k]] - ha); span.push(di && dj ? Math.SQRT2 : 1);
    });
    for (const k of CARD) {
      const [di, dj] = D8[k], ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
      const nc = nj * N + ni;
      let anyWalk = walk[k] >= 0;
      for (let s = 0; s < L; s++) {
        const b = nc * L + s;
        if (!open[b]) continue;
        const d = h[b] - ha;
        if (d > STEP_UP && d <= MANTLE_MAX) { to.push(b); kind.push(EDGE.mantle); dh.push(d); span.push(1); anyWalk = true; }
        else if (d < -STEP_UP && d >= -DROP_MAX) { to.push(b); kind.push(EDGE.drop); dh.push(d); span.push(1); anyWalk = true; }
      }
      if (anyWalk || cellStatus(world, cx(ni), cz(nj), ha) !== 1) continue;
      for (let m = 2; m <= VAULT_SPAN; m++) {
        const mi = i + di * m, mj = j + dj * m;
        if (mi < 0 || mj < 0 || mi >= N || mj >= N) break;
        const st = cellStatus(world, cx(mi), cz(mj), ha);
        if (st === 1) continue;
        if (st === 0) {
          const b = walkNode(mj * N + mi, ha);
          if (b >= 0) { to.push(b); kind.push(EDGE.vault); dh.push(h[b] - ha); span.push(m); }
        }
        break;
      }
    }
  }
  start[cells * L] = to.length;
  // Per-node move cost: hazards only slow nodes at their own level, so bridges over a pond are free.
  const cost = new Float32Array(cells * L).fill(1);
  for (let n = 0; n < cells * L; n++) {
    if (!open[n]) continue;
    const c = (n / L) | 0;
    cost[n] = 1 / world.zoneSlow(cx(c % N), cz((c / N) | 0), h[n]);
  }
  return { L, h, open, cost, start, to: Int32Array.from(to), kind: Uint8Array.from(kind), dh: Float32Array.from(dh), span: Float32Array.from(span) };
}

// Node nearest (x, z) at about height y: the first open cell in rings around it (like nearestOpen), slot closest in height.
export function nodeNear(world, x, z, y = 0) {
  const nav = world.nav, N = world.N, L = nav.L;
  const [ci, cj] = world.cellOf(x, z);
  let fallback = -1;
  for (let r = 0; r < 8; r++) {
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (i < 0 || j < 0 || i >= N || j >= N || Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
      let best = -1, bd = Infinity;
      for (let s = 0; s < L; s++) {
        const n = (j * N + i) * L + s;
        if (nav.open[n] && Math.abs(nav.h[n] - y) < bd) { bd = Math.abs(nav.h[n] - y); best = n; }
      }
      if (best < 0) continue;
      if (bd <= 1.2 || L === 1) return best;
      if (fallback < 0) fallback = best;
    }
  }
  return fallback >= 0 ? fallback : (cj * N + ci) * L;
}

const DEFAULT_COST = { vault: 3, mantle: 4 };

// A* over the layered graph; returns world-space waypoints { x, z, y, via } where `via` names the edge taken to reach it.
export function findPath(world, ax, az, bx, bz, ay = 0, by = 0, opts = DEFAULT_COST) {
  const nav = world.nav, N = world.N, L = nav.L, total = N * N * L;
  const start = nodeNear(world, ax, az, ay), goal = nodeNear(world, bx, bz, by);
  const vaultCost = opts.vault ?? 3, mantleCost = opts.mantle ?? 4;
  const g = new Float32Array(total).fill(Infinity), from = new Int32Array(total).fill(-1), via = new Uint8Array(total);
  const closed = new Uint8Array(total);
  const gc = (goal / L) | 0, gi = gc % N, gj = (gc / N) | 0;
  const heap = [[0, start]];
  g[start] = 0;
  const push = (item) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const [, cur] = pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goal) break;
    for (let e = nav.start[cur]; e < nav.start[cur + 1]; e++) {
      const n = nav.to[e], k = nav.kind[e];
      if (closed[n]) continue;
      let extra = 0;
      if (k === EDGE.vault) extra = vaultCost;
      else if (k === EDGE.mantle) extra = mantleCost + 2 * nav.dh[e];
      else if (k === EDGE.drop) extra = 1 - 0.4 * nav.dh[e];
      if (extra === Infinity) continue;
      const nc = (n / L) | 0;
      const cost = g[cur] + nav.span[e] * (nav.cost[n] + nav.cost[cur]) / 2 + extra;
      if (cost < g[n]) {
        g[n] = cost; from[n] = cur; via[n] = k;
        push([cost + Math.hypot(gi - (nc % N), gj - ((nc / N) | 0)), n]);
      }
    }
  }
  if (from[goal] === -1 && goal !== start) return [];
  const out = [];
  for (let n = goal; n !== -1 && n !== start; n = from[n]) {
    const c = (n / L) | 0;
    out.push({ x: (c % N) + 0.5 - world.half, z: ((c / N) | 0) + 0.5 - world.half, y: nav.h[n], via: EDGE_NAMES[via[n]] });
  }
  return out.reverse();
}
