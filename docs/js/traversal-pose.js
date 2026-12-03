import * as THREE from 'three';

// Procedural jump / vault / mantle / slide poses layered over the mixer output (the GLB has no such clips).
// Every pose is a table of rotations in the character frame (+Y up, +Z forward, +X the character's left):
// a positive X rotation leans a torso forward but swings a hanging limb backward; positive Z lifts the left arm
// out sideways (negative for the right). Rotations are relative to the Idle reference pose and accumulate down
// each chain, so a knee value is the extra bend at the knee. Poses are mixed with the locomotion animation.
const BONES = ['Hips', 'Spine', 'Spine01', 'Spine02', 'neck', 'Head',
  'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];

const smooth = (v, a, b) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// Build a pose from readable parts. lean spreads over the three spine bones.
function pose({ hips = 0, lean = 0, head = 0, armL = [0, 0, 0], armR = [0, 0, 0], foreL = 0, foreR = 0, thighL = 0, thighR = 0, kneeL = 0, kneeR = 0, footL = 0, footR = 0, lift = 0, back = 0, hipTwist = 0 }) {
  return {
    off: [lift, back],
    r: {
      Hips: [hips, hipTwist, 0], Spine: [lean * 0.4, 0, 0], Spine01: [lean * 0.35, 0, 0], Spine02: [lean * 0.25, 0, 0], Head: [head, 0, 0],
      LeftArm: armL, RightArm: armR, LeftForeArm: [foreL, 0, 0], RightForeArm: [foreR, 0, 0],
      LeftUpLeg: [thighL, 0, 0], RightUpLeg: [thighR, 0, 0], LeftLeg: [kneeL, 0, 0], RightLeg: [kneeR, 0, 0], LeftFoot: [footL, 0, 0], RightFoot: [footR, 0, 0],
    },
  };
}

// Rising: arms thrown up and out, lead knee tucked. Falling: legs reach for the ground, arms spread.
const JUMP_UP = pose({ hips: 0.05, lean: 0.12, armL: [-1.1, 0, 1.2], armR: [-1.1, 0, -1.2], foreL: -0.4, foreR: -0.4, thighL: -1.0, kneeL: 1.2, thighR: 0.2, kneeR: 0.8, footR: 0.3 });
const JUMP_DOWN = pose({ hips: 0.03, lean: 0.06, armL: [-0.4, 0, 1.0], armR: [-0.4, 0, -1.0], foreL: -0.5, foreR: -0.5, thighL: -0.55, kneeL: 0.6, thighR: -0.3, kneeR: 0.5 });
const LAND = pose({ hips: 0.35, lean: 0.4, head: -0.3, armL: [-0.8, 0, 0.5], armR: [-0.8, 0, -0.5], foreL: -0.6, foreR: -0.6, thighL: -1.1, thighR: -1.1, kneeL: 1.9, kneeR: 1.9, footL: -0.5, footR: -0.5, lift: -0.3 });
// Speed vault: chest over the hands, one leg swung through, the other trailing.
const VAULT = pose({ hips: 0.2, lean: 0.9, head: -0.5, armL: [-1.7, 0, 0.12], armR: [-1.7, 0, -0.12], foreL: -0.15, foreR: -0.15, thighL: -1.35, kneeL: 1.0, thighR: 0.45, kneeR: 1.5, lift: 0.1 });
const MANTLE_REACH = pose({ hips: 0.05, lean: 0.15, head: -0.3, armL: [-2.7, 0, 0.25], armR: [-2.7, 0, -0.25], foreL: -0.2, foreR: -0.2, thighL: -0.5, kneeL: 0.9, thighR: 0.1, kneeR: 0.4 });
const MANTLE_PULL = pose({ hips: 0.35, lean: 0.85, head: -0.5, armL: [-1.1, 0, 0.2], armR: [-1.1, 0, -0.2], foreL: -0.9, foreR: -0.9, thighL: -1.6, kneeL: 1.7, thighR: 0.3, kneeR: 1.0 });
// Slide: reclined on the hips, lead leg out straight, trailing knee bent, hands braced behind.
const SLIDE = pose({ hips: -1.3, lean: 0.55, head: 0.45, armL: [0.7, 0, 0.35], armR: [0.7, 0, -0.35], foreL: -0.25, foreR: -0.25, thighL: -0.05, thighR: 0.25, kneeL: 0.1, kneeR: 1.4, lift: -0.72, back: -0.12 });

const _q = new THREE.Quaternion(), _qG = new THREE.Quaternion(), _qGi = new THREE.Quaternion(), _qW = new THREE.Quaternion(), _qP = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'XYZ');

export class TraversalPose {
  constructor(avatar) {
    this.avatar = avatar;
    this.bones = BONES.map((n) => avatar.model.getObjectByName(n)).map((b, i) => b ?? null);
    this.ref = this.bones.map((b) => (b ? b.quaternion.clone() : null));
    this.anim = this.bones.map(() => new THREE.Quaternion());
    this.posed = this.bones.map(() => new THREE.Quaternion());
    this.w = { air: 0, vault: 0, mantle: 0, slide: 0, land: 0 };
    this.base = avatar.model.position.clone();
    this.t = 0; this.rise = 0; this.vaultU = 0; this.mantleU = 0;
  }

  // state: Character.update's state.traversal = { air, vy, vault, mantle, slide, crouch, land }
  apply(s, dt) {
    const w = this.w, k = 1 - Math.exp(-dt / 0.045);
    const slide = s && (s.slide !== null || s.crouch) ? 1 : 0;
    const target = {
      slide,
      vault: s && s.vault !== null && s.vault !== undefined ? 1 : 0,
      mantle: s && s.mantle !== null && s.mantle !== undefined ? 1 : 0,
      air: s && s.air && !slide ? 1 : 0,
      land: s && !s.air ? Math.min(1, s.land ?? 0) : 0,
    };
    if (target.vault || target.mantle || target.slide) target.air = 0;
    if (dt <= 0) { for (const n in w) w[n] = target[n]; } else for (const n in w) w[n] += (target[n] - w[n]) * (n === 'land' ? 1 - Math.exp(-dt / 0.03) : k);
    const total = w.air + w.vault + w.mantle + w.slide + w.land;
    const model = this.avatar.model;
    if (total < 0.004) { model.position.copy(this.base); return; }
    if (s?.vault != null) this.vaultU = s.vault;
    if (s?.mantle != null) this.mantleU = s.mantle;

    const parts = [];
    if (w.air > 0.002) { const f = smooth(-(s?.vy ?? 0), -2.5, 2.5); parts.push([w.air, JUMP_UP, JUMP_DOWN, f]); }
    if (w.vault > 0.002) parts.push([w.vault, VAULT, VAULT, 0]);
    if (w.mantle > 0.002) parts.push([w.mantle, MANTLE_REACH, MANTLE_PULL, smooth(this.mantleU, 0.25, 0.6)]);
    if (w.slide > 0.002) parts.push([w.slide, SLIDE, SLIDE, 0]);
    if (w.land > 0.002) parts.push([w.land, LAND, LAND, 0]);
    const sum = parts.reduce((a, p) => a + p[0], 0), norm = 1 / sum; // each pose's share of the mix
    const blend = Math.min(1, w.air + w.vault + w.mantle + w.slide + w.land * 0.75);

    const arc = w.vault ? Math.sin(Math.PI * Math.min(1, this.vaultU)) : 0;
    let offY = 0, offZ = 0;
    for (const [weight, a, b, f] of parts) {
      offY += blend * weight * norm * mix(a.off[0], b.off[0], f);
      offZ += blend * weight * norm * mix(a.off[1], b.off[1], f);
    }
    offY += 0.12 * arc * w.vault;
    model.position.set(this.base.x, this.base.y + offY, this.base.z + offZ);

    const group = this.avatar.group;
    group.getWorldQuaternion(_qG);
    _qGi.copy(_qG).invert();
    for (let i = 0; i < this.bones.length; i++) { const b = this.bones[i]; if (b) this.anim[i].copy(b.quaternion); }
    for (let i = 0; i < this.bones.length; i++) {
      const b = this.bones[i];
      if (!b) continue;
      b.quaternion.copy(this.ref[i]);
      b.updateWorldMatrix(true, false);
      let rx = 0, ry = 0, rz = 0;
      for (const [weight, a, bb, f] of parts) {
        const pa = a.r[BONES[i]], pb = bb.r[BONES[i]];
        if (!pa) continue;
        const m = weight * norm;
        rx += m * mix(pa[0], pb[0], f); ry += m * mix(pa[1], pb[1], f); rz += m * mix(pa[2], pb[2], f);
      }
      _e.set(rx, ry, rz);
      _q.setFromEuler(_e);
      b.getWorldQuaternion(_qW);
      _qW.premultiply(_qGi).premultiply(_q).premultiply(_qG); // rotate about the character-frame axes
      if (b.parent) { b.parent.getWorldQuaternion(_qP); _qP.invert(); b.quaternion.copy(_qP.multiply(_qW)); } else b.quaternion.copy(_qW);
      this.posed[i].copy(b.quaternion);
    }
    for (let i = 0; i < this.bones.length; i++) {
      const b = this.bones[i];
      if (b) b.quaternion.copy(this.anim[i]).slerp(this.posed[i], blend);
    }
  }
}
