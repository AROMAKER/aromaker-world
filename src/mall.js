import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import * as T from './tex.js';
import { mergeStatic } from './batch.js';
import { mergeAll, RB, rectLight } from './deco.js';
import * as K from './mallkit.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
const PI = Math.PI;

/* AROMAKER LONDON — a sky-high luxury atrium over the Thames (built from the five concept images):
   ① Couture salon ② Haute Joaillerie & watches ③ Atelier with virtual-fitting mirror ④ the grand atrium ⑤ Parfum bar */
export const STORES = [];
const BOUT = [
  ['Bond Street Leather', '皮件 · 手袋', 'bag', '#3b2518'], ['Savile Tailoring', '男裝訂製', 'suit', '#1a2430'], ['Soho Beauty', '保養 · 彩妝', 'beauty', '#6b1d27'],
  ['Covent Garden Flowers', '花藝 · 花束', 'flower', '#1f4a3c'], ['Piccadilly Tea House', '英式茶葉 · 茶具', 'tea', '#10302a'], ['Belgravia Pâtisserie', '甜點 · 下午茶', 'cake', '#5a2a35'],
  ['Oxford Shoemakers', '手工皮鞋', 'shoe', '#2c1e16'], ['Mayfair Milliner', '帽飾', 'hat', '#2a2440'], ['Kensington Home', '香氛蠟燭 · 寢具', 'home', '#3a3226'], ['Greenwich Watches', '經典腕錶', 'watch', '#141414'],
];
const FLAG = {
  couture: { name: 'AROMAKER Couture', sub: '高級訂製禮服', kind: 'couture', s: -1, za: -36, zb: -20, sky: .52, col: '#2a2420' },
  jewel: { name: 'AROMAKER Haute Joaillerie', sub: '頂級珠寶 · 腕錶', kind: 'jewel', s: 1, za: -36, zb: -20, sky: .05, col: '#161c3a' },
  atelier: { name: 'AROMAKER Atelier', sub: '禮服試衣沙龍 · 智慧魔鏡', kind: 'atelier', s: 1, za: 20, zb: 36, sky: .3, span: .62, col: '#3a2e3a' },
  parfum: { name: 'AROMAKER Parfumerie', sub: '倫敦系列香水 · 調香吧', kind: 'perfume', s: -1, za: 20, zb: 36, sky: .7, span: .62, col: '#0b0b0e' },
};

export function buildMall(renderer, goldM) {
  const scene = new THREE.Scene();
  scene.background = T.tex(T.canvas(16, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1c2160'); gr.addColorStop(.55, '#5c4f9e'); gr.addColorStop(1, '#d99ab4'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }));
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .55;
  const O = { scene, colliders: [], circles: [], spots: {}, anim: [], shops: [], nav: [], clerks: [], seats: [], esc: [], gal: {}, galRail: [] };
  const M = (o) => new THREE.MeshStandardMaterial(o), PM = (o) => new THREE.MeshPhysicalMaterial(o);
  const add = (g, m, x, y, z, { cast = true, recv = true, ry = 0, rx = 0 } = {}) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); o.castShadow = cast; o.receiveShadow = recv; scene.add(o); return o; };
  const box = (x0, x1, z0, z1, y1 = 6) => O.colliders.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y1 });
  const circ = (x, z, r) => O.circles.push({ x, z, r });
  const tmp = new THREE.Object3D();
  const mtx = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => { tmp.position.set(x, y, z); tmp.rotation.set(rx, ry, rz); tmp.scale.set(sx, sy, sz); tmp.updateMatrix(); return tmp.matrix.clone(); };
  const inst = (geo, mat, list, { cast = true, colors = null } = {}) => { if (!list.length) return; const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((m, i) => { im.setMatrixAt(i, m); if (colors) im.setColorAt(i, colors[i]); }); im.castShadow = cast; im.receiveShadow = true; scene.add(im); return im; };
  const faceTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

  /* ---------- dimensions ---------- */
  const W2 = 11, SD = 5.4, SDF = 11, XF = W2 + SDF, D = 84, LV = [5.6, 11.2, 16.8], ROOF = 23, VX = 6.2, ZH = 30.2, ZN = -36;
  /* ---------- materials (white gloss, champagne gold, LED, black glass) ---------- */
  const marbleT = T.tex(T.marble(), { rep: [XF * 2 / 5, D / 5] });
  const floorM = PM({ map: marbleT, color: 0xf6f2ec, roughness: .12, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.1 });
  const marbleTop = PM({ map: marbleT, color: 0xffffff, roughness: .12, clearcoat: 1, clearcoatRoughness: .05 });
  const white = PM({ color: 0xf6f3ee, roughness: .26, clearcoat: 1, clearcoatRoughness: .1, envMapIntensity: 1.1 });
  const matte = M({ color: 0xf1ede6, roughness: .75 });
  const led = M({ color: 0x1a1206, emissive: 0xffcf8a, emissiveIntensity: 3.4 });
  const ledW = M({ color: 0x1a1a1a, emissive: 0xfff1dc, emissiveIntensity: 2.4 });
  const blackG = PM({ color: 0x09090d, roughness: .1, metalness: .35, clearcoat: 1, clearcoatRoughness: .05 });
  const glass = PM({ color: 0xffffff, transparent: true, opacity: .1, roughness: .02, depthWrite: false, envMapIntensity: 2.2, side: THREE.DoubleSide });
  const champ = M({ color: 0xdcc59a, metalness: 1, roughness: .26 });
  const steel = M({ color: 0xd8dbdf, metalness: 1, roughness: .16 });
  const velvet = PM({ color: 0x4a2868, roughness: .92, sheen: 1, sheenColor: 0xc9a6ea, sheenRoughness: .45 });
  const navy = PM({ color: 0x141a38, roughness: .88, sheen: .7, sheenColor: 0x5466a8, sheenRoughness: .5 });
  const ivoryF = PM({ color: 0xe9dcc6, roughness: .95, sheen: 1, sheenColor: 0xffffff, sheenRoughness: .6 });
  const boucle = PM({ color: 0xd3cbc0, roughness: 1, sheen: 1, sheenColor: 0xffffff, sheenRoughness: .8 });
  const gownM = PM({ roughness: .38, metalness: .06, sheen: 1, sheenRoughness: .28, sheenColor: 0xffffff, side: THREE.DoubleSide, envMapIntensity: 1.2 });
  const wisM = M({ vertexColors: true, roughness: .7, emissive: 0x2a1048, emissiveIntensity: .35 });
  const orchM = M({ vertexColors: true, roughness: .6, emissive: 0x302830, emissiveIntensity: .3 });
  const botM = PM({ roughness: .05, transmission: .55, thickness: .3, ior: 1.5, envMapIntensity: 1.6 });
  const skyM = new THREE.MeshBasicMaterial({ map: K.skyTex(), fog: false });
  const sign = (txt, sub, w = 2048, h = 256, fs = 120) => T.tex(T.sign(txt, { sub, w, h, bg: '#0a0a0d', fg: '#d9b878', border: false, font: `500 ${fs}px "Cormorant Garamond",Georgia,serif` }));
  const logoT = T.tex(K.logoCanvas()), logoClearT = T.tex(K.logoCanvas(null, '#e3c48a'));
  const logoM = M({ map: logoT, emissive: 0xffffff, emissiveMap: logoT, emissiveIntensity: .55, roughness: .3 });
  // instanced pools
  const P = { gown: [], gownC: [], gownS: [], gownSC: [], flute: [], hang: [], hangC: [], wis: [], wisS: [], orch: [], bot: [], botC: [], cap: [], watch: [], ring: [], gift: [], giftB: [], dot: [] };
  // the five concept images, shown as campaign screens and salon posters
  const CAMP = [1, 2, 3, 4, 5].map((i) => { const t = new THREE.TextureLoader().load(`sprites/aromaker_${i}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
  const screens = [];
  // the 90-second world film, playing on portrait screens in the atrium
  const vid = document.createElement('video'); vid.src = 'world.mp4'; vid.muted = true; vid.loop = true; vid.playsInline = true; vid.setAttribute('playsinline', ''); vid.setAttribute('webkit-playsinline', ''); vid.preload = 'none'; O.video = vid;
  const vidT = new THREE.VideoTexture(vid); vidT.colorSpace = THREE.SRGBColorSpace;
  const posterT = new THREE.TextureLoader().load('sprites/world_poster.webp'); posterT.colorSpace = THREE.SRGBColorSpace;
  const filmM = M({ color: 0x000000, emissive: 0xffffff, emissiveMap: posterT, emissiveIntensity: .95, roughness: .35 });
  vid.addEventListener('playing', () => { filmM.emissiveMap = vidT; filmM.needsUpdate = true; });
  const screen = (x, y, z, ry, w, idx, { both = false, cycle = false, frame = true, aspect = 1.512 } = {}) => {
    const h = w / aspect, g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
    const m = idx === 'film' ? filmM : M({ color: 0x000000, emissive: 0xffffff, emissiveMap: CAMP[idx], emissiveIntensity: .92, roughness: .35 });
    for (const sd of both ? [1, -1] : [1]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); pl.position.z = sd * .07; pl.rotation.y = sd > 0 ? 0 : PI; g.add(pl); }
    if (frame) { const b = new THREE.Mesh(RB(w + .16, h + .16, both ? .12 : .06), blackG); b.position.z = both ? 0 : -.04; g.add(b);
      const fr = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-w / 2 - .1, -h / 2 - .1, 0), V(w / 2 + .1, -h / 2 - .1, 0), V(w / 2 + .1, h / 2 + .1, 0), V(-w / 2 - .1, h / 2 + .1, 0)], true, 'catmullrom', 0), 40, .025, 4, true), goldM); g.add(fr); }
    if (both) for (const cx of [-w * .35, w * .35]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 22.9 - y - h / 2, 4), goldM); c.position.set(cx, h / 2 + (22.9 - y - h / 2) / 2, 0); g.add(c); }
    if (cycle) screens.push({ m, i: idx });
    return g; };
  // soft LED reflections on the polished floor (additive glow decals)
  const glowT = T.tex(T.canvas(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }));
  const GLOW = [], GLOWC = [];
  const glow = (x, z, sx, sz, col = 0xffcf8a, k = 1, ry = 0) => { GLOW.push(mtx(x, .012, z, ry, sx, 1, sz)); GLOWC.push(new THREE.Color(col).multiplyScalar(k)); };
  const GC = ['#efe3c9', '#e6cfa2', '#f4efe6', '#d9b97e', '#e8cdd6', '#c8a8da', '#8a5aa6', '#d7c2a4', '#b9a07a', '#f1e6d8', '#6c4a8c', '#a07fc0'];

  /* ---------- floor ---------- */
  add(new THREE.PlaneGeometry(XF * 2, D).rotateX(-PI / 2), floorM, 0, 0, 0, { cast: false });
  for (const [r, w] of [[2.75, .06], [3.6, .05], [5.4, .08], [5.6, .03]]) add(new THREE.RingGeometry(r - w, r, 96).rotateX(-PI / 2), r > 5 ? goldM : led, 0, .006, 12, { cast: false });
  const stad = K.stadium(VX, ZH, 18);
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stad.map((p) => new THREE.Vector3(p.x * 1.06, .004, p.y * 1.02)), true), 120, .035, 3, true), goldM, 0, 0, 0, { cast: false });

  /* ---------- gallery levels: white slabs around a stadium void, glass balustrades, LED edges, upper shopfronts ---------- */
  const dens = (pts, step = .8) => { const out = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(a.distanceTo(b) / step)); for (let k = 0; k < n; k++) out.push(a.clone().lerp(b, k / n)); } return out; };
  const sd = dens(stad);
  const BR = { 5.6: [-15, -11], 11.2: [-1, 3] };
  const strip = (segs, y0, h, mat) => { const pos = []; for (const [a, b] of segs) pos.push(a.x, y0, a.y, b.x, y0, b.y, b.x, y0 + h, b.y, a.x, y0, a.y, b.x, y0 + h, b.y, a.x, y0 + h, a.y); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return add(g, mat, 0, 0, 0, { cast: false }); };
  const sfT = T.tex(K.storefrontStrip(), { rep: [(42 - ZN) / 34, 1] });
  const sfM = M({ map: sfT, emissive: 0xffffff, emissiveMap: sfT, emissiveIntensity: .5, roughness: .35 });
  for (const L of LV) {
    const sh = new THREE.Shape(); sh.moveTo(-W2, -ZN); sh.lineTo(W2, -ZN); sh.lineTo(W2, -42); sh.lineTo(-W2, -42); sh.lineTo(-W2, -ZN);
    sh.holes.push(new THREE.Path(stad.map((p) => new THREE.Vector2(p.x, -p.y)).reverse()));
    add(new THREE.ExtrudeGeometry(sh, { depth: .7, bevelEnabled: false, curveSegments: 14 }).rotateX(-PI / 2), white, 0, L - .7, 0);
    const br = BR[L];
    const segs = []; for (let i = 0; i < sd.length; i++) { const a = sd[i], b = sd[(i + 1) % sd.length]; const mz = (a.y + b.y) / 2; if (br && Math.abs((a.x + b.x) / 2) > VX - .2 && mz > br[0] - .1 && mz < br[1] + .1) continue; segs.push([a, b]); }
    strip(segs, L, 1.05, glass);
    const ring = new THREE.CatmullRomCurve3(sd.map((p) => new THREE.Vector3(p.x, 0, p.y)), true);
    add(new THREE.TubeGeometry(ring, 120, .045, 5, true), goldM, 0, L + 1.08, 0, { cast: false });
    add(new THREE.TubeGeometry(ring, 120, .03, 4, true), led, 0, L - .74, 0, { cast: false });
    add(new THREE.TubeGeometry(ring, 120, .02, 3, true), led, 0, L + .02, 0, { cast: false });
    // wisteria trailing over the balustrade
    for (let i = 0; i < sd.length; i += 6) { const p = sd[i]; const mz = p.y; if (br && Math.abs(p.x) > VX - .2 && mz > br[0] - .3 && mz < br[1] + .3) continue; const n = new THREE.Vector2(p.x, Math.abs(p.y) > ZH - VX ? p.y - Math.sign(p.y) * (ZH - VX) : 0).normalize(); P.wis.push(mtx(p.x - n.x * .18, L + 1.05, p.y - n.y * .18, Math.random() * 6, 1.1, 1.5, 1.1)); }
    // shopfront galleries on both long walls
    for (const s of [-1, 1]) {
      add(new THREE.PlaneGeometry(42 - ZN, 4.4), sfM, s * (W2 - .01), L + 2.2, (42 + ZN) / 2, { ry: s > 0 ? -PI / 2 : PI / 2, cast: false });
      add(new THREE.PlaneGeometry(42 - ZN, (L === 16.8 ? ROOF : L + 5.6) - (L + 4.4)), matte, s * (W2 - .005), (L + 4.4 + (L === 16.8 ? ROOF : L + 5.6)) / 2, (42 + ZN) / 2, { ry: s > 0 ? -PI / 2 : PI / 2, cast: false });
      add(RB(.08, .06, 42 - ZN), led, s * (W2 - .06), L + 4.42, (42 + ZN) / 2, { cast: false });
      O.gal[L] = O.gal[L] || []; for (let z = -34; z <= 40; z += 2) O.gal[L].push(new THREE.Vector3(s * 8.7, L, z));
      for (let k = 0; k < 6; k++) { const z = -22 + k * 9 + Math.random() * 2; if (br && z > br[0] - 1 && z < br[1] + 1) continue; O.galRail.push([s * (VX + .45), L, z, s > 0 ? -PI / 2 : PI / 2]); }
    }
  }
  // the two bridges across the void
  for (const L of [5.6, 11.2]) { const [z0, z1] = BR[L]; add(RB(VX * 2 + .2, .7, z1 - z0), white, 0, L - .35, (z0 + z1) / 2); for (const z of [z0, z1]) add(RB(VX * 2, .05, .05), led, 0, L - .72, z, { cast: false });
    const gl = []; const pushRail = (xa, xb, z) => { gl.push([new THREE.Vector2(xa, z), new THREE.Vector2(xb, z)]); add(RB(xb - xa, .07, .07), goldM, (xa + xb) / 2, L + 1.08, z, { cast: false }); };
    if (L === 5.6) { pushRail(-VX, VX, z0); pushRail(-VX, -4.35, z1); pushRail(-.3, .3, z1); pushRail(4.35, VX, z1); } else { pushRail(-VX, .3, z0); pushRail(4.35, VX, z0); pushRail(-VX, VX, z1); }
    strip(gl, L, 1.05, glass); }
  // ground ceiling under the galleries: downlights
  for (let z = -34; z <= 40; z += 3) for (const x of [-9.4, -7.6, 7.6, 9.4]) for (const L of [0, ...LV.slice(0, 2)]) P.dot.push(mtx(x, (L ? L + 5.6 : 5.6) - .71, z));
  // sculpted white columns at the void edge
  const colG = new THREE.LatheGeometry([[.3, 0], [.27, .5], [.25, 3.2], [.34, 4.1], [.62, 4.7], [1.05, 4.92], [0, 4.92]].map(([a, b]) => new THREE.Vector2(a, b)), 24);
  for (const z of [-24, 0, 24]) for (const s of [-1, 1]) for (const L of [0, 5.6, 11.2]) { add(colG, white, s * (VX + .75), L, z); if (!L) circ(s * (VX + .75), z, .45); }

  /* ---------- north: full-height glass over the Thames, AROMAKER monolith ---------- */
  add(new THREE.PlaneGeometry(W2 * 2, ROOF), glass, 0, ROOF / 2, -42, { cast: false });
  { const mul = []; for (let x = -W2; x <= W2 + .01; x += 2.2) mul.push(mtx(x, ROOF / 2, -41.95)); inst(new THREE.BoxGeometry(.1, ROOF, .16), white, mul, { cast: false });
    for (const y of [5.6, 11.2, 16.8]) add(RB(W2 * 2, .1, .16), white, 0, y, -41.95, { cast: false }); }
  add(K.skyPlane(190, 82, .08, .78), skyM, 0, 4, -96, { cast: false, recv: false });
  add(RB(W2 * 2, .3, 3), white, 0, -.15, -43.5, { cast: false });
  add(RB(5.6, 11.5, .7), blackG, 0, 13.4, -40.8);
  add(new THREE.PlaneGeometry(4.6, 4.6), M({ map: logoClearT, transparent: true, emissive: 0xffd9a0, emissiveMap: logoClearT, emissiveIntensity: 1.2, metalness: .6, roughness: .3 }), 0, 15.2, -40.44, { cast: false });
  for (const [x, y, w, h] of [[-2.82, 13.4, .05, 11.5], [2.82, 13.4, .05, 11.5], [0, 19.17, 5.7, .05], [0, 7.63, 5.7, .05]]) add(RB(w, h, .05), led, x, y, -40.43, { cast: false });
  for (const s of [-1, 1]) { add(new THREE.PlaneGeometry(6, ROOF), matte, s * W2, ROOF / 2, -39, { ry: s > 0 ? -PI / 2 : PI / 2, cast: false }); box(s * W2, s * XF, -42, ZN); }
  // wisteria standards at the window
  for (const s of [-1, 1]) { const x = s * 7.6, z = -39.4; add(new THREE.CylinderGeometry(.75, .6, .9, 40), champ, x, .45, z); add(new THREE.CylinderGeometry(.8, .8, .04, 40), led, x, .92, z, { cast: false }); add(new THREE.CylinderGeometry(.08, .12, 3.4, 10), M({ color: 0x4a3a2e, roughness: .9 }), x, 2.6, z);
    for (let k = 0; k < 18; k++) { const a = k / 18 * PI * 2, r = .5 + (k % 3) * .45; P.wis.push(mtx(x + Math.cos(a) * r, 4.6 - (k % 3) * .25, z + Math.sin(a) * r, a, 1.3, 1.8, 1.3)); } circ(x, z, .95); }

  /* ---------- roof: glass + white lattice, and the sweeping ribbons ---------- */
  add(new THREE.PlaneGeometry(W2 * 2, D).rotateX(PI / 2), PM({ color: 0xd8d2ff, transparent: true, opacity: .12, roughness: .05, depthWrite: false, side: THREE.DoubleSide }), 0, ROOF, 0, { cast: false, recv: false });
  { for (const x of [-W2 + .1, -3.7, 3.7, W2 - .1]) add(RB(.14, .14, D), white, x, ROOF - .05, 0, { cast: false }); }
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const RIB = [
    [[V(-W2 + .4, 16.9, -27), V(-6, 21.4, -20), V(0, 22.6, -9), V(6, 21.2, 2), V(W2 - .4, 16.9, 9)], 1.9],
    [[V(W2 - .4, 16.9, -25), V(5.5, 21.6, -16), V(0, 22.3, -4), V(-5.5, 21, 8), V(-W2 + .4, 16.9, 17)], 1.7],
    [[V(-W2 + .4, 16.9, 4), V(-5, 21.5, 14), V(0, 22.5, 22), V(5, 21.2, 30), V(W2 - .4, 16.9, 36)], 1.6],
    [[V(-6.2, 11.3, 2), V(-2.6, 15.6, 9), V(1, 16.2, 16), V(4.5, 14.2, 21), V(6.2, 11.3, 24)], 1.1],
    [[V(-W2 + .3, 1.2, -41.2), V(-W2 + .6, 12, -41), V(-6, 20.5, -40.4), V(0, 22.4, -39.8), V(6, 20.5, -40.4), V(W2 - .6, 12, -41), V(W2 - .3, 1.2, -41.2)], 1.3],
    [[V(-4, 22.6, -42), V(-1.8, 21.4, -30), V(1.6, 22, -14), V(-1, 21.6, 6), V(2, 22.2, 26), V(0, 22.6, 42)], 1.5],
  ];
  for (const [pts, w] of RIB) { const r = K.ribbon(pts, w, .24, false, 90); add(r.geo, white, 0, 0, 0, { cast: false }); for (const e of r.edges) add(e, led, 0, 0, 0, { cast: false }); }

  /* ---------- crossing escalators (ground → L2 → L3) ---------- */
  const escM = M({ color: 0x2b2b30, metalness: .7, roughness: .35 });
  const escalator = (x, zA, yA, zB, yB) => {
    const dir = Math.sign(zB - zA), Lh = Math.abs(zB - zA), rise = yB - yA, sl = Math.hypot(Lh, rise), ang = Math.atan2(rise, Lh), w = 1.1;
    const g = new THREE.Group(); g.position.set(x, yA, zA); g.rotation.y = dir > 0 ? 0 : PI; scene.add(g);
    const put = (geo, m, px, py, pz, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.rotation.x = rx; o.castShadow = true; o.receiveShadow = true; g.add(o); };
    const cy = rise / 2, cz = Lh / 2;
    put(RB(w + .3, .95, sl), white, 0, cy - .52, cz, -ang); put(RB(w, .06, sl), escM, 0, cy, cz, -ang);
    for (const s of [-1, 1]) { put(new THREE.PlaneGeometry(sl, .95).rotateY(PI / 2), glass, s * (w / 2 + .05), cy + .5, cz, -ang); put(RB(.08, .07, sl + .2), escM, s * (w / 2 + .05), cy + 1, cz, -ang); put(RB(.04, .04, sl), led, s * (w / 2 + .16), cy - .98, cz, -ang); }
    put(RB(w + .3, .3, 1.2), white, 0, -.15, -.6); put(RB(w + .3, .3, 1.2), white, 0, rise - .15, Lh + .6);
    put(RB(w, .02, 1.1), steel, 0, .01, -.55); put(RB(w, .02, 1.1), steel, 0, rise + .01, Lh + .55);
    O.esc.push({ a: V(x, yA, zA - dir * .9), b: V(x, yB, zB + dir * .9), m0: V(x, yA, zA), m1: V(x, yB, zB) });
  };
  escalator(-3.2, -1, 0, -11, 5.6); escalator(-1.4, -11, 5.6, -1, 0);
  escalator(1.4, -11, 5.6, -1, 11.2); escalator(3.2, -1, 11.2, -11, 5.6);
  box(-4.35, -.25, -11.4, .3, 6);

  /* ---------- the golden armillary globe ---------- */
  { const gz = 12, gy = 8.6;
    add(new THREE.CylinderGeometry(2.3, 2.45, .5, 64), marbleTop, 0, .25, gz); add(new THREE.TorusGeometry(2.32, .05, 8, 96).rotateX(PI / 2), goldM, 0, .5, gz, { cast: false }); add(new THREE.TorusGeometry(2.47, .03, 6, 96).rotateX(PI / 2), led, 0, .04, gz, { cast: false });
    add(new THREE.CylinderGeometry(1.6, 1.6, .2, 48), M({ color: 0x3e4a2e, roughness: 1 }), 0, .55, gz, { cast: false });
    for (let k = 0; k < 14; k++) { const a = k / 14 * PI * 2; P.wis.push(mtx(Math.cos(a) * 1.55, 1.05, gz + Math.sin(a) * 1.55, a, 1.2, 1.1, 1.2)); P.wis.push(mtx(Math.cos(a + .2) * .8, 1.25, gz + Math.sin(a + .2) * .8, a, 1, .9, 1)); }
    add(new THREE.CylinderGeometry(.09, .14, gy - 2.1, 12), goldM, 0, (gy - 2.1) / 2 + .5, gz);
    const gT = T.tex(K.globeCanvas());
    const glob = new THREE.Group(); glob.position.set(0, gy, gz); glob.userData.dyn = true; scene.add(glob);
    const gm = new THREE.Mesh(new THREE.SphereGeometry(1.45, 48, 32), M({ color: 0xd9b46a, metalness: 1, roughness: .28, emissive: 0xffb860, emissiveMap: gT, emissiveIntensity: 1.6 })); gm.castShadow = true; glob.add(gm);
    const rings = [[2.05, .08, .4, 0], [2.45, .07, -.7, .5], [2.85, .06, 1.2, -.3]].map(([r, t, rx, rz]) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, t, 12, 128), goldM); const p = new THREE.Group(); p.rotation.set(rx, 0, rz); p.add(m); glob.add(p); return m; });
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(3.4, .045, 8, 160), led); orbit.rotation.set(PI / 2 - .35, 0, .25); glob.add(orbit);
    const pl = new THREE.PointLight(0xffc27a, 42, 22, 2); glob.add(pl);
    O.anim.push((t) => { gm.rotation.y = t * .15; rings[0].rotation.x = t * .3; rings[1].rotation.y = t * .22; rings[2].rotation.x = -t * .17; orbit.rotation.z = .25 + t * .08; });
    circ(0, gz, 2.6); O.spots.fountain = V(0, 0, gz + 3.5);
  }

  /* ---------- kiosks, lounges, café ---------- */
  for (const [kz, key, sz] of [[-22, 'kiosk-18', 2.5], [24, 'kiosk18', 2.5]]) {
    add(new THREE.CylinderGeometry(1.35, 1.25, .95, 48), white, 0, .48, kz); add(new THREE.CylinderGeometry(1.42, 1.42, .05, 48), goldM, 0, .97, kz, { cast: false }); add(new THREE.TorusGeometry(1.26, .03, 6, 80).rotateX(PI / 2), led, 0, .06, kz, { cast: false });
    add(new THREE.CylinderGeometry(.8, .8, .9, 32, 1, true), glass, 0, 1.45, kz, { cast: false }); add(new THREE.TorusGeometry(.8, .025, 6, 64).rotateX(PI / 2), goldM, 0, 1.9, kz, { cast: false });
    for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; P.bot.push(mtx(Math.cos(a) * 1.1, 1, kz + Math.sin(a) * 1.1, -a, .9)); P.botC.push(new THREE.Color(['#e7b36a', '#f3e6d0', '#c9a7e0', '#d98fa8'][k % 4])); P.cap.push(mtx(Math.cos(a) * 1.1, 1.17, kz + Math.sin(a) * 1.1, -a, .9)); }
    for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2; P.bot.push(mtx(Math.cos(a) * .4, 1.02, kz + Math.sin(a) * .4, a, 1.4)); P.botC.push(new THREE.Color('#e9c27a')); P.cap.push(mtx(Math.cos(a) * .4, 1.26, kz + Math.sin(a) * .4, a, 1.4)); }
    circ(0, kz, 1.6); O.spots[key] = V(0, 0, kz + sz * Math.sign(kz || 1));
  }
  for (const s of [-1, 1]) { // velvet lounges by the north window
    const cx = s * 5.6, cz = -31, aO = s < 0 ? 0 : PI;
    add(K.sector(.75, 1.6, aO + .7, aO + 2 * PI - .7, .42), velvet, cx, 0, cz); add(K.sector(1.42, 1.62, aO + .7, aO + 2 * PI - .7, .9), velvet, cx, 0, cz);
    add(K.sector(1.58, 1.64, aO + .7, aO + 2 * PI - .7, .03), led, cx, .05, cz, { cast: false });
    add(new THREE.CylinderGeometry(.5, .5, .06, 32), marbleTop, cx, .55, cz); add(new THREE.CylinderGeometry(.08, .2, .52, 16), goldM, cx, .26, cz);
    P.wis.push(mtx(cx, 1.05, cz, 0, .7, .6, .7)); add(new THREE.CylinderGeometry(.12, .09, .4, 16), goldM, cx, .78, cz, { cast: false });
    circ(cx, cz, 1.75);
    for (const da of [1.4, 2.4, 3.4, 4.4]) { const a = aO + da, x = cx + Math.cos(a) * 1.15, z = cz + Math.sin(a) * 1.15; O.seats.push([x, z, faceTo(x, z, cx, cz)]); }
  }
  const chairG = mergeAll([RB(.46, .07, .46).translate(0, .46, 0), RB(.46, .5, .05).translate(0, .74, -.21), new THREE.CylinderGeometry(.02, .02, .46, 6).translate(.19, .23, .19), new THREE.CylinderGeometry(.02, .02, .46, 6).translate(-.19, .23, .19), new THREE.CylinderGeometry(.02, .02, .46, 6).translate(.19, .23, -.19), new THREE.CylinderGeometry(.02, .02, .46, 6).translate(-.19, .23, -.19)]);
  const chairs = [];
  for (const s of [-1, 1]) for (const z of [27.4, 31]) { const x = s * 6; add(new THREE.CylinderGeometry(.42, .42, .04, 32), marbleTop, x, .74, z); add(new THREE.CylinderGeometry(.04, .25, .72, 12), goldM, x, .36, z); P.wis.push(mtx(x, .98, z, 0, .35, .3, .35)); circ(x, z, .95);
    for (const d of [-1, 1]) { const cx2 = x + d * .72; chairs.push(mtx(cx2, 0, z, d > 0 ? -PI / 2 : PI / 2)); O.seats.push([cx2, z, d > 0 ? -PI / 2 : PI / 2]); } }
  { const tub = mergeAll([new THREE.CylinderGeometry(.3, .27, .42, 24).translate(0, .21, 0), K.sector(.22, .33, PI * 1.2, PI * 1.8, .78)]); inst(tub, velvet, chairs); inst(new THREE.TorusGeometry(.3, .015, 6, 32).rotateX(PI / 2).translate(0, .02, 0), goldM, chairs, { cast: false }); }
  screen(0, 14.6, 24.5, PI, 3.1, 'film', { both: true, aspect: 9 / 16 }); screen(0, 14.6, -24.5, 0, 3.1, 'film', { both: true, aspect: 9 / 16 });
  /* ---------- from the film: organic chrome diagrid under the glass roof ---------- */
  { const chrome = M({ color: 0xe9ecf2, metalness: 1, roughness: .14, envMapIntensity: 1.6 });
    for (let k = -7; k <= 7; k++) for (const dir of [-1, 1]) { const z0 = k * 6.5 - dir * 4.5, z1 = k * 6.5 + dir * 4.5; if (Math.max(z0, z1) < -42 || Math.min(z0, z1) > 42) continue;
      const pts = [0, .25, .5, .75, 1].map((t) => V(-W2 + .2 + t * (W2 * 2 - .4), ROOF - .35 - Math.sin(t * PI) * 1.4, Math.max(-41.8, Math.min(41.8, z0 + (z1 - z0) * t + Math.sin(t * PI * 2) * 1.2 * dir))));
      const r = K.ribbon(pts, .42, .24, false, 36); add(r.geo, chrome, 0, 0, 0, { cast: false }); }
    // white glowing "feather" sculptures drifting in the void
    const feathM = PM({ color: 0xffffff, emissive: 0xfff4e6, emissiveIntensity: .9, transparent: true, opacity: .82, roughness: .3, side: THREE.DoubleSide });
    const feath = new THREE.SphereGeometry(1, 32, 12); feath.scale(3.2, .1, .7); { const pa = feath.attributes.position; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i); pa.setY(i, pa.getY(i) + Math.sin(x * .6) * .35 + x * x * .04); } feath.computeVertexNormals(); }
    const fs = [[-3, 18.4, -16, .5], [3.4, 17.2, -6, -.7], [-2.6, 17.8, 18.5, 2.4], [3, 19, 30, -2]].map(([x, y, z, r]) => { const m = new THREE.Mesh(feath, feathM); m.position.set(x, y, z); m.rotation.set(.12, r, -.18); m.userData.dyn = true; scene.add(m); add(new THREE.CylinderGeometry(.008, .008, ROOF - y, 4), goldM, x, (ROOF + y) / 2, z, { cast: false }); return m; });
    O.anim.push((t) => fs.forEach((m, i) => { m.rotation.z = -.18 + Math.sin(t * .4 + i) * .06; m.position.y += Math.sin(t * .5 + i * 2) * .0015; }));
    // flowing light trails on the polished floor
    const trailT = T.tex(T.canvas(256, 8, (g) => { const gr = g.createLinearGradient(0, 0, 256, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.7, 'rgba(255,255,255,.25)'); gr.addColorStop(.95, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 8); }), { rep: [5, 1] });
    const trailM = new THREE.MeshBasicMaterial({ map: trailT, color: 0xd9c6ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    for (const [pts, c] of [[[V(-1.2, .02, 39), V(-3.5, .02, 31), V(-1, .02, 22), V(-3.2, .02, 14.5), V(-1.6, .02, 8)], 0xd9c6ff], [[V(1.2, .02, 39), V(3.6, .02, 30), V(1.2, .02, 22), V(3.4, .02, 15), V(2, .02, 8)], 0xfff0d8], [[V(-5, .02, 4), V(-2.4, .02, 9.5), V(-3, .02, 16), V(0, .02, 17.2), V(3.4, .02, 14), V(2.8, .02, 9)], 0xd9c6ff], [[V(-8.6, .02, -34), V(-5, .02, -27), V(-7.6, .02, -18), V(-5, .02, -6), V(-8.4, .02, 6)], 0xfff0d8]]) {
      const m = trailM.clone(); m.color.setHex(c); m.map = trailT; const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, .045, 4); tube.scale(1, .3, 1); const o = add(tube, m, 0, 0, 0, { cast: false, recv: false }); o.userData.dyn = true; o.renderOrder = 3; }
    O.anim.push((t, dt) => { trailT.offset.x -= (dt || .016) * .25; }); }
  for (const z of [-24, 0, 24]) for (const s2 of [-1, 1]) glow(s2 * (VX + .75), z, 2.2, 2.2, 0xffe2b0, .45);
  glow(0, 12, 8, 8, 0xffc070, .7); for (const kz of [-22, 24]) glow(0, kz, 4, 4, 0xffd59a, .7);
  for (const s2 of [-1, 1]) glow(s2 * 5.6, -31, 4.2, 4.2, 0xc9a6ea, .6);
  for (let z = -34; z <= 36; z += 4) for (const s2 of [-1, 1]) glow(s2 * (W2 - 1.2), z, 3.2, 1.2, 0xffe6c0, .35);

  /* ---------- boutiques along the ground floor ---------- */
  const shopItems = { bottle: [], box: [], ball: [], book: [], ring: [], hat: [], tall: [] }, shopC = { bottle: [], box: [], ball: [], book: [], ring: [], hat: [], tall: [] };
  const KIND = { bag: 'box', suit: 'box', beauty: 'bottle', flower: 'ball', tea: 'box', cake: 'ball', shoe: 'box', hat: 'hat', home: 'tall', watch: 'ring' };
  const PAL = { bag: [0x3b2518, 0x1a1a1a, 0x7a1e2c, 0xc9b28c], suit: [0x1a2430, 0x2b2b2e, 0x5a4a3a], beauty: [0xe7a3b0, 0xffffff, 0xd96a86], flower: [0xf1c6d0, 0xffffff, 0xb99ad6, 0x8a5aa6], tea: [0x10302a, 0x7a1e2c, 0xd8bb82], cake: [0xf3d6dc, 0xfff2d8, 0x7a4a2a], shoe: [0x2c1e16, 0x5a3a26, 0x1a1a1a], hat: [0x2a2440, 0x1a1a1a, 0xc9b28c], home: [0xf6f1ea, 0xd8bb82, 0xb6a4d4], watch: [0xd8bb82, 0xc8ccd2, 0x2b2b2e] };
  const bw = 8; let bi = 0;
  for (const s of [-1, 1]) for (const cz of [-16, -8, 0, 8, 16]) {
    const [name, sub, kind, col] = BOUT[bi++], fx = s * W2, bx = s * (W2 + SD), ry = s > 0 ? -PI / 2 : PI / 2;
    for (const zz of [cz - bw / 2, cz + bw / 2]) { add(RB(SD, 5, .3), matte, (fx + bx) / 2, 2.5, zz); box(fx, bx, zz - .15, zz + .15); }
    add(new THREE.PlaneGeometry(bw - .3, 4.6), M({ color: new THREE.Color(col).lerp(new THREE.Color(0xf3e6cf), .7), emissive: 0xffe1b8, emissiveIntensity: .3, roughness: .8 }), bx - s * .02, 2.3, cz, { ry, cast: false });
    add(new THREE.PlaneGeometry(SD, bw - .3).rotateX(PI / 2), M({ color: 0xfff6e8, emissive: 0xffe6c0, emissiveIntensity: .55 }), (fx + bx) / 2, 4.9, cz, { cast: false });
    box(bx, bx - s * .2, cz - bw / 2, cz + bw / 2);
    // black-glass portal with gold LED trim and fascia
    for (const dz of [-bw / 2 + .35, bw / 2 - .35]) { add(RB(.45, 4.9, .55), blackG, fx, 2.45, cz + dz); add(RB(.03, 4.9, .03), led, fx - s * .24, 2.45, cz + dz + (dz < 0 ? .29 : -.29), { cast: false }); }
    add(RB(.5, .85, bw - .2), blackG, fx, 4.38, cz);
    const bs = sign(name.toUpperCase(), '', 1024, 80, 48); add(new THREE.PlaneGeometry(bw - .9, .6), M({ map: bs, emissive: 0xffffff, emissiveMap: bs, emissiveIntensity: .7, roughness: .4 }), fx - s * .26, 4.38, cz, { ry, cast: false });
    add(RB(.04, .04, bw - .3), led, fx - s * .27, 3.93, cz, { cast: false });
    for (const g of [-1, 1]) { const gw = bw / 2 - .6 - 1.1, gz = cz + g * (1.1 + gw / 2); add(new THREE.PlaneGeometry(gw, 3.4), glass, fx, 2.05, gz, { ry: PI / 2, cast: false }); add(RB(.3, .25, gw), blackG, fx, .12, gz); box(fx - .2, fx + .2, gz - gw / 2, gz + gw / 2);
      const px = fx + s * .9; add(new THREE.CylinderGeometry(.36, .4, .7, 24), white, px, .35, gz); circ(px, gz, .45);
      const kk = KIND[kind], pal = PAL[kind]; shopItems[kk].push(mtx(px, .72, gz, ry, 1.6)); shopC[kk].push(new THREE.Color(pal[(bi + g + 2) % pal.length])); }
    const kk = KIND[kind], pal = PAL[kind];
    for (let t = 0; t < 3; t++) { add(RB(.5, .05, bw - 1.2), goldM, bx - s * .3, .9 + t * .85, cz, { cast: false }); add(RB(.02, .02, bw - 1.2), led, bx - s * .52, .88 + t * .85, cz, { cast: false });
      for (let j = 0; j < 9; j++) { shopItems[kk].push(mtx(bx - s * .3, .93 + t * .85, cz - (bw - 1.6) / 2 + j * (bw - 1.6) / 8, ry)); shopC[kk].push(new THREE.Color(pal[(j + t) % pal.length])); } }
    const tx = (fx + bx) / 2 + s * .2;
    add(RB(1.6, .82, 1.2), white, tx, .41, cz - 1.2); add(RB(1.7, .04, 1.3), goldM, tx, .84, cz - 1.2, { cast: false });
    for (let j = 0; j < 4; j++) { shopItems[kk].push(mtx(tx - .5 + (j % 2), .86, cz - 1.5 + (j >> 1) * .6, 0, .9)); shopC[kk].push(new THREE.Color(pal[(j + 1) % pal.length])); }
    box(tx - .8, tx + .8, cz - 1.8, cz - .6);
    add(RB(1.1, 1, 2), blackG, tx + s * .3, .5, cz + 2.4); add(RB(1.2, .05, 2.1), goldM, tx + s * .3, 1.02, cz + 2.4, { cast: false });
    box(tx + s * .3 - .55, tx + s * .3 + .55, cz + 1.4, cz + 3.4);
    O.clerks.push([tx + s * 1.25, cz + 2.4, s > 0 ? -PI / 2 : PI / 2]);
    O.shops.push({ name, sub, kind, item: kind, col, fg: '#d9b878', side: s, door: V(fx + s * .2, 0, cz), counter: V(tx - s * .5, 0, cz + 2.4), front: new THREE.Vector2(fx - s * 1.6, cz), inside: new THREE.Vector2(tx - s * .2, cz + .6), win: new THREE.Vector2(fx - s * 1.1, cz + 2.4), cz });
  }
  const bottleG = new THREE.BoxGeometry(.12, .16, .08).translate(0, .09, 0);
  inst(bottleG, botM, shopItems.bottle, { cast: false, colors: shopC.bottle });
  inst(RB(.32, .22, .16).translate(0, .11, 0), M({ roughness: .5 }), shopItems.box, { cast: false, colors: shopC.box });
  inst(new THREE.IcosahedronGeometry(.11, 2).translate(0, .11, 0), M({ roughness: .7 }), shopItems.ball, { cast: false, colors: shopC.ball });
  inst(new THREE.TorusGeometry(.06, .015, 8, 20).translate(0, .08, 0), M({ metalness: 1, roughness: .15 }), shopItems.ring, { cast: false, colors: shopC.ring });
  inst(mergeAll([new THREE.CylinderGeometry(.18, .2, .02, 20), new THREE.CylinderGeometry(.1, .11, .14, 16).translate(0, .08, 0)]), M({ roughness: .8 }), shopItems.hat, { cast: false, colors: shopC.hat });
  inst(new THREE.LatheGeometry([[0, 0], [.08, 0], [.1, .08], [.06, .2], [.05, .28], [.07, .32], [0, .32]].map(([a, b]) => new THREE.Vector2(a, b)), 14), M({ roughness: .35 }), shopItems.tall, { cast: false, colors: shopC.tall });
  // walls between flagships/boutiques and the entrance
  for (const s of [-1, 1]) { add(new THREE.PlaneGeometry(6, 5.6), matte, s * W2, 2.8, 39, { ry: s > 0 ? -PI / 2 : PI / 2, cast: false }); box(s * W2, s * XF, 36, 42); }

  /* ---------- flagship salons (the four interior images) ---------- */
  const HS = 7.2;
  let gsw = 0;
  const dressForm = (x, z, ry, col, plinth = true, sc = 1) => { const y0 = plinth ? .22 : 0; if (plinth) { add(new THREE.CylinderGeometry(.62, .66, .22, 40), marbleTop, x, .11, z); add(new THREE.TorusGeometry(.64, .02, 6, 60).rotateX(PI / 2), led, x, .03, z, { cast: false }); }
    (gsw++ % 2 ? P.gownS : P.gown).push(mtx(x, y0, z, ry, sc)); (gsw % 2 ? P.gownC : P.gownSC).push(new THREE.Color(col)); glow(x, z, 1.8, 1.8, 0xffcf8a, .55); add(new THREE.SphereGeometry(.05, 12, 8), goldM, x, y0 + 1.68 * sc, z, { cast: false }); circ(x, z, .7); };
  const rack = (x0, z0, x1, z1, y, n, seed, faceRy) => { const a = V(x0, y, z0), b = V(x1, y, z1), L = a.distanceTo(b);
    add(new THREE.CylinderGeometry(.025, .025, L, 8).rotateZ(PI / 2).rotateY(-Math.atan2(z1 - z0, x1 - x0)), goldM, (x0 + x1) / 2, y, (z0 + z1) / 2, { cast: false });
    for (const p of [a, b]) add(new THREE.CylinderGeometry(.025, .025, y, 8), goldM, p.x, y / 2, p.z, { cast: false });
    for (let k = 0; k < n; k++) { const t = (k + .5) / n, p = a.clone().lerp(b, t); P.hang.push(mtx(p.x, y - .06 - 1.66 * .86, p.z, faceRy + (Math.random() - .5) * .25, .82, .86, .5)); P.hangC.push(new THREE.Color(GC[(k * 5 + seed) % GC.length])); } };
  const vase = (x, z, sc = 1, y = 0) => { add(new THREE.LatheGeometry([[0, 0], [.16, 0], [.2, .2], [.12, .5], [.16, .62], [0, .62]].map(([a, b]) => new THREE.Vector2(a * sc, b * sc)), 24), goldM, x, y, z); P.wis.push(mtx(x, y + .62 * sc + .45 * sc, z, Math.random() * 6, 1.2 * sc, 1.1 * sc, 1.2 * sc)); };
  const tablet = (x, y, z, ry, kind, w = .42) => { const t = T.tex(K.screenCanvas(kind)); const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; scene.add(g); const b = new THREE.Mesh(RB(w + .04, .02, w * .69 + .04), blackG); g.add(b); const sc = new THREE.Mesh(new THREE.PlaneGeometry(w, w * .69).rotateX(-PI / 2), M({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .9 })); sc.position.y = .012; g.add(sc); g.rotation.x = 0; b.rotation.x = sc.rotation.x = -.35; };
  const curvedSofa = (x, z, aF, mat, r = 1.5, span = 1.1) => { add(K.sector(r - .75, r, aF + PI - span, aF + PI + span, .42), mat, x, 0, z); add(K.sector(r - .2, r, aF + PI - span, aF + PI + span, .88), mat, x, 0, z); add(K.sector(r - .74, r - .66, aF + PI - span, aF + PI + span, .04), led, x, .04, z, { cast: false });
    for (const d of [-.6, 0, .6]) { const a = aF + PI + d, px = x + Math.cos(a) * (r - .4), pz = z + Math.sin(a) * (r - .4); O.seats.push([px, pz, faceTo(px, pz, x, z)]); } circ(x + Math.cos(aF + PI) * (r - .4), z + Math.sin(aF + PI) * (r - .4), r * .75); };
  const bell = (x, z, col) => { add(new THREE.CylinderGeometry(.7, .74, .3, 48), goldM, x, .15, z); add(new THREE.CylinderGeometry(.66, .66, 2.1, 48, 1, true), glass, x, 1.35, z, { cast: false }); add(new THREE.SphereGeometry(.66, 48, 16, 0, PI * 2, 0, PI / 2), glass, x, 2.4, z, { cast: false }); add(new THREE.TorusGeometry(.67, .025, 6, 64).rotateX(PI / 2), goldM, x, 2.4, z, { cast: false }); add(new THREE.SphereGeometry(.07, 12, 8), goldM, x, 3.08, z, { cast: false });
    add(new THREE.TorusGeometry(.7, .02, 6, 64).rotateX(PI / 2), led, x, .31, z, { cast: false }); P.gownS.push(mtx(x, .3, z, Math.random() * 6, .92)); P.gownSC.push(new THREE.Color(col)); circ(x, z, .85); glow(x, z, 2.4, 2.4, 0xffd59a, .8); };
  const niche = (x, z, ry) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    const sh = new THREE.Shape(); sh.moveTo(-1.5, 0); sh.lineTo(1.5, 0); sh.lineTo(1.5, 3.6); sh.absarc(0, 3.6, 1.5, 0, PI, false); sh.lineTo(-1.5, 0);
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .12, bevelEnabled: false, curveSegments: 32 }), blackG); g.add(m);
    const arc = []; for (let i = 0; i <= 40; i++) { const a = PI * i / 40; arc.push(V(Math.cos(a) * 1.58, 3.6 + Math.sin(a) * 1.58, .14)); } const pts = [V(1.58, 0, .14), ...arc, V(-1.58, 0, .14)];
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, .035, 6), led));
    const lg = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), M({ map: logoClearT, transparent: true, emissive: 0xffd9a0, emissiveMap: logoClearT, emissiveIntensity: .9, metalness: .6, roughness: .3 })); lg.position.set(0, 3.55, .14); g.add(lg); };
  const SAL = {};
  for (const key of Object.keys(FLAG)) {
    const F = FLAG[key], s = F.s, za = F.za, zb = F.zb, zc = (za + zb) / 2, LZ = zb - za, ry = s > 0 ? -PI / 2 : PI / 2;
    const U = (u) => s * (W2 + u), aF = s < 0 ? 0 : PI; // aF: angle that points back toward the hall
    const wallM = key === 'jewel' ? navy : key === 'parfum' ? PM({ color: 0xe9e3da, roughness: .5, clearcoat: .4 }) : PM({ color: 0xf2ece3, roughness: .45, clearcoat: .5 });
    // shell
    add(new THREE.PlaneGeometry(SDF, LZ).rotateX(PI / 2), M({ color: 0xfbf7f0, emissive: 0xfff0dc, emissiveIntensity: .22, roughness: .8 }), U(SDF / 2), HS, zc, { cast: false });
    for (const z of [za, zb]) { add(new THREE.PlaneGeometry(SDF, HS), wallM, U(SDF / 2), HS / 2, z + (z === za ? .01 : -.01), { ry: z === za ? 0 : PI, cast: false }); box(U(0), U(SDF), z - .2, z + .2);
      add(RB(SDF, .05, .05), led, U(SDF / 2), HS - .25, z + (z === za ? .06 : -.06), { cast: false }); add(RB(SDF, .14, .03), champ, U(SDF / 2), .07, z + (z === za ? .02 : -.02), { cast: false }); }
    if (key === 'jewel') for (const z of [za, zb]) for (let u = 1; u < SDF; u += 1.6) add(RB(.04, HS - .6, .02), goldM, U(u), HS / 2, z + (z === za ? .02 : -.02), { cast: false });
    add(new THREE.PlaneGeometry(LZ, HS - 4.9), matte, U(0) - s * .01, 4.9 + (HS - 4.9) / 2, zc, { ry: s > 0 ? PI / 2 : -PI / 2, cast: false });
    // panoramic window: vertical glass + curved glass into the ceiling, white ribs, the Thames beyond
    const R = 2.7, yb = HS - R;
    add(new THREE.PlaneGeometry(LZ, yb), glass, U(SDF), yb / 2, zc, { ry, cast: false });
    { const pos = [], N = 16; for (let i = 0; i < N; i++) { const a0 = PI / 2 * i / N, a1 = PI / 2 * (i + 1) / N; const p = (a, z) => [U(SDF - R + R * Math.cos(a)), yb + R * Math.sin(a), z]; pos.push(...p(a0, za), ...p(a1, za), ...p(a1, zb), ...p(a0, za), ...p(a1, zb), ...p(a0, zb)); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); add(g, glass, 0, 0, 0, { cast: false }); }
    const ribs = [], posts = []; for (let z = za; z <= zb + .01; z += 2) { ribs.push(mtx(U(SDF - R), yb, z, s > 0 ? 0 : PI)); posts.push(mtx(U(SDF), yb / 2, z)); }
    inst(new THREE.TorusGeometry(R, .06, 8, 24, PI / 2), white, ribs, { cast: false }); inst(RB(.12, yb, .12), white, posts, { cast: false });
    add(RB(.5, .3, LZ), white, U(SDF - .25), .15, zc); add(RB(.04, .04, LZ), led, U(SDF - .52), .31, zc, { cast: false }); box(U(SDF - .5), U(SDF + .3), za, zb);
    add(K.skyPlane(130, 58, F.sky, F.span || .42), skyM, s * (XF + 42), 3, zc, { ry, cast: false, recv: false });
    // ceiling ribbons flowing toward the window
    for (const [dv, w] of [[-3.2, 1.3], [2.6, 1.1]]) { const r = K.ribbon([V(U(.6), HS - .35, zc + dv), V(U(3.5), HS - .9, zc + dv + 1.2), V(U(7), HS - .6, zc + dv - .8), V(U(SDF - 1.6), HS - .3, zc + dv + .6)], w, .16, false, 80); add(r.geo, white, 0, 0, 0, { cast: false }); for (const e of r.edges) add(e, led, 0, 0, 0, { cast: false }); }
    // frontage on the atrium: black glass portal, display glass, fascia
    const ow = 5;
    for (const dz of [-LZ / 2 + .35, LZ / 2 - .35, -ow / 2 - .25, ow / 2 + .25]) { add(RB(.5, 4.9, .5), blackG, U(0), 2.45, zc + dz); add(RB(.03, 4.9, .03), led, U(0) - s * .26, 2.45, zc + dz, { cast: false }); box(U(-.25), U(.25), zc + dz - .25, zc + dz + .25); }
    add(RB(.55, .9, LZ - .1), blackG, U(0), 4.4, zc);
    const ft = sign('AROMAKER  LONDON', F.sub, 2048, 256, 104); add(new THREE.PlaneGeometry(6.4, .8), M({ map: ft, emissive: 0xffffff, emissiveMap: ft, emissiveIntensity: .8, roughness: .4 }), U(0) - s * .29, 4.4, zc, { ry, cast: false });
    for (const g of [-1, 1]) { const z0 = zc + g * (ow / 2 + .5), z1 = zc + g * (LZ / 2 - .6), gz = (z0 + z1) / 2, gw = Math.abs(z1 - z0); add(new THREE.PlaneGeometry(gw, 3.9), glass, U(0), 1.95 + .25, gz, { ry: PI / 2, cast: false }); add(RB(.4, .25, gw), blackG, U(0), .12, gz); box(U(-.2), U(.2), z0, z1); }
    { const pl = new THREE.PointLight(0xffe6c8, 14, 14, 1.6); pl.position.set(U(5.5), HS - .8, zc); scene.add(pl); }
    const sh = { name: F.name, sub: F.sub, kind: F.kind, item: F.kind, col: F.col, fg: '#d9b878', side: s, flagship: key, door: V(U(.2), 0, zc), front: new THREE.Vector2(U(-1.6), zc), inside: new THREE.Vector2(U(3.8), zc + .5), win: new THREE.Vector2(U(-1.1), zc + LZ / 4 + .8), cz: zc, counter: V(U(4.5), 0, zc) };
    SAL[key] = { s, za, zb, zc, U, aF, sh }; O.shops.push(sh);
    { const r = K.ribbon([V(U(.6), HS - .25, za + 1.2), V(U(2.6), 5.3, za + 3.6), V(U(5.5), HS - .45, zc - .5), V(U(8.2), 5.6, zb - 3.2), V(U(SDF - .8), HS - .3, zb - 1.2)], 2.6, .12, false, 70); add(r.geo, white, 0, 0, 0, { cast: false }); for (const e of r.edges) add(e, led, 0, 0, 0, { cast: false }); }
    for (let z = za + 1; z < zb; z += 2) glow(U(SDF - .9), z, 1.6, 2.4, 0xffe6c0, .35);
    glow(U(0) + s * .5, zc - ow / 2 - .25, 1, 2.2, 0xffcf8a, .22); glow(U(0) + s * .5, zc + ow / 2 + .25, 1, 2.2, 0xffcf8a, .22);
  }
  { // ① COUTURE — curved marble counter, gown racks, glass bell vitrines, champagne sofas, gold trolley
    const { U, zc, za, zb, aF, sh } = SAL.couture; const cx = U(7.0), cz = zc + 2.6;
    add(K.sector(2.25, 2.85, aF - 1.15, aF + 1.15, .98), champ, cx, 0, cz); add(K.sector(2.15, 2.98, aF - 1.17, aF + 1.17, .07), marbleTop, cx, .98, cz); add(K.sector(2.82, 2.87, aF - 1.15, aF + 1.15, .03), led, cx, .06, cz, { cast: false });
    add(K.sector(2.32, 2.36, aF - 1.12, aF + 1.12, .02), led, cx, .9, cz, { cast: false });
    circ(cx, cz, 2.9); O.clerks.push([cx + .3, cz, faceTo(cx, cz, cx + Math.cos(aF), cz)]);
    const ca = Math.cos(aF), seatX = cx + ca * 3.55; add(new THREE.CylinderGeometry(.3, .26, .44, 32), ivoryF, seatX, .22, cz); add(new THREE.TorusGeometry(.27, .02, 6, 40).rotateX(PI / 2), goldM, seatX, .03, cz, { cast: false });
    O.seats.push([seatX, cz, faceTo(seatX, cz, cx, cz)]); circ(seatX, cz, .45);
    tablet(cx + ca * 2.55, 1.06, cz + .1, aF - PI / 2, 'gown');
    for (const [da, c] of [[-.85, '#d9b878'], [-.6, '#d9b878'], [.72, '#111']]) { const a = aF + da, x = cx + Math.cos(a) * 2.55, z = cz + Math.sin(a) * 2.55; P.gift.push(mtx(x, 1.05, z, a, 1)); P.giftB.push(new THREE.Color(c)); }
    sh.counter = V(cx + ca * 3.5, 0, cz - 1.3); sh.inside = new THREE.Vector2(U(3.6), zc - .6);
    rack(U(1.2), za + .75, U(8.6), za + .75, 2.15, 14, 0, 0); add(new THREE.PlaneGeometry(8, 3.4), PM({ color: 0xe9dcc4, roughness: .6, emissive: 0xffe2b8, emissiveIntensity: .2 }), U(4.9), 2, za + .03, { cast: false }); box(U(.8), U(9), za, za + 1.2);
    bell(U(3.0), zc - 4.0, '#efe3c9'); bell(U(9.3), zc - 5.0, '#d9b97e');
    niche(U(3.6), zb - .14, PI); dressForm(U(3.6), zb - 1.3, PI, '#f4efe6');
    curvedSofa(U(9.4), zc - 1.0, aF, ivoryF, 1.5, 1.05); add(new THREE.CylinderGeometry(.42, .42, .05, 32), marbleTop, U(8.4), .45, zc - 1.0); add(new THREE.CylinderGeometry(.06, .2, .43, 12), goldM, U(8.4), .21, zc - 1.0);
    { const tx = U(9.6), tz = zb - 1.6; add(RB(1.2, .04, .6), goldM, tx, .85, tz); add(RB(1.2, .04, .6), goldM, tx, .35, tz); for (const [dx, dz] of [[-.55, -.25], [.55, -.25], [-.55, .25], [.55, .25]]) add(new THREE.CylinderGeometry(.015, .015, .85, 6), goldM, tx + dx, .43, tz + dz, { cast: false });
      for (let k = 0; k < 3; k++) { P.gift.push(mtx(tx - .35 + k * .35, .87, tz, 0, 1.1)); P.giftB.push(new THREE.Color('#d9b878')); } circ(tx, tz, .7); }
    vase(U(10.2), zb - .5, 1.3); vase(U(1.0), zb - .6, 1.2); screen(U(7.3), 3.2, zb - .06, PI, 2.4, 0);
    glow(cx, cz, 6.5, 6.5, 0xffcf8a, .75);
    for (const da of [-.3, -.2, .2, .32]) { const a = aF + da; P.flute.push(mtx(cx + Math.cos(a) * 2.5, 1.04, cz + Math.sin(a) * 2.5)); }
    O.clerks.push([U(2.2), zc + 1.4, faceTo(U(2.2), zc + 1.4, U(0), zc)]);
  }
  { // ② HAUTE JOAILLERIE — navy velvet, curved black cases, tall vitrines, robotic arm, necklace bust, purple velvet sofas
    const { U, zc, za, zb, aF, sh } = SAL.jewel;
    const curvedCase = (cx, cz, a0, a1, rIn, rOut) => { add(K.sector(rIn, rOut, a0, a1, .92), blackG, cx, 0, cz); add(K.sector(rIn - .03, rOut + .03, a0 - .01, a1 + .01, .03), goldM, cx, .92, cz, { cast: false }); add(K.sector(rIn + .05, rOut - .05, a0 + .02, a1 - .02, .02), velvet, cx, .95, cz, { cast: false });
      add(K.sector(rIn, rOut, a0, a1, .32), glass, cx, .95, cz, { cast: false }); add(K.sector(rIn - .02, rOut + .02, a0, a1, .02), goldM, cx, 1.27, cz, { cast: false }); add(K.sector(rOut - .02, rOut + .02, a0, a1, .03), led, cx, .05, cz, { cast: false });
      const n = Math.round((a1 - a0) * (rIn + rOut) / 2 / .32); for (let k = 0; k < n; k++) { const a = a0 + (a1 - a0) * (k + .5) / n, r = (rIn + rOut) / 2, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; (k % 3 === 1 ? P.ring : P.watch).push(mtx(x, .98, z, -a, 1)); } };
    const cx = U(6.2), cz = zc + 2.4; curvedCase(cx, cz, aF - 1, aF + 1, 1.65, 2.3); circ(cx, cz, 2.35);
    O.clerks.push([cx, cz, faceTo(cx, cz, cx + Math.cos(aF), cz)]);
    sh.counter = V(cx + Math.cos(aF) * 2.95, 0, cz + .4); sh.inside = new THREE.Vector2(U(3.4), zc - .8);
    const c2x = U(8.6), c2z = zc - 3.4; curvedCase(c2x, c2z, aF + .5, aF + 2.1, .9, 1.5); circ(c2x, c2z, 1.5);
    const vit = (x, z, robot) => { add(new THREE.CylinderGeometry(.58, .6, 1, 40), blackG, x, .5, z); add(new THREE.CylinderGeometry(.6, .6, .03, 40), goldM, x, 1.01, z, { cast: false }); add(new THREE.CylinderGeometry(.55, .55, 1.4, 40, 1, true), glass, x, 1.72, z, { cast: false }); add(new THREE.CylinderGeometry(.6, .6, .12, 40), blackG, x, 2.48, z); add(new THREE.TorusGeometry(.6, .02, 6, 60).rotateX(PI / 2), goldM, x, 2.42, z, { cast: false }); add(new THREE.CylinderGeometry(.5, .5, .01, 32), ledW, x, 2.415, z, { cast: false });
      add(new THREE.CylinderGeometry(.45, .45, .04, 32), velvet, x, 1.04, z, { cast: false }); circ(x, z, .7);
      if (robot) { const g = new THREE.Group(); g.position.set(x, 1.06, z); g.userData.dyn = true; scene.add(g); const wm = M({ color: 0xf2f2f4, roughness: .3, metalness: .2 });
        const seg = (geo, px, py, pz, p) => { const m = new THREE.Mesh(geo, wm); m.position.set(px, py, pz); m.castShadow = true; p.add(m); return m; };
        seg(new THREE.CylinderGeometry(.14, .16, .12, 20), 0, .06, 0, g); const j1 = new THREE.Group(); j1.position.y = .14; g.add(j1); seg(RB(.09, .5, .09), 0, .25, 0, j1); const j2 = new THREE.Group(); j2.position.y = .5; j1.add(j2); seg(new THREE.SphereGeometry(.07, 14, 10), 0, 0, 0, j2); seg(RB(.07, .38, .07), 0, .19, 0, j2); j2.rotation.z = -.9; const w = new THREE.Mesh(new THREE.TorusGeometry(.06, .012, 6, 20), goldM); w.position.set(0, .4, 0); j2.add(w);
        O.anim.push((t) => { g.rotation.y = Math.sin(t * .5) * 1.2; j1.rotation.z = .25 + Math.sin(t * .7) * .15; j2.rotation.z = -.9 + Math.sin(t * .9 + 1) * .25; }); }
      else for (let k = 0; k < 5; k++) { const a = k / 5 * PI * 2; P.watch.push(mtx(x + Math.cos(a) * .28, 1.07, z + Math.sin(a) * .28, a, 1.2)); } };
    vit(U(2.0), zc - 5.4, true); vit(U(2.0), zc + 5.8, false); vit(U(9.8), zb - 1.2, false); vit(U(5.6), za + 1.4, false);
    screen(U(5.4), 3.1, zb - .06, PI, 2.3, 1); glow(cx, cz, 5.2, 5.2, 0xffcf8a, .7); glow(c2x, c2z, 3.4, 3.4, 0xffcf8a, .6);
    for (const [vx, vz] of [[U(2.0), zc - 5.4], [U(2.0), zc + 5.8], [U(9.8), zb - 1.2], [U(5.6), za + 1.4]]) glow(vx, vz, 1.9, 1.9, 0xfff0d8, .7);
    { const strands = [0, 1, 2].map((k) => { const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * PI * 3.2 + k * 2.1; pts.push(V(U(3.2) + Math.cos(a) * (1.1 - t * .5), .6 + t * 4.4, za + .35 + Math.sin(a) * .25)); } return new THREE.CatmullRomCurve3(pts); });
      strands.forEach((c, k) => add(new THREE.TubeGeometry(c, 90, k ? .035 : .06, 6), k ? led : goldM, 0, 0, 0, { cast: false })); }
    niche(U(8.0), za + .14, 0); add(new THREE.CylinderGeometry(.42, .48, 1.15, 32), blackG, U(8.0), .58, za + 1.4); add(new THREE.TorusGeometry(.43, .015, 6, 50).rotateX(PI / 2), goldM, U(8.0), 1.15, za + 1.4, { cast: false });
    const bust = new THREE.LatheGeometry([[0, 0], [.3, 0], [.32, .1], [.26, .35], [.3, .55], [.16, .66], [.07, .72], [.07, .9], [0, .92]].map(([a, b]) => new THREE.Vector2(a, b)), 32); bust.scale(1, 1, .55);
    add(bust, PM({ color: 0x12141e, roughness: .9, sheen: 1, sheenColor: 0x3a4470 }), U(8.0), 1.16, za + 1.4);
    { const nx = U(8.0), nz = za + 1.4 + .19, gem = []; for (let k = 0; k <= 22; k++) { const a = PI * (.15 + .7 * k / 22); gem.push(mtx(nx + Math.cos(a) * .2, 1.16 + .62 - Math.sin(a) * .22, nz + .02, 0, k % 2 ? .022 : .03)); }
      inst(new THREE.OctahedronGeometry(1), PM({ color: 0xffffff, roughness: 0, metalness: .1, emissive: 0xcfe6ff, emissiveIntensity: .8 }), gem, { cast: false });
      add(new THREE.OctahedronGeometry(.055).scale(1, 1.4, .6), PM({ color: 0x2a7ad0, roughness: 0, emissive: 0x1a5aa0, emissiveIntensity: 1 }), nx, 1.48, nz + .05, { cast: false }); }
    curvedSofa(U(9.6), zc + 1.4, aF, velvet, 1.5, 1.0);
    for (const dz of [-1.6, 3.6]) { const x = U(10), z = zc + dz; add(new THREE.CylinderGeometry(.28, .28, .03, 24), PM({ color: 0xffffff, transparent: true, opacity: .4, roughness: 0 }), x, .55, z); add(new THREE.CylinderGeometry(.04, .14, .54, 10), goldM, x, .27, z); add(new THREE.CylinderGeometry(.015, .015, .22, 6), goldM, x, .68, z, { cast: false }); add(new THREE.SphereGeometry(.13, 20, 10, 0, PI * 2, 0, PI / 2), M({ color: 0xfff2d8, emissive: 0xffd9a0, emissiveIntensity: 1.4 }), x, .78, z, { cast: false }); circ(x, z, .35); }
    vase(U(10.2), zc + 3.2, 1.0, .55);
    O.clerks.push([U(7.6), za + 2.4, faceTo(U(7.6), za + 2.4, U(5), zc)]);
  }
  { // ③ ATELIER — virtual fitting mirror, round rug, bouclé sofa, gown racks, sculptural gowns
    const { U, zc, za, zb, aF, sh } = SAL.atelier;
    rack(U(1.0), zb - .75, U(8.6), zb - .75, 2.15, 16, 3, PI); add(new THREE.PlaneGeometry(8.2, 3.4), PM({ color: 0xe8ddd0, roughness: .6, emissive: 0xffe6c8, emissiveIntensity: .25 }), U(4.8), 2, zb - .03, { ry: PI, cast: false }); box(U(.6), U(9), zb - 1.2, zb);
    niche(U(2.4), za + .14, 0); dressForm(U(2.4), za + 1.5, 0, '#e6d7bf', true, 1.05); screen(U(6.6), 3.2, za + .06, 0, 2.4, 2); glow(U(8.9), zc - 3.4, 2.6, 2.6, 0xfff0d8, .8);
    add(new THREE.CircleGeometry(3, 72).rotateX(-PI / 2), M({ map: T.tex(K.rugCanvas()), roughness: 1 }), U(6.4), .012, zc - 1, { cast: false });
    { const mx = U(8.9), mz = zc - 3.4, ry = faceTo(mx, mz, U(5.4), zc - .6); const g = new THREE.Group(); g.position.set(mx, 0, mz); g.rotation.y = ry; scene.add(g);
      const fr = new THREE.Shape(), rr = .13, w = .64, h = 1.33; const rrect = (p, W, H, r) => { p.moveTo(-W + r, -H); p.lineTo(W - r, -H); p.quadraticCurveTo(W, -H, W, -H + r); p.lineTo(W, H - r); p.quadraticCurveTo(W, H, W - r, H); p.lineTo(-W + r, H); p.quadraticCurveTo(-W, H, -W, H - r); p.lineTo(-W, -H + r); p.quadraticCurveTo(-W, -H, -W + r, -H); };
      rrect(fr, w + .075, h + .075, rr + .06); const hole = new THREE.Path(); rrect(hole, w, h, rr); fr.holes.push(hole);
      const f = new THREE.Mesh(new THREE.ExtrudeGeometry(fr, { depth: .12, bevelEnabled: true, bevelSize: .018, bevelThickness: .018, curveSegments: 16 }), PM({ color: 0xffe2a6, metalness: 1, roughness: .13, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 2.4, emissive: 0x6a4a1c, emissiveIntensity: .55 })); f.position.set(0, h + .12, -.06); f.castShadow = true; g.add(f);
      // a real mirror: the room and whoever stands on the podium are reflected live
      { const ms = new THREE.Shape(); rrect(ms, w, h, rr); const mg = new THREE.ShapeGeometry(ms, 16); const mir = new Reflector(mg, { textureWidth: 640, textureHeight: 1280, color: 0xd9dde2, clipBias: .003 }); mir.position.set(0, h + .12, -.005); mir.userData.dyn = true; g.add(mir); O.mirror = mir; }
      // smart-mirror glass UI: AROMAKER mark, VIRTUAL FITTING, a column of gown suggestions on the right
      { const ui = T.canvas(512, 1024, (c, W2, H2) => { c.clearRect(0, 0, W2, H2); c.fillStyle = 'rgba(255,255,255,.03)'; c.fillRect(0, 0, W2, H2); const gl = c.createLinearGradient(0, 0, W2, H2); gl.addColorStop(0, 'rgba(255,255,255,.10)'); gl.addColorStop(.35, 'rgba(255,255,255,0)'); gl.addColorStop(.6, 'rgba(255,255,255,0)'); gl.addColorStop(.62, 'rgba(255,255,255,.05)'); gl.addColorStop(.7, 'rgba(255,255,255,0)'); c.fillStyle = gl; c.fillRect(0, 0, W2, H2);
          c.fillStyle = 'rgba(241,223,180,.95)'; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = 'rgba(241,223,180,.95)'; c.beginPath(); c.moveTo(W2 / 2 - 16, 74); c.lineTo(W2 / 2, 34); c.lineTo(W2 / 2 + 16, 74); c.moveTo(W2 / 2 - 22, 50); c.lineTo(W2 / 2 + 22, 66); c.stroke(); c.font = '500 16px "Noto Sans TC", sans-serif'; c.fillText('V I R T U A L   F I T T I N G', W2 / 2, 104);
          const cols = ['#ece4d6', '#d9c7e6', '#f3ebe0', '#e2cfa4', '#cfd6e2', '#efe2d2'];
          for (let i = 0; i < 6; i++) { const x = W2 - 92, y = 160 + i * 104; c.fillStyle = 'rgba(20,24,30,.38)'; c.strokeStyle = 'rgba(241,223,180,.7)'; c.lineWidth = 2; c.beginPath(); c.roundRect(x, y, 72, 94, 8); c.fill(); c.stroke();
            c.fillStyle = cols[i]; c.beginPath(); c.moveTo(x + 30, y + 18); c.quadraticCurveTo(x + 36, y + 22, x + 42, y + 18); c.lineTo(x + 44, y + 44); c.lineTo(x + 58, y + 84); c.lineTo(x + 14, y + 84); c.lineTo(x + 28, y + 44); c.closePath(); c.fill(); }
          for (let i = 0; i < 2; i++) { c.fillStyle = 'rgba(20,24,30,.38)'; c.beginPath(); c.roundRect(W2 - 92, 790 + i * 54, 72, 44, 12); c.fill(); c.strokeStyle = 'rgba(143,232,255,.8)'; c.lineWidth = 2.5; c.beginPath(); c.arc(W2 - 56, 812 + i * 54, 9, 0, 7); c.stroke(); }
          c.fillStyle = 'rgba(232,248,255,.75)'; c.font = '500 18px "Noto Sans TC", sans-serif'; c.fillText('站上試衣台 · 上傳照片試穿', W2 / 2 - 40, 960); });
        const ut = T.tex(ui, { srgb: true }); const ov = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, h * 2), new THREE.MeshBasicMaterial({ map: ut, transparent: true, depthWrite: false })); ov.position.set(0, h + .12, .012); ov.renderOrder = 3; g.add(ov); }
      const back = new THREE.Mesh(RB(w * 2 + .1, h * 2 + .1, .1), blackG); back.position.set(0, h + .12, -.1); g.add(back);
      { const loop = (W, H, r, z) => { const sp = new THREE.Shape(); rrect(sp, W, H, r); return new THREE.CatmullRomCurve3(sp.getSpacedPoints(160).map((p) => V(p.x, p.y + h + .12, z)), true); };
        const warm = new THREE.MeshBasicMaterial({ color: 0xfff0cc, toneMapped: false }); g.add(new THREE.Mesh(new THREE.TubeGeometry(loop(w + .09, h + .09, rr + .07, .0), 240, .017, 6, true), warm));
        g.add(new THREE.Mesh(new THREE.TubeGeometry(loop(w + .006, h + .006, rr + .004, .03), 240, .005, 5, true), new THREE.MeshBasicMaterial({ color: 0xffe6b0, toneMapped: false })));
        const pl = new THREE.PointLight(0xffe2b0, 2.2, 3.2, 2); pl.position.set(0, h + .4, .5); g.add(pl);
        g.add(new THREE.Mesh(RB(w * 2 + .34, .08, .52), PM({ color: 0xe0c68e, metalness: 1, roughness: .2, clearcoat: 1 })).translateY(.04).translateZ(-.04)); }
      
      circ(mx, mz, .9); sh.counter = V(U(3.1), 0, zc + 3.0); }
    if (!(matchMedia('(pointer:coarse)').matches && ((navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4)))) { const lo = matchMedia('(pointer:coarse)').matches; const fg = new THREE.PlaneGeometry(9.8, zb - za - .4); const shader = { uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uOp: { value: .34 } },
        vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec2 vP; void main(){ vUv = textureMatrix * vec4(position,1.); vP = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
        fragmentShader: 'uniform vec3 color; uniform sampler2D tDiffuse; uniform float uOp; varying vec4 vUv; varying vec2 vP; void main(){ vec2 st = vUv.xy / vUv.w; vec3 c = vec3(0.); c += texture2D(tDiffuse, st).rgb * .4; c += texture2D(tDiffuse, st + vec2(.0025, .004)).rgb * .15; c += texture2D(tDiffuse, st - vec2(.0025, .004)).rgb * .15; c += texture2D(tDiffuse, st + vec2(-.003, .002)).rgb * .15; c += texture2D(tDiffuse, st + vec2(.003, -.002)).rgb * .15; float e = smoothstep(0., .08, vP.x) * smoothstep(1., .92, vP.x) * smoothstep(0., .06, vP.y) * smoothstep(1., .94, vP.y); gl_FragColor = vec4(c * color, uOp * e);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' };
      const fr2 = new Reflector(fg, { textureWidth: lo ? 384 : 768, textureHeight: lo ? 384 : 768, color: 0xfff6ea, clipBias: .003, shader }); fr2.material.transparent = true; fr2.material.depthWrite = false;
      fr2.rotation.x = -PI / 2; fr2.position.set(U(5.0), .004, zc); fr2.userData.dyn = true; fr2.userData.noAO = true; fr2.renderOrder = 1; scene.add(fr2); O.floorMirror = fr2; }
    curvedSofa(U(4.8), zc - 5.2, PI / 2, boucle, 1.7, 1.05);
    { const x = U(5.6), z = zc - 3.0; // styling table: tablet showing gowns, lilac posy, a flute of champagne
      const tt = T.tex(T.canvas(512, 340, (c, W2, H2) => { c.fillStyle = '#0d1014'; c.fillRect(0, 0, W2, H2); const g2 = c.createLinearGradient(0, 0, 0, H2); g2.addColorStop(0, '#2a2f3a'); g2.addColorStop(1, '#14171c'); c.fillStyle = g2; c.fillRect(10, 10, W2 - 20, H2 - 20);
        ['#efe6d8', '#d9bf8a', '#c9a8da'].forEach((col, i) => { const bx = 60 + i * 150; c.fillStyle = col; c.beginPath(); c.moveTo(bx + 40, 60); c.lineTo(bx + 52, 60); c.lineTo(bx + 58, 130); c.lineTo(bx + 86, 300); c.lineTo(bx + 6, 300); c.lineTo(bx + 34, 130); c.closePath(); c.fill(); }); }));
      const tab = new THREE.Mesh(RB(.36, .012, .25), M({ color: 0x111111, roughness: .3, metalness: .6 })); tab.position.set(x - .1, .47, z + .05); tab.rotation.y = .3; scene.add(tab);
      const scr2 = new THREE.Mesh(new THREE.PlaneGeometry(.33, .22), new THREE.MeshBasicMaterial({ map: tt })); scr2.rotation.set(-PI / 2, 0, .3); scr2.position.set(x - .1, .478, z + .05); scene.add(scr2);
      add(new THREE.CylinderGeometry(.05, .035, .14, 20), PM({ color: 0xffffff, transparent: true, opacity: .35, roughness: 0 }), x + .22, .53, z - .1, { cast: false });
      for (let k = 0; k < 9; k++) add(new THREE.SphereGeometry(.035, 8, 6), M({ color: [0xb79ae0, 0xc9a8ea, 0x9f86d0][k % 3], roughness: .7 }), x + .22 + Math.cos(k) * .06, .63 + (k % 3) * .02, z - .1 + Math.sin(k) * .06, { cast: false });
      add(new THREE.CylinderGeometry(.006, .02, .06, 10), PM({ color: 0xffffff, transparent: true, opacity: .4, roughness: 0 }), x - .2, .49, z - .2, { cast: false });
      add(new THREE.CylinderGeometry(.022, .004, .09, 14), PM({ color: 0xf2dc9a, transparent: true, opacity: .75, roughness: 0 }), x - .2, .565, z - .2, { cast: false }); }
    { const fur = T.tex(T.canvas(256, 256, (c, W2, H2) => { c.fillStyle = '#cfc8c0'; c.fillRect(0, 0, W2, H2); for (let i = 0; i < 9000; i++) { const v = 170 + Math.random() * 70; c.strokeStyle = `rgba(${v},${v - 4},${v - 10},.35)`; c.lineWidth = 1; const x0 = Math.random() * W2, y0 = Math.random() * H2, a2 = Math.random() * 6.28; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + Math.cos(a2) * 6, y0 + Math.sin(a2) * 6); c.stroke(); } }), { rep: [3, 3] });
      add(new THREE.CircleGeometry(2.1, 64).rotateX(-PI / 2), M({ map: fur, bumpMap: fur, bumpScale: 2, roughness: 1 }), U(8.0), .016, zc - 2.7, { cast: false }); }
    { const x = U(5.6), z = zc - 3.0; add(new THREE.CylinderGeometry(.55, .55, .04, 40), PM({ color: 0xffffff, transparent: true, opacity: .35, roughness: 0, envMapIntensity: 2 }), x, .44, z); add(new THREE.TorusGeometry(.55, .015, 6, 60).rotateX(PI / 2), goldM, x, .44, z, { cast: false }); add(new THREE.CylinderGeometry(.06, .3, .42, 16), goldM, x, .21, z); tablet(x + .15, .48, z + .1, .6, 'gown', .34); vase(x - .2, z - .15, .7, .46); circ(x, z, .65); }
    dressForm(U(3.6), zb - 2.4, PI, '#c8a8da', true, .98); dressForm(U(6.2), zb - 2.4, PI, '#f1e6d8', true, .98);
    vase(U(10.2), zb - .6, 1.3); vase(U(10.2), za + .6, 1.1);
    sh.inside = new THREE.Vector2(U(3.8), zc + 1.6);
    O.clerks.push([U(7.7), zc - 1.0, faceTo(U(7.7), zc - 1.0, U(8.9), zc - 3.4)]); O.clerks.push([U(8.4), zc + .4, faceTo(U(8.4), zc + .4, U(7.4), zc - 1.6)]);
    O.spots.mirror = V(U(7.9), 0, zc - 2.5);
    { // fitting rooms with heavy velvet curtains, a jewellery & watch vitrine, pendant lights — a real salon, not a set
      const velvet = new THREE.MeshPhysicalMaterial({ color: 0x4a2440, roughness: .85, sheen: 1, sheenColor: new THREE.Color(0xd9a0c8), sheenRoughness: .4 });
      const brass = goldM, walnut = PM({ color: 0x5a3a26, roughness: .45, clearcoat: .6 });
      for (const [z0, z1] of [[zc + .4, zc + 2.2], [zc + 2.5, zc + 4.3]]) { const zcn = (z0 + z1) / 2, w = z1 - z0;
        add(RB(.08, 2.7, w + .1), PM({ color: 0xf2ece3, roughness: .5 }), U(8.7), 1.35, z0 - .02); add(RB(.08, 2.7, .08), PM({ color: 0xf2ece3, roughness: .5 }), U(9.7), 1.35, z0);
        add(new THREE.CylinderGeometry(.018, .018, w, 10).rotateX(PI / 2), brass, U(8.62), 2.45, zcn, { cast: false });
        const cg = new THREE.PlaneGeometry(w * .62, 2.35, 48, 1), cp = cg.attributes.position; for (let i = 0; i < cp.count; i++) { const x = cp.getX(i); cp.setZ(i, Math.sin(x * 26) * .045 + Math.sin(x * 9) * .02); } cg.computeVertexNormals();
        for (const side of [-1, 1]) add(cg, velvet, U(8.6), 1.24, zcn + side * w * .2, { ry: SAL.atelier.s > 0 ? -PI / 2 : PI / 2 });
        add(RB(.06, .5, .38), walnut, U(10.3), .25, zcn); add(new THREE.CylinderGeometry(.22, .24, .42, 24), PM({ color: 0xe9dccb, roughness: .9 }), U(10.1), .21, zcn - .45);
        box(Math.min(U(8.6), U(10.7)), Math.max(U(8.6), U(10.7)), z0, z1); }
      // vitrine: brass-framed glass case with velvet trays of jewellery and watches on cushions
      const vx = U(2.1), vz = zc + 3.0;
      add(RB(.7, .9, 1.7), walnut, vx, .45, vz); add(RB(.66, .04, 1.66), PM({ color: 0x24161f, roughness: .9 }), vx, .92, vz, { cast: false });
      add(RB(.68, .42, 1.68), PM({ color: 0xf4faff, transparent: true, opacity: .07, roughness: 0, metalness: 0, depthWrite: false, envMapIntensity: 1.2 }), vx, 1.13, vz, { cast: false });
      for (const [dx, dz] of [[-.34, -.84], [.34, -.84], [-.34, .84], [.34, .84]]) add(new THREE.CylinderGeometry(.012, .012, .44, 6), brass, vx + dx, 1.13, vz + dz, { cast: false });
      const gem = PM({ color: 0xffffff, roughness: 0, metalness: .2, emissive: 0xbfe0ff, emissiveIntensity: .35, envMapIntensity: 3 }), sap = PM({ color: 0x1f3aa8, roughness: .05, emissive: 0x10206a, emissiveIntensity: .3 }), pearl = PM({ color: 0xf4efe6, roughness: .25, clearcoat: 1 });
      for (let k = 0; k < 7; k++) { const z = vz - .7 + k * .23; add(new THREE.TorusGeometry(.06, .006, 6, 24).rotateX(PI / 2), brass, vx - .14, .95, z, { cast: false }); add(new THREE.OctahedronGeometry(.018, 0), k % 3 === 1 ? sap : gem, vx - .14, .95, z + .06, { cast: false }); }
      for (let k = 0; k < 5; k++) { const z = vz - .6 + k * .3; add(new THREE.SphereGeometry(.016, 12, 8), pearl, vx + .02, .945, z, { cast: false }); add(new THREE.SphereGeometry(.016, 12, 8), pearl, vx + .06, .945, z, { cast: false }); }
      for (let k = 0; k < 3; k++) { const z = vz - .55 + k * .55; add(new THREE.CylinderGeometry(.055, .055, .1, 20).rotateZ(PI / 2), PM({ color: 0x2a2420, roughness: .9 }), vx + .18, .99, z, { cast: false }); add(new THREE.TorusGeometry(.052, .012, 8, 28).rotateZ(PI / 2), [brass, PM({ color: 0xcfd4d8, metalness: 1, roughness: .2 }), brass][k], vx + .18, .99, z, { cast: false });
        add(new THREE.CylinderGeometry(.03, .03, .012, 24).rotateZ(PI / 2), PM({ color: [0xf3ead8, 0x16224a, 0xf4efe6][k], roughness: .2 }), vx + .245, .99, z, { cast: false }); }
      box(vx - .4, vx + .4, vz - .9, vz + .9);
      // pendant lights over the vitrine and the fitting podium
      for (const [px, pz] of [[vx, vz - .5], [vx, vz + .5], [U(6.4), zc - 1]]) { add(new THREE.CylinderGeometry(.004, .004, 1.6, 4), brass, px, 3.0, pz, { cast: false }); add(new THREE.ConeGeometry(.16, .2, 24, 1, true), brass, px, 2.15, pz, { cast: false }); add(new THREE.SphereGeometry(.06, 12, 8), M({ color: 0xfff6e0, emissive: 0xffd9a0, emissiveIntensity: 2.2 }), px, 2.08, pz, { cast: false }); glow(px, pz, 1.4, 1.4, 0xffd9a0, .45); }
      // round fitting podium in front of the smart mirror
      add(new THREE.CylinderGeometry(.75, .78, .12, 48), PM({ color: 0xf6f1ea, roughness: .25, clearcoat: .8 }), U(7.9), .06, zc - 2.5, { cast: false }); add(new THREE.TorusGeometry(.77, .015, 6, 60).rotateX(PI / 2), led, U(7.9), .125, zc - 2.5, { cast: false });
    }
  }
  { // ⑤ PARFUM BAR — backlit black shelving, glass flower columns, stainless curved counter, cloches, tulip chairs
    const { U, zc, za, zb, aF, sh } = SAL.parfum;
    add(RB(8.4, 4.6, .5), blackG, U(4.6), 2.3, za + .3); box(U(.3), U(8.9), za, za + .6);
    for (let r = 0; r < 5; r++) { const y = .55 + r * .78; add(RB(7.8, .03, .34), M({ color: 0x0b0b0b, emissive: 0xffd7a0, emissiveIntensity: .9 }), U(4.6), y, za + .62, { cast: false }); add(RB(7.8, .02, .02), led, U(4.6), y + .7, za + .58, { cast: false });
      for (let k = 0; k < 20; k++) { const x = U(.95 + k * .39); P.bot.push(mtx(x, y + .02, za + .66, 0, 1)); P.botC.push(new THREE.Color(['#e8b46a', '#f4ead8', '#d5a080', '#efe0b0', '#c9a7e0'][(k + r) % 5])); P.cap.push(mtx(x, y + .19, za + .66, 0, 1)); } }
    add(RB(2.6, 1.5, .06), logoM, U(4.6), 5.6, za + .08, { cast: false }); screen(U(6.2), 3.1, zb - .06, PI, 2.3, 4); glow(U(4.6), za + 1.2, 9, 2.2, 0xffd7a0, .6); for (const u of [2.2, 4.8, 7.4]) glow(U(u), za + 1.6, 1.6, 1.6, 0xfff0d8, .7); add(RB(2.7, .03, .03), led, U(4.6), 4.8, za + .1, { cast: false });
    for (const u of [2.2, 4.8, 7.4]) { const x = U(u), z = za + 1.6; add(new THREE.CylinderGeometry(.42, .46, .4, 40), goldM, x, .2, z); add(new THREE.CylinderGeometry(.38, .38, 2.6, 40, 1, true), glass, x, 1.7, z, { cast: false }); add(new THREE.CylinderGeometry(.42, .42, .06, 40), goldM, x, 3.02, z, { cast: false }); add(new THREE.TorusGeometry(.42, .02, 6, 50).rotateX(PI / 2), led, x, .41, z, { cast: false });
      if (u === 4.8) for (let k = 0; k < 3; k++) P.orch.push(mtx(x, .45 + k * .7, z, k * 2, 1.1)); else for (let k = 0; k < 3; k++) P.wis.push(mtx(x + (k - 1) * .1, 2.9 - k * .25, z, k * 2, .7, 1.4, .7));
      circ(x, z, .55); }
    const cx = U(6.4), cz = zc + 1.4;
    add(K.sector(1.7, 2.35, aF - 1.1, aF + 1.1, .98), steel, cx, 0, cz); add(K.sector(1.62, 2.43, aF - 1.12, aF + 1.12, .06), marbleTop, cx, .98, cz); add(K.sector(2.4, 2.44, aF - 1.12, aF + 1.12, .02), goldM, cx, 1.03, cz, { cast: false }); add(K.sector(2.3, 2.34, aF - 1.1, aF + 1.1, .03), led, cx, .06, cz, { cast: false });
    circ(cx, cz, 2.4); O.clerks.push([cx, cz, faceTo(cx, cz, cx + Math.cos(aF), cz)]); glow(cx, cz, 5.4, 5.4, 0xffcf8a, .7);
    tablet(cx + Math.cos(aF) * 2.05, 1.06, cz, aF - PI / 2, 'flower');
    { const holo = (kind) => T.tex(T.canvas(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 10, 64, 64, 62); r.addColorStop(0, 'rgba(255,255,255,.2)'); r.addColorStop(.8, 'rgba(230,240,210,.12)'); r.addColorStop(.92, 'rgba(255,246,214,.9)'); r.addColorStop(1, 'rgba(255,246,214,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); g.translate(64, 64);
        if (kind === 2) { g.fillStyle = '#8fd27a'; for (let i = -1; i <= 1; i++) { g.save(); g.rotate(i * .5); g.beginPath(); g.ellipse(0, -14, 9, 24, 0, 0, 7); g.fill(); g.restore(); } }
        else { g.fillStyle = kind ? '#ffc6dc' : '#ffffff'; for (let i = 0; i < 6; i++) { g.rotate(PI / 3); g.beginPath(); g.ellipse(0, -15, 8, 15, 0, 0, 7); g.fill(); } g.fillStyle = '#f5d36b'; g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fill(); } }));
      const hs = [0, 1, 2].map((k) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: holo(k), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.setScalar(.42); scene.add(sp); return sp; });
      const hx = cx + Math.cos(aF) * 1.5, hz = cz;
      O.anim.push((t) => hs.forEach((sp, k) => { const a = t * .5 + k * PI * 2 / 3; sp.position.set(hx + Math.cos(a) * .55, 1.75 + Math.sin(t * 1.3 + k) * .1, hz + Math.sin(a) * .55); })); }
    for (const da of [-.7, -.35, .35, .7]) { const a = aF + da, x = cx + Math.cos(a) * 2.02, z = cz + Math.sin(a) * 2.02; add(new THREE.CylinderGeometry(.2, .2, .015, 32), steel, x, 1.05, z, { cast: false });
      for (let k = 0; k < 3; k++) { const bx = x + (k - 1) * .11; P.bot.push(mtx(bx, 1.06, z, a, .85)); P.botC.push(new THREE.Color(['#e3a95c', '#f2ead9', '#d8b070'][k])); P.cap.push(mtx(bx, 1.205, z, a, .85)); } }
    { const a = aF + .95, x = cx + Math.cos(a) * 2.0, z = cz + Math.sin(a) * 2.0; add(new THREE.SphereGeometry(.17, 24, 12, 0, PI * 2, 0, PI / 2), glass, x, 1.06, z, { cast: false }); add(new THREE.SphereGeometry(.03, 10, 8), goldM, x, 1.24, z, { cast: false }); P.orch.push(mtx(x, .98, z, 0, .35)); }
    const tulip = mergeAll([new THREE.LatheGeometry([[0, 0], [.26, 0], [.27, .02], [.05, .06], [.04, .4], [.2, .44], [.26, .52], [.27, .62], [0, .5]].map(([a, b]) => new THREE.Vector2(a, b)), 28)]);
    for (const dv of [-.8, .8]) { const x = cx + Math.cos(aF) * 3.0, z = cz + dv; add(tulip, white, x, 0, z); O.seats.push([x, z, faceTo(x, z, cx, cz)]); circ(x, z, .35); }
    sh.counter = V(cx + Math.cos(aF) * 3.1, 0, cz + 1.7); sh.inside = new THREE.Vector2(U(3.6), zc - 2.8);
    { const x = U(2.8), z = zb - 2.6; add(new THREE.CylinderGeometry(.7, .7, .05, 48), PM({ color: 0xffffff, transparent: true, opacity: .35, roughness: 0, envMapIntensity: 2 }), x, .74, z); add(new THREE.TorusGeometry(.7, .015, 6, 60).rotateX(PI / 2), goldM, x, .745, z, { cast: false }); add(new THREE.CylinderGeometry(.07, .35, .72, 16), goldM, x, .36, z);
      for (let k = 0; k < 5; k++) { const a = k / 5 * PI * 2; P.bot.push(mtx(x + Math.cos(a) * .4, .77, z + Math.sin(a) * .4, a, 1.8)); P.botC.push(new THREE.Color(['#e0a250', '#f3ead8', '#d6a470'][k % 3])); P.cap.push(mtx(x + Math.cos(a) * .4, 1.03, z + Math.sin(a) * .4, a, 1.8)); }
      vase(x, z, .8, .77); circ(x, z, .8); }
    for (const dz of [-1.6, 4.4]) { const x = U(9.8), z = zc + dz; add(new THREE.CylinderGeometry(.45, .45, .04, 32), goldM, x, .72, z); add(new THREE.CylinderGeometry(.05, .2, .7, 12), goldM, x, .35, z); vase(x, z, .7, .74); circ(x, z, .55); }
    vase(U(10.3), zb - .6, 1.3); vase(U(.9), zb - .6, 1.1);
  }

  /* ---------- instanced pools ---------- */
  inst(K.gownGeo(1, 1, .07, 40), gownM, P.gown, { colors: P.gownC });
  inst(K.gownGeo(.72, 1, .07, 32), gownM, P.hang, { colors: P.hangC });
  { const nt = T.tex(T.heightToNormal(T.canvas(256, 256, (g) => { g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 256; y += 6) for (let x = (y / 6 % 2) * 3; x < 256; x += 6) { const v = 90 + Math.random() * 120 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); } }), 2.2), { srgb: false, rep: [10, 14] });
    const seqM = PM({ metalness: .65, roughness: .24, normalMap: nt, normalScale: new THREE.Vector2(.7, .7), sheen: .6, sheenColor: 0xffffff, side: THREE.DoubleSide, envMapIntensity: 1.8 });
    inst(K.gownGeo(1, 1, .05, 40), seqM, P.gownS, { colors: P.gownSC }); }
  inst(new THREE.LatheGeometry([[0, 0], [.035, 0], [.035, .006], [.006, .012], [.005, .11], [.028, .14], [.03, .24], [0, .24]].map(([a, b]) => new THREE.Vector2(a, b)), 16), PM({ color: 0xffffff, transparent: true, opacity: .35, roughness: 0, envMapIntensity: 2.4 }), P.flute, { cast: false });
  inst(new THREE.CylinderGeometry(.026, .02, .07, 12).translate(0, .18, 0), M({ color: 0xf3d58a, emissive: 0xb88a2a, emissiveIntensity: .6, roughness: .2 }), P.flute, { cast: false });
  { const im = inst(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: glowT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .42, toneMapped: false }), GLOW, { cast: false, colors: GLOWC }); if (im) { im.receiveShadow = false; im.renderOrder = 2; } }
  const wis = []; for (let k = 0; k < 4; k++) wis.push(K.wisteriaGeo(k + 1));
  [0, 1, 2, 3].forEach((k) => inst(wis[k], wisM, P.wis.filter((_, i) => i % 4 === k), { cast: false }));
  inst(K.orchidGeo(3), orchM, P.orch, { cast: false });
  { const rr = new THREE.Shape(), w = .045, d = .03, r = .012; rr.moveTo(-w + r, -d); rr.lineTo(w - r, -d); rr.quadraticCurveTo(w, -d, w, -d + r); rr.lineTo(w, d - r); rr.quadraticCurveTo(w, d, w - r, d); rr.lineTo(-w + r, d); rr.quadraticCurveTo(-w, d, -w, d - r); rr.lineTo(-w, -d + r); rr.quadraticCurveTo(-w, -d, -w + r, -d);
    const bg = new THREE.ExtrudeGeometry(rr, { depth: .13, bevelEnabled: true, bevelSize: .006, bevelThickness: .008, bevelSegments: 1, curveSegments: 3 }).rotateX(-PI / 2).translate(0, .008, 0);
    inst(bg, botM, P.bot, { cast: false, colors: P.botC }); }
  inst(mergeAll([new THREE.CylinderGeometry(.022, .026, .025, 10).translate(0, -.008, 0), new THREE.CylinderGeometry(.034, .034, .055, 6).translate(0, .03, 0)]), goldM, P.cap, { cast: false });
  inst(mergeAll([new THREE.CylinderGeometry(.045, .045, .02, 20).rotateX(PI / 2).translate(0, .05, 0), RB(.035, .012, .16).translate(0, .015, 0)]), goldM, P.watch, { cast: false });
  inst(new THREE.TorusGeometry(.04, .01, 8, 20).translate(0, .045, 0), PM({ color: 0xffe7b0, metalness: 1, roughness: .1 }), P.ring, { cast: false });
  inst(mergeAll([RB(.3, .2, .3).translate(0, .1, 0)]), M({ roughness: .35, metalness: .5 }), P.gift, { cast: false, colors: P.giftB });
  inst(mergeAll([RB(.31, .02, .04).translate(0, .2, 0), RB(.04, .02, .31).translate(0, .2, 0), RB(.04, .201, .31).translate(0, .1, 0), new THREE.TorusGeometry(.045, .012, 6, 16).scale(1, .7, 1).rotateZ(.5).translate(-.04, .225, 0), new THREE.TorusGeometry(.045, .012, 6, 16).scale(1, .7, 1).rotateZ(-.5).translate(.04, .225, 0)]), M({ color: 0xf6efe0, roughness: .45, sheen: 1 }), P.gift, { cast: false });
  inst(new THREE.CircleGeometry(.12, 20).rotateX(PI / 2), M({ color: 0x000000, emissive: 0xfff0d8, emissiveIntensity: 2 }), P.dot, { cast: false });

  /* ---------- south: entrance with revolving door ---------- */
  add(new THREE.PlaneGeometry(W2 * 2, ROOF), matte, 0, ROOF / 2, D / 2, { ry: PI, cast: false });
  add(new THREE.PlaneGeometry(5.2, 5.2), M({ map: logoClearT, transparent: true, emissive: 0xffd9a0, emissiveMap: logoClearT, emissiveIntensity: 1.1, metalness: .6, roughness: .3 }), 0, 14, D / 2 - .05, { ry: PI, cast: false });
  add(RB(4.6, 4.4, .2), blackG, 0, 2.2, D / 2 - .1);
  { const vista = T.tex(T.canvas(512, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#5a5fae'); gr.addColorStop(.55, '#c7a6d6'); gr.addColorStop(.56, '#8a7a86'); gr.addColorStop(1, '#5f5560'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#efe4d2'; g.fillRect(0, 120, 150, 170); g.fillRect(362, 120, 150, 170); g.fillStyle = 'rgba(255,214,150,.95)'; for (let i = 0; i < 4; i++) { g.fillRect(14 + i * 34, 160, 20, 40); g.fillRect(376 + i * 34, 160, 20, 40); } g.fillStyle = '#7d4fb0'; for (const x of [190, 330]) { g.beginPath(); g.arc(x, 210, 46, 0, 7); g.fill(); } }));
    add(new THREE.PlaneGeometry(3.8, 3.8), new THREE.MeshBasicMaterial({ map: vista }), 0, 2, D / 2 - .21, { ry: PI, cast: false });
    const rev = new THREE.Group(); rev.position.set(0, 0, D / 2 - 1.3); scene.add(rev); rev.userData.dyn = true;
    for (let i = 0; i < 4; i++) { const wng = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3.1).translate(.55, 1.6, 0), glass); wng.rotation.y = i * PI / 2; rev.add(wng); const f2 = new THREE.Mesh(RB(1.1, .06, .06).translate(.55, 3.15, 0), goldM); f2.rotation.y = i * PI / 2; rev.add(f2); }
    rev.add(new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 3.2, 10).translate(0, 1.6, 0), goldM));
    add(new THREE.CylinderGeometry(1.2, 1.2, .2, 32), goldM, 0, 3.3, D / 2 - 1.3, { cast: false }); add(new THREE.TorusGeometry(1.2, .03, 6, 60).rotateX(PI / 2), led, 0, 3.2, D / 2 - 1.3, { cast: false });
    O.anim.push((t) => { rev.rotation.y = t * .35; });
    add(new THREE.PlaneGeometry(2.4, 9).rotateX(-PI / 2), M({ color: 0xcdb894, roughness: .95 }), 0, .012, D / 2 - 7.2, { cast: false });
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) { const z = D / 2 - 3.6 - i * 1.6, x = sx * 1.5; add(new THREE.CylinderGeometry(.05, .05, .95, 10), goldM, x, .5, z); add(new THREE.SphereGeometry(.08, 12, 8), goldM, x, 1, z, { cast: false }); add(new THREE.CylinderGeometry(.18, .2, .05, 16), goldM, x, .03, z, { cast: false }); circ(x, z, .2); }
    const wel = sign('WELCOME TO AROMAKER LONDON', '', 1024, 90, 52); add(new THREE.PlaneGeometry(4.6, .4), M({ map: wel, emissive: 0xffffff, emissiveMap: wel, emissiveIntensity: .6 }), 0, 4.75, D / 2 - .22, { ry: PI, cast: false }); }
  const ex = T.tex(T.sign('出口 · 返回倫敦街區', { w: 640, h: 110, font: '700 52px "Noto Sans TC",sans-serif', bg: '#0a0a0d', fg: '#d9b878' }));
  add(new THREE.PlaneGeometry(2.8, .48), M({ map: ex, emissive: 0xffffff, emissiveMap: ex, emissiveIntensity: .8 }), 0, 4.2, D / 2 - .23, { ry: PI, cast: false });
  O.spots.exit = V(0, 0, D / 2 - 2.8); O.spawn = V(0, 0, D / 2 - 5.6); O.exitZ = D / 2 - 2.1; O.camZ = D / 2 - 2.4;

  /* ---------- light ---------- */
  scene.add(new THREE.HemisphereLight(0xf2e8ff, 0x3a3040, .7));
  const dl = new THREE.DirectionalLight(0xffd8c4, .65); dl.position.set(-12, 34, -30); dl.castShadow = true;
  dl.shadow.mapSize.set(2048, 2048); Object.assign(dl.shadow.camera, { left: -26, right: 26, top: 46, bottom: -46, near: 1, far: 100 }); dl.shadow.bias = -.0006; dl.shadow.normalBias = .04;
  scene.add(dl); O.sun = dl;
  for (const z of [-26, 26]) { const pl = new THREE.PointLight(0xfff0dc, 14, 34, 1.3); pl.position.set(0, 9, z); scene.add(pl); }
  scene.add(new THREE.AmbientLight(0xfff4e6, .25));

  /* ---------- navigation ---------- */
  const free = (x, z, m = .9) => !O.circles.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + m) && !O.colliders.some((b) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m);
  for (let z = -34; z <= 36; z += 3) for (const x of [-8.8, -5.8, -2.4, 0, 2.4, 5.8, 8.8]) if (free(x, z)) O.nav.push(new THREE.Vector2(x, z));
  O.bounds = (x, z) => [Math.max(-XF + .45, Math.min(XF - .45, x)), Math.max(-D / 2 + .6, Math.min(D / 2 - .5, z))];
  { let k = 0, t0 = 0; O.anim.push((t) => { if (!t0) t0 = t; const ph = (t - t0) % 7; if (ph < (O._ph || 0)) { k++; for (const sc of screens) { sc.m.emissiveMap = CAMP[(sc.i + k) % 5]; sc.m.needsUpdate = true; } } O._ph = ph; const f = ph < .5 ? ph / .5 : ph > 6.5 ? (7 - ph) / .5 : 1; for (const sc of screens) sc.m.emissiveIntensity = .92 * f; }); }
  O.batch = mergeStatic(scene);
  try { const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }); const cc = new THREE.CubeCamera(.3, 140, rt); cc.position.set(SAL.atelier.U(4.5), 2.2, SAL.atelier.zc - 1);
    const hide = [O.mirror, O.floorMirror].filter(Boolean); hide.forEach((m) => m.visible = false); scene.add(cc); cc.update(renderer, scene); scene.remove(cc); hide.forEach((m) => m.visible = true);
    const env = pm.fromCubemap(rt.texture).texture; scene.environment = env; scene.environmentIntensity = .85; rt.dispose(); } catch (e) { console.warn('env capture', e); }
  O.L = XF * 2; O.D = D; O.H = ROOF; O.name = 'AROMAKER LONDON 購物中心';
  return O;
}
