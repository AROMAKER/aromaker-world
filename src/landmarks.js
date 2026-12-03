import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from './tex.js';
const PI = Math.PI;
const { rr, rnd } = T;

export const SHOPS = [
  { name: 'AROMAKER Parfumerie', sub: '倫敦系列香水', col: '#10302a', fg: '#e4c98f', item: 'bottle', bag: 0x10302a },
  { name: 'Mayfair Tailoring', sub: '訂製西服', col: '#1d2a3d', fg: '#e9dcc0', item: 'suit', bag: 0x1d2a3d },
  { name: 'Covent Tea Rooms', sub: '英式下午茶', col: '#2f6f6a', fg: '#f6efe0', item: 'cake', bag: 0x2f6f6a, cafe: true },
  { name: 'Harrow & Co. Books', sub: '書店', col: '#6b1d27', fg: '#f1e2c4', item: 'book', bag: 0x6b1d27 },
  { name: 'Kensington Shoes', sub: '手工皮鞋', col: '#151515', fg: '#e4c98f', item: 'shoe', bag: 0x151515 },
  { name: 'Belgravia Bakery', sub: '烘焙坊', col: '#d99aa6', fg: '#4a1f28', item: 'bread', bag: 0xd99aa6 },
  { name: 'Chelsea Fine Jewels', sub: '珠寶', col: '#2b2b2e', fg: '#e4c98f', item: 'ring', bag: 0x2b2b2e },
  { name: 'Soho Hat Makers', sub: '帽飾', col: '#3c4a3a', fg: '#efe3c8', item: 'hat', bag: 0x3c4a3a },
  { name: 'Notting Hill Antiques', sub: '古董', col: '#7a5a2a', fg: '#f5ead2', item: 'vase', bag: 0x7a5a2a },
  { name: 'Bond Street Leather', sub: '皮件', col: '#3b2518', fg: '#e4c98f', item: 'bag', bag: 0x3b2518 },
];

export function unionFlag(w = 600, h = 300) {
  return T.canvas(w, h, (g) => {
    g.fillStyle = '#012169'; g.fillRect(0, 0, w, h);
    const diag = (wd, col) => { g.strokeStyle = col; g.lineWidth = wd; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke(); };
    diag(h * .2, '#fff');
    g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip();
    g.strokeStyle = '#C8102E'; g.lineWidth = h * .067;
    const o = h * .033; // counterchanged red saltire offsets
    g.beginPath(); g.moveTo(0, 0 + o); g.lineTo(w / 2, h / 2 + o); g.moveTo(w, h - o); g.lineTo(w / 2, h / 2 - o);
    g.moveTo(w, 0 + o); g.lineTo(w / 2, h / 2 + o); g.moveTo(0, h - o); g.lineTo(w / 2, h / 2 - o); g.stroke(); g.restore();
    g.fillStyle = '#fff'; g.fillRect(w / 2 - h / 6, 0, h / 3, h); g.fillRect(0, h / 2 - h / 6, w, h / 3);
    g.fillStyle = '#C8102E'; g.fillRect(w / 2 - h / 10, 0, h / 5, h); g.fillRect(0, h / 2 - h / 10, w, h / 5);
  });
}

export function buildLandmarks(root, X) {
  const { M, mesh, box, nightMat, goldM, stoneM, ironM, slateM, W, terrace } = X;
  const tmp = new THREE.Object3D();
  const add = (g, m, x, y, z, ry = 0, o = {}) => { const me = mesh(g, m, o); me.position.set(x, y, z); me.rotation.y = ry; root.add(me); return me; };
  const portland = M({ color: 0xe4dccb, roughness: .85 });
  const flagTex = T.tex(unionFlag(), { rep: [1, 1] });
  const flagMats = [];
  const flagMat = () => { const m = M({ map: flagTex, side: THREE.DoubleSide, roughness: .8 }); m.onBeforeCompile = (sh) => { sh.uniforms.uT = W.timeU; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat k = uv.x; transformed.z += sin(uv.x*7.0 - uT*5.0 + position.y*2.0) * .12 * k * (abs(position.x)+.3);'); }; flagMats.push(m); return m; };
  W.timeU = { value: 0 };
  const flagOn = (x, y, z, ry, w = 2.4, h = 1.2, pole = 0) => {
    if (pole) add(new THREE.CylinderGeometry(.05, .07, pole, 8), M({ color: 0xf2f2f2, roughness: .4 }), x, y - pole / 2 + h / 2 + .2, z);
    const g = new THREE.PlaneGeometry(w, h, 16, 4).translate(w / 2, 0, 0);
    const f = add(g, flagMat(), x, y, z, ry, { cast: true }); return f;
  };

  /* ===== Tower Bridge ===== */
  const tbBlue = M({ color: 0x5f8db4, roughness: .45, metalness: .4 });
  const tsP = T.facadePlain('stone');
  const tbStone = M({ map: T.tex(tsP.col, { rep: [3, 4] }), normalMap: T.tex(tsP.nrm, { srgb: false, rep: [3, 4] }), color: 0xece4d2, roughness: .85 });
  const gwin = nightMat(M({ color: 0x27302f, emissive: 0xffd08a, emissiveIntensity: .02, roughness: .2, metalness: .3 }), 1.2);
  for (const tz of [104, 128]) {
    // piers with the roadway arch between them
    for (const sx of [-1, 1]) { add(new THREE.BoxGeometry(4.8, 10, 10), tbStone, sx * 8.6, 4, tz); box(sx * 8.6 - 2.4, sx * 8.6 + 2.4, tz - 5, tz + 5, 40); }
    const arch = add(new THREE.TorusGeometry(6.2, .9, 8, 28, PI), portland, 0, 7.2, tz); arch.scale.set(1, .55, 5.4);
    // main tower body
    add(new THREE.BoxGeometry(22, 22, 10), tbStone, 0, 21, tz);
    add(new THREE.BoxGeometry(22.6, .7, 10.6), portland, 0, 10.2, tz); add(new THREE.BoxGeometry(22.6, .9, 10.6), portland, 0, 32.2, tz);
    // corner buttress turrets
    for (const [dx, dz] of [[10.6, 4.6], [-10.6, 4.6], [10.6, -4.6], [-10.6, -4.6]]) {
      add(new THREE.CylinderGeometry(1.25, 1.35, 30, 10), tbStone, dx, 17, tz + dz);
      add(new THREE.CylinderGeometry(1.45, 1.45, .6, 10), portland, dx, 32.4, tz + dz);
      add(new THREE.ConeGeometry(1.55, 6, 10), slateM, dx, 35.8, tz + dz); add(new THREE.SphereGeometry(.24, 8, 6), goldM, dx, 39, tz + dz);
    }
    // central spire roof
    add(new THREE.ConeGeometry(8.6, 9, 4), slateM, 0, 37.2, tz, PI / 4).scale.set(1, 1, .55);
    add(new THREE.ConeGeometry(.2, 3, 6), goldM, 0, 43, tz);
    // gothic windows & vertical stone ribs on both river faces
    for (const fz of [-5.02, 5.02]) {
      for (let k = 0; k < 3; k++) for (let c2 = -1; c2 <= 1; c2++) {
        add(new THREE.PlaneGeometry(1.6, 3.6), gwin, c2 * 5, 15 + k * 6, tz + fz, fz > 0 ? 0 : PI, { cast: false });
        const pt = add(new THREE.CircleGeometry(.8, 12, 0, PI), gwin, c2 * 5, 16.8 + k * 6, tz + fz * 1.001, fz > 0 ? 0 : PI, { cast: false }); void pt;
      }
      for (const rx of [-7.5, -2.5, 2.5, 7.5]) add(new THREE.BoxGeometry(.6, 21, .5), portland, rx, 21, tz + fz * 1.02);
    }
    flagOn(0, 42, tz, 0, 3, 1.5, 0);
  }
  // high walkways
  for (const wx of [-5, 5]) { add(new THREE.BoxGeometry(2.6, .8, 14.2), tbBlue, wx, 28.4, 116); add(new THREE.BoxGeometry(2.6, .4, 14.2), tbBlue, wx, 30.6, 116); for (let i = 0; i < 12; i++) { const lz = 109.4 + i * 1.2; add(new THREE.BoxGeometry(.12, 2.2, .12), tbBlue, wx - 1.25, 29.6, lz, 0, { cast: false }); add(new THREE.BoxGeometry(.12, 2.2, .12), tbBlue, wx + 1.25, 29.6, lz, 0, { cast: false }); add(new THREE.BoxGeometry(.1, 2.6, .1), tbBlue, wx - 1.25, 29.6, lz + .6, 0, { cast: false }).rotation.x = .9; } }
  // suspension chains
  for (const sx of [-6.6, 6.6]) {
    const chain = (pts) => { const c = new THREE.CatmullRomCurve3(pts); add(new THREE.TubeGeometry(c, 40, .32, 8), tbBlue, 0, 0, 0); for (let i = 1; i < 12; i++) { const p = c.getPointAt(i / 12); if (p.y > 2) add(new THREE.CylinderGeometry(.05, .05, p.y - .9, 4), tbBlue, p.x, (p.y + .9) / 2, p.z); } };
    chain([new THREE.Vector3(sx, 24, 98.8), new THREE.Vector3(sx, 13, 96), new THREE.Vector3(sx, 4, 92.6), new THREE.Vector3(sx, 1.2, 88)]);
    chain([new THREE.Vector3(sx, 24, 133.2), new THREE.Vector3(sx, 13, 136), new THREE.Vector3(sx, 4, 139.4), new THREE.Vector3(sx, 1.2, 144)]);
    chain([new THREE.Vector3(sx, 24, 109.2), new THREE.Vector3(sx, 15, 113), new THREE.Vector3(sx, 14, 116), new THREE.Vector3(sx, 15, 119), new THREE.Vector3(sx, 24, 122.8)]);
  }
  for (const z of [86.5, 145.5]) for (const sx of [-6.4, 6.4]) { add(new THREE.BoxGeometry(1.4, 2.4, 1.4), tbStone, sx, 1.2, z); add(new THREE.ConeGeometry(1, 1.2, 4), slateM, sx, 3, z, PI / 4); box(sx - .7, sx + .7, z - .7, z + .7, 3); }
  W.spots.towerBridge = new THREE.Vector3(0, 0, 112);

  /* ===== Royal palace with guards ===== */
  const pal = new THREE.Group(); root.add(pal);
  const pAdd = (g, m, x, y, z) => { const me = mesh(g, m); me.position.set(x, y, z); pal.add(me); return me; };
  const pf = T.facadePlain('stone');
  const palM = M({ map: T.tex(pf.col, { rep: [8, 2] }), normalMap: T.tex(pf.nrm, { srgb: false, rep: [8, 2] }), color: 0xf1ead9, roughness: .85 });
  pAdd(new THREE.BoxGeometry(70, 22, 30), palM, -58, 11, -113);
  box(-93, -23, -128, -98, 22);
  pAdd(new THREE.BoxGeometry(71, .9, 31), portland, -58, 22.2, -113);
  // balustrade along roof
  const balG = mergeGeometries([new THREE.CylinderGeometry(.12, .16, .9, 8).translate(0, .45, 0).toNonIndexed()]);
  const bal = new THREE.InstancedMesh(balG, portland, 240); let bi = 0;
  for (let x = -92.5; x <= -23.5; x += .55) { tmp.position.set(x, 22.6, -97.7); tmp.updateMatrix(); bal.setMatrixAt(bi++, tmp.matrix); }
  bal.count = bi; pal.add(bal); pAdd(new THREE.BoxGeometry(70.5, .25, .5), portland, -58, 23.65, -97.7);
  // central portico
  pAdd(new THREE.BoxGeometry(22, 20, 2), portland, -58, 10, -97);
  for (let i = 0; i < 6; i++) { pAdd(new THREE.CylinderGeometry(.62, .7, 14, 18), portland, -66.5 + i * 3.4, 8.6, -95.2); pAdd(new THREE.BoxGeometry(1.7, .6, 1.7), portland, -66.5 + i * 3.4, 15.9, -95.2); pAdd(new THREE.BoxGeometry(1.7, 1.6, 1.7), portland, -66.5 + i * 3.4, .8, -95.2); }
  pAdd(new THREE.BoxGeometry(21, 1.6, 3), portland, -58, 16.9, -95.6);
  const ped = pAdd(new THREE.CylinderGeometry(11.5, 11.5, 2.6, 3, 1), portland, -58, 19, -95.8); ped.rotation.set(PI / 2, 0, PI / 2); ped.scale.set(.42, 1, 1); ped.position.y = 19.4;
  // balcony with red drapery
  pAdd(new THREE.BoxGeometry(10, .3, 1.6), portland, -58, 11.2, -94.4);
  pAdd(new THREE.BoxGeometry(10, .9, .1), M({ color: 0x8e1220, roughness: .8 }), -58, 10.7, -93.6);
  // windows on palace
  const pw = nightMat(M({ color: 0x2a3438, emissive: 0xffc98a, emissiveIntensity: .02, roughness: .15, metalness: .5 }), 1.3);
  for (let fl = 0; fl < 3; fl++) for (let i = 0; i < 18; i++) { const x = -91 + i * 3.9; if (x > -70 && x < -46) continue; pAdd(new THREE.PlaneGeometry(1.5, fl === 1 ? 3 : 2.4), pw, x, 4.5 + fl * 6, -97.98); pAdd(new THREE.BoxGeometry(2.1, .3, .5), portland, x, 4.5 + fl * 6 + (fl === 1 ? 1.9 : 1.6), -97.75); }
  flagOn(-58, 27.5, -112, 0, 4.4, 2.2, 8);
  // fence & gates
  const fenceG = mergeGeometries([new THREE.CylinderGeometry(.035, .035, 2.4, 6).translate(0, 1.2, 0), new THREE.ConeGeometry(.07, .22, 6).translate(0, 2.5, 0)].map(g => g.toNonIndexed()));
  const fence = new THREE.InstancedMesh(fenceG, ironM, 400); const fenceTop = new THREE.InstancedMesh(new THREE.SphereGeometry(.06, 6, 4), goldM, 400); let fi = 0;
  for (let x = -90; x <= -26; x += .3) { tmp.position.set(x, 0, -91); tmp.updateMatrix(); fence.setMatrixAt(fi, tmp.matrix); tmp.position.y = 2.66; tmp.updateMatrix(); fenceTop.setMatrixAt(fi++, tmp.matrix); }
  fence.count = fenceTop.count = fi; pal.add(fence, fenceTop);
  for (const y of [.3, 2.1]) pAdd(new THREE.BoxGeometry(64, .08, .06), ironM, -58, y, -91);
  for (const x of [-66, -50, -90, -26]) { pAdd(new THREE.BoxGeometry(1.3, 3.4, 1.3), portland, x, 1.7, -91); pAdd(new THREE.SphereGeometry(.4, 12, 8), goldM, x, 3.8, -91); }
  // gate golden crest
  const crest = T.tex(T.emblemCanvas('#e2c68b'), { rep: [1, 1] });
  pAdd(new THREE.PlaneGeometry(1.4, 1.75), M({ map: crest, transparent: true, metalness: .8, roughness: .3 }), -58, 3.2, -90.9);
  box(-90.3, -25.7, -91.35, -90.65, 3);
  // sentry boxes
  for (const x of [-61.5, -54.5]) { const sb = new THREE.Group(); sb.position.set(x, 0, -93.2); pal.add(sb); const sbm = M({ color: 0x1c2a26, roughness: .5 });
    for (const [w, h, d, px, py, pz] of [[1.6, 2.8, .1, 0, 1.4, -.75], [.1, 2.8, 1.5, -.8, 1.4, 0], [.1, 2.8, 1.5, .8, 1.4, 0]]) { const me = mesh(new THREE.BoxGeometry(w, h, d), sbm); me.position.set(px, py, pz); sb.add(me); }
    const rf = mesh(new THREE.ConeGeometry(1.25, .9, 4), sbm); rf.position.y = 3.25; rf.rotation.y = PI / 4; sb.add(rf); const tr = mesh(new THREE.BoxGeometry(1.7, .18, 1.6), goldM); tr.position.y = 2.85; sb.add(tr); }
  W.guardSpots = [new THREE.Vector3(-61.5, 0, -92.9), new THREE.Vector3(-54.5, 0, -92.9)];
  W.spots.palace = new THREE.Vector3(-58, 0, -88.5);

  /* ===== Westminster pinnacles on east-north block ===== */
  const pinG = mergeGeometries([new THREE.BoxGeometry(.7, 3, .7).translate(0, 1.5, 0), new THREE.ConeGeometry(.55, 2.6, 4).rotateY(PI / 4).translate(0, 4.3, 0)].map(g => g.toNonIndexed()));
  const pins = new THREE.InstancedMesh(pinG, M({ color: 0xd2c194, roughness: .8 }), 80); let pi = 0;
  for (let z = -89; z <= -43; z += 3.2) { tmp.position.set(80.2, 18.5, z); tmp.updateMatrix(); pins.setMatrixAt(pi++, tmp.matrix); }
  for (let z = -86; z <= -46; z += 10) { tmp.position.set(83, 20, z); tmp.scale.set(1.6, 2, 1.6); tmp.updateMatrix(); pins.setMatrixAt(pi++, tmp.matrix); tmp.scale.set(1, 1, 1); }
  pins.count = pi; pins.castShadow = true; root.add(pins);

  /* ===== Pastel houses + pub (west, south block) ===== */
  const pastel = [0xf2c6cc, 0xbfe0d2, 0xf3e1a6, 0xc9d7ee];
  [[42, 48, 0], [48, 54, 1], [54, 60, 2]].forEach(([z0, z1, i]) => terrace(-96, -54, z0, z1, 15 + i % 2, 'e', 'stucco', false, pastel[i]));
  terrace(-96, -54, 60, 76, 14, 'e', 'brick', 'pub');
  // pub front
  const pubM = M({ color: 0x14241f, roughness: .3, metalness: .2 });
  add(new THREE.BoxGeometry(.5, 3.6, 15.4), pubM, -53.75, 1.8, 68);
  const pubSign = T.tex(T.sign('THE CROWN & ROSE', { w: 1536, h: 160, font: '600 92px "Cormorant Garamond",Georgia,serif', bg: '#14241f', fg: '#e4c98f' }));
  add(new THREE.PlaneGeometry(14, 1.1), M({ map: pubSign, roughness: .5 }), -53.48, 3.15, 68, PI / 2, { cast: false });
  const pubWin = nightMat(M({ color: 0x3a2c1c, emissive: 0xffb75e, emissiveIntensity: .35, roughness: .1, metalness: .3 }), 2.2);
  for (const z of [62.5, 65.6, 70.4, 73.5]) { add(new THREE.PlaneGeometry(2.6, 1.9), pubWin, -53.48, 1.55, z, PI / 2, { cast: false }); add(new THREE.BoxGeometry(.06, 1.9, .06), goldM, -53.45, 1.55, z, 0, { cast: false }); add(new THREE.BoxGeometry(.06, .06, 2.6), goldM, -53.45, 1.55, z, 0, { cast: false }); }
  add(new THREE.PlaneGeometry(1.3, 2.5), M({ color: 0x3a1a14, roughness: .35 }), -53.48, 1.25, 68, PI / 2, { cast: false });
  const hangSign = T.tex(T.canvas(256, 320, (g) => { g.fillStyle = '#14241f'; g.fillRect(0, 0, 256, 320); g.strokeStyle = '#e4c98f'; g.lineWidth = 8; g.strokeRect(10, 10, 236, 300); g.fillStyle = '#b8202e'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(128 + Math.cos(i * 1.256) * 30, 150 + Math.sin(i * 1.256) * 30, 36, 24, i * 1.256, 0, 7); g.fill(); } g.fillStyle = '#e4c98f'; g.beginPath(); g.moveTo(88, 90); g.lineTo(100, 60); g.lineTo(115, 82); g.lineTo(128, 52); g.lineTo(141, 82); g.lineTo(156, 60); g.lineTo(168, 90); g.fill(); g.font = '600 34px Georgia'; g.textAlign = 'center'; g.fillText('EST. 1862', 128, 270); }), { rep: [1, 1] });
  add(new THREE.BoxGeometry(1.6, .06, .06), ironM, -53, 4.2, 60.8); add(new THREE.PlaneGeometry(1, 1.25), M({ map: hangSign, side: THREE.DoubleSide }), -52.6, 3.45, 60.8, 0, { cast: false });
  // pub benches + seats
  W.pubSeats = [];
  const benchWood = M({ color: 0x6b4a31, roughness: .8 });
  for (const z of [63, 67.5, 72]) {
    add(new THREE.BoxGeometry(.9, .06, 2.2), benchWood, -50.6, .74, z); for (const dz of [-.9, .9]) add(new THREE.BoxGeometry(.06, .74, .06), benchWood, -50.6, .37, z + dz);
    for (const dx of [-.75, .75]) { add(new THREE.BoxGeometry(.3, .05, 2.2), benchWood, -50.6 + dx, .45, z); W.pubSeats.push([-50.6 + dx * 1.15, z + rr(-.5, .5), dx > 0 ? -PI / 2 : PI / 2]); }
    X.circlesAdd(-50.6, z - .6, .7); X.circlesAdd(-50.6, z + .6, .7);
    for (let k = 0; k < 2; k++) add(new THREE.CylinderGeometry(.035, .03, .13, 10), M({ color: 0xc27a2a, roughness: .1 }), -50.6 + rr(-.2, .2), .83, z + rr(-.6, .6), 0, { cast: false });
  }
  W.spots.pub = new THREE.Vector3(-51.5, 0, 68);

  /* ===== Shopfronts with projecting display windows along arcade (x=-54) ===== */
  W.shops = [];
  const shopZ = [];
  for (let i = 0; i < 5; i++) shopZ.push(-77.5 + i * 10);
  for (let i = 0; i < 5; i++) shopZ.push(-19.5 + i * 10.6);
  const dispGlass = new THREE.MeshPhysicalMaterial({ color: 0xdfeee9, transparent: true, opacity: .08, roughness: .02, metalness: .1, depthWrite: false, envMapIntensity: 1.6 });
  SHOPS.forEach((s, i) => {
    const z = shopZ[i], fx = -54;
    const c = new THREE.Color(s.col);
    const paint = M({ color: c, roughness: .35, metalness: .15 });
    // shopfront frame (pilasters + fascia)
    add(new THREE.BoxGeometry(.3, 3.6, .4), paint, fx + .15, 1.8, z - 4.2); add(new THREE.BoxGeometry(.3, 3.6, .4), paint, fx + .15, 1.8, z + 4.2);
    add(new THREE.BoxGeometry(.4, .8, 8.8), paint, fx + .2, 3.4, z);
    const sg = T.tex(T.sign(s.name, { w: 1536, h: 150, font: `600 ${s.name.length > 20 ? 78 : 88}px "Cormorant Garamond",Georgia,serif`, bg: s.col, fg: s.fg, border: false }));
    add(new THREE.PlaneGeometry(8.4, .72), nightMat(M({ map: sg, emissiveMap: sg, emissive: 0xffffff, emissiveIntensity: .05, roughness: .5 }), .55), fx + .41, 3.4, z, PI / 2, { cast: false });
    // projecting bay windows either side of the door
    for (const side of [-1, 1]) {
      const wz = z + side * 2.35, wd = 3.1;
      add(new THREE.BoxGeometry(.85, .7, wd), paint, fx + .42, .35, wz);
      add(new THREE.BoxGeometry(.95, .18, wd + .1), paint, fx + .47, 2.88, wz);
      const back = nightMat(M({ color: c.clone().lerp(new THREE.Color(0x3a2a1c), .5), emissive: 0xffd9a0, emissiveIntensity: .06, roughness: .7 }), .7);
      add(new THREE.PlaneGeometry(wd, 2.1), back, fx + .02, 1.75, wz, PI / 2, { cast: false });
      const gl = add(new THREE.BoxGeometry(.8, 2.1, wd), dispGlass, fx + .44, 1.75, wz, 0, { cast: false }); gl.renderOrder = 3;
      for (const dz of [-wd / 2, wd / 2]) add(new THREE.BoxGeometry(.85, 2.2, .07), paint, fx + .42, 1.75, wz + dz);
      add(new THREE.BoxGeometry(.06, .06, wd), paint, fx + .84, 2.3, wz, 0, { cast: false });
      displayItems(s.item, fx + .4, .72, wz, wd, c);
    }
    X.boxAdd(fx, fx + .9, z - 3.95, z - .75, 3); X.boxAdd(fx, fx + .9, z + .75, z + 3.95, 3);
    // door
    add(new THREE.BoxGeometry(.08, 2.6, 1.3), paint, fx + .06, 1.3, z);
    add(new THREE.PlaneGeometry(.9, 1.5), nightMat(M({ color: 0x2a3236, emissive: 0xffd9a0, emissiveIntensity: .3, roughness: .1 }), 1.5), fx + .11, 1.6, z, PI / 2, { cast: false });
    add(new THREE.CircleGeometry(.6, 16, 0, PI), nightMat(M({ color: 0x2a3236, emissive: 0xffd9a0, emissiveIntensity: .3 }), 1.5), fx + .11, 2.62, z, PI / 2, { cast: false });
    W.shops.push({ ...s, door: new THREE.Vector3(fx + 1.1, 0, z), window: new THREE.Vector3(fx + 1.6, 0, z + (rnd() < .5 ? -2.3 : 2.3)), i });
    if (s.cafe) { W.cafeSeats = []; for (const dz of [-6.5, 6.8]) { const tz = z + dz; add(new THREE.CylinderGeometry(.42, .42, .04, 20), M({ color: 0xf2eee6, roughness: .3 }), -51.6, .74, tz); add(new THREE.CylinderGeometry(.04, .2, .72, 8), ironM, -51.6, .36, tz); X.circlesAdd(-51.6, tz, .5);
      for (const s2 of [-1, 1]) { add(new THREE.BoxGeometry(.42, .05, .42), M({ color: 0x2f6f6a, roughness: .5 }), -51.6, .45, tz + s2 * .7); add(new THREE.BoxGeometry(.42, .5, .05), ironM, -51.6, .7, tz + s2 * .9); W.cafeSeats.push([-51.6, tz + s2 * .68, s2 > 0 ? PI : 0]); }
      add(new THREE.CylinderGeometry(.03, .025, .05, 10), M({ color: 0xffffff, roughness: .3 }), -51.5, .78, tz + .1, 0, { cast: false }); } }
  });
  function displayItems(kind, x, y0, z, wd, col) {
    const n = 5;
    for (let k = 0; k < n; k++) {
      const zz = z - wd / 2 + (k + .5) * wd / n, h = y0 + .02;
      let g, m;
      if (kind === 'bottle') { add(new THREE.CylinderGeometry(.1, .11, .26, 14), new THREE.MeshPhysicalMaterial({ color: [0xe9c27a, 0xe7a3b0, 0x9cc4c8, 0x8fae7a, 0xb6a4d4][k], transmission: .5, roughness: .05, thickness: .2 }), x, h + .13 + (k % 2) * .25, zz, 0, { cast: false }); add(new THREE.BoxGeometry(.08, .08, .08), goldM, x, h + .3 + (k % 2) * .25, zz, 0, { cast: false }); add(new THREE.BoxGeometry(.3, (k % 2) * .25 + .01, .3), M({ color: 0x0f2722 }), x, h + (k % 2) * .125, zz, 0, { cast: false }); continue; }
      if (kind === 'suit') { if (k % 2) continue; add(new THREE.CylinderGeometry(.18, .14, .7, 12).scale(1, 1, .7), M({ color: [0x1d2a3d, 0x3a3f46, 0x5a4a3a][k / 2 | 0], roughness: .7 }), x, h + .9, zz, 0, { cast: false }); add(new THREE.CylinderGeometry(.015, .015, .55, 6), goldM, x, h + .28, zz, 0, { cast: false }); add(new THREE.SphereGeometry(.07, 10, 8), M({ color: 0xeeeeee }), x, h + 1.32, zz, 0, { cast: false }); continue; }
      if (kind === 'cake') { add(new THREE.CylinderGeometry(.15, .15, .02, 16), goldM, x, h + .3, zz, 0, { cast: false }); add(new THREE.CylinderGeometry(.12, .12, .12, 16), M({ color: [0xf4d9e2, 0xf6efe0, 0x7a4a2e][k % 3], roughness: .8 }), x, h + .38, zz, 0, { cast: false }); add(new THREE.CylinderGeometry(.01, .01, .3, 6), goldM, x, h + .15, zz, 0, { cast: false }); continue; }
      if (kind === 'book') { for (let b = 0; b < 4; b++) add(new THREE.BoxGeometry(.18, .04, .26), M({ color: [0x6b1d27, 0x1f4a3c, 0x23304a, 0xc9a465][(k + b) % 4], roughness: .8 }), x, h + .02 + b * .04, zz + rr(-.03, .03), 0, { cast: false }); continue; }
      if (kind === 'shoe') { add(new THREE.BoxGeometry(.1, .07, .26), M({ color: [0x3b2518, 0x111111, 0x6b3a1e][k % 3], roughness: .25 }), x, h + .2 + (k % 2) * .2, zz, 0, { cast: false }); add(new THREE.BoxGeometry(.3, .01, .3), M({ color: 0xffffff }), x, h + .16 + (k % 2) * .2, zz, 0, { cast: false }); continue; }
      if (kind === 'bread') { add(new THREE.CapsuleGeometry(.06, .18, 4, 8).rotateZ(PI / 2), M({ color: 0xc58a4a, roughness: .9 }), x, h + .1, zz, 0, { cast: false }); add(new THREE.SphereGeometry(.07, 10, 8), M({ color: 0xe8b0c0, roughness: .8 }), x, h + .3, zz + .06, 0, { cast: false }); continue; }
      if (kind === 'ring') { add(new THREE.CylinderGeometry(.05, .07, .3, 10), M({ color: 0x1a1a1a }), x, h + .15, zz, 0, { cast: false }); add(new THREE.TorusGeometry(.04, .01, 8, 16), goldM, x, h + .35, zz, 0, { cast: false }); continue; }
      if (kind === 'hat') { add(new THREE.CylinderGeometry(.11, .12, .16, 14), M({ color: [0x111111, 0x5a4a3a, 0x7a1e2c][k % 3] }), x, h + .55, zz, 0, { cast: false }); add(new THREE.CylinderGeometry(.2, .2, .015, 16), M({ color: [0x111111, 0x5a4a3a, 0x7a1e2c][k % 3] }), x, h + .47, zz, 0, { cast: false }); add(new THREE.CylinderGeometry(.01, .015, .45, 6), goldM, x, h + .22, zz, 0, { cast: false }); continue; }
      if (kind === 'vase') { add(new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(.08, 0), new THREE.Vector2(.12, .12), new THREE.Vector2(.05, .28), new THREE.Vector2(.07, .34)], 14), M({ color: [0x2a5a8a, 0xe9e2d0, 0x6b3a1e][k % 3], roughness: .3 }), x, h, zz, 0, { cast: false }); continue; }
      if (kind === 'bag') { add(new THREE.BoxGeometry(.12, .2, .26), M({ color: [0x3b2518, 0x111111, 0x7a1e2c][k % 3], roughness: .3 }), x, h + .1, zz, 0, { cast: false }); add(new THREE.TorusGeometry(.07, .01, 4, 10, PI).rotateY(PI / 2), M({ color: 0x111111 }), x, h + .2, zz, 0, { cast: false }); continue; }
    }
  }

  /* ===== Station entrance (south of plaza) ===== */
  const st = new THREE.Group(); st.position.set(-20, 0, 60); root.add(st);
  const stM = M({ color: 0xece5d4, roughness: .8 });
  for (const [w, d, x, z] of [[7, .4, 0, -2], [7, .4, 0, 2], [.4, 4.4, 3.5, 0]]) { const m = mesh(new THREE.BoxGeometry(w, 1.1, d), stM); m.position.set(x, .55, z); st.add(m); }
  const pit = mesh(new THREE.PlaneGeometry(6.6, 3.6), M({ color: 0x15191a, roughness: .9 }), { cast: false }); pit.rotation.x = -PI / 2; pit.position.set(0, .02, 0); st.add(pit);
  for (let i = 0; i < 8; i++) { const step = mesh(new THREE.BoxGeometry(.5, .05, 3.6), M({ color: 0x9a948a }), { cast: false }); step.position.set(-3 + i * .75, .03 - i * .002, 0); st.add(step); }
  const stSign = T.tex(T.sign("ST JAMES'S STATION", { w: 1024, h: 140, font: '700 64px "Noto Sans TC",Arial,sans-serif', bg: '#f4efe4', fg: '#1d2a3d' }));
  for (const z of [-2.6, 2.6]) { const post = mesh(new THREE.CylinderGeometry(.08, .1, 3.4, 8), ironM); post.position.set(-3.2, 1.7, z); st.add(post); }
  const sgm = mesh(new THREE.BoxGeometry(.12, .7, 5.6), M({ color: 0x1d2a3d })); sgm.position.set(-3.2, 3.2, 0); st.add(sgm);
  for (const s of [-1, 1]) { const f = mesh(new THREE.PlaneGeometry(5.4, .62), nightMat(M({ map: stSign, emissiveMap: stSign, emissive: 0xffffff, emissiveIntensity: .1 }), .8), { cast: false }); f.position.set(-3.2 + s * .065, 3.2, 0); f.rotation.y = s * PI / 2; st.add(f); }
  box(-23.7, -16.3, 57.6, 62.4, 1.2);
  W.spots.station = new THREE.Vector3(-25, 0, 60);
  // second phone box next to station
  const red = M({ color: 0xb3121b, roughness: .4 });
  for (const [x, z] of [[-12, 56], [-10.6, 56]]) { const pb = new THREE.Group(); pb.position.set(x, 0, z); root.add(pb); const b = mesh(new THREE.BoxGeometry(1.1, 2.6, 1.1), red); b.position.y = 1.3; pb.add(b); const t2 = mesh(new THREE.BoxGeometry(1.25, .3, 1.25), red); t2.position.y = 2.75; pb.add(t2); const dome = mesh(new THREE.CylinderGeometry(.62, .62, 1.25, 16, 1, false, 0, PI), red); dome.rotation.z = PI / 2; dome.scale.set(1, 1, .35); dome.position.y = 2.9; pb.add(dome);
    for (let k = 0; k < 4; k++) { const p = mesh(new THREE.PlaneGeometry(.78, 1.6), nightMat(M({ color: 0x2a3436, emissive: 0xfff0c8, emissiveIntensity: 0, roughness: .2 }), 1.2), { cast: false }); const a = k * PI / 2; p.position.set(Math.sin(a) * .56, 1.5, Math.cos(a) * .56); p.rotation.y = a; pb.add(p); } X.circlesAdd(x, z, .8); }

  /* ===== Bunting (red / white / blue) ===== */
  const triG = new THREE.BufferGeometry(); triG.setAttribute('position', new THREE.Float32BufferAttribute([-.16, 0, 0, .16, 0, 0, 0, -.32, 0], 3)); triG.computeVertexNormals();
  const tris = []; const lines = [];
  const string = (a, b, sag = .7) => { const L = a.distanceTo(b), n = Math.floor(L / .42); const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; const p = a.clone().lerp(b, t); p.y -= Math.sin(t * PI) * sag; pts.push(p); } lines.push(pts); for (let i = 1; i < n; i++) tris.push([pts[i], Math.atan2(b.x - a.x, b.z - a.z) + PI / 2, i % 3]); };
  const lp = W.lampPos.slice(0, W.roadLampCount);
  for (let i = 0; i < lp.length; i++) { const a = lp[i], b = lp[(i + 1) % lp.length]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 12) string(new THREE.Vector3(a[0], 3.95, a[1]), new THREE.Vector3(b[0], 3.95, b[1]), .55); }
  for (let z = -76; z < 32; z += 7) string(new THREE.Vector3(-49.8, 4.35, z), new THREE.Vector3(-46.6, 3.9, z + 3.5), .3), string(new THREE.Vector3(-46.6, 3.9, z + 3.5), new THREE.Vector3(-49.8, 4.35, z + 7), .3);
  for (let x = -88; x < 88; x += 16) if (Math.abs(x) > 10) string(new THREE.Vector3(x, 3.95, 90.6), new THREE.Vector3(x + 16, 3.95, 90.6), .6);
  const triM = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .8 });
  const tri = new THREE.InstancedMesh(triG, triM, tris.length); const cols = [new THREE.Color(0xc8102e), new THREE.Color(0xffffff), new THREE.Color(0x012169)];
  tris.forEach(([p, ry, k], i) => { tmp.position.copy(p); tmp.rotation.set(0, ry, 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); tri.setMatrixAt(i, tmp.matrix); tri.setColorAt(i, cols[k]); });
  tri.castShadow = true; root.add(tri);
  const lineG = new THREE.BufferGeometry(); const lp2 = []; for (const pts of lines) for (let i = 0; i < pts.length - 1; i++) lp2.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
  lineG.setAttribute('position', new THREE.Float32BufferAttribute(lp2, 3)); root.add(new THREE.LineSegments(lineG, new THREE.LineBasicMaterial({ color: 0x333333 })));

  /* ===== Union flags on facades ===== */
  for (const [x, y, z, ry] of [[-53.6, 9, -55, PI / 2 + .6], [-53.6, 9, 5, PI / 2 + .6], [-53.6, 9, 50, PI / 2 + .6], [79.6, 10, -10, -PI / 2 - .6], [79.6, 10, 50, -PI / 2 - .6]]) {
    const dirx = Math.sin(ry - PI / 2) * 0; void dirx;
    const pole = add(new THREE.CylinderGeometry(.04, .04, 2.6, 6), M({ color: 0xf2f2f2 }), x + (x < 0 ? .9 : -.9), y + .5, z, 0); pole.rotation.z = x < 0 ? -.9 : .9;
    flagOn(x + (x < 0 ? 1.85 : -1.85), y + 1.1, z, x < 0 ? 0 : PI, 1.6, .8);
  }

  /* ===== Hanging flower baskets on lamps ===== */
  const bask = new THREE.InstancedMesh(new THREE.SphereGeometry(.28, 10, 8, 0, PI * 2, PI / 2, PI / 2), M({ color: 0x2a2a22, roughness: .9 }), 120);
  const fl = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.34, 2), M({ roughness: .9 }), 120);
  const fl2 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.2, 1), M({ roughness: .9 }), 240);
  let ki = 0, k2 = 0;
  W.lampPos.forEach(([x, z], i) => { if (i % 2) return; const ox = x + .55, oz = z; tmp.position.set(ox, 3.3, oz); tmp.rotation.set(0, 0, 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); bask.setMatrixAt(ki, tmp.matrix); tmp.position.y = 3.42; tmp.scale.set(1, .8, 1); tmp.updateMatrix(); fl.setMatrixAt(ki, tmp.matrix); fl.setColorAt(ki, new THREE.Color([0xd9648a, 0xb070c8, 0xf2a8c0, 0xe8e0f0][i % 4]));
    for (let k = 0; k < 2; k++) { tmp.position.set(ox + rr(-.25, .25), 3.05 + rr(-.1, .05), oz + rr(-.25, .25)); tmp.scale.set(1, 1.6, 1); tmp.updateMatrix(); fl2.setMatrixAt(k2, tmp.matrix); fl2.setColorAt(k2++, new THREE.Color([0x5f8a45, 0xf4f0fa, 0xd9648a][k % 3])); }
    const arm = add(new THREE.BoxGeometry(.6, .04, .04), ironM, x + .3, 3.75, z, 0, { cast: false }); void arm; ki++; });
  bask.count = fl.count = ki; fl2.count = k2; fl.castShadow = true; root.add(bask, fl, fl2);

  W.flagMats = flagMats;
}
