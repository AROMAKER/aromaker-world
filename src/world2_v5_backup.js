import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from './tex.js';
import { unionFlag } from './landmarks.js';
const { rnd, rr } = T;
const PI = Math.PI;

/* World modelled on the AROMAKER LONDON concept art:
   a polished boulevard with a glowing water channel, Regency arcades,
   the silver wave canopy + glass hall, the giant "A" tower with orbiting skywalks,
   and the Thames skyline (Parliament, St Paul's, Tower Bridge, the Shard, the Eye) behind. */
export const W = { colliders: [], circles: [], night: [], gold: [], wet: [], anim: [], spots: {}, shops: [], cafeSeats: [], lampPos: [], treePos: [], waterMats: [], flagMats: [], timeU: { value: 0 } };
export const MAT = {};
export const BLVD = { x: 23.6, z0: -46, z1: 100 };
export const chanX = (z) => 4.2 * Math.sin((z + 46) * .043) - 1.2;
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
  const cream = M({ map: T.tex(creamP.col, { rep: [1, 1] }), normalMap: T.tex(creamP.nrm, { srgb: false, rep: [1, 1] }), normalScale: new THREE.Vector2(.5, .5), color: 0xfbe9c8, roughness: .78 });
  const creamPlain = M({ color: 0xf8e8c8, roughness: .7 }); MAT.cream = creamPlain;
  const ironM = M({ color: 0x1b2420, roughness: .45, metalness: .6 }); MAT.iron = ironM;
  const glassDark = M({ color: 0x182028, metalness: .85, roughness: .06, envMapIntensity: 1.6 });

  /* ---------- polished boulevard floor ---------- */
  const pv = T.pavingPair();
  const floorM = M({ map: T.tex(pv.col, { rep: [1, 1] }), normalMap: T.tex(pv.nrm, { srgb: false, rep: [1, 1] }), normalScale: new THREE.Vector2(.35, .35), color: 0xfff6e8, roughness: .22, metalness: .05, envMapIntensity: .75, emissive: 0x8a6440, emissiveIntensity: .22 });
  W.wet.push(floorM); MAT.floor = floorM;
  const fl = add(suv(new THREE.PlaneGeometry(240, 260), 240 / 9, 260 / 9).rotateX(-PI / 2), floorM, 0, 0, 0, 0, { cast: false }); fl.position.set(0, 0, -10);

  /* ---------- glowing water channel ---------- */
  const pts = []; for (let z = 100; z >= -47; z -= 1) pts.push(new THREE.Vector3(chanX(z), 0, z));
  W.channel = pts;
  const strip = (off, w, y, mat) => { const pos = [], idx = []; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[Math.min(i + 1, pts.length - 1)], r = pts[Math.max(i - 1, 0)]; const tx = q.x - r.x, tz = q.z - r.z, l = Math.hypot(tx, tz), nx = -tz / l, nz = tx / l; pos.push(p.x + nx * (off - w), y, p.z + nz * (off - w), p.x + nx * (off + w), y, p.z + nz * (off + w)); if (i) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const nm = g.attributes.normal; for (let i = 0; i < nm.count; i++) nm.setXYZ(i, 0, 1, 0); const uv = []; for (let i = 0; i < pts.length; i++) uv.push(0, i / 3, 1, i / 3); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return add(g, mat, 0, 0, 0, 0, { cast: false }); };
  const chanWater = new THREE.MeshPhysicalMaterial({ color: 0x24405a, roughness: .02, metalness: .3, normalMap: T.tex(T.water(), { srgb: false, rep: [1, 1] }), normalScale: new THREE.Vector2(.08, .08), envMapIntensity: 2.2, emissive: 0x0a2a4a, emissiveIntensity: .4 });
  W.waterMats.push(chanWater); strip(0, 1.35, .03, chanWater);
  const edgeM = nightMat(M({ color: 0xe8f6ff, emissive: 0x9fdcff, emissiveIntensity: .6, roughness: .3 }), 1.5);
  const edgeG = nightMat(M({ color: 0xfff4dc, emissive: 0xffd9a0, emissiveIntensity: .5, roughness: .3 }), 1.3);
  strip(1.48, .13, .09, edgeM); strip(-1.48, .13, .09, edgeM); strip(1.8, .1, .05, edgeG); strip(-1.8, .1, .05, edgeG);
  for (const sgn of [-1, 1]) strip(sgn * 1.62, .16, .06, creamPlain);
  for (const p of pts) { if (BRIDGES.some(b => Math.abs(p.z - b) < 2.2)) continue; W.circles.push({ x: p.x, z: p.z, r: 1.15 }); }
  // glass footbridges
  for (const bz of BRIDGES) { const cx = chanX(bz); const b = add(new THREE.BoxGeometry(5, .16, 3.2), new THREE.MeshPhysicalMaterial({ color: 0xdff0ff, transparent: true, opacity: .35, roughness: .02, depthWrite: false }), cx, .18, bz, 0, { cast: false }); for (const s of [-1.6, 1.6]) { add(new THREE.BoxGeometry(5, .08, .08), goldM, cx, .95, bz + s); for (const px of [-2.3, 2.3]) add(new THREE.BoxGeometry(.06, .8, .06), goldM, cx + px, .55, bz + s); } }

  /* ---------- Regency arcades both sides ---------- */
  const FD = { pil: [], arch: [], glass: [], back: [], manq: [], win: [], wglass: [], wglassL: [], bal: [], balc: [], urn: [], wis: [], wisC: [], flower: [], flowerC: [], box: [] };
  const BLOCKS = [[-1, -46, -6], [-1, 0, 44], [-1, 50, 98], [1, -46, -10], [1, -4, 40], [1, 46, 98]];
  const shopNames = ['AROMAKER Parfumerie', 'Maison Mayfair', 'Belgravia Couture', 'Bond Street Leather', 'Chelsea Fine Jewels', 'Kensington Silk', 'Harrods Lane Gallery', 'Soho Atelier', 'Covent Garden Café', 'Belgravia Pâtisserie', 'Savile Tailoring', 'Notting Hill Antiques', 'Burlington Florist', 'Piccadilly Tea House', 'Marylebone Perfumery', 'Knightsbridge Bridal'];
  let shopIdx = 0;
  const H1 = 6.6, HT = 16.4;
  for (const [side, z0, z1] of BLOCKS) {
    const fx = side * BLVD.x, back = side * 58, len = z1 - z0, cz = (z0 + z1) / 2;
    const xa = Math.min(fx, back), xb = Math.max(fx, back);
    // upper body (full depth) + recessed ground floor
    const up = add(suv(new THREE.BoxGeometry(xb - xa, HT - H1, len), (xb - xa) / 9, (HT - H1) / 9), cream, (xa + xb) / 2, H1 + (HT - H1) / 2, cz);
    const gx = fx + side * 3.2;
    const gnd = add(new THREE.BoxGeometry(Math.abs(back - gx), H1, len), creamPlain, (gx + back) / 2, H1 / 2, cz);
    box(Math.min(fx - .4 * side, back), Math.max(fx - .4 * side, back), z0, z1, HT);
    // entablature, cornice, roof
    add(new THREE.BoxGeometry(1.4, 1.1, len + .4), creamPlain, fx - side * .1, H1 + .3, cz);
    add(new THREE.BoxGeometry(1.0, .35, len + .4), creamPlain, fx + side * .05, H1 + .95, cz);
    add(new THREE.BoxGeometry(1.6, .8, len + .8), creamPlain, fx, HT, cz);
    add(new THREE.BoxGeometry(xb - xa - 2, 3, len - 2), M({ color: 0x5b6670, roughness: .6 }), (xa + xb) / 2 - side * 1, HT + 1.5, cz);
    for (let z = z0 + .6; z < z1 - .4; z += .6) FD.bal.push(mtx(fx - side * .35, HT + .4, z));
    const nb = Math.round(len / 5.2), bw = len / nb;
    for (let k = 0; k < nb; k++) {
      const z = z0 + (k + .5) * bw;
      FD.pil.push(mtx(fx, H1 / 2, z0 + k * bw, 0, 1, 1, 1));
      // ground floor shop arch (glass front at fx, interior recessed to gx)
      FD.arch.push(mtx(fx, 0, z, side > 0 ? -PI / 2 : PI / 2));
      FD.glass.push(mtx(fx - side * .02, 0, z, side > 0 ? -PI / 2 : PI / 2));
      FD.back.push(mtx(gx - side * .02, 0, z, side > 0 ? -PI / 2 : PI / 2));
      for (const dz of [-1.1, 1.1]) if (rnd() < .8) FD.manq.push(mtx((fx + gx) / 2 + side * .4, 0, z + dz, side > 0 ? -PI / 2 : PI / 2));
      // upper arched windows (2 floors)
      for (let f = 0; f < 2; f++) { const y = H1 + 2.5 + f * 4.0; FD.win.push(mtx(fx, y, z, side > 0 ? -PI / 2 : PI / 2)); (rnd() < .6 ? FD.wglassL : FD.wglass).push(mtx(fx - side * .04, y, z, side > 0 ? -PI / 2 : PI / 2));
        if (f === 0) { FD.balc.push(mtx(fx - side * .02, y - 1.7, z, side > 0 ? -PI / 2 : PI / 2)); FD.box.push(mtx(fx - side * .4, y - 1.55, z, side > 0 ? -PI / 2 : PI / 2)); for (let w = 0; w < 7; w++) { FD.flower.push(mtx(fx - side * .45, y - 1.32 + rr(0, .15), z + rr(-1.2, 1.2), 0, rr(.8, 1.3), rr(.8, 1.2), rr(.8, 1.3))); FD.flowerC.push(new THREE.Color().setHSL(rr(.74, .83), rr(.35, .6), rr(.55, .75))); } } }
      // wisteria cascades under the entablature
      if (rnd() < .55) for (let w = 0; w < 9; w++) { FD.wis.push(mtx(fx - side * rr(.6, 1.1), H1 - rr(0, .4), z + rr(-2.4, 2.4), rr(0, 6), rr(.7, 1.1), rr(.7, 1.6), rr(.7, 1.1))); FD.wisC.push(new THREE.Color().setHSL(rr(.73, .8), rr(.3, .55), rr(.55, .76))); }
      // shop registry: one shop per 2 bays
      if (k % 2 === 0) {
        const name = shopNames[shopIdx++ % shopNames.length];
        const sz = z0 + (k + 1) * bw;
        W.shops.push({ name, i: W.shops.length, door: new THREE.Vector3(fx - side * 1.0, 0, z), window: new THREE.Vector3(fx - side * 1.6, 0, z + (k + 1 < nb ? bw : 0) * .5), side, col: ['#10302a', '#1d2a3d', '#6b1d27', '#3b2518', '#2b2b2e', '#7a5a2a'][W.shops.length % 6] });
        const sg = T.tex(T.sign(name, { w: 1024, h: 120, font: `600 ${name.length > 18 ? 66 : 76}px "Cormorant Garamond",Georgia,serif`, bg: 'rgba(0,0,0,0)', fg: '#b08a48', border: false }));
        add(new THREE.PlaneGeometry(6.6, .78), M({ map: sg, transparent: true, metalness: .6, roughness: .35, emissive: 0x5a4320, emissiveMap: sg }), fx - side * .76, H1 + .3, sz, side > 0 ? -PI / 2 : PI / 2, { cast: false });
      }
    }
    FD.pil.push(mtx(fx, H1 / 2, z1));
    // union flags on brackets
    for (let z = z0 + 8; z < z1 - 4; z += 22) { add(new THREE.BoxGeometry(1.9, .07, .07), ironM, fx - side * .95, 5.4, z); flagHang(fx - side * 1.75, 5.35, z); }
  }
  function flagHang(x, y, z) { const g = new THREE.PlaneGeometry(1.15, 1.6, 4, 8).translate(0, -.8, 0); const m = M({ map: flagTexV, side: THREE.DoubleSide, roughness: .8 }); m.onBeforeCompile = (sh) => { sh.uniforms.uT = W.timeU; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x += sin(position.y*3.0 - uT*2.5 + position.z) * .06 * (-position.y);'); }; const f = add(g, m, x, y, z, PI / 2, { cast: true }); return f; }
  // facade instancing
  const archShape = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, 0, PI, false); s.lineTo(-w / 2, 0); return s; };
  const archFrame = (w, h, t) => { const o = archShape(w + t * 2, h + t), i = archShape(w, h); o.holes.push(new THREE.Path(i.getPoints(24).reverse())); const g = new THREE.ExtrudeGeometry(o, { depth: .18, bevelEnabled: false, curveSegments: 24 }); const bars = [new THREE.BoxGeometry(.06, h - .1, .08).translate(0, h / 2, .06)]; for (const y of [h * .32, h * .62]) bars.push(new THREE.BoxGeometry(w, .05, .08).translate(0, y, .06)); for (let k = 1; k < 4; k++) bars.push(new THREE.BoxGeometry(.04, w * .5, .06).rotateZ((k - 2) * .55).translate(Math.sin((k - 2) * .55) * w * .25, h - w / 2 + Math.cos((k - 2) * .55) * w * .25, .05)); return mergeGeometries([g.toNonIndexed(), ...bars.map(b => b.toNonIndexed())]); };
  const shopGlass = new THREE.ShapeGeometry(archShape(4.1, 5.8), 24);
  inst(root, new THREE.BoxGeometry(.9, H1, .9), creamPlain, FD.pil);
  inst(root, archFrame(4.1, 5.8, .18).translate(0, .05, 0), goldM, FD.arch);
  inst(root, shopGlass, new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .1, roughness: .02, metalness: .2, depthWrite: false, envMapIntensity: 2 }), FD.glass, { cast: false });
  const backM = nightMat(M({ color: 0xf6e5c6, emissive: 0xffd49a, emissiveIntensity: .55, roughness: .8 }), 1.2);
  inst(root, new THREE.PlaneGeometry(5, H1), backM, FD.back.map(m => m.clone().multiply(new THREE.Matrix4().makeTranslation(0, H1 / 2, 0))), { cast: false });
  const manqG = mergeGeometries([new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(.28, 0), new THREE.Vector2(.3, .05), new THREE.Vector2(.05, .08), new THREE.Vector2(.05, .4), new THREE.Vector2(.42, .45), new THREE.Vector2(.32, 1.0), new THREE.Vector2(.16, 1.2), new THREE.Vector2(.2, 1.38), new THREE.Vector2(.14, 1.52), new THREE.Vector2(.05, 1.58), new THREE.Vector2(.0, 1.6)], 18).toNonIndexed(), new THREE.SphereGeometry(.1, 12, 8).translate(0, 1.72, 0).toNonIndexed()]);
  const manqI = inst(root, manqG, M({ roughness: .55 }), FD.manq, { colors: FD.manq.map(() => new THREE.Color([0xf6f1ea, 0xe8c7cf, 0x1a1a1a, 0xc9b28c, 0x7a1e2c, 0xd7dde6][Math.floor(rnd() * 6)])) });
  inst(root, archFrame(1.6, 3.2, .16).translate(0, -1.6, 0), creamPlain, FD.win);
  const wg = new THREE.ShapeGeometry(archShape(1.6, 3.2), 16).translate(0, -1.6, 0);
  inst(root, wg, glassDark, FD.wglass, { cast: false });
  inst(root, wg, nightMat(M({ color: 0x302820, emissive: 0xffc988, emissiveIntensity: .35, roughness: .2, metalness: .3 }), 1.6), FD.wglassL, { cast: false });
  const balG = mergeGeometries([new THREE.CylinderGeometry(.09, .12, .75, 8).translate(0, .38, 0).toNonIndexed()]);
  inst(root, balG, creamPlain, FD.bal);
  const balcG = mergeGeometries([new THREE.BoxGeometry(2.2, .08, .5).translate(0, 0, .25), new THREE.BoxGeometry(2.2, .05, .05).translate(0, .85, .48), ...Array.from({ length: 13 }, (_, i) => new THREE.BoxGeometry(.025, .85, .025).translate(-1.1 + i * 2.2 / 12, .43, .48))].map(g => g.toNonIndexed()));
  inst(root, balcG, ironM, FD.balc);
  inst(root, new THREE.BoxGeometry(.3, .3, 2.3), M({ color: 0x2a3a30, roughness: .7 }), FD.box);
  inst(root, new THREE.IcosahedronGeometry(.18, 1), M({ roughness: .9 }), FD.flower, { colors: FD.flowerC });
  inst(root, new THREE.ConeGeometry(.16, .9, 7).rotateX(PI).translate(0, -.45, 0), M({ roughness: .9 }), FD.wis, { colors: FD.wisC });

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
  // trees (lilac/wisteria + green)
  const trees = [];
  for (let z = -30; z <= 96; z += 16) { trees.push([-17.6, z + 4, 1]); trees.push([17.6, z - 2, (z / 16 | 0) % 2]); }
  [[-30, -44, 1], [30, -44, 1], [-10, -42, 0], [10, -42, 0]].forEach(t => trees.push(t));
  W.treePos = trees;
  const barkM = M({ map: T.tex(T.bark(), { rep: [2, 2] }), roughness: 1 });
  const leafBloom = T.tex(T.leafAtlas(['#b98fd8', '#a77fc4', '#d7c0ec', '#9a72bf', '#e6d4f4', '#c4a3e0'], true));
  const leafGreen = T.tex(T.leafAtlas(['#4f7a36', '#3f6a2c', '#5e8a3e', '#6f9a48'], false));
  for (const kind of [0, 1]) {
    const list = trees.filter(t => t[2] === kind); if (!list.length) continue;
    const tpl = treeTemplate(kind);
    const ms = list.map(([x, z]) => { const s = rr(.9, 1.15); tmp.position.set(x, 0, z); tmp.rotation.set(0, rr(0, 6), 0); tmp.scale.set(s, s, s); tmp.updateMatrix(); return tmp.matrix.clone(); });
    inst(root, tpl.bark, barkM, ms); inst(root, tpl.leaf, M({ map: kind ? leafBloom : leafGreen, alphaTest: .45, side: THREE.DoubleSide, roughness: .85 }), ms);
    list.forEach(([x, z]) => W.circles.push({ x, z, r: .5 }));
  }
  // lavender planters
  const pots = [], potF = [], potC = [];
  for (let z = -38; z <= 96; z += 8) for (const x of [-22, 22]) { if (lamps.some(l => Math.abs(l[0] - x) < 2 && Math.abs(l[1] - z) < 1.5)) continue; pots.push(mtx(x, 0, z)); for (let k = 0; k < 6; k++) { potF.push(mtx(x + rr(-.45, .45), .95 + rr(0, .3), z + rr(-.45, .45), 0, 1, rr(1.4, 2.2), 1)); potC.push(new THREE.Color().setHSL(rr(.72, .8), rr(.35, .55), rr(.5, .7))); } W.circles.push({ x, z, r: .7 }); }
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

  /* ---------- glass hall + silver wave canopy + oval sign ---------- */
  const hallC = new THREE.Vector3(0, 0, -90), hallR = 40;
  W.circles.push({ x: 0, z: -90, r: hallR + .4 });
  const arcA = Math.asin(26 / hallR);
  const hallGlass = new THREE.MeshPhysicalMaterial({ color: 0xfff2da, transparent: true, opacity: .16, roughness: .03, metalness: .1, depthWrite: false, envMapIntensity: 1.8, side: THREE.DoubleSide });
  const hg = add(new THREE.CylinderGeometry(hallR, hallR, 11, 64, 1, true, -arcA, arcA * 2), hallGlass, 0, 5.5, -90, 0, { cast: false }); hg.renderOrder = 3;
  for (let i = 0; i <= 24; i++) { const a = -arcA + i / 24 * arcA * 2; add(new THREE.BoxGeometry(.16, 11, .16), goldM, Math.sin(a) * hallR, 5.5, -90 + Math.cos(a) * hallR, 0, { cast: false }); }
  for (const y of [3.6, 7.3, 11]) { const ring = add(new THREE.TorusGeometry(hallR, .07, 4, 64, arcA * 2), goldM, 0, y, -90, 0, { cast: false }); ring.rotation.set(PI / 2, 0, PI / 2 - arcA); }
  // interior: warm floor, back wall, chandeliers, displays
  const inner = M({ color: 0xf7e8cc, emissive: 0xffd9a0, emissiveIntensity: .35, roughness: .3 }); nightMat(inner, .6);
  add(new THREE.CircleGeometry(hallR - .2, 48, PI / 2 - arcA - .2, arcA * 2 + .4).rotateX(-PI / 2), inner, 0, .03, -90, 0, { cast: false });
  add(new THREE.PlaneGeometry(56, 11), nightMat(M({ color: 0xe8cfa0, emissive: 0xffc77a, emissiveIntensity: .7, roughness: .6, metalness: .3 }), 1.4), 0, 5.5, -78, 0, { cast: false });
  const chand = []; for (const [x, z] of [[-12, -60], [0, -58], [12, -60], [-6, -68], [6, -68]]) { chand.push(mtx(x, 8.6, z)); }
  inst(root, mergeGeometries([new THREE.SphereGeometry(.9, 16, 12).scale(1, .6, 1), new THREE.TorusGeometry(1.2, .06, 6, 24).rotateX(PI / 2).translate(0, -.3, 0), new THREE.CylinderGeometry(.02, .02, 2.5, 4).translate(0, 1.3, 0)].map(g => g.toNonIndexed())), nightMat(M({ color: 0xfff6de, emissive: 0xffdd99, emissiveIntensity: 1.6, metalness: .4 }), 3.2), chand, { cast: false });
  for (let i = 0; i < 6; i++) { const x = -15 + i * 6; add(new THREE.CylinderGeometry(.9, 1, 1.1, 24), M({ color: 0x0f2b25, roughness: .3 }), x, .55, -66); add(new THREE.CylinderGeometry(.16, .2, .5, 16), new THREE.MeshPhysicalMaterial({ color: 0xf1d79a, transmission: .6, roughness: .05, thickness: .3 }), x, 1.35, -66); }
  // doors
  add(new THREE.BoxGeometry(5, 3.6, .1), new THREE.MeshPhysicalMaterial({ color: 0x2a3a37, transparent: true, opacity: .45, roughness: .04, emissive: 0xffd39a, emissiveIntensity: .3 }), 0, 1.8, -50.15, 0, { cast: false });
  add(new THREE.BoxGeometry(5.3, .16, .2), goldM, 0, 3.65, -50.1); add(new THREE.BoxGeometry(.14, 3.6, .2), goldM, 0, 1.8, -50.1);
  W.spots.flagship = new THREE.Vector3(0, 0, -48.4);
  W.spots.officeDoor = new THREE.Vector3(17.4, 0, -51.6);
  const odT = T.tex(T.sign('總部辦公室', { w: 512, h: 128, font: '700 58px "Noto Sans TC",sans-serif', bg: '#0b0d0d' }));
  add(new THREE.PlaneGeometry(2.6, .65), nightMat(M({ map: odT, emissiveMap: odT, emissive: 0xffffff, emissiveIntensity: .4 }), 1), 16.3, 3.5, -53.3, -.42, { cast: false });
  add(new THREE.BoxGeometry(2.4, 3, .1), new THREE.MeshPhysicalMaterial({ color: 0x2a3a37, transparent: true, opacity: .5, roughness: .04 }), 16.1, 1.5, -53.6, -.42, { cast: false });
  // the silver wave canopy
  const NU = 90, NV = 30, cpos = [], cidx = [];
  const cy = (u, v) => { const au = Math.abs(u); let y = 13.5 - 11.5 * Math.pow(au, 3.2) + 2.6 * Math.pow(1 - v, 2.4) * (1 - au * .6) + .8 * Math.sin(u * PI * 1.5) * (1 - au); return Math.max(.2, y); };
  const cxz = (u, v) => { const au = Math.abs(u); const x = u * 50; const zf = -44 - 4 * Math.cos(u * PI / 2) + 6 * au * au; return [x, zf - v * (42 - 16 * au * au)]; };
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { const u = -1 + 2 * i / NU, v = j / NV; const [x, z] = cxz(u, v); cpos.push(x, cy(u, v), z); }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b2 = a + NV + 1; cidx.push(a, a + 1, b2, a + 1, b2 + 1, b2); }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cpos, 3)); cg.setIndex(cidx); cg.computeVertexNormals();
  const canopy = add(cg, shellM, 0, 0, 0);
  const lip = []; for (let i = 0; i <= NU; i++) { const u = -1 + 2 * i / NU; const [x, z] = cxz(u, 0); lip.push(new THREE.Vector3(x, cy(u, 0) - .1, z)); }
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lip), 160, .32, 8), silverM, 0, 0, 0);
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lip.map(p => p.clone().add(new THREE.Vector3(0, -.45, .15)))), 160, .08, 6), nightMat(M({ color: 0xcff0ff, emissive: 0x8fd8ff, emissiveIntensity: 1, roughness: .3 }), 3.5), 0, 0, 0, 0, { cast: false });
  for (const s of [-1, 1]) { box(s > 0 ? 42 : -54, s > 0 ? 54 : -42, -64, -44, 6); }
  // oval sign
  const ovT = T.tex(T.canvas(1024, 600, (g) => { g.fillStyle = '#0c0c0e'; g.beginPath(); g.ellipse(512, 300, 506, 294, 0, 0, 7); g.fill(); g.strokeStyle = '#3a3226'; g.lineWidth = 8; g.stroke(); T.drawEmblem(g, 452, 70, 170, '#d9b46c'); g.fillStyle = '#d9b46c'; g.textAlign = 'center'; g.font = '600 132px "Cormorant Garamond",Georgia,serif'; g.fillText('AROMAKER', 512, 380); g.font = '500 46px "Cormorant Garamond",Georgia,serif'; g.fillText('L O N D O N', 512, 460); }), { rep: [1, 1] });
  const ov = add(new THREE.CircleGeometry(1, 64).scale(8.6, 5, 1), nightMat(M({ map: ovT, emissiveMap: ovT, emissive: 0xffe2a8, emissiveIntensity: .35, roughness: .25, metalness: .3, transparent: true }), 1.1), 0, 11.6, -45.6, 0, { cast: false });
  ov.rotation.x = -.12;
  add(new THREE.TorusGeometry(1, .05, 6, 64).scale(8.7, 5.08, 1), silverM, 0, 11.6, -45.62).rotation.x = -.12;

  /* ---------- the "A" tower ---------- */
  const cw = T.curtain();
  const towerGlass = nightMat(new THREE.MeshPhysicalMaterial({ map: T.tex(cw.map), emissiveMap: T.tex(cw.em), emissive: 0xffd9a8, emissiveIntensity: .2, color: 0x3a4658, metalness: .8, roughness: .06, envMapIntensity: 1.6, clearcoat: 1, clearcoatRoughness: .04 }), .9);
  MAT.glass = towerGlass;
  const blueLine = nightMat(M({ color: 0xbfe9ff, emissive: 0x7fd4ff, emissiveIntensity: 1.4, roughness: .3 }), 3.2);
  const legs = [
    { p: [[-36, 0, -84], [-26, 30, -88], [-6, 70, -94], [16, 115, -98], [30, 150, -100], [38, 172, -101]], r0: 9, r1: 3.6, bell: 3.1 },
    { p: [[34, 0, -86], [26, 32, -90], [8, 66, -95], [-12, 100, -98], [-26, 124, -99], [-33, 136, -100]], r0: 8.5, r1: 3.4, bell: 2.5 },
    { p: [[10, 0, -118], [6, 30, -116], [-6, 62, -113], [-18, 88, -112], [-26, 104, -111]], r0: 7, r1: 3, bell: 2.1 },
  ];
  W.legs = [];
  const gardenPos = [], gardenC = [], terr = [];
  legs.forEach((L, li) => {
    const curve = new THREE.CatmullRomCurve3(L.p.map(a => new THREE.Vector3(...a)), false, 'centripetal');
    const prof = (t) => { const r = L.r0 + (L.r1 - L.r0) * Math.pow(t, .7) + .9 * Math.sin(t * PI); return { rx: r, ry: r * .72 }; };
    const { g, fr } = sweep(curve, 90, 28, prof, { uScale: 12, vScale: 16 });
    add(g, towerGlass);
    for (const [phi, rel] of [[.25, .58], [PI - .2, .42], [PI * 1.55, .16]]) {
      add(ribbon(curve, 90, fr, prof, phi, 0, .5, rel), shellM, 0, 0, 0, 0);
      add(ribbon(curve, 90, fr, (t) => { const p = prof(t); return { rx: p.rx + .55, ry: p.ry + .55 }; }, phi + rel * .9, .1, .05), blueLine, 0, 0, 0, 0, { cast: false });
    }
    // bell tip
    const end = curve.getPointAt(1), tan = curve.getTangentAt(1);
    const bell = new THREE.LatheGeometry([new THREE.Vector2(L.r1 * 1.05, 0), new THREE.Vector2(L.r1 * 1.15, 3), new THREE.Vector2(L.r1 * 1.5, 7), new THREE.Vector2(L.r1 * 2.3, 10.5), new THREE.Vector2(L.r1 * L.bell, 12.5), new THREE.Vector2(L.r1 * L.bell * .96, 12.9)], 36);
    bell.scale(1, 1, .75);
    const bm = add(bell, M({ color: 0xeef1f5, metalness: .95, roughness: .14, side: THREE.DoubleSide, envMapIntensity: 1.6 }), end.x, end.y, end.z);
    bm.quaternion.setFromUnitVectors(UP, tan); bm.rotation.y += 0;
    add(new THREE.TorusGeometry(L.r1 * L.bell * .98, .12, 6, 48), blueLine, 0, 0, 0, 0, { cast: false }).position.copy(end.clone().addScaledVector(tan, 12.8));
    root.children[root.children.length - 1].quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
    // sky gardens: lit terrace bands + greenery on the outer face
    for (const t of [.22, .38, .54, .7]) {
      const P = curve.getPointAt(t), i = Math.round(t * 90), n = fr.normals[i], b = fr.binormals[i], r = prof(t);
      const basis = new THREE.Matrix4().makeBasis(n, b, curve.getTangentAt(t));
      const band = new THREE.TorusGeometry(1, .5, 6, 24, 1.6).scale(r.rx * 1.02, r.ry * 1.02, 1.6);
      band.applyMatrix4(basis); band.translate(P.x, P.y, P.z); terr.push(band.toNonIndexed());
      for (let k = 0; k < 9; k++) { const a = rr(-.2, 1.5), off = n.clone().multiplyScalar(Math.cos(a) * r.rx * 1.05).add(b.clone().multiplyScalar(Math.sin(a) * r.ry * 1.05)); gardenPos.push(mtx(P.x + off.x, P.y + off.y - .6, P.z + off.z, rr(0, 6), rr(.7, 1.2), rr(.7, 1.1), rr(.7, 1.2))); gardenC.push(new THREE.Color().setHSL(rr(.22, .32), rr(.35, .55), rr(.25, .4))); }
    }
    W.legs.push(curve);
    W.circles.push({ x: L.p[0][0], z: L.p[0][2], r: L.r0 + .6 });
  });
  add(mergeGeometries(terr), nightMat(M({ color: 0xfff0c8, emissive: 0xffcf80, emissiveIntensity: .6, roughness: .5 }), 2.2), 0, 0, 0, 0, { cast: false });
  inst(root, new THREE.IcosahedronGeometry(.9, 1), M({ roughness: .9 }), gardenPos, { colors: gardenC });

  /* ---------- orbiting skywalk rings ---------- */
  W.rings = [];
  const ringDef = [{ c: [0, 72, -92], R: 54, tx: .16, tz: -.1, walk: true }, { c: [4, 94, -96], R: 48, tx: -.34, tz: .22 }];
  for (const d of ringDef) {
    const g = new THREE.Group(); g.position.set(...d.c); g.rotation.set(d.tx, 0, d.tz); root.add(g);
    const deck = mesh(new THREE.LatheGeometry([new THREE.Vector2(d.R - 2.3, -.35), new THREE.Vector2(d.R + 2.3, -.35), new THREE.Vector2(d.R + 2.3, 0), new THREE.Vector2(d.R - 2.3, 0), new THREE.Vector2(d.R - 2.3, -.35)], 220), shellM); g.add(deck);
    const deckTop = mesh(new THREE.RingGeometry(d.R - 2.2, d.R + 2.2, 220, 1).rotateX(-PI / 2), M({ color: 0xd8d2c6, roughness: .45 }), { cast: false }); deckTop.position.y = .01; g.add(deckTop);
    const balM = new THREE.MeshPhysicalMaterial({ color: 0xd4eef6, transparent: true, opacity: .22, roughness: .03, side: THREE.DoubleSide, depthWrite: false });
    for (const r of [d.R + 2.3, d.R - 2.3]) { const b = mesh(new THREE.CylinderGeometry(r, r, 1.2, 220, 1, true), balM, { cast: false }); b.position.y = .6; g.add(b);
      const rl = mesh(new THREE.TorusGeometry(r, .035, 6, 220), nightMat(M({ color: 0xffffff, emissive: 0xfff2d6, emissiveIntensity: .6 }), 1.6), { cast: false }); rl.rotation.x = PI / 2; rl.position.y = 1.2; g.add(rl); }
    const under = mesh(new THREE.TorusGeometry(d.R + 2.35, .07, 6, 220), blueLine, { cast: false }); under.rotation.x = PI / 2; under.position.y = -.6; g.add(under);
    // people-dots of light along the deck (the art shows crowds on the rings)
    const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(.18, 6, 4), nightMat(M({ color: 0xfff8e8, emissive: 0xffeed0, emissiveIntensity: .8 }), 2), 160);
    for (let i = 0; i < 160; i++) { const a = i / 160 * PI * 2; tmp.position.set(Math.cos(a) * (d.R + 2.3), 1.25, Math.sin(a) * (d.R + 2.3)); tmp.scale.setScalar(1); tmp.updateMatrix(); dots.setMatrixAt(i, tmp.matrix); }
    g.add(dots);
    g.updateMatrixWorld(true);
    W.rings.push({ g, R: d.R, walk: !!d.walk, m: g.matrixWorld.clone(), inv: g.matrixWorld.clone().invert() });
  }
  const RA = W.rings[0];
  W.ringProject = (x, z) => { // project an xz position onto the walkable ring deck
    let y = RA.g.position.y; let w = new THREE.Vector3();
    for (let k = 0; k < 3; k++) { const v = new THREE.Vector3(x, y, z).applyMatrix4(RA.inv); const r = Math.hypot(v.x, v.z) || 1; const c = Math.min(RA.R + 1.6, Math.max(RA.R - 1.6, r)); v.x *= c / r; v.z *= c / r; v.y = 0; w = v.applyMatrix4(RA.m); x = w.x; z = w.z; y = w.y; }
    return w;
  };
  // glass elevator up to ring A
  const ex = 34, ez = -50;
  const top = W.ringProject(ex, ez);
  W.elev = { x: top.x, z: top.z, top: top.y };
  const shaftH = top.y + 2;
  const sh = add(new THREE.CylinderGeometry(1.8, 1.8, shaftH, 32, 1, true), new THREE.MeshPhysicalMaterial({ color: 0xd4eef6, transparent: true, opacity: .14, roughness: .03, side: THREE.DoubleSide, depthWrite: false }), top.x, shaftH / 2, top.z, 0, { cast: false });
  for (let y = 0; y <= shaftH; y += 4) add(new THREE.TorusGeometry(1.82, .07, 6, 32), silverM, top.x, y, top.z, 0, { cast: false }).rotation.x = PI / 2;
  for (let k = 0; k < 3; k++) { const a = k / 3 * PI * 2; add(new THREE.BoxGeometry(.16, shaftH, .16), silverM, top.x + Math.cos(a) * 1.82, shaftH / 2, top.z + Math.sin(a) * 1.82); }
  const cab = new THREE.Group(); cab.add(mesh(new THREE.CylinderGeometry(1.65, 1.65, .2, 32), silverM)); const cl = mesh(new THREE.CircleGeometry(1.3, 24), nightMat(M({ color: 0xfff1d6, emissive: 0xffd9a0, emissiveIntensity: .6 }), 2)); cl.rotation.x = PI / 2; cl.position.y = 2.7; cab.add(cl);
  cab.position.set(top.x, .1, top.z); root.add(cab); W.cab = cab;
  W.circles.push({ x: top.x, z: top.z, r: 2 });
  W.spots.elevator = new THREE.Vector3(top.x - 2.6, 0, top.z + 1.6);
  W.spots.elevTop = W.ringProject(top.x - 3, top.z - 1);

  /* ---------- river + far skyline ---------- */
  const rivM = new THREE.MeshPhysicalMaterial({ color: 0x3c4c74, roughness: .06, metalness: .2, normalMap: T.tex(T.water(), { srgb: false, rep: [60, 30] }), normalScale: new THREE.Vector2(.35, .35), envMapIntensity: 2 });
  W.waterMats.push(rivM);
  add(new THREE.PlaneGeometry(1400, 260).rotateX(-PI / 2), rivM, 0, -2, -270, 0, { cast: false });
  add(new THREE.BoxGeometry(400, 3, 1), creamPlain, 0, -.6, -140);
  for (let x = -120; x <= 120; x += .7) FD.bal.length; // placeholder
  const balR = []; for (let x = -118; x <= 118; x += .6) balR.push(mtx(x, .3, -139.6)); inst(root, balG, creamPlain, balR, { cast: false });
  add(new THREE.BoxGeometry(240, .2, 1.2), creamPlain, 0, 1.12, -139.6);
  add(suv(new THREE.PlaneGeometry(240, 80).rotateX(-PI / 2), 240 / 14, 80 / 14), floorM, 0, .001, -100, 0, { cast: false });
  // far shore ground
  add(new THREE.PlaneGeometry(1400, 600).rotateX(-PI / 2), M({ color: 0x3a3f4a, roughness: .9 }), 0, .2, -700, 0, { cast: false });
  const far = new THREE.Group(); root.add(far);
  buildSkyline(far, { M, mesh, nightMat, goldM, creamPlain, silverM });
  // river boats
  W.boats = [];
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Group(); const hull = mesh(new THREE.BoxGeometry(18, 2, 4.4), M({ color: 0xf2f2f0, roughness: .5 }), { cast: false }); hull.position.y = 0; b.add(hull);
    const cabin = mesh(new THREE.BoxGeometry(13, 1.8, 3.8), nightMat(M({ color: 0x24303a, emissive: 0xffd08a, emissiveIntensity: .4, roughness: .1 }), 1.8), { cast: false }); cabin.position.y = 1.8; b.add(cabin);
    const roof = mesh(new THREE.BoxGeometry(13.4, .2, 4.2), M({ color: 0x1d2a4a }), { cast: false }); roof.position.y = 2.8; b.add(roof);
    b.position.set(rr(-300, 300), -1.2, -170 - i * 26); root.add(b); W.boats.push({ g: b, v: (i % 2 ? 1 : -1) * rr(3, 6) });
  }
  W.anim.push((t, dt) => { for (const b of W.boats) { b.g.position.x += b.v * dt; if (b.g.position.x > 420) b.g.position.x = -420; if (b.g.position.x < -420) b.g.position.x = 420; b.g.rotation.y = b.v > 0 ? 0 : PI; b.g.position.y = -1.2 + Math.sin(t + b.v) * .08; } });

  W.flagMats.push(...[]);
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
  z = Math.max(-62, Math.min(BLVD.z1 - .5, z));
  if (z < -45) x = Math.max(-41, Math.min(41, x)); // forecourt between canopy legs
  return [x, z];
}
