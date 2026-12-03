import * as THREE from 'three';
import * as T from './tex.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
const PI = Math.PI;

/* lift car: walnut panels, brass rails, mirror, floor indicator; doors face +z */
export function buildCabin(renderer, goldM) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0d0c);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .7;
  const O = { scene, colliders: [], circles: [], spots: {}, anim: [], nav: [] };
  const M = (o) => new THREE.MeshStandardMaterial(o);
  const add = (g, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.receiveShadow = true; scene.add(o); return o; };
  const W = 2.4, Dd = 2.2, H = 2.7;
  const walnut = M({ color: 0x8a5a3a, roughness: .35 }), brass = goldM;
  add(new THREE.PlaneGeometry(W, Dd).rotateX(-PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x1c1d20, roughness: .15, clearcoat: 1 }), 0, 0, 0);
  add(new THREE.PlaneGeometry(W, Dd).rotateX(PI / 2), M({ color: 0xf6f0e4, emissive: 0xfff1d6, emissiveIntensity: .9 }), 0, H, 0);
  for (const [w, x, z, ry] of [[Dd, -W / 2, 0, PI / 2], [Dd, W / 2, 0, -PI / 2]]) { add(new THREE.PlaneGeometry(w, H), walnut, x, H / 2, z, ry); add(new THREE.BoxGeometry(.05, .05, w - .2), brass, x + (x < 0 ? .08 : -.08), .95, z); }
  add(new THREE.PlaneGeometry(W, H), walnut, 0, H / 2, -Dd / 2);
  add(new THREE.PlaneGeometry(W - .5, H - .9), M({ color: 0xc8d0d2, metalness: 1, roughness: .04 }), 0, H / 2 + .1, -Dd / 2 + .01);
  add(new THREE.BoxGeometry(W - .2, .05, .05), brass, 0, .95, -Dd / 2 + .08);
  // front wall with doors
  add(new THREE.BoxGeometry(.4, H, .1), M({ color: 0x15201c, metalness: .5, roughness: .3 }), -W / 2 + .2, H / 2, Dd / 2); add(new THREE.BoxGeometry(.4, H, .1), M({ color: 0x15201c, metalness: .5, roughness: .3 }), W / 2 - .2, H / 2, Dd / 2);
  add(new THREE.BoxGeometry(W, .4, .1), M({ color: 0x15201c, metalness: .5, roughness: .3 }), 0, H - .2, Dd / 2);
  const door = M({ color: 0xc9a465, metalness: 1, roughness: .25 });
  const dl = add(new THREE.BoxGeometry(.8, H - .4, .04), door, -.4, (H - .4) / 2, Dd / 2 - .02), dr = add(new THREE.BoxGeometry(.8, H - .4, .04), door, .4, (H - .4) / 2, Dd / 2 - .02);
  const outside = M({ color: 0xffe6c0, emissive: 0xffe0b0, emissiveIntensity: 1 });
  add(new THREE.PlaneGeometry(1.6, H - .4), outside, 0, (H - .4) / 2, Dd / 2 + .3, PI);
  // indicator panel above the doors (inside)
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const g = cv.getContext('2d'); const it = new THREE.CanvasTexture(cv); it.colorSpace = THREE.SRGBColorSpace;
  O.setFloor = (f, dir) => { g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#ffb347'; g.font = '700 64px monospace'; g.textAlign = 'center'; g.fillText((dir > 0 ? '▲ ' : dir < 0 ? '▼ ' : '') + f + 'F', 128, 72); it.needsUpdate = true; };
  O.setFloor(1, 0);
  add(new THREE.PlaneGeometry(.6, .22), M({ map: it, emissive: 0xffffff, emissiveMap: it, emissiveIntensity: 1 }), 0, H - .2, Dd / 2 - .06, PI);
  // button panel
  add(new THREE.BoxGeometry(.04, .7, .22), brass, W / 2 - .03, 1.2, Dd / 2 - .4);
  for (let i = 0; i < 6; i++) add(new THREE.CircleGeometry(.025, 12), M({ color: 0xffffff, emissive: i === 2 ? 0xffb347 : 0x333333, emissiveIntensity: 1 }), W / 2 - .06, .95 + i * .09, Dd / 2 - .4, -PI / 2);
  const p = new THREE.PointLight(0xfff0d8, 12, 8, 2); p.position.set(0, H - .3, 0); scene.add(p);
  scene.add(new THREE.HemisphereLight(0xfff6e6, 0x6a5040, 1.3));
  O.doorsOpen = 0; O.doorTarget = 0;
  O.anim.push((t, dt) => { O.doorsOpen += (O.doorTarget - O.doorsOpen) * Math.min(1, (dt || .016) * 3.5); dl.position.x = -.4 - O.doorsOpen * .78; dr.position.x = .4 + O.doorsOpen * .78; });
  O.spawn = new THREE.Vector3(-.15, 0, .35);
  O.bounds = (x, z) => [Math.max(-W / 2 + .4, Math.min(W / 2 - .4, x)), Math.max(-Dd / 2 + .4, Math.min(Dd / 2 - .4, z))];
  O.L = W; O.D = Dd; O.H = H; O.name = '電梯'; O.camZ = -Dd / 2 + .12;
  return O;
}
