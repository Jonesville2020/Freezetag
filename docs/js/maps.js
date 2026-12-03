// Arena layouts. See the schema notes in docs/js/world.js and prop builders in docs/js/props.js.
// Rectangles are centred: [x, z, width, depth] in metres; the arena spans -32..32 on both axes.
import { PROP_TYPES } from './props.js?v=render3';
import './park-props.js?v=park1';
import { arena } from './arena-layout.js?v=arena1';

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
  const zs = zones.map(([type, x, z, w, d, slow = 0.5]) => ({ type, x, z, w, d, slow }));
  return {
    ...rest,
    props: props.flat(),
    zones: zs,
    decor: [...zs.map((q) => ({ type: ZONE_DECOR[q.type], x: q.x, z: q.z, w: q.w, d: q.d })), ...extra.flat()],
  };
}

const streetCars = [
  P('car', -17, -4.2, { rot: 90 }), P('car', -22.2, 4.2, { rot: 90 }), P('car', 17, 4.2, { rot: 90 }), P('car', 22.2, -4.2, { rot: 90 }),
  P('car', 4.4, -22), P('car', -4.4, 22), P('van', 3.6, 14), P('van', -3.6, -14.5),
];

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
  props: [
    streetCars,
    P('busShelter', -21, -8.2), P('busShelter', 21, 8.2, { rot: 180 }),
    P('bollard', -6.2, -6.2), P('bollard', 6.2, -6.2), P('bollard', -6.2, 6.2), P('bollard', 6.2, 6.2),
    P('lampPost', -10.5, -7.2), P('lampPost', 10.5, -7.2), P('lampPost', -10.5, 7.2), P('lampPost', 10.5, 7.2),
    // pocket hideouts
    P('bush', -10.5, -12.4), P('bin', -12.3, -13.5), P('bush', 10.5, -12.4), P('mailbox', 12.3, -13.5),
    P('bush', -10.5, 12.4), P('bench', -10.5, 13.7, { w: 2.2 }), P('planter', 10.5, 13.6, { w: 3.6 }), P('bin', 12.3, 10.9),
    // shopfronts & pavements
    P('kiosk', -23.5, -13), P('kiosk', 23.5, 13), P('crate', -27, -12), P('crate', -27, -10.8, { h: 0.8 }),
    P('crate', 27, 12), P('crate', 27, 10.8, { h: 0.8 }), P('vending', -25.6, 9.2), P('vending', 25.6, -9.2, { rot: 180 }),
    P('bench', -14.5, -7.2), P('bench', 14.5, 7.2), P('bench', -14.5, 7.2), P('bench', 14.5, -7.2),
    P('phoneBooth', 8.5, -19.5), P('phoneBooth', -8.5, 19.5), P('hydrant', -5.8, 17), P('hydrant', 5.8, -17),
    row('hedge', -21, -17.4, 1, 0, 0, { w: 8, d: 1 }), row('hedge', 21, 17.4, 1, 0, 0, { w: 8, d: 1 }),
    P('hedge', 21, -17.4, { w: 8, d: 1 }), P('hedge', -21, 17.4, { w: 8, d: 1 }),
    P('tree', -24.5, -16.2), P('tree', 24.5, 16.2), P('planter', -17, -12.5, { w: 1.2, d: 3, rot: 90 }),
    P('dumpster', 18, -12.8), P('dumpster', -18, 12.8, { rot: 180 }),
    P('mailbox', -6.4, 11.4), P('mailbox', 6.4, -11.4),
  ],
  zones: [
    ['puddle', -12, 2.4, 3.8, 2.6], ['puddle', 12, -2.4, 3.8, 2.6], ['leaves', -24.5, -15.5, 5.5, 4], ['leaves', 24.5, 15.5, 5.5, 4],
    ['sand', 17, 16.5, 3.4, 2.6],
  ],
  decor: [
    decor('pavers', 0, 0, { w: 52, d: 10, colour: 0x59636d, cell: 99 }), decor('pavers', 0, 0, { w: 10, d: 52, colour: 0x59636d, cell: 99 }),
    decor('roadLine', -15.5, 0, { w: 19, d: 0.18, dash: 1.2, colour: 0xf2c14e }), decor('roadLine', 15.5, 0, { w: 19, d: 0.18, dash: 1.2, colour: 0xf2c14e }),
    decor('roadLine', 0, -15.5, { w: 0.18, d: 19, dash: 1.2, colour: 0xf2c14e }), decor('roadLine', 0, 15.5, { w: 0.18, d: 19, dash: 1.2, colour: 0xf2c14e }),
    decor('crosswalk', -8.5, 0, { w: 3, d: 9 }), decor('crosswalk', 8.5, 0, { w: 3, d: 9 }),
    decor('crosswalk', 0, -8.5, { w: 9, d: 3 }), decor('crosswalk', 0, 8.5, { w: 9, d: 3 }),
    decor('pavers', -21, -13, { w: 10, d: 8, cell: 1.2 }), decor('pavers', 21, 13, { w: 10, d: 8, cell: 1.2 }),
    decor('flowers', -10.5, -11, { w: 3, d: 1.2 }), decor('flowers', 10.5, 14.5, { w: 3, d: 1 }),
    decor('flowers', -26, -17, { w: 2.5, d: 1 }), decor('flowers', 26, 17, { w: 2.5, d: 1 }),
    decor('cone', 16, 15, {}), decor('cone', 18, 15, {}), decor('cone', 16, 18, {}), decor('cone', 18, 18, {}),
    decor('sign', -7.5, -6.8, { colour: 0x3fa3a5 }), decor('sign', 7.5, 6.8, { colour: 0xe8665c }),
    decor('building', -40, -22, { w: 14, d: 10, h: 11, colour: 0xe6a98f }), decor('building', 40, -14, { w: 12, d: 12, h: 8, colour: 0xa9c4d9 }),
    decor('building', -40, 18, { w: 12, d: 14, h: 9, colour: 0xf0d58c }), decor('building', 40, 22, { w: 14, d: 10, h: 12, colour: 0xc9b2d9 }),
    decor('building', 8, -42, { w: 16, d: 8, h: 8, colour: 0xd9c4a3 }), decor('building', -10, 42, { w: 16, d: 8, h: 10, colour: 0x9fc9b4 }),
  ],
});

const metro = layout({
  name: 'Metro Plaza',
  floor: 0x889da2, line: 0xf0f0d7, wall: 0xd7d6c6, trim: 0x879a9a, theme: 'plaza',
  walls: [
    [-25, -25, 8, 6], [25, -25, 8, 6], [-25, 25, 8, 6], [25, 25, 8, 6],
    [-29, 0, 6, 8], [29, 0, 6, 8], [0, -29, 8, 6], [0, 29, 8, 6],
  ],
  props: [
    // pillar cloister ring around the central square
    [-4.8, -1.6, 1.6, 4.8].flatMap((a) => [P('pillar', -15, a), P('pillar', 15, a), P('pillar', a, -15), P('pillar', a, 15)]),
    P('statue', -15, -15), P('statue', 15, -15, { h: 2.6 }), P('statue', -15, 15, { h: 2.6 }), P('statue', 15, 15),
    P('bench', -8.5, 0, { rot: 90 }), P('bench', 8.5, 0, { rot: 90 }), P('bench', 0, -8.5), P('bench', 0, 8.5),
    P('fountain', 0, -20), P('kiosk', 0, 19.5, { rot: 180 }),
    P('cafeTable', -5.2, 21.5), P('cafeTable', 5.2, 21.5), P('cafeTable', -8.2, 24.5), P('cafeTable', 8.2, 24.5),
    P('planter', -9, 19), P('planter', 9, 19),
    P('stairs', -25, 0, { rot: 90 }), P('stairs', 25, 0, { rot: 270 }), P('stairs', 0, -24.8), P('stairs', 0, 24.8, { rot: 180 }),
    P('stall', -21, -9.5, { rot: 90, w: 2, d: 3 }), P('stall', -21, 9.5, { rot: 90, w: 2, d: 3 }),
    P('stall', 21, -9.5, { rot: 270, w: 2, d: 3 }), P('stall', 21, 9.5, { rot: 270, w: 2, d: 3 }),
    P('tree', -20, -19.5), P('tree', 20, 19.5), P('tree', 20, -19.5), P('tree', -20, 19.5),
    P('planter', -9, -19), P('planter', 9, -19), P('lowWall', -11.5, -21, { w: 2.6, d: 0.5, rot: 90 }), P('lowWall', 11.5, -21, { w: 0.5, d: 2.6 }),
    P('bin', -7, -11), P('bin', 7, 11), P('bin', -7, 11), P('bin', 7, -11),
    P('vending', -29.6 + 6.2, -6.9), P('vending', 23.4, 6.9, { rot: 180 }),
    P('bollard', -11.5, -4), P('bollard', -11.5, 4), P('bollard', 11.5, -4), P('bollard', 11.5, 4),
    P('planter', 0, 14, { w: 2.4, d: 0.8 }),
    P('hedge', -16.8, -23, { w: 1, d: 3, soft: true }), P('hedge', 16.8, 23, { w: 1, d: 3, soft: true }),
  ],
  zones: [
    ['puddle', -6, -13, 4, 2.6], ['puddle', 7, 13, 4, 2.6], ['puddle', 17, -2, 2.6, 4], ['leaves', -19, 16, 4.5, 3.5],
    ['leaves', 19, -16, 4.5, 3.5],
  ],
  decor: [
    decor('pavers', 0, 0, { w: 31, d: 31, colour: 0xc2c7c1, cell: 3.1 }), decor('pavers', 0, -20, { w: 10, d: 10, colour: 0x9aa9ad, cell: 2.5 }),
    decor('pavers', 0, 22, { w: 14, d: 8, colour: 0xb7b2a0, cell: 2 }),
    decor('hazard', -23.6, -7.2, { w: 0.4, d: 7 }), decor('hazard', 23.6, 7.2, { w: 0.4, d: 7 }),
    decor('bunting', -15, -3.2, { w: 3.2, d: 0.2, h: 2.45, rot: 90 }), decor('bunting', 15, 3.2, { w: 3.2, d: 0.2, h: 2.45, rot: 90 }),
    decor('bunting', -3.2, -15, { w: 3.2, d: 0.2, h: 2.45 }), decor('bunting', 3.2, 15, { w: 3.2, d: 0.2, h: 2.45 }),
    decor('flowers', -26, -20, { w: 3, d: 1.2 }), decor('flowers', 26, -20, { w: 3, d: 1.2 }),
    decor('flowers', -26, 20, { w: 3, d: 1.2 }), decor('flowers', 26, 20, { w: 3, d: 1.2 }),
    decor('flowers', -9, -22.8, { w: 2.4, d: 0.8 }), decor('flowers', 9, -22.8, { w: 2.4, d: 0.8 }),
    decor('building', -40, -10, { w: 12, d: 14, h: 12, colour: 0xb7c4cc }), decor('building', 40, 12, { w: 12, d: 14, h: 14, colour: 0xc9c2b4 }),
    decor('building', 38, -26, { w: 12, d: 10, h: 9, colour: 0xa8b8a8 }), decor('building', -38, 28, { w: 12, d: 10, h: 10, colour: 0xc4b4a8 }),
    decor('building', -12, -42, { w: 18, d: 8, h: 11, colour: 0xbfc9d6 }), decor('building', 14, 42, { w: 18, d: 8, h: 13, colour: 0xd6c9b4 }),
  ],
});

const warehouse = layout({
  name: 'Warehouse Run',
  floor: 0x9a8b9b, line: 0xf2e5dd, wall: 0xdbbca0, trim: 0x907d91, theme: 'warehouse',
  walls: [
    [-23, -24, 2, 16], [-10, -22, 2, 14], [10, -24, 2, 16], [23, 22, 2, 16], [10, 22, 2, 14], [-10, 24, 2, 16],
    [28, -8, 8, 6], [-28, 8, 8, 6],
  ],
  props: [
    // west bay racking
    P('shelf', -29, -26, { rot: 90 }), P('shelf', -26, -26, { rot: 90 }), P('shelf', -29, -20, { rot: 90 }), P('shelf', -26, -20, { rot: 90 }),
    P('crateStack', -29, -13), P('crate', -26, -13), P('crate', -26, -11.8, { h: 0.8 }),
    // lanes
    row('shelf', -28.5, 2, 2, 3, 0), P('shelf', -17, -12, { rot: 90 }), P('shelf', -17, -8.5, { rot: 90 }),
    P('pallets', -17, -2.5), P('pallets', -15.4, 14), P('pallets', -17, 14, { h: 0.9 }),
    P('forklift', -15, 24, { rot: 0 }), P('forklift', 15, -24),
    P('barrel', -15, 20, { w: 1.6, d: 1.6 }), P('barrel', 15, -20, { w: 1.6, d: 1.6 }),
    P('barrel', -5.5, -9), P('barrel', 5.5, 9), P('tyres', -5.5, 12), P('tyres', 5.5, -12),
    P('crateStack', -6, -25, { w: 1.6, d: 1.6 }), P('crateStack', 6, 25, { w: 1.6, d: 1.6 }), P('crate', -6, -22.2), P('crate', 6, 22.2),
    P('barrier', 0, -10.5), P('barrier', 0, 10.5), P('barrier', -12, 0, { rot: 90 }), P('barrier', 12, 0, { rot: 90 }),
    // container yard east
    P('container', 25, -17.8), P('container', 25, -13.8), P('container', 24, 4), P('container', 24, 7.2),
    P('container', 17.5, 15.5, { rot: 90 }), P('crate', 17.5, 8), P('crate', 17.5, 9.2, { h: 0.8 }),
    row('shelf', 17.5, -1.5, 1, 0, 0, { rot: 90 }), P('shelf', 17.5, -5, { rot: 90 }),
    P('pallets', 28, 12), P('pallets', 28, 14), P('pallets', 28, 16, { h: 0.9 }),
    P('bin', -8, 5), P('bin', 8, -5), P('hayBale', 17.5, 22), P('hayBale', 17.5, 23.1, { w: 1.4, d: 0.9 }),
    P('tyres', -20, 27), P('tyres', -21.2, 27),
    P('crate', -20, 18), P('crate', -20, 19.2, { h: 0.8 }), P('pallets', -26, 20), P('shelf', -30.3, 14.5), P('shelf', -27.3, 14.5),
  ],
  zones: [
    ['puddle', -2, -17, 3.6, 2.6], ['puddle', 2, 17, 3.6, 2.6], ['mud', 18, 26, 4, 3], ['mud', -18, -26, 4, 3], ['sand', 0, 29, 4.5, 2.2],
  ],
  decor: [
    decor('hazard', 0, -13.5, { w: 6.4, d: 0.5 }), decor('hazard', 0, 13.5, { w: 6.4, d: 0.5 }),
    decor('roadLine', 0, 0, { w: 0.2, d: 40, dash: 1.4, colour: 0xf2c14e }), decor('roadLine', 0, 0, { w: 14, d: 0.2, dash: 1.4, colour: 0xf2c14e }),
    decor('hazard', 15.4, 15.5, { w: 0.4, d: 9 }), decor('hazard', -15.4, -15.5, { w: 0.4, d: 9 }),
    decor('pavers', 0, 0, { w: 14, d: 14, colour: 0xa89aa8, cell: 3.5 }),
    decor('cone', -3, -12, {}), decor('cone', 3, 12, {}), decor('cone', -3.6, -12, {}), decor('cone', 3.6, 12, {}),
    decor('sign', -8.2, -3, { colour: 0xf2a33a }), decor('sign', 8.2, 3, { colour: 0xe8665c }),
    decor('building', -42, 0, { w: 12, d: 30, h: 8, colour: 0xc9a98f }), decor('building', 42, 0, { w: 12, d: 30, h: 8, colour: 0xc9a98f }),
    decor('building', 0, -42, { w: 26, d: 8, h: 9, colour: 0xb8a6b8 }), decor('building', 0, 42, { w: 26, d: 8, h: 9, colour: 0xb8a6b8 }),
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
  ],
});
// The pond has its own water decor, so the generic puddle decal for its slow zone is dropped.
park.decor = park.decor.filter((d) => !(d.type === 'puddlePatch' && d.x === 19.5 && d.z === 20));

const harbor = layout({
  name: 'Harbor Docks',
  floor: 0xa89073, line: 0xf3e7c9, wall: 0x6f8aa3, trim: 0x3a5068, theme: 'harbor',
  walls: [
    [-26, -27, 12, 6], [26, -27, 12, 6], [-14, -14, 2, 8], [14, -14, 2, 8], [-28, 8, 8, 2], [28, 8, 8, 2],
  ],
  props: [
    // container maze, west
    P('container', -26, -17, { rot: 90 }), P('container', -22, -12), P('container', -26, 15), P('container', -20, 21, { rot: 90 }),
    P('container', 26, -17, { rot: 90 }), P('container', 22, -12), P('container', 22, 1), P('container', 20, 22, { rot: 90 }),
    P('crateStack', -29, -3), P('crate', -29, -1.2), P('crate', -29, 0.0, { h: 0.8 }), P('crateStack', 29, 14), P('crate', 29, 12),
    P('barrel', -22, 3, { w: 1.6, d: 1.6 }), P('barrel', 18, -6, { w: 1.6, d: 1.6 }), P('barrel', -8, 27), P('barrel', 8, 27),
    P('tyres', -17, 9), P('tyres', -17, 10.2, { h: 0.6 }), P('tyres', 17, 12), P('tyres', 15.8, 12, { h: 0.6 }),
    // fish market
    P('stall', -9, -19, { rot: 0 }), P('stall', 9, -19), P('stall', -9, -25.5), P('stall', 9, -25.5),
    P('crate', -4.5, -22), P('crate', 4.5, -22), P('crate', -4.5, -20.8, { h: 0.8 }), P('barrel', 4.5, -27),
    P('boat', -9, 14), P('boat', 12, 5, { w: 1.8, d: 4.4 }), P('boat', 6, 20, { w: 4.4, d: 1.8, rot: 90 }),
    P('bollard', -26, 28), P('bollard', -20, 28), P('bollard', -14, 28), P('bollard', 14, 28), P('bollard', 20, 28), P('bollard', 26, 28),
    P('lampPost', -5, 13), P('lampPost', 5, -13), P('lampPost', -13, -5), P('lampPost', 13, 5),
    P('pallets', -5, 7), P('pallets', 4.5, 8.5), P('pallets', -12, -8), P('forklift', 11, -8), P('dumpster', -6.5, -12),
    P('bench', -8, 22.5, { rot: 0 }), P('bench', 7.5, 17.5, { rot: 90 }), P('hayBale', -31.2, 21), P('hayBale', -31.2, 22.1, { w: 1.4, d: 0.9 }),
    P('fence', -3, 26.8, { w: 3.2 }), P('fence', 3, 26.8, { w: 3.2 }), P('bin', 27.5, 5),
    P('hedge', -29, 29, { w: 3, d: 1 }), P('bush', 29, 28.5),
  ],
  zones: [
    ['puddle', -3, -9, 4, 2.6], ['puddle', 3, 9, 4, 2.6], ['puddle', 16, 18, 4, 2.6], ['sand', -3, 30.8, 8, 2.4], ['mud', -18, -2, 4, 3],
    ['mud', 18, -1, 4, 3],
  ],
  decor: [
    decor('water', 0, 49, { w: 160, d: 30 }), decor('water', 0, -49, { w: 160, d: 30 }),
    decor('pavers', 0, 0, { w: 64, d: 6, colour: 0x9c8467, cell: 1.5 }),
    decor('hazard', 0, 32.2, { w: 64, d: 0.4 }), decor('crane', -16, 36, { w: 6, d: 3, h: 13 }), decor('crane', 16, 36, { w: 6, d: 3, h: 13 }),
    decor('hazard', -14, -9, { w: 0.4, d: 4 }), decor('hazard', 14, -9, { w: 0.4, d: 4 }),
    decor('sign', -2, -29, { colour: 0xd9604c }), decor('sign', 2, -29, { colour: 0x2f86a8 }),
    decor('bunting', 0, -19, { w: 18, d: 0.2, h: 3.1 }),
    decor('building', -40, -6, { w: 10, d: 24, h: 8, colour: 0x8aa3b8 }), decor('building', 40, -6, { w: 10, d: 24, h: 8, colour: 0xb88a7a }),
  ],
});

export const LAYOUTS = [street, metro, warehouse, park, harbor, arena];
