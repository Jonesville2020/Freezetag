import { buildProp } from './props.js?v=render3';
import { ROSTER_BY_ID } from './roster.js?v=avatar7';
import { modeById, easeInOut, damp, lerpPose, lerpMood, fitFov, TRANSITION_SECONDS } from './title-modes.js?v=camp1';

// Live 3D backdrop for the title screen: a sunny park where one red, marked seeker chases runners
// across the whole park; tagged kids freeze in ice and are thawed by friends, then re-frozen.
// Uses its own renderer/canvas and only renders between start() and stop().

const TAU = Math.PI * 2;
// Play area (world x/z) the kids roam; wander paths are wide figure-8s across it.
const BOUNDS = { x0: -9.5, x1: 11, z0: -7, z1: 7.5 };
const WANDER = { cx: 0.8, cz: 0.2, ax: 9.2, az: 6 };
const RUN_SPEED = 3.9, SEEK_SPEED = 3.1, SEEK_DASH = 4.3, MAX_FROZEN = 2;
// Props to run round: [x, z, radius].
const OBSTACLES = [
  [-8.4, -4.6, 1.0], [8.8, -3.8, 1.0], [2.2, -8.6, 1.0], [-11, 4, 1.0], [9.6, 4.4, 1.3],
  [-4.5, 4.8, 0.9], [-3, -6, 0.9], [-1.5, -1.5, 1.4], [1.4, -5.4, 1.0], [-8, 6, 0.9],
  [6.5, 1.2, 0.9], [7, 5, 1.3], [5.2, -3.5, 1.6], [-6.2, -8.2, 1.6], [8.2, -9.4, 2],
];
const FROZEN_SPOT = [-4.7, 3.0];
const PODIUM = [7, 5];
const PODIUM_TOP = 0.59;
const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const backOut = (t) => { const c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };

function softSprite(THREE) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.7)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function skyTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 128;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
  tex.paint = (top, bottom) => {
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, hex(top));
    grad.addColorStop(1, hex(bottom));
    g.fillStyle = grad;
    g.fillRect(0, 0, 4, 128);
    tex.needsUpdate = true;
  };
  return tex;
}

// Canvas texture for the Timed Tag scoreboard; redrawn once per displayed second.
function boardTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.paint = (secs) => {
    const g = c.getContext('2d');
    g.fillStyle = '#2a1a12'; g.fillRect(0, 0, 512, 256);
    g.fillStyle = '#fff3d6'; g.fillRect(10, 10, 492, 236);
    g.fillStyle = '#12a3a0'; g.fillRect(10, 10, 492, 62);
    g.fillStyle = '#fff'; g.font = '900 44px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText('TIMED TAG', 256, 56);
    g.fillStyle = '#2a1a12'; g.font = '900 104px ui-monospace, monospace';
    g.fillText(`0:${String(secs).padStart(2, '0')}`, 256, 170);
    g.fillStyle = '#ff7a1a'; g.font = '800 34px system-ui, sans-serif';
    g.fillText('ROUND 3 / 5', 256, 225);
    tex.needsUpdate = true;
  };
  tex.paint(42);
  return tex;
}

class Pool {
  constructor(THREE, n, { map, size, additive, opacity = 1, fadeTo = null }) {
    this.n = n; this.next = 0; this.fadeTo = fadeTo;
    this.pos = new Float32Array(n * 3).fill(-100);
    this.col = new Float32Array(n * 3);
    this.base = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n).fill(1);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.material = new THREE.PointsMaterial({
      map, size, vertexColors: true, transparent: true, opacity, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
  }

  emit(x, y, z, vx, vy, vz, life, [r, g, b]) {
    const i = this.next; this.next = (this.next + 1) % this.n;
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3);
    this.base.set([r, g, b], i * 3);
    this.life[i] = this.max[i] = life;
  }

  update(dt, gravity, drag) {
    const k = Math.exp(-drag * dt);
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -100; continue; }
      this.life[i] -= dt;
      const f = Math.max(0, this.life[i] / this.max[i]);
      for (let a = 0; a < 3; a++) {
        const j = i * 3 + a;
        if (a === 1) this.vel[j] -= gravity * dt;
        this.vel[j] *= k;
        this.pos[j] += this.vel[j] * dt;
        this.col[j] = this.fadeTo ? this.fadeTo[a] + (this.base[j] - this.fadeTo[a]) * f : this.base[j] * f;
      }
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }
}

export function createTitleScene(container, { three: THREE, avatarFactory, reducedMotion = false }) {
  let renderer, scene, camera, raf = 0, running = false, disposed = false, ready = false, wantRun = false;
  let observer, last = 0, time = 0;
  const actors = {};
  const sim = { seeker: { pos: [-3, 5], vel: [0, 0], t: 0, pause: 0, dash: 0, chase: 0, target: null, reach: false } };
  const runners = [];
  let marker;
  const reduced = reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let sprite, sky, ringFx, dust, sparks, ambient, blocks = [], shadows = [];
  const modeProps = {};
  let hemi, sunLight, rimLight, groundMat, boardTex, clockHand, boardSecs = -1, podium, glows = [];
  const fogColor = new THREE.Color();
  // Mode showcase state: the camera pose and mood blend from a snapshot of where they were to the new target.
  const show = { id: 'options', t: 1, fromCam: null, fromMood: null, cam: null, mood: null, px: 0, py: 0, tx: 0, ty: 0 };
  show.target = modeById('options');
  show.cam = show.target.cam; show.mood = show.target.mood;
  show.fromCam = show.cam; show.fromMood = show.mood;

  const fail = () => { container.classList.add('title-fallback'); };

  function makeBlock() {
    const group = new THREE.Group();
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xbfeaff, transparent: true, opacity: 0.4, roughness: 0.08, metalness: 0,
      emissive: 0x4fb6f0, emissiveIntensity: 0.4, depthWrite: false, clearcoat: 1,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.95, 1.3), mat);
    box.position.y = 0.97;
    group.add(box);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box.geometry),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
    edges.position.copy(box.position);
    group.add(edges);
    const shardGeo = new THREE.ConeGeometry(0.16, 0.7, 5);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.4;
      const shard = new THREE.Mesh(shardGeo, mat);
      shard.position.set(Math.cos(a) * 0.85, 0.3, Math.sin(a) * 0.85);
      shard.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
      shard.scale.setScalar(0.7 + (i % 3) * 0.3);
      group.add(shard);
    }
    group.visible = false;
    scene.add(group);
    return group;
  }

  function addShadow(radius) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 20),
      new THREE.MeshBasicMaterial({ color: 0x1d3a16, transparent: true, opacity: 0.3, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.03;
    scene.add(m);
    shadows.push(m);
    return m;
  }

  function buildShowcaseProps() {
    const mat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
    const glow = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });

    // Maze exit beam.
    const exit = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 7, 16, 1, true), glow(0xfff0a0, 0.35));
    exit.position.set(-18.4, 3.5, -6);
    scene.add(exit);
    const pad = new THREE.Mesh(new THREE.CircleGeometry(1.2, 20), glow(0xfff0a0, 0.6));
    pad.rotation.x = -Math.PI / 2; pad.position.set(-18.4, 0.04, -6);
    scene.add(pad);
    glows.push(exit);
    modeProps.maze.push(exit, pad);

    // Timed Tag scoreboard and clock on posts.
    boardTex = boardTexture(THREE);
    const boardStart = scene.children.length;
    const post = new THREE.CylinderGeometry(0.1, 0.1, 3.2, 8);
    for (const dx of [-1.4, 1.4]) { const p = new THREE.Mesh(post, mat(0x6b4a3a)); p.position.set(5.2 + dx, 1.6, -3.5); scene.add(p); }
    const board = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.8), new THREE.MeshBasicMaterial({ map: boardTex, fog: false }));
    board.position.set(5.2, 3.3, -3.4);
    scene.add(board);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2, 0.12), mat(0x2a1a12));
    frame.position.set(5.2, 3.3, -3.5);
    scene.add(frame);
    const clock = new THREE.Group();
    clock.add(new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.16, 28), mat(0xfff3d6)).rotateX(Math.PI / 2));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.08, 8, 28), mat(0xff7a1a));
    clock.add(rim);
    clockHand = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.62, 0.05), mat(0x2a1a12));
    clockHand.geometry.translate(0, 0.28, 0);
    clockHand.position.z = 0.1;
    clock.add(clockHand);
    clock.position.set(8.3, 3.0, -3.3);
    scene.add(clock);

    modeProps.tag = scene.children.slice(boardStart);

    // Outbreak: toxic green puddles.
    const puddleStart = scene.children.length;
    [[-3.5, 1.2, 1.5], [2.6, -3.8, 1.2], [-6.5, -2.5, 1.8], [4.6, 1.6, 1.0]].forEach(([x, z, r]) => {
      const puddle = new THREE.Mesh(new THREE.CircleGeometry(r, 24), glow(0x5dff7a, 0.34));
      puddle.rotation.x = -Math.PI / 2; puddle.position.set(x, 0.035, z);
      puddle.userData.phase = x;
      scene.add(puddle);
      glows.push(puddle);
    });

    modeProps.outbreak = scene.children.slice(puddleStart);

    // Characters: podium with a spotlight cone.
    podium = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.55, 28), mat(0xfff3d6));
    base.position.y = 0.27;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.17, 1.17, 0.12, 28), mat(0x12a3a0));
    stripe.position.y = 0.4;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.04, 28), mat(0xff7a1a));
    top.position.y = 0.57;
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.9, 6, 24, 1, true), glow(0xfff2d0, 0.16));
    cone.position.y = 3.2;
    podium.add(base, stripe, top, cone);
    podium.position.set(PODIUM[0], 0, PODIUM[1]);
    scene.add(podium);
    modeProps.characters = [podium];
  }

  function buildWorld() {
    scene = new THREE.Scene();
    sky = skyTexture(THREE);
    scene.background = sky;
    scene.fog = new THREE.Fog(0xdff3fb, 24, 70);
    hemi = new THREE.HemisphereLight(0xffffff, 0x9fd88a, 1.7);
    scene.add(hemi);
    sunLight = new THREE.DirectionalLight(0xfff0cc, 2.3);
    sunLight.position.set(7, 11, 9);
    scene.add(sunLight);
    rimLight = new THREE.DirectionalLight(0xffffff, 0.5);
    rimLight.position.set(-9, 6, -12);
    scene.add(rimLight);

    groundMat = new THREE.MeshLambertMaterial({ color: 0x84d46a });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), groundMat);
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    const hillMat = new THREE.MeshLambertMaterial({ color: 0x6cc268 });
    [[-26, -34, 16], [8, -42, 22], [34, -36, 15]].forEach(([x, z, r], i) => {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 12), i % 2 ? hillMat : new THREE.MeshLambertMaterial({ color: 0x78cb72 }));
      hill.scale.y = 0.45;
      hill.position.set(x, -1, z);
      scene.add(hill);
    });

    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
    [[-20, 16, -55], [14, 20, -60], [34, 13, -52]].forEach(([x, y, z]) => {
      const cloud = new THREE.Group();
      [[0, 0, 5], [4.5, -0.8, 3.8], [-4.5, -1, 3.5], [8, -1.4, 2.6]].forEach(([cx, cy, r]) => {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), cloudMat);
        puff.scale.y = 0.6;
        puff.position.set(cx, cy, 0);
        cloud.add(puff);
      });
      cloud.position.set(x, y, z);
      scene.add(cloud);
    });

    const layout = { theme: 'park' };
    const place = (type, x, z, extra = {}) => {
      const prop = buildProp({ type, x, z, ...extra }, layout);
      prop.position.set(x, 0, z);
      scene.add(prop);
    };
    try {
      place('tree', -9.5, -9, { h: 5 }); place('tree', -3.5, -13, { h: 5.6 }); place('tree', 4.5, -12, { h: 4.8 });
      place('tree', 11, -8, { h: 5.4 }); place('tree', -13, -3, { h: 4.6 }); place('tree', 14.5, 0, { h: 5 });
      place('tree', -16, -12, { h: 6 }); place('tree', 18, -14, { h: 5.8 });
      place('bush', -8.4, -4.6); place('bush', 8.8, -3.8); place('bush', 2.2, -8.6); place('bush', -11, 4);
      place('swingSet', 8.2, -9.4, { rot: 0 }); place('slide', -6.2, -8.2, { rot: 90 });
      place('bench', 9.6, 4.4, { rot: 90 });
      place('tree', -4.5, 4.8, { h: 4.4 }); place('tree', -3, -6, { h: 4.2 }); place('tree', -8, 6, { h: 3.8 }); place('tree', 6.5, 1.2, { h: 3.6 });
      place('bench', -1.5, -1.5, { rot: 0 }); place('bush', 1.4, -5.4);
    } catch (error) { console.warn('Title scene props skipped:', error); }
    // Maze Dash corner: a hedge corridor (the exit beam is added with the other showcase props).
    const hedgeStart = scene.children.length;
    try {
      const hedge = (x, z, rot) => place('hedge', x, z, { rot, h: 2.7 });
      [-10, -14, -18].forEach((x) => { hedge(x, -3.4, 0); hedge(x, -8.6, 0); });
      hedge(-20.6, -6, 90);
    } catch (error) { console.warn('Title scene hedges skipped:', error); }
    modeProps.maze = scene.children.slice(hedgeStart);
    buildShowcaseProps();

    sprite = softSprite(THREE);
    dust = new Pool(THREE, 90, { map: sprite, size: 0.55, fadeTo: [0.52, 0.83, 0.42] });
    sparks = new Pool(THREE, 160, { map: sprite, size: 0.2, additive: true });
    ambient = new Pool(THREE, 56, { map: sprite, size: 0.14, additive: true });
    for (const pool of [dust, sparks, ambient]) scene.add(pool.points);
    for (let i = 0; i < ambient.n; i++) ambient.life[i] = Infinity;

    ringFx = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40),
      new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    ringFx.rotation.x = -Math.PI / 2;
    scene.add(ringFx);
    ringFx.userData.t = 1;

    camera = new THREE.PerspectiveCamera(32, 2, 0.1, 120);
  }

  async function buildActors() {
    const jobs = {
      seeker: ['leo', true], mia: ['mia', false], max: ['max', false], zoe: ['zoe', false], kai: ['kai', false],
    };
    await Promise.all(Object.entries(jobs).map(async ([key, [id, seeker]]) => {
      const avatar = await avatarFactory(ROSTER_BY_ID[id].appearance, seeker);
      actors[key] = { avatar, pos: [0, 0], prev: null, blob: addShadow(0.75) };
      scene.add(avatar.group);
    }));
    if (disposed) return;
    const starts = { mia: [5, 1], max: [-2, -3], zoe: [8, -5], kai: FROZEN_SPOT };
    ['mia', 'max', 'zoe', 'kai'].forEach((key, i) => {
      runners.push({
        key, pos: [...starts[key]], vel: [0, 0], state: key === 'kai' ? 'frozen' : 'run', t: 0, thaw: 0, hold: 0, hero: false,
        phase: i * 1.7 + 0.4, w: 0.27 + i * 0.035, lag: i * 0.9, sx: 1 - i * 0.04, speed: 0.94 + i * 0.03, side: i % 2 ? 1 : -1,
      });
      const block = makeBlock();
      block.userData = { actor: key, amt: 0 };
      blocks.push(block);
    });
    actors.kai.avatar.yaw = 0.55;
    marker = makeMarker();
  }

  function makeMarker() {
    const group = new THREE.Group();
    const add = (color, opacity, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...extra });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.5, 40), add(0xff2a2a, 0.7));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06;
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.6, 4), new THREE.MeshBasicMaterial({ color: 0xff2a2a, fog: false }));
    arrow.rotation.x = Math.PI;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprite, color: 0xff3030, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(4.2); glow.position.y = 1.1;
    group.add(ring, arrow, glow);
    group.userData = { ring, arrow, glow };
    scene.add(group);
    return group;
  }

  function burst(x, z, count = 46) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU, s = 1.5 + Math.random() * 3.2;
      const tint = Math.random() < 0.5 ? [0.75, 0.93, 1] : [1, 1, 1];
      sparks.emit(x, 0.9 + Math.random() * 0.6, z, Math.cos(a) * s, 1.5 + Math.random() * 3, Math.sin(a) * s, 0.7 + Math.random() * 0.7, tint);
    }
    ringFx.position.set(x, 0.06, z);
    ringFx.userData.t = 0;
  }

  const blockOf = (key) => blocks.find((b) => b.userData.actor === key);

  function resolveObstacles(p, v, pad) {
    for (const [ox, oz, or] of OBSTACLES) {
      const dx = p[0] - ox, dz = p[1] - oz, d = Math.hypot(dx, dz) || 0.001, min = or + pad;
      if (d < min) { p[0] = ox + (dx / d) * min; p[1] = oz + (dz / d) * min; v[0] *= 0.5; v[1] *= 0.5; }
    }
    p[0] = Math.min(BOUNDS.x1, Math.max(BOUNDS.x0, p[0]));
    p[1] = Math.min(BOUNDS.z1, Math.max(BOUNDS.z0, p[1]));
  }

  // Steering push away from props and park edges so kids curve round them rather than bump.
  function avoidance(p) {
    let ax = 0, az = 0;
    for (const [ox, oz, or] of OBSTACLES) {
      const dx = p[0] - ox, dz = p[1] - oz, d = Math.hypot(dx, dz) || 0.001, reach = or + 1.8;
      if (d < reach) { const w = (reach - d) / 1.8; ax += (dx / d) * w; az += (dz / d) * w; }
    }
    const edge = 1.8;
    ax += Math.max(0, (BOUNDS.x0 + edge - p[0]) / edge) - Math.max(0, (p[0] - BOUNDS.x1 + edge) / edge);
    az += Math.max(0, (BOUNDS.z0 + edge - p[1]) / edge) - Math.max(0, (p[1] - BOUNDS.z1 + edge) / edge);
    return [ax, az];
  }

  function steer(body, dirX, dirZ, speed, dt, pad) {
    const len = Math.hypot(dirX, dirZ) || 1;
    const k = Math.min(1, dt * 6);
    body.vel[0] += (dirX / len * speed - body.vel[0]) * k;
    body.vel[1] += (dirZ / len * speed - body.vel[1]) * k;
    body.pos[0] += body.vel[0] * dt; body.pos[1] += body.vel[1] * dt;
    resolveObstacles(body.pos, body.vel, pad);
  }

  function stepSim(dt) {
    time += dt;
    const { seeker } = actors;
    const heroNow = show.id === 'characters';
    if (show.t > 0.45) show.hero = heroNow;
    const kaiRun = runners.find((r) => r.key === 'kai');
    if (kaiRun && kaiRun.hero !== Boolean(show.hero)) {
      kaiRun.hero = Boolean(show.hero);
      if (!kaiRun.hero) { kaiRun.state = 'frozen'; kaiRun.pos = [...FROZEN_SPOT]; kaiRun.vel = [0, 0]; kaiRun.t = 0; kaiRun.thaw = 0; }
    }
    const live = runners.filter((r) => !r.hero);
    const frozenList = live.filter((r) => r.state === 'frozen');
    const S = sim.seeker;
    S.t += dt; S.pause = Math.max(0, S.pause - dt); S.dash = Math.max(0, S.dash - dt);

    // Seeker: chase the nearest free runner, dash when a chase drags on, then pause after a tag.
    const free = live.filter((r) => r.state === 'run');
    let target = S.target && S.target.state === 'run' && !S.target.hero ? S.target : null;
    if (!target || S.t > 2.2) {
      let best = Infinity;
      for (const r of free) { const d = Math.hypot(r.pos[0] - S.pos[0], r.pos[1] - S.pos[1]) + (r === S.target ? -1.5 : 0); if (d < best) { best = d; target = r; } }
      if (target !== S.target) { S.target = target; S.chase = 0; }
      S.t = 0;
    }
    let reach = false;
    if (target) {
      const dx = target.pos[0] - S.pos[0], dz = target.pos[1] - S.pos[1], d = Math.hypot(dx, dz);
      S.chase += dt;
      if (S.chase > 3.5 && S.dash <= 0 && d < 5.5) { S.dash = 0.8; S.chase = 0; }
      if (S.pause <= 0) {
        // Aim ahead of a fleeing runner, and arc round props.
        const lead = Math.min(0.5, d / 8);
        const [ax, az] = avoidance(S.pos);
        steer(S, dx + target.vel[0] * lead + ax * 2.2 * d / (d + 3), dz + target.vel[1] * lead + az * 2.2 * d / (d + 3), S.dash > 0 ? SEEK_DASH : SEEK_SPEED, dt, 0.45);
        reach = d < 1.7;
      } else { steer(S, 0, 0, 0, dt, 0.45); }
      if (d < 0.95 && S.pause <= 0 && target.state === 'run' && frozenList.length < MAX_FROZEN) {
        // Only some lunges connect; a miss gives the runner a burst of speed to escape.
        if (Math.random() > 0.4) { S.pause = 1.2; S.dash = 0; S.chase = 0; target.escape = 1.2; S.target = null; }
        else {
        target.state = 'frozen'; target.t = 0; target.thaw = 0; target.vel = [0, 0]; target.rescuer = null; target.rescuing = null; target.rescueT = 0;
        burst(target.pos[0], target.pos[1]);
        S.pause = 0.9; S.target = null; S.dash = 0;
        }
      }
    } else steer(S, 0, 0, 0, dt, 0.45);
    sim.seeker.reach = reach;

    // Rescue: a free runner far from the seeker sprints to the longest-frozen friend and thaws them.
    for (const f of frozenList) {
      f.t += dt;
      if (f.rescuer && f.rescuer.state !== 'run') f.rescuer = null;
      if (!f.rescuer && f.t > 1.5) {
        let best = Infinity, pick = null;
        for (const r of free) {
          if (r.rescuing) continue;
          const d = Math.hypot(r.pos[0] - f.pos[0], r.pos[1] - f.pos[1]);
          const safe = Math.hypot(r.pos[0] - S.pos[0], r.pos[1] - S.pos[1]) > 2.5;
          if (safe && d < best) { best = d; pick = r; }
        }
        if (pick) { f.rescuer = pick; pick.rescuing = f; }
      }
      // Frozen friends melt free on their own if nobody gets there.
      if (f.t > 14 && !f.rescuer) { f.state = 'run'; f.thaw = 0; burst(f.pos[0], f.pos[1], 30); f.hold = 0.5; }
    }

    for (const r of live) {
      r.hold = Math.max(0, (r.hold || 0) - dt);
      if (r.state === 'frozen') { r.vel = [0, 0]; continue; }
      if (r.hold > 0) { r.vel = [0, 0]; continue; }
      const f = r.rescuing;
      if (f && f.state !== 'frozen') r.rescuing = null;
      const ph = r.phase + time * r.w;
      let goalX = WANDER.cx + WANDER.ax * Math.sin(ph) * r.sx, goalZ = WANDER.cz + WANDER.az * Math.sin(ph * 2 + r.lag);
      r.escape = Math.max(0, (r.escape || 0) - dt);
      let speed = RUN_SPEED * r.speed * (r.escape > 0 ? 1.25 : 1);
      let reaching = false;
      if (r.rescuing) {
        const fx = r.pos[0] - r.rescuing.pos[0], fz = r.pos[1] - r.rescuing.pos[1], fl = Math.hypot(fx, fz) || 1;
        goalX = r.rescuing.pos[0] + fx / fl * 1.2; goalZ = r.rescuing.pos[1] + fz / fl * 1.2;
        r.rescueT = (r.rescueT || 0) + dt;
        if (r.rescueT > 7) { r.rescueT = 0; r.rescuing.rescuer = null; r.rescuing.t = 0; r.rescuing = null; r.hold = 0; continue; }
        speed = RUN_SPEED * 1.05;
        if (Math.hypot(r.pos[0] - r.rescuing.pos[0], r.pos[1] - r.rescuing.pos[1]) < 1.7) {
          reaching = true; speed = 0; goalX = r.pos[0]; goalZ = r.pos[1];
          r.rescuing.thaw = Math.min(1, r.rescuing.thaw + dt / 1.1);
          if (r.rescuing.thaw >= 1) {
            r.rescueT = 0;
            const t = r.rescuing;
            t.state = 'run'; t.thaw = 0; t.hold = 0.7;
            burst(t.pos[0], t.pos[1], 36);
            r.rescuing = null; r.rescueT = 0; r.hold = 0.4;
          }
        }
      }
      let dirX = goalX - r.pos[0], dirZ = goalZ - r.pos[1];
      const dl = Math.hypot(dirX, dirZ) || 1;
      dirX /= dl; dirZ /= dl;
      // Flee and sidestep the seeker when close (and, while rescuing, only when really close).
      const sx = r.pos[0] - S.pos[0], sz = r.pos[1] - S.pos[1], sd = Math.hypot(sx, sz) || 1;
      const alarm = r.rescuing ? 2.2 : 6;
      if (sd < alarm) {
        const w = (alarm - sd) / alarm;
        dirX += (sx / sd) * w * 3.2 + (-sz / sd) * r.side * w * 2.4;
        dirZ += (sz / sd) * w * 3.2 + (sx / sd) * r.side * w * 2.4;
        speed = Math.max(speed, RUN_SPEED * r.speed * 1.08);
        if (sd < 2.6 && Math.random() < dt * 0.8) r.side = -r.side;
      }
      const [ax, az] = avoidance(r.pos);
      dirX += ax * 2.4; dirZ += az * 2.4;
      if (!reaching) steer(r, dirX, dirZ, speed, dt, 0.5); else steer(r, 0, 0, 0, dt, 0.5);
      r.reaching = reaching;
    }

    // Kai is a runner too, except on the Characters tab where he thaws and poses on the podium.
    for (const r of runners) {
      if (r.hero) { r.pos = PODIUM; r.vel = [0, 0]; }
    }
    seeker.pos = S.pos;
    const bodies = [[ 'seeker', seeker ], ...runners.map((r) => [r.key, actors[r.key]])];
    for (const [key, actor] of bodies) {
      const r = runners.find((q) => q.key === key);
      const [x, z] = actor.pos = r ? r.pos : S.pos;
      actor.avatar.group.position.set(x, r?.hero ? PODIUM_TOP : 0, z);
      let vx = 0, vz = 0;
      if (actor.prev && dt > 0) { vx = (x - actor.prev[0]) / dt; vz = (z - actor.prev[1]) / dt; }
      actor.prev = [x, z];
      let state = {};
      if (r) {
        if (r.hero) { vx = vz = 0; actor.avatar.yaw = Math.atan2(4.4 - PODIUM[0], 8.2 - PODIUM[1]) + Math.sin(time * 0.7) * 0.5; }
        else if (r.state === 'frozen') { vx = vz = 0; state = { frozen: true, thaw: r.thaw }; }
        else {
          if (r.hold > 0) vx = vz = 0;
          state = { reach: r.reaching };
        }
      } else state = { reach: sim.seeker.reach };
      actor.avatar.update(dt, { x: vx, z: vz }, state);
      // Seeker leans into a lunge.
      if (!r) {
        const lean = sim.seeker.reach ? 0.28 : 0;
        const m = actor.avatar.model;
        m.rotation.x += (lean - m.rotation.x) * Math.min(1, dt * 10);
      }
      actor.blob.position.x = x; actor.blob.position.z = z;
      const speedy = Math.hypot(vx, vz) > 3 && !r?.hero;
      if (speedy && Math.random() < dt * 14) {
        dust.emit(x + (Math.random() - 0.5) * 0.4, 0.08, z + (Math.random() - 0.5) * 0.4,
          -vx * 0.08 + (Math.random() - 0.5) * 0.4, 0.5 + Math.random() * 0.5, -vz * 0.08 + (Math.random() - 0.5) * 0.4, 0.8 + Math.random() * 0.5, [0.86, 0.76, 0.52]);
      }
    }

    for (const block of blocks) {
      const r = runners.find((q) => q.key === block.userData.actor);
      const a = actors[r.key];
      const frozen = !r.hero && r.state === 'frozen';
      const shrink = 1 - ease(r.thaw || 0) * 0.35;
      block.userData.amt += ((frozen ? 1 : 0) - block.userData.amt) * Math.min(1, dt * (frozen ? 7 : 12));
      const amt = block.userData.amt;
      block.visible = amt > 0.02;
      block.position.set(a.pos[0], 0, a.pos[1]);
      const s = backOut(clamp01(amt)) * shrink;
      block.scale.set(s, Math.min(1.05, s), s);
      block.rotation.y = a.avatar.yaw * 0.2;
    }

    // Seeker marker: pulsing red ground ring, glow and a bobbing arrow so IT is easy to spot.
    const pulse = 0.5 + 0.5 * Math.sin(time * 5);
    marker.position.set(S.pos[0], 0, S.pos[1]);
    marker.userData.ring.scale.setScalar(1 + pulse * 0.18 + (reach ? 0.15 : 0));
    marker.userData.ring.material.opacity = 0.55 + pulse * 0.3;
    marker.userData.arrow.position.y = 2.55 + Math.sin(time * 4.5) * 0.12;
    marker.userData.arrow.rotation.y = time * 2;
    marker.userData.glow.material.opacity = 0.5 + pulse * 0.25;

    // Ambient sparkles orbit the ice and drift through the park.
    for (let i = 0; i < ambient.n; i++) {
      const j = i * 3;
      const twinkle = 0.5 + 0.5 * Math.sin(time * 3 + i * 1.7);
      if (i < 24) {
        const block = blocks[Math.floor(i / 6)];
        const on = block && block.visible;
        const a = time * (0.6 + (i % 3) * 0.2) + i * 0.9;
        const r = 0.95 + (i % 4) * 0.16;
        ambient.pos[j] = on ? block.position.x + Math.cos(a) * r : 0;
        ambient.pos[j + 1] = on ? 0.2 + ((time * 0.35 + i * 0.37) % 1) * 2.1 : -100;
        ambient.pos[j + 2] = on ? block.position.z + Math.sin(a) * r : 0;
        ambient.col.set(on ? [0.55 * twinkle + 0.3, 0.85 * twinkle + 0.15, twinkle * 0.3 + 0.7] : [0, 0, 0], j);
      } else {
        const phase = i * 12.9898;
        ambient.pos[j] = ((Math.sin(phase) * 43758.5 % 1 + 1) % 1 - 0.5) * 24 + Math.sin(time * 0.3 + i) * 0.6;
        ambient.pos[j + 1] = 0.4 + ((time * 0.12 + (i * 0.173) % 1) % 1) * 5;
        ambient.pos[j + 2] = ((Math.cos(phase) * 24634.6 % 1 + 1) % 1 - 0.5) * 14 - 1 + Math.cos(time * 0.25 + i) * 0.6;
        const k = twinkle * 0.8 + 0.1;
        ambient.col.set([k, k, k * 0.9], j);
      }
    }
    ambient.geometry.attributes.position.needsUpdate = true;
    ambient.geometry.attributes.color.needsUpdate = true;
    dust.update(dt, -0.4, 1.2);
    sparks.update(dt, 5, 0.9);

    const fx = ringFx.userData;
    fx.t = Math.min(1, fx.t + dt * 1.6);
    ringFx.scale.setScalar(0.4 + fx.t * 3.2);
    ringFx.material.opacity = (1 - fx.t) * 0.8 * (fx.t < 1 ? 1 : 0);

    updateShowcase(dt);
  }

  function applyMood(m) {
    hemi.color.setHex(m.hemiSky); hemi.groundColor.setHex(m.hemiGround); hemi.intensity = m.hemi;
    sunLight.color.setHex(m.sun); sunLight.intensity = m.sunI;
    rimLight.color.setHex(m.rim); rimLight.intensity = m.rimI;
    groundMat.color.setHex(m.ground);
    scene.fog.color.setHex(m.fog); scene.fog.near = m.fogNear; scene.fog.far = m.fogFar;
    sky.paint(m.skyTop, m.skyBottom);
  }

  // Eased camera pose and lighting mood for the selected tab, plus idle drift and pointer/tilt parallax.
  function updateShowcase(dt) {
    const moving = show.t < 1;
    if (moving) show.t = Math.min(1, show.t + dt / TRANSITION_SECONDS);
    const k = easeInOut(show.t);
    const pose = moving ? lerpPose(show.fromCam, show.target.cam, k) : show.target.cam;
    if (moving || show.moodDirty) {
      show.mood = lerpMood(show.fromMood, show.target.mood, k);
      applyMood(show.mood);
      show.moodDirty = false;
    }
    show.cam = pose;
    for (const [id, list] of Object.entries(modeProps)) {
      const on = show.id === id || (moving && show.prevId === id);
      for (const o of list) o.visible = on;
    }
    if (show.id === 'tag' || moving) {
      const secs = 59 - (Math.floor(time) % 60);
      if (secs !== boardSecs) { boardSecs = secs; boardTex.paint(secs); }
    }
    clockHand.rotation.z = -time * 0.9;
    for (const g of glows) if (g.userData.phase !== undefined) g.material.opacity = 0.3 + 0.1 * Math.sin(time * 2 + g.userData.phase);

    const sway = reduced ? 0 : time;
    show.px = damp(show.px, reduced ? 0 : show.tx, 5, dt);
    show.py = damp(show.py, reduced ? 0 : show.ty, 5, dt);
    const [px, py, pz] = pose.pos, [lx, ly, lz] = pose.look;
    const fx = lx - px, fz = lz - pz, len = Math.hypot(fx, fz) || 1;
    const rx = -fz / len, rz = fx / len;
    const par = show.px * 0.55, lift = -show.py * 0.25;
    camera.position.set(
      px + Math.sin(sway * 0.33) * 0.55 + rx * par,
      py + Math.sin(sway * 0.5) * 0.08 + lift,
      pz + Math.sin(sway * 0.27) * 0.3 + rz * par,
    );
    camera.lookAt(lx + Math.sin(sway * 0.33) * 0.25, ly, lz);
    camera.rotateZ(0.03 + Math.sin(sway * 0.4) * 0.01);
    const fov = fitFov(pose.fov, camera.aspect);
    if (Math.abs(fov - camera.fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }

  function resize() {
    if (!renderer) return;
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.setViewOffset(w, h, 0, h * 0.1, w, h);
    camera.updateProjectionMatrix();
    if (ready && !running) { stepSim(0); renderer.render(scene, camera); }
  }

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    stepSim(dt);
    renderer.render(scene, camera);
  }

  function renderOnce() {
    renderer.render(scene, camera);
  }

  const api = {
    get running() { return running; },
    get phase() { return runners.some((r) => r.state === 'frozen') ? 'frozen' : 'run'; },
    // Steps the simulation without waiting for real time (used for stills and checks).
    advance(seconds) {
      if (!ready || disposed) return;
      for (let t = 0; t < seconds; t += 1 / 30) stepSim(1 / 30);
      renderOnce();
    },
    get frozenCount() { return runners.filter((r) => !r.hero && r.state === 'frozen').length; },
    get mode() { return show.id; },
    // Switches the showcase tab; eased over ~0.9s, or an instant cut under reduced motion / `instant`.
    setMode(id, instant = false) {
      const m = modeById(id);
      if (m.id === show.id && !instant) return;
      show.prevId = show.id; show.id = m.id; show.target = m;
      show.fromCam = show.cam; show.fromMood = show.mood;
      show.t = instant || reduced || !ready ? 1 : 0;
      if (show.t === 1) { show.cam = m.cam; show.mood = m.mood; show.fromCam = m.cam; show.fromMood = m.mood; show.moodDirty = true; }
      if (ready && !running && !disposed) { stepSim(0); renderOnce(); }
    },
    // Pointer / device-tilt parallax, each axis in -1..1.
    setParallax(x, y) { show.tx = Math.max(-1, Math.min(1, x)); show.ty = Math.max(-1, Math.min(1, y)); },
    start() {
      wantRun = true;
      if (!ready || running || disposed) return;
      resize();
      if (reduced) { renderOnce(); return; }
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    stop() {
      wantRun = false;
      running = false;
      cancelAnimationFrame(raf);
    },
    dispose() {
      api.stop();
      disposed = true;
      observer?.disconnect();
      scene?.traverse((o) => {
        if (o.isSkinnedMesh) o.skeleton?.dispose();
        o.geometry?.dispose?.();
        for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) m.dispose();
      });
      for (const a of Object.values(actors)) a.avatar.mixer?.stopAllAction();
      sprite?.dispose(); sky?.dispose(); boardTex?.dispose();
      if (renderer) {
        renderer.dispose();
        renderer.forceContextLoss?.();
        renderer.domElement.remove();
      }
    },
    ready: null,
  };

  api.ready = (async () => {
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
      renderer.domElement.className = 'title-canvas';
      renderer.domElement.setAttribute('aria-hidden', 'true');
      container.append(renderer.domElement);
      buildWorld();
      await buildActors();
      if (disposed) return false;
      observer = new ResizeObserver(resize);
      observer.observe(container);
      resize();
      for (let i = 0; i < 40; i++) stepSim(1 / 30);
      show.moodDirty = true;
      ready = true;
      container.classList.add('title-live');
      if (wantRun) api.start();
      else renderOnce();
      return true;
    } catch (error) {
      console.warn('Title scene unavailable, using the fallback backdrop:', error);
      fail();
      return false;
    }
  })();
  return api;
}
