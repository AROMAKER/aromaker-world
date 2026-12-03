import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* Procedural chibi characters in the AROMAKER mascot style.
   Each character = ~10 meshes; every body segment is one merged geometry with
   baked vertex colours + per-vertex roughness/metalness (one shared material). */
const PI = Math.PI;
const R = .205;              // head radius
const HIP = .66;             // hip height above sole (without heel)
let seed = 99; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const rr = (a, b) => a + rnd() * (b - a);

export const BODY_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, metalness: 0 });
BODY_MAT.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aRM;\nvarying vec2 vRM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = aRM;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM;')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;');
};
BODY_MAT.customProgramCacheKey = () => 'chibi-rm';

const C = (h) => new THREE.Color(h);
function paint(geo, col, rough = .6, metal = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo; const n = g.attributes.position.count;
  const c = new Float32Array(n * 3), rm = new Float32Array(n * 2), cc = col.isColor ? col : C(col);
  for (let i = 0; i < n; i++) { c[i * 3] = cc.r; c[i * 3 + 1] = cc.g; c[i * 3 + 2] = cc.b; rm[i * 2] = rough; rm[i * 2 + 1] = metal; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aRM', new THREE.BufferAttribute(rm, 2));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}
const merge = (arr) => mergeGeometries(arr.filter(Boolean));
const cap = (r, len, seg = 10) => new THREE.CapsuleGeometry(r, len, 4, seg);
function lathe(pts, sz = .8, seg = 28) { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); g.scale(1, 1, sz); return g; }
function taperCap(r0, r1, len) { const g = new THREE.CylinderGeometry(r1, r0, len, 12, 3); g.translate(0, -len / 2, 0); const s = new THREE.SphereGeometry(r0, 12, 8); const e = new THREE.SphereGeometry(r1, 12, 8).translate(0, -len, 0); return merge([g.toNonIndexed(), s.toNonIndexed(), e.toNonIndexed()]); }

/* ---------- face textures ---------- */
const faceCache = new Map();
function faceTexture(o, closed) {
  const key = [o.skin, o.eye, o.lip, o.male, closed, o.brow].join('|');
  if (faceCache.has(key)) return faceCache.get(key);
  const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  g.fillStyle = o.skin; g.fillRect(0, 0, W, H);
  const cx = W * .25, deg = W / 360;
  // blush
  for (const s of [-1, 1]) { const r = g.createRadialGradient(cx + s * 27 * deg, H * .6, 2, cx + s * 27 * deg, H * .6, 30); r.addColorStop(0, o.male ? 'rgba(220,120,110,.18)' : 'rgba(240,120,130,.42)'); r.addColorStop(1, 'rgba(240,120,130,0)'); g.fillStyle = r; g.fillRect(0, 0, W, H); }
  for (const s of [-1, 1]) {
    const ex = cx + s * 17.5 * deg, ey = H * .545, ew = (o.male ? 12 : 14) * deg, eh = (o.male ? 14 : 17.5) * deg;
    // brows
    g.strokeStyle = o.brow; g.lineWidth = o.male ? 7 : 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(ex - s * ew * .8, ey - eh * 1.25); g.quadraticCurveTo(ex, ey - eh * 1.5, ex + s * ew * 1.0, ey - eh * 1.3); g.stroke();
    if (closed) { g.strokeStyle = '#2a1a14'; g.lineWidth = 6; g.beginPath(); g.moveTo(ex - ew, ey + 4); g.quadraticCurveTo(ex, ey + eh * .55, ex + ew, ey + 4); g.stroke();
      if (!o.male) for (let k = 0; k < 4; k++) { const t = -0.6 + k * .4; g.beginPath(); g.moveTo(ex + t * ew, ey + eh * .35); g.lineTo(ex + t * ew * 1.1, ey + eh * .62); g.stroke(); } continue; }
    g.save(); g.beginPath(); g.ellipse(ex, ey, ew, eh, 0, 0, 7); g.clip();
    g.fillStyle = '#fffaf6'; g.fillRect(ex - ew, ey - eh, ew * 2, eh * 2);
    const ir = g.createRadialGradient(ex, ey + eh * .15, 2, ex, ey, eh * .95); ir.addColorStop(0, o.eye[1]); ir.addColorStop(.75, o.eye[0]); ir.addColorStop(1, '#1a0f0a');
    g.fillStyle = ir; g.beginPath(); g.ellipse(ex, ey + eh * .08, ew * .82, eh * .9, 0, 0, 7); g.fill();
    g.fillStyle = '#120a08'; g.beginPath(); g.ellipse(ex, ey + eh * .12, ew * .38, eh * .42, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(ex - ew, ey - eh, ew * 2, eh * .45);
    g.restore();
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ex - s * ew * .28, ey - eh * .25, ew * .26, eh * .22, 0, 0, 7); g.fill();
    g.beginPath(); g.arc(ex + s * ew * .3, ey + eh * .4, ew * .12, 0, 7); g.fill();
    // lid + lashes
    g.strokeStyle = '#1b0f0b'; g.lineWidth = o.male ? 5 : 8; g.beginPath(); g.ellipse(ex, ey, ew * 1.02, eh * 1.02, 0, PI * 1.08, PI * 1.92); g.stroke();
    if (!o.male) { g.lineWidth = 4; for (let k = 0; k < 3; k++) { const a = PI * (1.12 + k * .08) + (s > 0 ? PI * .62 : 0); const bx = ex + Math.cos(s > 0 ? PI * 1.82 - k * .08 * PI : PI * 1.18 + k * .08 * PI) * ew, by = ey + Math.sin(s > 0 ? PI * 1.82 - k * .08 * PI : PI * 1.18 + k * .08 * PI) * eh; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + (s > 0 ? 12 : -12) * (k === 0 ? 1.3 : 1), by - 8 + k * 4); g.stroke(); void a; } }
  }
  // nose + mouth
  g.strokeStyle = 'rgba(150,80,60,.5)'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx - 4, H * .63); g.quadraticCurveTo(cx, H * .645, cx + 4, H * .63); g.stroke();
  if (o.male) { g.strokeStyle = '#8a4a3c'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx - 13, H * .7); g.quadraticCurveTo(cx, H * .715, cx + 13, H * .7); g.stroke(); }
  else { g.fillStyle = o.lip; g.beginPath(); g.moveTo(cx - 16, H * .695); g.quadraticCurveTo(cx, H * .735, cx + 16, H * .695); g.quadraticCurveTo(cx, H * .705, cx - 16, H * .695); g.fill(); g.strokeStyle = 'rgba(120,40,50,.6)'; g.lineWidth = 2; g.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  faceCache.set(key, t); return t;
}

/* ---------- hair ---------- */
function strand(points, r0, r1, col0, col1, rough = .42) {
  const curve = new THREE.CatmullRomCurve3(points); const TS = 22, RS = 6;
  const g = new THREE.TubeGeometry(curve, TS, 1, RS, false);
  const p = g.attributes.position, n = p.count, col = new Float32Array(n * 3), rm = new Float32Array(n * 2);
  for (let i = 0; i <= TS; i++) {
    const t = i / TS, c = curve.getPointAt(t), r = r0 + (r1 - r0) * t, cc = col0.clone().lerp(col1, t);
    for (let j = 0; j <= RS; j++) { const k = i * (RS + 1) + j; const v = new THREE.Vector3().fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c); p.setXYZ(k, v.x, v.y, v.z); col.set([cc.r, cc.g, cc.b], k * 3); rm.set([rough, .05], k * 2); }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aRM', new THREE.BufferAttribute(rm, 2)); g.deleteAttribute('uv'); g.computeVertexNormals();
  return g.toNonIndexed();
}
const hairCache = new Map();
function lock(pts, r0, r1, flat, c0, c1, rough = .38) {
  // sculpted hair lock: tube with tapered, flattened cross-section (figurine style)
  const curve = new THREE.CatmullRomCurve3(pts); const TS = 30, RS = 10;
  const g = new THREE.TubeGeometry(curve, TS, 1, RS, false);
  const p = g.attributes.position, n = p.count, col = new Float32Array(n * 3), rm = new Float32Array(n * 2);
  const fr = curve.computeFrenetFrames(TS, false);
  for (let i = 0; i <= TS; i++) {
    const t = i / TS, c = curve.getPointAt(t), r = r0 + (r1 - r0) * Math.pow(t, 1.3), cc = c0.clone().lerp(c1, Math.min(1, t * 1.2));
    // flatten along the direction pointing away from the head axis
    const out = new THREE.Vector3(c.x, 0, c.z).normalize();
    for (let j = 0; j <= RS; j++) {
      const k = i * (RS + 1) + j; const v = new THREE.Vector3().fromBufferAttribute(p, k).sub(c);
      const d = v.dot(out); v.addScaledVector(out, -d * (1 - flat)); v.multiplyScalar(r);
      v.add(c); p.setXYZ(k, v.x, v.y, v.z); col.set([cc.r, cc.g, cc.b], k * 3); rm.set([rough, .08], k * 2);
    }
    void fr;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aRM', new THREE.BufferAttribute(rm, 2)); g.deleteAttribute('uv'); g.computeVertexNormals();
  return g.toNonIndexed();
}
function hairGeo(style, hc) {
  const key = style + hc; if (hairCache.has(key)) return hairCache.get(key);
  const base = C(hc), root = base.clone().multiplyScalar(.62), tip = base.clone().lerp(C(0xfff0d0), .3), mid = base.clone();
  const parts = [];
  parts.push(paint(new THREE.SphereGeometry(R * 1.07, 40, 20, 0, PI * 2, 0, 1.08), root.clone().lerp(base, .55), .38, .08));
  parts.push(paint(new THREE.SphereGeometry(R * 1.065, 40, 24, PI / 2 + 1.0, PI * 2 - 2.0, 0, style === 'short' ? 1.7 : 2.15), root.clone().lerp(base, .6), .38, .08));
  const dir = (az, el) => new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  if (style === 'long' || style === 'bob') {
    const long = style === 'long', N = long ? 30 : 22, drop = long ? .62 : .2;
    for (let i = 0; i < N; i++) {
      const az = PI + (i / (N - 1) - .5) * 4.3 + rr(-.08, .08), el = rr(.35, .8);
      const p0 = dir(az, el).multiplyScalar(R * .98);
      const side = Math.sin(az), back = -Math.cos(az); // side: -1..1, back: 1 at back
      const ph = rr(0, 6.28), amp = long ? rr(.035, .05) : .012;
      const pts = [p0, dir(az, el * .45).multiplyScalar(R * 1.14)];
      for (let k = 1; k <= 7; k++) {
        const t = k / 7, y = -R * .15 - t * (R * .55 + drop);
        // below the shoulders, side locks fall in front of / behind the shoulder, keeping the arms clear
        const sx = side * (R * 1.1 - t * (long ? R * .55 : R * .1)), sz = (back > -.2 ? -1 : 1) * Math.max(.06, Math.abs(Math.cos(az)) * R * 1.05) * (1 - t * .25) + (back <= -.2 ? .02 : -.03 * t);
        const w = Math.sin(t * 7.5 + ph) * amp * Math.min(1, t * 2.5);
        pts.push(new THREE.Vector3(sx + w * Math.cos(az), y, sz + w * .6));
      }
      parts.push(lock(pts, long ? .074 : .064, long ? .02 : .032, .68, root, tip));
    }
    // side part with sweeping fringe (as on the mascot) + face-framing locks
    const part = .38;
    for (let i = 0; i < 6; i++) {
      const p0 = dir(part + rr(-.06, .06), 1.18).multiplyScalar(R * 1.03);
      const endAz = -(.95 + i * .1);
      const pts = [p0, dir(part * .4 - i * .05, .95 - i * .03).multiplyScalar(R * 1.1), dir(-.35 - i * .08, .62 - i * .02).multiplyScalar(R * 1.12), dir(endAz, .3).multiplyScalar(R * 1.12), dir(endAz - .2, -.25).multiplyScalar(R * 1.1)];
      if (long && i < 3) { pts.push(new THREE.Vector3(-R * .92, -R * .8, R * .36)); pts.push(new THREE.Vector3(-R * .8 - .02, -R * 1.3 - .12, R * .5)); pts.push(new THREE.Vector3(-R * .72 - .04, -R * 1.3 - .34, R * .44)); }
      parts.push(lock(pts, .062, .02, .6, root, tip));
    }
    for (let i = 0; i < 3; i++) {
      const pts = [dir(part + .05, 1.15).multiplyScalar(R * 1.03), dir(part + .5 + i * .12, .78).multiplyScalar(R * 1.11), dir(1.15 + i * .08, .2).multiplyScalar(R * 1.12), dir(1.3 + i * .06, -.3).multiplyScalar(R * 1.1)];
      if (long && i < 2) { pts.push(new THREE.Vector3(R * .95, -R * .8, R * .34)); pts.push(new THREE.Vector3(R * .82 + .02, -R * 1.3 - .14, R * .5)); pts.push(new THREE.Vector3(R * .75 + .04, -R * 1.3 - .36, R * .42)); }
      parts.push(lock(pts, .06, .02, .6, root, tip));
    }
  } else if (style === 'bun') {
    parts.push(paint(new THREE.SphereGeometry(R * .45, 22, 14).translate(0, R * .72, -R * .78), base, .38, .08));
    for (const s of [-1, 1]) parts.push(lock([dir(s * .25, 1.25).multiplyScalar(R * 1.02), dir(s * .85, .62).multiplyScalar(R * 1.1), dir(s * 1.3, 0).multiplyScalar(R * 1.08), dir(s * 1.35, -.45).multiplyScalar(R * 1.04)], .05, .02, .45, root, tip));
  } else {
    for (let i = 0; i < 6; i++) { const az = -.7 + i * .26; parts.push(lock([dir(.35, 1.3).multiplyScalar(R * 1.04), dir(az + .1, 1.0).multiplyScalar(R * 1.13), dir(az - .15, .68).multiplyScalar(R * 1.1)], .075, .04, .55, root, tip)); }
  }
  const g = merge(parts); g.computeBoundingSphere(); hairCache.set(key, g); return g;
}

/* ---------- outfits ---------- */
export const SKINS = ['#f1c7aa', '#e8b896', '#d9a07a', '#b97e58', '#8a5638', '#f5cfb6'];
export const HAIRS = { blonde: 0xe4c48a, honey: 0xc79a5a, brown: 0x5b3a26, black: 0x1e1714, auburn: 0x8c3f22, grey: 0xb7b2ac };
const geoCache = new Map();
function build(o) {
  const key = JSON.stringify(o); if (geoCache.has(key)) return geoCache.get(key);
  const skin = C(o.skin), top = C(o.top), bottom = C(o.bottom ?? o.top), gold = C(0xd8b064), shoe = C(o.shoe ?? 0x111111);
  const G = {};
  const male = o.male;
  // torso (local y=0 at hip pivot)
  const t = [];
  if (o.outfit === 'dress') {
    t.push(paint(lathe([[.0, -.16], [.14, -.16], [.135, -.08], [.122, 0], [.1, .1], [.088, .19], [.098, .27], [.104, .32], [.088, .345], [0, .346]], .78), top, .28, .18));
    t.push(paint(lathe([[.0, .3], [.095, .3], [.115, .36], [.112, .4], [.08, .43], [.04, .45], [0, .451]], .78), skin, .5));
    for (const s of [-1, 1]) { t.push(paint(new THREE.SphereGeometry(.048, 14, 10).scale(1, .9, .85).translate(s * .042, .3, .052), top, .28, .18)); t.push(paint(new THREE.BoxGeometry(.012, .1, .012).rotateZ(s * .15).translate(s * .07, .37, .045), top, .3)); }
    if (o.belt) { t.push(paint(new THREE.TorusGeometry(.092, .016, 6, 28).rotateX(PI / 2).scale(1, 1, .8).translate(0, .19, 0), top, .3, .2)); t.push(paint(new THREE.BoxGeometry(.06, .045, .02).translate(0, .19, .078), gold, .25, 1)); }
    if (o.chain) for (let i = 0; i < 22; i++) { const a = -1.25 + i / 21 * 2.5; t.push(paint(new THREE.TorusGeometry(.008, .003, 4, 8).rotateY(a).translate(Math.sin(a) * .118, .12 - Math.cos(a * 1.6) * .06 + .02, Math.cos(a) * .096), gold, .25, 1)); }
  } else { // jacket / coat / tee
    const long = o.outfit === 'trench', tee = o.outfit === 'tee';
    const prof = long ? [[0, -.42], [.17, -.42], [.16, -.2], [.15, 0], [.135, .12], [.145, .28], male ? [.165, .38] : [.14, .38], [.1, .42], [0, .43]]
      : [[0, -.09], [.145, -.09], [.14, 0], [.13, .12], [.14, .28], male ? [.165, .38] : [.14, .38], [.1, .42], [0, .43]];
    t.push(paint(lathe(prof), top, tee ? .8 : .6));
    if (!tee) { t.push(paint(new THREE.ConeGeometry(.05, .17, 3).rotateX(PI).scale(1, 1, .3).translate(0, .35, .108), C(0xf6f3ee), .6)); if (male) t.push(paint(new THREE.BoxGeometry(.022, .13, .012).translate(0, .32, .118), C(o.tie ?? 0x6b1d27), .4)); }
    if (long) { t.push(paint(new THREE.TorusGeometry(.142, .015, 6, 28).rotateX(PI / 2).scale(1, 1, .8).translate(0, .13, 0), top.clone().multiplyScalar(.8), .6)); for (let i = 0; i < 4; i++) t.push(paint(new THREE.SphereGeometry(.009, 6, 4).translate((i % 2 ? .04 : -.04), .2 + Math.floor(i / 2) * .08, .12), C(0x3a2a1a), .4)); }
    if (o.outfit === 'guard') { for (let i = 0; i < 5; i++) t.push(paint(new THREE.SphereGeometry(.01, 6, 4).translate(0, .05 + i * .07, .118), gold, .3, 1)); t.push(paint(new THREE.TorusGeometry(.137, .016, 6, 28).rotateX(PI / 2).scale(1, 1, .8).translate(0, .08, 0), C(0xf2f2f2), .5)); }
    t.push(paint(new THREE.CylinderGeometry(.04, .045, .05, 12).translate(0, .45, 0), skin, .55));
  }
  t.push(paint(new THREE.CylinderGeometry(.036, .04, .08, 12).translate(0, .47, 0), skin, .55));
  if (o.backpack) t.push(paint(new THREE.BoxGeometry(.2, .24, .1).translate(0, .25, -.15), C(o.backpack), .7));
  G.torso = merge(t);
  // head accessories (in head space, origin at head centre)
  const h = [hairGeo(o.hair, o.hc)];
  if (o.glasses) { const bk = C(0x080808); const el = 1.02;
    for (const sx of [-1, 1]) { const az = sx * .4, d = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(R * 1.2);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize());
      const lens = new THREE.CylinderGeometry(.06, .06, .012, 24).scale(1.22, 1, .8).rotateX(PI / 2); lens.applyQuaternion(q); lens.translate(d.x, d.y, d.z); h.push(paint(lens, bk, .05, .6));
      const fr = new THREE.TorusGeometry(.066, .012, 6, 24).scale(1.2, .82, 1); fr.applyQuaternion(q); fr.translate(d.x, d.y, d.z); h.push(paint(fr, bk, .15, .3)); }
    h.push(paint(new THREE.BoxGeometry(.06, .014, .014).translate(0, Math.sin(el) * R * 1.16, Math.cos(el) * R * 1.16), bk, .1, .5)); }
  if (o.earrings) for (const s of [-1, 1]) h.push(paint(new THREE.TorusGeometry(.026, .008, 8, 18).rotateY(PI / 2 - s * .5).translate(s * R * .93, -R * .42, R * .16), gold, .18, 1));
  if (o.hat === 'bearskin') h.push(paint(new THREE.CapsuleGeometry(R * 1.12, R * 1.5, 6, 18).translate(0, R * 1.1, -.01), C(0x0a0a0a), 1));
  G.head = merge(h);
  // arms
  const sleeve = o.outfit === 'dress' ? skin : (o.outfit === 'tee' ? (o.short ? skin : top) : top);
  G.upper = paint(taperCap(.03, .025, .2), o.outfit === 'tee' ? top : sleeve, .6);
  const fore = [paint(taperCap(.025, .021, .17), sleeve === top && o.outfit !== 'tee' ? top : skin, .6), paint(new THREE.SphereGeometry(.03, 12, 8).scale(1, 1.25, .75).translate(0, -.2, 0), skin, .5)];
  if (o.bracelet) fore.push(paint(new THREE.TorusGeometry(.03, .006, 6, 16).rotateX(PI / 2).translate(0, -.155, 0), gold, .2, 1));
  if (o.outfit === 'guard') fore.push(paint(new THREE.SphereGeometry(.036, 10, 8).translate(0, -.2, 0), C(0xffffff), .7));
  G.fore = merge(fore);
  // legs
  const legC = o.outfit === 'dress' || o.legs === 'skin' ? skin : bottom;
  G.thigh = paint(taperCap(male ? .062 : .062, .042, o.thigh ?? .3), legC, .55);
  const sh = [paint(taperCap(.045, .025, .31), o.legs === 'skin' || o.outfit === 'dress' ? skin : bottom, .6)];
  if (o.heels) {
    sh.push(paint(new THREE.BoxGeometry(.075, .03, .16).rotateX(-.42).translate(0, -.37, .05), shoe, .2, .1));
    sh.push(paint(new THREE.CylinderGeometry(.006, .008, .09, 6).translate(0, -.42, -.03), shoe, .2, .1));
    sh.push(paint(new THREE.TorusGeometry(.04, .006, 6, 16).rotateX(PI / 2).translate(0, -.33, .005), shoe, .2, .1));
    sh.push(paint(new THREE.BoxGeometry(.01, .01, .01).translate(0, -.33, .045), gold, .2, 1));
  } else sh.push(paint(new THREE.BoxGeometry(.085, .06, .2).translate(0, -.37, .045), shoe, o.shoeRough ?? .35));
  G.shin = merge(sh);
  // props
  if (o.prop) G.prop = propGeo(o.prop, o.propColor);
  geoCache.set(key, G); return G;
}
function propGeo(kind, col) {
  const gold = C(0xd8b064);
  if (kind === 'handbag') return merge([paint(new THREE.BoxGeometry(.2, .15, .08).translate(0, -.32, 0), C(0x0d0d0d), .25, .1), paint(new THREE.TorusGeometry(.055, .008, 6, 16, PI).translate(0, -.245, 0), C(0x0d0d0d), .25), paint(new THREE.BoxGeometry(.05, .05, .01).translate(0, -.3, .045), gold, .2, 1)]);
  if (kind === 'shopping') return merge([paint(new THREE.BoxGeometry(.24, .26, .1).translate(0, -.38, 0), C(col ?? 0x10302a), .7), paint(new THREE.TorusGeometry(.045, .006, 4, 12, PI).translate(0, -.25, 0), C(0xd8b064), .5, .5), paint(new THREE.BoxGeometry(.1, .04, .005).translate(0, -.36, .052), C(0xf1dfb4), .5)]);
  if (kind === 'briefcase') return merge([paint(new THREE.BoxGeometry(.3, .22, .07).translate(0, -.34, 0), C(0x3b2518), .45), paint(new THREE.TorusGeometry(.04, .008, 4, 12, PI).translate(0, -.225, 0), C(0x1a1a1a), .4)]);
  if (kind === 'coffee') return merge([paint(new THREE.CylinderGeometry(.035, .028, .11, 12).translate(0, -.22, .03), C(0xf3efe6), .6), paint(new THREE.CylinderGeometry(.037, .037, .015, 12).translate(0, -.16, .03), C(0x222222), .5), paint(new THREE.CylinderGeometry(.036, .03, .04, 12).translate(0, -.22, .03), C(0x10302a), .6)]);
  if (kind === 'umbrella') return merge([paint(new THREE.CylinderGeometry(.006, .006, .75, 6).translate(0, .2, 0), C(0x222222), .4), paint(new THREE.ConeGeometry(.5, .2, 12, 1, true).translate(0, .62, 0), C(col ?? 0x111111), .4)]);
  if (kind === 'pint') return merge([paint(new THREE.CylinderGeometry(.035, .03, .13, 12).translate(0, -.21, .03), C(0xc27a2a), .1, .1), paint(new THREE.CylinderGeometry(.036, .036, .03, 12).translate(0, -.13, .03), C(0xf3ead8), .6)]);
  if (kind === 'teacup') return merge([paint(new THREE.CylinderGeometry(.03, .022, .04, 12).translate(0, -.2, .04), C(0xf6f1ea), .3), paint(new THREE.CylinderGeometry(.05, .05, .006, 14).translate(0, -.222, .04), C(0xf6f1ea), .3)]);
  if (kind === 'phone') return paint(new THREE.BoxGeometry(.06, .11, .01).translate(0, -.22, .03), C(0x111111), .1, .5);
  return null;
}

/* ---------- character assembly ---------- */
export function makeChibi(o) {
  o = { hair: 'long', hc: HAIRS.blonde, skin: SKINS[0], eye: ['#6a3c1e', '#b47a46'], lip: '#d9707a', brow: '#7a5a3a', outfit: 'dress', top: 0x111111, heels: true, ...o };
  const G = build(o);
  const root = new THREE.Group();
  const meshes = [];
  const m = (geo, parent, x = 0, y = 0, z = 0) => { const me = new THREE.Mesh(geo, BODY_MAT); me.position.set(x, y, z); me.castShadow = true; me.receiveShadow = true; parent.add(me); meshes.push(me); return me; };
  const heel = o.heels ? .075 : .03;
  const hips = new THREE.Group(); hips.position.y = HIP + heel; root.add(hips);
  const torso = new THREE.Group(); hips.add(torso); m(G.torso, torso);
  const neck = new THREE.Group(); neck.position.y = .5; torso.add(neck);
  const head = new THREE.Group(); head.position.y = R * .95; neck.add(head);
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTexture(o, false), roughness: .55 });
  const skull = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 28).scale(1, 1.03, .97), faceMat); skull.castShadow = true; head.add(skull); meshes.push(skull);
  m(G.head, head);
  const arm = (s) => { const sh = new THREE.Group(); sh.position.set(s * (o.male ? .155 : .125), .385, 0); torso.add(sh); m(G.upper, sh); const el = new THREE.Group(); el.position.y = -.215; sh.add(el); m(G.fore, el); return { sh, el }; };
  const L = arm(1), Rr = arm(-1);
  const leg = (s) => { const th = new THREE.Group(); th.position.set(s * .072, -.02, 0); hips.add(th); m(G.thigh, th); const kn = new THREE.Group(); kn.position.y = -(o.thigh ?? .3) - .01; th.add(kn); m(G.shin, kn); return { th, kn }; };
  const LL = leg(1), RL = leg(-1);
  let prop = null; if (G.prop) { prop = m(G.prop, o.propHand === 'r' ? Rr.el : L.el); }
  root.scale.setScalar(o.scale ?? 1);
  const c = { g: root, hips, torso, head, neck, L, R: Rr, LL, RL, prop, o, faceMat, open: faceTexture(o, false), shut: faceTexture(o, true), meshes, ph: rnd() * 6, blink: rr(1, 4), t: rnd() * 10, pose: 'stand', emote: null, emoteT: 0 };
  return c;
}
export function setProp(c, kind, color, hand = 'l') {
  if (c.prop) { c.prop.parent.remove(c.prop); c.meshes.splice(c.meshes.indexOf(c.prop), 1); c.prop = null; }
  c.o = { ...c.o, prop: kind, propColor: color };
  if (!kind) return;
  const key = kind + ':' + color; let g = propCache.get(key); if (!g) { g = propGeo(kind, color); propCache.set(key, g); }
  const m = new THREE.Mesh(g, BODY_MAT); m.castShadow = true; (hand === 'r' ? c.R.el : c.L.el).add(m); c.meshes.push(m); c.prop = m;
}
const propCache = new Map();
export function setShadow(c, on) { if (c._sh === on) return; c._sh = on; for (const m of c.meshes) m.castShadow = on; }

/* procedural animation. speed m/s; pose: stand | walk | sit | type | phone | guard */
export function animate(c, dt, speed = 0, pose = 'stand') {
  c.t += dt;
  const walking = speed > .08 && pose !== 'sit' && pose !== 'type';
  c.ph += dt * (walking ? 2.1 + speed * 1.9 : 0);
  const p = c.ph, A = walking ? Math.min(.75, .32 + speed * .16) : 0, w = walking ? 1 : 0;
  c.wk = (c.wk ?? 0) + (w - (c.wk ?? 0)) * Math.min(1, dt * 8); const k = c.wk;
  const sp = Math.sin(p), cp = Math.cos(p);
  const heel = c.o.heels ? .075 : .03;
  if (pose === 'sit' || pose === 'type') {
    c.hips.position.y = .46; c.hips.rotation.x = 0;
    c.LL.th.rotation.x = c.RL.th.rotation.x = -1.5; c.LL.kn.rotation.x = c.RL.kn.rotation.x = 1.45;
    c.LL.th.rotation.z = .05; c.RL.th.rotation.z = -.05;
    if (pose === 'type') { const f = Math.sin(c.t * 14) * .05, f2 = Math.sin(c.t * 12 + 1) * .05; c.L.sh.rotation.set(-.55, 0, -.12); c.R.sh.rotation.set(-.55, 0, .12); c.L.el.rotation.set(-1.0 + f, 0, 0); c.R.el.rotation.set(-1.0 + f2, 0, 0); c.head.rotation.x = .12 + Math.sin(c.t * .4) * .04; }
    else { c.L.sh.rotation.set(-.25, 0, -.1); c.R.sh.rotation.set(-.25, 0, .1); c.L.el.rotation.set(-1.1, 0, .3); c.R.el.rotation.set(-1.1, 0, -.3); c.head.rotation.y = Math.sin(c.t * .5) * .3; }
    c.torso.rotation.set(-.04, 0, 0);
  } else {
    c.hips.position.y = HIP + heel + Math.abs(sp) * .025 * k + Math.sin(c.t * 1.6) * .004 * (1 - k);
    c.hips.rotation.y = sp * .1 * k; c.hips.rotation.z = Math.sin(c.t * .7) * .012 * (1 - k);
    c.torso.rotation.y = -sp * .14 * k; c.torso.rotation.x = (speed > 3 ? .12 : .03) * k;
    const thA = sp * A, thB = -sp * A;
    c.LL.th.rotation.set(thA, 0, .02); c.RL.th.rotation.set(thB, 0, -.02);
    c.LL.kn.rotation.x = Math.max(0, -Math.cos(p + .3)) * A * 1.4 * k + .02; c.RL.kn.rotation.x = Math.max(0, Math.cos(p + .3)) * A * 1.4 * k + .02;
    const carry = !!c.prop && (c.o.prop === 'shopping' || c.o.prop === 'briefcase' || c.o.prop === 'handbag');
    const arm = A * .85;
    c.L.sh.rotation.set(carry ? sp * arm * .25 : -sp * arm, 0, -.1 - (carry ? .08 : 0)); c.R.sh.rotation.set(sp * arm, 0, .1);
    c.L.el.rotation.x = carry ? -.05 : -.25 - Math.max(0, sp) * .3 * k; c.R.el.rotation.x = -.25 - Math.max(0, -sp) * .3 * k;
    if (c.o.prop === 'coffee' || c.o.prop === 'phone') { c.L.sh.rotation.set(-.35, 0, -.05); c.L.el.rotation.x = -1.35; }
    if (c.o.prop === 'umbrella') { c.L.sh.rotation.set(-.3, 0, -.25); c.L.el.rotation.set(-1.25, 0, .2); }
    if (pose === 'phone') { c.L.sh.rotation.set(-1.25, 0, -.15); c.L.el.rotation.x = -.5; c.R.sh.rotation.set(-1.2, 0, .15); c.R.el.rotation.x = -.5; c.head.rotation.x = -.08; }
    if (pose === 'guard') { c.L.sh.rotation.set(0, 0, -.06); c.R.sh.rotation.set(0, 0, .06); c.L.el.rotation.x = c.R.el.rotation.x = -.05; }
    c.head.rotation.y = (Math.sin(c.t * .37 + c.ph) * .25) * (1 - k);
    c.head.rotation.x = pose === 'phone' ? -.08 : Math.sin(c.t * .5) * .03;
    c.head.rotation.z = Math.sin(c.t * .6) * .04 * (1 - k);
  }
  // emotes (player): hair-touch / blow-kiss
  if (c.emote) {
    c.emoteT += dt; const e = Math.min(1, Math.sin(Math.min(PI, c.emoteT / c.emoteD * PI)) * 1.6);
    if (c.emote === 'kiss') { c.R.sh.rotation.x = lerp(c.R.sh.rotation.x, -1.45, e); c.R.sh.rotation.z = lerp(c.R.sh.rotation.z, .55, e); c.R.el.rotation.x = lerp(c.R.el.rotation.x, -1.9, e); c.head.rotation.z = lerp(c.head.rotation.z, .18, e); }
    if (c.emote === 'hair') { c.R.sh.rotation.x = lerp(c.R.sh.rotation.x, -2.6, e); c.R.sh.rotation.z = lerp(c.R.sh.rotation.z, .9, e); c.R.el.rotation.x = lerp(c.R.el.rotation.x, -1.6, e); c.head.rotation.z = lerp(c.head.rotation.z, -.15, e); c.hips.rotation.z = lerp(c.hips.rotation.z, .06, e); }
    if (c.emote === 'wave') { c.R.sh.rotation.x = lerp(c.R.sh.rotation.x, -2.7, e); c.R.sh.rotation.z = lerp(c.R.sh.rotation.z, .3 + Math.sin(c.emoteT * 10) * .25, e); c.R.el.rotation.x = lerp(c.R.el.rotation.x, -.4, e); }
    if (c.emoteT > c.emoteD) c.emote = null;
  }
  // blink
  c.blink -= dt;
  if (c.blink < 0) { c.faceMat.map = c.shut; if (c.blink < -.12) { c.faceMat.map = (c.emote === 'kiss' && c.emoteT < c.emoteD * .8) ? c.shut : c.open; c.blink = rr(2, 5); } }
  else if (c.emote === 'kiss' && c.faceMat.map !== c.shut) c.faceMat.map = c.shut;
}
const lerp = (a, b, t) => a + (b - a) * t;

/* presets */
export const MASCOT = { hair: 'long', hc: 0xe2b56e, outfit: 'dress', top: 0x141212, belt: true, chain: true, heels: true, glasses: true, earrings: true, bracelet: true, prop: 'handbag', skin: '#f1c3a4', eye: ['#5e3418', '#b07a44'], lip: '#e07c86' };
export function randomLook(role) {
  const male = rnd() < (role === 'office' ? .5 : role === 'guard' ? 1 : .38);
  const skin = SKINS[Math.floor(rnd() * SKINS.length)];
  const hcKeys = Object.keys(HAIRS); const hc = HAIRS[hcKeys[Math.floor(rnd() * (male ? hcKeys.length : 5))]];
  const eyes = [['#5e3418', '#b07a44'], ['#2d4f6b', '#7aa9c9'], ['#3c5a2f', '#8fb06a'], ['#3b2414', '#8a5a30']][Math.floor(rnd() * 4)];
  const o = { male, skin, hc, eye: eyes, lip: ['#d9707a', '#c9566a', '#e48a8a', '#b8505c'][Math.floor(rnd() * 4)], brow: '#5a4030', heels: false };
  if (role === 'guard') return { ...o, male: true, outfit: 'guard', top: 0xb0151c, bottom: 0x111318, hat: 'bearskin', hair: 'short', shoe: 0x0a0a0a, shoeRough: .15 };
  if (male) {
    o.hair = 'short';
    if (role === 'office') Object.assign(o, { outfit: rnd() < .3 ? 'trench' : 'suit', top: [0x1d2a3d, 0x2b2b2e, 0x3a3f46, 0x23304a][Math.floor(rnd() * 4)], bottom: 0x1f2430, tie: [0x6b1d27, 0x1f4a3c, 0x2a3f6e][Math.floor(rnd() * 3)], shoe: rnd() < .5 ? 0x3b2518 : 0x111111, prop: rnd() < .6 ? 'briefcase' : 'coffee' });
    else Object.assign(o, { outfit: rnd() < .5 ? 'tee' : 'trench', top: [0xc7b08a, 0x2f4a5f, 0xe9e4da, 0x5a6b4a, 0x7a2a2a][Math.floor(rnd() * 5)], bottom: [0x2a3446, 0x6b5a48, 0x1d1d1f][Math.floor(rnd() * 3)], shoe: 0x5a4030, short: true, backpack: role === 'tourist' ? 0x2f5a7a : null });
    if (o.outfit === 'trench') o.top = 0xb89668;
  } else {
    o.hair = ['long', 'bob', 'bun', 'long'][Math.floor(rnd() * 4)];
    o.earrings = rnd() < .6;
    if (role === 'office') Object.assign(o, { outfit: rnd() < .35 ? 'trench' : 'suit', top: rnd() < .3 ? 0xbf9d6c : [0x23304a, 0x2b2b2e, 0x6a1f2c][Math.floor(rnd() * 3)], bottom: 0x22252c, legs: 'skin', heels: rnd() < .6, prop: rnd() < .5 ? 'coffee' : 'handbag' });
    else Object.assign(o, { outfit: rnd() < .55 ? 'dress' : 'trench', top: [0x111111, 0x7a1e2c, 0x1f4a3c, 0xe8dccb, 0x2a3446, 0xc98a9a, 0xbf9d6c][Math.floor(rnd() * 7)], legs: 'skin', heels: rnd() < .5, belt: rnd() < .5, backpack: role === 'tourist' ? 0xc2563c : null });
    if (o.outfit === 'trench') o.top = [0xbf9d6c, 0xc7a676, 0x8c6b4a][Math.floor(rnd() * 3)];
  }
  o.thigh = .3; o.scale = rr(.95, 1.06) * (male ? 1.05 : 1);
  if (role === 'tourist' && !o.prop) o.prop = 'phone';
  return o;
}
