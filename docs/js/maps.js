// Arena layouts. See the schema notes in docs/js/world.js and prop builders in docs/js/props.js.
// Rectangles are centred: [x, z, width, depth] in metres; the arena spans -32..32 on both axes.
import { PROP_TYPES } from './props.js?v=render3';
import './park-props.js?v=park1';
import './ambient-props.js?v=amb1';
import { SIGN } from './warehouse-props.js?v=wh2';
import './harbor-props.js?v=hb1';
import './city-props.js?v=city1';
import './metro-props.js?v=metro1';
import { arena } from './arena-layout.js?v=arena2';
import { chase } from './wct-layout.js?v=wct2';

// Prop helper: fills size/height/hints from PROP_TYPES. `rot` (0/90/180/270) is visual and swaps the default footprint.
function P(type, x, z, o = {}) {
  const def = PROP_TYPES[type];
  const swap = o.rot === 90 || o.rot === 270;
  const { w = swap ? def.d : def.w, d = swap ? def.w : def.d, h = def.h, ...rest } = o;
  const p = { type, x, z, w, d, h, ...rest };
  if (def.soft) p.soft = true;
  if (def.sight === false && p.sight === undefined) p.sight = false;
  const traverse = def.auto ? (h <= 1.0 ? 'vault' : h <= 1.6 ? 'climb' : undefined) : def.traverse;
  if (traverse && p.traverse === undefined) p.traverse = traverse;
  return p;
}
const row = (type, x, z, n, dx, dz, o = {}) => Array.from({ length: n }, (_, i) => P(type, x + dx * i, z + dz * i, o));
const decor = (type, x, z, o = {}) => ({ type, x, z, w: PROP_TYPES[type].w, d: PROP_TYPES[type].d, ...o });
const ZONE_DECOR = { mud: 'mudPatch', puddle: 'puddlePatch', sand: 'sandPatch', leaves: 'leafPile' };

// Slow patches also get a nicer visual decor entry with identical bounds.
function layout({ zones = [], decor: extra = [], props = [], ...rest }) {
  const zs = zones.map(([type, x, z, w, d, slow = 0.5, y, kind]) => ({ type, x, z, w, d, slow, ...(y === undefined ? {} : { y }), ...(kind ? { kind, custom: true } : {}) }));
  return {
    ...rest,
    props: props.flat(),
    zones: zs,
    decor: [...zs.map((q) => (q.kind ? { type: 'cityHazard', x: q.x, z: q.z, w: q.w, d: q.d, kind: q.kind, y: q.y ?? 0 } : { type: ZONE_DECOR[q.type], x: q.x, z: q.z, w: q.w, d: q.d })), ...extra.flat()],
  };
}

// Pocket courtyard: back wall + two side walls, open towards `open` (+1 = south, -1 = north).
const pocket = (x, z, open) => [
  [x, z, 7, 1.5],
  [x - 3.25, z + open * 2.75, 1.5, 5.5],
  [x + 3.25, z + open * 2.75, 1.5, 5.5],
];

const street = layout({
  name: 'Street Circuit',
  floor: 0x679b7d, line: 0xe7f4ce, wall: 0xe6c6a4, trim: 0x947b6d, theme: 'street',
  walls: [
    [-21, -22, 14, 8], [21, -22, 14, 8], [-21, 22, 14, 8], [21, 22, 14, 8],
    [-29, 0, 6, 12], [29, 0, 6, 12], [0, -29, 12, 6], [0, 29, 12, 6],
    ...pocket(-10.5, -15, 1), ...pocket(10.5, -15, 1), ...pocket(-10.5, 15, -1), ...pocket(10.5, 15, -1),
  ],
  platforms: [
    // fire escape on the NE block: stairs up to a landing at 2.0 m (mantle from there onto nothing, but it is a lookout)
    { x: 13.2, z: -23, w: 1.6, d: 4, top: 2.0, bottom: 1.8, kind: 'floor', color: 0x4a5058 },
    { x: 13.2, z: -19.9, w: 1.6, d: 2.2, top: 2.0, kind: 'stairs', dir: '-z', color: 0x4a5058 },
    // loading dock on the SW block at 1.0 m with stairs
    { x: -12.8, z: 22.6, w: 2.4, d: 6, top: 1.0, kind: 'floor', color: 0x8c8f93 },
    { x: -12.8, z: 18.6, w: 1.6, d: 2.0, top: 1.0, kind: 'stairs', dir: '+z', color: 0x8c8f93 },
  ],
  props: [
    // parked cars, nose along the traffic direction of their kerb
    P('cityCar', -17, -4.2, { rot: 90 }), P('cityCar', -22.2, 4.2, { rot: 270 }), P('cityCar', 17, 4.2, { rot: 270 }), P('cityCar', 22.2, -4.2, { rot: 90 }),
    P('cityCar', 4.2, -22), P('cityCar', -4.2, 22, { rot: 180 }), P('cityVan', 4.2, 19.5), P('cityVan', -4.2, -19, { rot: 180 }),
    P('cityBusStop', -21, -8.2), P('cityBusStop', -21, 8.2, { rot: 180 }),
    P('foodTruck', 23, 11), P('truckAwning', 25.3, 11),
    P('signalPole', 6.2, 6.2, { axis: 0, rot: 0 }), P('signalPole', -6.2, -6.2, { axis: 0, rot: 180 }),
    P('signalPole', -6.2, 6.2, { axis: 1, rot: 270 }), P('signalPole', 6.2, -6.2, { axis: 1, rot: 90 }),
    P('cityLamp', -10.5, -7.2), P('cityLamp', 10.5, -7.2), P('cityLamp', -10.5, 7.2), P('cityLamp', 10.5, 7.2),
    // pocket hideouts
    P('bush', -10.5, -12.4), P('bin', -12.3, -13.5), P('bush', 10.5, -12.4), P('mailbox', 12.3, -13.5),
    P('bush', -10.5, 12.4), P('cityBench', -10.5, 13.7), P('cityPlanter', 10.5, 13.6, { w: 3.6 }), P('bin', 12.3, 10.9),
    // sidewalk furniture
    P('newsStand', -23.5, -13), P('crate', -27, -12), P('crate', -27, -10.8, { h: 0.8 }),
    P('jerseyBarrier', 27.5, 14), P('vending', -25.6, 13.4), P('vending', 25.6, -9.2, { rot: 180 }),
    P('cityBench', -14.5, -7.2), P('cityBench', 14.5, 7.2), P('cityBench', -14.5, 7.2), P('cityBench', 14.5, -7.2),
    P('phoneBooth', 8.5, -19.5), P('phoneBooth', -8.5, 19.5), P('cityHydrant', -5.8, 12.6), P('cityHydrant', 5.8, -12.6),
    P('hedge', 21, 17.4, { w: 8, d: 1 }), P('hedge', -21, 17.4, { w: 8, d: 1 }), P('hedge', -21, -17.4, { w: 8, d: 1 }),
    P('streetTree', -24.5, -15.8), P('streetTree', 24.5, 15.8), P('streetTree', 18, -8), P('streetTree', -16, 8),
    P('cityPlanter', -17, -12.5, { rot: 90 }), P('cityPlanter', 17, 12.5, { rot: 90 }),
    P('cityDumpster', 18, -12.8), P('cityDumpster', -18, 12.8, { rot: 180 }), P('cityDumpster', 10.5, -23), P('cityDumpster', -10.5, 23, { rot: 180 }),
    P('cityBollard', 8, -8), P('cityBollard', -8, 8), P('cityBollard', 8, 8), P('cityBollard', -8, -8),
    P('mailbox', -6.4, 11.4), P('mailbox', 6.4, -11.4),
  ],
  zones: [
    ['puddle', -12, 2.4, 3.8, 2.6, 0.5, undefined, 'puddle'], ['puddle', 12, -2.4, 3.8, 2.6, 0.5, undefined, 'puddle'],
    ['leaves', -24.5, -15.5, 5.5, 4, 0.5, undefined, 'leaves'], ['leaves', 24.5, 15.5, 5.5, 4, 0.5, undefined, 'leaves'],
    ['sand', 17, 16.5, 3.4, 2.6, 0.5, undefined, 'sand'], ['mud', -3, -12, 3, 2, 0.5, undefined, 'oil'],
  ],
  decor: [
    decor('cityGround', 0, 0),
    decor('cityFacade', -21, -22, { faces: { '+x': 'brick', '-x': 'brick', '+z': 'shop', '-z': 'brick' }, colour: 0xd9a98a }),
    decor('cityFacade', 21, -22, { faces: { '-x': 'shop', '+z': 'shop', '+x': 'brick', '-z': 'brick' }, colour: 0xc9b58f }),
    decor('cityFacade', -21, 22, { faces: { '+x': 'shop', '-z': 'shop', '-x': 'brick', '+z': 'brick' }, colour: 0xb8c4a8 }),
    decor('cityFacade', 21, 22, { faces: { '-x': 'shop', '-z': 'shop', '+x': 'brick', '+z': 'brick' }, colour: 0xd8b0a0 }),
    decor('cityFacade', -29, 0, { faces: { '+x': 'civic', '-x': 'brick' }, colour: 0xe0cfa8 }),
    decor('cityFacade', 29, 0, { faces: { '-x': 'civic', '+x': 'brick' }, colour: 0xc4cfd8 }),
    decor('cityFacade', 0, -29, { faces: { '+z': 'shop', '-z': 'brick' }, colour: 0xdcc0a4 }),
    decor('cityFacade', 0, 29, { faces: { '-z': 'shop', '+z': 'brick' }, colour: 0xc8c0d8 }),
    ...[[-10.5, -15, 1], [10.5, -15, 1], [-10.5, 15, -1], [10.5, 15, -1]].map(([x, z, o]) => decor('cityFacade', x, z, { w: 7, d: 1.5, height: 3.4, faces: { [o > 0 ? '+z' : '-z']: 'brick' }, colour: 0xcdb59c })),
    decor('landingRails', 13.2, -23, { w: 1.6, d: 4, sides: '-x,+z,-z', ladder: true }),
    decor('stairRails', 13.2, -19.9, { w: 1.6, d: 2.2 }),
    decor('dockDress', -12.8, 22.6, { w: 2.4, d: 6 }),
    decor('cityBackdrop', 0, 0, { sky: [0x5f93c8, 0xa9cbe6, 0xf3e3c8], sun: [-70, 55, 50, 8] }),
    decor('cityLife', 0, 0),
  ],
});

const metro = layout({
  name: 'Metro Plaza',
  floor: 0x889da2, line: 0xf0f0d7, wall: 0xd7d6c6, trim: 0x879a9a, theme: 'plaza',
  walls: [
    [-25, -25, 8, 6], [25, -25, 8, 6], [-25, 25, 8, 6], [25, 25, 8, 6],
    [-29, 0, 6, 8], [29, 0, 6, 8], [0, -29, 8, 6], [0, 29, 8, 6],
  ],
  platforms: [
    // raised stage with a ramp on its west end and steps on the south side
    { x: 19, z: -10.5, w: 6, d: 3, top: 0.9, kind: 'floor', color: 0x9a8f80 },
    { x: 14.9, z: -10.5, w: 2.2, d: 3, top: 0.9, kind: 'ramp', dir: '+x', color: 0x9a8f80 },
    { x: 21.4, z: -8.4, w: 1.6, d: 1.2, top: 0.9, kind: 'stairs', dir: '-z', color: 0x9a8f80 },
  ],
  props: [
    // pillar cloister ring around the central square
    [-4.8, -1.6, 1.6, 4.8].flatMap((a) => [P('pillar', -15, a), P('pillar', 15, a), P('pillar', a, -15), P('pillar', a, 15)]),
    P('statue', -15, -15), P('statue', 15, -15, { h: 2.6 }), P('statue', -15, 15, { h: 2.6 }), P('statue', 15, 15),
    P('cityBench', -8.5, 0, { rot: 90 }), P('cityBench', 8.5, 0, { rot: 90 }), P('cityBench', 0, -8.5), P('cityBench', 0, 8.5),
    P('fountain', 0, -20), P('clockTower', 0, 19.5), P('newsStand', -13, 22.5, { rot: 180 }),
    P('ticketGate', -22, -1.9), P('ticketGate', -22, 0), P('ticketGate', -22, 1.9),
    P('cafeTable', -5.2, 21.5), P('cafeTable', 5.2, 21.5), P('cafeTable', -8.2, 24.5), P('cafeTable', 8.2, 24.5),
    P('planter', -9, 19), P('planter', 9, 19),
    P('stairs', -25, 0, { rot: 90 }), P('stairs', 25, 0, { rot: 270 }), P('stairs', 0, -24.8), P('stairs', 0, 24.8, { rot: 180 }),
    P('stall', -21, -9.5, { rot: 90, w: 2, d: 3 }), P('stall', -21, 9.5, { rot: 90, w: 2, d: 3 }),
    P('stall', 21, -9.5, { rot: 270, w: 2, d: 3 }), P('stall', 21, 9.5, { rot: 270, w: 2, d: 3 }),
    P('streetTree', -20, -19.5), P('streetTree', 20, 19.5), P('streetTree', 20, -19.5), P('streetTree', -20, 19.5),
    P('cityLamp', -12, -12), P('cityLamp', 12, 12), P('cityLamp', 12, -12), P('cityLamp', -12, 12),
    P('planter', -9, -19), P('planter', 9, -19), P('lowWall', -11.5, -21, { w: 2.6, d: 0.5, rot: 90 }), P('lowWall', 11.5, -21, { w: 0.5, d: 2.6 }),
    P('bin', -7, -11), P('bin', 7, 11), P('bin', -7, 11), P('bin', 7, -11),
    P('vending', -29.6 + 6.2, -6.9), P('vending', 23.4, 6.9, { rot: 180 }),
    P('cityBollard', -11.5, -4), P('cityBollard', -11.5, 4), P('cityBollard', 11.5, -4), P('cityBollard', 11.5, 4),
    P('planter', 0, 14, { w: 2.4, d: 0.8 }),
    P('hedge', -16.8, -23, { w: 1, d: 3, soft: true }), P('hedge', 16.8, 23, { w: 1, d: 3, soft: true }),
  ],
  zones: [
    ['puddle', -6, -13, 4, 2.6, 0.5, undefined, 'puddle'], ['puddle', 7, 13, 4, 2.6, 0.5, undefined, 'puddle'], ['puddle', 17, -2, 2.6, 4, 0.5, undefined, 'puddle'],
    ['leaves', -19, 16, 4.5, 3.5, 0.5, undefined, 'leaves'], ['leaves', 19, -16, 4.5, 3.5, 0.5, undefined, 'leaves'],
  ],
  decor: [
    decor('plazaGround', 0, 0),
    decor('cityFacade', -25, -25, { height: 6, faces: { '+x': 'civic', '+z': 'civic', '-x': 'brick', '-z': 'brick' }, colour: 0xd8cdb8 }),
    decor('cityFacade', 25, -25, { height: 6, faces: { '-x': 'civic', '+z': 'civic', '+x': 'brick', '-z': 'brick' }, colour: 0xc9d2d4 }),
    decor('cityFacade', -25, 25, { height: 6, faces: { '+x': 'civic', '-z': 'civic', '-x': 'brick', '+z': 'brick' }, colour: 0xd4c8b0 }),
    decor('cityFacade', 25, 25, { height: 6, faces: { '-x': 'civic', '-z': 'civic', '+x': 'brick', '+z': 'brick' }, colour: 0xcdd4c4 }),
    decor('cityFacade', -29, 0, { height: 6, faces: { '+x': 'brick', '-x': 'brick' }, colour: 0xb9b4a6 }),
    decor('cityFacade', 29, 0, { height: 6, faces: { '-x': 'shop', '+x': 'brick' }, colour: 0xd0c4aa }),
    decor('cityFacade', 0, -29, { height: 6, faces: { '+z': 'civic', '-z': 'brick' }, colour: 0xc8cfd6 }),
    decor('cityFacade', 0, 29, { height: 6, faces: { '-z': 'civic', '+z': 'brick' }, colour: 0xd6c9b0 }),
    decor('stationCanopy', -23, 0, { w: 6, d: 9 }), decor('stageDress', 19, -10.5, { w: 6, d: 3 }),
    decor('pigeons', 3, 6), decor('pigeons', -8, -10), decor('pigeons', 6, -17),
    decor('cityBackdrop', 0, 0, { sky: [0x6f9fcf, 0xe3d3b4, 0xf7d9a8], sun: [70, 38, -40, 9, 0xffe2a8], palette: [0xb7a595, 0xc9b79f, 0xa8a8a0, 0xbfae9a, 0x9fa8b0, 0xc4a690] }),
    decor('hazard', -23.6, -7.2, { w: 0.4, d: 7 }), decor('hazard', 23.6, 7.2, { w: 0.4, d: 7 }),
    decor('bunting', -15, -3.2, { w: 3.2, d: 0.2, h: 2.45, rot: 90 }), decor('bunting', 15, 3.2, { w: 3.2, d: 0.2, h: 2.45, rot: 90 }),
    decor('bunting', -3.2, -15, { w: 3.2, d: 0.2, h: 2.45 }), decor('bunting', 3.2, 15, { w: 3.2, d: 0.2, h: 2.45 }),
    decor('flowers', -26, -20, { w: 3, d: 1.2 }), decor('flowers', 26, -20, { w: 3, d: 1.2 }),
    decor('flowers', -26, 20, { w: 3, d: 1.2 }), decor('flowers', 26, 20, { w: 3, d: 1.2 }),
    decor('flowers', -9, -22.8, { w: 2.4, d: 0.8 }), decor('flowers', 9, -22.8, { w: 2.4, d: 0.8 }),
  ],
});

// Warehouse Run: a logistics hall. North dock deck with roll-up doors and parked trailers, racking aisles (west), a
// conveyor line, a cold store, a mezzanine office with stairs + catwalk to a gantry (east), and a container yard (south-east).
const whWallCol = 0x8793a3;
const whRacks = [-17, -13, -9, -5, -1].flatMap((z, i) => [
  P('rackRun', -29, z, { w: 6, fill: [0.9, 0.55, 0.8, 0.35, 0.7][i] }), P('rackRun', -17, z, { fill: [0.6, 0.9, 0.45, 0.8, 0.5][i] }),
]);
const whSolids = [
  ...whRacks,
  P('truckRig', -16, -26.3), P('truckRig', 16, -26.3),
  P('rackRun', 12.5, -10.5, { w: 5, fill: 0.7 }),
  // conveyor line: low (vault) belts, then a tall one you slide under, then another low pair
  P('conveyor', -28, 12), P('conveyor', -18, 12), P('overConveyor', -28, 17, { under: 0.85 }), P('overConveyor', -18, 17, { under: 0.85 }),
  P('conveyor', -28, 22), P('conveyor', -18, 22),
  P('forklift', -8, 24), P('forklift', 9, -19), P('forklift', 6, 23, { rot: 180 }),
  P('palletJack', -6, 8), P('palletJack', 8, -5, { rot: 90 }), P('palletJack', -9, -20, { rot: 90 }),
  P('palletLoad', -9, 8), P('palletLoad', -10.2, 8), P('palletLoad', 8, 7), P('palletLoad', -10, -23), P('palletLoad', 3.5, 14.5), P('palletLoad', 4.7, 14.5, { h: 0.9 }),
  P('rollCart', 7, 9), P('rollCart', 10, 9), P('rollCart', -4, -9),
  P('yBollard', -6, -27), P('yBollard', 5.5, -27), P('yBollard', 12.4, -24), P('yBollard', -12.4, -24),
  P('barrel', 12, 2), P('barrel', -13, 8), P('bin', -8, 11), P('bin', 14, 12),
  P('fuelTank', -31.2, 28, { h: 1.6 }), P('fuelTank', -31.2, 26.4, { h: 1.6 }),
  // container yard: colour blocks with 2.4-3 m lanes, crates as mantle steps
  P('cargo', 26, 14, { colour: 0xc2543d }), P('cargoStack', 26, 18.4), P('cargo', 26, 23.2, { colour: 0x2f6aa8 }), P('cargo', 26, 30.8),
  P('cargo', 17.5, 14, { colour: 0x3f8a5f }), P('cargoStack', 17.5, 18.4), P('cargo', 17.5, 23.2, { colour: 0xd0a030 }), P('cargo', 17.5, 30.8),
  P('crate', 26, 12.2), P('crate', 17.5, 12.2),
  // mezzanine office + gantry (props stand on the decks)
  P('officeBlock', 27, -5.3, { y: 3 }), P('catRail', 22.06, 5.5, { rot: 90, y: 3 }), P('catRail', 22.06, -5.5, { rot: 90, y: 3 }),
  P('palletLoad', 29, 4.5, { y: 3 }), P('palletLoad', 27.5, 4.5, { y: 3, h: 0.9 }), P('palletLoad', 29, -28, { y: 3 }),
  P('steelColumn', 22.3, -8.7, { h: 2.6 }), P('steelColumn', 31.7, -8.7, { h: 2.6 }), P('steelColumn', 22.3, 6.7, { h: 2.6 }), P('steelColumn', 31.7, 6.7, { h: 2.6 }),
  P('steelColumn', 26.65, -12, { h: 2.6 }), P('steelColumn', 26.65, -20, { h: 2.6 }), P('steelColumn', 24.3, -29.7, { h: 2.6 }), P('steelColumn', 31.7, -23.3, { h: 2.6 }),
];
const whShadowRects = whSolids.filter((p) => !p.y && !['catRail', 'yBollard'].includes(p.type)).map((p) => [p.x, p.z, p.w, p.d]);
const warehouse = layout({
  name: 'Warehouse Run',
  floor: 0x8a8d94, line: 0xf2c230, wall: whWallCol, trim: 0xf2c230, theme: 'warehouse',
  walls: [[12.5, -14.5, 9, 1], [12.5, -6.5, 9, 1], [17, -10.5, 1, 7]],
  platformTop: 0xcfd3da, platformSide: 0x3a424e,
  platforms: [
    { kind: 'floor', x: 0, z: -30.5, w: 26, d: 3, top: 1.2, color: 0x7d838d, sideColor: 0x30353d },
    { kind: 'stairs', x: -10, z: -27.8, w: 2.4, d: 2.4, dir: '-z', from: 0, to: 1.2, steps: 4, color: 0xf2c230, sideColor: 0x30353d },
    { kind: 'ramp', x: 9, z: -26.5, w: 2.6, d: 5, dir: '-z', from: 0, to: 1.2, color: 0x7d838d },
    { kind: 'floor', x: 27, z: -1, w: 10, d: 16, top: 3, bottom: 2.6, color: 0xcfd3da, sideColor: 0x30353d },
    { kind: 'stairs', x: 19.5, z: -1, w: 5, d: 2.4, dir: '+x', from: 0, to: 3, steps: 8, color: 0xf2c230, sideColor: 0x30353d },
    { kind: 'floor', x: 28, z: -16, w: 3, d: 14, top: 3, bottom: 2.6, color: 0xf2c230, sideColor: 0x30353d },
    { kind: 'floor', x: 28, z: -26.5, w: 8, d: 7, top: 3, bottom: 2.6, color: 0xcfd3da, sideColor: 0x30353d },
    { kind: 'stairs', x: 21.5, z: -26.5, w: 5, d: 2.4, dir: '+x', from: 0, to: 3, steps: 8, color: 0xf2c230, sideColor: 0x30353d },
  ],
  props: [whSolids],
  zones: [['mud', -5, -22, 3.6, 2.6, 0.55], ['mud', 16, 6.5, 3.6, 2.6, 0.55], ['puddle', -10, 3, 3.6, 2.4], ['sand', 2, 28, 4.5, 2.2]],
  decor: [
    decor('whFloor', 0, 0, { base: 0x8a8d94, marks: [
      ['line', 0, -28, 0, 28, 0xf2c230, 0.16, 1.4], ['line', -30, 0, 30, 0, 0xf2c230, 0.16, 1.4],
      ['rect', -16, -26.3, 3.8, 11.6, 0xffffff, 'stroke', 0.12], ['rect', 16, -26.3, 3.8, 11.6, 0xffffff, 'stroke', 0.12],
      ['text', -16, -21.4, 'BAY 1', 1, 0xffffff], ['text', 16, -21.4, 'BAY 2', 1, 0xffffff],
      ['rect', 0, -23.2, 12, 1.2, 0xf2c230, 'hatch'],
      ['rect', -23, 17, 20.5, 15.5, 0xe8665c, 'stroke', 0.14], ['text', -23, 26.8, 'CONVEYORS', 1, 0xe8665c],
      ['rect', 22, 21.5, 19, 22, 0xf2c230, 'stroke', 0.2], ['text', 22, 9.2, 'YARD', 1.2, 0xf2c230],
      ['rect', 0, 0, 6, 6, 0xffffff, 'stroke', 0.1], ['rect', -9, 4.5, 6, 6, 0x39b36b, 'stroke', 0.12], ['text', -22, -23, 'RACKING', 1, 0xffffff],
      ['stain', -4, 14, 2.4], ['stain', 8, -12, 2], ['stain', -14, 0, 3], ['stain', 12, 16, 2.4],
    ] }),
    decor('whShadows', 0, 0, { rects: whShadowRects }),
    decor('oilSpill', -5, -22, { w: 3.6, d: 2.6 }), decor('oilSpill', 16, 6.5, { w: 3.6, d: 2.6 }),
    ...['N', 'S', 'W', 'E'].map((side) => decor('whWalls', 0, 0, { sides: [side], wallColor: whWallCol, doors: [-24, -16, -8, 0, 8, 16, 24].map((x, i) => ({ x, sill: Math.abs(x) <= 8 ? 1.2 : 0, h: 2.6, open: [0, 0, 0.6, 0, 0.35, 0, 0][i], colour: i % 2 ? 0xd9dde3 : 0xc4ccd6 })) })),
    decor('whDock', 0, -30.5, { doors: [-24, -16, 16, 24], bays: [-8, 0, 8], edge: [-13, 13] }),
    decor('whLights', 0, 0, {
      lamps: [[-22, -8], [-8, -14], [8, -2], [-4, 14], [18, -20], [-14, 24], [20, 10], [4, 26]],
      strips: [[-24, -4, 3.2, 0], [-12, -9, 3.2, 0], [-24, 7, 3.2, 0], [0, 8, 3.2, 0]],
      shafts: [[-8, 8], [8, -6], [-14, -22], [22, 18]],
    }),
    decor('whSigns', 0, 0, { list: [
      [-6, 2.0, -31.85, 0, SIGN.dock, 0.9], [6, 2.0, -31.85, 0, SIGN.dock, 0.9],
      [-31.9, 2.0, 4, Math.PI / 2, SIGN.hat, 0.8], [-31.9, 2.0, 24, Math.PI / 2, SIGN.step, 0.8],
      [31.9, 2.0, -10, -Math.PI / 2, SIGN.exit, 0.8], [31.9, 2.0, 12, -Math.PI / 2, SIGN.aid, 0.8],
      [-4, 1.5, 12, 0, SIGN.forklift, 0.7, 1, true], [3.5, 1.5, -13, 0, SIGN.wet, 0.7, 1, true], [-23, 2.4, 12, 0, SIGN.step, 0.7],
    ] }),
    decor('whYard', 0, 0, { horizon: 0x4b5a78 }),
  ],
});

// Playground Park: a city park built around a central plaza. Plaza + fountain court on the north axis, playground (NW),
// picnic & BBQ lawn (NE), pond with arched bridge (SE), hedge garden (SW), skate/basketball court (W), rock hill and grove (E).
const smooth = (pts, o = {}) => decor('parkPath', 0, 0, { pts, smooth: true, width: 2.4, ...o });
const wood = 0xd9a066, woodSide = 0xb07a48, grassTop = 0x93d17a, earth = 0x9a7b5a, concrete = 0xbdb8aa;
const park = layout({
  name: 'Playground Park',
  floor: 0x7cbf6a, line: 0xf7f3c6, wall: 0xd8b98f, trim: 0x8b6a4a, theme: 'park',
  platformTop: wood, platformSide: woodSide,
  walls: [],
  platforms: [
    // slide: tower + stairs + ramp-chute you can run up and slide down
    { x: -27, z: -27, w: 2, d: 2, top: 1.6, kind: 'floor', color: 0xf2c14e, sideColor: 0xe8665c },
    { x: -27, z: -24.8, w: 1.4, d: 2.4, kind: 'stairs', dir: '-z', from: 0, to: 1.6, color: wood, sideColor: woodSide },
    { x: -23.8, z: -27, w: 4.4, d: 1.2, kind: 'ramp', dir: '-x', from: 0, to: 1.6, color: 0xc9d6e4, sideColor: 0x9fb4cc },
    // play fort: raised deck (slide beneath it), stairs, crate step on the west side
    { x: -15, z: -19.5, w: 3.2, d: 3.2, top: 1.6, bottom: 0.95, kind: 'floor', color: wood, sideColor: 0x4f9bd9 },
    { x: -15, z: -16.7, w: 1.4, d: 2.4, kind: 'stairs', dir: '-z', from: 0, to: 1.6, color: wood, sideColor: woodSide },
    // arched bridge over the pond
    { x: 11.75, z: 20, w: 3.5, d: 2.2, kind: 'ramp', dir: '+x', from: 0, to: 1, color: wood, sideColor: woodSide },
    { x: 19.5, z: 20, w: 12, d: 2.2, top: 1, bottom: 0.7, kind: 'floor', color: wood, sideColor: woodSide },
    { x: 27.25, z: 20, w: 3.5, d: 2.2, kind: 'ramp', dir: '-x', from: 0, to: 1, color: wood, sideColor: woodSide },
    // rock hill overlook: lawn terrace with a ramp and stairs
    { x: 25, z: -4, w: 5, d: 5, top: 1.2, kind: 'floor', color: grassTop, sideColor: earth },
    { x: 20.1, z: -4, w: 4.8, d: 3.2, kind: 'ramp', dir: '+x', from: 0, to: 1.2, color: grassTop, sideColor: earth },
    { x: 25, z: -0.3, w: 1.6, d: 2.4, kind: 'stairs', dir: '-z', from: 0, to: 1.2, color: grassTop, sideColor: earth },
    // skate court: quarter-pipe and fun box
    { x: -18.6, z: -5, w: 3.2, d: 4, kind: 'ramp', dir: '+x', from: 0, to: 1.2, color: concrete, sideColor: 0x8d897c },
    { x: -24.5, z: -5, w: 2.4, d: 1.4, top: 0.45, kind: 'floor', color: concrete, sideColor: 0x8d897c },
  ],
  props: [
    // central plaza: benches ring the open spawn medallion, flower beds in the corners
    ...[[3.6, -6.9, 0], [-3.6, -6.9, 0], [3.6, 6.9, 0], [-3.6, 6.9, 0], [6.9, 3.6, 90], [6.9, -3.6, 90], [-6.9, 3.6, 90], [-6.9, -3.6, 90]].map(([x, z, rot]) => P('bench', x, z, { rot })),
    P('flowerBed', 5.2, 5.2, { w: 1.6, d: 1.6 }), P('flowerBed', -5.2, 5.2, { w: 1.6, d: 1.6 }), P('flowerBed', 5.2, -5.2, { w: 1.6, d: 1.6 }), P('flowerBed', -5.2, -5.2, { w: 1.6, d: 1.6 }),
    // fountain court (north): fountain with a bench ring, lamps
    P('parkFountain', 0, -15),
    P('bench', 4.6, -15, { rot: 90 }), P('bench', -4.6, -15, { rot: 90 }), P('bench', 2.4, -19.2), P('bench', -2.4, -19.2), P('bench', 2.4, -10.8), P('bench', -2.4, -10.8),
    P('parkLamp', 7.4, -19.5), P('parkLamp', -7.4, -19.5), P('parkLamp', 3.4, -27.5), P('parkLamp', -3.4, -27.5),
    P('parkTree', 7.8, -26, { kind: 'oak' }), P('parkTree', -7.8, -26, { kind: 'oak' }), P('parkBush', 4.5, -24), P('parkBush', -4.5, -24),
    // playground (north-west)
    P('parkMonkey', -22.5, -22), P('parkSwings', -15, -27.5), P('parkSeesaw', -24, -17),
    P('springRider', -28.5, -20.5), P('springRider', -26.2, -20.5), P('parkTunnel', -11.5, -23.5, { under: 0.9 }),
    P('crate', -17.3, -19.5), P('bench', -20.5, -12.3), P('parkBin', -10.5, -12.2),
    // picnic & BBQ lawn (north-east)
    P('parkPicnic', 13.5, -26), P('parkPicnic', 24.5, -26.5, { rot: 90 }), P('parkPicnic', 25, -18), P('parkLongTable', 15, -16, { under: 0.9 }),
    P('bbqGrill', 18.5, -23.5), P('bbqGrill', 21.2, -23.5), P('parkBin', 22.5, -21), P('parkBin', 12, -22),
    P('parkTree', 10, -29.5, { kind: 'oak' }), P('parkTree', 29, -29, { kind: 'blossom' }), P('parkTree', 11.5, -13.5, { kind: 'oak' }), P('parkTree', 29.5, -14.5, { kind: 'birch' }),
    P('parkHedge', 28.4, -18.6, { w: 1.2, d: 4.5 }), P('parkBush', 16, -29),
    // pond (south-east): stepping stones, reeds, benches, willow
    ...[[15.8, 22.6], [18.3, 23.2], [20.8, 23.5], [23.3, 23]].map(([x, z]) => P('stoneStep', x, z)),
    P('reeds', 13.8, 16.4), P('reeds', 25.6, 24.4), P('reeds', 13.6, 24.2, { w: 1.4 }),
    P('bench', 12.5, 13.2), P('bench', 26, 13.2), P('parkTree', 12.2, 27.2, { kind: 'willow' }), P('parkLamp', 10, 14.5), P('parkLamp', 29, 14.5),
    P('parkBin', 28, 26), P('parkBush', 29.5, 28.8),
    // hedge garden (south-west): maze-ish hedge pocket, statue and rose beds
    P('parkHedge', -27.5, 19, { w: 5, d: 1.2 }), P('parkHedge', -22.8, 19, { w: 2.6, d: 1.2 }), P('parkHedge', -30, 24, { w: 1.2, d: 10 }),
    P('parkHedge', -21, 22.2, { w: 1.2, d: 5.4 }), P('parkHedge', -25.5, 28.5, { w: 8, d: 1.2 }), P('parkHedge', -26, 23.5, { w: 4.2, d: 1.2 }), P('parkHedge', -24, 26, { w: 1.2, d: 3 }),
    P('parkStatue', -13, 17), P('flowerBed', -17.4, 17, { rot: 90 }), P('flowerBed', -8.6, 17, { rot: 90 }), P('flowerBed', -13, 12.6), P('flowerBed', -13, 21.4),
    P('topiary', -9.5, 12.5), P('topiary', -9.5, 25.5), P('bench', -17.5, 26.5), P('parkTree', -12, 29, { kind: 'blossom' }), P('parkTree', -16.5, 30, { kind: 'blossom' }),
    P('parkLamp', -20, 14), P('parkBin', -7.6, 13.4),
    // skate / basketball court (west)
    P('parkHoop', -29.2, -5, { rot: 90 }),
    P('parkWall', -28.5, -10), P('parkWall', -22, -10), P('parkWall', -17, -10),
    P('parkWall', -28.5, -0.5), P('parkWall', -23, -0.5), P('parkWall', -15.5, -4.5, { rot: 90 }),
    P('bench', -20.5, 1.6), P('parkBin', -12, -8.6),
    // rock hill and grove (east)
    P('parkRock', 22.2, -8.3, { w: 2.4, d: 1.8, h: 1.2 }), P('parkRock', 25, -8.4, { w: 2.2, d: 1.7, h: 1.6 }), P('parkRock', 27.8, -7.2, { w: 2, d: 2.2, h: 1.8 }),
    P('parkRock', 28.6, -3.6, { w: 1.8, d: 2, h: 1.4 }), P('parkRock', 28.4, -0.2, { w: 1.6, d: 1.4, h: 1.2 }),
    P('parkTree', 26.7, -5.7, { kind: 'oak', y: 1.2 }),
    P('parkTree', 15.5, -7.5, { kind: 'pine' }), P('parkTree', 14, -3, { kind: 'oak' }), P('parkTree', 16.2, 0, { kind: 'birch' }),
    // south centre grove and gates
    P('parkTree', -4, 22, { kind: 'oak' }), P('parkTree', 4.5, 19.5, { kind: 'pine' }), P('parkTree', 7, 26.5, { kind: 'birch' }), P('parkTree', -6.5, 28, { kind: 'pine' }),
    P('parkBush', 2.8, 27), P('parkBush', 6.5, 12), P('parkHedge', 5.5, 15.5, { w: 1.2, d: 4 }), P('parkHedge', -5.5, 10.5, { w: 4, d: 1.2 }),
    P('parkLamp', -3.2, 24.5), P('parkLamp', 3.2, 24.5), P('parkMailbox', 3.8, 29.4), P('parkMailbox', 29.6, 8.4), P('parkLamp', 12, -1.5), P('parkLamp', -12.5, 3.5),
    P('parkBin', 8, 8.8), P('parkBin', -8.4, -8.8),
  ],
  zones: [
    ['sand', -27, -14, 4.6, 3.6, 0.55], ['puddle', 19.5, 20, 8.4, 5.2, 0.5], ['leaves', 28, -22.5, 4, 3.4, 0.65], ['mud', 9, 12, 3.4, 2.6, 0.6], ['leaves', -12, 26.5, 4, 3, 0.65],
  ],
  decor: [
    // ground cover and paths first, then structure dressing
    decor('groundPatch', -20, -21.5, { w: 21, d: 19, colour: 0xc9785c }),
    decor('groundPatch', 19.5, -22, { w: 19, d: 13, colour: 0x8fd070, edge: 0x76b95a, style: 'ellipse' }),
    decor('groundPatch', -23, -5, { w: 14, d: 9.6, colour: 0x4a8f8a, style: 'court' }),
    decor('groundPatch', -13, 17, { w: 12, d: 12, colour: 0xe6dcb6, edge: 0xcfc49a, style: 'ellipse' }),
    decor('groundPatch', -25.5, 24, { w: 10, d: 10.6, colour: 0xa9d98a, edge: 0x8fc472 }),
    decor('groundPatch', 0, -15, { w: 13, d: 13, colour: 0xe6ddb8, edge: 0xcfc49a, style: 'ellipse' }),
    decor('plazaStar', 0, 0, { w: 16, d: 16 }),
    decor('parkPath', 0, 0, { pts: [[0, -21], [0, -31]], width: 2.6 }),
    decor('parkPath', 0, 0, { pts: Array.from({ length: 24 }, (_, i) => [Math.sin((i / 24) * Math.PI * 2) * 6, -15 - Math.cos((i / 24) * Math.PI * 2) * 6]), closed: true, width: 2.2 }),
    decor('parkPath', 0, 0, { pts: [[0, -8.2], [0, -9.4]], width: 2.6 }),
    smooth([[0, 8.2], [1.2, 15], [-1, 23], [0, 31]], { width: 2.6 }),
    smooth([[-8.2, 0], [-13, 2], [-19, 4.5], [-25, 4.8], [-31, 3]], { width: 2.6 }),
    smooth([[8.2, 0], [14, 2], [20, 5], [26, 5], [31, 3.5]], { width: 2.6 }),
    smooth([[-5.9, -15], [-11, -14.6], [-17, -14.3], [-21, -14.5]]),
    smooth([[5.9, -15], [11, -17], [16, -20.2], [22, -21.8], [27, -19]]),
    smooth([[1.2, 16], [6, 17.5], [10, 19.2], [10.5, 20]]),
    smooth([[29, 20], [29.5, 14], [27, 8], [26, 5.2]]),
    smooth([[-0.6, 17], [-5, 16.5], [-9, 17]], { width: 2 }),
    smooth([[-14, 2.6], [-14.5, 8], [-13.5, 13.5]], { width: 2 }),
    smooth([[20.5, 5], [22.5, 2.5], [24.8, 1]], { width: 1.8 }),
    decor('parkPath', 0, 0, { pts: Array.from({ length: 16 }, (_, i) => [-13 + Math.sin((i / 16) * Math.PI * 2) * 3.2, 17 - Math.cos((i / 16) * Math.PI * 2) * 3.2]), closed: true, width: 1.6, colour: 0xcfc49a }),
    decor('groundPatch', 19, -29, { w: 2.6, d: 2, colour: 0xe8665c, edge: 0xc9503f, style: 'check' }),
    decor('groundPatch', 13, -20.5, { w: 2.2, d: 2, colour: 0x4f9bd9, edge: 0x3b82bd, style: 'check' }),
    decor('pondDecor', 19.5, 20, { w: 12, d: 9 }),
    decor('bridgeDecor', 19.5, 20, { w: 19, d: 2.2, rise: 1, ramp: 3.5, deck: 12 }),
    decor('fortDecor', -15, -19.5, { w: 3.2, d: 3.2, top: 1.6, open: ['+z', '-x'] }),
    decor('slideDecor', -27, -27, { w: 2, d: 2, top: 1.6, dir: '+x', len: 4.4 }),
    decor('quarterPipeDecor', -18.6, -5, { w: 3.2, d: 4, top: 1.2, dir: '+x' }),
    decor('sandbox', -27, -14, { w: 5, d: 4 }),
    decor('flowers', -13, 9.8, { w: 3, d: 0.8 }), decor('flowers', 8, 7, { w: 3, d: 0.8 }), decor('flowers', 29.5, 11.5, { w: 3, d: 1 }),
    decor('roseArch', -8.6, 20.5, { rot: 90 }), decor('bunting', 19.5, -30.4, { w: 10, d: 0.2, h: 3 }),
    decor('parkFence', 0, 0, { segs: [[-31.7, -31.7, -2.8, -31.7], [2.8, -31.7, 31.7, -31.7], [31.7, -31.7, 31.7, 1], [31.7, 6, 31.7, 31.7], [31.7, 31.7, 2.8, 31.7], [-2.8, 31.7, -31.7, 31.7], [-31.7, 31.7, -31.7, 5.5], [-31.7, 0.5, -31.7, -31.7]] }),
    decor('gateArch', 0, -31.2, { w: 5, d: 0.6 }), decor('gateArch', 0, 31.2, { w: 5, d: 0.6 }), decor('gateArch', 31.2, 3.5, { w: 5, d: 0.6, rot: 90 }),
    decor('building', -40, 0, { w: 8, d: 20, h: 7, colour: 0xe6b98f }), decor('building', 40, 2, { w: 8, d: 20, h: 7, colour: 0xc9d6a8 }),
    decor('parkSky', 0, 0), decor('parkBackdrop', 0, 0), decor('parkAmbient', 0, 0), decor('pondLife', 19.5, 20),
  ],
});
// The pond has its own water decor, so the generic puddle decal for its slow zone is dropped.
park.decor = park.decor.filter((d) => !(d.type === 'puddlePatch' && d.x === 19.5 && d.z === 20));

// Harbor Docks: a working harbour. Fish market (north), container lanes + a portal crane (west) and a jib crane (east),
// a boat basin (south) with wooden piers, gangways and jumpable bridges, a lighthouse on the south-east quay.
const hbSolids = [
  // fish market: stalls face +z (south) onto a cobbled lane
  ...[-12, -4.8, 2.4, 9.6].map((x, i) => P('fishStall', x, -24, { h: 2.4 })),
  P('crate', -14.15, -24), P('crate', -14.15, -22.9, { h: 0.8 }), P('crate', 11.75, -24), P('barrel', -1.2, -27.5), P('barrel', 6.6, -27.5),
  P('netPile', -7.5, -20.6), P('rodRack', 6.6, -20.6), P('rodRack', -2, -20.6), P('crateStack', 0.4, -28),
  // container lanes (colour blocks), crates as mantle steps
  P('cargo', -28, -11, { rot: 90, colour: 0xc2543d }), P('cargoStack', -28, -3, { rot: 90, colour: 0xd0a030, colour2: 0xc2543d }), P('cargo', -28, 5, { rot: 90, colour: 0xc2543d }),
  P('cargo', -22, -3.5, { rot: 90, colour: 0x3f8a5f }), P('cargo', -22, 4.5, { rot: 90, colour: 0xd0a030 }),
  P('crate', -26.2, -11), P('crate', -26.2, 0.9),
  P('cargo', 28, -11, { rot: 90, colour: 0x2f6aa8 }), P('cargoStack', 28, -3, { rot: 90, colour: 0x3f8a5f, colour2: 0x2f6aa8 }), P('cargo', 28, 3, { rot: 90, colour: 0x2f6aa8 }),
  P('cargo', 22, -11, { rot: 90, colour: 0x6b4a8a }), P('crate', 26.2, -11),
  P('cargo', -22, 24, { colour: 0x2f6aa8 }), P('cargoStack', -22, 28.5, { colour: 0xc2543d, colour2: 0xd0a030 }), P('crate', -25.5, 25.6),
  // portal crane legs (beam + hook are decor) over a lane at z 12, a jib crane in the east
  P('craneLeg', -22.1, 12), P('craneLeg', -11.9, 12), P('jibCrane', 24, 10),
  P('lighthouse', 27, 26),
  // quay furniture
  P('mooring', -9.8, 19.5), P('mooring', 9.8, 19.5), P('mooring', -14, 31.4), P('mooring', 14, 31.4), P('mooring', -19, 31.4), P('mooring', 19, 31.4),
  P('mooring', -6.2, 31.4, { y: 0.45 }), P('mooring', 6.2, 31.4, { y: 0.45 }),
  P('rodRack', 15, 28), P('netPile', 17.5, 31.4), P('barrel', 13.5, 21.5), P('barrel', 14.7, 21.5), P('crate', 17.5, 22), P('crate', 17.5, 23.1, { h: 0.8 }),
  P('boatCabin', 0, 24.6, { y: 0.9 }), P('crate', 1.4, 29, { y: 0.9, w: 0.8, d: 0.8, h: 0.8 }), P('barrel', -1.4, 29.5, { y: 0.9 }),
  // yard
  P('barrel', -16, 2, { w: 1.6, d: 1.6 }), P('barrel', 18, -6, { w: 1.6, d: 1.6 }), P('tyres', -17, 9), P('tyres', -17, 10.2, { h: 0.6 }), P('tyres', 17, 13), P('tyres', 15.8, 13, { h: 0.6 }),
  P('lampPost', -5, 13), P('lampPost', 5, -13), P('lampPost', -13, -5), P('lampPost', 13, 5),
  P('pallets', -5, 7), P('pallets', 4.5, 8.5), P('pallets', -12, -8), P('forklift', 11, -8), P('dumpster', -6.5, -12), P('bench', 7.5, 17, { rot: 90 }), P('bin', 27.5, 8),
];
const hbRects = hbSolids.filter((p) => !p.y && p.type !== 'lampPost').map((p) => [p.x, p.z, p.w, p.d]);
const harbor = layout({
  name: 'Harbor Docks',
  floor: 0xa89073, line: 0xf3e7c9, wall: 0x6f8aa3, trim: 0x3a5068, theme: 'harbor', openBorder: true,
  platformTop: 0x9a7048, platformSide: 0x4d3822,
  walls: [[-26, -27, 12, 6], [26, -27, 12, 6], [-14, -14, 2, 8], [14, -14, 2, 8]],
  platforms: [
    // piers (0.45 m above the quay) either side of the central trawler, gangways up to the trawler deck, three jumpable bridge planks
    { kind: 'floor', x: -5.5, z: 25.5, w: 2.4, d: 13, top: 0.45, bottom: 0.25, color: 0x9a7048, sideColor: 0x4d3822 },
    { kind: 'floor', x: 5.5, z: 25.5, w: 2.4, d: 13, top: 0.45, bottom: 0.25, color: 0x9a7048, sideColor: 0x4d3822 },
    { kind: 'floor', x: -3.1, z: 21, w: 2.4, d: 1.6, top: 0.45, bottom: 0.25, color: 0x9a7048, sideColor: 0x4d3822 },
    { kind: 'floor', x: 0, z: 21, w: 2.4, d: 1.6, top: 0.45, bottom: 0.25, color: 0x9a7048, sideColor: 0x4d3822 },
    { kind: 'floor', x: 3.1, z: 21, w: 2.4, d: 1.6, top: 0.45, bottom: 0.25, color: 0x9a7048, sideColor: 0x4d3822 },
    { kind: 'floor', x: 0, z: 27, w: 4.2, d: 8.4, top: 0.9, bottom: 0.6, color: 0xb98a58, sideColor: 0x2a4666 },
    { kind: 'ramp', x: -3.2, z: 27, w: 2.2, d: 1.6, dir: '+x', from: 0.45, to: 0.9, bottom: 0.3, color: 0xb98a58 },
    { kind: 'ramp', x: 3.2, z: 27, w: 2.2, d: 1.6, dir: '-x', from: 0.45, to: 0.9, bottom: 0.3, color: 0xb98a58 },
    { kind: 'floor', x: -9.2, z: 27.5, w: 2.2, d: 5, top: 0.8, bottom: 0.55, color: 0xb98a58, sideColor: 0xc9412f },
    { kind: 'floor', x: 9.2, z: 27.5, w: 2.2, d: 5, top: 0.8, bottom: 0.55, color: 0xb98a58, sideColor: 0x3f8f9b },
  ],
  props: [hbSolids],
  zones: [['puddle', 0, 26, 20, 12, 0.5], ['mud', -18, -2, 3, 2.4], ['mud', 18, -1, 3, 2.4], ['puddle', -3, -9, 3, 2]],
  decor: [
    decor('hbSea', 0, 0, { basin: [0, 26, 22, 12] }),
    decor('hbPiers', 0, 0, { decks: [[-5.5, 25.5, 2.4, 13, 0.45, 0.25], [5.5, 25.5, 2.4, 13, 0.45, 0.25], [-3.1, 21, 2.4, 1.6, 0.45, 0.25, 0], [0, 21, 2.4, 1.6, 0.45, 0.25, 0], [3.1, 21, 2.4, 1.6, 0.45, 0.25, 0]] }),
    decor('hbBoats', 0, 0, { boats: [[0, 27, 4.4, 9, 0.9, 0x2a4666, 0, 'trawler'], [-9.2, 27.5, 2.4, 5.6, 0.8, 0xc9412f, 1.7, 'dinghy'], [9.2, 27.5, 2.4, 5.6, 0.8, 0x3f8f9b, 3.1, 'dinghy']] }),
    decor('hbRopes', 0, 0, { ropes: [[-9.8, 0.55, 19.5, -9.2, 0.85, 24.8], [9.8, 0.55, 19.5, 9.2, 0.85, 24.8], [-6.2, 0.8, 31.4, -2.0, 1.0, 30.2], [6.2, 0.8, 31.4, 2.0, 1.0, 30.2], [-14, 0.5, 31.4, -11.2, 0.3, 31]] }),
    decor('hbCrane', -17, 12, { w: 10.2 }),
    decor('hbShadows', 0, 0, { rects: hbRects }),
    decor('hbSky', 0, 0, {}),
    decor('pavers', 0, -22, { w: 40, d: 12, colour: 0xb09672, cell: 1.5 }),
    decor('hazard', 0, 19.2, { w: 22, d: 0.4 }), decor('hazard', -14, -9, { w: 0.4, d: 4 }), decor('hazard', 14, -9, { w: 0.4, d: 4 }),
    decor('sign', -2, -29, { colour: 0xd9604c }), decor('sign', 2, -29, { colour: 0x2f86a8 }),
    decor('bunting', 0, -19, { w: 18, d: 0.2, h: 3.1 }),
  ],
});

export const LAYOUTS = [street, metro, warehouse, park, harbor, arena, chase];
