import * as THREE from 'three';
import { bloomGeo } from './realism.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import * as T from './tex.js';
const PI = Math.PI;
let rectInit = false;
export function rectLight(scene, color, intensity, w, h, x, y, z, lookY = 0) {
  if (!rectInit) { RectAreaLightUniformsLib.init(); rectInit = true; }
  const l = new THREE.RectAreaLight(color, intensity, w, h); l.position.set(x, y, z); l.lookAt(x, lookY, z + .0001); scene.add(l); return l;
}
// rounded box: softened edges read far more "real" than razor-sharp boxes
export function RB(w, h, d, r) {
  const m = Math.min(w, h, d); const rad = r ?? Math.min(.035, m * .22);
  if (rad < .004) return new THREE.BoxGeometry(w, h, d);
  return new RoundedBoxGeometry(w, h, d, 2, rad);
}
const nI = (g) => (g.index ? g.toNonIndexed() : g);
const clean = (g) => { g = nI(g); for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n); if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
export const mergeAll = (list) => mergeGeometries(list.map(clean));

/* procedural PBR helpers */
export function noiseNormal(rep = 4, k = 1.2, size = 256, density = 1600) {
  const c = T.canvas(size, size, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let i = 0; i < density; i++) { const v = 100 + Math.random() * 56; g.fillStyle = `rgb(${v},${v},${v})`; g.globalAlpha = .35; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, Math.random() * 2.2 + .4, 0, 7); g.fill(); } g.globalAlpha = 1; });
  const t = T.tex(T.heightToNormal(c, k), { srgb: false, rep: [rep, rep] }); return t;
}
export function woodGrain(base = '#6b4a31', rep = [1, 1]) {
  return T.tex(T.canvas(512, 512, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < 220; i++) { const y = Math.random() * h; g.strokeStyle = `rgba(${Math.random() < .5 ? '30,15,5' : '255,220,170'},${.05 + Math.random() * .08})`; g.lineWidth = .6 + Math.random() * 2.2; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * .02 + i) * 3 + Math.sin(x * .005 + i * 3) * 6); g.stroke(); } }), { rep });
}
export function fabric(base = '#1d4a3e') {
  return T.tex(T.canvas(256, 256, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 2) { g.fillStyle = `rgba(255,255,255,${y % 4 ? .025 : .05})`; g.fillRect(0, y, w, 1); } for (let x = 0; x < w; x += 2) { g.fillStyle = 'rgba(0,0,0,.04)'; g.fillRect(x, 0, 1, h); } }), { rep: [3, 3] });
}

/* fiddle-leaf / rubber plant: stems + many glossy leaves (instanced per scene by caller via geometry merge) */
export function plantGeometry(seed = 1, h = 1.5) {
  let s = seed * 9301 + 49297; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const leaf = new THREE.PlaneGeometry(.16, .3, 1, 3); const lp = leaf.attributes.position;
  for (let i = 0; i < lp.count; i++) { const y = lp.getY(i) + .15, x = lp.getX(i); lp.setX(i, x * Math.sin(Math.min(1, y / .3) * PI) * 1.25); lp.setZ(i, -Math.abs(x) * .35 + y * y * .5); lp.setY(i, y); }
  leaf.computeVertexNormals();
  const leaves = [], stems = [];
  const n = 3 + Math.floor(rnd() * 2);
  for (let k = 0; k < n; k++) {
    const a = k / n * PI * 2 + rnd(), lean = .12 + rnd() * .15, sh = h * (.6 + rnd() * .4);
    const top = new THREE.Vector3(Math.sin(a) * lean * sh, sh, Math.cos(a) * lean * sh);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().normalize()); stems.push(new THREE.CylinderGeometry(.012, .018, top.length(), 5).translate(0, top.length() / 2, 0).applyQuaternion(q));
    const cnt = 7 + Math.floor(rnd() * 5);
    for (let j = 0; j < cnt; j++) {
      const t = .35 + j / cnt * .65, p = top.clone().multiplyScalar(t);
      const g = leaf.clone(); const sc = .9 + rnd() * .7;
      g.scale(sc, sc, sc); g.rotateX(-.5 - rnd() * .6); g.rotateY(rnd() * PI * 2); g.translate(p.x, p.y, p.z); leaves.push(g);
    }
  }
  return { leaves: mergeAll(leaves), stems: mergeAll(stems.length ? stems : [new THREE.CylinderGeometry(.01, .01, .1)]) };
}
const PL = { leaf: null, stem: null, pot: null };
export function addPlant(scene, x, z, { h = 1.5, pot = 0x1a1d22, potH = .62, potR = .32, seed = 1, rot = 0 } = {}) {
  PL.leaf ??= new THREE.MeshPhysicalMaterial({ color: 0x2f5a2a, roughness: .45, clearcoat: .4, side: THREE.DoubleSide });
  PL.stem ??= new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: .8 });
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
  const pm = new THREE.MeshPhysicalMaterial({ color: pot, roughness: .25, clearcoat: .6, metalness: .1 });
  const potG = new THREE.LatheGeometry([[0, 0], [potR * .78, 0], [potR * .82, .04], [potR, potH * .9], [potR * 1.04, potH], [potR * .92, potH], [0, potH * .92]].map(([a, b]) => new THREE.Vector2(a, b)), 28);
  const pm1 = new THREE.Mesh(potG, pm); pm1.castShadow = pm1.receiveShadow = true; g.add(pm1);
  const soil = new THREE.Mesh(new THREE.CircleGeometry(potR * .92, 20).rotateX(-PI / 2).translate(0, potH * .9, 0), new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 1 })); g.add(soil);
  const pg = plantGeometry(seed, h);
  const lv = new THREE.Mesh(pg.leaves, PL.leaf); lv.position.y = potH * .88; lv.castShadow = true; g.add(lv);
  const st = new THREE.Mesh(pg.stems, PL.stem); st.position.y = potH * .88; g.add(st);
  return g;
}
/* office task chair: 5-star base, casters, gas lift, upholstered seat + curved back */
export function taskChairGeometry() {
  const parts = [];
  for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; parts.push(RB(.3, .04, .05, .015).translate(.15, .09, 0).rotateY(a)); parts.push(new THREE.SphereGeometry(.03, 8, 6).translate(Math.cos(a) * .3, .03, -Math.sin(a) * .3)); }
  parts.push(new THREE.CylinderGeometry(.025, .03, .34, 10).translate(0, .27, 0));
  parts.push(RB(.5, .08, .48, .035).translate(0, .47, 0));
  const back = new THREE.CylinderGeometry(.42, .42, .5, 18, 1, true, -.55, 1.1); back.scale(1, 1, .5); back.translate(0, .82, .3);
  const bp = back.attributes.position; for (let i = 0; i < bp.count; i++) bp.setZ(i, bp.getZ(i) - .21); back.computeVertexNormals();
  parts.push(back);
  parts.push(RB(.04, .3, .04, .012).translate(0, .62, .26));
  for (const s of [-1, 1]) parts.push(RB(.05, .03, .26, .012).translate(s * .27, .66, .02), RB(.03, .17, .03, .01).translate(s * .27, .56, .08));
  return mergeAll(parts);
}
/* chesterfield-style sofa (rounded arms, seat cushions, tufted back) */
export function sofaGroup(mat, w = 2.6, footMat) {
  const g = new THREE.Group();
  const add = (geo, m = mat) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  add(RB(w, .34, .9, .06).translate(0, .26, 0));
  add(RB(w, .62, .24, .1).translate(0, .62, -.34));
  for (const s of [-1, 1]) add(RB(.24, .6, .92, .1).translate(s * (w / 2 - .02), .46, 0));
  const n = Math.max(2, Math.round(w / .9));
  for (let i = 0; i < n; i++) add(RB((w - .5) / n - .03, .14, .7, .06).translate(-w / 2 + .25 + (i + .5) * (w - .5) / n, .49, .06));
  for (const s of [-1, 1]) for (const z of [-.36, .36]) add(new THREE.CylinderGeometry(.03, .025, .1, 8).translate(s * (w / 2 - .1), .05, z), footMat || mat);
  // tufting buttons
  const btn = []; for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) btn.push(new THREE.SphereGeometry(.018, 6, 4).translate(-w / 2 + .3 + i * (w - .6) / 8, .52 + j * .18, -.21));
  add(mergeAll(btn));
  return g;
}
/* brass wall sconce with a glowing linen shade */
export function sconce(scene, x, y, z, ry, gold, night) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
  const shade = new THREE.MeshStandardMaterial({ color: 0xfff1d8, emissive: 0xffd9a0, emissiveIntensity: 1.3, roughness: .7, side: THREE.DoubleSide });
  const a = new THREE.Mesh(RB(.1, .18, .04, .01), gold); a.position.z = .02; g.add(a);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .18, 8).rotateX(PI / 2), gold); arm.position.set(0, 0, .1); g.add(arm);
  const s = new THREE.Mesh(new THREE.CylinderGeometry(.07, .1, .16, 20, 1, true), shade); s.position.set(0, .06, .2); g.add(s);
  if (night) night.push(shade);
  return g;
}
/* recessed ceiling downlights (instanced discs) */
export function downlights(scene, pts, y) {
  const im = new THREE.InstancedMesh(new THREE.CircleGeometry(.09, 18).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff3dc }), pts.length);
  const rim = new THREE.InstancedMesh(new THREE.RingGeometry(.09, .12, 18).rotateX(PI / 2), new THREE.MeshStandardMaterial({ color: 0xd8d4cc, metalness: .6, roughness: .3 }), pts.length);
  const o = new THREE.Object3D(); pts.forEach(([x, z], i) => { o.position.set(x, y - .005, z); o.updateMatrix(); im.setMatrixAt(i, o.matrix); rim.setMatrixAt(i, o.matrix); });
  scene.add(im, rim);
}
/* bake an environment map from the room itself (reflections of its own lights, walls and windows) */
export function bakeRoomEnv(renderer, scene, cx = 0, cy = 2.2, cz = 0, intensity = .85) {
  const pm = new THREE.PMREMGenerator(renderer);
  const prevEnv = scene.environment; scene.position.set(-cx, -cy, -cz); scene.updateMatrixWorld(true);
  const rt = pm.fromScene(scene, .02, .1, 200);
  scene.position.set(0, 0, 0); scene.updateMatrixWorld(true);
  scene.environment = rt.texture; scene.environmentIntensity = intensity; pm.dispose();
  return prevEnv;
}

/* hand-knotted style rug */
export function persianRug(base = '#6b1420', border = '#0f2a3a', accent = '#d8b26a') {
  return T.tex(T.canvas(1024, 700, (g, w, h) => {
    g.fillStyle = border; g.fillRect(0, 0, w, h); g.fillStyle = base; g.fillRect(60, 60, w - 120, h - 120);
    g.strokeStyle = accent; g.lineWidth = 6; g.strokeRect(40, 40, w - 80, h - 80); g.lineWidth = 3; g.strokeRect(70, 70, w - 140, h - 140);
    for (let x = 50; x < w - 40; x += 34) { g.fillStyle = accent; g.beginPath(); g.moveTo(x, 50); g.lineTo(x + 10, 60); g.lineTo(x, 70); g.lineTo(x - 10, 60); g.fill(); g.beginPath(); g.moveTo(x, h - 50); g.lineTo(x + 10, h - 60); g.lineTo(x, h - 70); g.lineTo(x - 10, h - 60); g.fill(); }
    g.save(); g.translate(w / 2, h / 2);
    for (let r = 230; r > 20; r -= 26) { g.fillStyle = r % 52 ? accent : '#f2e6cc'; g.globalAlpha = .55; g.beginPath(); for (let i = 0; i <= 16; i++) { const a = i / 16 * PI * 2, rr = r * (i % 2 ? .72 : 1); g.lineTo(Math.cos(a) * rr * 1.5, Math.sin(a) * rr); } g.fill(); }
    g.globalAlpha = 1; g.restore();
    for (const [cx, cy] of [[160, 150], [w - 160, 150], [160, h - 150], [w - 160, h - 150]]) { g.fillStyle = accent; g.globalAlpha = .6; g.beginPath(); g.arc(cx, cy, 50, 0, 7); g.fill(); g.globalAlpha = 1; g.fillStyle = border; g.beginPath(); g.arc(cx, cy, 24, 0, 7); g.fill(); }
    const id = g.getImageData(0, 0, w, h); for (let i = 0; i < id.data.length; i += 4) { const n = (Math.random() - .5) * 22; id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n; } g.putImageData(id, 0, 0);
  }));
}
/* tiered crystal chandelier */
export function chandelier(scene, x, y, z, r, gold) {
  const crys = [], o = new THREE.Object3D(), g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
  const tiers = [[r, 0], [r * .72, .32], [r * .45, .62], [r * .2, .9]];
  for (const [tr, ty] of tiers) { const ring = new THREE.Mesh(new THREE.TorusGeometry(tr, .03, 8, 48).rotateX(PI / 2), gold); ring.position.y = ty; g.add(ring);
    const n = Math.max(8, Math.round(tr * 26)); for (let k = 0; k < n; k++) { const a = k / n * PI * 2; for (let d = 0; d < 3; d++) { o.position.set(x + Math.cos(a) * tr, y + ty - .14 - d * .11, z + Math.sin(a) * tr); o.scale.setScalar(1 - d * .2); o.updateMatrix(); crys.push(o.matrix.clone()); } }
    for (let k = 0; k < Math.max(6, Math.round(tr * 10)); k++) { const a = k / Math.max(6, Math.round(tr * 10)) * PI * 2; const c = new THREE.Mesh(new THREE.CylinderGeometry(.025, .03, .14, 8), new THREE.MeshStandardMaterial({ color: 0xfff6e6, emissive: 0xffd9a0, emissiveIntensity: 2.2 })); c.position.set(Math.cos(a) * tr, ty + .09, Math.sin(a) * tr); g.add(c); } }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, 1.4, 6), gold); stem.position.y = 1.5; g.add(stem);
  const im = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.045).scale(1, 2.2, 1), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0, transmission: .3, emissive: 0xfff0d0, emissiveIntensity: .9 }), crys.length);
  crys.forEach((m, i) => im.setMatrixAt(i, m)); scene.add(im);
  const p = new THREE.PointLight(0xffd8a8, 10, 14, 2); p.position.set(x, y + .2, z); scene.add(p);
  return g;
}
/* grand floral centrepiece on a round marble table */
export function floralTable(scene, x, z, gold) {
  const marble = new THREE.MeshPhysicalMaterial({ map: T.tex(T.marble()), roughness: .12, clearcoat: 1 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, .08, 48), marble); top.position.set(x, .82, z); top.castShadow = top.receiveShadow = true; scene.add(top);
  const ped = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [.55, 0], [.55, .06], [.2, .2], [.14, .5], [.24, .7], [.4, .78], [0, .78]].map(([a, b]) => new THREE.Vector2(a, b)), 32), gold); ped.position.set(x, 0, z); ped.castShadow = true; scene.add(ped);
  const vase = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [.18, 0], [.26, .2], [.2, .45], [.16, .55], [.22, .62], [0, .6]].map(([a, b]) => new THREE.Vector2(a, b)), 28), new THREE.MeshPhysicalMaterial({ color: 0xf4efe6, roughness: .1, clearcoat: 1 })); vase.position.set(x, .86, z); scene.add(vase);
  const fl = [], cl = [], lv = [], o = new THREE.Object3D(); let s = 7; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 220; i++) { const a = rnd() * PI * 2, el = rnd() * PI * .48, r = .55 + rnd() * .35; o.position.set(x + Math.cos(a) * Math.cos(el) * r, 1.55 + Math.sin(el) * r * .9 - .2, z + Math.sin(a) * Math.cos(el) * r); o.scale.setScalar(.7 + rnd() * .6); o.rotation.set(rnd() * 3, rnd() * 3, 0); o.updateMatrix(); if (i % 3) { fl.push(o.matrix.clone()); cl.push(new THREE.Color().setHSL([.78, .8, .0, .92][i % 4] + rnd() * .02, i % 4 === 2 ? 0 : .45, i % 4 === 2 ? .96 : .72)); } else lv.push(o.matrix.clone()); }
  const fi = new THREE.InstancedMesh(bloomGeo(.085), new THREE.MeshStandardMaterial({ roughness: .62, side: THREE.DoubleSide }), fl.length); fl.forEach((m, i) => { fi.setMatrixAt(i, m); fi.setColorAt(i, cl[i]); }); scene.add(fi);
  const li = new THREE.InstancedMesh(new THREE.PlaneGeometry(.08, .2), new THREE.MeshStandardMaterial({ color: 0x3e6a32, side: THREE.DoubleSide, roughness: .6 }), lv.length); lv.forEach((m, i) => li.setMatrixAt(i, m)); scene.add(li);
}
/* framed oil painting (procedural landscape) */
export function oilPainting(seed = 1) {
  return T.tex(T.canvas(640, 460, (g, w, h) => { let s = seed * 77; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    const sk = g.createLinearGradient(0, 0, 0, h * .6); sk.addColorStop(0, ['#6c7fb3', '#c9a77a', '#8a9cc0'][seed % 3]); sk.addColorStop(1, ['#e7c9a3', '#f2dfba', '#d8c3c9'][seed % 3]); g.fillStyle = sk; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) { g.fillStyle = `rgba(${60 + i * 20},${80 + i * 18},${60 + i * 10},.9)`; g.beginPath(); g.moveTo(0, h * (.5 + i * .1)); for (let x = 0; x <= w; x += 20) g.lineTo(x, h * (.5 + i * .1) - Math.sin(x * .01 + i + seed) * 30 - rnd() * 8); g.lineTo(w, h); g.lineTo(0, h); g.fill(); }
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${rnd() * 255 | 0},${rnd() * 255 | 0},${rnd() * 200 | 0},.05)`; g.fillRect(rnd() * w, rnd() * h, 6, 3); }
    g.fillStyle = 'rgba(40,30,20,.85)'; g.fillRect(w * .62, h * .38, 8, h * .3); g.beginPath(); g.arc(w * .62 + 4, h * .36, 46, 0, 7); g.fillStyle = 'rgba(50,70,40,.9)'; g.fill(); }));
}
export function frameGeo(w, h, t = .1) { return mergeAll([RB(w + t * 2, t, .08).translate(0, h / 2 + t / 2, 0), RB(w + t * 2, t, .08).translate(0, -h / 2 - t / 2, 0), RB(t, h, .08).translate(-w / 2 - t / 2, 0, 0), RB(t, h, .08).translate(w / 2 + t / 2, 0, 0)]); }
