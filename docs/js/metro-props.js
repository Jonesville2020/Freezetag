import { registerProps } from './props.js?v=render3';
import { Kit, hash, tint } from './city-kit.js?v=city1';

// Metro Plaza dressing: tiled paving, clock tower landmark, ticket gates, station canopy, stage dressing and pigeons.
// Same approach as city-props.js: merged-geometry Kits, solid props keep their collision footprint, the rest is decor.

const TYPES = {
  clockTower: { w: 2, d: 2, h: 7, cls: 'tall' },
  ticketGate: { w: 0.5, d: 1.2, h: 0.95, cls: 'low', traverse: 'vault', sight: false },
  plazaGround: { w: 64, d: 64, h: 0.1, cls: 'decor', decor: true },
  stationCanopy: { w: 6, d: 9, h: 3.4, cls: 'decor', decor: true },
  stageDress: { w: 6, d: 3, h: 1, cls: 'decor', decor: true },
  pigeons: { w: 4, d: 4, h: 0.3, cls: 'decor', decor: true },
};

const kit = (b, fn) => { const k = new Kit(); fn(k); b.g.add(k.build()); };
const STONE = 0xd6cfc0, DARK = 0x2b3036;

function plazaGround(b) {
  kit(b, (k) => {
    k.ground('walk', 170, 170, 0, 0.008, 0, 0x8d8a82, 4);
    k.ground('tiles', 64, 64, 0, 0.02, 0, 0xffffff, 2.4);
    k.ground('inlay', 30, 30, 0, 0.03, 0, 0xffffff, 30);
    // pale stone kerbs ring the central square
    for (const s of [-1, 1]) { k.box(31, 0.06, 0.25, 0, 0, s * 15.6, 0xcfc9bb); k.box(0.25, 0.06, 31, s * 15.6, 0, 0, 0xcfc9bb); }
    // tram-style rail inset along the east-west axis and a warning strip at the gate line
    k.decal(0.4, 8, -21.6, 0.04, 0, 0xe8c547, 3);
    for (const [x, z, w, d] of [[-8, 9, 2.4, 1.2], [9, -9, 1.6, 2.2]]) k.decal(w, d, x, 0.04, z, 0x5c615f, 2);
    for (const [x, z] of [[6, 5], [-6, -6], [12, 9]]) { k.disc(0.4, 0.4, x, 0.045, z, 0x3a3f43, { mat: 'decal3' }); k.disc(0.32, 0.32, x, 0.05, z, 0x5a6066, { mat: 'decal3' }); }
  });
}

function clockTower(b) {
  kit(b, (k) => {
    k.box(1.9, 0.6, 1.9, 0, 0, 0, 0x8a8f94); k.box(1.3, 4.4, 1.3, 0, 0.6, 0, STONE, { grad: tint(STONE, 1.1) });
    k.box(1.5, 0.15, 1.5, 0, 4.9, 0, 0x8a8f94);
    k.box(1.9, 1.5, 1.9, 0, 5.0, 0, 0xcfc5b0);
    for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) k.at(0, 0, 0, ry, () => k.quad(1.4, 1.4, 0, 5.75, 0.96, 0xffffff, { mat: 'clock' }));
    k.box(2.0, 0.3, 2.0, 0, 6.5, 0, 0x4a5a64); k.cyl(0.09, 0.3, 0.09, 0, 6.8, 0, 0xc9a24a, { mat: 'metal' });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.12, 4.4, 0.12, sx * 0.62, 0.6, sz * 0.62, 0xb9b3a4);
  });
}

function ticketGate(b, w, d) {
  kit(b, (k) => {
    k.box(0.46, 0.95, 0.5, 0, 0, -d / 2 + 0.25, 0x4c5a66); k.box(0.46, 0.95, 0.5, 0, 0, d / 2 - 0.25, 0x4c5a66);
    k.box(0.5, 0.06, 0.54, 0, 0.95, -d / 2 + 0.25, 0xd8d8d0); k.box(0.5, 0.06, 0.54, 0, 0.95, d / 2 - 0.25, 0xd8d8d0);
    k.box(0.3, 0.2, 0.3, 0, 0.75, -d / 2 + 0.25, 0x5ee08a, { mat: 'glow' }); k.box(0.3, 0.2, 0.3, 0, 0.75, d / 2 - 0.25, 0x5ee08a, { mat: 'glow' });
    k.box(0.04, 0.05, 0.4, 0, 0.55, 0, 0xffffff, { mat: 'glow' });
  });
}

// Cantilevered entrance canopy on the west wall: fascia sign, tie rods, subway maps and a lit stair-well glow.
function stationCanopy(b, w, d) {
  kit(b, (k) => {
    const x0 = -26 + 0.02 - b.prop.x;
    k.box(w, 0.18, d, x0 + w / 2, 3.2, 0, 0x2f5f86);
    k.box(0.2, 0.55, d, x0 + w, 2.9, 0, 0xe9e5d8); k.box(0.04, 0.4, 3.2, x0 + w + 0.11, 2.98, 0, 0xffffff, { mat: 'sign' });
    for (const sz of [-d / 2 + 0.3, d / 2 - 0.3]) k.box(0.06, 0.06, 1, x0 + w / 2, 3.18, sz, 0x9aa3ab, { mat: 'metal' });
    for (const z of [-2.2, 2.2]) k.box(1.35, 0.9, 0.05, x0 + 0.04, 1.3, z, 0xffffff, { mat: 'map', ry: Math.PI / 2 });
    k.box(w - 0.5, 0.04, d - 0.5, x0 + w / 2, 3.1, 0, 0xfff1cc, { mat: 'glow' });
  });
}

function stageDress(b, w, d) {
  kit(b, (k) => {
    k.box(w + 0.1, 0.12, 0.08, 0, 0.9, -d / 2 - 0.05, 0x8d3a4a); k.box(0.1, 0.9, 0.1, -w / 2, 0.9, -d / 2 + 0.1, 0x30353a); k.box(0.1, 0.9, 0.1, w / 2, 0.9, -d / 2 + 0.1, 0x30353a);
    k.box(w - 0.2, 0.05, 0.05, 0, 1.8, -d / 2 + 0.1, 0x30353a);
    for (let i = 0; i < 5; i++) k.box(0.18, 0.18, 0.18, -w / 2 + 0.6 + i * ((w - 1.2) / 4), 1.65, -d / 2 + 0.1, 0xfff0b8, { mat: 'glow' });
    k.box(1.0, 0.5, 0.5, w / 2 - 0.7, 0.9, 0.3, 0x24282d); k.box(1.0, 0.5, 0.5, -w / 2 + 0.7, 0.9, 0.3, 0x24282d);
    k.decal(w - 1, d - 1, 0, 0.92, 0, 0x7a4f35, 2);
  });
}

function pigeons(b) {
  kit(b, (k) => {
    for (let i = 0; i < 9; i++) {
      const a = hash(i, 3) * 6.28, r = 0.4 + hash(i, 5) * 1.6, x = Math.cos(a) * r, z = Math.sin(a) * r, g = [0x8a909a, 0x6f757e, 0xb0b3b8][i % 3];
      k.at(x, 0, z, hash(i, 7) * 6.28, () => { k.box(0.1, 0.1, 0.2, 0, 0.07, 0, g); k.box(0.07, 0.07, 0.07, 0, 0.16, -0.1, tint(g, 0.8)); k.box(0.02, 0.02, 0.05, 0, 0.18, -0.15, 0xe0a050); });
    }
  });
}

registerProps(TYPES, { clockTower, ticketGate, plazaGround, stationCanopy, stageDress, pigeons });
