import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from './tex.js';
import { mergeStatic } from './batch.js';
import { londonPrint, flagBanner } from './london.js';
import { mergeAll, RB, addPlant, sofaGroup, sconce, downlights, rectLight, noiseNormal, fabric, woodGrain, persianRug, chandelier, floralTable, oilPainting, frameGeo } from './deco.js';
const PI = Math.PI;

/* AROMAKER HQ — ground-floor lobby: entrance → reception (visitor pass) → security gates → lift lobby → 8F */
export function buildLobby(renderer, goldM) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x1b1f22);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .36;
  const O = { scene, colliders: [], circles: [], spots: {}, anim: [], nav: [], gates: [], lifts: [] };
  const M = (o) => new THREE.MeshStandardMaterial(o);
  const add = (g, m, x, y, z, { cast = true, ry = 0 } = {}) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = cast; o.receiveShadow = true; scene.add(o); return o; };
  const box = (x0, x1, z0, z1) => O.colliders.push({ x0, x1, z0, z1, y1: 3 });
  const L = 30, D = 26, H = 8;

  /* floor: black & white marble chequer with brass inlay; walls: stone + oak panelling */
  const fl = T.tex(T.canvas(1024, 1024, (g, w) => { const n = 8, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = (i + j) % 2 ? '#1c1d20' : '#f1ece2'; g.fillRect(i * s, j * s, s, s); g.globalAlpha = .08; g.strokeStyle = (i + j) % 2 ? '#fff' : '#777'; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(i * s + Math.random() * s, j * s); g.bezierCurveTo(i * s + Math.random() * s, j * s + s * .3, i * s + Math.random() * s, j * s + s * .7, i * s + Math.random() * s, j * s + s); g.stroke(); } g.globalAlpha = 1; } g.strokeStyle = '#c9a465'; g.lineWidth = 3; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, w); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); } }), { rep: [L / 5, D / 5] });
  add(new THREE.PlaneGeometry(L, D).rotateX(-PI / 2), new THREE.MeshPhysicalMaterial({ map: fl, roughness: .22, clearcoat: .7, clearcoatRoughness: .1, envMapIntensity: .6 }), 0, 0, 0, { cast: false });
  add(new THREE.PlaneGeometry(L, D).rotateX(PI / 2), M({ color: 0xf4efe6, roughness: .95 }), 0, H, 0, { cast: false });
  const beams = []; const tmp = new THREE.Object3D();
  for (let x = -L / 2 + 5; x < L / 2; x += 5) { tmp.position.set(x, H - .25, 0); tmp.rotation.set(0, 0, 0); tmp.updateMatrix(); beams.push(tmp.matrix.clone()); }
  for (let z = -D / 2 + 5; z < D / 2; z += 5) { tmp.position.set(0, H - .25, z); tmp.rotation.set(0, PI / 2, 0); tmp.updateMatrix(); beams.push(tmp.matrix.clone()); }
  { const im = new THREE.InstancedMesh(RB(.3, .5, 40), M({ color: 0xf8f3ea, roughness: .9 }), beams.length); beams.forEach((m, i) => im.setMatrixAt(i, m)); scene.add(im); }
  const oak = new THREE.MeshPhysicalMaterial({ map: woodGrain('#6b4a31', [4, 1]), roughness: .38, clearcoat: .6, clearcoatRoughness: .2 }), stone = M({ color: 0xe9e1d0, roughness: .85, normalMap: noiseNormal(10, .9), normalScale: new THREE.Vector2(.25, .25) });
  for (const [w, x, z, ry] of [[D, -L / 2, 0, PI / 2], [D, L / 2, 0, -PI / 2], [L, 0, -D / 2, 0]]) {
    add(new THREE.PlaneGeometry(w, 2.2), oak, x, 1.1, z, { ry, cast: false });
    add(new THREE.PlaneGeometry(w, H - 2.2), stone, x, 2.2 + (H - 2.2) / 2, z, { ry, cast: false });
    const tr = add(RB(w, .06, .06), goldM, x, 2.2, z, { ry, cast: false }); tr.position.x += Math.sin(ry) * .04; tr.position.z += Math.cos(ry) * .04;
  }
  /* raised-and-fielded wainscot panels on the oak dado */
  { const fr = []; const mk = (x, z, ry) => { const o = new THREE.Object3D(); o.position.set(x, 1.05, z); o.rotation.y = ry; o.updateMatrix(); fr.push(o.matrix.clone()); };
    for (let x = -L / 2 + 1; x < L / 2 - .5; x += 1.6) { if (Math.abs(x) < 9.5) continue; mk(x, -D / 2 + .03, 0); }
    for (let z = -D / 2 + 1.2; z < D / 2 - .8; z += 1.6) { if (z > 2.2 && z < 6) continue; mk(-L / 2 + .03, z, PI / 2); mk(L / 2 - .03, z, -PI / 2); }
    const g = mergeAll([[1.3, .05, 0, .7], [1.3, .05, 0, -.7], [.05, 1.45, -.63, 0], [.05, 1.45, .63, 0]].map(([w, h, x, y]) => RB(w, h, .04, .012).translate(x, y, 0)).concat([RB(1.1, 1.25, .025, .01)]));
    const im = new THREE.InstancedMesh(g, oak, fr.length); fr.forEach((m, i) => im.setMatrixAt(i, m)); im.receiveShadow = true; scene.add(im); }
  { const dp = []; for (let x = -12; x <= 12; x += 3) for (const z of [-10, -1, 7, 11]) dp.push([x, z]); downlights(scene, dp, H);
    for (const z of [-9, -3, 8]) { sconce(scene, -L / 2 + .02, 2.9, z, PI / 2, goldM); sconce(scene, L / 2 - .02, 2.9, z, -PI / 2, goldM); }
    for (const x of [-11, 11]) sconce(scene, x + (x < 0 ? 2.2 : -2.2), 2.9, -D / 2 + .02, 0, goldM);
    rectLight(scene, 0xfff0dc, 1.1, 12, 4, 0, H - .05, -9); rectLight(scene, 0xfff0dc, 1.1, 12, 4, 0, H - .05, 6); }
  // south curtain wall onto the boulevard
  const view = T.tex(T.canvas(2048, 800, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h * .5); sky.addColorStop(0, '#3b4b8d'); sky.addColorStop(.7, '#8d89d3'); sky.addColorStop(1, '#d9a9c8'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const base = h * .78;
    // Regency terrace across the boulevard: rusticated ground floor with glowing arched shop windows, two upper floors, balustrade, slate mansard
    g.fillStyle = '#4a5462'; g.beginPath(); g.moveTo(0, 150); for (let x = 0; x <= w; x += 128) { g.lineTo(x + 10, 120); g.lineTo(x + 118, 120); g.lineTo(x + 128, 150); } g.lineTo(w, 190); g.lineTo(0, 190); g.fill();
    for (let x = 30; x < w; x += 128) { g.fillStyle = '#efe4d0'; g.fillRect(x + 40, 128, 34, 40); g.fillStyle = 'rgba(255,210,140,.9)'; g.fillRect(x + 46, 138, 22, 26); g.fillStyle = '#b58a6a'; g.fillRect(x + 100, 90, 24, 40); }
    g.fillStyle = '#efe4d2'; g.fillRect(0, 190, w, base - 190);
    g.fillStyle = '#f7efe1'; g.fillRect(0, 186, w, 14); g.fillRect(0, 330, w, 10); g.fillRect(0, 455, w, 12);
    for (let x = 0; x < w; x += 128) { g.fillStyle = '#f7efe1'; g.fillRect(x, 200, 14, base - 200);
      for (const [y, hh] of [[220, 90], [350, 85]]) { g.fillStyle = '#2b2620'; g.fillRect(x + 40, y, 48, hh); g.fillStyle = 'rgba(255,205,140,.85)'; g.fillRect(x + 44, y + 4, 40, hh - 8); g.fillStyle = '#efe4d2'; g.fillRect(x + 62, y, 3, hh); g.fillRect(x + 40, y + hh / 2, 48, 3); g.fillStyle = '#f7efe1'; g.beginPath(); g.moveTo(x + 34, y - 4); g.lineTo(x + 64, y - 18); g.lineTo(x + 94, y - 4); g.fill(); }
      g.fillStyle = '#1d1a16'; g.fillRect(x + 32, 330 - 6, 64, 6); for (let k = 0; k < 6; k++) g.fillRect(x + 34 + k * 11, 300, 3, 26); }
    for (let x = 0; x < w; x += 128) { g.fillStyle = '#e2d5bf'; g.fillRect(x, 470, 128, base - 470); g.fillStyle = 'rgba(255,214,150,.95)'; g.beginPath(); g.moveTo(x + 20, base - 6); g.lineTo(x + 20, 540); g.arc(x + 64, 540, 44, PI, 0); g.lineTo(x + 108, base - 6); g.fill(); g.strokeStyle = '#c9a465'; g.lineWidth = 3; g.stroke();
      g.fillStyle = 'rgba(60,40,50,.55)'; for (let k = 0; k < 2; k++) { g.beginPath(); g.ellipse(x + 48 + k * 32, base - 40, 8, 26, 0, 0, 7); g.fill(); } }
    g.fillStyle = '#1d2b4a'; for (let x = 0; x < w; x += 256) { g.fillRect(x + 10, 462, 236, 10); for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#f6f1ea' : '#1d2b4a'; g.fillRect(x + 10 + k * 29.5, 472, 29.5, 22); } g.fillStyle = '#1d2b4a'; }
    // pavement, glowing channel, lamps, wisteria trees
    const fl = g.createLinearGradient(0, base, 0, h); fl.addColorStop(0, '#9a8698'); fl.addColorStop(1, '#6a5a6e'); g.fillStyle = fl; g.fillRect(0, base, w, h - base);
    g.strokeStyle = '#bfeaff'; g.lineWidth = 5; g.shadowColor = '#bfeaff'; g.shadowBlur = 16; g.beginPath(); g.moveTo(0, h * .9); g.bezierCurveTo(w * .3, h * .86, w * .6, h * .93, w, h * .88); g.stroke(); g.shadowBlur = 0;
    for (let x = 90; x < w; x += 300) { g.fillStyle = '#1b1b1b'; g.fillRect(x, base - 170, 6, 190); g.fillStyle = '#ffe2a8'; g.shadowColor = '#ffd08a'; g.shadowBlur = 20; for (const dx of [-12, 12]) { g.beginPath(); g.arc(x + 3 + dx, base - 176, 9, 0, 7); g.fill(); } g.shadowBlur = 0;
      const tx = x + 150; g.fillStyle = '#3a2a30'; g.fillRect(tx, base - 120, 8, 130); for (let k = 0; k < 40; k++) { g.fillStyle = `hsla(${270 + Math.random() * 20},${40 + Math.random() * 20}%,${60 + Math.random() * 20}%,.85)`; g.beginPath(); g.arc(tx + 4 + (Math.random() - .5) * 120, base - 150 + (Math.random() - .5) * 70, 8 + Math.random() * 10, 0, 7); g.fill(); } }
  }));
  add(new THREE.PlaneGeometry(64, 25), new THREE.MeshBasicMaterial({ map: view }), 0, 7.5, D / 2 + 16, { ry: PI, cast: false });
  for (let i = 0; i <= 10; i++) add(RB(.12, H, .14), goldM, -L / 2 + i * 3, H / 2, D / 2, { cast: false });
  add(RB(L, .14, .16), goldM, 0, 3.6, D / 2, { cast: false }); add(RB(L, .2, .16), goldM, 0, H - .1, D / 2, { cast: false });
  add(new THREE.PlaneGeometry(L, H), new THREE.MeshPhysicalMaterial({ color: 0xd9ebe4, transparent: true, opacity: .08, roughness: 0, depthWrite: false }), 0, H / 2, D / 2 - .02, { cast: false });
  box(-L / 2, -1.6, D / 2 - .2, D / 2 + .2); box(1.6, L / 2, D / 2 - .2, D / 2 + .2);
  // revolving entrance door
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .16, roughness: .02, depthWrite: false });
  { const rev = new THREE.Group(); rev.position.set(0, 0, D / 2); rev.userData.dyn = true; scene.add(rev);
    for (let i = 0; i < 4; i++) { const wng = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 3).translate(.6, 1.5, 0), glass); wng.rotation.y = i * PI / 2; rev.add(wng); }
    rev.add(new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 3.1, 10).translate(0, 1.55, 0), goldM));
    add(new THREE.CylinderGeometry(1.3, 1.3, .2, 32), goldM, 0, 3.2, D / 2, { cast: false });
    O.anim.push((t) => { rev.rotation.y = t * .35; }); }
  add(new THREE.PlaneGeometry(2.4, 2.4).rotateX(-PI / 2), M({ color: 0x2a221c, roughness: 1 }), 0, .01, D / 2 - 2.2, { cast: false });

  /* back wall: lift bank under a gilded AROMAKER fascia */
  const em = T.tex(T.emblemCanvas('#e2c68b'));
  add(RB(18, 2.2, .3), M({ color: 0x0f2722, roughness: .35 }), 0, 6.3, -D / 2 + .15);
  add(new THREE.PlaneGeometry(1.1, 1.36), M({ map: em, transparent: true, metalness: .8, roughness: .3, emissive: 0x6a5226, emissiveMap: em }), -5.2, 6.3, -D / 2 + .31, { cast: false });
  const wm = T.tex(T.sign('AROMAKER', { sub: 'HEADQUARTERS · LONDON', w: 1024, h: 256, bg: 'rgba(0,0,0,0)', border: false }));
  add(new THREE.PlaneGeometry(6.4, 1.6), M({ map: wm, transparent: true, metalness: .7, roughness: .3, emissive: 0x6a5226, emissiveMap: wm }), 1.4, 6.3, -D / 2 + .31, { cast: false });
  const liftDoor = M({ color: 0xc9a465, metalness: 1, roughness: .28 });
  const lifts = [-6, -2, 2, 6];
  for (const x of lifts) {
    add(RB(2.3, 3.2, .3), M({ color: 0x15201c, roughness: .3, metalness: .5 }), x, 1.6, -D / 2 + .16);
    const dl = add(RB(.8, 2.6, .06), liftDoor, x - .4, 1.3, -D / 2 + .34), dr = add(RB(.8, 2.6, .06), liftDoor, x + .4, 1.3, -D / 2 + .34);
    dl.userData.dyn = dr.userData.dyn = true;
    const ind = T.tex(T.canvas(256, 64, (g, w, h) => { g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffb347'; g.font = '700 40px monospace'; g.textAlign = 'center'; g.fillText('▲ 1F', w / 2, 46); }));
    add(new THREE.PlaneGeometry(.9, .22), M({ map: ind, emissive: 0xffffff, emissiveMap: ind, emissiveIntensity: .9 }), x, 3.0, -D / 2 + .32, { cast: false });
    add(RB(.12, .3, .06), M({ color: 0x222, metalness: .6 }), x + 1.3, 1.25, -D / 2 + .34); add(new THREE.SphereGeometry(.04, 10, 8), M({ color: 0xffffff, emissive: 0xffd08a, emissiveIntensity: 1.5 }), x + 1.3, 1.3, -D / 2 + .38, { cast: false });
    O.lifts.push({ x, dl, dr, open: 0, target: 0 });
  }
  O.anim.push((t, dt) => { for (const l of O.lifts) { l.open += (l.target - l.open) * Math.min(1, (dt || .016) * 4); l.dl.position.x = l.x - .4 - l.open * .78; l.dr.position.x = l.x + .4 + l.open * .78; if (l.target && t > (l.until || 0)) l.target = 0; } });
  O.spots.lift = new THREE.Vector3(0, 0, -D / 2 + 2.2); O.anim.push((t) => { O.t = t; });
  O.liftZ = -D / 2 + .9;

  /* security gates (speed lanes with glass flaps) + glass partition */
  const gz = -4.6, lanes = [-3, -1, 1, 3];
  const part = new THREE.MeshPhysicalMaterial({ color: 0xd9ebe4, transparent: true, opacity: .22, roughness: .05, depthWrite: false });
  for (const [a, b] of [[-L / 2, -4], [4, L / 2]]) { add(new THREE.PlaneGeometry(b - a, 1.2), part, (a + b) / 2, .6, gz, { cast: false }); add(RB(b - a, .06, .08), goldM, (a + b) / 2, 1.22, gz, { cast: false }); box(a, b, gz - .1, gz + .1); }
  const cab = M({ color: 0x1a1d22, metalness: .6, roughness: .25 }), flapM = new THREE.MeshPhysicalMaterial({ color: 0xe9f4ff, transparent: true, opacity: .35, roughness: .05, depthWrite: false, side: THREE.DoubleSide });
  for (const x of [-4, -2, 0, 2, 4]) { add(RB(.28, 1.0, 1.6), cab, x, .5, gz); add(RB(.3, .03, 1.62), goldM, x, 1.01, gz, { cast: false }); add(new THREE.PlaneGeometry(.18, .1), M({ color: 0x111, emissive: 0x5be39a, emissiveIntensity: 1.2 }), x + .15, .85, gz + .5, { ry: PI / 2, cast: false }); box(x - .14, x + .14, gz - .8, gz + .8); }
  for (const x of lanes) { const fl1 = add(new THREE.PlaneGeometry(.46, .8).translate(.23, 0, 0), flapM, x - .86, .85, gz, { cast: false }), fl2 = add(new THREE.PlaneGeometry(.46, .8).translate(-.23, 0, 0), flapM, x + .86, .85, gz, { cast: false }); fl1.userData.dyn = fl2.userData.dyn = true; O.gates.push({ x, z: gz, fl1, fl2, open: 0 }); }
  O.gateZ = gz;
  const gsig = T.tex(T.sign('員工及訪客通道 · 請刷證通行', { w: 1024, h: 120, font: '600 54px "Noto Sans TC",sans-serif', bg: '#0d241f', fg: '#e4c98f', border: false }));
  add(new THREE.PlaneGeometry(4.4, .52), M({ map: gsig, emissive: 0xffffff, emissiveMap: gsig, emissiveIntensity: .5 }), 0, 3.4, gz, { ry: 0, cast: false }); add(new THREE.PlaneGeometry(4.4, .52), M({ map: gsig, emissive: 0xffffff, emissiveMap: gsig, emissiveIntensity: .5 }), 0, 3.4, gz - .01, { ry: PI, cast: false });
  add(new THREE.CylinderGeometry(.01, .01, 4.4, 4), goldM, -2, 5.8, gz, { cast: false }); add(new THREE.CylinderGeometry(.01, .01, 4.4, 4), goldM, 2, 5.8, gz, { cast: false });
  // security podium
  add(RB(1.6, 1.1, .8), M({ color: 0x0f2722, roughness: .35 }), 6.2, .55, gz + 1.4); add(RB(1.7, .05, .9), goldM, 6.2, 1.12, gz + 1.4, { cast: false }); box(5.4, 7, gz + 1, gz + 1.8);
  O.spots.guard = new THREE.Vector3(6.2, 0, gz + .5); O.spots.gates = new THREE.Vector3(0, 0, gz + 1.6);

  /* reception: curved walnut desk with marble top, receptionist behind */
  { const curve = new THREE.Shape(); curve.absarc(0, 0, 3.4, PI * .15, PI * .85, false); curve.absarc(0, 0, 2.6, PI * .85, PI * .15, true);
    const dg = new THREE.ExtrudeGeometry(curve, { depth: 1.1, bevelEnabled: false, curveSegments: 32 }).rotateX(-PI / 2);
    add(dg, M({ color: 0x0f2722, roughness: .3 }), 0, 0, 5.4);
    const tg = new THREE.ExtrudeGeometry(curve, { depth: .06, bevelEnabled: false, curveSegments: 32 }).rotateX(-PI / 2);
    add(tg, M({ color: 0xf6f1ea, roughness: .1 }), 0, 1.1, 5.4);
    for (let a = .18; a < .84; a += .06) { const x = Math.cos(a * PI) * 3.42, z = 5.4 - Math.sin(a * PI) * 3.42; add(RB(.04, 1.0, .04), goldM, x, .55, z, { cast: false }); O.circles.push({ x, z, r: .32 }); }
    const rs = T.tex(T.sign('接待處 · RECEPTION', { w: 1024, h: 120, font: '600 56px "Noto Sans TC",sans-serif', bg: '#0d241f', fg: '#e4c98f', border: false }));
    add(new THREE.PlaneGeometry(3.4, .4), M({ map: rs, emissive: 0xffffff, emissiveMap: rs, emissiveIntensity: .5 }), 0, 4.1, 2.2, { cast: false });
    add(new THREE.CylinderGeometry(.01, .01, 3.8, 4), goldM, -1.5, 6.0, 2.2, { cast: false }); add(new THREE.CylinderGeometry(.01, .01, 3.8, 4), goldM, 1.5, 6.0, 2.2, { cast: false });
    // flowers on the desk
    for (let k = 0; k < 14; k++) add(new THREE.IcosahedronGeometry(.11, 1), M({ color: [0xb98fd8, 0xe6d4f4, 0xffffff][k % 3], roughness: .9 }), 2.1 + Math.cos(k) * .18, 1.35 + (k % 4) * .08, 2.6 + Math.sin(k) * .18, { cast: false });
    O.spots.reception = new THREE.Vector3(0, 0, 4.1); O.receptionist = [0, 1.4, 0];
  }

  /* west lounge with a marble fireplace and mirror (very London) */
  { const rug = M({ map: persianRug(), roughness: .95 }); add(new THREE.PlaneGeometry(7, 5).rotateX(-PI / 2).rotateY(PI / 2), rug, -11, .012, 4, { cast: false });
    add(RB(.5, 1.5, 2.6), M({ color: 0xf3ece0, roughness: .3 }), -L / 2 + .25, .75, 4); add(RB(.3, .9, 1.4), M({ color: 0x111 }), -L / 2 + .42, .55, 4);
    add(RB(.06, .5, .9), M({ color: 0xff8a2a, emissive: 0xff6a10, emissiveIntensity: 2 }), -L / 2 + .55, .35, 4, { cast: false });
    add(RB(.08, 2.2, 1.7), goldM, -L / 2 + .06, 3, 4, { cast: false }); add(new THREE.PlaneGeometry(1.5, 2), M({ color: 0xbfc7c8, metalness: 1, roughness: .05 }), -L / 2 + .11, 3, 4, { ry: PI / 2, cast: false });
    box(-L / 2, -L / 2 + .6, 2.6, 5.4);
    const velvet = M({ color: 0xffffff, map: fabric('#1d4a3e'), roughness: .55, normalMap: noiseNormal(6, .8), normalScale: new THREE.Vector2(.4, .4) });
    const sofa = (x, z, ry) => { const g = sofaGroup(velvet, 2.6, goldM); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); };
    sofa(-11, 1.2, 0); sofa(-11, 6.8, PI); box(-12.4, -9.6, .7, 1.7); box(-12.4, -9.6, 6.3, 7.3);
    add(new THREE.CylinderGeometry(.7, .7, .06, 32), M({ color: 0xf1ede6, roughness: .2 }), -11, .45, 4); add(new THREE.CylinderGeometry(.08, .2, .44, 12), goldM, -11, .22, 4); O.circles.push({ x: -11, z: 4, r: .8 });
    O.seats = [[-11.6, 1.25, 0], [-10.4, 6.75, PI]];
    [[-L / 2 + .05, -3, 0], [-L / 2 + .05, 10, 1]].forEach(([x, z, k]) => { const pt = londonPrint(k); add(new THREE.PlaneGeometry(1.1, 1.46), M({ map: pt, roughness: .7 }), x, 3.2, z, { ry: PI / 2, cast: false }); add(RB(.05, 1.62, 1.26), goldM, x - .03, 3.2, z, { cast: false }); });
  }
  /* east café bar */
  { add(RB(1, 1.1, 6), M({ color: 0x0f2722, roughness: .3 }), 12.2, .55, 4); add(RB(1.2, .06, 6.2), M({ color: 0xf1ede6, roughness: .12 }), 12.2, 1.13, 4); box(11.6, 12.8, 1, 7);
    add(RB(.6, .6, .5), M({ color: 0xb8b8b8, metalness: .9, roughness: .2 }), 12.3, 1.46, 2.2);
    add(RB(.3, 3, 6), oak, L / 2 - .15, 2.2, 4); for (let s = 0; s < 4; s++) add(RB(.3, .04, 5.6), goldM, L / 2 - .3, 1.2 + s * .6, 4, { cast: false });
    const mb = T.tex(T.canvas(512, 380, (g, w, h) => { g.fillStyle = '#10302a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d8bb82'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = '#e4c98f'; g.font = '600 44px Georgia'; g.textAlign = 'center'; g.fillText('AROMAKER COFFEE', w / 2, 72); g.font = '500 30px "Noto Sans TC"'; g.fillStyle = '#f6ead0'; ['伯爵茶拿鐵  £4.8', '玫瑰白巧克力  £5.2', '英式早餐茶  £3.9', '司康佐果醬  £4.2'].forEach((t, i) => g.fillText(t, w / 2, 140 + i * 56)); }));
    add(new THREE.PlaneGeometry(2.4, 1.8), M({ map: mb, emissive: 0xffffff, emissiveMap: mb, emissiveIntensity: .5 }), L / 2 - .32, 5.2, 4, { ry: -PI / 2, cast: false });
    for (let i = 0; i < 4; i++) { const z = 1.8 + i * 1.5; add(new THREE.CylinderGeometry(.22, .22, .06, 16), M({ color: 0x5a1a1e, roughness: .6 }), 11.1, .78, z); add(new THREE.CylinderGeometry(.03, .03, .76, 8), goldM, 11.1, .38, z); O.circles.push({ x: 11.1, z, r: .25 }); }
    O.spots.cafe = new THREE.Vector3(10.6, 0, 4); O.barista = [12.9, 4, -PI / 2];
  }
  /* perfume vitrines along the approach + directory board */
  { const bottle = new THREE.MeshPhysicalMaterial({ color: 0xf2d39a, transmission: .6, roughness: .05, thickness: .3 });
    for (const [x, z] of [[-5.5, 8.5], [5.5, 8.5], [-5.5, -.5], [5.5, -.5]]) { add(RB(1, 1, 1), M({ color: 0x0f2722, roughness: .3 }), x, .5, z); add(RB(1.02, .9, 1.02), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .15, roughness: 0, depthWrite: false }), x, 1.45, z, { cast: false }); add(RB(.26, .36, .16), bottle, x, 1.2, z, { cast: false }); add(RB(.1, .1, .1), goldM, x, 1.43, z, { cast: false }); O.circles.push({ x, z, r: .8 }); }
    const dir = T.tex(T.canvas(640, 900, (g, w, h) => { g.fillStyle = '#0d241f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d8bb82'; g.lineWidth = 8; g.strokeRect(14, 14, w - 28, h - 28); g.fillStyle = '#e4c98f'; g.font = '600 54px Georgia'; g.textAlign = 'center'; g.fillText('DIRECTORY', w / 2, 96); g.font = '600 40px "Noto Sans TC"'; g.fillText('樓層指引', w / 2, 150);
      const rows = [['12F', '頂樓露台 · 品牌會所（籌備中）'], ['8F', 'AI 總部辦公樓層'], ['', '策略幕僚層 · 執行層 · AI 中樞'], ['', '董事長室 · 會議室 · 香氛實驗室'], ['1F', '大廳 · 接待處 · 安檢閘門'], ['', 'AROMAKER Coffee · 貴賓休息區']];
      rows.forEach(([f, t], i) => { g.textAlign = 'left'; g.fillStyle = '#e4c98f'; g.font = '700 50px Georgia'; if (f) g.fillText(f, 50, 260 + i * 100); g.fillStyle = '#f6ead0'; g.font = '500 32px "Noto Sans TC"'; g.fillText(t, 170, 258 + i * 100); });
      g.fillStyle = 'rgba(216,187,130,.8)'; g.font = '500 28px "Noto Sans TC"'; g.textAlign = 'center'; g.fillText('訪客請先至接待處登記 → 刷證通過閘門 → 搭乘電梯', w / 2, 860); }));
    add(RB(1.5, 2.2, .1), M({ color: 0x0b0b0b, metalness: .5 }), 4.2, 1.6, 10.6); add(new THREE.PlaneGeometry(1.4, 1.97), M({ map: dir, emissive: 0xffffff, emissiveMap: dir, emissiveIntensity: .55 }), 4.2, 1.6, 10.66, { cast: false });
    add(RB(.1, .5, .1), goldM, 4.2, .25, 10.6); O.circles.push({ x: 4.2, z: 10.6, r: .6 }); O.spots.directory = new THREE.Vector3(4.2, 0, 11.6);
  }
  /* columns, plants, flags, chandeliers */
  for (const [x, z] of [[-8, -8], [8, -8], [-8, 9], [8, 9]]) { add(new THREE.CylinderGeometry(.42, .46, H, 24), M({ color: 0xf3ece0, roughness: .5 }), x, H / 2, z); add(RB(1.1, .3, 1.1), goldM, x, H - .15, z, { cast: false }); add(RB(1.1, .3, 1.1), stone, x, .15, z); O.circles.push({ x, z, r: .62 }); }
  for (const [x, z] of [[-13.8, -11.8], [13.8, -11.8], [-13.8, 11.6], [13.8, 11.6], [-9.5, -6], [9.5, -6]]) { addPlant(scene, x, z, { h: 1.9, seed: Math.abs(Math.round(x * 5 + z * 3)) + 2, potR: .38, potH: .75 }); O.circles.push({ x, z, r: .6 }); }
  { const ft = flagBanner(); const fm = M({ map: ft, side: THREE.DoubleSide, roughness: .8 }); for (const x of [-11, 11]) add(new THREE.PlaneGeometry(1.4, 2.8), fm, x, 5.4, -D / 2 + .1, { cast: false }); }
  for (const z of [-7, 1, 9]) chandelier(scene, 0, 5.3, z, z === 1 ? 1.6 : 1.2, goldM);
  floralTable(scene, 0, 6.5, goldM); O.circles.push({ x: 0, z: 6.5, r: 1.25 });
  // book-matched marble cladding around the lift bank + gilded coffer trims
  { const mm = new THREE.MeshPhysicalMaterial({ map: T.tex(T.marble(), { rep: [3, 1] }), roughness: .1, clearcoat: 1 }); add(new THREE.PlaneGeometry(18, 5.1), mm, 0, 2.55, -D / 2 + .02, { cast: false });
    for (const x of [-8.6, -4, 0, 4, 8.6]) add(RB(.12, 5.1, .06, .02), goldM, x, 2.55, -D / 2 + .05, { cast: false }); }
  { const tr = []; const o = new THREE.Object3D(); for (let x = -L / 2 + 5; x < L / 2; x += 5) for (const s of [-1, 1]) { o.position.set(x + s * .16, H - .5, 0); o.updateMatrix(); tr.push(o.matrix.clone()); }
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(.03, .03, D), goldM, tr.length); tr.forEach((m, i) => im.setMatrixAt(i, m)); scene.add(im); }
  [[L / 2 - .05, -6, -PI / 2, 2], [L / 2 - .05, 10.5, -PI / 2, 3]].forEach(([x, z, ry, sd]) => { add(new THREE.PlaneGeometry(2.4, 1.72), M({ map: oilPainting(sd), roughness: .6 }), x, 3.9, z, { ry, cast: false }); add(frameGeo(2.4, 1.72, .12), goldM, x - .02, 3.9, z, { ry, cast: false }); });
  scene.add(new THREE.HemisphereLight(0xfff6e6, 0x3a3024, .55));
  const dl = new THREE.DirectionalLight(0xffe6cc, .9); dl.position.set(6, 16, 14); dl.castShadow = true; dl.shadow.mapSize.set(2048, 2048); Object.assign(dl.shadow.camera, { left: -17, right: 17, top: 15, bottom: -15, near: 1, far: 50 }); dl.shadow.bias = -.0005; dl.shadow.normalBias = .03; scene.add(dl); O.sun = dl;

  O.spots.exit = new THREE.Vector3(0, 0, D / 2 - 2.2); O.exitZ = D / 2 - 1.2; O.camZ = D / 2 - 1;
  O.spawn = new THREE.Vector3(0, 0, D / 2 - 3.4);
  O.liftSpawn = new THREE.Vector3(-2, 0, -D / 2 + 2.6);
  // circulation waypoints: entrance → reception → gates → lifts, plus lounge and café
  O.way = { door: new THREE.Vector2(0, D / 2 - 2.6), recep: new THREE.Vector2(0, 4.2), pre: new THREE.Vector2(0, gz + 2.2), post: new THREE.Vector2(0, gz - 2), lift: new THREE.Vector2(0, -D / 2 + 1.8), cafe: new THREE.Vector2(10.4, 4), lounge: new THREE.Vector2(-9, 4), dir: new THREE.Vector2(4.2, 11.6) };
  O.lanes = lanes;
  O.bounds = (x, z) => [Math.max(-L / 2 + .45, Math.min(L / 2 - .45, x)), Math.max(-D / 2 + .5, Math.min(D / 2 - .5, z))];
  O.L = L; O.D = D; O.H = H; O.name = 'AROMAKER 總部大樓 1F';
  O.batch = mergeStatic(scene);
  return O;
}
