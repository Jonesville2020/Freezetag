import * as THREE from 'three';

let grass;
// Mown-lawn texture: 16 m tile with 4 m alternating bands, blade speckle and soft patches (near-white so the floor colour tints it).
export function parkGrassTexture() {
  if (typeof document === 'undefined') return null;
  if (grass) return grass;
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,0)' : 'rgba(40,90,30,0.10)';
    g.fillRect(0, i * S / 4, S, S / 4);
  }
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,200' : '30,80,20'},0.05)`;
    g.beginPath(); g.ellipse(rnd() * S, rnd() * S, 20 + rnd() * 40, 14 + rnd() * 26, rnd() * 3, 0, 6.3); g.fill();
  }
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * S, y = rnd() * S, l = 3 + rnd() * 5;
    g.strokeStyle = rnd() < 0.5 ? 'rgba(25,80,25,0.18)' : 'rgba(255,255,210,0.22)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 3, y - l); g.stroke();
  }
  grass = new THREE.CanvasTexture(c);
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
  grass.repeat.set(4, 4);
  grass.colorSpace = THREE.SRGBColorSpace;
  grass.anisotropy = 8;
  return grass;
}
