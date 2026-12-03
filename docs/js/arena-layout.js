// Gymnasium: a trampoline-park / ninja-gym hall. Ground court, a mezzanine ring at 2.4 m (two stair runs, two ramps,
// mantle stacks), catwalk bridges across the floor and a corner tower at 4.6 m reached only from the mezzanine.
// Schema notes: see docs/js/world.js (layouts) and docs/js/heightfield.js (platforms).
import { PROP_TYPES } from './props.js?v=render3';
import { ARENA_TYPES, TEAL, ORANGE, YELLOW, PURPLE, NAVY } from './arena-props.js?v=arena1';

const DECK = 2.4, DECK_BOT = 2.1, TOWER = 4.6;

// `w`/`d` default to the type's footprint (explicit values are world footprints); `y` stands a prop on a platform.
function P(type, x, z, o = {}) {
  const def = ARENA_TYPES[type] ?? PROP_TYPES[type];
  const swap = o.rot === 90 || o.rot === 270;
  const { w = swap ? def.d : def.w, d = swap ? def.w : def.d, h = def.h, ...rest } = o;
  const p = { type, x, z, w, d, h, ...rest };
  if (def.sight === false && p.sight === undefined) p.sight = false;
  const traverse = def.auto ? (h <= 1.0 ? 'vault' : h <= 1.6 ? 'climb' : undefined) : def.traverse;
  if (traverse && p.traverse === undefined) p.traverse = traverse;
  if (type === 'slideTube') p.under = 0.9;
  return p;
}
const decor = (type, x, z, o = {}) => ({ type, x, z, w: ARENA_TYPES[type].w, d: ARENA_TYPES[type].d, ...o });

const plat = (kind, x, z, w, d, o) => ({ kind, x, z, w, d, ...o });
const deck = (x, z, w, d, o = {}) => plat('floor', x, z, w, d, { top: DECK, bottom: DECK_BOT, color: 0xcfd7e8, sideColor: NAVY, ...o });
const stairs = (x, z, w, d, dir, o) => plat('stairs', x, z, w, d, { dir, color: ORANGE, sideColor: 0xd9822f, ...o });
const ramp = (x, z, w, d, dir, o) => plat('ramp', x, z, w, d, { dir, color: TEAL, ...o });

const platforms = [
  // mezzanine ring: west, east and north decks (2.4 m)
  deck(-29, -3, 6, 58), deck(29, 1, 6, 50), deck(0, -29, 52, 6),
  // catwalk bridges (3 m wide) linking west and east decks across the floor
  deck(0, -9, 52, 3, { color: YELLOW, sideColor: NAVY }), deck(0, 9, 52, 3, { color: YELLOW, sideColor: NAVY }),
  // two wide stair runs and two ramps up to the mezzanine (rise 2.4 over 6 m)
  stairs(-23, -18, 6, 5, '-x', { from: 0, to: DECK, steps: 10 }), stairs(23, 18, 6, 5, '+x', { from: 0, to: DECK, steps: 10 }),
  ramp(-23, 18, 6, 4, '-x', { from: 0, to: DECK }), ramp(23, -18, 6, 4, '+x', { from: 0, to: DECK }),
  // corner tower (4.6 m): solid block; stair flights up from the east deck (south face) and the north deck (west face)
  deck(29, -28, 6, 8, { top: TOWER, bottom: 0, color: PURPLE, sideColor: NAVY }),
  stairs(23, -29, 6, 4, '+x', { from: DECK, to: TOWER, steps: 9, bottom: DECK }),
  stairs(29, -21, 4, 6, '-z', { from: DECK, to: TOWER, steps: 9, bottom: DECK }),
  // raised stage with steps (south) and two foam hills (ramp up to a podium)
  deck(0, 27.5, 18, 9, { top: 1.2, bottom: 0, color: 0xf3ead7, sideColor: ORANGE }),
  stairs(0, 21.5, 4, 3, '+z', { from: 0, to: 1.2, steps: 5, color: 0xf3ead7, sideColor: ORANGE }),
  ramp(11.6, -3.5, 3.2, 4, '+x', { from: 0, to: 1.3, color: ORANGE }), deck(14.7, -3.5, 3, 4, { top: 1.3, bottom: 0, color: TEAL, sideColor: NAVY }),
  ramp(-11.6, 3.5, 3.2, 4, '-x', { from: 0, to: 1.3, color: ORANGE }), deck(-14.7, 3.5, 3, 4, { top: 1.3, bottom: 0, color: TEAL, sideColor: NAVY }),
];

const props = [
  // columns carrying the mezzanine edge, tall cover on both levels
  ...[-22, -8, 8, 22].flatMap((z) => [P('column', -26.35, z), P('column', 26.35, z)]),
  ...[-18, -6, 6, 18].map((x) => P('column', x, -26.35)),
  // mantle stacks up to the mezzanine (foam steps)
  P('foam', -25.3, 0, { h: 1.8 }), P('foam', -23.9, 0, { h: 0.9 }), P('foam', 25.3, 4, { h: 1.8 }), P('foam', 23.9, 4, { h: 0.9 }),
  // north-west foam course: step blocks, hurdles, balance beam
  P('foam', -18, -23, { h: 0.9 }), P('foam', -16.8, -23, { h: 0.9 }), P('foam', -14, -23.5, { h: 1.5 }), P('padWall', -10, -21.5),
  P('balanceBeam', -5.5, -18, { rot: 90, w: 0.5, d: 4 }),
  // north-east: slide tubes and padded walls
  P('slideTube', 14, -23), P('padWall', 9, -20, { w: 0.5, d: 3, rot: 90 }), P('padWall', 18, -14, { h: 1.0 }), P('foam', 20.5, -11, { h: 1.2 }),
  // south-east: padded cubes pyramid and beam
  P('foam', 18, 10), P('foam', 19.2, 10, { h: 1.5 }), P('foam', 18, 11.2, { h: 0.6 }), P('padWall', 9, 19, { w: 0.5, d: 3, rot: 90 }),
  P('balanceBeam', 15, 24), P('slideTube', 20, 25),
  // south-west
  P('foam', -19, 13.8), P('foam', -19, 12.6, { h: 1.5 }), P('slideTube', -14, 25), P('padWall', -9, 19, { w: 0.5, d: 3, rot: 90 }), P('padWall', -17, 22),
    // rock walls along the south wall, lockers / vending / benches by the walls
  P('rockWall', -22, 31.7), P('rockWall', -16.5, 31.7), P('rockWall', 22, 31.7), P('rockWall', 16.5, 31.7),
  P('lockers', -11, 31.7), P('lockers', 11, 31.7), P('arenaVending', -26.5, 31.5), P('arenaVending', 26.5, 31.5),
  P('padBench', -24, 28), P('padBench', 24, 28),
  // stage speakers
  P('speaker', -7.5, 29, { y: 1.2 }), P('speaker', 7.5, 29, { y: 1.2 }),
  // bridge rails (gap mid-span to hop off)
  ...[-10.45, -7.55, 7.55, 10.45].flatMap((z) => [P('rail', -15, z, { w: 20, d: 0.1, y: DECK }), P('rail', 15, z, { w: 20, d: 0.1, y: DECK })]),
  // mezzanine cover: foam cubes, padded walls, tube
  P('foam', -29, -14, { y: DECK, h: 1.5 }), P('padWall', -29.5, 4, { y: DECK, w: 0.5, d: 3, rot: 90 }), P('foam', -29, 16, { y: DECK, h: 0.9 }),
  P('padWall', 29, -8, { y: DECK, w: 0.5, d: 3, rot: 90 }), P('foam', 29, 12, { y: DECK, h: 1.5 }), P('slideTube', 29, 20, { y: DECK, rot: 90, w: 1.4, d: 3 }),
  P('padWall', -8, -29.5, { y: DECK, w: 3, d: 0.5 }), P('foam', 8, -29, { y: DECK, h: 1.5 }), P('foam', 18, -29, { y: DECK, h: 0.9 }),
  // tower cover
  P('padWall', 28, -30, { y: TOWER, w: 3, d: 0.5 }), P('foam', 31.2, -26.5, { y: TOWER, h: 1.5 }),
];

export const arena = {
  name: 'Gymnasium',
  floor: 0xd9b57f, line: 0xffffff, wall: TEAL, trim: ORANGE, theme: 'gym',
  platformTop: 0xcfd7e8, platformSide: NAVY,
  walls: [[-13, -14, 7, 1.5], [14, -13, 1.5, 7], [13, 14, 7, 1.5], [-14, 13, 1.5, 7]],
  props,
  platforms,
  zones: [
    { type: 'sand', x: -15.5, z: -2, w: 6, d: 5, slow: 0.55 }, { type: 'sand', x: 15.5, z: 3.5, w: 6, d: 5, slow: 0.55 },
    { type: 'leaves', x: -4, z: -20, w: 5, d: 4, slow: 0.6 }, { type: 'leaves', x: 4, z: 14, w: 5, d: 4, slow: 0.6 },
  ],
  decor: [
    decor('courtFloor', 0, 0),
    decor('ballPit', -15.5, -2), decor('ballPit', 15.5, 3.5, { accent: TEAL }), decor('foamPit', -4, -20), decor('foamPit', 4, 14),
    decor('trampoline', -4, -6, { accent: TEAL }), decor('trampoline', 4, 6.5, { accent: PURPLE }), decor('trampoline', 7.5, -6), decor('trampoline', -7.5, 6.5),
    decor('safetyPad', 0, 0),
    // stands, scoreboard, rigs, banners and hall shell (all outside the play area)
    decor('bleachers', 0, -39, { w: 44, d: 9, rot: 0 }), decor('bleachers', 0, 39, { w: 44, d: 9, rot: 180, accent: ORANGE }),
    decor('bleachers', 39, 0, { w: 9, d: 44, rot: 270, accent: PURPLE }), decor('bleachers', -39, 0, { w: 9, d: 44, rot: 90, accent: YELLOW }),
    decor('scoreboard', 0, -44.3, { rot: 0 }), decor('scoreboard', 0, 44.3, { rot: 180, lift: 6.4 }),
    decor('lightRig', 0, -37, { w: 44, d: 1.2 }), decor('lightRig', 0, 37, { w: 44, d: 1.2 }), decor('lightRig', 37, 0, { w: 1.2, d: 44 }), decor('lightRig', -37, 0, { w: 1.2, d: 44 }),
    { type: 'gymAmbient', x: 0, z: 0, w: 4, d: 4 },
    decor('hall', 0, 0, { w: 88, d: 88 }),
    decor('banner', -30, -44.2, { text: 'TAG', accent: TEAL }), decor('banner', 30, -44.2, { text: 'FREEZE', accent: ORANGE }),
    decor('banner', -30, 44.2, { text: 'RUN', accent: PURPLE, rot: 180 }), decor('banner', 30, 44.2, { text: 'THAW', accent: YELLOW, rot: 180 }),
    decor('hangNet', -16, -44.4, { w: 8 }), decor('hangNet', 16, -44.4, { w: 8 }),
    decor('goalPad', 29.5, -28, { lift: TOWER }),
  ],
};
