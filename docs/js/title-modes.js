// Pure (DOM-free) data and maths for the title-screen mode showcase: per-mode camera pose and
// lighting mood, easing, swipe detection and tab cycling.

export const TRANSITION_SECONDS = 0.9;

// kind 'game' modes start a match from the Play button; 'panel' modes open a screen.
// cam: position / lookAt in world units and a vertical fov; mood: colours as 0xRRGGBB.
export const MODES = [
  {
    id: 'campaign', kind: 'panel', label: 'Campaign', icon: '🏆', title: 'Campaign',
    blurb: 'Clear levels, earn stars and unlock new worlds.',
    cam: { pos: [4.5, 3.0, 13], look: [1.5, 1.4, 0], fov: 38 },
    mood: { skyTop: 0xffa94d, skyBottom: 0xfff0b8, fog: 0xffe2a8, fogNear: 22, fogFar: 66, ground: 0x9fd05a, hemiSky: 0xfff0c8, hemiGround: 0x9a9a4a, hemi: 1.5, sun: 0xffc860, sunI: 2.4, rim: 0xffe08a, rimI: 1.3 },
  },
  {
    id: 'freeze', kind: 'game', label: 'Freeze Tag', icon: '❄', title: 'Freeze Tag',
    blurb: 'Tag to freeze runners solid, or thaw your frozen friends.',
    cam: { pos: [-0.5, 3.4, 12], look: [-2.2, 1.0, 0.5], fov: 40 },
    mood: { skyTop: 0x6fb8f0, skyBottom: 0xe6f7ff, fog: 0xcdeaff, fogNear: 20, fogFar: 62, ground: 0x9fd9c8, hemiSky: 0xdcf2ff, hemiGround: 0x9fc7e0, hemi: 1.6, sun: 0xd4ecff, sunI: 1.9, rim: 0x7fd4ff, rimI: 1.5 },
  },
  {
    id: 'tag', kind: 'game', label: 'Timed Tag', icon: '⏱', title: 'Timed Tag',
    blurb: 'Five quick rounds. Whoever is IT the least wins.',
    cam: { pos: [9.5, 2.8, 11], look: [3.8, 1.6, -1.5], fov: 42 },
    mood: { skyTop: 0xff8c5a, skyBottom: 0xffdca0, fog: 0xffc995, fogNear: 22, fogFar: 64, ground: 0x9fc65a, hemiSky: 0xffe2b8, hemiGround: 0x9a8a4a, hemi: 1.35, sun: 0xff9a4d, sunI: 2.6, rim: 0xffb36b, rimI: 1.4 },
  },
  {
    id: 'outbreak', kind: 'game', label: 'Freeze Outbreak', icon: '☣', title: 'Freeze Outbreak',
    blurb: 'Rescue frozen runners before the infection spreads.',
    cam: { pos: [-5.5, 2.8, 9.5], look: [1.5, 1.1, -2], fov: 38 },
    mood: { skyTop: 0x2a1450, skyBottom: 0x9a58b8, fog: 0x4c2a68, fogNear: 14, fogFar: 48, ground: 0x4a8a46, hemiSky: 0xb592ff, hemiGround: 0x2f5a2a, hemi: 1.05, sun: 0xc9a0ff, sunI: 1.2, rim: 0x66ff88, rimI: 1.8 },
  },
  {
    id: 'maze', kind: 'game', label: 'Maze Dash', icon: '▦', title: 'Maze Dash',
    blurb: 'Find the glowing exit before the monster finds you.',
    cam: { pos: [-6.5, 1.7, -6], look: [-18.5, 1.4, -6.1], fov: 40 },
    mood: { skyTop: 0x1f4a58, skyBottom: 0xa6d6b8, fog: 0x7fb59a, fogNear: 12, fogFar: 44, ground: 0x4f9a4a, hemiSky: 0xcfeee0, hemiGround: 0x3f7a40, hemi: 1.15, sun: 0xffe3a0, sunI: 1.5, rim: 0xffd36a, rimI: 1.3 },
  },
  {
    id: 'characters', kind: 'panel', label: 'Characters', icon: '☺', title: 'Characters',
    blurb: 'Pick a hero or build your own look in the studio.',
    cam: { pos: [3.2, 1.7, 10.2], look: [7, 1.2, 5], fov: 30 },
    mood: { skyTop: 0x7d9bff, skyBottom: 0xffdff0, fog: 0xffe3f0, fogNear: 22, fogFar: 60, ground: 0x8ed07a, hemiSky: 0xffffff, hemiGround: 0xb9a0ff, hemi: 1.6, sun: 0xfff2d8, sunI: 2.4, rim: 0xff9ad0, rimI: 1.6 },
  },
  {
    id: 'options', kind: 'panel', label: 'Options', icon: '⚙', title: 'Options',
    blurb: 'Music, effects and other settings.',
    cam: { pos: [0, 3.2, 15], look: [0, 1.5, -2], fov: 36 },
    mood: { skyTop: 0x4fb0ee, skyBottom: 0xe8f7ff, fog: 0xdff3fb, fogNear: 24, fogFar: 70, ground: 0x84d46a, hemiSky: 0xffffff, hemiGround: 0x9fd88a, hemi: 1.7, sun: 0xfff0cc, sunI: 2.3, rim: 0xffffff, rimI: 0.5 },
  },
  {
    id: 'credits', kind: 'panel', label: 'Credits', icon: '★', title: 'Credits',
    blurb: 'Who made Freeze Tag 3D.',
    cam: { pos: [-6, 5.2, 16], look: [2, 2.4, -2], fov: 38 },
    mood: { skyTop: 0x6c8fd8, skyBottom: 0xffd9b0, fog: 0xffe6c8, fogNear: 24, fogFar: 70, ground: 0x8fc870, hemiSky: 0xfff0e0, hemiGround: 0xa0b080, hemi: 1.5, sun: 0xffc890, sunI: 2, rim: 0xffd0a0, rimI: 0.9 },
  },
];

export const MODE_IDS = MODES.map((m) => m.id);
export const modeById = (id) => MODES.find((m) => m.id === id) ?? MODES[0];

export const clamp01 = (t) => Math.min(1, Math.max(0, t));
// Smootherstep: zero velocity and acceleration at both ends, so camera moves start and stop softly.
export const easeInOut = (t) => { const x = clamp01(t); return x * x * x * (x * (x * 6 - 15) + 10); };
// Frame-rate independent exponential smoothing toward a target.
export const damp = (current, target, lambda, dt) => current + (target - current) * (1 - Math.exp(-lambda * Math.max(0, dt)));

export const lerp = (a, b, t) => a * (1 - t) + b * t;
const lerpVec = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
export const lerpPose = (a, b, t) => ({ pos: lerpVec(a.pos, b.pos, t), look: lerpVec(a.look, b.look, t), fov: lerp(a.fov, b.fov, t) });
export function lerpHex(a, b, t) {
  const ch = (shift) => Math.round(lerp((a >> shift) & 255, (b >> shift) & 255, t));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
const COLOR_KEYS = ['skyTop', 'skyBottom', 'fog', 'ground', 'hemiSky', 'hemiGround', 'sun', 'rim'];
export function lerpMood(a, b, t) {
  const out = {};
  for (const key of Object.keys(a)) out[key] = COLOR_KEYS.includes(key) ? lerpHex(a[key], b[key], t) : lerp(a[key], b[key], t);
  return out;
}

// Wrapping neighbour index for tab cycling.
export const cycleIndex = (index, direction, count) => (((index + direction) % count) + count) % count;

// Returns +1 (next mode) for a left swipe, -1 for a right swipe, 0 when the gesture is not a clear horizontal swipe.
export function swipeDirection({ dx, dy, dt }, { minDistance = 48, maxTime = 800, dominance = 1.5 } = {}) {
  if (dt > maxTime || Math.abs(dx) < minDistance || Math.abs(dx) < Math.abs(dy) * dominance) return 0;
  return dx < 0 ? 1 : -1;
}

// Keeps the horizontal field of view roughly constant on portrait screens by widening the vertical fov.
export function fitFov(fov, aspect, referenceAspect = 1.5, maxScale = 1.7) {
  if (!(aspect > 0) || aspect >= referenceAspect) return fov;
  const half = Math.tan((fov * Math.PI) / 360) * Math.min(maxScale, referenceAspect / aspect);
  return Math.min(80, (2 * Math.atan(half) * 180) / Math.PI);
}
