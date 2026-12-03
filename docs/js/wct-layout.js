// Chase Tag Arena: a pro chase-tag style sports hall. Two halves (the east half is rotated 180 degrees for the west),
// a clear central lane with the spawn circle, and a modular course of padded decks, tube stairs, ramps, vault gates,
// slide-under bars and 2-3 m jumps between decks. Levels: 0.6 / 1.2 / 1.8 stepped decks and a 2.4 m bridge.
// Every deck is reachable on foot (stairs / ramps); the gaps are optional shortcuts. Schema: docs/js/world.js, heightfield.js.
import { PROP_TYPES } from './props.js?v=render3';
import { WCT_TYPES, DECK_TOP, DECK_SIDE, STAIR_TOP, RAMP_TOP, BLACK, WHITE } from './wct-props.js?v=wct2';

// `w`/`d` default to the type's footprint (explicit values are world footprints); `y` stands a prop on a platform.
function P(type, x, z, o = {}) {
  const def = WCT_TYPES[type] ?? PROP_TYPES[type];
  const swap = o.rot === 90 || o.rot === 270;
  const { w = swap ? def.d : def.w, d = swap ? def.w : def.d, h = def.h, ...rest } = o;
  const p = { type, x, z, w, d, h, ...rest };
  if (def.sight === false && p.sight === undefined) p.sight = false;
  const traverse = def.auto ? (h <= 1.0 ? 'vault' : h <= 1.6 ? 'climb' : undefined) : def.traverse;
  if (traverse && p.traverse === undefined) p.traverse = traverse;
  if (type === 'chaseBar') p.under = 0.9;
  if (type === 'chaseTable') p.under = 0.9;
  return p;
}
const decor = (type, x, z, o = {}) => ({ type, x, z, w: WCT_TYPES[type].w, d: WCT_TYPES[type].d, ...o });
const rail = (x, z, len, y, alongZ = true) => P('chaseRail', x, z, alongZ ? { rot: 90, w: 0.16, d: len, y } : { w: len, d: 0.16, y });

const deck = (x, z, w, d, top, o = {}) => ({ kind: 'floor', x, z, w, d, top, bottom: 0, color: DECK_TOP, sideColor: DECK_SIDE, ...o });
const stairs = (x, z, w, d, dir, from, to, steps) => ({ kind: 'stairs', x, z, w, d, dir, from, to, steps, color: STAIR_TOP, sideColor: BLACK });
const ramp = (x, z, w, d, dir, from, to) => ({ kind: 'ramp', x, z, w, d, dir, from, to, color: RAMP_TOP });
const FLIP = { '+x': '-x', '-x': '+x', '+z': '-z', '-z': '+z' };

// ---- east half (x > 0); the west half is this rotated 180 degrees about the centre ----------------
const BRIDGE = 2.4;
const eastPlatforms = [
  // south-east: stepped deck run 0.6 -> 1.2 -> 1.8, then up to the bridge
  stairs(10.2, 25, 2.4, 6, '+x', 0, 0.6, 3), deck(14.2, 25, 5.6, 6, 0.6),
  stairs(18.2, 25, 2.4, 6, '+x', 0.6, 1.2, 3), deck(22.2, 25, 5.6, 6, 1.2),
  stairs(26.2, 25, 2.4, 6, '+x', 1.2, 1.8, 3), deck(29.7, 25, 4.6, 6, 1.8),
  stairs(29.5, 20.5, 4.5, 3, '-z', 1.8, BRIDGE, 3),
  stairs(14, 20.5, 3, 3, '+z', 0, 0.6, 3), ramp(22.25, 19.5, 3.5, 5, '+z', 0, 1.2),
  // the bridge (walk beneath), with a ramp down and a 2.5 m jump to the island
  deck(29.5, 8.5, 4.5, 21, BRIDGE, { bottom: 2.05 }), ramp(24.5, 0, 5.5, 4, '+x', 0, BRIDGE),
  deck(22, 10.5, 5, 5, 1.8), stairs(17.25, 10.5, 4.5, 4, '+x', 0, 1.8, 9), ramp(22, 5.75, 3, 4.5, '+z', 0, 1.8),
  // north-east: caged deck with stairs and a ramp, island across a gap, long deck across the bridge gap
  deck(20, -20, 8, 8, 1.2), stairs(13.5, -20, 5, 4, '+x', 0, 1.2, 6), ramp(26.75, -20, 5.5, 4, '-x', 0, 1.2),
  deck(20, -28.75, 8, 4.5, 1.8), stairs(13.75, -28.5, 4.5, 3, '+x', 0, 1.8, 9), stairs(26.25, -28.5, 4.5, 3, '-x', 0, 1.8, 9),
  deck(29, -10.75, 4, 12.5, 1.8), stairs(24.5, -9.5, 5, 3, '+x', 0, 1.8, 9), stairs(24.5, -14.5, 5, 3, '+x', 0, 1.8, 9),
];

const eastProps = [
  // lane gauntlet beside the central lane
  P('chaseBox', 8.6, -23.5, { h: 1.4 }), P('chaseBar', 9.2, -18, { rot: 90 }), P('chaseBox', 8.4, -12.5, { h: 0.6 }),
  P('chaseGate', 9, -8.5, { rot: 90 }), P('chaseTable', 9.5, -3.2, { rot: 90 }), P('chaseBox', 8.5, 2.5),
  P('chaseGate', 9, 7, { rot: 90 }), P('chaseBox', 8.5, 12, { h: 1.9 }), P('chaseBar', 9.2, 16.5, { rot: 90 }),
  // plaza
  P('chaseBox', 13, -10, { h: 1.9 }), P('chaseBox', 14.4, -10, { h: 0.6 }), P('chaseGate', 17.5, -12.5),
  P('chaseNet', 14.5, -5), P('chaseBox', 17.5, -4.5, { h: 0.6 }), P('chaseBox', 18.7, -4.5, { h: 1.0 }), P('chaseBox', 20.3, -4.5, { h: 1.4 }),
  P('chaseTable', 14, 2), P('chaseBar', 16.5, 6), P('chaseBench', 12.5, 12), P('chaseBox', 14, 16.5, { h: 1.9 }), P('chaseGate', 17.5, 15.5),
  P('chaseBox', 24.5, 14), P('chaseBox', 31.2, -24.5, { h: 1.9 }),
  // lane ends
  P('chaseGate', 1.5, 25.5), P('chaseBox', -2.5, 27.5),
  // on the decks
  P('chaseBox', 14.2, 25, { y: 0.6, h: 0.6 }), P('chaseBench', 22.2, 25, { y: 1.2, rot: 90 }), P('chaseGate', 29.7, 25, { y: 1.8, rot: 90 }),
  P('chaseTable', 20, -20, { y: 1.2 }), P('chaseBox', 20, -28.75, { y: 1.8, h: 0.6 }), P('chaseBox', 28.2, -10.75, { y: 1.8, h: 0.6 }),
  P('chaseBox', 22, 10.5, { y: 1.8, h: 0.6 }),
  rail(31.65, 8.5, 19.5, BRIDGE), rail(27.1, 5, 4, BRIDGE), rail(27.1, 16.25, 3.5, BRIDGE),
];

const eastZones = [{ type: 'sand', x: 13, z: -2.5, w: 4, d: 3, slow: 0.6 }, { type: 'sand', x: 18, z: 20, w: 4, d: 3, slow: 0.6 }];

const turnPlatform = (p) => ({ ...p, x: -p.x, z: -p.z, dir: p.dir ? FLIP[p.dir] : p.dir });
const turnProp = (p) => ({ ...p, x: -p.x, z: -p.z, rot: (((p.rot ?? 0) + 180) % 360) });
const turnZone = (z) => ({ ...z, x: -z.x, z: -z.z });

const platforms = [...eastPlatforms, ...eastPlatforms.map(turnPlatform)];
const props = [...eastProps, ...eastProps.map(turnProp)];
const zones = [...eastZones, ...eastZones.map(turnZone)];

// Visual-only tube frames and handrails derived from the platforms.
const frames = platforms.map((p) => (p.kind === 'floor'
  ? decor('chaseFrame', p.x, p.z, { w: p.w, d: p.d, top: p.top, bottom: p.bottom })
  : decor('chaseHand', p.x, p.z, { w: p.w, d: p.d, dir: p.dir, from: p.from, to: p.to })));

const stands = [
  decor('chaseStands', 0, -39.2, { w: 66, d: 8.5, h: 3.4, rot: 0 }), decor('chaseStands', 0, 39.2, { w: 66, d: 8.5, h: 3.4, rot: 180 }),
  decor('chaseStands', 39.2, 0, { w: 8.5, d: 66, h: 3.4, rot: 270 }), decor('chaseStands', -39.2, 0, { w: 8.5, d: 66, h: 3.4, rot: 90 }),
];

export const chase = {
  name: 'Chase Tag Arena',
  floor: 0xc9ced6, line: WHITE, wall: 0x1a1d25, trim: 0xd8322c, theme: 'chase',
  platformTop: DECK_TOP, platformSide: DECK_SIDE,
  walls: [],
  props,
  platforms,
  zones,
  decor: [
    decor('chaseCourt', 0, 0),
    ...zones.map((z) => decor('chaseMat', z.x, z.z, { w: z.w, d: z.d })),
    ...frames,
    ...stands,
    decor('chaseLed', 0, -31.9, { w: 62, rot: 0 }), decor('chaseLed', 0, 31.9, { w: 62, rot: 180 }),
    decor('chaseLed', 31.9, 0, { w: 0.06, d: 62, rot: 270 }), decor('chaseLed', -31.9, 0, { w: 0.06, d: 62, rot: 90 }),
    decor('chaseScreen', 0, -45, { rot: 0, lift: 7 }), decor('chaseScreen', 0, 45, { rot: 180, lift: 7 }),
    decor('chaseTruss', 0, -36.5, { w: 60, d: 1 }), decor('chaseTruss', 0, 36.5, { w: 60, d: 1 }),
    decor('chaseTruss', 36.5, 0, { w: 1, d: 60, rot: 90 }), decor('chaseTruss', -36.5, 0, { w: 1, d: 60, rot: 90 }),
    decor('chaseHall', 0, 0, { w: 100, d: 100 }),
  ],
};
