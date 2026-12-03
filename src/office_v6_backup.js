import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import * as T from './tex.js';
const PI = Math.PI;

export function buildOffice(renderer, goldM) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1f1d);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .3;
  const O = { scene, colliders: [], circles: [], spots: {}, staff: [], night: [] };
  const M = (o) => new THREE.MeshStandardMaterial(o);
  const add = (g, m, x, y, z, { cast = true, recv = true, ry = 0 } = {}) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = cast; o.receiveShadow = recv; scene.add(o); return o; };
  const box = (x0, x1, z0, z1) => O.colliders.push({ x0, x1, z0, z1, y1: 3 });
  const L = 34, D = 22, H = 5;

  // floor & ceiling
  const mt = T.tex(T.marble(), { rep: [L / 6, D / 6] });
  add(new THREE.PlaneGeometry(L, D).rotateX(-PI / 2), M({ map: mt, roughness: .28, metalness: 0, envMapIntensity: .6, color: 0xd9d4cc }), 0, 0, 0, { cast: false });
  add(new THREE.PlaneGeometry(L, D).rotateX(PI / 2), M({ color: 0xf1ece2, roughness: .9 }), 0, H, 0, { cast: false });
  // walls
  const panel = M({ color: 0x163a32, roughness: .55 }), cream = M({ color: 0xd9cfbd, roughness: .9 });
  for (const [w, x, z, ry] of [[L, 0, D / 2, PI], [D, -L / 2, 0, PI / 2], [D, L / 2, 0, -PI / 2]]) {
    add(new THREE.PlaneGeometry(w, 2.2), panel, x, 1.1, z, { ry, cast: false });
    add(new THREE.PlaneGeometry(w, H - 2.2), cream, x, 2.2 + (H - 2.2) / 2, z, { ry, cast: false });
    const trim = add(new THREE.BoxGeometry(w, .06, .06), goldM, x, 2.2, z, { ry, cast: false });
    trim.position.x += Math.sin(ry) * .03; trim.position.z += Math.cos(ry) * .03;
  }
  // window wall (north z=-D/2) with skyline painting outside
  const dayP = T.tex(T.skylinePainting(false), { rep: [1, 1] }), nightP = T.tex(T.skylinePainting(true), { rep: [1, 1] });
  dayP.wrapS = nightP.wrapS = THREE.ClampToEdgeWrapping;
  const viewM = new THREE.MeshBasicMaterial({ map: dayP }); O.viewM = viewM; O.dayP = dayP; O.nightP = nightP;
  add(new THREE.PlaneGeometry(90, 24), viewM, 0, 5, -D / 2 - 14, { cast: false, recv: false });
  for (let i = 0; i <= 10; i++) add(new THREE.BoxGeometry(.12, H, .12), goldM, -L / 2 + i * L / 10, H / 2, -D / 2, { cast: false });
  add(new THREE.BoxGeometry(L, .12, .14), goldM, 0, .06, -D / 2, { cast: false });
  add(new THREE.BoxGeometry(L, .2, .14), goldM, 0, H - .1, -D / 2, { cast: false });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xcfe0dc, transparent: true, opacity: .08, roughness: 0, depthWrite: false });
  add(new THREE.PlaneGeometry(L, H), glass, 0, H / 2, -D / 2, { cast: false });
  // logo wall (west)
  const lw = add(new THREE.BoxGeometry(.3, 3.6, 9), M({ color: 0x0f2722, roughness: .4 }), -L / 2 + .2, 2.4, 0);
  const em = T.tex(T.emblemCanvas('#e2c68b'), { rep: [1, 1] });
  add(new THREE.PlaneGeometry(1.3, 1.62), M({ map: em, transparent: true, metalness: .8, roughness: .3, emissive: 0x6a5226, emissiveMap: em }), -L / 2 + .37, 2.9, -2.6, { ry: PI / 2, cast: false });
  const wm = T.tex(T.sign('AROMAKER', { sub: 'LONDON', w: 1024, h: 256, bg: 'rgba(0,0,0,0)', border: false }), { rep: [1, 1] });
  add(new THREE.PlaneGeometry(5.2, 1.3), M({ map: wm, transparent: true, metalness: .7, roughness: .3, emissive: 0x6a5226, emissiveMap: wm }), -L / 2 + .37, 2.9, 1.2, { ry: PI / 2, cast: false });
  box(-L / 2, -L / 2 + .5, -4.5, 4.5);

  const walnut = M({ color: 0x5a3a26, roughness: .45 }), white = M({ color: 0xf5f1ea, roughness: .4 });
  const dash = T.tex(dashboardCanvas(), { rep: [1, 1] });
  const screenM = M({ color: 0x111, emissive: 0xffffff, emissiveMap: dash, emissiveIntensity: .9, map: dash });
  // workstations
  const desks = [[-5, -3], [0, -3], [5, -3], [-5, 2.5], [0, 2.5], [5, 2.5]]; O.desks = desks;
  desks.forEach(([x, z], i) => {
    add(new THREE.BoxGeometry(3.4, .08, 1.5), white, x, .76, z);
    for (const sx of [-1.6, 1.6]) add(new THREE.BoxGeometry(.08, .76, 1.4), goldM, x + sx, .38, z);
    const mon = add(new THREE.BoxGeometry(1.1, .65, .05), M({ color: 0x0d0d0d, roughness: .3 }), x, 1.25, z - .4);
    add(new THREE.PlaneGeometry(1.04, .59), screenM, x, 1.25, z - .37, { cast: false });
    add(new THREE.BoxGeometry(.08, .4, .08), goldM, x, .98, z - .45);
    add(new THREE.BoxGeometry(.55, .44, .55), M({ color: 0x2c3a35, roughness: .7 }), x, .22, z + 1.1); add(new THREE.BoxGeometry(.55, .6, .08), M({ color: 0x2c3a35, roughness: .7 }), x, .7, z + 1.36);
    box(x - 1.75, x + 1.75, z - .8, z + .8);
  });
  // CEO desk near window
  add(new THREE.BoxGeometry(4.2, .12, 2), walnut, -10, .78, -6.5);
  add(new THREE.BoxGeometry(4, .72, .1), walnut, -10, .38, -7.4);
  add(new THREE.BoxGeometry(.1, .72, 1.8), walnut, -12, .38, -6.5); add(new THREE.BoxGeometry(.1, .72, 1.8), walnut, -8, .38, -6.5);
  add(new THREE.BoxGeometry(1.4, .8, .05), M({ color: 0x0d0d0d }), -10, 1.3, -7.1); add(new THREE.PlaneGeometry(1.34, .74), screenM, -10, 1.3, -7.07, { cast: false });
  add(new THREE.BoxGeometry(.9, 1.2, .9), M({ color: 0x1a1a1a, roughness: .5 }), -10, .6, -8.3);
  box(-12.2, -7.8, -7.6, -5.4); O.spots.ceo = new THREE.Vector3(-10, 0, -4.8);
  // lounge
  const velvet = M({ color: 0x1d4a3e, roughness: .9 });
  for (const [x, z, ry] of [[-12.5, 5.5, PI / 2], [-9, 8.6, PI]]) { const s = add(new THREE.BoxGeometry(3.4, .45, 1.1), velvet, x, .32, z, { ry }); add(new THREE.BoxGeometry(3.4, .7, .25), velvet, x - Math.sin(ry) * .45, .75, z - Math.cos(ry) * .45, { ry }); }
  add(new THREE.CylinderGeometry(.9, .9, .08, 32), M({ color: 0xe9e4da, roughness: .2 }), -9.5, .45, 5.2); add(new THREE.CylinderGeometry(.08, .2, .42, 12), goldM, -9.5, .21, 5.2);
  box(-13.2, -11.8, 3.8, 7.2); box(-10.7, -7.3, 8, 9.2); O.circles.push({ x: -9.5, z: 5.2, r: 1 });
  // meeting room (glass) east
  const mg = new THREE.MeshPhysicalMaterial({ color: 0xd9ebe4, transparent: true, opacity: .16, roughness: .05, side: THREE.DoubleSide, depthWrite: false });
  add(new THREE.PlaneGeometry(7, 3.2), mg, 11.5, 1.6, -2, { cast: false }); add(new THREE.PlaneGeometry(9, 3.2), mg, 8, 1.6, -6.5, { ry: PI / 2, cast: false });
  add(new THREE.BoxGeometry(7, .06, .06), goldM, 11.5, 3.2, -2); add(new THREE.BoxGeometry(.06, .06, 9), goldM, 8, 3.2, -6.5);
  add(new THREE.CylinderGeometry(1.4, 1.4, .08, 40), white, 12.5, .76, -6.5); add(new THREE.CylinderGeometry(.12, .3, .74, 12), goldM, 12.5, .37, -6.5);
  O.meetSeats = []; for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; add(new THREE.BoxGeometry(.5, .44, .5), velvet, 12.5 + Math.cos(a) * 2, .22, -6.5 + Math.sin(a) * 2); O.meetSeats.push([12.5 + Math.cos(a) * 2, -6.5 + Math.sin(a) * 2, Math.atan2(-Math.cos(a), -Math.sin(a))]); }
  box(8, 15.5, -2.2, -1.8); box(7.8, 8.2, -11, -2);
  // perfume shelves south wall
  const bottleM = new THREE.MeshPhysicalMaterial({ color: 0xf2d39a, transmission: .7, roughness: .05, thickness: .3, ior: 1.5 });
  for (let s = 0; s < 3; s++) {
    const x = -2 + s * 4.5;
    add(new THREE.BoxGeometry(3.8, 2.6, .5), M({ color: 0x10302a, roughness: .5 }), x, 1.3, D / 2 - .3);
    for (let r = 0; r < 3; r++) { add(new THREE.BoxGeometry(3.5, .04, .4), goldM, x, .7 + r * .7, D / 2 - .5, { cast: false });
      for (let b = 0; b < 6; b++) { add(new THREE.CylinderGeometry(.09, .11, .3, 12), bottleM, x - 1.4 + b * .56, .87 + r * .7, D / 2 - .5, { cast: false }); add(new THREE.CylinderGeometry(.05, .05, .08, 8), goldM, x - 1.4 + b * .56, 1.06 + r * .7, D / 2 - .5, { cast: false }); } }
    box(x - 1.9, x + 1.9, D / 2 - .6, D / 2);
  }
  // reception
  add(new THREE.BoxGeometry(5, 1.1, 1.2), M({ color: 0x0f2722, roughness: .35 }), 10, .55, 6); add(new THREE.BoxGeometry(5.2, .06, 1.4), goldM, 10, 1.13, 6);
  box(7.4, 12.6, 5.3, 6.7);
  // plants
  for (const [x, z] of [[-15.5, -9.5], [15.5, -9.5], [15.5, 9.5], [-15.5, 9.5], [4, -9.5]]) {
    add(new THREE.CylinderGeometry(.45, .35, .8, 16), M({ color: 0xe8e1d3, roughness: .6 }), x, .4, z);
    for (let k = 0; k < 6; k++) add(new THREE.IcosahedronGeometry(.45 + Math.random() * .2, 1), M({ color: 0x3d6b3a, roughness: 1 }), x + (Math.random() - .5) * .5, 1.1 + k * .22, z + (Math.random() - .5) * .5);
    O.circles.push({ x, z, r: .6 });
  }
  // pendant lights
  const pend = M({ color: 0xfff4dc, emissive: 0xffd59a, emissiveIntensity: 3 });
  for (const [x, z] of [[-5, -.3], [0, -.3], [5, -.3], [-10, -6.5], [12.5, -6.5], [-10, 6]]) {
    add(new THREE.CylinderGeometry(.01, .01, 1.4, 4), goldM, x, H - .7, z, { cast: false });
    add(new THREE.SphereGeometry(.28, 16, 12), pend, x, H - 1.5, z, { cast: false });
  }
  for (const [x, z] of [[-6, 0], [6, 0], [-11, -5], [12, -6]]) { const p = new THREE.PointLight(0xffd8a8, 7, 14, 2); p.position.set(x, 3.6, z); scene.add(p); }
  const hemi = new THREE.HemisphereLight(0xfff6e6, 0x3a3024, .4); scene.add(hemi);
  const dl = new THREE.DirectionalLight(0xfff0dc, 1.6); dl.position.set(4, 12, -16); dl.castShadow = true;
  dl.shadow.mapSize.set(1024, 1024); Object.assign(dl.shadow.camera, { left: -18, right: 18, top: 14, bottom: -14, near: 1, far: 50 }); dl.shadow.bias = -.0005; dl.shadow.normalBias = .03;
  scene.add(dl); O.sun = dl;
  // exit door south
  add(new THREE.BoxGeometry(2.4, 3, .12), M({ color: 0x0b1210, metalness: .7, roughness: .2 }), 13, 1.5, D / 2 - .04);
  add(new THREE.BoxGeometry(2.6, .1, .16), goldM, 13, 3.02, D / 2 - .05);
  const ex = T.tex(T.sign('出口 · 返回倫敦', { w: 512, h: 96, font: '700 46px "Noto Sans TC",sans-serif', bg: '#0b1210' }), { rep: [1, 1] });
  add(new THREE.PlaneGeometry(2.4, .45), M({ map: ex, emissive: 0xffffff, emissiveMap: ex, emissiveIntensity: .8 }), 13, 3.4, D / 2 - .06, { ry: PI, cast: false });
  O.spots.exit = new THREE.Vector3(13, 0, D / 2 - 1.2);
  O.spawn = new THREE.Vector3(13, 0, D / 2 - 2.2);
  O.staffPos = [[-5, -4.6, 0], [5, 1, 0], [10, 4.9, PI]];
  O.bounds = (x, z) => [Math.max(-L / 2 + .45, Math.min(L / 2 - .45, x)), Math.max(-D / 2 + .45, Math.min(D / 2 - .45, z))];
  O.L = L; O.D = D; O.H = H;
  return O;
}

function dashboardCanvas() {
  return T.canvas(512, 288, (g, w, h) => {
    g.fillStyle = '#0d1f1b'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#d8bb82'; g.font = '600 22px "Cormorant Garamond",serif'; g.fillText('AROMAKER LONDON · STUDIO', 18, 32);
    g.strokeStyle = 'rgba(216,187,130,.5)'; g.lineWidth = 3; g.beginPath();
    for (let i = 0; i < 20; i++) { const x = 18 + i * 22, y = 210 - Math.sin(i * .5) * 30 - i * 4; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(241,223,180,' + (.25 + i * .15) + ')'; g.fillRect(330, 70 + i * 40, 60 + i * 30, 22); }
    g.fillStyle = '#8fb8a8'; g.font = '16px sans-serif'; g.fillText('Fragrance studio · live', 18, 270);
  });
}
