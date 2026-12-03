import * as THREE from 'three';
import { DIRS } from './heightfield.js?v=trav1';

// Visual geometry for layout.platforms: solid blocks (floors), wedges (ramps) and stacked treads (stairs).
export function buildPlatformMeshes(platforms, layout) {
  const group = new THREE.Group();
  const top = new THREE.MeshStandardMaterial({ color: layout.platformTop ?? layout.trim, roughness: 0.85 });
  const side = new THREE.MeshStandardMaterial({ color: layout.platformSide ?? layout.wall, roughness: 0.9 });
  // Per-platform `color` / `sideColor` override the layout-wide colours.
  const mats = new Map();
  const matFor = (c, base) => {
    if (c == null) return base;
    if (!mats.has(c)) mats.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));
    return mats.get(c);
  };
  const box = (w, h, d, x, y, z, p) => {
    const t = matFor(p.source.color, top), s = matFor(p.source.sideColor ?? p.source.color, side);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [s, s, t, s, s, s]);
    m.position.set(x, y, z);
    return m;
  };
  for (const p of platforms) {
    const [dx, dz] = DIRS[p.dir], alongX = dx !== 0;
    const len = alongX ? p.w : p.d, wide = alongX ? p.d : p.w;
    if (p.shape === 'floor') {
      const h = Math.max(0.05, p.top - p.bot);
      group.add(box(p.w, h, p.d, p.x, p.bot + h / 2, p.z, p));
    } else if (p.shape === 'stairs') {
      const n = p.steps, sign = dx + dz;
      for (let i = 0; i < n; i++) {
        const t = p.from + (p.to - p.from) * (i + 1) / n, h = Math.max(0.05, t - p.bot);
        const off = (-len / 2 + (i + 0.5) * len / n) * sign;
        group.add(box(alongX ? len / n : wide, h, alongX ? wide : len / n, p.x + (alongX ? off : 0), p.bot + h / 2, p.z + (alongX ? 0 : off), p));
      }
    } else {
      // Side profile extruded across the width, built along +x then turned to face `dir`.
      const shape = new THREE.Shape();
      shape.moveTo(0, p.bot); shape.lineTo(len, p.bot); shape.lineTo(len, p.to); shape.lineTo(0, p.from);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: wide, bevelEnabled: false });
      geo.translate(-len / 2, 0, -wide / 2);
      const m = new THREE.Mesh(geo, matFor(p.source.color, top));
      m.position.set(p.x, 0, p.z);
      m.rotation.y = dx > 0 ? 0 : dx < 0 ? Math.PI : dz > 0 ? -Math.PI / 2 : Math.PI / 2;
      group.add(m);
    }
  }
  group.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } });
  return group;
}
