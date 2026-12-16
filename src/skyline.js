import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from './tex.js';
import { unionFlag } from './landmarks.js';

/* Real London across the Thames, modelled at true scale (metres) and lit by the real sun:
   Palace of Westminster with the Elizabeth Tower (live clock) and Victoria Tower, St Paul's Cathedral,
   Tower Bridge, the Shard, the City cluster (30 St Mary Axe, 20 Fenchurch Street, the Leadenhall Building),
   the London Eye (turning at its real speed), river cruisers on the Thames, and the low-rise banks. */
const PI = Math.PI, { rnd, rr } = T;
const M = (o) => new THREE.MeshStandardMaterial(o);
const nI = (g) => (g.index ? g.toNonIndexed() : g);
const merge = (l) => mergeGeometries(l.map(nI));
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const cyl = (rt, rb, h, n, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(rt, rb, h, n).translate(x, y, z);
const cone = (r, h, n, x = 0, y = 0, z = 0, rot = 0) => new THREE.ConeGeometry(r, h, n).rotateY(rot).translate(x, y, z);
const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;
function uvBox(g, sx, sy) { // world-scaled UVs so one texture tile = sx by sy metres
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), az = Math.abs(n.getZ(i)); const u = ax > az ? p.getZ(i) : p.getX(i); uv.setXY(i, u / sx, p.getY(i) / sy); }
  return g;
}

/* ---------- textures ---------- */
// Perpendicular Gothic: honey Anston limestone, slender buttress shafts, traceried windows, cresting string courses
function gothicTex() {
  const w = 256, h = 512, bay = 64, st = 128;
  const col = T.canvas(w, h, (g) => {
    g.fillStyle = '#c9b48a'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += bay) {
      g.fillStyle = 'rgba(70,52,28,.32)'; g.fillRect(x, 0, 5, h); g.fillStyle = 'rgba(255,244,214,.35)'; g.fillRect(x + 5, 0, 3, h);
      for (let y = 0; y < h; y += st) {
        const wx = x + 15, ww = 34, wy = y + 22, wh = 84;
        g.fillStyle = '#3c3a34'; g.beginPath(); g.moveTo(wx, wy + wh); g.lineTo(wx, wy + 16); g.quadraticCurveTo(wx + ww / 2, wy - 8, wx + ww, wy + 16); g.lineTo(wx + ww, wy + wh); g.fill();
        g.strokeStyle = '#cdb98f'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(wx + ww / 2, wy + 2); g.lineTo(wx + ww / 2, wy + wh); g.moveTo(wx, wy + 46); g.lineTo(wx + ww, wy + 46); g.stroke();
        g.fillStyle = 'rgba(255,240,205,.5)'; g.fillRect(wx - 4, wy + wh + 2, ww + 8, 4);
        g.fillStyle = 'rgba(60,44,22,.28)'; for (let k = 0; k < 6; k++) g.fillRect(wx + k * 6, wy + wh + 10, 3, 9);
      }
    }
    for (let y = 0; y < h; y += st) { g.fillStyle = 'rgba(70,52,28,.35)'; g.fillRect(0, y, w, 5); g.fillStyle = 'rgba(255,244,214,.3)'; g.fillRect(0, y + 5, w, 2); }
    g.globalAlpha = .08; for (let i = 0; i < 1800; i++) { g.fillStyle = rnd() < .5 ? '#000' : '#fff'; g.fillRect(rr(0, w), rr(0, h), 2, 2); } g.globalAlpha = 1;
  });
  const em = T.canvas(w, h, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += bay) for (let y = 0; y < h; y += st) { if (rnd() < .45) continue; g.fillStyle = rnd() < .8 ? '#ffcf8a' : '#fff0d0'; g.globalAlpha = rr(.4, .9); g.fillRect(x + 17, y + 30, 30, 74); }
    g.globalAlpha = 1;
  });
  return { col, em };
}
// office glass: mullions, spandrels and a random scatter of lit floors
function glassTex(tint = 205, rows = 16, cols = 8, pale = false) {
  const w = 256, h = 512, cw = w / cols, rh = h / rows;
  const col = T.canvas(w, h, (g) => {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { g.fillStyle = pale ? hsl(tint + rr(-8, 8), rr(5, 12), rr(64, 82)) : hsl(tint + rr(-6, 6), rr(10, 22), rr(34, 52)); g.fillRect(c * cw, r * rh, cw, rh); }
    g.fillStyle = 'rgba(220,226,232,.55)'; for (let c = 0; c <= cols; c++) g.fillRect(c * cw - 1, 0, 2, h);
    g.fillStyle = 'rgba(30,36,44,.55)'; for (let r = 0; r <= rows; r++) g.fillRect(0, r * rh - 2, w, 4);
  });
  const em = T.canvas(w, h, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < rows; r++) { if (rnd() < .4) continue; for (let c = 0; c < cols; c++) if (rnd() < .75) { g.fillStyle = rnd() < .7 ? '#fff2d6' : '#d8e8ff'; g.globalAlpha = rr(.3, .85); g.fillRect(c * cw + 2, r * rh + 3, cw - 4, rh - 7); } }
    g.globalAlpha = 1;
  });
  return { col, em };
}
// London stock brick / Portland stone terraces for the riverside
function terraceTex(kind) {
  const w = 256, h = 256, bays = 4, fl = 4, bw = w / bays, fh = h / fl;
  const base = kind === 0 ? '#a58a62' : kind === 1 ? '#d9d2c2' : kind === 2 ? '#8f5a46' : '#bfb8aa';
  const col = T.canvas(w, h, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    g.globalAlpha = .12; for (let i = 0; i < 900; i++) { g.fillStyle = rnd() < .5 ? '#000' : '#fff'; g.fillRect(rr(0, w), rr(0, h), rr(2, 6), 2); } g.globalAlpha = 1;
    for (let f = 0; f < fl; f++) for (let b = 0; b < bays; b++) { const wx = b * bw + bw * .3, wy = f * fh + fh * .22, ww = bw * .4, wh = fh * .58; g.fillStyle = '#e8e2d4'; g.fillRect(wx - 3, wy - 3, ww + 6, wh + 6); g.fillStyle = hsl(205, 14, rr(22, 34)); g.fillRect(wx, wy, ww, wh); }
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, w, 6);
  });
  const em = T.canvas(w, h, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); for (let f = 0; f < fl; f++) for (let b = 0; b < bays; b++) if (rnd() < .45) { g.fillStyle = '#ffc982'; g.globalAlpha = rr(.4, .9); g.fillRect(b * bw + bw * .3, f * fh + fh * .22, bw * .4, fh * .58); } g.globalAlpha = 1; });
  return { col, em };
}
function diagridTex() { // 30 St Mary Axe: spiralling dark bands over a pale diamond grid
  return T.canvas(512, 512, (g, w, h) => {
    g.fillStyle = '#9fb1bf'; g.fillRect(0, 0, w, h);
    for (let i = -8; i < 16; i++) { g.fillStyle = 'rgba(28,40,52,.85)'; g.beginPath(); const x = i * 64; g.moveTo(x, h); g.lineTo(x + 26, h); g.lineTo(x + 26 + h * .55, 0); g.lineTo(x + h * .55, 0); g.fill(); }
    g.strokeStyle = 'rgba(235,240,245,.65)'; g.lineWidth = 2;
    for (let i = -16; i < 24; i++) { g.beginPath(); g.moveTo(i * 32, h); g.lineTo(i * 32 + h * .6, 0); g.stroke(); g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + h * .6, h); g.stroke(); }
    for (let y = 0; y < h; y += 16) { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, y, w, 1); }
  });
}

export function buildSkyline(scene, W) {
  const far = new THREE.Group(); far.name = 'skyline'; far.userData.noAO = true; scene.add(far);
  const night = (m, k) => { W.night.push({ mat: m, k }); return m; };
  const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = false; o.receiveShadow = false; return o; };
  const put = (parent, g, m, x = 0, y = 0, z = 0, ry = 0) => { const o = mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; parent.add(o); return o; };
  const grp = (x, z, ry = 0, s = 1) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; g.scale.setScalar(s); far.add(g); return g; };

  const gt = gothicTex();
  const gothM = night(M({ map: T.tex(gt.col), emissiveMap: T.tex(gt.em), emissive: 0xffffff, emissiveIntensity: .02, color: 0xf2e6cc, roughness: .85 }), .9);
  const goldStone = night(M({ color: 0xd7c294, emissive: 0xffb45a, emissiveIntensity: .02, roughness: .8 }), .55); // floodlit stone
  const leadM = M({ color: 0x3e4650, roughness: .55, metalness: .35 });
  const ironRoof = M({ color: 0x2c3540, roughness: .5, metalness: .5 });
  const gilt = night(M({ color: 0xd8b25e, metalness: 1, roughness: .28, emissive: 0x6a4a10, emissiveIntensity: .05 }), .5);
  const portland = night(M({ color: 0xe7e2d6, roughness: .85, emissive: 0xffd8a0, emissiveIntensity: .02 }), .42);
  const domeM = M({ color: 0x7d8a8c, roughness: .5, metalness: .35 });

  /* ---------- the Thames: one broad reach across the view, the north bank beyond ----------
     Landmarks sit where the eye finds them from the boulevard: Tower Bridge framed between the tower's legs,
     St Paul's dome behind it, the Elizabeth Tower to the left, the Eye and the Shard rising over the right-hand roofs. */
  const wn = T.tex(T.water(), { srgb: false, rep: [60, 8] });
  const riverM = new THREE.MeshPhysicalMaterial({ color: 0x3a4a46, roughness: .12, metalness: .15, normalMap: wn, normalScale: new THREE.Vector2(.25, .25), envMapIntensity: 1.1 });
  W.waterMats.push(riverM);
  put(far, new THREE.PlaneGeometry(1800, 196).rotateX(-PI / 2), riverM, 0, -1.2, -164);
  const wallM = M({ color: 0x8d877c, roughness: .9 }), bankM = M({ color: 0x6f6c62, roughness: .95 });
  put(far, box(1800, 3.6, 1.2, 0, -1, -67.5), wallM); put(far, box(1800, 1.1, .7, 0, .55, -67.6), wallM);
  put(far, box(1800, 4, 3, 0, 0, -263), wallM); put(far, box(1800, 1.1, .7, 0, 2.55, -261.6), wallM);
  put(far, new THREE.PlaneGeometry(1800, 1200).rotateX(-PI / 2), bankM, 0, 2, -864);
  const winter = W.season && W.season.key === 'winter';
  { const tr = [], o = new THREE.Object3D(); for (let x = -760; x < 760; x += 13) { o.position.set(x + rr(-2, 2), 2, -272 + rr(-2, 2)); o.scale.setScalar(rr(.85, 1.2)); o.updateMatrix(); tr.push(o.matrix.clone()); }
    const tg = merge([cyl(.35, .5, 9, 5, 0, 4.5, 0), new THREE.IcosahedronGeometry(5.5, 1).scale(1, .85, 1).translate(0, 12, 0)]);
    const tm = M({ color: winter ? 0x5e5446 : 0x46613a, roughness: 1, transparent: winter, opacity: winter ? .5 : 1, depthWrite: !winter });
    const ti = new THREE.InstancedMesh(tg, tm, tr.length); tr.forEach((m, i) => ti.setMatrixAt(i, m)); far.add(ti); }

  /* ---------- riverside terraces (low-rise far bank) ---------- */
  const terr = [0, 1, 2, 3].map((k) => { const t = terraceTex(k); return night(M({ map: T.tex(t.col, { rep: [1, 1] }), emissiveMap: T.tex(t.em), emissive: 0xffffff, emissiveIntensity: .02, roughness: .85 }), .7); });
  const plots = [[-375, -105, -330, -275], [-230, -110, -560, -420], [70, 140, -330, -270], [-35, 55, -685, -595], [100, 300, -900, -680]];
  const lots = [[], [], [], []]; const lot = (x, z, w, d) => { if (plots.some(([a, b, c, e]) => x > a - w / 2 && x < b + w / 2 && z > c - d / 2 && z < e + d / 2)) return; lots[Math.floor(rnd() * 4)].push([x, z, w, rr(14, 34), d]); };
  for (let x = -780; x < 780; x += rr(15, 24)) for (const row of [0, 1, 2, 3]) lot(x, -292 - row * 26 - rr(0, 5), rr(12, 22), rr(14, 22));
  for (let i = 0; i < 4; i++) { if (!lots[i].length) continue; const im = new THREE.InstancedMesh(box(1, 1, 1, 0, .5, 0), terr[i], lots[i].length); const o = new THREE.Object3D();
    lots[i].forEach(([x, z, w, h, d], k) => { o.position.set(x, 2, z); o.scale.set(w, h, d); o.updateMatrix(); im.setMatrixAt(k, o.matrix); }); far.add(im); }

  /* ---------- Palace of Westminster + Elizabeth Tower ---------- */
  const pw = grp(-246, -302, 0);
  { // long river front: 265 m, with a rhythm of pavilions, tall slate roofs and a fringe of pinnacles
    const L = 230, front = uvBox(box(L, 26, 30, 0, 13 + 2, 0), 12, 26); put(pw, front, gothM);
    const roof = new THREE.CylinderGeometry(.01, 17, 12, 4, 1).rotateY(PI / 4).scale(L / 24, 1, 1).translate(0, 34, 0); put(pw, roof, leadM);
    for (let i = 0; i < 7; i++) { const x = -L / 2 + 12 + i * (L - 24) / 6; put(pw, uvBox(box(14, 34, 34, x, 17 + 2, 0), 12, 26), gothM); put(pw, cone(11, 12, 4, x, 42, 0, PI / 4), ironRoof); }
    const pin = []; const o = new THREE.Object3D(); for (let x = -L / 2; x <= L / 2; x += 4.2) for (const z of [15.2, -15.2]) { o.position.set(x, 28, z); o.updateMatrix(); pin.push(o.matrix.clone()); }
    const pg = merge([box(.9, 3.4, .9, 0, 1.7, 0), cone(.7, 2.8, 4, 0, 4.8, 0, PI / 4)]); const pi = new THREE.InstancedMesh(pg, goldStone, pin.length); pin.forEach((m, k) => pi.setMatrixAt(k, m)); pw.add(pi);
    // Central Tower: octagonal lantern and spire, 91 m
    put(pw, cyl(7, 7, 30, 8, -20, 50, 0), gothM); put(pw, cone(7.6, 30, 8, -20, 80, 0), ironRoof); put(pw, cyl(.25, .25, 6, 6, -20, 97, 0), gilt);
    // Victoria Tower: 98 m square keep with corner turrets and the Union Flag
    const vx = -L / 2 - 4; put(pw, uvBox(box(22, 92, 22, vx, 46 + 2, -6), 12, 26), gothM);
    for (const [dx, dz] of [[10, 4], [-10, 4], [10, -16], [-10, -16]]) { put(pw, cyl(1.6, 1.6, 8, 8, vx + dx, 98, dz), goldStone); put(pw, cone(1.8, 6, 8, vx + dx, 105, dz), gilt); }
    put(pw, cyl(.25, .25, 20, 6, vx, 104, -6), ironRoof);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), M({ map: T.tex(unionFlag(300, 150)), side: THREE.DoubleSide, roughness: .8 })); flag.position.set(vx + 4.6, 111, -6); pw.add(flag); W.flagMats && W.flagMats.push(flag.material);
  }
  // Elizabeth Tower (Big Ben): 96 m. Shaft to 55 m, gilded clock stage with the live clock, belfry, then the steep cast-iron spire with pinnacles, orb and cross
  const bb = grp(-120, -296, 0);
  { put(bb, uvBox(box(12, 55, 12, 0, 27.5 + 2, 0), 6, 13), gothM);
    put(bb, box(13.2, 1.2, 13.2, 0, 57.4, 0), goldStone);
    put(bb, box(13.8, 11, 13.8, 0, 63.4, 0), goldStone);
    const faceT = new THREE.CanvasTexture(T.clockFace(10, 10)); faceT.colorSpace = THREE.SRGBColorSpace; W.clockTex = faceT;
    const faceM = night(M({ map: faceT, emissiveMap: faceT, emissive: 0xfff0c8, emissiveIntensity: .12, roughness: .4 }), 1.5);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2; const f = put(bb, new THREE.CircleGeometry(3.5, 40), faceM, Math.sin(a) * 6.95, 63.4, Math.cos(a) * 6.95); f.rotation.y = a;
      const surround = put(bb, new THREE.RingGeometry(3.5, 4.3, 40), gilt, Math.sin(a) * 6.96, 63.4, Math.cos(a) * 6.96); surround.rotation.y = a; }
    put(bb, box(13.2, 1, 13.2, 0, 69.4, 0), gilt);
    // belfry: open lancet arcades on four sides
    put(bb, box(11, 9, 11, 0, 74.4, 0), goldStone);
    const ar = T.tex(T.canvas(128, 128, (g) => { g.fillStyle = '#d7c294'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#1b1a18'; for (let i = 0; i < 3; i++) { const x = 10 + i * 40; g.beginPath(); g.moveTo(x, 120); g.lineTo(x, 40); g.quadraticCurveTo(x + 14, 8, x + 28, 40); g.lineTo(x + 28, 120); g.fill(); } }));
    const arM = M({ map: ar, roughness: .8 }); for (let i = 0; i < 4; i++) { const a = i * PI / 2; const p = put(bb, new THREE.PlaneGeometry(10, 8), arM, Math.sin(a) * 5.53, 74.4, Math.cos(a) * 5.53); p.rotation.y = a; }
    for (const [dx, dz] of [[5.6, 5.6], [-5.6, 5.6], [5.6, -5.6], [-5.6, -5.6]]) { put(bb, cyl(.6, .6, 10, 6, dx, 75, dz), goldStone); put(bb, cone(.75, 4.5, 6, dx, 82.2, dz), gilt); }
    // spire: steep pyramid with dormer lucarnes and gilding up to 96 m
    put(bb, cone(7.9, 16, 4, 0, 87, 0, PI / 4), ironRoof);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2; const d = put(bb, merge([box(1.6, 2.2, 1, 0, 0, 0), cone(1.2, 1.4, 4, 0, 1.8, 0, PI / 4)]), gilt, Math.sin(a) * 3.6, 85, Math.cos(a) * 3.6); d.rotation.y = a; }
    put(bb, cyl(.9, 1.4, 3, 8, 0, 96.2, 0), gilt); put(bb, cone(.55, 3.5, 8, 0, 99.4, 0), gilt); put(bb, new THREE.SphereGeometry(.55, 10, 8).translate(0, 101.6, 0), gilt); put(bb, merge([box(.18, 1.8, .18, 0, 103, 0), box(1, .18, .18, 0, 103.3, 0)]), gilt);
  }

  /* ---------- St Paul's Cathedral (dome cross 111 m), set back in the City ---------- */
  const sp = grp(-170, -470, -.15);
  { put(sp, uvBox(box(54, 30, 36, 0, 15 + 2, 22), 9, 15), portland); put(sp, uvBox(box(36, 28, 120, 0, 14 + 2, 40), 9, 15), portland);
    put(sp, cone(20, 8, 4, 0, 36, 40, PI / 4).scale(.92, 1, 3.1), leadM);
    for (const x of [-17, 17]) { put(sp, cyl(4.5, 5.5, 20, 12, x, 42, 92), portland); put(sp, cyl(3.4, 4.5, 8, 12, x, 56, 92), portland); put(sp, new THREE.SphereGeometry(3.2, 12, 8, 0, PI * 2, 0, PI / 2).translate(x, 60, 92), leadM); put(sp, cone(.6, 6, 8, x, 64, 92), gilt); }
    // drum with its ring of 32 columns, the stone gallery, attic and the great lead dome
    put(sp, cyl(17, 17, 6, 40, 0, 35, 22), portland);
    const cg = cyl(.75, .85, 14, 8, 0, 7, 0); const col = []; const o = new THREE.Object3D(); for (let i = 0; i < 32; i++) { const a = i / 32 * PI * 2; o.position.set(Math.cos(a) * 16.2, 38, 22 + Math.sin(a) * 16.2); o.updateMatrix(); col.push(o.matrix.clone()); }
    const ci = new THREE.InstancedMesh(cg, portland, col.length); col.forEach((m, k) => ci.setMatrixAt(k, m)); sp.add(ci);
    put(sp, cyl(14.4, 14.4, 15, 40, 0, 45.5, 22), M({ color: 0x5b5a55, roughness: .9 }));
    put(sp, cyl(17.2, 17.2, 1.4, 40, 0, 52.7, 22), portland); put(sp, cyl(14.6, 14.6, 6, 40, 0, 56.5, 22), portland);
    put(sp, new THREE.SphereGeometry(15.2, 40, 18, 0, PI * 2, 0, PI / 2).scale(1, 1.16, 1).translate(0, 59.5, 22), domeM);
    const ribs = []; for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; const c = new THREE.EllipseCurve(0, 0, 15.25, 17.6, 0, PI / 2); const pts = c.getPoints(20).map((p) => new THREE.Vector3(Math.cos(a) * p.x, p.y + 59.5, 22 + Math.sin(a) * p.x)); ribs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, .22, 4)); }
    put(sp, merge(ribs), M({ color: 0x9aa3a2, roughness: .5, metalness: .3 }));
    put(sp, cyl(2.6, 3.4, 12, 12, 0, 82, 22), portland); put(sp, cyl(3.2, 3.2, 1, 12, 0, 88.4, 22), portland); put(sp, cone(2.2, 5, 12, 0, 91.6, 22), leadM);
    put(sp, new THREE.SphereGeometry(1.3, 14, 10).translate(0, 95.6, 22), gilt); put(sp, merge([box(.3, 4, .3, 0, 98.4, 22), box(2, .3, .3, 0, 99.2, 22)]), gilt);
  }

  /* ---------- Tower Bridge (towers 65 m, high walkways at 44 m), broadside across the river ---------- */
  const tb = grp(0, -196, 0);
  { const stoneTB = night(M({ color: 0xc9c2b2, roughness: .82, emissive: 0xffe2b0, emissiveIntensity: .02 }), .55);
    const blue = night(M({ color: 0x7fa6c9, roughness: .45, metalness: .3, emissive: 0x9fc6ff, emissiveIntensity: .02 }), .5), white = M({ color: 0xf0f0ec, roughness: .5 });
    const winT = T.tex(T.canvas(128, 256, (g) => {
      g.fillStyle = '#d3ccbb'; g.fillRect(0, 0, 128, 256);
      g.globalAlpha = .12; for (let y = 0; y < 256; y += 8) { g.fillStyle = (y / 8) % 2 ? '#7d7464' : '#fffaf0'; g.fillRect(0, y, 128, 2); } g.globalAlpha = 1;
      for (const y of [0, 128]) { g.fillStyle = 'rgba(90,80,64,.45)'; g.fillRect(0, y + 4, 128, 5); g.fillStyle = 'rgba(255,250,236,.6)'; g.fillRect(0, y + 9, 128, 2); }
      for (const y of [22, 150]) for (const x of [26, 70]) { g.fillStyle = '#b9b09c'; g.beginPath(); g.moveTo(x - 5, y + 92); g.lineTo(x - 5, y + 18); g.quadraticCurveTo(x + 16, y - 12, x + 37, y + 18); g.lineTo(x + 37, y + 92); g.fill();
        g.fillStyle = '#2a3038'; g.beginPath(); g.moveTo(x, y + 88); g.lineTo(x, y + 20); g.quadraticCurveTo(x + 16, y - 4, x + 32, y + 20); g.lineTo(x + 32, y + 88); g.fill();
        g.strokeStyle = '#e8e2d2'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x + 16, y + 4); g.lineTo(x + 16, y + 88); g.moveTo(x, y + 52); g.lineTo(x + 32, y + 52); g.stroke(); }
      g.globalAlpha = .1; for (let i = 0; i < 500; i++) { g.fillStyle = rnd() < .5 ? '#000' : '#fff'; g.fillRect(rr(0, 128), rr(0, 256), 2, 2); } g.globalAlpha = 1; }));
    const tw = night(M({ map: winT, roughness: .82, emissive: 0xffe2b0, emissiveIntensity: .02 }), .5);
    for (const x of [-30.5, 30.5]) {
      put(tb, box(26, 8, 22, x, 2, 0), stoneTB); // pier
      put(tb, uvBox(box(16, 52, 14, x, 32, 0), 8, 17), tw); for (const yb of [20, 38, 56]) put(tb, box(16.8, .9, 14.8, x, yb, 0), stoneTB);
      for (const [dx, dz] of [[7.6, 6.6], [-7.6, 6.6], [7.6, -6.6], [-7.6, -6.6]]) { put(tb, cyl(1.9, 2.1, 54, 8, x + dx, 33, dz), stoneTB); put(tb, cone(2.3, 9, 8, x + dx, 64.5, dz), leadM); put(tb, cone(.25, 2.5, 6, x + dx, 70, dz), gilt); }
      put(tb, cone(9.6, 12, 4, x, 64, 0, PI / 4), leadM); put(tb, cyl(.3, .3, 6, 6, x, 72, 0), gilt);
      // the suspension chains to the shore towers
      for (const s of [6.4, -6.4]) { const sx = Math.sign(x); const pts = [new THREE.Vector3(x + sx * 8, 44, s), new THREE.Vector3(x + sx * 30, 24, s), new THREE.Vector3(x + sx * 62, 16, s), new THREE.Vector3(x + sx * 82, 26, s)]; put(tb, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .7, 6), blue); }
      const sx = Math.sign(x); put(tb, box(8, 30, 10, x + sx * 84, 15, 0), stoneTB); put(tb, cone(6, 6, 4, x + sx * 84, 33, 0, PI / 4), leadM);
    }
    // two high-level walkways: lattice girders in blue and white
    for (const z of [5.2, -5.2]) { put(tb, box(45, 1.4, 2, 0, 44, z), blue); put(tb, box(45, 1.4, 2, 0, 49.2, z), blue);
      const lat = []; for (let i = 0; i < 16; i++) { const x0 = -22.5 + i * 3; lat.push(box(.35, 5.4, .35, x0, 46.6, z).rotateZ(0)); const d = new THREE.BoxGeometry(.3, 6, .3); d.rotateZ((i % 2 ? 1 : -1) * .5); d.translate(x0 + 1.5, 46.6, z); lat.push(d); }
      put(tb, merge(lat), white); }
    // road deck and the raised bascules (down), with the side spans
    put(tb, box(48, 1.6, 18, 0, 9, 0), M({ color: 0x3b4048, roughness: .7 })); put(tb, box(48, .9, .5, 0, 10.2, 8.8), blue); put(tb, box(48, .9, .5, 0, 10.2, -8.8), blue);
    for (const sx of [-1, 1]) put(tb, box(64, 1.6, 18, sx * 75, 9, 0), M({ color: 0x3b4048, roughness: .7 }));
  }

  /* ---------- The Shard (310 m), London Bridge Quarter ---------- */
  const sh = grp(10, -640, .35); // the classic view: the Shard rising behind Tower Bridge
  { const gtx = glassTex(208, 40, 10, true); const glass = night(new THREE.MeshPhysicalMaterial({ map: T.tex(gtx.col, { rep: [3, 8] }), emissiveMap: T.tex(gtx.em, { rep: [3, 8] }), emissive: 0xffffff, emissiveIntensity: .02, color: 0xf2f6fa, metalness: .25, roughness: .16, envMapIntensity: 1.4, clearcoat: .6 }), .7);
    // eight sloping glass shards around an irregular core, some rising past the summit to leave the open, splintered top
    const base = [[-26, 0], [-14, -22], [10, -25], [26, -10], [26, 12], [8, 26], [-14, 24], [-28, 10]], apex = new THREE.Vector3(1.5, 310, .5);
    const shards = []; for (let i = 0; i < 8; i++) { const [x0, z0] = base[i], [x1, z1] = base[(i + 1) % 8]; const top = 292 + (i % 3) * 7 + (i === 2 ? 14 : 0); const k = top / 310;
      const a = new THREE.Vector3(x0, 0, z0), b = new THREE.Vector3(x1, 0, z1), c = new THREE.Vector3(x1 + (apex.x - x1) * k * 1.01, top, z1 + (apex.z - z1) * k * 1.01), d = new THREE.Vector3(x0 + (apex.x - x0) * k * 1.01, top, z0 + (apex.z - z0) * k * 1.01);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, a, c, d].flatMap((v) => [v.x, v.y, v.z]), 3));
      const wdt = a.distanceTo(b); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, wdt / 40, 0, wdt / 40 * (1 - k), top / 38, 0, 0, wdt / 40 * (1 - k), top / 38, 0, top / 38], 2)); g.computeVertexNormals(); shards.push(g); }
    const sm = put(sh, mergeGeometries(shards), glass); sm.material.side = THREE.DoubleSide;
    put(sh, cone(9, 40, 8, 1.5, 276, .5), M({ color: 0x9aa3ac, metalness: .6, roughness: .3 }));
    const tip = night(M({ color: 0xffffff, emissive: 0xe8f0ff, emissiveIntensity: .02 }), 1.6); put(sh, cone(3.4, 22, 8, 1.5, 300, .5), tip);
  }

  /* ---------- the City cluster ---------- */
  { const gA = glassTex(210, 30, 8), gB = glassTex(195, 24, 10), gC = glassTex(35, 30, 8);
    const mk = (t, c, m = .5) => night(M({ map: T.tex(t.col, { rep: [2, 4] }), emissiveMap: T.tex(t.em, { rep: [2, 4] }), emissive: 0xffffff, emissiveIntensity: .02, color: c, metalness: m, roughness: .18, envMapIntensity: 1.3 }), .7);
    const mA = mk(gA, 0xc2cfdc), mB = mk(gB, 0xb7c6cf), mC = mk(gC, 0xe8dcc8, .2);
    // 30 St Mary Axe (the Gherkin), 180 m: real bullet profile with the spiral diagrid
    const gk = grp(190, -760, 0); const prof = [[0, 0], [24, 0], [27, 40], [28.5, 70], [27, 105], [22, 140], [14, 164], [6, 176], [0, 180]].map(([r, y]) => new THREE.Vector2(r, y));
    const dt = T.tex(diagridTex(), { rep: [3, 3] }); put(gk, new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(40), 40), night(M({ map: dt, roughness: .25, metalness: .45, envMapIntensity: 1.2, emissive: 0x9fb8d0, emissiveIntensity: .02 }), .45));
    // 20 Fenchurch Street (the Walkie-Talkie), 160 m: widens towards the top, Sky Garden glazing
    const wk = grp(260, -720, .2); { const g = new THREE.BoxGeometry(44, 160, 36, 4, 24, 4); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 80, t = y / 160; const sw = 1 + .38 * Math.pow(t, 1.6); p.setX(i, p.getX(i) * sw); if (p.getZ(i) > 0) p.setZ(i, p.getZ(i) + Math.sin(t * PI * .9) * 5 * t); p.setY(i, y); } g.computeVertexNormals(); put(wk, uvBox(g, 22, 40), mB);
      put(wk, new THREE.BoxGeometry(64, 14, 50).translate(0, 166, 3), night(new THREE.MeshPhysicalMaterial({ color: 0xcfe6d6, transmission: 0, roughness: .05, metalness: .3, emissive: 0xcff0d8, emissiveIntensity: .02 }), .6)); }
    // 122 Leadenhall Street (the Cheesegrater), 225 m: sloping wedge with exposed bracing
    const lh = grp(140, -860, .1); { const s = new THREE.Shape(); s.moveTo(-26, 0); s.lineTo(26, 0); s.lineTo(26, 225); s.lineTo(14, 225); s.lineTo(-26, 30); s.lineTo(-26, 0); const g = new THREE.ExtrudeGeometry(s, { depth: 50, bevelEnabled: false }).translate(0, 0, -25).rotateY(PI / 2); g.computeVertexNormals(); put(lh, uvBox(g, 20, 40), mA);
      const br = []; for (let y = 10; y < 220; y += 28) br.push(box(52, .8, .8, 0, y, 0).rotateX(0)); put(lh, merge(br).translate(0, 0, 0).rotateY(0), M({ color: 0xd8c27a, metalness: .6, roughness: .4 })); }
    // the rest of the cluster
    const towers = [[230, -880, 30, 200, mB], [320, -820, 28, 150, mC], [-260, -760, 26, 140, mA], [300, -940, 30, 230, mB], [-320, -860, 30, 170, mC], [380, -780, 26, 120, mC], [210, -980, 30, 180, mA], [-200, -900, 24, 110, mB]];
    // set-back crowns so no tower reads as a plain block
    for (const [x, z, w, h, m] of towers) { put(far, uvBox(box(w, h * .8, w * .8, x, h * .4 + 2, z), 22, 40), m); put(far, uvBox(box(w * .78, h * .16, w * .62, x, h * .88 + 2, z), 22, 40), m); put(far, box(w * .5, h * .05, w * .4, x, h * .985 + 2, z), M({ color: 0x9aa4ae, metalness: .5, roughness: .4 })); }
  }

  /* ---------- the London Eye: 135 m, 32 capsules, one turn every 30 minutes ---------- */
  const eye = grp(105, -300, -.35);
  { const hub = new THREE.Group(); hub.position.y = 72; eye.add(hub);
    const eyeM = night(M({ color: 0xeeeef2, metalness: .6, roughness: .3, emissive: 0xbcd6ff, emissiveIntensity: .02 }), 1.3);
    const wheel = new THREE.Group(); hub.add(wheel);
    wheel.add(mesh(new THREE.TorusGeometry(65, .55, 6, 160), eyeM), mesh(new THREE.TorusGeometry(61, .4, 6, 160), eyeM));
    const truss = []; for (let i = 0; i < 64; i++) { const a = i / 64 * PI * 2; truss.push(box(.25, 4.2, .25, 0, 0, 0).rotateZ(a).translate(Math.cos(a) * 63, Math.sin(a) * 63, 0)); } wheel.add(mesh(merge(truss), eyeM));
    const pos = []; for (let i = 0; i < 64; i++) { const a = i / 64 * PI * 2; pos.push(0, 0, (i % 2 ? 1 : -1) * 2, Math.cos(a) * 61, Math.sin(a) * 61, 0); }
    const spk = new THREE.BufferGeometry(); spk.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wheel.add(new THREE.LineSegments(spk, new THREE.LineBasicMaterial({ color: 0xc8ccd4, transparent: true, opacity: .55 })));
    wheel.add(mesh(cyl(3, 3, 6, 16).rotateX(PI / 2), eyeM));
    const capM = new THREE.MeshPhysicalMaterial({ color: 0xdfe8ee, metalness: .2, roughness: .05, envMapIntensity: 1.6, transparent: true, opacity: .9 });
    const caps = []; for (let i = 0; i < 32; i++) caps.push({ a: i / 32 * PI * 2, m: mesh(new THREE.SphereGeometry(1.9, 12, 8).scale(1, .75, 2.1), capM) }); caps.forEach((c) => hub.add(c.m));
    // A-frame legs from the riverside, the backstay cables
    for (const s of [-1, 1]) { const l = mesh(cyl(1.2, 1.6, 82, 8), eyeM); l.position.set(s * 13, -36, -20); l.rotation.set(-.5, 0, s * .18); hub.add(l); }
    W.anim.push((t, dt) => { wheel.rotation.z -= dt * (PI * 2 / 1800); for (const c of caps) { const a = c.a + wheel.rotation.z; c.m.position.set(Math.cos(a) * 66.5, Math.sin(a) * 66.5, 0); } });
  }

  /* ---------- river cruisers on the Thames ---------- */
  { const hull = M({ color: 0xf2f0ea, roughness: .5 }), deck = M({ color: 0x2a3440, roughness: .3, metalness: .3 }), band = M({ color: 0x1d3f6e, roughness: .5 });
    const boatG = (len) => [[merge([box(5, 2, len, 0, 1, 0), cone(2.5, 4, 4, 0, 1, len / 2 + 1.4, PI / 4).rotateX(PI / 2).scale(1, .5, 1)]), hull], [box(4.2, 1.6, len * .7, 0, 2.8, -len * .05), deck], [box(5.05, .35, len, 0, 1.2, 0), band]];
    const boats = [];
    for (const [x, z, sp, len] of [[-240, -110, 2.4, 30], [160, -230, -1.9, 24], [-60, -140, 1.6, 34]]) { const g = new THREE.Group(); for (const [geo, m] of boatG(len)) g.add(mesh(geo, m)); g.position.set(x, -1, z); g.rotation.y = sp > 0 ? PI / 2 : -PI / 2; far.add(g); boats.push({ g, sp }); }
    W.anim.push((t, dt) => { for (const b of boats) { b.g.position.x += b.sp * dt; if (b.g.position.x > 760) b.g.position.x = -760; if (b.g.position.x < -760) b.g.position.x = 760; b.g.position.y = -1 + Math.sin(t * .8 + b.g.position.x * .01) * .08; } });
  }
  return far;
}
