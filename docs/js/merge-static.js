import * as THREE from 'three';

// Bakes static, opaque prop meshes into a few big vertex-coloured meshes (one per material look and 16 m tile), which
// cuts thousands of draw calls and still lets the shadow pass and frustum culling skip faraway tiles.
const TILE = 16;

const lookKey = (m, cast, recv) => [
  m.roughness.toFixed(2), m.metalness.toFixed(2), m.emissive.getHex(), m.emissiveIntensity, m.side, m.polygonOffset ? m.polygonOffsetFactor : 0,
  m.flatShading ? 1 : 0, cast ? 1 : 0, recv ? 1 : 0,
].join('|');

const mergeable = (m) => m.isMesh && !m.isSkinnedMesh && !m.isInstancedMesh && m.geometry?.attributes.position && !Array.isArray(m.material)
  && m.material.isMeshStandardMaterial && !m.material.transparent && !m.material.map && (!m.material.vertexColors || !!m.geometry.attributes.color) && m.visible;

// `roots`: prop groups to bake (already positioned). Returns the new tile meshes; baked source meshes are removed.
export function mergeStatic(parent, roots) {
  const buckets = new Map();
  const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
  parent.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(parent.matrixWorld).invert();
  const mtx = new THREE.Matrix4();
  for (const root of roots) {
    const meshes = [];
    root.traverse((m) => { if (mergeable(m)) meshes.push(m); });
    for (const m of meshes) {
      mtx.multiplyMatrices(inv, m.matrixWorld);
      const g = m.geometry, pos = g.attributes.position, nor = g.attributes.normal;
      const cx = Math.floor(mtx.elements[12] / TILE), cz = Math.floor(mtx.elements[14] / TILE);
      const key = `${lookKey(m.material, m.castShadow, m.receiveShadow)}|${cx}|${cz}`;
      let b = buckets.get(key);
      if (!b) buckets.set(key, b = { mat: m.material, cast: m.castShadow, recv: m.receiveShadow, pos: [], nor: [], col: [], idx: [], count: 0 });
      nm.getNormalMatrix(mtx);
      const c = m.material.color, vc = m.material.vertexColors ? g.attributes.color : null;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mtx);
        b.pos.push(v.x, v.y, v.z);
        if (nor) n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); else n.set(0, 1, 0);
        b.nor.push(n.x, n.y, n.z);
        if (vc) b.col.push(c.r * vc.getX(i), c.g * vc.getY(i), c.b * vc.getZ(i)); else b.col.push(c.r, c.g, c.b);
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) b.idx.push(g.index.getX(i) + b.count);
      else for (let i = 0; i < pos.count; i++) b.idx.push(i + b.count);
      b.count += pos.count;
      m.parent?.remove(m);
    }
  }
  const out = [];
  for (const b of buckets.values()) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    geo.setIndex(b.count > 65535 ? new THREE.Uint32BufferAttribute(b.idx, 1) : new THREE.Uint16BufferAttribute(b.idx, 1));
    geo.computeBoundingSphere();
    const src = b.mat;
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, roughness: src.roughness, metalness: src.metalness, side: src.side,
      polygonOffset: src.polygonOffset, polygonOffsetFactor: src.polygonOffsetFactor, polygonOffsetUnits: src.polygonOffsetUnits,
    });
    if (src.emissive.getHex()) { mat.emissive.copy(src.emissive); mat.emissiveIntensity = src.emissiveIntensity; }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = b.cast; mesh.receiveShadow = b.recv;
    parent.add(mesh);
    out.push(mesh);
  }
  return out;
}
