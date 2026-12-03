import * as THREE from 'three';
import { Character, normalizeAppearance } from './character.js?v=avatar7';
import { Avatar, loadAvatar } from './avatar.js?v=avatar8';

export class CharacterStudio {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(230, 190, false);
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(0xdff4ff, 0x4a4158, 2));
    const light = new THREE.DirectionalLight(0xffffff, 2.5);
    light.position.set(3, 5, 5);
    this.scene.add(light);
    this.camera = new THREE.PerspectiveCamera(32, 230 / 190, 0.1, 20);
    this.camera.position.set(1.4, 1.6, 3.7);
    this.camera.lookAt(0, 0.95, 0);
    const platform = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.12, 32),
      new THREE.MeshStandardMaterial({ color: 0x25445a, roughness: 0.65 }));
    platform.position.y = -0.07;
    this.scene.add(platform);
    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);
    this.spin = 0;
    this.spinVel = 0.5;
    this.bindControls(canvas);
  }

  // Drag (mouse/touch) or arrow keys turn the preview a full 360 degrees; it idles slowly until touched.
  bindControls(canvas) {
    canvas.style.touchAction = 'none';
    canvas.style.cursor = 'grab';
    canvas.tabIndex = 0;
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, id: e.pointerId };
      this.spinVel = 0;
      canvas.setPointerCapture?.(e.pointerId);
      canvas.style.cursor = 'grabbing';
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      this.spin += (e.clientX - drag.x) * (Math.PI * 2 / Math.max(120, canvas.clientWidth));
      drag.x = e.clientX;
      this.renderer.render(this.scene, this.camera);
    });
    const end = () => { drag = null; canvas.style.cursor = 'grab'; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowLeft' ? -0.35 : e.key === 'ArrowRight' ? 0.35 : 0;
      if (!step) return;
      e.preventDefault(); e.stopPropagation();
      this.spinVel = 0; this.spin += step;
    });
  }

  async show(appearance) {
    const request = this.request = (this.request ?? 0) + 1;
    if (this.character) {
      this.pivot.remove(this.character.group);
      this.character.group.traverse((object) => { if (object.isSkinnedMesh) object.skeleton.dispose(); });
      for (const material of Object.values(this.character.mats)) material.dispose();
      this.character.ice.material.dispose();
      this.character = null;
    }
    const look = normalizeAppearance(appearance);
    let asset;
    if (look.model === 'supplied') {
      document.getElementById('avatar-status').textContent = 'Loading the new character…';
      try { asset = await loadAvatar(); }
      catch (error) {
        if (request === this.request) document.getElementById('avatar-status').textContent = 'Character could not load. Check your connection and try again.';
        console.error('Character preview failed:', error);
        return;
      }
      if (request !== this.request) return;
      document.getElementById('avatar-status').textContent = '';
    } else document.getElementById('avatar-status').textContent = '';
    if (request !== this.request) return;
    this.character = asset ? new Avatar({ appearance: look }, asset) : new Character({ appearance: look });
    this.pivot.add(this.character.group);
    this.pivot.rotation.y = this.spin;
    this.character.update(1 / 60, { x: 0, z: 0 });
    this.renderer.render(this.scene, this.camera);
    this.animate();
  }

  // Idle-animate the preview only while it is visible.
  animate() {
    if (this.running) return;
    this.running = true;
    let last = performance.now();
    const tick = (now) => {
      if (!this.character || !this.renderer.domElement.isConnected || !this.renderer.domElement.offsetParent) {
        this.running = false;
        return;
      }
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      this.spin += this.spinVel * dt;
      this.pivot.rotation.y = this.spin;
      this.character.update(dt, { x: 0, z: 0 });
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
