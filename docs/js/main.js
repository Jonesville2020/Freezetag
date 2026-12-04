import * as THREE from 'three';
import { World, LAYOUTS, SIZE, HALF } from './world.js?v=arena2c1';
import { Character, RUNNER_COLORS, SEEKER_COLOR, normalizeAppearance } from './character.js?v=avatar7';
import { Avatar, loadAvatar } from './avatar.js?v=avatar8';
import { CharacterStudio } from './studio.js?v=avatar8';
import { ROSTER, loadAppearance, resolveAppearance, presetOf, assignCpus } from './roster.js?v=avatar7';
import { NameTag } from './nametag.js?v=avatar7';
import { ChaseCamera } from './camera.js?v=trav2';
import { Input } from './input.js?v=trav1';
import { Brain, LEVELS } from './ai.js?v=trav1';
import { Sfx } from './sfx.js?v=camp1';
import { attachUiSounds } from './ui-sounds.js?v=hub1';
import { matchIntensity } from './music.js?v=audio1';
import { MenuController } from './menu-controller.js?v=hub1';
import { initSetupUI } from './setup-ui.js?v=setup2';
import { Navigator } from './nav.js?v=trav1';
import { MAX_PLAYERS, keymapFor, playerRects, slotLabels, assignSlot, normalizeSlots } from './splitscreen.js?v=trav1';
import { createMaze } from './maze-mode.js?v=maze2';
import { createExitMarker, MAZE_ATMOSPHERE } from './maze-decor.js?v=maze2';
import { MazeMonster } from './maze-monster.js?v=monster1';
import { createSeries, startSeriesRound, updateSeries, seriesTag, standings, seriesLeaders } from './modes.js?v=camp1';
import { createStats, evaluateLevel, levelConfig, levelById } from './campaign.js?v=camp1';
import { initCampaignUI } from './campaign-ui.js?v=camp1';
import { holdDirection } from './steering.js';
import { applyAtmosphere } from './atmosphere.js?v=atmo1';
import { initMotion, stepEntity, fixup, settle } from './traversal.js?v=trav1';

const $ = (id) => document.getElementById(id);
const SEEKER_SPEED = 6.6, RUNNER_SPEED = 6.0, RADIUS = 0.45, TAG_RANGE = 1.0;
const STUMBLE_MUL = 0.6;
const THAW_RANGE = 1.8, THAW_TIME = 1.0, GRACE = 1.2, COUNTDOWN = 3;

const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fc3ca);
scene.fog = new THREE.Fog(0x9fc3ca, 45, 110);
const stored = JSON.parse(localStorage.getItem('ft3d-settings') || '{}');
const settings = {
  scheme: 'direct', camera: 'separate', ...stored,
  // Split screen keeps its own per-player controls so solo settings are untouched.
  players: Array.from({ length: MAX_PLAYERS }, (_, i) => ({ scheme: 'direct', camera: 'separate', ...stored.players?.[i] })),
  appearances: Array.from({ length: MAX_PLAYERS }, (_, i) => loadAppearance(stored.appearances?.[i], i)),
  slots: normalizeSlots(stored.slots, MAX_PLAYERS),
  audio: {
    music: Number.isFinite(stored.audio?.music) ? Math.max(0, Math.min(1, stored.audio.music)) : 0.35,
    effects: Number.isFinite(stored.audio?.effects) ? Math.max(0, Math.min(1, stored.audio.effects)) : 0.7,
  },
};
const sfx = new Sfx({ ...settings.audio, report: (message) => {
  for (const el of document.querySelectorAll('.audio-status')) el.textContent = message;
} });
const PLAYER_COLORS = [0xffffff, 0xffd23f, 0x7dff8a, 0xff7bf0];
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const pickRay = new THREE.Raycaster();

// One slot per possible local player: own camera/rig, input, tap-to-move state and HUD pane.
// Only the first `game.players.length` slots are active; slot 0 alone is the solo game.
function makeStick(i) {
  if (i === 0) { $('stick-knob').classList.add('knob'); return [$('stick'), $('stick-knob')]; }
  const el = document.createElement('div'), knob = document.createElement('div');
  el.className = 'stick'; knob.className = 'knob'; el.append(knob);
  document.body.append(el);
  return [el, knob];
}
function makePane(i) {
  const el = document.createElement('div');
  el.className = 'pane';
  el.innerHTML = '<div class="pane-tag"></div><div class="toast pane-toast"></div><canvas class="pane-map" width="160" height="160"></canvas>'
    + '<button class="cam-btn left" aria-label="Rotate camera left">⟲</button><button class="cam-btn right" aria-label="Rotate camera right">⟳</button>'
    + `<button class="pane-give-up" aria-label="Player ${i + 1} give up maze" hidden>Give up</button>`
    + '<button class="act-btn jump" aria-label="Jump">JUMP</button><button class="act-btn slide" aria-label="Slide">SLIDE</button>';
  $('hud').append(el);
  return { el, tag: el.children[0], toast: el.children[1], map: el.children[2], left: el.children[3], right: el.children[4], giveUp: el.children[5], jump: el.children[6], slide: el.children[7] };
}
const pool = Array.from({ length: MAX_PLAYERS }, (_, index) => {
  const camera = new THREE.PerspectiveCamera(58, 1, 0.5, 130);
  const [stickEl, knobEl] = makeStick(index);
  const mark = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.5, 32),
    new THREE.MeshBasicMaterial({ color: PLAYER_COLORS[index], transparent: true, opacity: 0.9, depthWrite: false }));
  mark.rotation.x = -Math.PI / 2;
  mark.visible = false;
  scene.add(mark);
  const p = {
    index, camera, rig: new ChaseCamera(camera), nav: new Navigator(), tap: { target: null, stuck: 0 },
    input: new Input($('game'), stickEl, knobEl, { enabled: index === 0, handlesPause: index === 0 }),
    mark, markOn: false, scheme: 'direct', ent: null, cache: null, pane: makePane(index),
    rect: { x: 0, y: 0, w: innerWidth, h: innerHeight },
  };
  for (const [btn, act] of [[p.pane.left, 'yawL'], [p.pane.right, 'yawR']]) {
    btn.addEventListener('pointerdown', (e) => { btn.setPointerCapture(e.pointerId); p.input.hold(act, true); });
    for (const t of ['pointerup', 'pointercancel']) btn.addEventListener(t, () => p.input.hold(act, false));
  }
  for (const [btn, act] of [[p.pane.jump, 'jump'], [p.pane.slide, 'slide']]) btn.addEventListener('pointerdown', () => p.input.press(act));
  p.pane.giveUp.addEventListener('click', () => giveUp(p.ent));
  return p;
});
const camera = pool[0].camera, rig = pool[0].rig, input = pool[0].input;
let players = [pool[0]];

// Screen point -> walkable ground point for player p's view, or null when the point is above the horizon.
function pickGround(p, sx, sy) {
  const r = p.rect;
  pickRay.setFromCamera(new THREE.Vector2(((sx - r.x) / r.w) * 2 - 1, -((sy - r.y) / r.h) * 2 + 1), p.camera);
  const hit = pickRay.ray.intersectPlane(ground, new THREE.Vector3());
  return hit ? game.world.snapOpen(hit.x, hit.z) : null;
}

const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x3a3348, 1.1);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
sun.position.set(26, 42, 18);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 120 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.05;
sun.shadow.radius = 2;
scene.add(sun);

// Position every active player's viewport, camera aspect, touch region and HUD pane.
function layout() {
  renderer.setSize(innerWidth, innerHeight, false);
  const n = players.length;
  const rects = playerRects(innerWidth, innerHeight, n, settings.slots);
  document.body.classList.toggle('split', n > 1);
  players.forEach((p, i) => {
    const r = p.rect = rects[i];
    p.camera.aspect = r.w / r.h;
    p.camera.updateProjectionMatrix();
    p.input.region = n > 1 ? r : null;
    Object.assign(p.pane.el.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px`, display: n > 1 ? 'block' : 'none' });
  });
  for (const p of pool.slice(n)) p.pane.el.style.display = 'none';
}
addEventListener('resize', layout);
layout();

// ---- match state ----------------------------------------------------------
const game = {
  state: 'menu', world: null, entities: [], player: null, players, config: null,
  time: 0, countdown: 0, particles: [], matchGroup: null,
};

const dist = (a, b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
const tex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();

function readConfig() {
  return {
    role: $('opt-role').value,
    roles: [$('opt-role').value, $('opt-role2').value, $('opt-role3').value, $('opt-role4').value],
    mode: $('opt-mode').value,
    mazeSize: +$('opt-maze-size').value,
    map: +$('opt-map').value,
    runners: +$('opt-runners').value,
    seekers: +$('opt-seekers').value,
    duration: +$('opt-duration').value,
    level: $('opt-level').value,
    rescue: $('opt-rescue').checked,
    players: +$('opt-players').value,
  };
}

function setPlayers(n) {
  players = game.players = pool.slice(0, n);
  pool.forEach((p, i) => { p.input.enabled = i < n; });
  players.forEach((p, i) => p.input.configure({ keymap: keymapFor(i, n), region: null, slot: i, count: n }));
  layout();
}

const DUST = { park: 0x9cbf74, gym: 0xefe2c6 }; // footstep puffs: grass blades / chalky court
function startMatch(config, avatarAsset = null) {
  if (game.matchGroup) {
    scene.remove(game.matchGroup);
    const geometries = new Set(), materials = new Set();
    game.matchGroup.traverse((o) => {
      if (o.geometry && !o.userData.shared) geometries.add(o.geometry);
      if (o.material) for (const material of Array.isArray(o.material) ? o.material : [o.material]) materials.add(material);
      if (o.isInstancedMesh) o.dispose();
      if (o.isSkinnedMesh) o.skeleton.dispose();
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) {
      material.userData.tagTexture?.dispose();
      if (!material.userData.avatarShared) material.dispose();
    }
  }
  const group = game.matchGroup = new THREE.Group();
  scene.add(group);
  const count = Math.max(1, Math.min(MAX_PLAYERS, config.players));
  const mode = config.mode ?? 'freeze';
  const roles = (config.roles ?? [config.role]).slice(0, count);
  while (roles.length < count) roles.push('runner');
  if (mode === 'outbreak' || mode === 'maze') roles.fill('runner');
  if (mode === 'tag') {
    let hasIt = false;
    for (let i = 0; i < roles.length; i++) {
      if (roles[i] !== 'seeker') continue;
      if (hasIt) roles[i] = 'runner';
      else hasIt = true;
    }
  }
  const humanSeekers = roles.filter((role) => role === 'seeker').length;
  config = game.config = {
    ...config, mode, roles, players: count,
    seekers: mode === 'maze' ? 0 : mode === 'tag' || mode === 'outbreak' ? 1 : Math.max(config.seekers, humanSeekers),
    runners: mode === 'maze' ? count : Math.max(config.runners, count - humanSeekers),
    traversal: mode !== 'maze', // jump / vault / slide are off in Maze Dash
  };
  setPlayers(count);
  game.maze = mode === 'maze' ? createMaze(config.mazeSize === 5 ? 5 : 7) : null;
  game.series = null;
  game.world = new World(game.maze ? game.maze.layout : config.map);
  group.add(game.world.group);
  scene.background.set(game.maze ? MAZE_ATMOSPHERE.color : 0x9fc3ca);
  scene.fog.color.set(game.maze ? MAZE_ATMOSPHERE.color : 0x9fc3ca);
  scene.fog.near = game.maze ? MAZE_ATMOSPHERE.near : 45;
  scene.fog.far = game.maze ? MAZE_ATMOSPHERE.far : 110;
  // Indoor hall: bright warm-white lighting, dark navy beyond the walls, no distance haze.
  const indoor = !game.maze && game.world.layout.theme === 'gym';
  if (indoor) { scene.background.set(0x1b2438); scene.fog.color.set(0x1b2438); scene.fog.near = 120; scene.fog.far = 260; }
  hemi.color.set(indoor ? 0xfff6e6 : 0xcfe8ff); hemi.groundColor.set(indoor ? 0xb7a99a : 0x3a3348); hemi.intensity = indoor ? 1.5 : 1.1;
  sun.color.set(indoor ? 0xfff2dd : 0xfff1d6); sun.intensity = indoor ? 1.9 : 2.2;
  if (!game.maze && game.world.layout.theme === 'park') {
    // sunny afternoon: sky-dome horizon colour as fog, warm sun, green bounce light from the lawn
    scene.background.set(0xa9cfe0); scene.fog.color.set(0xa9cfe0); scene.fog.near = 55; scene.fog.far = 125;
    hemi.groundColor.set(0x5a7a46); sun.color.set(0xffe8c2); sun.intensity = 2.3;
  }
  // Chase Tag Arena: dark venue, bright spot-lit court.
  if (!game.maze && game.world.layout.theme === 'chase') {
    scene.background.set(0x0a1020); scene.fog.color.set(0x0a1020); scene.fog.near = 90; scene.fog.far = 190;
    hemi.color.set(0x8fa0c8); hemi.groundColor.set(0x1a1d2a); hemi.intensity = 0.65;
    sun.color.set(0xffffff); sun.intensity = 3.0;
  }
  if (!game.maze) applyAtmosphere(game.world.layout, { scene, hemi, sun }); else applyAtmosphere(null, { scene, hemi, sun });
  game.entities = [];
  game.particles = [];

  const humanSeeker = roles[0] === 'seeker';
  const spawnR = [], spawnS = [];
  const world = game.world;
  for (let i = 0; i < config.seekers; i++) {
    const a = (i / config.seekers) * Math.PI * 2 + Math.PI / 4;
    let p = { x: Math.cos(a) * 3, z: Math.sin(a) * 3 };
    if (!world.isOpen(p.x, p.z)) p = world.randomOpenPoint();
    spawnS.push(p);
  }
  for (let i = 0; i < config.runners; i++) {
    let p, tries = 0;
    do { p = world.randomOpenPoint(); tries++; } while (tries < 60 && spawnS.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 20));
    spawnR.push(p);
  }
  let id = 0;
  const make = (seeker, p, human, playerIndex = 0, cpu = null) => {
    const appearance = human ? resolveAppearance(settings.appearances[playerIndex]) : cpu.appearance;
    const options = { seed: id + 1, seeker, appearance };
    const char = appearance.model === 'supplied' ? new Avatar(options, avatarAsset) : new Character(options);
    char.setSeeker(seeker);
    char.group.position.set(p.x, 0, p.z);
    char.yaw = seeker ? 0 : Math.random() * Math.PI * 2;
    const e = {
      id: id++, seeker, human, pos: { x: p.x, z: p.z }, vel: { x: 0, z: 0 },
      char, frozen: false, thaw: 0, grace: 0, brain: null, reach: 0,
      name: human ? presetOf(appearance)?.name ?? `P${playerIndex + 1}` : cpu.name,
    };
    initMotion(e);
    settle(e, game.world);
    e.runnerColor = human || !seeker ? char.mats.shirt.color.getHex() : RUNNER_COLORS[e.id % RUNNER_COLORS.length];
    e.tag = new NameTag(e.name);
    e.tag.setSeeker(seeker);
    char.group.add(e.tag.sprite);
    group.add(char.group);
    // Blob marker under each character; the human player gets a brighter ring and arrow.
    const mark = new THREE.Mesh(new THREE.CircleGeometry(human ? 0.95 : 0.7, 32),
      new THREE.MeshBasicMaterial({ color: seeker ? 0xff3b52 : (human ? 0xffffff : 0x64e5ff), transparent: true, opacity: human ? 0.55 : 0.22, depthWrite: false }));
    mark.rotation.x = -Math.PI / 2; mark.position.y = 0.03;
    group.add(mark); e.mark = mark;
    const thawDisc = new THREE.Mesh(new THREE.CircleGeometry(1.6, 32),
      new THREE.MeshBasicMaterial({ color: 0x8ff3ff, transparent: true, opacity: 0.45, depthWrite: false }));
    thawDisc.rotation.x = -Math.PI / 2; thawDisc.position.y = 0.04; thawDisc.visible = false;
    group.add(thawDisc); e.thawDisc = thawDisc;
    const ice = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.0, 1.3),
      new THREE.MeshStandardMaterial({ color: 0xa6ecff, emissive: 0x2a8fb0, emissiveIntensity: 0.5, transparent: true, opacity: 0.4, roughness: 0.1, depthWrite: false }));
    ice.visible = false; ice.userData.iceBlock = true;
    group.add(ice); e.ice = ice;
    if (human) {
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.45, 4),
        new THREE.MeshBasicMaterial({ color: seeker ? 0xff3b52 : 0xffffff }));
      arrow.rotation.x = Math.PI; group.add(arrow); e.arrow = arrow;
    }
    game.entities.push(e);
    return e;
  };
  const takenPresets = roles.map((_, i) => presetOf(settings.appearances[i])?.id).filter(Boolean);
  const cpuLooks = assignCpus(mode === 'maze' ? 0 : Math.max(0, spawnS.length + spawnR.length - count), takenPresets);
  let si = 0, ri = 0;
  const humans = roles.map((role, i) => {
    const seeker = role === 'seeker';
    const pos = game.maze ? { x: game.maze.start.x + (i % 2) * 1.1, z: game.maze.start.z + Math.floor(i / 2) * 1.1 } : seeker ? spawnS[si++] : spawnR[ri++];
    return make(seeker, pos, true, i);
  });
  while (si < spawnS.length) {
    const e = make(true, spawnS[si++], false, 0, cpuLooks.shift());
    e.scout = mode === 'outbreak';
    e.brain = new Brain(game, e, mode === 'outbreak' ? 'scout' : config.level);
  }
  while (ri < spawnR.length && mode !== 'maze') {
    const e = make(false, spawnR[ri++], false, 0, cpuLooks.shift());
    e.brain = new Brain(game, e, config.level);
  }
  players.forEach((p, i) => {
    p.ent = humans[i]; humans[i].player = p;
    p.tap.target = null; p.nav.reset(); p.markOn = false; p.cache = null;
    p.rig.fade.clear();
    p.explored = new Uint8Array(64 * 64);
    p.pane.giveUp.hidden = mode !== 'maze' || count === 1;
    if (count > 1) { humans[i].arrow.material.color.setHex(PLAYER_COLORS[i]); humans[i].mark.material.color.setHex(PLAYER_COLORS[i]); }
  });
  game.player = humans[0];

  game.campaign = config.campaign ? levelById(config.campaign) : null;
  game.stats = createStats();
  game.campaignResult = null;
  campaignUI.resetResult();
  if (mode === 'tag' || mode === 'outbreak') game.series = createSeries(mode, game.entities, game.campaign ? { rounds: config.rounds, duration: config.duration } : {});
  if (game.maze) {
    const marker = createExitMarker(game.maze.exit);
    group.add(marker);
    game.maze.marker = marker;
    game.maze.monster = new MazeMonster(game.maze.start);
    game.maze.monster.onEvent = (kind, at) => {
      sfx.monster(kind, at);
      if (kind === 'windup' && Math.hypot(at.x - game.player.pos.x, at.z - game.player.pos.z) < 3.5) game.stats.closeCalls++;
      if (kind === 'rumble') toast('The ground is rumbling… something is coming!', 2600);
    };
    group.add(game.maze.monster.group);
    game.elapsed = 0;
  }
  game.time = game.series?.duration ?? config.duration;
  game.countdown = COUNTDOWN;
  game.state = 'playing';
  for (const p of players) { p.rig.snap = true; p.rig.yaw = Math.PI; p.rig.idle = 0; p.rig.maze = Boolean(game.maze); }
  applySettings();
  $('menu').hidden = true;
  $('home').hidden = true;
  campaignUI.closeSheet(false);
  $('campaign').hidden = true;
  $('audio-settings').hidden = true;
  $('result').hidden = true;
  $('paused').hidden = true;
  document.body.classList.add('in-game');
  document.body.classList.toggle('no-traversal', mode === 'maze');
  $('role-label').textContent = humanSeeker ? 'SEEKER' : 'RUNNER';
  $('objective').textContent = mode === 'maze' ? 'Find the exit! A fast monster with a short reach starts hunting after 12 seconds — dodge past it.'
    : mode === 'tag' ? 'Pass IT on contact. Lowest total IT time wins after 5 rounds.'
    : mode === 'outbreak' ? 'Survive the infection. Highest survival score wins after 3 rounds.'
    : humanSeeker ? 'Freeze every runner before time runs out.' : 'Stay unfrozen until the timer ends.';
  if (game.campaign) {
    $('objective').textContent = `Level ${game.campaign.id} · ${game.campaign.stars[0].text}`;
    campaignUI.showPauseGoals(game.campaign);
  } else campaignUI.showPauseGoals(null);
  $('pause-menu').textContent = game.campaign ? 'Level map' : 'Home menu';
  toast(game.campaign ? `Level ${game.campaign.id}: ${game.campaign.name}` : mode === 'maze' ? 'Find the exit before the monster catches you!' : humanSeeker ? 'Hunt them down!' : 'Hide! The seekers are coming.', 2400);
  $('frozen-total').textContent = config.runners;
  $('give-up').hidden = mode !== 'maze' || count !== 1;
  $('next-round').hidden = true;
  $('replay').hidden = false;
}

// ---- helpers ----------------------------------------------------------------
// In split screen a toast about one player is shown in that player's pane; others use the shared one.
function toast(msg, ms = 1800, ent = null) {
  const t = players.length > 1 && ent?.player ? ent.player.pane.toast : $('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), ms);
}

function burst(x, z, color = 0x9eefff, seenBy = players.map(() => true), count = 14, y = 0.9) {
  const geom = new THREE.TetrahedronGeometry(0.11);
  geom.userData = {};
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ color, transparent: true }));
    m.userData.shared = true;
    m.position.set(x, y, z);
    const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 3;
    game.particles.push({ m, seenBy, floor: y < 0.5 ? y : undefined, vx: Math.cos(a) * s, vy: 2 + Math.random() * 3, vz: Math.sin(a) * s, life: 0.7 });
    game.matchGroup.add(m);
  }
}

function updateParticles(dt) {
  game.particles = game.particles.filter((p) => {
    p.life -= dt;
    if (p.life <= 0) { game.matchGroup.remove(p.m); p.m.material.dispose(); return false; }
    p.vy -= 12 * dt;
    p.m.position.x += p.vx * dt; p.m.position.y = Math.max(p.floor ?? 0.05, p.m.position.y + p.vy * dt); p.m.position.z += p.vz * dt;
    p.m.rotation.x += 6 * dt; p.m.rotation.y += 5 * dt;
    p.m.material.opacity = Math.min(1, p.life * 2);
    return true;
  });
}

// Walls are taller than every character, so anyone the player has no line of
// sight to is hidden. The whole arena is revealed once the round ends.
function visibleTo(p, e) {
  if (!p.ent || e === p.ent || game.state === 'ended') return true;
  return game.world.sees(p.ent.pos, e.pos);
}
const seenByAll = (e) => players.map((p) => visibleTo(p, e));

function playerDirection(e) {
  const { move, world } = e.inputCache;
  if (world) return world;
  const f = e.player.rig.forward, r = e.player.rig.right;
  return { x: f.x * move.y + r.x * move.x, z: f.z * move.y + r.z * move.x, mag: Math.min(1, Math.hypot(move.x, move.y)) };
}

// ---- simulation ---------------------------------------------------------------
function handleMotionEvents(e, events) {
  let seen = null;
  for (const ev of events) {
    if (ev.type === 'scriptEnd' || ev.type === 'slideEnd') continue;
    seen ??= seenByAll(e);
    if (!seen.some(Boolean)) return;
    if (ev.type === 'jump') sfx.jump(e.pos);
    else if (ev.type === 'land') { sfx.land(e.pos, ev.hard); if (ev.fall > 0.6) burst(e.pos.x, e.pos.z, 0xd9c7a6, seen, ev.hard ? 6 : 3, e.y + 0.08); }
    else if (ev.type === 'vault' || ev.type === 'mantle') sfx.vault(e.pos);
    else if (ev.type === 'slide') sfx.slide(e.pos);
    else if (ev.type === 'stumble') { burst(e.pos.x - ev.nx * RADIUS, e.pos.z - ev.nz * RADIUS, 0xd9c7a6, seen, 4); sfx.stumble(e.pos); }
  }
}

function step(dt) {
  const { world, entities, config } = game;
  if (game.countdown > 0) {
    const prev = Math.ceil(game.countdown);
    game.countdown -= dt;
    if (Math.ceil(game.countdown) !== prev && game.countdown > 0) sfx.countdown(Math.ceil(game.countdown));
    if (game.countdown <= 0) { toast('GO!', 900); sfx.countdown(0); }
  } else if (game.maze) {
    game.elapsed += dt;
  } else {
    game.time = Math.max(0, game.time - dt);
  }
  const locked = game.countdown > 0;
  if (!locked) game.stats.elapsed += dt;
  if (!locked && game.series) {
    for (const event of updateSeries(game.series, entities, dt)) {
      if (event.type === 'infected') {
        updateRoleAppearance(event.player);
        if (seenByAll(event.player).some(Boolean)) { sfx.tag(event.player.pos); sfx.reaction('infected', event.player.pos); }
        if (event.player.human) toast('Infected! You are now a seeker.', 2000, event.player);
      }
    }
  }

  for (const e of entities) {
    e.grace = Math.max(0, e.grace - dt);
    let dir = { x: 0, z: 0, mag: 0 }, mul = 1;
    if (!e.frozen && !e.escaped && !e.gaveUp && !e.caught && !(locked && (e.seeker || game.maze))) {
      if (e.human) dir = playerDirection(e);
      else {
        e.think = (e.think ?? Math.random() * 0.1) - dt;
        if (e.think <= 0 || !e.lastDir) {
          e.lastDir = e.brain.think(0.1 + Math.max(0, -e.think));
          e.lastMul = e.brain.speedMul;
          const bc = e.brain.cmd;
          e.cpuJump ||= bc.jump; e.cpuSlide ||= bc.slide; e.cpuClimb = bc.climb;
          e.think = 0.1;
        }
        dir = { ...e.lastDir, mag: Math.hypot(e.lastDir.x, e.lastDir.z) };
        mul = e.lastMul ?? 1;
      }
    }
    const zoneTarget = world.zoneSlow(e.pos.x, e.pos.z, e.y ?? 0);
    e.zoneMul = (e.zoneMul ?? 1) + (zoneTarget - (e.zoneMul ?? 1)) * (1 - Math.exp(-8 * dt));
    mul *= e.zoneMul * (e.stumble > 0 ? STUMBLE_MUL : 1);
    const cmd = e.cmd ??= {};
    const trav = config.traversal !== false && !e.frozen && !e.escaped && !e.gaveUp && !e.caught;
    cmd.x = dir.x; cmd.z = dir.z; cmd.mag = dir.mag; cmd.speed = (e.seeker ? SEEKER_SPEED : RUNNER_SPEED) * mul;
    cmd.traversal = trav;
    cmd.jump = trav && !!(e.human ? e.jumpQ : e.cpuJump); cmd.slide = trav && !!(e.human ? e.slideQ : e.cpuSlide);
    cmd.climb = trav && !!(e.human ? e.climbHeld : e.cpuClimb);
    e.jumpQ = e.slideQ = e.cpuJump = e.cpuSlide = false;
    cmd.faceX = Math.sin(e.char.yaw); cmd.faceZ = Math.cos(e.char.yaw);
    const events = stepEntity(e, cmd, world, dt);
    if (events.length) handleMotionEvents(e, events);
    if (e.sliding) {
      e.dust = (e.dust ?? 0) - dt;
      if (e.dust <= 0) { e.dust = 0.08; const seen = seenByAll(e); if (seen.some(Boolean)) burst(e.pos.x, e.pos.z, DUST[world.layout.theme] ?? 0xd9c7a6, seen, 2, e.y + 0.08); }
    }
    if (e === game.player && !locked && zoneTarget < 0.95) {
      game.stats.hazardTime += dt;
      if (!e.inZone) game.stats.hazardEntries++;
    }
    if (zoneTarget < 0.95 && !e.inZone) sfx.splash(e.pos);
    e.inZone = zoneTarget < 0.95;
    if (e.human && e === players[0].ent && players.length === 1 && !e.frozen) sfx.footstep(Math.hypot(e.vel.x, e.vel.z), dt);
  }

  // Soft separation so characters do not stack.
  for (let i = 0; i < entities.length; i++) for (let j = i + 1; j < entities.length; j++) {
    const a = entities[i], b = entities[j];
    if (Math.abs(a.y - b.y) > 1) continue;
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz);
    if (d > 0 && d < RADIUS * 1.6 && !(a.seeker !== b.seeker && !a.frozen && !b.frozen)) {
      const push = (RADIUS * 1.6 - d) * 0.5;
      const aw = a.frozen ? 0 : 1, bw = b.frozen ? 0 : 1, tw = aw + bw || 1;
      a.pos.x -= (dx / d) * push * 2 * aw / tw; a.pos.z -= (dz / d) * push * 2 * aw / tw;
      b.pos.x += (dx / d) * push * 2 * bw / tw; b.pos.z += (dz / d) * push * 2 * bw / tw;
    }
  }
  for (const e of entities) fixup(e, world);

  if (game.maze) {
    for (const e of entities) {
      if (!e.escaped && !e.gaveUp && !e.caught && Math.hypot(e.pos.x - game.maze.exit.x, e.pos.z - game.maze.exit.z) < 1.4) {
        e.escaped = true;
        e.finishTime = game.elapsed;
        e.vel.x = e.vel.z = 0;
        if (seenByAll(e).some(Boolean)) sfx.reaction('escape', e.pos);
        toast(`Escaped in ${e.finishTime.toFixed(1)}s!`, 2500, e);
      }
    }
    if (!locked) for (const e of game.maze.monster.update(dt, world, entities)) {
      e.caught = true;
      e.vel.x = e.vel.z = 0;
      e.player.pane.giveUp.hidden = true;
      if (players.length === 1) $('give-up').hidden = true;
      toast('Caught by the monster!', 2500, e);
      sfx.lose();
    }
    if (entities.every((e) => e.escaped || e.gaveUp || e.caught)) endMaze();
    return;
  }

  if (!locked) {
    for (const s of entities) {
      if (!s.seeker || s.frozen) continue;
      for (const r of entities) {
        if (!s.seeker || s.frozen) break;
        if (r.seeker || r.frozen || r.grace > 0) continue;
        if (dist(s, r) < TAG_RANGE - (r.sliding ? 0.2 : 0) && Math.abs(s.y - r.y) < 1.2 && !world.blocked(s.pos.x, s.pos.z, r.pos.x, r.pos.z, 0, 'tag', s.y, r.y)) {
          if (game.series && seriesTag(game.series, s, r)) {
            noteTag(s, r);
            r.vel.x = r.vel.z = 0;
            updateRoleAppearance(s);
            updateRoleAppearance(r);
            const seen = seenByAll(r);
            if (seen.some(Boolean)) { burst(r.pos.x, r.pos.z, 0x9eefff, seen); sfx.tag(r.pos); sfx.freeze(r.pos); sfx.reaction('frozen', r.pos); }
            if (r.human) toast(config.mode === 'tag' ? `${s.name} tagged you. You are IT!` : `${s.name} froze you! Rescue before infection.`, 2000, r);
          } else if (!game.series) freeze(r, s);
        }
      }
    }
    if (config.mode === 'outbreak' && !entities.some((e) => !e.seeker && !e.frozen)) {
      endSeriesRound();
      return;
    }
    if (config.mode === 'outbreak' || (config.mode === 'freeze' && config.rescue)) updateThaw(dt);
  }

  if (game.series) {
    if (game.time <= 0) endSeriesRound();
    return;
  }
  // Win checks
  const active = entities.filter((e) => !e.seeker && !e.frozen).length;
  if (active === 0) endMatch('seekers');
  else if (game.time <= 0) endMatch('runners');
}

function noteTag(by, r) {
  if (r === game.player) game.stats.tagged++;
  if (by === game.player) game.stats.tagsMade++;
}

function freeze(r, by) {
  noteTag(by, r);
  r.frozen = true; r.thaw = 0; r.vel.x = r.vel.z = 0;
  const seen = seenByAll(r);
  if (seen.some(Boolean)) { burst(r.pos.x, r.pos.z, 0x9eefff, seen); sfx.tag(r.pos); sfx.freeze(r.pos); sfx.reaction('frozen', r.pos); }
  if (r.human) toast(`${by.name} froze you! Wait for a rescue.`, 2200, r);
  else if (by.human) toast(`Froze ${r.name}! ${game.entities.filter((e) => !e.seeker && e.frozen).length}/${game.config.runners}`, 1000, by);
}

function updateThaw(dt) {
  for (const f of game.entities) {
    if (f.seeker || !f.frozen) continue;
    const helpers = game.entities.some((h) => !h.seeker && !h.frozen && h !== f && dist(h, f) < THAW_RANGE && game.world.sees(h.pos, f.pos));
    f.thaw = helpers ? Math.min(1, f.thaw + dt / THAW_TIME) : game.config.mode === 'outbreak' ? 0 : Math.max(0, f.thaw - dt * 1.5);
    const camping = game.config.mode === 'outbreak' && game.entities.some((s) => s.seeker && dist(s, f) < THAW_RANGE && game.world.sees(s.pos, f.pos));
    f.campTime = camping ? (f.campTime || 0) + dt : 0;
    if (f.thaw >= 1 || f.campTime >= 3) {
      const me = game.player;
      if (f.thaw >= 1 && me && me !== f && !me.seeker && !me.frozen && dist(me, f) < THAW_RANGE && game.world.sees(me.pos, f.pos)) game.stats.thaws++;
      f.frozen = false; f.thaw = 0; f.infection = 0; f.grace = f.campTime >= 3 ? 5 : GRACE; f.campTime = 0;
      const seen = seenByAll(f);
      if (seen.some(Boolean)) { burst(f.pos.x, f.pos.z, 0xbdf3ff, seen, 40); sfx.thaw(f.pos); sfx.reaction('thaw', f.pos); }
      if (f.human) toast('Thawed! Run!', 1500, f);
    }
  }
}

function updateRoleAppearance(e) {
  e.char.setSeeker(e.seeker);
  e.tag.setSeeker(e.seeker);
  if (!e.human) e.mark.material.color.setHex(e.seeker ? 0xff3b52 : 0x64e5ff);
  else if (players.length === 1) {
    e.mark.material.color.setHex(e.seeker ? 0xff3b52 : 0xffffff);
    e.arrow.material.color.setHex(e.seeker ? 0xff3b52 : 0xffffff);
  }
}

function playerName(e) {
  return e.human && !/^P\d$/.test(e.name) && players.length > 1 ? `${e.name} (P${e.player.index + 1})` : e.name;
}

// Campaign: score the finished match, save progress and fill the result dialog (shown by revealResult).
function finishCampaign() {
  const level = game.campaign;
  if (!level) return;
  const res = evaluateLevel(level, game.stats);
  const info = game.campaignResult = campaignUI.record(level, res);
  campaignUI.renderResult(info);
  $('result-tag').textContent = `CAMPAIGN · LEVEL ${level.id}`;
  $('result-title').textContent = res.cleared ? `Level cleared! ${'★'.repeat(info.rec.best)}` : 'Level failed';
  if (!res.cleared) $('result-description').textContent = `${$('result-description').textContent} Try again!`;
}

function revealResult() {
  $('result').hidden = false;
  if (game.campaignResult) campaignUI.popStars(game.campaignResult);
}

function endSeriesRound() {
  const series = game.series;
  game.state = 'ended';
  game.nextIt = game.entities.find((e) => e.seeker)?.id;
  const ranked = standings(series);
  const final = series.round >= series.rounds;
  const winners = final ? seriesLeaders(series).map((entry) => entry.id) : [];
  for (const e of game.entities) e.joyTarget = winners.includes(e.id);
  $('result-tag').textContent = final ? 'SERIES COMPLETE' : `ROUND ${series.round} OF ${series.rounds}`;
  $('result-title').textContent = final ? `${winners.map((id) => playerName(game.entities.find((e) => e.id === id))).join(' & ')} win!` : 'Round complete';
  $('result-description').textContent = ranked.map((entry) =>
    `${playerName(game.entities.find((e) => e.id === entry.id))}: ${entry.score.toFixed(1)}s`).join(' · ');
  $('next-round').hidden = final;
  $('replay').hidden = !final;
  if (final) {
    const me = game.player;
    const mine = series.scores.get(me.id) ?? 0, scores = [...series.scores.values()];
    // Campaign timed tag is cleared by finishing at or below the average IT time (someone is nearly always at 0s).
    const won = game.campaign && series.mode === 'tag' ? mine <= scores.reduce((a, b) => a + b, 0) / scores.length + 1e-6 : winners.includes(me.id);
    Object.assign(game.stats, { won, humanFrozen: me.frozen && !me.seeker, score: series.scores.get(me.id) ?? 0, finishTime: game.stats.elapsed });
    finishCampaign();
  }
  revealResult();
  if (final) sfx.win(); else sfx.results();
}

function nextSeriesRound() {
  const series = game.series;
  series.round++;
  startSeriesRound(series, game.entities, game.nextIt);
  const placed = [];
  for (const e of game.entities) {
    let pos;
    for (let tries = 0; tries < 100; tries++) {
      pos = game.world.randomOpenPoint();
      if (placed.every((other) => Math.hypot(pos.x - other.x, pos.z - other.z) > 3)) break;
    }
    placed.push(pos);
    e.pos.x = pos.x; e.pos.z = pos.z;
    e.vel.x = e.vel.z = 0;
    e.campTime = 0;
    e.think = 0;
    e.lastDir = null;
    if (e.brain) e.brain = new Brain(game, e, e.scout ? 'scout' : game.config.level);
    updateRoleAppearance(e);
  }
  for (const p of players) { p.tap.target = null; p.nav.reset(); p.rig.snap = true; }
  game.time = series.duration;
  game.countdown = COUNTDOWN;
  game.state = 'playing';
  $('result').hidden = true;
  $('next-round').hidden = true;
}

function endMaze() {
  game.state = 'ended';
  $('paused').hidden = true;
  const finishers = game.entities.filter((e) => e.escaped).sort((a, b) => a.finishTime - b.finishTime);
  for (const e of game.entities) e.joyTarget = e.escaped;
  $('result-tag').textContent = 'MAZE DASH';
  $('result-title').textContent = finishers.length ? 'Maze complete!' : 'Maze ended';
  $('result-description').textContent = game.entities.map((e) =>
    `${playerName(e)}: ${e.escaped ? `${e.finishTime.toFixed(1)}s` : e.caught ? 'caught' : 'gave up'}`).join(' · ');
  $('next-round').hidden = true;
  $('replay').hidden = false;
  const me = game.player;
  Object.assign(game.stats, { won: Boolean(me.escaped), finishTime: me.finishTime ?? 0 });
  finishCampaign();
  revealResult();
}

function giveUp(e) {
  if (!['playing', 'paused'].includes(game.state) || !game.maze || !e || e.escaped || e.gaveUp || e.caught) return;
  e.gaveUp = true;
  e.vel.x = e.vel.z = 0;
  e.player.pane.giveUp.hidden = true;
  if (game.entities.every((player) => player.escaped || player.gaveUp || player.caught)) endMaze();
  else if (game.state === 'paused') updateMazeGiveUps();
}

function endMatch(winner) {
  game.state = 'ended';
  const humanSeeker = game.config.role === 'seeker';
  const won = (winner === 'seekers') === humanSeeker;
  for (const e of game.entities) e.joyTarget = (e.seeker === (winner === 'seekers')) ? 1 : 0;
  $('result-tag').textContent = players.length > 1 ? 'ROUND OVER' : won ? 'YOU WIN' : 'ROUND OVER';
  $('result-title').textContent = winner === 'seekers' ? 'Everyone’s frozen.' : 'Time’s up — runners escape.';
  const frozen = game.entities.filter((e) => !e.seeker && e.frozen).length;
  const free = game.entities.filter((e) => !e.seeker && !e.frozen).map((e) => e.name);
  const freeNote = winner === 'runners' && free.length ? ` Still free: ${free.slice(0, 4).join(', ')}${free.length > 4 ? ` +${free.length - 4}` : ''}.` : '';
  const outcomes = players.length > 1 ? ` · ${players.map((p) => `P${p.index + 1} ${p.ent.seeker === (winner === 'seekers') ? 'wins' : 'loses'}`).join(' · ')}` : '';
  $('result-description').textContent = `${frozen}/${game.config.runners} runners frozen · ${Math.round(game.config.duration - game.time)}s played${outcomes}.${freeNote}`;
  const me = game.player;
  Object.assign(game.stats, { won, humanFrozen: me.frozen && !me.seeker, frozenAtEnd: frozen, finishTime: game.stats.elapsed });
  finishCampaign();
  won ? sfx.win() : sfx.lose();
  setTimeout(() => { if (game.state === 'ended') revealResult(); }, 1600);
}

// ---- rendering / HUD -------------------------------------------------------------
function drawMinimap(p) {
  const { world, entities } = game;
  const player = p.ent, mini = players.length > 1 ? p.pane.map : $('minimap'), mctx = mini.getContext('2d');
  const s = mini.width, k = s / SIZE;
  mctx.clearRect(0, 0, s, s);
  mctx.fillStyle = 'rgba(11,19,32,.82)'; mctx.fillRect(0, 0, s, s);
  if (game.maze && performance.now() - (p.lastExplore || 0) > 250) {
    p.lastExplore = performance.now();
    const cx = Math.floor(player.pos.x + HALF), cz = Math.floor(player.pos.z + HALF);
    for (let z = Math.max(0, cz - 6); z <= Math.min(63, cz + 6); z++) {
      for (let x = Math.max(0, cx - 6); x <= Math.min(63, cx + 6); x++) {
        const point = { x: x + 0.5 - HALF, z: z + 0.5 - HALF };
        if (Math.hypot(point.x - player.pos.x, point.z - player.pos.z) <= 6 && world.sees(player.pos, point)) p.explored[z * 64 + x] = 1;
      }
    }
  }
  if (game.maze) {
    mctx.fillStyle = '#2f4f49';
    for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) {
      if (p.explored[z * 64 + x]) mctx.fillRect(x * k, z * k, k + 0.5, k + 0.5);
    }
    const o = (game.maze.layout.maze.origin + HALF) * k, side = game.maze.layout.maze.size * game.maze.layout.maze.cellSize * k;
    mctx.strokeStyle = 'rgba(160,200,150,.35)'; mctx.lineWidth = 1; mctx.strokeRect(o - 1, o - 1, side + 2, side + 2);
  }
  const zoneColors = { mud: '#8a5a32', puddle: '#5fb0e8', sand: '#e3cf94', leaves: '#d98a3a' };
  for (const z of world.zones) {
    mctx.fillStyle = zoneColors[z.type] ?? '#888'; mctx.globalAlpha = 0.22;
    mctx.fillRect((z.minX + HALF) * k, (z.minZ + HALF) * k, z.w * k, z.d * k);
  }
  // Raised platforms: higher decks drawn brighter, ramps / stairs in warm tint, outlined so they read over the floor.
  for (const pl of [...world.platforms].sort((q, r) => (q.top ?? q.to) - (r.top ?? r.to))) {
    const top = pl.top ?? Math.max(pl.from ?? 0, pl.to ?? 0), x = (pl.minX + HALF) * k, z = (pl.minZ + HALF) * k, w = (pl.maxX - pl.minX) * k, d = (pl.maxZ - pl.minZ) * k;
    mctx.globalAlpha = 0.16 + Math.min(top, 5) * 0.07;
    mctx.fillStyle = pl.shape === 'floor' ? '#9fc4ff' : '#ffc27a';
    mctx.fillRect(x, z, w, d);
    mctx.globalAlpha = 0.55; mctx.strokeStyle = '#d7e6ff'; mctx.lineWidth = 1;
    mctx.strokeRect(x + 0.5, z + 0.5, w - 1, d - 1);
  }
  mctx.globalAlpha = 1;
  for (const w of world.obstacles) {
    if (game.maze) {
      const long = Math.max(w.w, w.d) / 2 - 1, ax = w.w > w.d;
      const at = (x, z) => p.explored[Math.max(0, Math.min(63, Math.floor(z + HALF))) * 64 + Math.max(0, Math.min(63, Math.floor(x + HALF)))];
      // Walls count as explored when a floor cell beside them was seen.
      const seen = [-long, 0, long].some((o) => [-1, 1].some((side) => ax ? at(w.x + o, w.z + side) : at(w.x + side, w.z + o)));
      if (!seen) continue;
    }
    if (game.maze && w.kind === 'wall') {
      // Hedge walls as thin rounded strokes.
      const horizontal = w.w > w.d, cx = (w.x + HALF) * k, cz = (w.z + HALF) * k, half = (horizontal ? w.w : w.d) * k / 2;
      mctx.strokeStyle = '#a9d68f'; mctx.lineWidth = Math.max(2, k * 0.8); mctx.lineCap = 'round';
      mctx.beginPath();
      if (horizontal) { mctx.moveTo(cx - half + 1, cz); mctx.lineTo(cx + half - 1, cz); } else { mctx.moveTo(cx, cz - half + 1); mctx.lineTo(cx, cz + half - 1); }
      mctx.stroke();
      continue;
    }
    mctx.fillStyle = w.soft ? '#6fae7a' : '#9aa7b4';
    mctx.globalAlpha = w.soft ? 0.4 : w.cls === 'low' ? 0.45 : w.cls === 'mid' ? 0.75 : 1;
    mctx.fillRect((w.minX + HALF) * k, (w.minZ + HALF) * k, w.w * k, w.d * k);
  }
  mctx.globalAlpha = 1;
  if (game.maze) {
    const exit = game.maze.exit;
    const beat = 0.5 + 0.5 * Math.sin(performance.now() / 260);
    if (p.explored[Math.floor(exit.z + HALF) * 64 + Math.floor(exit.x + HALF)]) {
      const ex = (exit.x + HALF) * k, ez = (exit.z + HALF) * k, r = 5 + beat * 2;
      mctx.fillStyle = `rgba(100,229,255,${0.15 + beat * 0.2})`;
      mctx.beginPath(); mctx.arc(ex, ez, r + 4, 0, 6.283); mctx.fill();
      mctx.fillStyle = '#64e5ff';
      mctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r;
        mctx[i ? 'lineTo' : 'moveTo'](ex + Math.cos(a) * q, ez + Math.sin(a) * q);
      }
      mctx.closePath(); mctx.fill();
    }
    const start = game.maze.start;
    mctx.strokeStyle = '#ffd36b'; mctx.lineWidth = 1.5;
    mctx.beginPath(); mctx.arc((start.x + HALF) * k, (start.z + HALF) * k, 4, 0, 6.283); mctx.stroke();
    const monster = game.maze.monster?.pos;
    if (monster && (world.sees(player.pos, monster) || Math.hypot(monster.x - player.pos.x, monster.z - player.pos.z) < 7)) {
      const mx = (monster.x + HALF) * k, mz = (monster.z + HALF) * k;
      mctx.fillStyle = `rgba(255,70,90,${0.2 + beat * 0.25})`;
      mctx.beginPath(); mctx.arc(mx, mz, 8, 0, 6.283); mctx.fill();
      mctx.fillStyle = '#ff3b52';
      mctx.beginPath(); mctx.arc(mx, mz, 4.2, 0, 6.283); mctx.fill();
    }
  }
  for (const e of entities) {
    // Hidden characters stay off the map; frozen runners are always known.
    if (!e.seenBy[p.index] && !(e.frozen && !e.seeker)) continue;
    const x = (e.pos.x + HALF) * k, y = (e.pos.z + HALF) * k;
    mctx.fillStyle = e.frozen ? '#8ff3ff' : e.seeker ? '#ff3b52' : '#ffd23f';
    mctx.beginPath(); mctx.arc(x, y, e.human ? 5 : 3.2, 0, 6.283); mctx.fill();
    if (e.human) {
      mctx.strokeStyle = players.length > 1 ? '#' + PLAYER_COLORS[e.player.index].toString(16).padStart(6, '0') : '#fff'; mctx.lineWidth = 2; mctx.stroke(); }
  }
  // Camera direction wedge
  if (player) {
    const px = (player.pos.x + HALF) * k, py = (player.pos.z + HALF) * k, f = p.rig.forward;
    mctx.strokeStyle = 'rgba(255,255,255,.7)'; mctx.lineWidth = 2;
    mctx.beginPath(); mctx.moveTo(px, py); mctx.lineTo(px + f.x * 16, py + f.z * 16); mctx.stroke();
  }
}

function updateHud() {
  const t = game.maze ? Math.floor(game.elapsed) : Math.ceil(game.time);
  $('time').textContent = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  const amount = game.maze ? game.entities.filter((e) => e.escaped).length
    : game.series?.mode === 'tag' ? game.series.round
    : game.series?.mode === 'outbreak' ? game.entities.filter((e) => e.seeker && !e.scout).length
    : game.entities.filter((e) => !e.seeker && e.frozen).length;
  const total = game.maze ? game.entities.length : game.series?.mode === 'tag' ? game.series.rounds : game.config.runners;
  $('score-label').textContent = game.maze ? 'ESCAPED' : game.series?.mode === 'tag' ? 'ROUND' : game.series?.mode === 'outbreak' ? 'INFECTED' : 'FROZEN';
  $('role-label').textContent = game.maze ? 'MAZE' : game.player.seeker ? 'SEEKER' : 'RUNNER';
  for (const p of players) {
    const state = game.maze ? (p.ent.escaped ? 'Escaped' : p.ent.caught ? 'Caught' : p.ent.gaveUp ? 'Gave up' : 'Find exit')
      : p.ent.seeker ? 'IT' : p.ent.frozen ? `Frozen${p.ent.infection > 0 ? ` ${p.ent.infection.toFixed(1)}s` : ''}` : 'Runner';
    const score = game.series && game.series.scores.has(p.ent.id) ? ` · ${game.series.scores.get(p.ent.id).toFixed(1)}s` : '';
    p.pane.tag.textContent = `P${p.index + 1} · ${state}${score}`;
  }
  if (game.series) {
    const score = game.series.scores.get(game.player.id) ?? 0;
    const infection = game.player.frozen && game.player.infection > 0 ? ` · Infection in ${game.player.infection.toFixed(1)}s` : '';
    $('objective').textContent = `Round ${game.series.round}/${game.series.rounds} · Your ${game.series.mode === 'tag' ? 'IT time' : 'survival score'}: ${score.toFixed(1)}s${infection}`;
  }
  $('frozen-count').textContent = amount;
  $('frozen-total').textContent = total;
  $('freeze-fill').style.width = `${(amount / total) * 100}%`;
  const c = $('countdown');
  if (game.countdown > 0) { c.textContent = Math.ceil(game.countdown); c.classList.add('show'); } else c.classList.remove('show');
}

function render(dt, cam) {
  const { entities, world } = game;
  for (const e of entities) {
    const nearTarget = e.seeker && !e.frozen && entities.some((r) => !r.seeker && !r.frozen && r.grace <= 0 && dist(e, r) < 2.4);
    e.seenBy = seenByAll(e);
    // Smoothed display height: steps and ramps ease in, jumps and scripted moves follow the sim exactly.
    e.dy = e.dy === undefined || !e.grounded || e.m.script || Math.abs(e.y - e.dy) > 0.6 ? e.y : e.dy + (e.y - e.dy) * (1 - Math.exp(-30 * dt));
    e.char.group.position.set(e.pos.x, e.dy, e.pos.z);
    const celebrating = game.state === 'ended' && e.joyTarget;
    e.char.setSeeker(e.seeker);
    e.tag.setSeeker(e.seeker);
    // Characters nobody can see skip their animation work.
    if (celebrating || e.human || e.seenBy.includes(true)) {
      e.char.update(dt, e.vel, { frozen: e.frozen && game.state !== 'ended', caught: e.caught, thaw: e.thaw, reach: nearTarget && game.countdown <= 0 ? 1 : 0, joy: celebrating ? 1 : 0, traversal: e.pose });
    }
    const ground = e.grounded && !e.m.script ? e.floorY : world.groundHeight(e.pos.x, e.pos.z, e.y);
    e.mark.position.set(e.pos.x, ground + 0.03, e.pos.z);
    e.mark.scale.setScalar(1 / (1 + Math.max(0, e.dy - ground) * 0.45));
    e.mark.material.opacity = (e.human ? 0.45 + Math.sin(performance.now() / 250) * 0.12 : e.grace > 0 ? 0.6 : 0.22);
    e.thawOn = e.frozen && e.thaw > 0.02;
    e.iceOn = e.frozen && !e.seeker && game.state !== 'ended';
    if (e.iceOn) {
      const crack = e.thaw, shake = crack * 0.03;
      e.ice.position.set(e.pos.x + (Math.random() - 0.5) * shake, 1.0 + e.dy, e.pos.z + (Math.random() - 0.5) * shake);
      e.ice.material.opacity = 0.42 - crack * 0.2;
    }
    if (e.thawOn) { e.thawDisc.position.set(e.pos.x, ground + 0.04, e.pos.z); e.thawDisc.scale.setScalar(Math.max(0.05, e.thaw)); }
    if (e.arrow) e.arrow.position.set(e.pos.x, e.dy + 2.5 + Math.sin(performance.now() / 280) * 0.12, e.pos.z);
    e.blink = e.grace > 0 ? Math.floor(performance.now() / 90) % 2 === 0 : true;
  }
  updateParticles(dt);
  game.maze?.marker.userData.update?.(dt);
  world.animate?.(performance.now() / 1000);
  if (cam) for (const p of players) if (p.ent) {
    p.rig.focusY = p.ent.floorY + (p.ent.dy - p.ent.floorY) * 0.4; // jumps lift the view only a little
    p.rig.update(dt, p.ent.pos, p.ent.vel, p.ent.char.yaw, world);
  }
  drawViews();
}

// Visibility, wall fade and target marker are per view, so apply them just before each viewport renders.
function drawViews() {
  const n = players.length;
  renderer.setScissorTest(n > 1);
  for (const p of players) {
    const idx = p.index;
    for (const e of game.entities) {
      const vis = !!e.seenBy?.[idx];
      const cameraClose = game.maze && e === p.ent && p.camera.position.distanceTo(new THREE.Vector3(e.pos.x, 1.65, e.pos.z)) < 1;
      e.char.group.visible = vis && e.blink && !cameraClose;
      e.tag.sprite.visible = e !== p.ent && Math.hypot(e.pos.x - p.ent.pos.x, e.pos.z - p.ent.pos.z) < 32;
      e.mark.visible = vis;
      e.thawDisc.visible = vis && e.thawOn;
      e.ice.visible = vis && !!e.iceOn;
      if (e.arrow) e.arrow.visible = vis;
    }
    for (const pr of game.particles) pr.m.visible = !!pr.seenBy[idx];
    for (const q of pool) q.mark.visible = q === p && q.markOn;
    if (game.maze) {
      game.maze.marker.visible = game.world.sees(p.ent.pos, game.maze.exit);
      game.maze.monster.group.visible = game.world.sees(p.ent.pos, game.maze.monster.pos);
    }
    if (game.world && p.ent) p.rig.applyFade(game.world);
    const r = p.rect, y = innerHeight - r.y - r.h;
    renderer.setViewport(r.x, y, r.w, r.h);
    renderer.setScissor(r.x, y, r.w, r.h);
    renderer.render(scene, p.camera);
  }
}

// Click / tap to move. Returns a world-space direction for the player, or null.
function tapControl(p, poll, dt) {
  const e = p.ent;
  if (p.scheme !== 'tap') { p.tap.target = null; p.markOn = false; return null; }
  if (poll.touching) {
    p.tap.target = null;
    p.markOn = false;
    if (!poll.aim?.touch || e.frozen || e.escaped || e.gaveUp || e.caught) return null;
    const r = p.rect;
    const projected = new THREE.Vector3(e.pos.x, 0.9, e.pos.z).project(p.camera);
    const character = { x: r.x + (projected.x + 1) * r.w / 2, y: r.y + (1 - projected.y) * r.h / 2 };
    return holdDirection(poll.aim, character, p.rig.forward, p.rig.right);
  }
  if (Math.hypot(poll.move.x, poll.move.y) > 0.1) p.tap.target = null; // keyboard / gamepad take over
  else {
    const pt = poll.aim ?? poll.tap;
    const g = pt && pickGround(p, pt.x, pt.y);
    if (g) { p.tap.target = g; p.tap.stuck = 0; }
  }
  const target = p.tap.target;
  p.markOn = !!target;
  if (!target || e.frozen) return null;
  const d = Math.hypot(target.x - e.pos.x, target.z - e.pos.z);
  const dir = p.nav.steer(game.world, e.pos, target, dt);
  const speed = Math.hypot(e.vel.x, e.vel.z);
  p.tap.stuck = speed < 0.3 && d > 1 ? p.tap.stuck + dt : 0;
  if (d < 0.35 || (dir.x === 0 && dir.z === 0) || p.tap.stuck > 0.7) { p.tap.target = null; p.markOn = false; return null; }
  p.mark.position.set(target.x, 0.05, target.z);
  p.mark.scale.setScalar(1 + Math.sin(performance.now() / 160) * 0.12);
  return { x: dir.x, z: dir.z, mag: Math.max(0.4, Math.min(1, d / 1.2)) };
}

function syncAudio() {
  const state = game.state;
  sfx.setScene(state === 'menu' || !game.config ? 'menu' : state === 'ended' ? 'results' : 'match', { mode: game.config?.mode });
  sfx.setPaused(state === 'paused');
  if (state !== 'playing' || !game.entities.length) { sfx.setIntensity(0); return; }
  const p = players[0].ent, free = (e) => !e.frozen && !e.escaped && !e.caught && !e.gaveUp;
  const others = game.entities.filter((e) => e !== p && (p.seeker ? !e.seeker && free(e) : e.seeker && free(e)));
  let nearest = Math.min(Infinity, ...others.map((e) => Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z)));
  if (game.maze?.monster) nearest = Math.min(nearest, Math.hypot(game.maze.monster.pos.x - p.pos.x, game.maze.monster.pos.z - p.pos.z));
  const runners = game.entities.filter((e) => !e.seeker);
  sfx.setIntensity(matchIntensity({
    runner: !p.seeker, frozen: p.frozen, nearestThreat: nearest, timeLeft: game.maze ? Infinity : game.time,
    frozenFraction: game.config.mode === 'maze' || !runners.length ? 0 : runners.filter((e) => e.frozen).length / runners.length,
  }));
  const rig = players[0].rig;
  sfx.setListener(players.length === 1 ? { x: p.pos.x, z: p.pos.z, rx: rig.right.x, rz: rig.right.z } : null);
}

// ---- main loop -----------------------------------------------------------------
let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  syncAudio();
  sfx.update(!document.hidden);
  if (game.state !== 'playing') menuController.update(navigator.getGamepads?.(), now);
  else menuController.update(null, now);
  if (game.state === 'menu') {
    // The opaque title/setup screens cover the canvas, so skip rendering the arena behind them.
    if (!$('home').hidden || !$('menu').hidden || !$('campaign').hidden) return;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, innerWidth, innerHeight);
    renderer.render(scene, camera);
    return;
  }
  const polls = players.map((p) => p.input.poll(dt, game.state === 'playing'));
  if (game.state !== 'paused') {
    players.forEach((p, i) => {
      // In follow mode the camera turns with the character, so only tilt and zoom are manual.
      p.rig.rotate(p.camMode === 'follow' ? 0 : polls[i].yaw, polls[i].pitch);
      p.rig.zoom(polls[i].zoom);
    });
  }
  if (game.state === 'playing') {
    players.forEach((p, i) => { polls[i].world = tapControl(p, polls[i], dt);
      p.ent.inputCache = polls[i];
      p.ent.jumpQ ||= polls[i].jump; p.ent.slideQ ||= polls[i].slide; p.ent.climbHeld = polls[i].climb;
    });
    acc += dt;
    while (acc >= 1 / 60) { step(1 / 60); acc -= 1 / 60; if (game.state !== 'playing') break; }
    updateHud();
    render(dt, true);
    for (const p of players) drawMinimap(p);
  } else if (game.state === 'ended') {
    for (const e of game.entities) { e.vel.x *= 0.9; e.vel.z *= 0.9; }
    render(dt, true);
    for (const p of players) drawMinimap(p);
  } else {
    render(0, false);
  }
}

// ---- UI wiring --------------------------------------------------------------------
function pause(on = game.state === 'playing') {
  if (on && game.state === 'playing') {
    game.state = 'paused';
    for (const p of players) p.input.releaseAll();
    $('paused').hidden = false;
    updateMazeGiveUps();
  }
  else if (!on && game.state === 'paused') {
    game.state = 'playing';
    $('paused').hidden = true;
    for (const p of players) p.input.padStart = true;
    last = performance.now();
  }
}
for (const p of pool) p.input.onPause = () => pause(game.state === 'playing');
addEventListener('blur', () => pause(true));
document.addEventListener('visibilitychange', () => document.hidden && pause(true));

let matchRequest = 0;
async function requestMatch(config, quick = false) {
  const request = ++matchRequest;
  // Every CPU is an avatar; the maze has only human players.
  const needsAvatar = config.mode !== 'maze' || settings.appearances.slice(0, config.players).some((appearance) => appearance.model === 'supplied');
  let asset = null;
  if (needsAvatar) {
    setAvatarStatus('Loading the new character…');
    try { asset = await loadAvatar(); }
    catch (error) {
      if (request === matchRequest) setAvatarStatus('Character could not load. Check your connection and try again.');
      console.error('Character loading failed:', error);
      return;
    }
    if (request !== matchRequest) return;
    setAvatarStatus('');
  }
  startMatch(config, asset);
  if (quick) toast(`Quick play: ${{ freeze: 'Freeze Tag', tag: 'Timed Tag', outbreak: 'Freeze Outbreak', maze: 'Maze Dash' }[config.mode]}`, 2500);
}
function setAvatarStatus(message) {
  for (const el of document.querySelectorAll('.avatar-status, #avatar-status')) el.textContent = message;
}
$('start').addEventListener('click', () => { sfx.unlock(); requestMatch(readConfig()); });
$('replay').addEventListener('click', () => { sfx.unlock(); requestMatch(game.config); });
const campaignUI = initCampaignUI({ sfx, play: (level) => { sfx.unlock(); requestMatch(levelConfig(level)); } });
$('camp-next').addEventListener('click', () => {
  const next = levelById((game.campaign?.id ?? 0) + 1);
  if (next) { sfx.unlock(); requestMatch(levelConfig(next)); }
});
$('camp-select').addEventListener('click', () => {
  toMenu();
});
$('next-round').addEventListener('click', nextSeriesRound);
$('give-up').addEventListener('click', () => giveUp(game.player));
$('result-menu').addEventListener('click', () => toMenu(false));
$('pause-menu').addEventListener('click', toMenu);
$('resume').addEventListener('click', () => pause(false));
$('pause').addEventListener('click', () => pause(true));
$('custom-play').addEventListener('click', () => {
  $('home').hidden = true;
  $('menu').hidden = false;
  $('opt-mode').nextElementSibling?.querySelector('.on')?.focus();
});
$('setup-back').addEventListener('click', toHome);
$('quick-play').addEventListener('click', () => {
  const pick = (items) => items[Math.floor(Math.random() * items.length)];
  const mode = pick(['freeze', 'tag', 'outbreak', 'maze']);
  const base = readConfig();
  const roles = Array.from({ length: base.players }, () => pick(['runner', 'seeker']));
  const config = {
    ...base, mode, roles, role: roles[0], map: Math.floor(Math.random() * LAYOUTS.length),
    runners: pick([4, 6, 10]), seekers: pick([1, 2]), duration: pick([90, 120, 180]),
    mazeSize: pick([5, 7]), level: pick(['kid', 'scout']), rescue: true,
  };
  sfx.unlock();
  requestMatch(config, true);
});
$('auto-cam').addEventListener('click', (e) => {
  const on = !rig.autoFollow;
  for (const p of pool) p.rig.autoFollow = on;
  e.currentTarget.setAttribute('aria-pressed', String(on));
  e.currentTarget.textContent = `Auto-recentre: ${on ? 'on' : 'off'}`;
});

const HINTS = {
  direct: { separate: 'WASD move · Space jump · Shift slide · vault by running at low obstacles · drag / Q E look · Esc pause', follow: 'WASD move · Space jump · Shift slide · vault by running at low obstacles · camera turns with you · Esc pause' },
  tap: { separate: 'Click to move (hold to steer) · Space jump · Shift slide · right-drag / Q E look · Esc pause', follow: 'Click to move (hold to steer) · Space jump · Shift slide · camera turns with you · Esc pause' },
};
const SPLIT_HINT = 'P1 WASD + Q E · Space jump · Shift slide · P2 arrows + , . · Enter jump · Right Shift slide · P3/P4 controllers (pads go to P3, P4, then P1, P2) · each player can also touch their own screen · Esc / Start pause';
const uiCount = () => (game.state === 'menu' ? +$('opt-players').value : players.length);
const keyHint = (i, n) => (n === 1 ? '' : i === 0 ? 'WASD' : i === 1 ? 'Arrows' : 'Controller');

// Per-player control rows (movement, camera, screen position) for the menu and pause dialogs.
const SCHEMES = [['direct', 'Joystick · keys · gamepad'], ['tap', 'Tap / click to move']];
const CAMERAS = [['separate', 'Camera: you steer'], ['follow', 'Camera: follows you']];
const appearanceKeys = ['skin', 'hair', 'shirt', 'pants', 'shoe', 'accent', 'style', 'top', 'bottom', 'accessory'];
let studio;
function saveSettings() { localStorage.setItem('ft3d-settings', JSON.stringify(settings)); }
// Character selector: ten named presets, the editable "My character", and the Classic look.
{
  const select = $('appearance-model');
  for (const [label, gender] of [['Girls', 'girl'], ['Boys', 'boy']]) {
    const group = document.createElement('optgroup');
    group.label = label;
    for (const c of ROSTER.filter((r) => r.gender === gender)) group.append(new Option(c.name, `preset:${c.id}`));
    select.append(group);
  }
  const own = document.createElement('optgroup');
  own.label = 'Yours';
  own.append(new Option('My character (editable)', 'supplied'), new Option('Classic (simple look)', 'custom'));
  select.append(own);
}
const characterChoice = (a) => (a.model === 'custom' ? 'custom' : presetOf(a) ? `preset:${a.preset}` : 'supplied');
function showAppearance() {
  const index = +$('appearance-player').value;
  const appearance = settings.appearances[index];
  const preset = presetOf(appearance);
  $('appearance-model').value = characterChoice(appearance);
  for (const key of appearanceKeys) $(`appearance-${key}`).value = appearance[key];
  for (const option of document.querySelectorAll('#custom-appearance .avatar-only')) {
    option.hidden = option.disabled = appearance.model !== 'supplied';
  }
  $('appearance-accessory').closest('label').hidden = appearance.model !== 'supplied';
  $('custom-appearance').hidden = Boolean(preset);
  $('preset-info').hidden = !preset;
  if (preset) $('preset-note').textContent = `${preset.name} · ${preset.vibe}. This character has a fixed look.`;
  if (studio) studio.show(resolveAppearance(appearance));
}
function updateAppearancePlayers() {
  const select = $('appearance-player');
  const selected = Math.min(+select.value, +$('opt-players').value - 1);
  select.length = 0;
  for (let i = 0; i < +$('opt-players').value; i++) select.add(new Option(`Player ${i + 1}`, i));
  select.value = String(selected);
  showAppearance();
}
$('appearance-player').addEventListener('change', showAppearance);
document.querySelector('.studio').addEventListener('toggle', (event) => {
  if (event.currentTarget.open && !studio) {
    studio = new CharacterStudio($('character-preview'));
    showAppearance();
  } else if (event.currentTarget.open) studio?.animate();
});
for (const key of appearanceKeys) {
  $(`appearance-${key}`).addEventListener('input', (event) => {
    const index = +$('appearance-player').value;
    settings.appearances[index] = normalizeAppearance({ ...settings.appearances[index], [key]: event.target.value });
    saveSettings();
    showAppearance();
  });
}
$('appearance-model').addEventListener('change', (event) => {
  const index = +$('appearance-player').value;
  const choice = event.target.value;
  const patch = choice === 'custom' ? { model: 'custom', preset: '' }
    : choice === 'supplied' ? { model: 'supplied', preset: '' } : { model: 'supplied', preset: choice.slice(7) };
  settings.appearances[index] = normalizeAppearance({ ...settings.appearances[index], ...patch });
  saveSettings();
  showAppearance();
});
$('preset-copy').addEventListener('click', () => {
  const index = +$('appearance-player').value;
  const preset = presetOf(settings.appearances[index]);
  if (!preset) return;
  settings.appearances[index] = normalizeAppearance({ ...preset.appearance, preset: '' });
  saveSettings();
  showAppearance();
  $('appearance-style').focus();
});
$('appearance-reset').addEventListener('click', () => {
  const slot = +$('appearance-player').value;
  settings.appearances[slot] = normalizeAppearance({ model: settings.appearances[slot].model });
  saveSettings();
  showAppearance();
});
const splitRows = ['menu-split', 'pause-split'].map((id) => {
  const box = $(id);
  return pool.map((p, i) => {
    const row = document.createElement('div');
    row.className = 'split-row';
    const make = (key, opts) => {
      const sel = document.createElement('select');
      sel.dataset.key = key; sel.setAttribute('aria-label', `Player ${i + 1} ${key}`);
      for (const [v, t] of opts) sel.add(new Option(t, v));
      sel.addEventListener('change', () => {
        if (key === 'slot') settings.slots = assignSlot(settings.slots, uiCount(), i, +sel.value);
        else settings.players[i][key] = sel.value;
        applySettings();
      });
      return sel;
    };
    const tag = document.createElement('b');
    tag.textContent = `P${i + 1}`; tag.style.color = `#${PLAYER_COLORS[i].toString(16).padStart(6, '0')}`;
    row.append(tag, make('scheme', SCHEMES), make('camera', CAMERAS), make('slot', []));
    box.append(row);
    return row;
  });
});

function applySettings() {
  const n = uiCount(), split = n > 1;
  if (game.state !== 'menu') {
    players.forEach((p, i) => {
      const c = split ? settings.players[i] : settings;
      if (p.scheme !== c.scheme) { p.scheme = c.scheme; p.input.setScheme(c.scheme); p.tap.target = null; }
      p.camMode = c.camera;
      p.rig.mode = c.camera;
      p.pane.el.dataset.scheme = c.scheme;
      p.pane.el.dataset.camera = c.camera;
      p.pane.tag.textContent = split ? `P${i + 1} · ${c.scheme === 'tap' ? 'Tap / click' : keyHint(i, n)}` : '';
      p.pane.tag.style.color = `#${PLAYER_COLORS[i].toString(16).padStart(6, '0')}`;
    });
    layout();
  }
  document.body.dataset.scheme = settings.scheme;
  document.body.dataset.camera = settings.camera;
  for (const id of ['opt-scheme', 'pause-scheme']) $(id).value = settings.scheme;
  for (const id of ['opt-camera', 'pause-camera']) $(id).value = settings.camera;
  for (const el of document.querySelectorAll('.solo-only')) el.hidden = split;
  for (const el of document.querySelectorAll('.split-only')) el.hidden = !split;
  const slots = normalizeSlots(settings.slots, n), labels = slotLabels(n);
  for (const rows of splitRows) rows.forEach((row, i) => {
    row.hidden = i >= n;
    if (i >= n) return;
    row.querySelector('[data-key=scheme]').value = settings.players[i].scheme;
    row.querySelector('[data-key=camera]').value = settings.players[i].camera;
    const sel = row.querySelector('[data-key=slot]');
    if (sel.options.length !== n) { sel.length = 0; labels.forEach((t, k) => sel.add(new Option(t, k))); }
    sel.value = slots[i];
  });
  $('hint').textContent = split ? SPLIT_HINT : HINTS[settings.scheme][settings.camera];
  localStorage.setItem('ft3d-settings', JSON.stringify(settings));
}
for (const id of ['opt-scheme', 'pause-scheme']) $(id).addEventListener('change', (e) => { settings.scheme = e.target.value; applySettings(); });
for (const id of ['opt-camera', 'pause-camera']) $(id).addEventListener('change', (e) => { settings.camera = e.target.value; applySettings(); });
function updateModeOptions() {
  const mode = $('opt-mode').value;
  const count = +$('opt-players').value;
  $('maze-size-label').hidden = mode !== 'maze';
  $('opt-role').parentElement.hidden = mode === 'outbreak' || mode === 'maze';
  for (let i = 2; i <= 4; i++) $(`role${i}-label`).hidden = !['freeze', 'tag'].includes(mode) || count < i;
  for (const id of ['opt-map', 'opt-runners', 'opt-seekers', 'opt-duration', 'opt-level']) {
    const hide = mode === 'maze' || (id === 'opt-seekers' && (mode === 'tag' || mode === 'outbreak'))
      || (id === 'opt-duration' && (mode === 'tag' || mode === 'outbreak'));
    $(id).parentElement.hidden = hide;
  }
  $('rescue-option').hidden = mode !== 'freeze';
  $('mode-help').textContent = mode === 'tag' ? 'Five 40-second rounds. The first player choosing Seeker starts as IT; otherwise a CPU starts. Lowest total IT time wins.'
    : mode === 'outbreak' ? 'Three 120-second rounds. Rescue frozen runners before infection spreads; most survival time wins.'
    : mode === 'maze' ? 'Find the glowing exit before the monster catches you. It starts hunting after 12 seconds: it is fast but has a short reach, so sidestep past it when it lunges. Sprinting outruns it. Each player finishes separately.'
    : 'Tag by touching. Walls block sight. Rescue frozen teammates by staying nearby.';
}
$('opt-mode').addEventListener('change', updateModeOptions);
$('opt-players').addEventListener('change', () => { updateModeOptions(); updateAppearancePlayers(); applySettings(); });
// On-screen camera turn buttons (tap scheme on touch devices) feed the same actions as Q / E.
for (const [id, act] of [['cam-left', 'yawL'], ['cam-right', 'yawR']]) {
  const b = $(id);
  b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); input.hold(act, true); });
  for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => input.hold(act, false));
}
for (const [id, act] of [['btn-jump', 'jump'], ['btn-slide', 'slide']]) $(id).addEventListener('pointerdown', () => input.press(act));
attachUiSounds(sfx);
applySettings();
updateModeOptions();
initSetupUI({ maps: LAYOUTS });
updateAppearancePlayers();
$('sound').addEventListener('click', (e) => {
  const on = sfx.toggle();
  e.currentTarget.textContent = `Effects: ${on ? 'on' : 'off'}`;
});
function updateMazeGiveUps() {
  const container = $('maze-give-ups');
  container.replaceChildren();
  container.hidden = !game.maze;
  if (!game.maze) return;
  for (const p of players) {
    if (p.ent.escaped || p.ent.gaveUp || p.ent.caught) continue;
    const button = document.createElement('button');
    button.textContent = `P${p.index + 1} give up maze`;
    button.addEventListener('click', () => giveUp(p.ent));
    container.append(button);
  }
}
let settingsReturn = 'home';
function openAudioSettings(from) {
  settingsReturn = from;
  $('audio-settings').hidden = false;
  $('music-volume').focus();
}
function closeAudioSettings() {
  $('audio-settings').hidden = true;
  $(settingsReturn === 'paused' ? 'pause-settings' : 'mode-play').focus();
}
$('home-settings').addEventListener('click', () => openAudioSettings('home'));
$('pause-settings').addEventListener('click', () => openAudioSettings('paused'));
$('settings-back').addEventListener('click', closeAudioSettings);
function updateAudio() {
  for (const [key, id] of [['music', 'music-volume'], ['effects', 'effects-volume']]) {
    $(id).value = String(Math.round(settings.audio[key] * 100));
    $(`${key}-value`).textContent = `${$(id).value}%`;
  }
  sfx.setVolumes(settings.audio.music, settings.audio.effects);
  localStorage.setItem('ft3d-settings', JSON.stringify(settings));
}
for (const [key, id] of [['music', 'music-volume'], ['effects', 'effects-volume']]) {
  $(id).addEventListener('input', (event) => {
    settings.audio[key] = Number(event.target.value) / 100;
    updateAudio();
  });
}
updateAudio();
for (const event of ['pointerdown', 'touchend', 'click', 'keydown']) {
  document.addEventListener(event, (e) => { if (!sfx.ctx || sfx.ctx.state !== 'running') sfx.unlock(e.isTrusted); }, { capture: true, passive: true });
}
$('fullscreen').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.();
});
function toMenu(toCampaignMap = true) {
  const campaignId = toCampaignMap !== false ? game.campaign?.id : null;
  game.campaign = null;
  matchRequest++;
  setAvatarStatus('');
  game.state = 'menu';
  setPlayers(1);
  applySettings();
  $('home').hidden = false; $('menu').hidden = true; $('result').hidden = true; $('paused').hidden = true; $('audio-settings').hidden = true;
  document.body.classList.remove('in-game', 'no-traversal');
  window.__titleHub?.refresh?.();
  $('mode-play').focus();
  if (campaignId) campaignUI.open(campaignId);
}
function toHome() {
  matchRequest++;
  setAvatarStatus('');
  $('menu').hidden = true;
  $('home').hidden = false;
  $('mode-play').focus();
}

const menuController = new MenuController({
  root: () => !$('audio-settings').hidden ? $('audio-settings')
    : game.state === 'menu' ? (!$('campaign').hidden ? ($('camp-sheet').hidden ? $('campaign') : $('camp-sheet')) : !$('home').hidden ? $('home') : $('menu'))
    : game.state === 'paused' ? $('paused')
    : game.state === 'ended' && !$('result').hidden ? $('result') : null,
  back: () => {
    if (!$('audio-settings').hidden) closeAudioSettings();
    else if (game.state === 'paused') pause(false);
    else if (game.state === 'ended') toMenu();
    else if (game.state === 'menu' && !$('campaign').hidden) campaignUI.back();
    else if (game.state === 'menu' && !$('menu').hidden) toHome();
  },
  activateAudio: () => { if (!sfx.ctx || sfx.ctx.state !== 'running') sfx.unlock(); },
});

for (const [i, l] of LAYOUTS.entries()) $('opt-map').add(new Option(l.name, i));
for (const [k, l] of Object.entries(LEVELS)) {
  const o = new Option(l.label, k, false, k === 'kid');
  o.dataset.label = l.label.replace('Playground ', '');
  $('opt-level').add(o);
}

// Menu backdrop: preview the first arena.
{
  const w = new World(0);
  game.matchGroup = new THREE.Group();
  game.matchGroup.add(w.group);
  scene.add(game.matchGroup);
  camera.position.set(-30, 26, -34);
  camera.lookAt(0, 0, 0);
}
requestAnimationFrame(frame);
window.__game = game;
window.__sfx = sfx;
window.__rig = rig;
