import * as THREE from 'three';
import { Crowd } from './crowd.js';
const r = new THREE.WebGLRenderer({ antialias: true }); r.setSize(1200, 700); r.setClearColor(0x5a6a8a); document.body.appendChild(r.domElement);
const sc = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(30, 1200 / 700, .1, 100); cam.position.set(0, .95, 5.0); cam.lookAt(0, .85, 0);
new THREE.TextureLoader().load('sprites/mascot.webp', (t) => {
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const C = new Crowd(sc, { mascot: t }, 16); C.level = 1;
  const F = window.FACES || [0, 0, 0, 0, 0];
  const hs = F.map((f, i) => { const h = C.add('mascot', (i - 2) * 1.0, 0); h.face = f; h.speed = window.SPEED ?? 1.3; return h; });
  let last = performance.now(); window.T = 0;
  const loop = () => { const n = performance.now(); const dt = window.FIXDT ?? Math.min(.05, (n - last) / 1000); last = n; for (const h of hs) h.speed = window.SPEED ?? 1.3; C.update(cam, dt); r.render(sc, cam); requestAnimationFrame(loop); };
  loop(); window.ready = true;
  window.setPhase = (p) => { for (const h of hs) { h.ph = p; h.k = 1; } window.FIXDT = 0.00001; };
});
