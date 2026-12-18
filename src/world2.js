import * as THREE from 'three';
import { addLondon, mallPortal, hqPortal } from './london.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from './tex.js';
import { unionFlag } from './landmarks.js';
import { buildSkyline as buildRealSkyline } from './skyline.js';
const { rnd, rr } = T;
const PI = Math.PI;

/* World modelled on the AROMAKER LONDON concept art:
   a polished boulevard with a glowing water channel, Regency arcades,
   the silver wave canopy + glass hall, the giant "A" tower with orbiting skywalks,
   and the Thames skyline (Parliament, St Paul's, Tower Bridge, the Shard, the Eye) behind. */
export const W = { colliders: [], circles: [], night: [], gold: [], wet: [], anim: [], spots: {}, shops: [], cafeSeats: [], lampPos: [], treePos: [], waterMats: [], flagMats: [], timeU: { value: 0 } };
export const MAT = {};
export const BLVD = { x: 23.6, z0: -62, z1: 100 };
// real London season from today's date in London (?season=winter|spring|bloom|summer|autumn&festive=0|1 to preview)
export const SEASON = (() => {
  let m = 6, d = 15; try { const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', month: 'numeric', day: 'numeric' }).formatToParts(new Date()); m = +p.find(x => x.type === 'month').value; d = +p.find(x => x.type === 'day').value; } catch (e) { }
  let key = (m === 12 || m <= 2) ? 'winter' : m === 3 ? 'spring' : m <= 5 ? 'bloom' : m <= 8 ? 'summer' : 'autumn';
  let festive = (m === 11 && d >= 14) || m === 12 || (m === 1 && d <= 6);
  try { const q = new URLSearchParams(location.search); const k = q.get('season'); if (['winter', 'spring', 'bloom', 'summer', 'autumn'].includes(k)) key = k; if (q.has('festive')) festive = q.get('festive') === '1'; } catch (e) { }
  return { key, festive, m, d };
})();
// planting colours that match the season: evergreen and berries in winter, tulips in spring, lavender in summer, heather in autumn
export function plantColor() {
  const k = SEASON.key, c = new THREE.Color(), r = rnd();
  if (k === 'winter') return r < .62 ? c.setHSL(rr(.27, .36), rr(.28, .45), rr(.2, .34)) : r < .84 ? c.setHSL(rr(.98, 1), rr(.6, .75), rr(.32, .42)) : c.setHSL(0, 0, rr(.86, .95));
  if (k === 'spring') return r < .3 ? c.setHSL(rr(.27, .33), rr(.35, .5), rr(.3, .42)) : c.setHSL([.0, .13, .95, .9][Math.floor(rnd() * 4)], rr(.55, .8), rr(.5, .7));
  if (k === 'autumn') return r < .5 ? c.setHSL(rr(.8, .9), rr(.25, .45), rr(.35, .55)) : r < .8 ? c.setHSL(rr(.05, .1), rr(.55, .75), rr(.4, .55)) : c.setHSL(rr(.27, .33), rr(.3, .45), rr(.25, .35));
  return c.setHSL(rr(.72, .86), rr(.35, .6), rr(.52, .76));
}
// age the stucco: rising damp and soot near the pavement, faint rain streaks running down from ledges
function weathered(m) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPw;').replace('#include <project_vertex>', '#include <project_vertex>\nvWPw = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWPw;
float wh1(float x){return fract(sin(x*91.7)*43758.5453);}
float wn1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(wh1(i),wh1(i+1.),f);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float along = vWPw.x * 1.7 + vWPw.z * 1.3;
  float damp = 1. - smoothstep(.0, 1.1, vWPw.y + wn1(along * .8) * .35);
  float streak = smoothstep(.62, .95, wn1(along * 3.1)) * smoothstep(9., 2.5, mod(vWPw.y, 4.)) * .5;
  diffuseColor.rgb *= 1. - damp * .2 - streak * .07; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.95,.94,.9), .5); }`); };
  return m;
}
// channel course traced from the concept art: centre-left in the foreground, sweeping right into the painted hall
const CH = [[104, 1], [70, -1.6], [40, -2.2], [12, 2.2], [-16, 7.4], [-40, 10.8], [-66, 12.6]];
export const chanX = (z) => { if (z >= CH[0][0]) return CH[0][1]; for (let i = 0; i < CH.length - 1; i++) { const [z0, x0] = CH[i], [z1, x1] = CH[i + 1]; if (z <= z0 && z >= z1) { const t = (z0 - z) / (z0 - z1), s = t * t * (3 - 2 * t); return x0 + (x1 - x0) * s; } } return CH[CH.length - 1][1]; };
export const BRIDGES = [33, -14];

const box = (x0, x1, z0, z1, y1 = 30) => W.colliders.push({ x0, x1, z0, z1, y1 });
const M = (o) => new THREE.MeshStandardMaterial(o);
function mesh(g, m, { cast = true, recv = true } = {}) { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = recv; return o; }
function nightMat(m, k) { W.night.push({ mat: m, k }); return m; }
const tmp = new THREE.Object3D();
function suv(g, sx, sy) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * sx, u.getY(i) * sy); return g; }
const inst = (root, geo, mat, list, { cast = true, colors = null } = {}) => { if (!list.length) return null; const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((m, i) => { im.setMatrixAt(i, m); if (colors) im.setColorAt(i, colors[i]); }); im.castShadow = cast; im.receiveShadow = true; root.add(im); return im; };
const Q = new THREE.Quaternion(), S1 = new THREE.Vector3(), P1 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const mtx = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(P1.set(x, y, z), Q.setFromAxisAngle(UP, ry), S1.set(sx, sy, sz));

/* sweep a cross-section along a curve (parallel-transport frames) */
function sweep(curve, N, M2, prof, { uScale = 24, vScale = 28.8, phase = 0 } = {}) {
  const fr = curve.computeFrenetFrames(N, false), pos = [], uv = [], idx = [];
  let len = 0, prev = null;
  for (let i = 0; i <= N; i++) {
    const t = i / N, P = curve.getPointAt(t), n = fr.normals[i], b = fr.binormals[i], { rx, ry } = prof(t);
    if (prev) len += P.distanceTo(prev); prev = P;
    const circ = PI * (rx + ry);
    for (let j = 0; j <= M2; j++) {
      const a = j / M2 * PI * 2 + phase, c = Math.cos(a), s = Math.sin(a);
      pos.push(P.x + n.x * c * rx + b.x * s * ry, P.y + n.y * c * rx + b.y * s * ry, P.z + n.z * c * rx + b.z * s * ry);
      uv.push(j / M2 * circ / uScale, len / vScale);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M2; j++) { const a = i * (M2 + 1) + j, b2 = a + M2 + 1; idx.push(a, b2, a + 1, a + 1, b2, b2 + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return { g, fr };
}
/* flat ribbon band hugging a leg at angle phi */
function ribbon(curve, N, fr, rFn, phi, half, th, rel = 0) {
  const pos = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, P = curve.getPointAt(t), n = fr.normals[i], b = fr.binormals[i], r = rFn(t);
    const ph = phi + Math.sin(t * PI * 1.4) * .5;
    const out = n.clone().multiplyScalar(Math.cos(ph) * r.rx).add(b.clone().multiplyScalar(Math.sin(ph) * r.ry));
    const on = out.clone().normalize(), tg = n.clone().multiplyScalar(-Math.sin(ph)).add(b.clone().multiplyScalar(Math.cos(ph))).normalize();
    const hw = rel ? r.rx * rel * (1 + .25 * Math.sin(t * PI)) : half * (1 + .35 * Math.sin(t * PI));
    const base = P.clone().add(out).addScaledVector(on, .25);
    for (const [s, o] of [[-1, 0], [1, 0], [1, th], [-1, th]]) { const v = base.clone().addScaledVector(tg, s * hw).addScaledVector(on, o); pos.push(v.x, v.y, v.z); }
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b2 = i * 4 + (k + 1) % 4, c = a + 4, d = b2 + 4; idx.push(a, c, b2, b2, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function buildWorld(scene) {
  const root = new THREE.Group(); scene.add(root);
  const add = (g, m, x = 0, y = 0, z = 0, ry = 0, o = {}) => { const me = mesh(g, m, o); me.position.set(x, y, z); me.rotation.y = ry; root.add(me); return me; };
  const goldM = M({ color: 0xd2ad6a, metalness: 1, roughness: .22 }); W.gold.push(goldM); MAT.gold = goldM;
  const silverM = M({ color: 0xe9edf2, metalness: 1, roughness: .16, envMapIntensity: 1.5 }); MAT.silver = silverM;
  const shellM = M({ color: 0xf7f8fb, metalness: .78, roughness: .16, envMapIntensity: 1.2, emissive: 0x5a5c66, emissiveIntensity: .45, side: THREE.DoubleSide });
  const creamP = T.facadePlain('stucco');
  const cream = M({ map: T.tex(creamP.col, { rep: [1, 1] }), normalMap: T.tex(creamP.nrm, { srgb: false, rep: [1, 1] }), normalScale: new THREE.Vector2(.5, .5), color: 0xf4e6cc, roughness: .8 });
  weathered(cream); const creamPlain = weathered(M({ color: 0xf2e6cf, roughness: .78 })); MAT.cream = creamPlain;
  const ironM = M({ color: 0x1b2420, roughness: .45, metalness: .6 }); MAT.iron = ironM;
  const slateM = M({ color: 0x4a5462, roughness: .42, metalness: .35, envMapIntensity: .9 });
  const glassDark = M({ color: 0x182028, metalness: .85, roughness: .06, envMapIntensity: 1.6 });

  /* ---------- polished boulevard floor ---------- */
  const pv = T.yorkStone();
  const floorM = M({ map: T.tex(pv.col, { rep: [1, 1] }), normalMap: T.tex(pv.nrm, { srgb: false, rep: [1, 1] }), normalScale: new THREE.Vector2(.6, .6), color: 0xe4dfd6, roughness: .62, metalness: 0, envMapIntensity: .45 }); floorM.userData.dry = .62;
  // break the tile repetition: large-scale tone variation + damp, glossier patches that catch the lamp light
  floorM.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP;
float vh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(vh(i),vh(i+vec2(1,0)),f.x),mix(vh(i+vec2(0,1)),vh(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return vn(p)*.55+vn(p*2.13+7.)*.3+vn(p*4.7+3.)*.15;}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat mac = fb(vWP.xz * .045); float dmp = smoothstep(.56, .74, fb(vWP.xz * .11 + 31.));\ndiffuseColor.rgb *= mix(.9, 1.06, mac) * (1. - dmp * .2);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * mix(1.25, .9, mac) * (1. - dmp * .7), .04, 1.);');
  };
  W.wet.push(floorM); MAT.floor = floorM;
  const fl = add(suv(new THREE.PlaneGeometry(240, 186), 240 / 7, 186 / 7).rotateX(-PI / 2), floorM, 0, 0, 0, 0, { cast: false }); fl.position.set(0, 0, 27); // ends at the river wall (z -66)

  /* ---------- the street itself: granite setts down the middle, York stone pavements along the shops, a granite kerb between ---------- */
  { const st = T.granitesetts();
    const settsM = M({ map: T.tex(st.col, { rep: [1, 1] }), normalMap: T.tex(st.nrm, { srgb: false, rep: [1, 1] }), normalScale: new THREE.Vector2(.8, .8), color: 0xffffff, roughness: .72 }); settsM.userData.dry = .72; W.wet.push(settsM);
    const sw = 36.8, sz0 = -38, sz1 = 100; const sg = suv(new THREE.PlaneGeometry(sw, sz1 - sz0), sw / 4, (sz1 - sz0) / 4).rotateX(-PI / 2);
    const sm = add(sg, settsM, 0, .004, (sz0 + sz1) / 2, 0, { cast: false });
    const kerbM = M({ color: 0x8f8d88, roughness: .6 }); W.wet.push(kerbM); kerbM.userData.dry = .6;
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(.32, .02, sz1 - sz0), kerbM, sx * (sw / 2 + .16), .01, (sz0 + sz1) / 2, 0, { cast: false });
    add(new THREE.BoxGeometry(sw + .64, .02, .32), kerbM, 0, .01, sz0 - .16, 0, { cast: false }); }

  /* ---------- glowing water channel ---------- */
  const pts = []; for (let z = 100; z >= -63; z -= 1) pts.push(new THREE.Vector3(chanX(z), 0, z));
  W.channel = pts;
  const strip = (off, w, y, mat) => { const pos = [], idx = []; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[Math.min(i + 1, pts.length - 1)], r = pts[Math.max(i - 1, 0)]; const tx = q.x - r.x, tz = q.z - r.z, l = Math.hypot(tx, tz), nx = -tz / l, nz = tx / l; pos.push(p.x + nx * (off - w), y, p.z + nz * (off - w), p.x + nx * (off + w), y, p.z + nz * (off + w)); if (i) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const nm = g.attributes.normal; for (let i = 0; i < nm.count; i++) nm.setXYZ(i, 0, 1, 0); const uv = []; for (let i = 0; i < pts.length; i++) uv.push(0, i / 3, 1, i / 3); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return add(g, mat, 0, 0, 0, 0, { cast: false }); };
  const chanWater = new THREE.MeshPhysicalMaterial({ color: 0x26363a, roughness: .04, metalness: .2, normalMap: T.tex(T.water(), { srgb: false, rep: [1, 1] }), normalScale: new THREE.Vector2(.08, .08), envMapIntensity: 1.8, emissive: 0x071a1e, emissiveIntensity: .25 });
  W.waterMats.push(chanWater); strip(0, 1.35, .03, chanWater);
  const edgeM = nightMat(M({ color: 0xd8d3c7, emissive: 0x9fdcff, emissiveIntensity: .02, roughness: .7 }), 1.2);
  const edgeG = nightMat(M({ color: 0xcfc8ba, emissive: 0xffd9a0, emissiveIntensity: .02, roughness: .75 }), 1.1);
  strip(1.48, .13, .09, edgeM); strip(-1.48, .13, .09, edgeM); strip(1.8, .1, .05, edgeG); strip(-1.8, .1, .05, edgeG);
  for (const sgn of [-1, 1]) strip(sgn * 1.62, .16, .06, creamPlain);
  for (const p of pts) { if (BRIDGES.some(b => Math.abs(p.z - b) < 2.2)) continue; W.circles.push({ x: p.x, z: p.z, r: 1.15 }); }
  // glass footbridges
  for (const bz of BRIDGES) { const cx = chanX(bz); const b = add(new THREE.BoxGeometry(5, .16, 3.2), new THREE.MeshPhysicalMaterial({ color: 0xdff0ff, transparent: true, opacity: .35, roughness: .02, depthWrite: false }), cx, .18, bz, 0, { cast: false }); for (const s of [-1.6, 1.6]) { add(new THREE.BoxGeometry(5, .08, .08), goldM, cx, .95, bz + s); for (const px of [-2.3, 2.3]) add(new THREE.BoxGeometry(.06, .8, .06), goldM, cx + px, .55, bz + s); } }

  /* ---------- Regency arcades both sides ---------- */
  const FD = { dorm: [], chim: [], ped: [], key: [], upil: [], topi: [], pil: [], arch: [], glass: [], back: [], manq: [], win: [], wglass: [], wglassL: [], bal: [], balc: [], urn: [], wis: [], wisC: [], flower: [], flowerC: [], box: [] };
  const BLOCKS = [[-1, -64, -6], [-1, 0, 44], [-1, 50, 98], [1, -64, -10], [1, -4, 40], [1, 46, 98]];
  const shopNames = ['AROMAKER Parfumerie', 'Maison Mayfair', 'Belgravia Couture', 'Bond Street Leather', 'Chelsea Fine Jewels', 'Kensington Silk', 'Harrods Lane Gallery', 'Soho Atelier', 'Covent Garden Café', 'Belgravia Pâtisserie', 'Savile Tailoring', 'Notting Hill Antiques', 'Burlington Florist', 'Piccadilly Tea House', 'Marylebone Perfumery', 'Knightsbridge Bridal'];
  let shopIdx = 0;
  const H1 = 6.6, HT = 16.4;
  /* ---------- individual London buildings: each plot its own material, height, windows and roofline ---------- */
  const bR = T.brickWall(0), bY = T.brickWall(1), asl = T.ashlarWall();
  const wallM = (t, c) => weathered(M({ map: T.tex(t.col, { rep: [1, 1] }), normalMap: T.tex(t.nrm, { srgb: false, rep: [1, 1] }), normalScale: new THREE.Vector2(.35, .35), color: c, roughness: .9 }));
  const redBrickM = wallM(bR, 0xffffff), stockBrickM = wallM(bY, 0xffffff), portlandM = wallM(asl, 0xffffff);
  const portlandTrim = weathered(M({ color: 0xe6e1d6, roughness: .82 }));
  const STY = [{ body: cream, trim: creamPlain, tile: 9 }, { body: portlandM, trim: portlandTrim, tile: 2.4 }, { body: redBrickM, trim: portlandTrim, tile: 2.4 }, { body: stockBrickM, trim: creamPlain, tile: 2.4 }];
  const FLH = [4.0, 3.4, 3.2, 2.9]; // piano nobile tallest, attic floors shortest
  Object.assign(FD, { sash: [], sashL: [], arcC: [], arcP: [], sillC: [], sillP: [], hoodC: [], hoodP: [], lint: [], pipe: [], archC: [] });
  function buildPlot(side, fx, back, za, zb, pl) {
    const xa = Math.min(fx, back), xb = Math.max(fx, back), len = zb - za, cz = (za + zb) / 2, S = STY[pl.st], X = (d) => fx + side * d;
    let h = 0; for (let f = 0; f < pl.floors; f++) h += FLH[f];
    const top = H1 + 1.1 + h; pl.top = top;
    add(suv(new THREE.BoxGeometry(xb - xa, top - H1, len), len / S.tile, (top - H1) / S.tile), S.body, (xa + xb) / 2, H1 + (top - H1) / 2, cz);
    add(new THREE.BoxGeometry(.4, .2, len), S.trim, X(-.1), H1 + 1.1 + FLH[0], cz); // string course over the piano nobile
    if (pl.roof === 'parapet') { add(new THREE.BoxGeometry(.75, .32, len + .1), S.trim, X(-.15), top + .05, cz); add(new THREE.BoxGeometry(.45, 1.0, len), S.body, X(.22), top + .7, cz); add(new THREE.BoxGeometry(.62, .16, len + .1), S.trim, X(.22), top + 1.27, cz); }
    else { add(new THREE.BoxGeometry(1.3, .55, len + .3), S.trim, X(-.05), top + .08, cz); add(new THREE.BoxGeometry(.9, .2, len + .2), S.trim, X(-.25), top + .42, cz); }
    if (pl.roof === 'mansard') {
      const sh = new THREE.Shape(); const ptsR = [[.55, top + .35], [2.3, top + 3.5], [16, top + 3.5], [16, top + .35]].map(([d, y]) => new THREE.Vector2(X(d), y));
      if (side > 0) ptsR.reverse(); sh.setFromPoints(ptsR);
      const rg = new THREE.ExtrudeGeometry(sh, { depth: len - .3, bevelEnabled: false }); rg.translate(0, 0, za + .15); add(rg, slateM);
      for (let k = pl.k0; k < pl.k1; k++) FD.dorm.push(mtx(X(1.35), top + 1.45, pl.z0b + (k - pl.k0 + .5) * pl.bw, side > 0 ? -PI / 2 : PI / 2));
    } else if (pl.roof === 'pitched') {
      const sh = new THREE.Shape(); const ptsR = [[.4, top + .3], [7, top + 4.4], [13.6, top + .3]].map(([d, y]) => new THREE.Vector2(X(d), y));
      if (side > 0) ptsR.reverse(); sh.setFromPoints(ptsR);
      const rg = new THREE.ExtrudeGeometry(sh, { depth: len - .2, bevelEnabled: false }); rg.translate(0, 0, za + .1); add(rg, slateM);
    }
    const cy = top + (pl.roof === 'mansard' ? 3.3 : pl.roof === 'pitched' ? 2.6 : 1.1);
    for (const zc of [za + .55, zb - .55]) if (rnd() < .85) FD.chim.push(mtx(X(rr(4.5, 8)), cy, zc, PI / 2));
    FD.pipe.push(mtx(X(-.07), H1 + 1.1, zb - .3, 0, 1, top - H1 - 1.1, 1));
  }
  const winAt = (side, fx, z, y, wh, pl, f) => {
    const ry = side > 0 ? -PI / 2 : PI / 2, x = fx - side * .03, ww = 1.25, stone = pl.st === 1 || pl.st === 2;
    (rnd() < .42 ? FD.sashL : FD.sash).push(mtx(x, y, z, ry, ww, wh, 1));
    if (pl.st === 0 || pl.st === 1) (stone ? FD.arcP : FD.arcC).push(mtx(x - side * .01, y, z, ry, ww, wh, 1));
    (stone ? FD.sillP : FD.sillC).push(mtx(fx - side * .1, y - wh / 2 - .08, z, ry));
    if (pl.st >= 2) FD.lint.push(mtx(fx - side * .02, y + wh / 2 + .16, z, ry));
    else if (f === 0) (stone ? FD.hoodP : FD.hoodC).push(mtx(fx - side * .1, y + wh / 2 + .22, z, ry));
  };
  for (const [side, z0, z1] of BLOCKS) {
    const fx = side * BLVD.x, back = side * 58, len = z1 - z0, cz = (z0 + z1) / 2;
    const xa = Math.min(fx, back), xb = Math.max(fx, back);
    const gx = fx + side * 3.2;
    add(new THREE.BoxGeometry(Math.abs(back - gx), H1, len), creamPlain, (gx + back) / 2, H1 / 2, cz);
    box(Math.min(fx - .4 * side, back), Math.max(fx - .4 * side, back), z0, z1, HT);
    // the shopfront fascia line runs along the whole terrace
    add(new THREE.BoxGeometry(1.4, 1.1, len + .4), creamPlain, fx - side * .1, H1 + .3, cz);
    add(new THREE.BoxGeometry(1.0, .35, len + .4), creamPlain, fx + side * .05, H1 + .95, cz);
    const nb = Math.round(len / 5.2), bw = len / nb;
    // split the terrace into separate buildings of 2-4 bays: stucco, Portland stone, red brick or yellow stock brick
    const plotOf = []; { let k = 0, prev = -1; while (k < nb) { let n = Math.min(nb - k, [2, 3, 3, 4][Math.floor(rnd() * 4)]); if (nb - k - n === 1) n++; let st; do st = Math.floor(rnd() * 4); while (st === prev); prev = st;
      const floors = [2, 3, 3, 2, 4][Math.floor(rnd() * 5)], roof = st === 0 ? (rnd() < .7 ? 'mansard' : 'parapet') : st === 1 ? (rnd() < .5 ? 'mansard' : 'parapet') : (rnd() < .6 ? 'pitched' : 'parapet');
      const pl = { k0: k, k1: k + n, st, floors, roof, arched: st === 0 && rnd() < .5, z0b: z0 + k * bw, bw }; for (let i = 0; i < n; i++) plotOf.push(pl); buildPlot(side, fx, back, z0 + k * bw, z0 + (k + n) * bw, pl); k += n; } }
    for (let k = 0; k < nb; k++) {
      const z = z0 + (k + .5) * bw;
      FD.pil.push(mtx(fx, H1 / 2, z0 + k * bw, 0, 1, 1, 1));
      // ground floor shop arch (glass front at fx, interior recessed to gx)
      FD.arch.push(mtx(fx, 0, z, side > 0 ? -PI / 2 : PI / 2)); FD.archC.push(new THREE.Color([0x15181a, 0x1e3a2e, 0x1b2a44, 0x5a1c22, 0xe9e2d2, 0x2b2f33][(shopIdx + (k % 2 ? 5 : 0)) % 6]));
      FD.glass.push(mtx(fx - side * .02, 0, z, side > 0 ? -PI / 2 : PI / 2));
      FD.back.push(mtx(gx - side * .02, 0, z, side > 0 ? -PI / 2 : PI / 2));
      for (const dz of [-1.1, 1.1]) if (rnd() < .8) FD.manq.push(mtx((fx + gx) / 2 + side * .4, 0, z + dz, side > 0 ? -PI / 2 : PI / 2));
      // upper floors: windows in the style of this building
      const pl = plotOf[k];
      if (pl.st === 0) FD.upil.push(mtx(fx - side * .08, H1 + .6, z0 + k * bw, 0, 1, (pl.top - H1 - 1.2) / (HT - H1 - 1.2), 1));
      { let y0 = H1 + 1.1; for (let f = 0; f < pl.floors; f++) { const fh = FLH[f], wh = fh * (f === 0 ? .66 : .58), y = y0 + fh * .5;
          if (pl.arched && f < 2) { const ya = y - .1; (f === 0 ? FD.ped : FD.key).push(mtx(fx - side * .1, ya + 1.78, z, side > 0 ? -PI / 2 : PI / 2)); FD.win.push(mtx(fx, ya, z, side > 0 ? -PI / 2 : PI / 2)); (rnd() < .5 ? FD.wglassL : FD.wglass).push(mtx(fx - side * .04, ya, z, side > 0 ? -PI / 2 : PI / 2)); }
          else winAt(side, fx, z, y, wh, pl, f);
          if (f === 0 && pl.st <= 1) FD.balc.push(mtx(fx - side * .02, y0 + .15, z, side > 0 ? -PI / 2 : PI / 2));
          if (f === 0 && (pl.st >= 2 || rnd() < .5)) { FD.box.push(mtx(fx - side * .4, y0 + .3, z, side > 0 ? -PI / 2 : PI / 2)); for (let w = 0; w < 7; w++) { FD.flower.push(mtx(fx - side * .45, y0 + .53 + rr(0, .15), z + rr(-1.2, 1.2), 0, rr(.8, 1.3), rr(.8, 1.2), rr(.8, 1.3))); FD.flowerC.push(plantColor()); } }
          y0 += fh; } }
      // wisteria cascades under the entablature
      if (rnd() < .55 && SEASON.key === 'bloom') for (let w = 0; w < 9; w++) { FD.wis.push(mtx(fx - side * rr(.6, 1.1), H1 - rr(0, .4), z + rr(-2.4, 2.4), rr(0, 6), rr(.7, 1.1), rr(.7, 1.6), rr(.7, 1.1))); FD.wisC.push(new THREE.Color().setHSL(rr(.73, .8), rr(.3, .55), rr(.55, .76))); }
      // shop registry: one shop per 2 bays
      if (k % 2 === 0) {
        const name = shopNames[shopIdx++ % shopNames.length];
        const sz = z0 + (k + 1) * bw;
        W.shops.push({ name, i: W.shops.length, door: new THREE.Vector3(fx - side * 1.0, 0, z), window: new THREE.Vector3(fx - side * 1.6, 0, z + (k + 1 < nb ? bw : 0) * .5), side, col: ['#10302a', '#1d2a3d', '#6b1d27', '#3b2518', '#2b2b2e', '#7a5a2a'][W.shops.length % 6] });
        const sg = T.tex(T.sign(name, { w: 1024, h: 120, font: `600 ${name.length > 18 ? 66 : 76}px "Cormorant Garamond",Georgia,serif`, bg: 'rgba(0,0,0,0)', fg: '#b08a48', border: false }));
        add(new THREE.PlaneGeometry(6.6, .78), M({ map: sg, transparent: true, metalness: .6, roughness: .35, emissive: 0x5a4320, emissiveMap: sg }), fx - side * .76, H1 + .3, sz, side > 0 ? -PI / 2 : PI / 2, { cast: false });
      }
    }
    FD.pil.push(mtx(fx, H1 / 2, z1)); FD.upil.push(mtx(fx - side * .08, H1 + .6, z1));
    // union flags on brackets
    for (let z = z0 + 8; z < z1 - 4; z += 22) { add(new THREE.BoxGeometry(1.9, .07, .07), ironM, fx - side * .95, 5.4, z); flagHang(fx - side * 1.75, 5.35, z); }
  }
  function flagHang(x, y, z) { const g = new THREE.PlaneGeometry(1.15, 1.6, 4, 8).translate(0, -.8, 0); const m = M({ map: flagTexV, side: THREE.DoubleSide, roughness: .8 }); m.onBeforeCompile = (sh) => { sh.uniforms.uT = W.timeU; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x += sin(position.y*3.0 - uT*2.5 + position.z) * .06 * (-position.y);'); }; const f = add(g, m, x, y, z, PI / 2, { cast: true }); return f; }
  // facade instancing
  const archShape = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, 0, PI, false); s.lineTo(-w / 2, 0); return s; };
  const archFrame = (w, h, t) => { const o = archShape(w + t * 2, h + t), i = archShape(w, h); o.holes.push(new THREE.Path(i.getPoints(24).reverse())); const g = new THREE.ExtrudeGeometry(o, { depth: .18, bevelEnabled: false, curveSegments: 24 }); const bars = [new THREE.BoxGeometry(.06, h - .1, .08).translate(0, h / 2, .06)]; for (const y of [h * .32, h * .62]) bars.push(new THREE.BoxGeometry(w, .05, .08).translate(0, y, .06)); for (let k = 1; k < 4; k++) bars.push(new THREE.BoxGeometry(.04, w * .5, .06).rotateZ((k - 2) * .55).translate(Math.sin((k - 2) * .55) * w * .25, h - w / 2 + Math.cos((k - 2) * .55) * w * .25, .05)); return mergeGeometries([g.toNonIndexed(), ...bars.map(b => b.toNonIndexed())]); };
  const shopGlass = new THREE.ShapeGeometry(archShape(4.1, 5.8), 24);
  inst(root, new THREE.BoxGeometry(.9, H1, .9), creamPlain, FD.pil);
  inst(root, archFrame(4.1, 5.8, .18).translate(0, .05, 0), M({ roughness: .38, metalness: .05 }), FD.arch, { colors: FD.archC });
  inst(root, shopGlass, new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .1, roughness: .02, metalness: .2, depthWrite: false, envMapIntensity: 2 }), FD.glass, { cast: false });
  const backM = nightMat(M({ color: 0xf6e5c6, emissive: 0xffd49a, emissiveIntensity: .55, roughness: .8 }), 1.2);
  inst(root, new THREE.PlaneGeometry(5, H1), backM, FD.back.map(m => m.clone().multiply(new THREE.Matrix4().makeTranslation(0, H1 / 2, 0))), { cast: false });
  const manqG = mergeGeometries([new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(.28, 0), new THREE.Vector2(.3, .05), new THREE.Vector2(.05, .08), new THREE.Vector2(.05, .4), new THREE.Vector2(.42, .45), new THREE.Vector2(.32, 1.0), new THREE.Vector2(.16, 1.2), new THREE.Vector2(.2, 1.38), new THREE.Vector2(.14, 1.52), new THREE.Vector2(.05, 1.58), new THREE.Vector2(.0, 1.6)], 18).toNonIndexed(), new THREE.SphereGeometry(.1, 12, 8).translate(0, 1.72, 0).toNonIndexed()]);
  const manqI = inst(root, manqG, M({ roughness: .55 }), FD.manq, { colors: FD.manq.map(() => new THREE.Color([0xf6f1ea, 0xe8c7cf, 0x1a1a1a, 0xc9b28c, 0x7a1e2c, 0xd7dde6][Math.floor(rnd() * 6)])) });
  inst(root, archFrame(1.6, 3.2, .16).translate(0, -1.6, 0), creamPlain, FD.win);
  const wg = new THREE.ShapeGeometry(archShape(1.6, 3.2), 16).translate(0, -1.6, 0);
  inst(root, wg, glassDark, FD.wglass, { cast: false });
  inst(root, wg, nightMat(M({ color: 0x302820, emissive: 0xffc988, emissiveIntensity: .05, roughness: .2, metalness: .3 }), 1.6), FD.wglassL, { cast: false });
  const balG = mergeGeometries([new THREE.CylinderGeometry(.09, .12, .75, 8).translate(0, .38, 0).toNonIndexed()]);
  inst(root, balG, creamPlain, FD.bal);
  const balcG = mergeGeometries([new THREE.BoxGeometry(2.2, .08, .5).translate(0, 0, .25), new THREE.BoxGeometry(2.2, .05, .05).translate(0, .85, .48), ...Array.from({ length: 13 }, (_, i) => new THREE.BoxGeometry(.025, .85, .025).translate(-1.1 + i * 2.2 / 12, .43, .48))].map(g => g.toNonIndexed()));
  inst(root, balcG, ironM, FD.balc);
  inst(root, new THREE.BoxGeometry(.3, .3, 2.3), M({ color: 0x2a3a30, roughness: .7 }), FD.box);
  inst(root, new THREE.IcosahedronGeometry(.18, 1), M({ roughness: .9 }), FD.flower, { colors: FD.flowerC });
  inst(root, new THREE.ConeGeometry(.16, .9, 7).rotateX(PI).translate(0, -.45, 0), M({ roughness: .9 }), FD.wis, { colors: FD.wisC });
  // extra wisteria strands (long cascading racemes) for density
  { const ws = [], wc = []; FD.wis.forEach((m, i) => { if (i % 2) return; const p = new THREE.Vector3().setFromMatrixPosition(m); for (let k = 0; k < 2; k++) { ws.push(mtx(p.x + rr(-.25, .25), p.y - rr(.2, .7), p.z + rr(-.5, .5), rr(0, 6), rr(.5, .8), rr(1.2, 2.1), rr(.5, .8))); wc.push(new THREE.Color().setHSL(rr(.74, .8), rr(.35, .6), rr(.6, .8))); } }); inst(root, new THREE.ConeGeometry(.12, .9, 6).rotateX(PI).translate(0, -.45, 0), M({ roughness: .9, emissive: 0x2a1640, emissiveIntensity: .25 }), ws, { colors: wc, cast: false }); }
  // dormers (slate cheeks, cream arched face, pediment)
  const dormG = mergeGeometries([new THREE.BoxGeometry(1.5, 1.9, 1.2).translate(0, .95, -.4), new THREE.CylinderGeometry(.75, .75, 1.2, 12, 1, false, 0, PI).rotateZ(PI / 2).rotateY(PI / 2).translate(0, 1.9, -.4)].map(g => g.toNonIndexed()));
  inst(root, dormG, creamPlain, FD.dorm);
  inst(root, new THREE.ShapeGeometry(archShape(.9, 1.7), 12).translate(0, .25, .205), nightMat(M({ color: 0x2a2420, emissive: 0xffc27a, emissiveIntensity: .06, roughness: .2 }), 1.4), FD.dorm, { cast: false });
  const chimG = mergeGeometries([new THREE.BoxGeometry(1.3, 2.2, .8).translate(0, 1.1, 0), new THREE.BoxGeometry(1.5, .18, 1).translate(0, 2.25, 0), ...[-.4, 0, .4].map(x => new THREE.CylinderGeometry(.1, .13, .55, 8).translate(x, 2.6, 0))].map(g => g.toNonIndexed()));
  inst(root, chimG, M({ color: 0xb58a6a, roughness: .85 }), FD.chim);
  // triangular pediments over first-floor windows, keystones over second
  const pedS = new THREE.Shape([new THREE.Vector2(-1.25, 0), new THREE.Vector2(1.25, 0), new THREE.Vector2(0, .62)]);
  inst(root, mergeGeometries([new THREE.ExtrudeGeometry(pedS, { depth: .22, bevelEnabled: false }).toNonIndexed(), new THREE.BoxGeometry(2.6, .12, .3).translate(0, 0, .12).toNonIndexed()]), creamPlain, FD.ped);
  inst(root, new THREE.BoxGeometry(.34, .5, .26).translate(0, .1, .1), creamPlain, FD.key);
  inst(root, new THREE.BoxGeometry(.55, HT - H1 - 1.2, .3).translate(0, (HT - H1 - 1.2) / 2, 0), creamPlain, FD.upil);
  { const sw = T.sashWindow(false), sl = T.sashWindow(true), unit = new THREE.PlaneGeometry(1, 1);
    inst(root, unit, M({ map: T.tex(sw.col), roughness: .25, metalness: .1, envMapIntensity: 1.2 }), FD.sash, { cast: false });
    inst(root, unit, nightMat(M({ map: T.tex(sl.col), emissiveMap: T.tex(sl.em), emissive: 0xffffff, emissiveIntensity: .05, roughness: .25 }), 1.3), FD.sashL, { cast: false });
    const arc = mergeGeometries([new THREE.BoxGeometry(.12, 1, .12).translate(-.56, 0, .06), new THREE.BoxGeometry(.12, 1, .12).translate(.56, 0, .06), new THREE.BoxGeometry(1.24, .1, .12).translate(0, .5, .06)].map(g => g.toNonIndexed()));
    inst(root, arc, creamPlain, FD.arcC); inst(root, arc, portlandTrim, FD.arcP);
    const sill = new THREE.BoxGeometry(1.55, .12, .26).translate(0, 0, .1); inst(root, sill, creamPlain, FD.sillC); inst(root, sill, portlandTrim, FD.sillP);
    const hood = mergeGeometries([new THREE.BoxGeometry(1.7, .14, .34).translate(0, .08, .14), new THREE.BoxGeometry(1.5, .14, .2).translate(0, -.04, .08)].map(g => g.toNonIndexed()));
    inst(root, hood, creamPlain, FD.hoodC); inst(root, hood, portlandTrim, FD.hoodP);
    inst(root, mergeGeometries([new THREE.BoxGeometry(1.5, .32, .06).translate(0, 0, .03), new THREE.BoxGeometry(.22, .36, .08).translate(0, 0, .04)].map(g => g.toNonIndexed())), M({ color: 0xb4674c, roughness: .85 }), FD.lint);
    inst(root, new THREE.CylinderGeometry(.05, .05, 1, 6).translate(0, .5, 0), M({ color: 0x15181b, roughness: .5, metalness: .4 }), FD.pipe); }

  /* ---------- striped awnings + café terrace (right side, like the art) ---------- */
  const awnT = T.tex(T.stripes('#1d2a4a', '#f4efe4', 16), { rep: [1, 1] });
  for (let z = -2; z < 38; z += 5.2) { const a = add(new THREE.BoxGeometry(3, .06, 4.8), M({ map: awnT, roughness: .8 }), BLVD.x - 1.5, 5.6, z + 2.6, 0); a.rotation.z = -.32; add(new THREE.BoxGeometry(.06, .5, 4.8), M({ map: awnT }), BLVD.x - 2.95, 5.1, z + 2.6); }
  const chairG = mergeGeometries([new THREE.CylinderGeometry(.22, .22, .05, 14).translate(0, .46, 0), new THREE.TorusGeometry(.2, .025, 6, 14, PI).rotateY(PI / 2).translate(-.2, .72, 0), ...[[-.15, -.15], [.15, -.15], [-.15, .15], [.15, .15]].map(([x, z]) => new THREE.CylinderGeometry(.015, .015, .46, 5).translate(x, .23, z))].map(g => g.toNonIndexed()));
  const chairs = [], tables = [];
  for (let z = 0; z < 36; z += 3.2) for (const x of [15.2, 18.6]) {
    if (Math.abs(x - chanX(z)) < 5) continue;
    tables.push(mtx(x, 0, z)); W.circles.push({ x, z, r: .9 });
    for (const s of [-1, 1]) { chairs.push(mtx(x + s * .75, 0, z, s > 0 ? 0 : PI)); W.cafeSeats.push([x + s * .78, z, s > 0 ? -PI / 2 : PI / 2]); }
  }
  inst(root, mergeGeometries([new THREE.CylinderGeometry(.45, .45, .04, 20).translate(0, .76, 0), new THREE.CylinderGeometry(.04, .22, .74, 8).translate(0, .37, 0)].map(g => g.toNonIndexed())), M({ color: 0xf4f0ea, roughness: .25 }), tables);
  inst(root, chairG, M({ color: 0xb88b55, roughness: .6 }), chairs);
  const glassesI = []; tables.forEach((m) => { const p = new THREE.Vector3().setFromMatrixPosition(m); for (let k = 0; k < 2; k++) glassesI.push(mtx(p.x + rr(-.2, .2), .82, p.z + rr(-.2, .2))); });
  inst(root, new THREE.CylinderGeometry(.03, .02, .12, 8), new THREE.MeshPhysicalMaterial({ color: 0xf6e6c0, transmission: .6, roughness: .05 }), glassesI, { cast: false });
  for (let z = 4; z < 36; z += 9.6) { add(new THREE.CylinderGeometry(.04, .04, 2.6, 6), M({ color: 0xeeeeee }), 16.9, 1.3, z); add(new THREE.ConeGeometry(1.9, .7, 12, 1, true), M({ color: 0xf6f2ea, roughness: .8, side: THREE.DoubleSide }), 16.9, 2.65, z); }
  W.spots.cafe = new THREE.Vector3(14, 0, 18);

  /* ---------- lamps, wisteria trees, planters ---------- */
  const lamps = [];
  for (let z = -40; z <= 98; z += 11) for (const x of [-20.6, 20.6]) lamps.push([x, z]);
  for (let z = -36; z <= 96; z += 22) { lamps.push([chanX(z) - 2.6, z]); }
  W.lampPos = lamps;
  const poolT = T.tex(T.canvas(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,214,150,1)'); r.addColorStop(.35, 'rgba(255,190,120,.45)'); r.addColorStop(1, 'rgba(255,180,110,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }), { rep: [1, 1] });
  const poolM = new THREE.MeshBasicMaterial({ map: poolT, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .5, fog: false }); W.poolMat = poolM;
  const pools = lamps.map(([x, z]) => mtx(x, .04, z, 0, 9, 1, 9));
  for (const m of FD.back) { const p = new THREE.Vector3().setFromMatrixPosition(m); const side = Math.sign(p.x); pools.push(mtx(side * (BLVD.x - 2.4), .035, p.z, 0, 4.2, 1, 6.5)); }
  const poolI = inst(root, new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), poolM, pools, { cast: false }); poolI.renderOrder = 2;
  const postG = mergeGeometries([new THREE.CylinderGeometry(.2, .28, .7, 10).translate(0, .35, 0), new THREE.CylinderGeometry(.08, .1, 4.2, 10).translate(0, 2.7, 0), new THREE.TorusGeometry(.26, .035, 6, 14).rotateX(PI / 2).translate(0, 4.6, 0), new THREE.BoxGeometry(1.2, .06, .06).translate(0, 4.75, 0), new THREE.ConeGeometry(.3, .4, 6).translate(-.55, 5.55, 0), new THREE.ConeGeometry(.3, .4, 6).translate(.55, 5.55, 0), new THREE.ConeGeometry(.34, .45, 6).translate(0, 5.9, 0)].map(g => g.toNonIndexed()));
  const lantG = mergeGeometries([new THREE.CylinderGeometry(.24, .16, .6, 6).translate(-.55, 5.05, 0), new THREE.CylinderGeometry(.24, .16, .6, 6).translate(.55, 5.05, 0), new THREE.CylinderGeometry(.28, .18, .7, 6).translate(0, 5.32, 0)].map(g => g.toNonIndexed()));
  const lanternM = nightMat(M({ color: 0xfff1d6, emissive: 0xffc06a, emissiveIntensity: .4, roughness: .2 }), 5);
  inst(root, postG, ironM, lamps.map(([x, z]) => mtx(x, 0, z, PI / 2)));
  inst(root, lantG, lanternM, lamps.map(([x, z]) => mtx(x, 0, z, PI / 2)), { cast: false });
  lamps.forEach(([x, z]) => W.circles.push({ x, z, r: .35 }));
  // gold bollards along the channel
  { const bl = []; for (let z = -38; z <= 98; z += 4.8) { if (BRIDGES.some(b => Math.abs(z - b) < 3)) continue; for (const s of [-2.2, 2.2]) { const x = chanX(z) + s; bl.push(mtx(x, 0, z)); W.circles.push({ x, z, r: .18 }); } }
    inst(root, new THREE.LatheGeometry([[0, 0], [.14, 0], [.14, .05], [.11, .09], [.1, .6], [.125, .64], [.125, .7], [.09, .74], [.1, .8], [.06, .88], [0, .9]].map(([a, b]) => new THREE.Vector2(a, b)), 14), M({ color: 0x15171a, roughness: .38, metalness: .55 }), bl); }
  // topiary pairs at shop doors
  { const pot = [], ball = []; for (const sp of W.shops) for (const dz of [-1.55, 1.55]) { const x = sp.side * (BLVD.x - .75), z = sp.door.z + dz; if (Math.abs(x) < 20) continue; pot.push(mtx(x, 0, z)); ball.push(mtx(x, 1.05, z, rr(0, 6), 1, rr(.95, 1.15), 1)); W.circles.push({ x, z, r: .35 }); }
    inst(root, new THREE.CylinderGeometry(.3, .24, .62, 14).translate(0, .31, 0), M({ color: 0x1a1d22, roughness: .3, metalness: .4 }), pot);
    inst(root, mergeGeometries([new THREE.IcosahedronGeometry(.36, 2).translate(0, 0, 0).toNonIndexed(), new THREE.CylinderGeometry(.03, .03, .5, 5).translate(0, -.4, 0).toNonIndexed()]), M({ color: 0x3e6a32, roughness: .9 }), ball); }
  // hanging flower baskets on the street lamps
  { const bk = [], fl = [], fc = []; for (const [x, z] of lamps) { if (Math.abs(x) < 20) continue; for (const s of [-1, 1]) { const bz = z + s * .55; bk.push(mtx(x, 3.95, bz)); for (let k = 0; k < 7; k++) { fl.push(mtx(x + rr(-.32, .32), 3.95 + rr(-.35, .12), bz + rr(-.32, .32), 0, 1, rr(1, 1.8), 1)); fc.push(plantColor()); } } }
    inst(root, new THREE.SphereGeometry(.34, 12, 8, 0, PI * 2, PI / 2, PI / 2), ironM, bk);
    inst(root, new THREE.IcosahedronGeometry(.16, 1), M({ roughness: .9 }), fl, { colors: fc, cast: false }); }
  // view-dependent wet-floor light streaks (lamps + shop windows)
  { const st = []; for (const [x, z] of lamps) st.push(mtx(x, 0, z, 0, .9, 7, 1)); for (const m of FD.back) { const p = new THREE.Vector3().setFromMatrixPosition(m); st.push(mtx(Math.sign(p.x) * (BLVD.x - .3), 0, p.z, 0, 2.6, 5, 1)); }
    W.streakU = { value: new THREE.Vector3(0, 2, 60) };
    const sm = new THREE.ShaderMaterial({ uniforms: { uCam: W.streakU, uT: W.timeU }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform vec3 uCam; varying vec2 vP; varying float vS;
        void main(){ vec3 c = (instanceMatrix * vec4(0.,0.,0.,1.)).xyz; float wid = length(instanceMatrix[0].xyz), len = length(instanceMatrix[1].xyz);
          vec2 d = uCam.xz - c.xz; float dl = max(length(d), .001); d /= dl; vec2 n = vec2(-d.y, d.x);
          float L = min(len, dl * .7); vec2 p = c.xz + d * (position.y * L + .2) + n * position.x * wid * (1. - .45 * position.y);
          vP = position.xy; vS = c.x * 3.1 + c.z * 1.7; gl_Position = projectionMatrix * viewMatrix * vec4(p.x, .045, p.y, 1.); }`,
      fragmentShader: `uniform float uT; varying vec2 vP; varying float vS;
        void main(){ float a = pow(clamp(1. - vP.y, 0., 1.), 1.6) * pow(max(0., 1. - abs(vP.x) * 2.), 1.8);
          a *= .65 + .35 * sin(vP.y * 38. - uT * 1.3 + vS) * sin(vP.x * 9. + vS);
          gl_FragColor = vec4(vec3(1., .78, .5) * max(a, 0.) * .55, 1.); }` });
    const sg = new THREE.PlaneGeometry(1, 1, 1, 6).translate(0, .5, 0);
    const si = inst(root, sg, sm, st, { cast: false }); si.frustumCulled = false; si.receiveShadow = false; si.renderOrder = 3; }
  // trees (lilac/wisteria + green)
  const trees = [];
  for (let z = -30; z <= 96; z += 16) { if (Math.abs(z + 4 - 22) > 4) trees.push([-17.6, z + 4, 1]); trees.push([17.6, z - 2, (z / 16 | 0) % 2]); }
  [[-30, -44, 1], [30, -44, 1], [-10, -42, 0], [10, -42, 0]].forEach(t => trees.push(t));
  W.treePos = trees;
  // London planes through the real seasons: bare twigs and seed balls in winter, fresh green in spring, wisteria lilac only in bloom season, gold in autumn
  const barkM = M({ map: T.tex(T.planeBark(), { rep: [1, 1] }), roughness: .95 });
  const SK = SEASON.key;
  const greenPal = SK === 'spring' ? ['#86b551', '#9cc65e', '#74a346', '#a9cf6c'] : SK === 'autumn' ? ['#c8902e', '#b5651d', '#d9a441', '#8a6a2a', '#9c9a3e', '#c47a2a'] : ['#4f7a36', '#3f6a2c', '#5e8a3e', '#6f9a48'];
  const leafGreen = T.tex(SK === 'winter' ? T.twigAtlas(.03) : T.leafAtlas(greenPal, false));
  const leafBloom = SK === 'bloom' ? T.tex(T.leafAtlas(['#b98fd8', '#a77fc4', '#d7c0ec', '#9a72bf', '#e6d4f4', '#c4a3e0'], true)) : leafGreen;
  for (const kind of [0, 1]) {
    const list = trees.filter(t => t[2] === kind); if (!list.length) continue;
    const tpl = treeTemplate(kind);
    const ms = list.map(([x, z]) => { const s = rr(.9, 1.15); tmp.position.set(x, 0, z); tmp.rotation.set(0, rr(0, 6), 0); tmp.scale.set(s, s, s); tmp.updateMatrix(); return tmp.matrix.clone(); });
    inst(root, tpl.bark, barkM, ms); inst(root, tpl.leaf, M({ map: kind ? leafBloom : leafGreen, alphaTest: SK === 'winter' ? .3 : .45, side: THREE.DoubleSide, roughness: .85 }), ms, { cast: SK !== 'winter' });
    list.forEach(([x, z]) => W.circles.push({ x, z, r: .5 }));
  }
  // lavender planters
  const pots = [], potF = [], potC = [];
  for (let z = -38; z <= 96; z += 8) for (const x of [-22, 22]) { if (lamps.some(l => Math.abs(l[0] - x) < 2 && Math.abs(l[1] - z) < 1.5)) continue; pots.push(mtx(x, 0, z)); for (let k = 0; k < 6; k++) { potF.push(mtx(x + rr(-.45, .45), .95 + rr(0, .3), z + rr(-.45, .45), 0, 1, rr(1.4, 2.2), 1)); potC.push(plantColor()); } W.circles.push({ x, z, r: .7 }); }
  inst(root, new THREE.CylinderGeometry(.62, .5, .8, 16).translate(0, .4, 0), creamPlain, pots);
  inst(root, new THREE.IcosahedronGeometry(.28, 1), M({ roughness: .9 }), potF, { colors: potC });
  // benches
  const bench = [];
  for (let z = -20; z <= 90; z += 22) for (const x of [-12, 12]) { if (Math.abs(x - chanX(z)) < 4) continue; bench.push(mtx(x, 0, z, x < 0 ? PI / 2 : -PI / 2)); W.circles.push({ x, z, r: .9 }); }
  const benchG = mergeGeometries([new THREE.BoxGeometry(2, .08, .5).translate(0, .48, 0), new THREE.BoxGeometry(2, .5, .06).translate(0, .78, -.24), new THREE.BoxGeometry(.08, .48, .5).translate(-.9, .24, 0), new THREE.BoxGeometry(.08, .48, .5).translate(.9, .24, 0)].map(g => g.toNonIndexed()));
  inst(root, benchG, M({ color: 0x6b4a31, roughness: .7 }), bench);
  // flower stall (florist quest)
  const stall = new THREE.Group(); stall.position.set(-16.5, 0, 58); stall.rotation.y = PI / 2; root.add(stall);
  const stM = M({ color: 0x1f4a3c, roughness: .5 });
  for (const [w, h, d, x, y, z] of [[4.6, .9, 1.2, 0, .45, 0], [.12, 2.6, .12, -2.2, 1.3, -.5], [.12, 2.6, .12, 2.2, 1.3, -.5]]) { const m = mesh(new THREE.BoxGeometry(w, h, d), stM); m.position.set(x, y, z); stall.add(m); }
  const sa = mesh(new THREE.BoxGeometry(5, .06, 1.8), M({ map: T.tex(T.stripes('#1f4a3c', '#f4efe4', 12)), roughness: .8 })); sa.position.set(0, 2.7, .2); sa.rotation.x = .25; stall.add(sa);
  const bq = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.16, 1), M({ roughness: .8 }), 90);
  for (let i = 0; i < 90; i++) { tmp.position.set(rr(-2, 2), rr(.95, 1.3), rr(-.4, .4)); tmp.scale.setScalar(rr(.7, 1.2)); tmp.updateMatrix(); bq.setMatrixAt(i, tmp.matrix); bq.setColorAt(i, new THREE.Color([0xf1c6d0, 0xffffff, 0xd96a86, 0xb99ad6, 0xf6e2a8, 0xc9a3dc][i % 6])); }
  stall.add(bq); box(-17.3, -15.7, 55.6, 60.4, 2);
  W.spots.florist = new THREE.Vector3(-14.6, 0, 58);

  /* ---------- the concept painting as the matte backdrop (tower, rings, hall, sign, Thames skyline, sky) ---------- */
  W.backdrop = (tex) => {
    const pw = 100, ph = pw * 4096 / 3411;
    // the painting is a dusk scene; regrade it live so it matches real daylight, night and rain. A plain shader with a hard cut-out:
    // everything outside the tower is discarded, so the real sky and the 3D London skyline show through
    const U = { uDay: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, map: { value: tex } }; W.backdropU = U;
    const m = new THREE.ShaderMaterial({ uniforms: U, transparent: false, depthWrite: true, fog: false, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D map; uniform float uDay, uNight, uWet; varying vec2 vUv;
        void main(){ vec4 t = texture2D(map, vUv); if (t.a < .5) discard; vec3 c = t.rgb; float l = dot(c, vec3(.299,.587,.114));
          vec3 dayc = vec3(c.r * .78 + c.b * .05, c.g * 1.06 + c.r * .14, c.b * 1.04 + c.g * .04) * 1.22 + .035;
          vec3 nightc = vec3(c.r * .42, c.g * .46, c.b * .7) + max(c - .72, 0.) * 1.6;
          vec3 wetc = mix(vec3(l) * vec3(.86,.9,.96), c, .35) * .92;
          c = mix(c, dayc, uDay); c = mix(c, nightc, uNight); c = mix(c, wetc, uWet * (1. - uNight * .5)); gl_FragColor = vec4(c, 1.); }` });
    const bd = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph).translate(0, ph / 2 - 1.6, 0), m); bd.position.set(0, 0, -64); bd.renderOrder = -1; bd.userData.noAO = true; (root.parent || root).add(bd); /* kept out of the AO depth pass */ W.backdropMesh = bd;
  };
  W.spots.flagship = new THREE.Vector3(2, 0, -40.5);
  W.spots.officeDoor = new THREE.Vector3(19.6, 0, -34);
  W.spots.mallDoor = new THREE.Vector3(-20.6, 0, 22);
  for (let i = W.shops.length - 1; i >= 0; i--) if (W.shops[i].i !== 0 && Math.hypot(W.shops[i].door.x - W.spots.mallDoor.x, W.shops[i].door.z - W.spots.mallDoor.z) < 4.5) W.shops.splice(i, 1);
  W.portal = mallPortal(root, W, goldM);
  W.hq = hqPortal(root, W, goldM);
  W.spots.bridgePhoto = new THREE.Vector3(chanX(33), 0, 33);
  W.spots.elevator = W.spots.bridgePhoto; W.spots.elevTop = W.spots.bridgePhoto;
  W.legs = [];
  W.clockTex = null;
  addLondon(root, W, { chanX, BLVD, SEASON });
  W.season = SEASON; buildRealSkyline(scene, W);
  return root;
}

const flagTexV = (() => { const c = unionFlag(400, 200); const v = T.canvas(200, 400, (g) => { g.translate(200, 0); g.rotate(PI / 2); g.drawImage(c, 0, 0); }); const t = new THREE.CanvasTexture(v); t.colorSpace = THREE.SRGBColorSpace; return t; })();

function treeTemplate(blossom) {
  const barks = [new THREE.CylinderGeometry(.17, .3, 3.6, 9, 4).translate(0, 1.8, 0)], tips = [];
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + rr(-.3, .3), tilt = rr(.55, .95), L = rr(1.8, 2.6), y0 = rr(2.6, 3.4); const br = new THREE.CylinderGeometry(.05, .11, L, 6).translate(0, L / 2, 0); br.rotateZ(tilt); br.rotateY(a); br.translate(0, y0, 0); barks.push(br); tips.push(new THREE.Vector3(-Math.sin(tilt) * L * Math.cos(a), y0 + Math.cos(tilt) * L, Math.sin(tilt) * L * Math.sin(a))); }
  const leaves = [], c = new THREE.Vector3(0, 5.1, 0), N = blossom ? 170 : 160;
  for (let i = 0; i < N; i++) {
    let p; if (i < 60) { const tp = tips[i % tips.length]; p = tp.clone().add(new THREE.Vector3(rr(-1, 1), rr(-.6, .9), rr(-1, 1))); }
    else { const u = rr(0, 1), v = rr(-1, 1), th = u * PI * 2, r = Math.pow(rr(.35, 1), .5); p = new THREE.Vector3(Math.cos(th) * Math.sqrt(1 - v * v) * 2.6 * r, v * 1.9 * r, Math.sin(th) * Math.sqrt(1 - v * v) * 2.6 * r).add(c); }
    if (blossom && i % 3 === 0) p.y -= rr(.4, 1.4); // drooping wisteria
    const g = new THREE.PlaneGeometry(1.6, 1.6); g.rotateX(rr(-1.2, 1.2)); g.rotateY(rr(0, 6.28)); g.rotateZ(rr(-.6, .6)); g.translate(p.x, p.y, p.z);
    const nrm = p.clone().sub(c).add(new THREE.Vector3(0, .6, 0)).normalize(); const na = g.attributes.normal; for (let k = 0; k < na.count; k++) na.setXYZ(k, nrm.x, nrm.y, nrm.z); leaves.push(g);
  }
  return { bark: mergeGeometries(barks.map(g => g.toNonIndexed())), leaf: mergeGeometries(leaves) };
}

/* ---------- Thames skyline ---------- */
function buildSkyline(far, { M, mesh, nightMat, goldM, creamPlain, silverM }) {
  const add = (g, m, x, y, z, ry = 0) => { const o = mesh(g, m, { cast: false, recv: false }); o.position.set(x, y, z); o.rotation.y = ry; far.add(o); return o; };
  const sand = M({ color: 0xd8c08a, roughness: .8 }), sandLit = nightMat(M({ color: 0xd8c08a, emissive: 0xffc070, emissiveIntensity: .25, roughness: .8 }), .9);
  const slate = M({ color: 0x3a4250, roughness: .6 });
  const gothic = T.tex(T.gothic(), { rep: [1, 4] });
  const gothM = nightMat(M({ map: gothic, color: 0xf0d6a0, emissive: 0xffb860, emissiveIntensity: .2, emissiveMap: gothic, roughness: .8 }), .8);
  // Palace of Westminster (left bank)
  add(new THREE.BoxGeometry(150, 26, 24), gothM, -230, 13, -235);
  const pin = new THREE.InstancedMesh(mergeGeometries([new THREE.BoxGeometry(1.4, 6, 1.4).translate(0, 3, 0), new THREE.ConeGeometry(1, 4, 4).rotateY(PI / 4).translate(0, 8, 0)].map(g => g.toNonIndexed())), sandLit, 70);
  for (let i = 0; i < 70; i++) { tmp.position.set(-303 + i * 2.1, 26, -224); tmp.updateMatrix(); pin.setMatrixAt(i, tmp.matrix); } far.add(pin);
  // Victoria tower
  add(new THREE.BoxGeometry(20, 92, 20), gothM, -298, 46, -245); for (const [dx, dz] of [[9, 9], [-9, 9], [9, -9], [-9, -9]]) add(new THREE.ConeGeometry(1.8, 10, 8), goldM, -298 + dx, 97, -245 + dz);
  // Big Ben (Elizabeth Tower)
  const bb = new THREE.Group(); bb.position.set(-140, 0, -228); bb.scale.setScalar(1.3); far.add(bb);
  const bAdd = (g, m, x, y, z) => { const o = mesh(g, m, { cast: false, recv: false }); o.position.set(x, y, z); bb.add(o); return o; };
  bAdd(new THREE.BoxGeometry(12, 72, 12), gothM, 0, 36, 0); bAdd(new THREE.BoxGeometry(14, 14, 14), sandLit, 0, 79, 0);
  const faceT = new THREE.CanvasTexture(T.clockFace(10, 10)); faceT.colorSpace = THREE.SRGBColorSpace; W.clockTex = faceT;
  const faceM = nightMat(M({ map: faceT, emissiveMap: faceT, emissive: 0xfff0c8, emissiveIntensity: .4 }), 1.4);
  for (let i = 0; i < 4; i++) { const a = i * PI / 2; const f = bAdd(new THREE.CircleGeometry(5.2, 40), faceM, Math.sin(a) * 7.05, 79, Math.cos(a) * 7.05); f.rotation.y = a; }
  bAdd(new THREE.BoxGeometry(12, 10, 12), sandLit, 0, 91, 0); const sp = bAdd(new THREE.ConeGeometry(9.5, 28, 4), slate, 0, 110, 0); sp.rotation.y = PI / 4; bAdd(new THREE.ConeGeometry(.6, 8, 8), goldM, 0, 127, 0);
  for (const [x, z] of [[6, 6], [-6, 6], [6, -6], [-6, -6]]) bAdd(new THREE.ConeGeometry(1, 8, 4), goldM, x, 100, z);
  // St Paul's
  const sp2 = new THREE.Group(); sp2.position.set(-75, 0, -350); sp2.scale.setScalar(1.35); far.add(sp2);
  const portland = nightMat(M({ color: 0xece6d8, emissive: 0xffd9a0, emissiveIntensity: .12, roughness: .8 }), .5);
  const s = (g, m, y) => { const o = mesh(g, m, { cast: false, recv: false }); o.position.y = y; sp2.add(o); return o; };
  s(new THREE.BoxGeometry(70, 26, 34), portland, 13); s(new THREE.CylinderGeometry(19, 19, 18, 40), portland, 35); s(new THREE.CylinderGeometry(15, 15, 8, 40), portland, 48);
  s(new THREE.SphereGeometry(16, 40, 20, 0, PI * 2, 0, PI / 2), M({ color: 0x8a9a96, roughness: .45, metalness: .3 }), 52); s(new THREE.CylinderGeometry(2.6, 3.2, 12, 16), portland, 74); s(new THREE.SphereGeometry(1.4, 12, 8), goldM, 82); s(new THREE.ConeGeometry(.8, 4, 8), goldM, 85);
  for (const x of [-28, 28]) { const tw = mesh(new THREE.CylinderGeometry(4, 4.5, 40, 16), portland, { cast: false, recv: false }); tw.position.set(x, 20, 14); sp2.add(tw); }
  // Tower Bridge (broadside across the river)
  const tb = new THREE.Group(); tb.position.set(2, 0, -285); tb.scale.setScalar(1.45); far.add(tb);
  const tbS = nightMat(M({ color: 0xe8dcc0, emissive: 0xffc070, emissiveIntensity: .25, roughness: .8 }), .9), tbB = M({ color: 0x6f9cc4, roughness: .4, metalness: .4 });
  const tAdd = (g, m, x, y, z) => { const o = mesh(g, m, { cast: false, recv: false }); o.position.set(x, y, z); tb.add(o); return o; };
  for (const x of [-22, 22]) {
    tAdd(new THREE.BoxGeometry(14, 50, 12), tbS, x, 23, 0);
    for (const [dx, dz] of [[6, 5], [-6, 5], [6, -5], [-6, -5]]) { tAdd(new THREE.CylinderGeometry(1.5, 1.6, 50, 10), tbS, x + dx, 25, dz); tAdd(new THREE.ConeGeometry(1.9, 8, 10), slate, x + dx, 54, dz); }
    const r = tAdd(new THREE.ConeGeometry(8, 12, 4), slate, x, 54, 0); r.rotation.y = PI / 4; tAdd(new THREE.ConeGeometry(.3, 4, 6), goldM, x, 61, 0);
  }
  tAdd(new THREE.BoxGeometry(30, 4, 6), tbB, 0, 44, 0); tAdd(new THREE.BoxGeometry(140, 2, 10), M({ color: 0x5a6a7a }), 0, 8, 0);
  for (const sx of [-1, 1]) { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(sx * 29, 34, 5.5), new THREE.Vector3(sx * 45, 20, 5.5), new THREE.Vector3(sx * 70, 10, 5.5)]); tAdd(new THREE.TubeGeometry(c, 20, .6, 6), tbB, 0, 0, 0); const c2 = c.clone(); tAdd(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c.points.map(p => p.clone().setZ(-5.5))), 20, .6, 6), tbB, 0, 0, 0); void c2; }
  // the Shard + City cluster (right bank)
  const glassCity = nightMat(new THREE.MeshPhysicalMaterial({ color: 0x9fb0c8, metalness: .7, roughness: .08, emissive: 0x8fa8ff, emissiveIntensity: .1, envMapIntensity: 1.5 }), .6);
  const shard = add(new THREE.ConeGeometry(26, 210, 4, 1), glassCity, 150, 105, -420); shard.rotation.y = PI / 4;
  add(new THREE.ConeGeometry(4, 20, 4), nightMat(M({ color: 0xffffff, emissive: 0xe8f0ff, emissiveIntensity: .5 }), 2), 150, 212, -420);
  const cityT = T.facade('stone'); const cityM = nightMat(M({ map: T.tex(cityT.map, { rep: [2, 6] }), emissiveMap: T.tex(cityT.em, { rep: [2, 6] }), emissive: 0xffffff, emissiveIntensity: .1, color: 0x8a97b0, roughness: .4, metalness: .4 }), 1.2);
  for (const [x, z, w, h] of [[95, -460, 22, 140], [120, -480, 26, 160], [70, -440, 18, 110], [190, -470, 22, 130], [215, -440, 18, 95], [170, -500, 30, 180], [240, -480, 20, 120], [60, -490, 22, 150]]) add(new THREE.BoxGeometry(w, h, w), cityM, x, h / 2, z);
  add(new THREE.SphereGeometry(16, 24, 18).scale(1, 2.6, 1), glassCity, 200, 40, -520); // the Gherkin
  const wk = new THREE.LatheGeometry([new THREE.Vector2(14, 0), new THREE.Vector2(14, 60), new THREE.Vector2(19, 120), new THREE.Vector2(0, 121)], 4); add(wk, glassCity, 105, 0, -520, PI / 4);
  // low skyline mass
  const sk = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), cityM, 220); let k = 0;
  while (k < 220) { const x = rr(-500, 500), z = rr(-560, -330); if (Math.abs(x - 4) < 50 && z > -330) continue; tmp.position.set(x, 0, z); tmp.scale.set(rr(14, 30), rr(18, 60), rr(14, 30)); tmp.rotation.set(0, 0, 0); tmp.updateMatrix(); sk.setMatrixAt(k++, tmp.matrix); }
  far.add(sk);
  // left-bank low buildings in front
  for (let i = 0; i < 26; i++) add(new THREE.BoxGeometry(rr(12, 22), rr(14, 26), rr(12, 20)), sandLit, rr(-420, -170), 10, rr(-300, -230));
  for (let i = 0; i < 26; i++) add(new THREE.BoxGeometry(rr(12, 22), rr(14, 30), rr(12, 20)), cityM, rr(120, 420), 12, rr(-330, -250));
  // London Eye, lit violet
  const eye = new THREE.Group(); eye.position.set(225, 70, -262); eye.rotation.y = -.5; far.add(eye);
  const eyeM = nightMat(M({ color: 0xe8e4ff, emissive: 0xb889ff, emissiveIntensity: .4, roughness: .3, metalness: .5 }), 2.2);
  const wheel = new THREE.Group(); eye.add(wheel);
  wheel.add(mesh(new THREE.TorusGeometry(62, .9, 8, 120), eyeM, { cast: false })); wheel.add(mesh(new THREE.TorusGeometry(58, .4, 6, 120), eyeM, { cast: false }));
  for (let i = 0; i < 32; i++) { const a = i / 32 * PI * 2; const s2 = mesh(new THREE.CylinderGeometry(.12, .12, 60, 4), eyeM, { cast: false }); s2.position.set(Math.cos(a) * 30, Math.sin(a) * 30, 0); s2.rotation.z = a - PI / 2; wheel.add(s2); const pod = mesh(new THREE.SphereGeometry(1.6, 10, 8), eyeM, { cast: false }); pod.scale.set(1.5, .9, .9); pod.position.set(Math.cos(a) * 63.5, Math.sin(a) * 63.5, 0); wheel.add(pod); }
  for (const sx of [-1, 1]) { const l = mesh(new THREE.CylinderGeometry(1.1, 1.4, 80, 8), eyeM, { cast: false }); l.position.set(sx * 14, -34, -10); l.rotation.z = sx * .18; l.rotation.x = .25; eye.add(l); }
  W.anim.push((t, dt) => { wheel.rotation.z -= dt * .012; });
}

export function groundBounds(x, z) {
  // boulevard + forecourt behind the hall wings
  x = Math.max(-BLVD.x + .45, Math.min(BLVD.x - .45, x));
  z = Math.max(-41.5, Math.min(BLVD.z1 - .5, z));
  return [x, z];
}
