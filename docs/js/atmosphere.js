// Per-map lighting mood for Warehouse Run and Harbor Docks. Called once per match after the generic defaults are set;
// other themes are left untouched (the sun position is restored so a previous map's mood never leaks).
import * as THREE from 'three';

const DEFAULT_SUN = new THREE.Vector3(26, 42, 18);
const MOODS = {
  warehouse: { bg: 0x4b5a78, fog: [70, 128], hemi: [0xc6d6f0, 0x4a4650, 1.0], sun: [0xdfeaff, 1.7, [-18, 40, 14]] },
  street: { bg: 0xc4d8e8, fog: [58, 125], hemi: [0xdbe8f5, 0x5b5a52, 1.0], sun: [0xffe3b8, 2.1, [-26, 34, 20]] },
  plaza: { bg: 0xf0d8b2, fog: [60, 128], hemi: [0xfff0d4, 0x6a5e50, 1.0], sun: [0xffd49a, 2.3, [30, 24, -20]] },
  harbor: { bg: 0xe9c79a, fog: [70, 135], hemi: [0xffe6c4, 0x35506a, 1.0], sun: [0xffc983, 2.6, [-34, 20, 22]] },
};

export function applyAtmosphere(layout, { scene, hemi, sun }) {
  const mood = MOODS[layout?.theme];
  if (!mood) { if (sun.position.distanceToSquared(DEFAULT_SUN) > 1 && sun.userData.moody) sun.position.copy(DEFAULT_SUN); sun.userData.moody = false; return; }
  scene.background.set(mood.bg); scene.fog.color.set(mood.bg); [scene.fog.near, scene.fog.far] = mood.fog;
  hemi.color.set(mood.hemi[0]); hemi.groundColor.set(mood.hemi[1]); hemi.intensity = mood.hemi[2];
  sun.color.set(mood.sun[0]); sun.intensity = mood.sun[1]; sun.position.set(...mood.sun[2]); sun.userData.moody = true;
}
