import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from './tex.js';
import { mergeStatic } from './batch.js';
import { rng, wisteriaGeo } from './mallkit.js';
const PI = Math.PI;

/* AROMAKER 香料莊園 — a Cotswolds estate at golden hour: the player's own garden beds, lavender field,
   rose wall, glass orangery, copper still in the distillery barn, seed shop and tea house. */
export const PLOT_COLS = [-14.5, -11.5, -8.5, -5.5], PLOT_ROWS = [1, 3.6, 6.2, 8.8, 11.4, 14];

export function buildEstate(renderer, goldM) {
  const scene = new THREE.Scene();
  const O = { scene, colliders: [], circles: [], spots: {}, anim: [], plots: [], lamps: [], L: 68, D: 68, H: 30 };
  const M = (o) => new THREE.MeshStandardMaterial(o);
  const add = (g, m, x, y, z, { cast = true, recv = true, ry = 0 } = {}) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = cast; o.receiveShadow = recv; scene.add(o); return o; };
  const box = (x0, x1, z0, z1) => O.colliders.push({ x0, x1, z0, z1, y1: 3 });
  const tmp = new THREE.Object3D();
  const mtx = (x, y, z, ry = 0, s = 1, sy) => { tmp.position.set(x, y, z); tmp.rotation.set(0, ry, 0); tmp.scale.set(s, sy ?? s, s); tmp.updateMatrix(); return tmp.matrix.clone(); };
  const inst = (geo, mat, list, { cast = true } = {}) => { const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = cast; im.receiveShadow = true; scene.add(im); return im; };
  const r = rng(29);
  const RB = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  /* ---------- sky, light, haze ---------- */
  const skyM = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: {},
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec3 vP; void main(){ float h = vP.y; vec3 hor = vec3(1.0, .78, .55), mid = vec3(.86, .66, .78), top = vec3(.42, .40, .66); vec3 c = mix(hor, mid, smoothstep(.0, .18, h)); c = mix(c, top, smoothstep(.18, .65, h)); float sun = pow(max(0., dot(vP, normalize(vec3(-.8, .12, -.3)))), 64.); c += vec3(1., .82, .55) * sun * .9; gl_FragColor = vec4(c, 1.); }' });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), skyM); sky.userData.dyn = true; scene.add(sky);
  scene.fog = new THREE.Fog(0xe9c6a8, 45, 190);
  scene.add(new THREE.HemisphereLight(0xffe6c8, 0x5a6a3a, .9));
  const sun = new THREE.DirectionalLight(0xffd3a0, 2.4); sun.position.set(-40, 26, -14); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 120 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  scene.add(sun, sun.target); O.sun = sun;

  /* ---------- ground: meadow, gravel paths, rolling hills beyond ---------- */
  const grassT = T.tex(T.canvas(512, 512, (g, w, h) => { g.fillStyle = '#6f8a45'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const v = r(); g.fillStyle = `rgba(${90 + v * 70},${120 + v * 60},${50 + v * 30},.5)`; g.fillRect(r() * w, r() * h, 1.5, 3 + r() * 4); } }), { rep: [24, 24] });
  add(new THREE.PlaneGeometry(80, 80).rotateX(-PI / 2), M({ map: grassT, roughness: .95 }), 0, 0, 0, { cast: false });
  const gravelT = T.tex(T.canvas(256, 256, (g, w, h) => { g.fillStyle = '#cdb994'; g.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { const v = 170 + r() * 70; g.fillStyle = `rgb(${v},${v - 14},${v - 40})`; g.beginPath(); g.arc(r() * w, r() * h, .6 + r() * 1.6, 0, PI * 2); g.fill(); } }), { rep: [2, 20] });
  const gravel = M({ map: gravelT, roughness: 1 });
  add(new THREE.PlaneGeometry(3.2, 56).rotateX(-PI / 2), gravel, 0, .012, 4, { cast: false });
  add(new THREE.PlaneGeometry(36, 2.4).rotateX(-PI / 2), gravel, -2, .013, 17.4, { cast: false });
  add(new THREE.PlaneGeometry(2.2, 20).rotateX(-PI / 2), gravel, -17, .012, 7.5, { cast: false });
  add(new THREE.PlaneGeometry(22, 2.2).rotateX(-PI / 2), gravel, 9, .013, -4.6, { cast: false });
  { // hills: a ring of soft green hills outside the walls
    const g = new THREE.PlaneGeometry(420, 420, 90, 90).rotateX(-PI / 2), p = g.attributes.position;
    const hy = (x, z) => THREE.MathUtils.smoothstep(Math.hypot(x, z), 42, 80) * (6 + Math.sin(x * .03) * 5 + Math.cos(z * .025 + 1) * 6 + Math.sin((x + z) * .07) * 1.5) - .2;
    for (let i = 0; i < p.count; i++) p.setY(i, hy(p.getX(i), p.getZ(i)));
    g.computeVertexNormals(); add(g, M({ color: 0x7d9650, roughness: 1 }), 0, 0, 0, { cast: false });
    // hedgerows on the hills
    const hedges = []; for (let i = 0; i < 70; i++) { const a = r() * PI * 2, d = 55 + r() * 90, x = Math.cos(a) * d, z = Math.sin(a) * d; hedges.push(mtx(x, hy(x, z) + .6, z, r() * PI, 2 + r() * 3, 1 + r() * .6)); }
    inst(new THREE.IcosahedronGeometry(1, 2), M({ color: 0x4f6e36, roughness: 1 }), hedges, { cast: false });
  }

  /* ---------- dry-stone boundary walls & gate ---------- */
  const stoneDraw = (g, w, h) => { g.fillStyle = '#a89270'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) for (let x = (y / 8) % 2 * 7; x < w; x += 13 + r() * 9) { const v = 178 + r() * 40; g.fillStyle = `rgb(${v + 14},${v + 2},${v - 30})`; g.fillRect(x, y + 1, 11 + r() * 7, 6.5); } };
  const stoneT = T.tex(T.canvas(256, 128, stoneDraw), { rep: [8, 1] }), houseT = T.tex(T.canvas(256, 256, stoneDraw), { rep: [2, 1.4] });
  const stone = M({ map: stoneT, roughness: .95 });
  const wall = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0); add(RB(L, 1.1, .6), stone, (x0 + x1) / 2, .55, (z0 + z1) / 2, { ry: -Math.atan2(z1 - z0, x1 - x0) });
    add(RB(L, .14, .7), M({ color: 0x8f7a55, roughness: 1 }), (x0 + x1) / 2, 1.16, (z0 + z1) / 2, { ry: -Math.atan2(z1 - z0, x1 - x0), cast: false }); };
  wall(-34, -34, 34, -34); wall(-34, -34, -34, 34); wall(34, -34, 34, 34); wall(-34, 34, -2.2, 34); wall(2.2, 34, 34, 34);
  // gate posts + sign
  for (const s of [-1, 1]) add(RB(.6, 2.2, .6), stone, s * 2.4, 1.1, 34);
  add(RB(5.6, .6, .1), M({ map: T.tex(T.sign('AROMAKER ESTATE · COTSWOLDS', { bg: '#23331f', fg: '#e8d3a0', font: '600 92px "Cormorant Garamond", serif' })), roughness: .6 }), 0, 2.55, 34.1, { cast: false });
  O.spots.exit = new THREE.Vector3(0, 0, 31.6); O.spawn = new THREE.Vector3(0, 0, 29.4);
  // vintage estate car at the gate (the shuttle back to London)
  { const g = new THREE.Group(); g.position.set(5.2, 0, 31); g.rotation.y = -PI / 2; scene.add(g);
    const body = M({ color: 0x2f4a36, roughness: .35, metalness: .3 }), chrome = M({ color: 0xdedede, metalness: .9, roughness: .2 });
    const p = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); };
    p(RB(3.6, .7, 1.6), body, 0, .7, 0); p(RB(1.9, .65, 1.45), body, -.35, 1.35, 0); p(RB(1.8, .5, 1.47), M({ color: 0x9fb3c0, roughness: .1, metalness: .4 }), -.35, 1.38, 0);
    for (const [x, z] of [[1.2, .8], [1.2, -.8], [-1.2, .8], [-1.2, -.8]]) p(new THREE.CylinderGeometry(.38, .38, .25, 18).rotateX(PI / 2), M({ color: 0x1a1a1a, roughness: .8 }), x, .38, z);
    p(RB(.08, .4, 1.4), chrome, 1.82, .7, 0); O.circles.push({ x: 5.2, z: 31, r: 1.9 }); }

  /* ---------- player garden: 24 raised beds (4 × 6) ---------- */
  const woodM = M({ color: 0x7a5a3a, roughness: .9 }), soilM = M({ color: 0x4a3424, roughness: 1 });
  const frame = mergeGeometries([RB(2.3, .32, .12).translate(0, .16, .62), RB(2.3, .32, .12).translate(0, .16, -.62), RB(.12, .32, 1.36).translate(1.12, .16, 0), RB(.12, .32, 1.36).translate(-1.12, .16, 0)]);
  const frames = [], soils = [];
  PLOT_ROWS.forEach((z, ri) => PLOT_COLS.forEach((x, ci) => { const i = ri * PLOT_COLS.length + ci; frames.push(mtx(x, 0, z)); soils.push(mtx(x, .27, z)); box(x - 1.18, x + 1.18, z - .68, z + .68);
    const g = new THREE.Group(); g.position.set(x, .3, z); g.userData.dyn = true; scene.add(g); O.plots.push({ i, x, z, g, key: '' }); }));
  inst(frame, woodM, frames); inst(RB(2.14, .06, 1.16), soilM, soils, { cast: false });
  // little slate labels at the head of each bed
  const tagG = RB(.36, .24, .03), tags = O.plots.map(p => mtx(p.x - 1.3, .45, p.z, PI / 2)); inst(tagG, M({ color: 0x2c2c30, roughness: .6 }), tags, { cast: false });
  O.spots.garden = new THREE.Vector3(-10, 0, 7.5);

  /* plant visuals by kind & stage, built from shared parts */
  const leafM = M({ color: 0x4f7a3a, roughness: .85, flatShading: true }), stemM = M({ color: 0x5c7a3c, roughness: .9 });
  const moundG = new THREE.SphereGeometry(.13, 8, 6, 0, PI * 2, 0, PI / 2), sproutG = new THREE.ConeGeometry(.07, .22, 5), bushG = new THREE.IcosahedronGeometry(.24, 1), blobG = new THREE.IcosahedronGeometry(.07, 1), spikeG = new THREE.ConeGeometry(.04, .5, 4);
  const wisG = wisteriaGeo(7, { n: 5, R: .16, L: [.18, .32], leaves: 3 }).rotateX(PI).translate(0, .05, 0), wisM = M({ vertexColors: true, roughness: .8 });
  const coverM = M({ color: 0x9c8a6c, roughness: 1 });
  const flowerM = {}; const fm = (hex, glow) => { const k = hex + (glow ? 'g' : ''); return flowerM[k] || (flowerM[k] = M({ color: hex, roughness: .6, emissive: glow ? hex : 0x000000, emissiveIntensity: glow ? .35 : 0 })); };
  const SPOTS6 = [[-.7, -.3], [0, -.3], [.7, -.3], [-.7, .3], [0, .3], [.7, .3]];
  O.setPlot = (i, st) => {
    const P = O.plots[i]; const key = st ? `${st.lock ? 'L' : ''}${st.kind || ''}${st.stage ?? ''}${st.ready ? 'r' : ''}` : ''; if (P.key === key) return; P.key = key;
    while (P.g.children.length) P.g.remove(P.g.children[0]);
    if (!st) return;
    if (st.lock) { const c = new THREE.Mesh(RB(2.1, .12, 1.12), coverM); c.position.y = .06; P.g.add(c); return; }
    const col = new THREE.Color(st.color || '#ffffff').getHex();
    for (const [sx, sz] of SPOTS6) {
      const q = new THREE.Group(); q.position.set(sx, 0, sz); q.rotation.y = (sx * 7 + sz * 13) % PI; P.g.add(q);
      if (st.stage === 0) { q.add(new THREE.Mesh(moundG, soilM)); continue; }
      if (st.stage === 1) { for (const a of [0, 2.1, 4.2]) { const s = new THREE.Mesh(sproutG, leafM); s.position.set(Math.cos(a) * .05, .1, Math.sin(a) * .05); s.rotation.z = Math.cos(a) * .3; q.add(s); } continue; }
      const sc = st.stage === 2 ? .7 : 1;
      if (st.kind === 'orris') { for (let k = 0; k < 5; k++) { const s = new THREE.Mesh(spikeG, leafM); s.position.set((k - 2) * .04, .25 * sc, 0); s.rotation.z = (k - 2) * .15; s.scale.setScalar(sc); q.add(s); } }
      else if (st.kind === 'wisteria') { const t = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .7, 4), stemM); t.position.y = .35; q.add(t); const b = new THREE.Mesh(bushG, leafM); b.scale.set(.7, .35, .7); b.position.y = .7; q.add(b); }
      else { const b = new THREE.Mesh(bushG, leafM); b.scale.set(sc, sc * (st.tree ? 1.2 : .9), sc); b.position.y = .22 * sc + (st.tree ? .25 : 0); q.add(b); if (st.tree) { const t = new THREE.Mesh(new THREE.CylinderGeometry(.03, .04, .35, 5), M({ color: 0x5a4030 })); t.position.y = .17; q.add(t); } }
      if (st.stage >= 3) {
        if (st.kind === 'wisteria') { const w = new THREE.Mesh(wisG, wisM); w.position.y = .62; w.scale.setScalar(st.ready ? 1.1 : .8); q.add(w); }
        else { const n = st.ready ? 7 : 4; for (let k = 0; k < n; k++) { const a = k / n * PI * 2 + sx, rr = .16; const f = new THREE.Mesh(blobG, fm(col, st.ready)); f.position.set(Math.cos(a) * rr, (st.kind === 'orris' ? .48 : st.tree ? .6 : .36) + (k % 2) * .06, Math.sin(a) * rr); q.add(f); } }
      } else if (st.stage === 2 && st.kind !== 'orris') { for (let k = 0; k < 3; k++) { const f = new THREE.Mesh(blobG, fm(0x7a9a5a, false)); f.scale.setScalar(.6); f.position.set(Math.cos(k * 2) * .14, .3, Math.sin(k * 2) * .14); q.add(f); } }
    }
    if (st.ready) { const glow = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.25, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: .5, depthWrite: false })); glow.scale.set(1.05, 1, .6); glow.position.y = .02; P.g.add(glow); }
  };

  /* ---------- lavender field (east) ---------- */
  { const bush = mergeGeometries([new THREE.IcosahedronGeometry(.32, 1).scale(1, .55, 1).translate(0, .16, 0)]), bm = M({ color: 0x5e7a4a, roughness: .95, flatShading: true });
    const spike = new THREE.CylinderGeometry(.03, .045, .28, 5).translate(0, .44, 0), sm = M({ color: 0x8f72c8, roughness: .7, emissive: 0x3a2a66, emissiveIntensity: .25 });
    const bl = [], sl = [];
    for (let z = -1; z <= 21; z += 1.3) for (let x = 7; x <= 30; x += .75) { const jx = x + (r() - .5) * .2; bl.push(mtx(jx, 0, z, r() * PI, .9 + r() * .3)); for (let k = 0; k < 3; k++) sl.push(mtx(jx + (r() - .5) * .3, 0, z + (r() - .5) * .25, 0, .9 + r() * .3)); }
    inst(bush, bm, bl, { cast: false }); inst(spike, sm, sl, { cast: false });
    O.spots.lavender = new THREE.Vector3(6, 0, 10); }

  /* ---------- rose wall (north of the garden) ---------- */
  wall(-20, -2.6, -3, -2.6);
  { const roses = []; for (let x = -19.6; x < -3.4; x += .3) for (let k = 0; k < 3; k++) roses.push(mtx(x + r() * .2, .5 + r() * .9, -2.15 + r() * .1, 0, .7 + r() * .6));
    inst(new THREE.IcosahedronGeometry(.075, 2), M({ color: 0xe87a98, roughness: .5 }), roses, { cast: false });
    const leaves = []; for (let x = -19.6; x < -3.4; x += .45) leaves.push(mtx(x, .9, -2.2, 0, 1)); inst(new THREE.IcosahedronGeometry(.3, 2).scale(1, 1.4, .4), M({ color: 0x3f6a32, roughness: .9 }), leaves, { cast: false }); }

  /* ---------- Cotswold cottages ---------- */
  const honey = M({ map: houseT, color: 0xf6e6c6, roughness: .9 }), slateR = M({ color: 0x5a5c62, roughness: .75, flatShading: true }), winM = M({ color: 0x2a2418, emissive: 0xffc77a, emissiveIntensity: 1.1 }), doorM = M({ color: 0x3e5a48, roughness: .5 });
  const cottage = (x, z, w, d, ry, signText) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    const P = (geo, m, px, py, pz, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.rotation.z = rz; o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
    P(RB(w, 3, d), honey, 0, 1.5, 0);
    const roof = new THREE.BufferGeometry(); const hw = w / 2 + .3, hd = d / 2 + .3, ry2 = 2.4; roof.setAttribute('position', new THREE.Float32BufferAttribute([-hw, 0, hd, hw, 0, hd, 0, ry2, hd, -hw, 0, -hd, 0, ry2, -hd, hw, 0, -hd, -hw, 0, hd, 0, ry2, hd, 0, ry2, -hd, -hw, 0, hd, 0, ry2, -hd, -hw, 0, -hd, hw, 0, hd, hw, 0, -hd, 0, ry2, -hd, hw, 0, hd, 0, ry2, -hd, 0, ry2, hd], 3)); roof.computeVertexNormals();
    const rf = new THREE.Mesh(roof, slateR); rf.position.y = 3; rf.castShadow = true; g.add(rf);
    P(RB(.6, 1.6, .6), honey, w * .3, 4.4, 0);
    for (const s of [-1, 1]) P(RB(.8, .8, .06), winM, s * w * .28, 1.9, d / 2 + .02);
    P(RB(.9, 1.7, .06), doorM, 0, .85, d / 2 + .02);
    if (signText) { const sg = P(RB(1.8, .5, .06), M({ map: T.tex(T.sign(signText, { w: 1024, h: 256, bg: '#23331f', fg: '#e8d3a0', font: '600 96px "Noto Sans TC", sans-serif' })), roughness: .6 }), 0, 2.55, d / 2 + .06); sg.castShadow = false; }
    const c = Math.cos(ry), s = Math.sin(ry), ex = Math.abs(w / 2 * c) + Math.abs(d / 2 * s), ez = Math.abs(w / 2 * s) + Math.abs(d / 2 * c); box(x - ex, x + ex, z - ez, z + ez);
    return g;
  };
  cottage(-8, 25.5, 6, 4.2, 0, '種子舖 · SEED SHOP'); O.spots.seed = new THREE.Vector3(-8, 0, 22.4);
  cottage(9.5, 25.5, 6.4, 4.2, 0, '莊園茶屋 · TEA HOUSE'); O.spots.tea = new THREE.Vector3(9.5, 0, 21.6);
  cottage(-26, -24, 7, 4.6, .3); cottage(22, -26, 6, 4.4, -.2); cottage(27, 26, 5, 4, -PI / 2);
  // seed stall
  add(RB(2.4, .9, .7), woodM, -8, .45, 21.4); box(-9.2, -6.8, 21.05, 21.75);
  { const pk = []; for (let i = 0; i < 10; i++) pk.push(mtx(-9 + i * .22, .96, 21.3 + (i % 2) * .15, 0, 1)); inst(RB(.16, .12, .04), M({ color: 0xe8d3a0, roughness: .7 }), pk, { cast: false }); }
  // tea house tables
  for (const [tx, tz] of [[7.4, 20], [11.6, 20]]) { add(new THREE.CylinderGeometry(.5, .5, .05, 24), M({ color: 0xf2ece0, roughness: .5 }), tx, .76, tz); add(new THREE.CylinderGeometry(.05, .05, .74, 8), woodM, tx, .37, tz); O.circles.push({ x: tx, z: tz, r: .6 });
    for (const s of [-1, 1]) { add(RB(.45, .45, .45), M({ color: 0x8a6a4a, roughness: .8 }), tx + s * .85, .23, tz); } }
  O.seats = [[6.55, 20, PI / 2], [8.25, 20, -PI / 2], [10.75, 20, PI / 2], [12.45, 20, -PI / 2]];

  /* ---------- glass orangery (greenhouse, west) ---------- */
  { const gx = -24, gz = 10, w = 8, d = 12, h = 3.2, frameM = M({ color: 0xf4f1ea, roughness: .35 }), glassM = new THREE.MeshPhysicalMaterial({ color: 0xdfeee8, transparent: true, opacity: .18, roughness: .05, metalness: 0, depthWrite: false, side: THREE.DoubleSide });
    add(RB(w, .4, d), stone, gx, .2, gz);
    for (const [sx, sw, sd] of [[0, w, .06], [0, w, .06]]) { } // (kept simple below)
    for (let i = 0; i <= 6; i++) { const z = gz - d / 2 + i * d / 6; for (const s of [-1, 1]) add(RB(.08, h, .08), frameM, gx + s * w / 2, .4 + h / 2, z, { cast: false }); }
    for (const s of [-1, 1]) { add(new THREE.PlaneGeometry(d, h), glassM, gx + s * w / 2, .4 + h / 2, gz, { ry: PI / 2, cast: false }); }
    for (const s of [-1, 1]) add(new THREE.PlaneGeometry(w, h), glassM, gx, .4 + h / 2, gz + s * d / 2, { cast: false });
    for (const s of [-1, 1]) { const rf = add(new THREE.PlaneGeometry(d, w * .62), glassM, gx + s * w * .25, .4 + h + .9, gz, { ry: PI / 2, cast: false }); rf.rotation.set(0, PI / 2, 0); rf.rotateX(s * -.55 + (s > 0 ? 0 : 0)); }
    add(RB(.1, .1, d), frameM, gx, .4 + h + 1.8, gz, { cast: false }); for (const s of [-1, 1]) add(RB(.1, .1, d), frameM, gx + s * w / 2, .4 + h, gz, { cast: false });
    // citrus trees inside
    const trees = [], fruits = []; for (let k = 0; k < 6; k++) { const tx = gx + (k % 2 ? 1.6 : -1.6), tz = gz - 4 + Math.floor(k / 2) * 4; trees.push(mtx(tx, 1.7, tz, 0, 1)); for (let f = 0; f < 8; f++) { const a = f / 8 * PI * 2; fruits.push(mtx(tx + Math.cos(a) * .55, 1.6 + (f % 3) * .25, tz + Math.sin(a) * .55, 0, 1)); } add(new THREE.CylinderGeometry(.35, .28, .5, 12), M({ color: 0xb4664a, roughness: .8 }), tx, .65, tz); }
    inst(new THREE.IcosahedronGeometry(.75, 1), M({ color: 0x3f6e34, roughness: .85, flatShading: true }), trees); inst(new THREE.SphereGeometry(.09, 8, 6), M({ color: 0xf2c94a, roughness: .5 }), fruits, { cast: false });
    box(gx - w / 2 - .1, gx + w / 2 + .1, gz - d / 2 - .1, gz + d / 2 + .1); O.spots.greenhouse = new THREE.Vector3(gx + w / 2 + 1.2, 0, gz); }

  /* ---------- distillery barn + copper still (north-east) ---------- */
  { const bx = 12, bz = -13, w = 10, d = 7, timber = M({ color: 0x6a4a30, roughness: .85 }), barnM = M({ map: houseT, color: 0xf0dcb8, roughness: .95 });
    add(RB(w, 3.4, .4), barnM, bx, 1.7, bz - d / 2); for (const s of [-1, 1]) add(RB(.4, 3.4, d), barnM, bx + s * w / 2, 1.7, bz);
    for (let i = 0; i <= 4; i++) add(RB(.3, 3.4, .3), timber, bx - w / 2 + i * w / 4, 1.7, bz + d / 2, { cast: true });
    const roof = mergeGeometries([RB(w + 1, .15, d * .62).rotateX(.55).translate(0, 4.1, d * .25 - .2), RB(w + 1, .15, d * .62).rotateX(-.55).translate(0, 4.1, -d * .25 + .2)]);
    add(roof, slateR, bx, 0, bz);
    box(bx - w / 2 - .2, bx + w / 2 + .2, bz - d / 2 - .2, bz - d / 2 + .3); box(bx - w / 2 - .2, bx - w / 2 + .3, bz - d / 2, bz + d / 2); box(bx + w / 2 - .3, bx + w / 2 + .2, bz - d / 2, bz + d / 2);
    // copper alembic in front of the barn
    const cu = new THREE.MeshPhysicalMaterial({ color: 0xc8744a, metalness: .95, roughness: .28, clearcoat: .5 }), sx = 12, sz = -7.6;
    add(new THREE.CylinderGeometry(.9, 1, .5, 24), M({ map: stoneT, roughness: .95 }), sx, .25, sz);
    add(new THREE.SphereGeometry(.85, 24, 16), cu, sx, 1.2, sz); add(new THREE.CylinderGeometry(.18, .45, .7, 20), cu, sx, 2.15, sz);
    const neck = new THREE.CatmullRomCurve3([new THREE.Vector3(sx, 2.5, sz), new THREE.Vector3(sx + .5, 2.75, sz), new THREE.Vector3(sx + 1.4, 2.1, sz), new THREE.Vector3(sx + 1.8, 1.2, sz)]);
    add(new THREE.TubeGeometry(neck, 24, .07, 8), cu, 0, 0, 0); add(new THREE.CylinderGeometry(.35, .35, 1.1, 18), cu, sx + 1.9, .75, sz);
    O.circles.push({ x: sx, z: sz, r: 1.1 }, { x: sx + 1.9, z: sz, r: .45 });
    O.spots.still = new THREE.Vector3(sx, 0, sz + 2);
    // steam
    const steam = []; const sm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .0, depthWrite: false });
    for (let i = 0; i < 8; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(.18, 8, 6), sm.clone()); s.userData.dyn = true; scene.add(s); steam.push(s); }
    O.steamOn = 0; O.anim.push((t, dt) => { O.steamOn = Math.max(0, O.steamOn - dt); steam.forEach((s, i) => { const u = (t * .4 + i / 8) % 1; s.position.set(sx + 1.9 + Math.sin(i * 3 + t) * .2 * u, 1.4 + u * 2.2, sz + Math.cos(i * 2) * .2 * u); s.scale.setScalar(.6 + u * 1.6); s.material.opacity = (O.steamOn > 0 ? .5 : .12) * (1 - u); }); });
    // drying racks
    const racks = []; for (let i = 0; i < 4; i++) racks.push(mtx(bx - 3.6 + i * 2.4, 2.6, bz - 1.5, 0, 1)); inst(RB(1.8, .05, .05), timber, racks, { cast: false });
    const bunch = []; for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) bunch.push(mtx(bx - 4.3 + i * 2.4 + k * .28, 2.35, bz - 1.5, 0, 1)); inst(new THREE.ConeGeometry(.07, .4, 5).rotateX(PI), M({ color: 0x8f72c8, roughness: .8 }), bunch, { cast: false }); }

  /* ---------- trees, hedges, sheep, lamps ---------- */
  { const trunks = [], crowns = []; for (const [x, z, s] of [[-30, 22, 1.3], [-30, -6, 1.1], [30, -12, 1.4], [-18, -28, 1.2], [4, -28, 1.5], [24, 4, 1], [-30, 30, 1], [18, 30, .9], [-2, -22, 1.1]]) { trunks.push(mtx(x, 1.6 * s, z, 0, s)); crowns.push(mtx(x, 4.3 * s, z, r() * PI, s)); O.circles.push({ x, z, r: .5 * s }); }
    inst(new THREE.CylinderGeometry(.28, .45, 3.2, 8), M({ color: 0x5a4434, roughness: .9 }), trunks); inst(mergeGeometries([new THREE.IcosahedronGeometry(2.1, 2), new THREE.IcosahedronGeometry(1.6, 2).translate(1.4, -.5, .4), new THREE.IcosahedronGeometry(1.5, 2).translate(-1.2, -.3, -.6)]), M({ color: 0x55773c, roughness: .9 }), crowns); }
  { const sheep = [], heads = []; for (let i = 0; i < 9; i++) { const a = r() * PI * 2, d = 50 + r() * 30, x = Math.cos(a) * d, z = Math.sin(a) * d - 10; sheep.push(mtx(x, 2.2 + r() * 2, z, r() * PI, 1)); }
    inst(new THREE.IcosahedronGeometry(.7, 1).scale(1.3, .9, .9), M({ color: 0xf4efe4, roughness: 1, flatShading: true }), sheep, { cast: false }); }
  { const lampP = [[1.9, 26], [-1.9, 18], [1.9, 10], [-1.9, 2], [1.9, -6], [-3, 17.4 + 1.6], [-17, 14], [-17, 1]]; const posts = [], heads = [];
    for (const [x, z] of lampP) { posts.push(mtx(x, 1.3, z, 0, 1)); heads.push(mtx(x, 2.7, z, 0, 1)); O.circles.push({ x, z, r: .18 }); }
    inst(new THREE.CylinderGeometry(.05, .07, 2.6, 6), M({ color: 0x23251f, roughness: .5, metalness: .6 }), posts); inst(RB(.26, .34, .26), M({ color: 0x2a2418, emissive: 0xffc77a, emissiveIntensity: 2 }), heads, { cast: false });
    for (const [x, z] of lampP.slice(0, 4)) { const pl = new THREE.PointLight(0xffc77a, 3, 9, 2); pl.position.set(x, 2.6, z); scene.add(pl); } }

  /* ---------- fireflies / pollen over the lavender ---------- */
  { const n = 160, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos[i * 3] = 6 + r() * 26; pos[i * 3 + 1] = .4 + r() * 1.8; pos[i * 3 + 2] = -2 + r() * 24; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffe6a8, size: .09, transparent: true, opacity: .8, depthWrite: false, blending: THREE.AdditiveBlending })); pts.userData.dyn = true; scene.add(pts);
    O.anim.push((t) => { pts.position.y = Math.sin(t * .7) * .15; pts.material.opacity = .55 + Math.sin(t * 2) * .2; }); }

  O.bounds = (x, z) => [THREE.MathUtils.clamp(x, -33, 33), THREE.MathUtils.clamp(z, -33, 33)];
  O.update = (t, dt) => { for (const f of O.anim) f(t, dt); };
  try { mergeStatic(scene); } catch (e) { }
  return O;
}
