import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from './tex.js';
import { buildLandmarks } from './landmarks.js';
const { rnd, rr } = T;

export const W = {
  colliders: [],      // {x0,x1,z0,z1,y1}
  circles: [],        // {x,z,r}
  night: [],          // {mat, base} emissive intensity at full night
  lamps: [], gold: [], benches: [], spots: {}, wet: [], anim: [],
};
const PI = Math.PI;
export const RING = { cx: 4, cz: -60, r0: 21.2, r1: 24.6, y: 24 };
export const ELEV = { x: -17, z: -42 };
export const ROAD = { x0: -42, x1: 32, z0: -36, z1: 40, r: 10, w: 7 };

function box(x0, x1, z0, z1, y1 = 30) { W.colliders.push({ x0, x1, z0, z1, y1 }); }
function M(o) { return new THREE.MeshStandardMaterial(o); }
function mesh(geo, mat, { cast = true, recv = true } = {}) { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; return m; }
function nightMat(mat, k) { W.night.push({ mat, k }); return mat; }

export const MAT = {};
export function buildWorld(scene, env) {
  const root = new THREE.Group(); scene.add(root);
  /* ---------- materials ---------- */
  const goldM = M({ color: 0xc9a465, metalness: 1, roughness: .28 }); W.gold.push(goldM); MAT.gold = goldM;
  const pv = T.pavingPair(); const paveT = T.tex(pv.col, { rep: [1, 1] }); const paveN = T.tex(pv.nrm, { srgb: false, rep: [1, 1] });
  const paveM = M({ map: paveT, normalMap: paveN, normalScale: new THREE.Vector2(.9, .9), roughness: .82, metalness: 0 }); W.wet.push(paveM); MAT.pave = paveM;
  const asphM = M({ map: T.tex(T.asphalt(), { rep: [1, 1] }), normalMap: T.tex(T.asphaltNormal(), { srgb: false, rep: [2, 2] }), roughness: .88 }); W.wet.push(asphM);
  const grassM = M({ map: T.tex(T.grass(), { rep: [6, 6] }), roughness: 1 });
  const stuccoM = M({ color: 0xe7dcc6, roughness: .9 });
  const slateM = M({ map: T.tex(T.slate(), { rep: [8, 2] }), roughness: .7 });
  const ironM = M({ color: 0x1c2a26, roughness: .5, metalness: .6 });
  const stoneM = M({ color: 0xc8bc9f, roughness: .85 });
  const darkGlass = M({ color: 0x1e2c30, roughness: .08, metalness: .85 });
  const warm = nightMat(M({ color: 0xfff1d6, emissive: 0xffc47a, emissiveIntensity: .25, roughness: .4 }), 3.2);
  MAT.warm = warm; MAT.iron = ironM; MAT.stone = stoneM;

  /* ---------- ground ---------- */
  const ground = mesh(suv(new THREE.PlaneGeometry(900, 452.4), 900 / 11, 452.4 / 11), paveM, { cast: false });
  ground.rotation.x = -PI / 2; ground.position.set(0, 0, -133.8); root.add(ground);
  // embankment ends at z=92 — the plane covers to z=160 under river, river drawn above.
  // road ribbon
  const path = roadPath(0);
  const roadGeo = ribbon(path, ROAD.w / 2, 0.012);
  root.add(mesh(roadGeo, asphM, { cast: false }));
  for (const side of [-1, 1]) { const g = ribbon(roadPath(side * (ROAD.w / 2 + .18)), .2, .1); root.add(mesh(g, stoneM, { cast: false })); }
  // dashed centre line + zebra crossings
  const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(.14, .02, 2.2), M({ color: 0xf2f0e6, roughness: .6 }), 400); let di = 0;
  const L = path.length, tmp = new THREE.Object3D();
  for (let i = 0; i < L; i += 3) { const a = path[i], b = path[(i + 1) % L]; tmp.position.set(a.x, .025, a.z); tmp.rotation.y = Math.atan2(b.x - a.x, b.z - a.z); tmp.updateMatrix(); dash.setMatrixAt(di++, tmp.matrix); }
  const zebra = (x, z, rotY) => { for (let k = -3; k <= 3; k++) { tmp.position.set(x + Math.cos(rotY) * k * 1, .026, z - Math.sin(rotY) * k * 1); tmp.rotation.y = rotY; tmp.scale.set(3.6, 1, 1.27); tmp.updateMatrix(); dash.setMatrixAt(di++, tmp.matrix); tmp.scale.set(1, 1, 1); } };
  zebra(-5, ROAD.z1, PI / 2); zebra(-5, ROAD.z0, PI / 2); zebra(ROAD.x0, 5, 0); zebra(ROAD.x1, 5, 0);
  dash.count = di; root.add(dash);
  W.roadPath = roadPath(-ROAD.w / 4); // UK: drive on left (clockwise path offset)

  /* ---------- AROMAKER twin sail towers ---------- */
  const cw = T.curtain();
  const glassMap = T.tex(cw.map), glassEm = T.tex(cw.em);
  const glassM = nightMat(new THREE.MeshPhysicalMaterial({ map: glassMap, emissiveMap: glassEm, emissive: 0xffffff, emissiveIntensity: .05, metalness: .55, roughness: .07, transparent: true, opacity: .86, envMapIntensity: 1.6, clearcoat: 1, clearcoatRoughness: .05, side: THREE.DoubleSide }), 1.5);
  MAT.glass = glassM;
  const coreM = nightMat(M({ map: T.tex(T.coreBands(), { rep: [6, 6] }), emissiveMap: T.tex(T.coreBands(), { rep: [6, 6] }), emissive: 0xffffff, emissiveIntensity: .15, roughness: .5 }), .9);
  const tA = sailTower(26, 11, 102, .55, -.25); tA.position.set(-3, 0, -63); tA.rotation.y = .32;
  const tB = sailTower(18, 8, 66, .45, -.2); tB.position.set(11, 0, -56); tB.rotation.y = -.35;
  for (const t of [tA, tB]) {
    const sm = mesh(t.geo, glassM); sm.position.copy(t.position); sm.rotation.y = t.rotation.y; sm.renderOrder = 2; root.add(sm);
    const core = mesh(new THREE.CylinderGeometry(2.2, 2.8, t.h * .42, 24), coreM); core.position.set(t.position.x, t.h * .21, t.position.z); root.add(core);
    const edge = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(t.edge), 80, .32, 6), goldM); edge.position.copy(sm.position); edge.rotation.y = t.rotation.y; root.add(edge);
  }
  // lobby pavilion
  const lob = new THREE.Group(); root.add(lob);
  const lobGlass = nightMat(new THREE.MeshPhysicalMaterial({ color: 0x9fb8b4, metalness: .2, roughness: .05, transparent: true, opacity: .32, emissive: 0xffcf8f, emissiveIntensity: 0, envMapIntensity: 1.5 }), .25);
  const lb = mesh(new THREE.BoxGeometry(38, 8, 26), lobGlass, { cast: false }); lb.position.set(4, 4, -62); lob.add(lb);
  const lobFloor = mesh(new THREE.BoxGeometry(37.6, .1, 25.6), nightMat(M({ color: 0xf2e7cf, emissive: 0xffd9a0, emissiveIntensity: .05, roughness: .3 }), .5)); lobFloor.position.set(4, .06, -62); lob.add(lobFloor);
  const frame = (w, h, d, x, y, z) => { const m = mesh(new THREE.BoxGeometry(w, h, d), goldM); m.position.set(x, y, z); lob.add(m); };
  for (let i = 0; i <= 8; i++) { frame(.18, 8, .18, -15 + i * 38 / 8, 4, -49); frame(.18, 8, .18, -15 + i * 38 / 8, 4, -75); }
  frame(38.4, .3, .3, 4, 8, -49); frame(38.4, .3, .3, 4, 8, -75); frame(.3, .3, 26, -15, 8, -62); frame(.3, .3, 26, 23, 8, -62);
  frame(38.4, .12, .12, 4, 3.6, -49);
  // entrance canopy + sign
  const can = mesh(new THREE.BoxGeometry(12, .35, 5), M({ color: 0x14211e, roughness: .4, metalness: .4 })); can.position.set(4, 4.4, -47); lob.add(can);
  frame(12.2, .14, .14, 4, 4.6, -44.5);
  const signT = T.tex(T.sign('AROMAKER', { sub: 'LONDON', emblem: true, w: 1024, h: 256, bg: '#0b0d0d' }));
  const sg = mesh(new THREE.PlaneGeometry(7, 1.75), nightMat(M({ map: signT, emissiveMap: signT, emissive: 0xffffff, emissiveIntensity: .25 }), 1.1), { cast: false }); sg.position.set(4, 6.1, -48.8); lob.add(sg);
  const doorM = nightMat(new THREE.MeshPhysicalMaterial({ color: 0x2a3a37, metalness: .2, roughness: .04, transparent: true, opacity: .45, emissive: 0xffd39a, emissiveIntensity: 0, envMapIntensity: 1.6 }), .35);
  const doors = mesh(new THREE.BoxGeometry(4.4, 3.4, .1), doorM, { cast: false }); doors.position.set(4, 1.7, -48.95); lob.add(doors);
  frame(4.6, .14, .16, 4, 3.45, -48.9); frame(.12, 3.4, .16, 4, 1.7, -48.9);
  // office side door
  const od = mesh(new THREE.BoxGeometry(.1, 3.2, 3), doorM, { cast: false }); od.position.set(23.05, 1.6, -56); lob.add(od);
  const odT = T.tex(T.sign('總部辦公室', { w: 512, h: 128, font: '700 58px "Noto Sans TC",sans-serif', bg: '#0b0d0d' }));
  const ods = mesh(new THREE.PlaneGeometry(3, .75), nightMat(M({ map: odT, emissiveMap: odT, emissive: 0xffffff, emissiveIntensity: .3 }), 1)); ods.position.set(23.12, 3.9, -56); ods.rotation.y = PI / 2; lob.add(ods);
  box(-15.2, 23.2, -75.2, -48.8, 8);
  W.spots.flagship = new THREE.Vector3(4, 0, -47.2);
  W.spots.officeDoor = new THREE.Vector3(24.6, 0, -56);
  // interior displays visible through glass
  for (let i = 0; i < 6; i++) { const p = mesh(new THREE.CylinderGeometry(.9, 1, 1.1, 24), M({ color: 0x0f2b25, roughness: .3 })); p.position.set(-10 + i * 5.5 + (i > 2 ? 3 : 0), .55, -53); lob.add(p);
    const bt = mesh(new THREE.CylinderGeometry(.18, .22, .5, 16), new THREE.MeshPhysicalMaterial({ color: 0xf1d79a, transmission: .6, roughness: .05, thickness: .3 })); bt.position.set(p.position.x, 1.35, -53); lob.add(bt); }

  /* sky ring walkway */
  const ringG = new THREE.LatheGeometry([new THREE.Vector2(RING.r0 - .4, -.5), new THREE.Vector2(RING.r1 + .4, -.5), new THREE.Vector2(RING.r1 + .4, .02), new THREE.Vector2(RING.r0 - .4, .02), new THREE.Vector2(RING.r0 - .4, -.5)], 160);
  const deckM = M({ color: 0xcdb99a, roughness: .55 });
  const ring = mesh(ringG, deckM); ring.position.set(RING.cx, RING.y, RING.cz); root.add(ring);
  const fascia = mesh(new THREE.TorusGeometry(RING.r1 + .42, .28, 8, 160), goldM); fascia.rotation.x = PI / 2; fascia.position.set(RING.cx, RING.y - .25, RING.cz); root.add(fascia);
  const fascia2 = fascia.clone(); fascia2.geometry = new THREE.TorusGeometry(RING.r0 - .42, .2, 8, 160); root.add(fascia2);
  const soffit = mesh(new THREE.TorusGeometry(RING.r1, .12, 6, 160), nightMat(M({ color: 0xffe1a8, emissive: 0xffc777, emissiveIntensity: 0 }), 3)); soffit.rotation.x = PI / 2; soffit.position.set(RING.cx, RING.y - .55, RING.cz); root.add(soffit);
  const balM = new THREE.MeshPhysicalMaterial({ color: 0xa9c7c0, transparent: true, opacity: .12, roughness: .05, side: THREE.DoubleSide, depthWrite: false });
  for (const r of [RING.r1 + .3, RING.r0 - .3]) {
    const bal = mesh(new THREE.CylinderGeometry(r, r, 1.15, 160, 1, true), balM, { cast: false }); bal.position.set(RING.cx, RING.y + .58, RING.cz); root.add(bal);
    const rail = mesh(new THREE.TorusGeometry(r, .05, 6, 160), goldM, { cast: false }); rail.rotation.x = PI / 2; rail.position.set(RING.cx, RING.y + 1.16, RING.cz); root.add(rail);
  }
  // planters on ring
  const plG = mergeGeometries([new THREE.BoxGeometry(1.4, .5, .7).translate(0, .25, 0)]);
  const plant = new THREE.InstancedMesh(plG, M({ color: 0x2b3532, roughness: .6 }), 24);
  const shrub = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.55, 1), M({ color: 0x4d6b3a, roughness: 1 }), 48);
  for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2; tmp.position.set(RING.cx + Math.cos(a) * (RING.r1 - .2), RING.y, RING.cz + Math.sin(a) * (RING.r1 - .2)); tmp.rotation.set(0, -a + PI / 2, 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); plant.setMatrixAt(i, tmp.matrix);
    for (let k = 0; k < 2; k++) { tmp.position.y = RING.y + .75; const o = (k - .5) * .6; tmp.position.x += -Math.sin(a) * o; tmp.position.z += Math.cos(a) * o; tmp.scale.setScalar(rr(.7, 1)); tmp.updateMatrix(); shrub.setMatrixAt(i * 2 + k, tmp.matrix); shrub.setColorAt(i * 2 + k, new THREE.Color().setHSL(rr(.22, .3), .45, rr(.25, .35)).multiplyScalar(1)); } }
  root.add(plant, shrub);
  // golden arch legs
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * PI * 2 + .6, c = Math.cos(a), s = Math.sin(a);
    const P = (r, y) => new THREE.Vector3(RING.cx + c * r, y, RING.cz + s * r);
    const curve = new THREE.CatmullRomCurve3([P(13.5, 0), P(14.5, 8), P(18, 17), P(22.9, RING.y - .5)]);
    root.add(mesh(new THREE.TubeGeometry(curve, 40, .42, 10), goldM));
    const bx = RING.cx + c * 13.5, bz = RING.cz + s * 13.5; if (bz > -49) W.circles.push({ x: bx, z: bz, r: .7 });
  }
  // glass elevator
  const shaft = mesh(new THREE.CylinderGeometry(1.7, 1.7, RING.y + 3, 32, 1, true), balM, { cast: false }); shaft.position.set(ELEV.x, (RING.y + 3) / 2, ELEV.z); root.add(shaft);
  for (let y = 0; y <= RING.y + 3; y += 3) { const t = mesh(new THREE.TorusGeometry(1.72, .07, 6, 32), goldM, { cast: false }); t.rotation.x = PI / 2; t.position.set(ELEV.x, y, ELEV.z); root.add(t); }
  for (let k = 0; k < 4; k++) { const a = k / 4 * PI * 2 + PI / 4; const p = mesh(new THREE.BoxGeometry(.14, RING.y + 3, .14), goldM); p.position.set(ELEV.x + Math.cos(a) * 1.72, (RING.y + 3) / 2, ELEV.z + Math.sin(a) * 1.72); root.add(p); }
  const cab = new THREE.Group();
  const cfl = mesh(new THREE.CylinderGeometry(1.55, 1.55, .18, 32), M({ color: 0x1a2422, metalness: .6, roughness: .3 })); cab.add(cfl);
  const cro = mesh(new THREE.CylinderGeometry(1.55, 1.55, .12, 32), goldM); cro.position.y = 2.7; cab.add(cro);
  const cli = mesh(new THREE.CircleGeometry(1.2, 24), nightMat(M({ color: 0xfff1d6, emissive: 0xffd9a0, emissiveIntensity: .4 }), 2)); cli.rotation.x = PI / 2; cli.position.y = 2.63; cab.add(cli);
  cab.position.set(ELEV.x, .1, ELEV.z); root.add(cab); W.cab = cab;
  // bridge to ring
  const dx = RING.cx - ELEV.x, dz = RING.cz - ELEV.z, dl = Math.hypot(dx, dz), ux = dx / dl, uz = dz / dl;
  const blen = dl - RING.r1 - 1.2; const br = mesh(new THREE.BoxGeometry(3, .5, blen + .6), deckM); br.position.set(ELEV.x + ux * (1.5 + blen / 2), RING.y - .25, ELEV.z + uz * (1.5 + blen / 2)); br.rotation.y = Math.atan2(ux, uz); root.add(br);
  W.circles.push({ x: ELEV.x, z: ELEV.z, r: 1.9 });
  W.spots.elevator = new THREE.Vector3(ELEV.x + 2.6, 0, ELEV.z + 1.2);
  W.spots.elevTop = new THREE.Vector3(RING.cx - ux * (RING.r0 + RING.r1) / 2, RING.y, RING.cz - uz * (RING.r0 + RING.r1) / 2);
  W.ringAng = Math.atan2(-uz, -ux);

  /* ---------- Georgian terraces ---------- */
  const facP = { stucco: T.facadePlain('stucco'), brick: T.facadePlain('brick'), stone: T.facadePlain('stone') };
  const FD = { win: {}, glassD: [], glassL: [], balc: [], course: [], door: [], port: [], fan: [], dorm: [] };
  const Q = new THREE.Quaternion(), S1 = new THREE.Vector3(), P1 = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const mtx = (x, y, z, ry, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(P1.set(x, y, z), Q.setFromAxisAngle(Y, ry), S1.set(sx, sy, sz));
  function terrace(x0, x1, z0, z1, h, face, kind, arcade = false, tint = null) {
    const lx = x1 - x0, lz = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const along = face === 'e' || face === 'w' ? lz : lx;
    const fp = facP[kind];
    const mk = (u, v) => M({ map: T.tex(fp.col, { rep: [u, v] }), normalMap: T.tex(fp.nrm, { srgb: false, rep: [u, v] }), normalScale: new THREE.Vector2(.7, .7), roughness: .88 });
    const div = kind === 'brick' ? 6 : 9;
    const fm = mk(along / div, h / div), sm = mk((face === 'e' || face === 'w' ? lx : lz) / div, h / div);
    if (tint) { fm.color.set(tint); sm.color.set(tint); }
    const mats = [sm, sm, slateM, sm, sm, sm];
    const idx = { e: 0, w: 1, s: 4, n: 5 }[face]; mats[idx] = fm;
    const b = mesh(new THREE.BoxGeometry(lx, h, lz), mats); b.position.set(cx, h / 2, cz); root.add(b);
    box(x0, x1, z0, z1, h);
    const cor = mesh(new THREE.BoxGeometry(lx + .9, .7, lz + .9), stuccoM); cor.position.set(cx, h + .05, cz); root.add(cor);
    const cor2 = mesh(new THREE.BoxGeometry(lx + .5, .25, lz + .5), stuccoM); cor2.position.set(cx, h - .45, cz); root.add(cor2);
    const roof = mesh(new THREE.BoxGeometry(lx - 1.2, 2.6, lz - 1.2), slateM); roof.position.set(cx, h + 1.7, cz); root.add(roof);
    // facade frame of reference
    const ry = { e: PI / 2, w: -PI / 2, s: 0, n: PI }[face];
    const C = { e: [x1, cz], w: [x0, cz], s: [cx, z1], n: [cx, z0] }[face];
    const tx = Math.cos(ry), tz = -Math.sin(ry), nx = Math.sin(ry), nz = Math.cos(ry);
    const at = (u, v, out = 0) => [C[0] + tx * u + nx * out, v, C[1] + tz * u + nz * out];
    const nf = Math.max(3, Math.round(h / 3.7)), fh = h / nf, nb = Math.max(2, Math.round(along / 4.3)), bw = along / nb;
    for (let f = 0; f < nf; f++) {
      for (let k = 0; k < nb; k++) {
        const u = -along / 2 + (k + .5) * bw;
        if (f === 0) {
          if (arcade) continue;
          if (k % 3 === 1) { const p = at(u, 0); FD.door.push(mtx(...p, ry)); FD.port.push(mtx(...p, ry)); FD.fan.push(mtx(...p, ry)); continue; }
        }
        const key = f === 0 ? 'g' : f === 1 ? 'a' : f === nf - 1 ? 'c' : 'b';
        const wh = { g: 2.1, a: 2.5, b: 2.1, c: 1.5 }[key];
        const v = f === 0 ? 1.0 + wh / 2 : f * fh + fh * .48;
        const p = at(u, v);
        (FD.win[key] ||= []).push(mtx(...p, ry));
        (rnd() < .42 ? FD.glassL : FD.glassD).push(mtx(...p, ry, 1.3, wh, 1));
        if (f === 1 && kind !== 'brick') FD.balc.push(mtx(...at(u, v - wh / 2 - .05), ry));
      }
      if (f > 0) FD.course.push(mtx(...at(0, f * fh - .1, .1), ry, along + .1, .24, .26));
    }
    FD.course.push(mtx(...at(0, .4, .12), ry, along + .1, .8, .26));
    for (const e of [-1, 1]) FD.course.push(mtx(...at(e * (along / 2 - .35), h / 2, .1), ry, .7, h, .22));
    for (let k = 1; k < nb; k += 2) FD.dorm.push(mtx(...at(-along / 2 + (k + .5) * bw, h + 1.5, -.9), ry));
    // chimneys
    const n = Math.floor(along / 8);
    for (let i = 0; i < n; i++) {
      const t = (i + .5) / n; const px = face === 'e' || face === 'w' ? cx : x0 + t * lx, pz = face === 'e' || face === 'w' ? z0 + t * lz : cz;
      const ch = mesh(new THREE.BoxGeometry(1.2, 3.4, 2.6), M({ color: kind === 'brick' ? 0x7d4433 : 0xd9cdb4, roughness: .9 })); ch.position.set(px, h + 3.1, pz); root.add(ch);
      for (let k = 0; k < 3; k++) { const pot = mesh(new THREE.CylinderGeometry(.18, .22, .7, 8), M({ color: 0xa0583a })); pot.position.set(px, h + 5.1, pz - .8 + k * .8); root.add(pot); }
    }
    if (arcade === true) buildArcade(x0, x1, z0, z1, face, along);
    return b;
  }
  function finishFacades() {
    const paint = M({ color: 0xf2eee6, roughness: .55 });
    const glassD = M({ color: 0x24333a, metalness: .9, roughness: .06, envMapIntensity: 1.4 });
    const glassL = nightMat(M({ color: 0x2b3438, metalness: .6, roughness: .1, emissive: 0xffc27a, emissiveIntensity: .02 }), 1.7);
    const inst = (geo, mat, arr, cast = true) => { if (!arr.length) return; const im = new THREE.InstancedMesh(geo, mat, arr.length); arr.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = cast; im.receiveShadow = true; root.add(im); return im; };
    for (const [k, wh] of [['g', 2.1], ['a', 2.5], ['b', 2.1], ['c', 1.5]]) inst(windowGeo(1.3, wh), paint, FD.win[k] || []);
    const pane = new THREE.PlaneGeometry(1, 1).translate(0, 0, .02);
    inst(pane, glassD, FD.glassD, false); inst(pane, glassL, FD.glassL, false);
    inst(balconyGeo(1.9), ironM, FD.balc);
    inst(new THREE.BoxGeometry(1, 1, 1), stuccoM, FD.course);
    inst(new THREE.BoxGeometry(1.3, 2.7, .1).translate(0, 1.35, .05), M({ color: 0x173b31, roughness: .3, metalness: .2 }), FD.door);
    inst(porticoGeo(), paint, FD.port);
    inst(new THREE.CircleGeometry(.65, 16, 0, PI).translate(0, 2.75, .06), glassL, FD.fan, false);
    inst(dormerGeo(), slateM, FD.dorm);
  }
  const arcGlass = new THREE.MeshPhysicalMaterial({ color: 0xe8f2ee, transparent: true, opacity: .22, roughness: .05, side: THREE.DoubleSide, depthWrite: false });
  function buildArcade(x0, x1, z0, z1, face, along) {
    const depth = 4.2, n = Math.round(along / 5);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      let px, pz;
      if (face === 'e') { px = x1 + depth; pz = z0 + t * (z1 - z0); } else { px = x0 + t * (x1 - x0); pz = z1 + depth; }
      const col = mesh(new THREE.CylinderGeometry(.13, .16, 4.4, 10), goldM); col.position.set(px, 2.2, pz); root.add(col);
      W.circles.push({ x: px, z: pz, r: .3 });
      if (i < n) {
        const arc = mesh(new THREE.TorusGeometry(2.5, .08, 6, 24, PI), goldM, { cast: false });
        if (face === 'e') { arc.position.set(px, 4.4, pz + (z1 - z0) / n / 2); arc.rotation.y = PI / 2; arc.scale.set((z1 - z0) / n / 5, .5, 1); }
        else { arc.position.set(px + (x1 - x0) / n / 2, 4.4, pz); arc.scale.set((x1 - x0) / n / 5, .5, 1); }
        root.add(arc);
      }
    }
    const span = face === 'e' ? z1 - z0 : x1 - x0;
    const roof = mesh(new THREE.CylinderGeometry(2.3, 2.3, span, 16, 1, true, 0, PI), arcGlass, { cast: false });
    if (face === 'e') { roof.rotation.x = PI / 2; roof.rotation.z = -PI / 2; roof.position.set(x1 + depth / 2, 4.5, (z0 + z1) / 2); roof.scale.set(1, 1, .9); }
    else { roof.rotation.order = 'ZYX'; roof.rotation.z = PI / 2; roof.position.set((x0 + x1) / 2, 4.5, z1 + depth / 2); }
    root.add(roof);
    const beam = mesh(new THREE.BoxGeometry(face === 'e' ? .14 : span, .14, face === 'e' ? span : .14), goldM, { cast: false });
    beam.position.set(face === 'e' ? x1 + depth : (x0 + x1) / 2, 4.42, face === 'e' ? (z0 + z1) / 2 : z1 + depth); root.add(beam);
  }
  // West: two terrace blocks with arcades facing plaza
  terrace(-96, -54, -80, -30, 17, 'e', 'stucco', true);
  terrace(-96, -54, -22, 34, 15, 'e', 'stucco', true);
  // North row behind towers
  terrace(34, 100, -128, -96, 20, 's', 'brick');
  // East row
  terrace(80, 112, -90, -42, 18, 'w', 'stone');
  terrace(80, 112, -34, 30, 16, 'w', 'stucco');
  terrace(80, 112, 38, 74, 17, 'w', 'stone');
  W.__landmarks = () => buildLandmarks(root, { M, mesh, box, nightMat, goldM, stoneM, ironM, slateM, W, terrace, circlesAdd: (x, z, r) => W.circles.push({ x, z, r }), boxAdd: box });
  W.spots.arcade = new THREE.Vector3(-51, 0, 0);

  /* ---------- Clock tower ---------- */
  const ct = new THREE.Group(); ct.position.set(62, 0, -66); root.add(ct);
  const gothT = T.tex(T.gothic(), { rep: [1, 5] });
  const gothM = M({ map: gothT, roughness: .85 });
  const add = (g, m, x, y, z) => { const o = mesh(g, m); o.position.set(x, y, z); ct.add(o); return o; };
  add(new THREE.BoxGeometry(10, 6, 10), stoneM, 0, 3, 0);
  add(new THREE.BoxGeometry(8, 46, 8), gothM, 0, 29, 0);
  add(new THREE.BoxGeometry(9.4, 10, 9.4), M({ color: 0xc9b385, roughness: .8 }), 0, 57, 0);
  const faces = [];
  const faceT = new THREE.CanvasTexture(T.clockFace(10, 10)); faceT.colorSpace = THREE.SRGBColorSpace;
  const faceM = nightMat(M({ map: faceT, emissiveMap: faceT, emissive: 0xfff0c8, emissiveIntensity: .02, roughness: .5 }), .9);
  for (let i = 0; i < 4; i++) { const a = i * PI / 2; const f = mesh(new THREE.CircleGeometry(3.5, 48), faceM, { cast: false }); f.position.set(Math.sin(a) * 4.75, 57, Math.cos(a) * 4.75); f.rotation.y = a; ct.add(f); faces.push(f);
    const fr = mesh(new THREE.TorusGeometry(3.6, .2, 8, 48), goldM); fr.position.copy(f.position); fr.rotation.y = a; ct.add(fr); }
  W.clockTex = faceT;
  add(new THREE.BoxGeometry(8.2, 7, 8.2), M({ color: 0x3a3c37, roughness: .6 }), 0, 65.5, 0);
  for (let i = 0; i < 4; i++) for (let k = -1; k <= 1; k++) { const a = i * PI / 2; const ar = add(new THREE.BoxGeometry(1.1, 4.6, .3), gothM, 0, 65.5, 0); ar.position.set(Math.sin(a) * 4.15 + Math.cos(a) * k * 2.3, 65.5, Math.cos(a) * 4.15 - Math.sin(a) * k * 2.3); ar.rotation.y = a; }
  const spire = add(new THREE.ConeGeometry(6.3, 18, 4), M({ color: 0x2e3a38, roughness: .5, metalness: .4 }), 0, 78, 0); spire.rotation.y = PI / 4;
  add(new THREE.ConeGeometry(.4, 5, 8), goldM, 0, 89, 0);
  for (const [x, z] of [[4.2, 4.2], [-4.2, 4.2], [4.2, -4.2], [-4.2, -4.2]]) { add(new THREE.ConeGeometry(.6, 5, 4), goldM, x, 71.5, z); add(new THREE.BoxGeometry(.9, 54, .9), M({ color: 0xbca877, roughness: .8 }), x * .98, 31, z * .98); }
  box(57, 67, -71, -61, 90);
  W.spots.clock = new THREE.Vector3(62, 0, -58);

  /* ---------- Conservatory (AROMAKER Botanica) ---------- */
  const con = new THREE.Group(); con.position.set(55, 0, -25); root.add(con);
  const conGlass = new THREE.MeshPhysicalMaterial({ color: 0xdcece6, transparent: true, opacity: .2, roughness: .04, metalness: .1, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.8 });
  const vault = mesh(new THREE.CylinderGeometry(11, 11, 30, 40, 1, true, 0, PI), conGlass, { cast: false }); vault.rotation.z = PI / 2; vault.position.y = 2.5; con.add(vault);
  const conBase = mesh(new THREE.BoxGeometry(30.4, 2.5, 22.4), M({ color: 0x23332e, roughness: .6 })); conBase.position.y = 1.25; conBase.scale.set(1, 1, 1);
  // low wall as frame (left/right only)
  for (const z of [-11, 11]) { const w = mesh(new THREE.BoxGeometry(30.2, 2.5, .4), M({ color: 0x263a34, roughness: .6 })); w.position.set(0, 1.25, z); con.add(w); }
  for (let i = 0; i <= 10; i++) { const r = mesh(new THREE.TorusGeometry(11, .14, 6, 40, PI), MAT.iron); r.rotation.y = PI / 2; r.position.set(-15 + i * 3, 2.5, 0); con.add(r);
    for (const z of [-11, 11]) { const p = mesh(new THREE.BoxGeometry(.18, 2.5, .18), MAT.iron); p.position.set(-15 + i * 3, 1.25, z); con.add(p); } }
  const capE = mesh(new THREE.CircleGeometry(11, 40, 0, PI), conGlass, { cast: false }); capE.rotation.y = PI / 2; capE.position.set(15, 2.5, 0); con.add(capE);
  const ridge = mesh(new THREE.BoxGeometry(30, .3, .3), goldM); ridge.position.y = 13.5; con.add(ridge);
  // entrance arch west
  const ent = mesh(new THREE.TorusGeometry(3.2, .22, 8, 30, PI), goldM); ent.rotation.y = PI / 2; ent.position.set(-15, 2.5, 0); con.add(ent);
  const csT = T.tex(T.sign('AROMAKER BOTANICA', { w: 1024, h: 160, font: '600 76px "Cormorant Garamond",Georgia,serif', bg: '#10302a' }));
  const cs = mesh(new THREE.PlaneGeometry(9, 1.4), nightMat(M({ map: csT, emissiveMap: csT, emissive: 0xffffff, emissiveIntensity: .15 }), .8)); cs.position.set(-15.25, 7.4, 0); cs.rotation.y = -PI / 2; con.add(cs);
  // interior beds
  const bedM = M({ color: 0x3a2d22, roughness: 1 });
  const flower = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.32, 0), M({ roughness: .9 }), 600); let fi = 0;
  for (const z of [-6.5, 6.5]) { const bed = mesh(new THREE.BoxGeometry(26, .6, 5), bedM); bed.position.set(0, .3, z); con.add(bed);
    for (let i = 0; i < 260; i++) { tmp.position.set(rr(-12.5, 12.5), rr(.7, 1.6), z + rr(-2.2, 2.2)); tmp.scale.setScalar(rr(.6, 1.3)); tmp.rotation.set(0, 0, 0); tmp.updateMatrix(); flower.setMatrixAt(fi, tmp.matrix);
      const pal = [0xc98ab8, 0xe9e4f0, 0xf0c3c9, 0x4f7a3c, 0x5f8a45, 0xd8b4e2, 0xfff3d0]; flower.setColorAt(fi++, new THREE.Color(pal[Math.floor(rnd() * pal.length)])); } }
  flower.count = fi; con.add(flower);
  // colliders: walls with entrance gap at west
  box(40, 70, -36.6, -35.4, 3); box(40, 70, -14.6, -13.4, 3); box(69.4, 70.6, -36, -14, 3);
  box(39.4, 40.6, -36, -28, 3); box(39.4, 40.6, -22, -14, 3);
  box(42, 68, -34, -29, 1); box(42, 68, -21, -16, 1);
  W.spots.botanica = new THREE.Vector3(38, 0, -25);

  /* ---------- Florist stall ---------- */
  const fl = new THREE.Group(); fl.position.set(43, 0, 10); fl.rotation.y = -PI / 2; root.add(fl);
  const flAdd = (g, m, x, y, z) => { const o = mesh(g, m); o.position.set(x, y, z); fl.add(o); return o; };
  const greenM = M({ color: 0x1f4a3c, roughness: .6 });
  flAdd(new THREE.BoxGeometry(10, 3.4, .3), greenM, 0, 1.7, -2.2);
  flAdd(new THREE.BoxGeometry(.3, 3.4, 4.4), greenM, -5, 1.7, 0); flAdd(new THREE.BoxGeometry(.3, 3.4, 4.4), greenM, 5, 1.7, 0);
  const aw = flAdd(new THREE.BoxGeometry(10.8, .12, 3.4), M({ map: T.tex(T.stripes('#1f5a45', '#f3efe2', 14), { rep: [1, 1] }), roughness: .8 }), 0, 3.9, 1); aw.rotation.x = .28;
  const flSign = T.tex(T.sign('THE LONDON FLORIST', { w: 1024, h: 140, font: '600 70px "Cormorant Garamond",Georgia,serif', bg: '#173f33', fg: '#f3e6c4' }));
  flAdd(new THREE.PlaneGeometry(9, 1.2), M({ map: flSign, roughness: .6 }), 0, 4.55, -.2);
  for (let r = 0; r < 3; r++) flAdd(new THREE.BoxGeometry(9.4, .14, .9), M({ color: 0x6b4a31, roughness: .8 }), 0, .5 + r * .55, -1.6 + r * .55).rotation.x = 0;
  flAdd(new THREE.BoxGeometry(4, 1, 1.2), M({ color: 0x6b4a31, roughness: .8 }), 0, .5, 1.6);
  const buckets = new THREE.InstancedMesh(new THREE.CylinderGeometry(.22, .17, .4, 10), M({ color: 0x9aa3a0, metalness: .7, roughness: .3 }), 60);
  const blooms = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.26, 1), M({ roughness: .8 }), 240);
  let bi = 0, bli = 0; const fc = [0xf1c6d0, 0xffffff, 0xd96a86, 0xf6e2a8, 0xb99ad6, 0xe98a6a];
  for (let r = 0; r < 3; r++) for (let i = 0; i < 16; i++) {
    const x = -4.3 + i * .57, y = .78 + r * .55, z = -1.6 + r * .55;
    tmp.position.set(x, y, z); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); buckets.setMatrixAt(bi++, tmp.matrix);
    const col = fc[(i + r * 3) % fc.length];
    for (let k = 0; k < 5; k++) { tmp.position.set(x + rr(-.15, .15), y + rr(.35, .6), z + rr(-.15, .15)); tmp.scale.setScalar(rr(.6, 1)); tmp.updateMatrix(); blooms.setMatrixAt(bli, tmp.matrix); blooms.setColorAt(bli++, new THREE.Color(k === 4 ? 0x4c7a3a : col)); }
  }
  buckets.count = bi; blooms.count = bli; buckets.castShadow = blooms.castShadow = true; fl.add(buckets, blooms);
  box(40.6, 46.2, 4.6, 15.4, 4);
  W.spots.florist = new THREE.Vector3(39.4, 0, 10);

  /* ---------- Fountain ---------- */
  const fo = new THREE.Group(); fo.position.set(-5, 0, 6); root.add(fo);
  const basin = mesh(new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(5.6, 0), new THREE.Vector2(5.9, .35), new THREE.Vector2(5.9, .75), new THREE.Vector2(5.4, .8), new THREE.Vector2(5.3, .3), new THREE.Vector2(0, .3)], 64), stoneM); fo.add(basin);
  const waterM = new THREE.MeshPhysicalMaterial({ color: 0x2c4c4e, roughness: .04, metalness: .1, normalMap: T.tex(T.water(), { srgb: false, rep: [1, 1] }), normalScale: new THREE.Vector2(.12, .12), envMapIntensity: 1.6, transparent: true, opacity: .92 });
  const fw = mesh(new THREE.CircleGeometry(5.35, 48), waterM, { cast: false }); fw.rotation.x = -PI / 2; fw.position.y = .62; fo.add(fw);
  const ped = mesh(new THREE.CylinderGeometry(.5, .8, 2.6, 16), stoneM); ped.position.y = 1.6; fo.add(ped);
  const bowl = mesh(new THREE.LatheGeometry([new THREE.Vector2(.3, 0), new THREE.Vector2(2.2, .5), new THREE.Vector2(2.3, .7), new THREE.Vector2(.3, .45)], 40), stoneM); bowl.position.y = 2.6; fo.add(bowl);
  const ped2 = mesh(new THREE.CylinderGeometry(.25, .35, 1.6, 12), stoneM); ped2.position.y = 3.7; fo.add(ped2);
  const top = mesh(new THREE.SphereGeometry(.42, 16, 12), goldM); top.position.y = 4.6; fo.add(top);
  W.circles.push({ x: -5, z: 6, r: 6.1 });
  W.fountain = fo; W.waterMats = [waterM];
  // fountain spray particles
  const NP = 700, sp = new Float32Array(NP * 3), seeds = new Float32Array(NP * 2);
  for (let i = 0; i < NP; i++) { seeds[i * 2] = rnd(); seeds[i * 2 + 1] = rnd(); }
  const spG = new THREE.BufferGeometry(); spG.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const dropT = new THREE.CanvasTexture(T.canvas(32, 32, (g) => { const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(.5, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); }));
  const spM = new THREE.PointsMaterial({ color: 0xdff2ff, size: .12, map: dropT, transparent: true, opacity: .55, depthWrite: false });
  const spray = new THREE.Points(spG, spM); fo.add(spray); spray.frustumCulled = false;
  W.anim.push((t) => {
    for (let i = 0; i < NP; i++) {
      const s0 = seeds[i * 2], s1 = seeds[i * 2 + 1];
      const tier = i < NP * .6; const life = (t * .55 + s0) % 1;
      const a = s1 * PI * 2;
      if (tier) { const r = .3 + life * 2.1, y = 2.9 + .4 * Math.sin(life * PI) - life * life * 2.2; sp[i * 3] = Math.cos(a) * r; sp[i * 3 + 1] = y; sp[i * 3 + 2] = Math.sin(a) * r; }
      else { const r = life * .7, y = 4.9 + life * 1.6 - life * life * 3.5; sp[i * 3] = Math.cos(a) * r; sp[i * 3 + 1] = Math.max(y, 3); sp[i * 3 + 2] = Math.sin(a) * r; }
    }
    spG.attributes.position.needsUpdate = true;
  });

  /* ---------- River, embankment, bridge ---------- */
  const rivM = new THREE.MeshPhysicalMaterial({ color: 0x4f6f6c, roughness: .12, metalness: .1, normalMap: T.tex(T.water(), { srgb: false, rep: [40, 8] }), normalScale: new THREE.Vector2(.6, .6), envMapIntensity: 1.7 });
  const riv = mesh(new THREE.PlaneGeometry(900, 48), rivM, { cast: false }); riv.rotation.x = -PI / 2; riv.position.set(0, -2.2, 116); root.add(riv); W.waterMats.push(rivM);
  for (const z of [92.4, 139.6]) { const e = mesh(new THREE.BoxGeometry(900, 3, .8), stoneM); e.position.set(0, -1.3, z); root.add(e); }
  const southG = mesh(suv(new THREE.PlaneGeometry(900, 400), 900 / 11, 400 / 11), paveM, { cast: false }); southG.rotation.x = -PI / 2; southG.position.set(0, .001, 340); root.add(southG);
  // cover river area of main ground by lowering: main plane ends at z=160 so hide under: draw dark strip under water
  const pit = mesh(new THREE.BoxGeometry(900, 2.3, 46.4), M({ color: 0x1b2624 }), { cast: false }); pit.position.set(0, -1.2, 116); root.add(pit);
  // railing
  const railG = mergeGeometries([new THREE.BoxGeometry(.12, 1.05, .12).translate(0, .52, 0)]);
  const posts = new THREE.InstancedMesh(railG, ironM, 300); let pi = 0;
  for (let x = -200; x <= 200; x += 2) { if (Math.abs(x) < 8) continue; tmp.position.set(x, 0, 91.8); tmp.rotation.set(0, 0, 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); posts.setMatrixAt(pi++, tmp.matrix); }
  posts.count = pi; root.add(posts);
  for (const s of [-1, 1]) { const rl = mesh(new THREE.BoxGeometry(192, .1, .14), ironM); rl.position.set(s * 104, 1.05, 91.8); root.add(rl); }
  const deck = mesh(new THREE.BoxGeometry(14, 1, 48), M({ color: 0x8b8e8a, roughness: .8 })); deck.position.set(0, -.5, 116); root.add(deck);
  const deckTop = mesh(suv(new THREE.PlaneGeometry(12.4, 48), 12.4 / 11, 48 / 11), paveM, { cast: false }); deckTop.rotation.x = -PI / 2; deckTop.position.set(0, .005, 116); root.add(deckTop);
  for (const x of [-6.7, 6.7]) { const p = mesh(new THREE.BoxGeometry(.5, 1.1, 48), stoneM); p.position.set(x, .55, 116); root.add(p); }
  for (let i = 0; i < 3; i++) { const a = mesh(new THREE.TorusGeometry(6, 1, 8, 24, PI), stoneM); a.position.set(0, -6, 100 + i * 16); a.rotation.y = PI / 2; a.scale.set(1, .6, 1.4); root.add(a); }

  /* ---------- London Eye & skyline ---------- */
  const eye = new THREE.Group(); eye.position.set(85, 38, 190); eye.rotation.y = .4; root.add(eye);
  const rimM = M({ color: 0xe8eef0, metalness: .6, roughness: .3 });
  const wheel = new THREE.Group(); eye.add(wheel);
  wheel.add(mesh(new THREE.TorusGeometry(34, .5, 8, 96), rimM, { cast: false }));
  wheel.add(mesh(new THREE.TorusGeometry(32, .25, 6, 96), rimM, { cast: false }));
  for (let i = 0; i < 32; i++) { const a = i / 32 * PI * 2; const sp2 = mesh(new THREE.CylinderGeometry(.08, .08, 34, 4), rimM, { cast: false }); sp2.position.set(Math.cos(a) * 17, Math.sin(a) * 17, 0); sp2.rotation.z = a - PI / 2; wheel.add(sp2);
    const pod = mesh(new THREE.SphereGeometry(1, 10, 8), nightMat(M({ color: 0xd8eef4, emissive: 0x8fc8ff, emissiveIntensity: .05, roughness: .1 }), 1.2), { cast: false }); pod.scale.set(1.5, .9, .9); pod.position.set(Math.cos(a) * 34.8, Math.sin(a) * 34.8, 0); wheel.add(pod); }
  for (const s of [-1, 1]) { const leg = mesh(new THREE.CylinderGeometry(.6, .8, 46, 8), rimM, { cast: false }); leg.position.set(s * 8, -19, -6); leg.rotation.z = s * .18; leg.rotation.x = .25; eye.add(leg); }
  W.anim.push((t, dt) => { wheel.rotation.z -= dt * .015; });
  // dome
  const dome = new THREE.Group(); dome.position.set(-160, 0, 280); root.add(dome);
  dome.add(mesh(new THREE.CylinderGeometry(18, 18, 20, 32), stoneM).translateY(10));
  dome.add(mesh(new THREE.CylinderGeometry(13, 13, 10, 32), stoneM).translateY(25));
  dome.add(mesh(new THREE.SphereGeometry(13, 32, 16, 0, PI * 2, 0, PI / 2), M({ color: 0x6f7c78, roughness: .5, metalness: .3 })).translateY(30));
  dome.add(mesh(new THREE.CylinderGeometry(1.5, 2, 8, 12), stoneM).translateY(46));
  // skyline instanced
  const sky = T.facade('stone'), skyMap = T.tex(sky.map, { rep: [1, 1] }), skyEm = T.tex(sky.em, { rep: [1, 1] });
  const skyM = nightMat(M({ map: skyMap, emissiveMap: skyEm, emissive: 0xffffff, emissiveIntensity: .02, roughness: .9, color: 0xd8d2c4 }), 1.1);
  const NB = 170, sk = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), skyM, NB); let ki = 0;
  const place = (x, z, w, d, h) => { tmp.position.set(x, 0, z); tmp.rotation.set(0, 0, 0); tmp.scale.set(w, h, d); tmp.updateMatrix(); sk.setMatrixAt(ki, tmp.matrix); sk.setColorAt(ki++, new THREE.Color().setHSL(rr(.06, .12), rr(.05, .25), rr(.55, .85))); };
  while (ki < NB) {
    const side = Math.floor(rnd() * 4); let x, z;
    if (side === 0) { x = rr(-260, 260); z = rr(-280, -140); } else if (side === 1) { x = rr(125, 280); z = rr(-260, 80); } else if (side === 2) { x = rr(-280, -105); z = rr(-260, 80); } else { x = rr(-300, 300); z = rr(160, 330); if (Math.hypot(x - 85, z - 190) < 50 || Math.hypot(x + 160, z - 280) < 30) continue; }
    place(x, z, rr(12, 30), rr(12, 30), side === 3 ? rr(14, 55) : rr(18, 70));
  }
  sk.castShadow = false; sk.receiveShadow = true; root.add(sk);

  /* ---------- trees, lamps, benches, street furniture ---------- */
  const trees = [];
  const addT = (x, z, k) => trees.push([x, z, k]);
  for (let z = -26; z <= 30; z += 9) { addT(-36, z, z % 2 ? 1 : 0); }
  for (let x = -30; x <= 24; x += 9) { addT(x, 34, 0); if (x > -30 && x < 20) addT(x, -30, 1); }
  for (let z = -26; z <= 30; z += 11) addT(26, z, 0);
  for (let x = -90; x <= 90; x += 12) if (Math.abs(x) > 12) addT(x, 86, x % 24 ? 0 : 1);
  [[-30, -45, 1], [30, -44, 1], [-26, -60, 0], [34, -62, 0], [50, 0, 0], [70, -4, 0], [72, 22, 1], [52, 30, 0], [-44, 78, 0], [60, 60, 0], [20, 62, 1], [-20, 60, 0], [-6, 70, 1]].forEach(t => addT(...t));
  W.treePos = trees;
  const barkM = M({ map: T.tex(T.bark(), { rep: [2, 2] }), roughness: 1 });
  const leafGreen = T.tex(T.leafAtlas(['#4f7a36', '#3f6a2c', '#5e8a3e', '#6f9a48', '#36592a'], false), { rep: [1, 1] });
  const leafBloom = T.tex(T.leafAtlas(['#c9a3dc', '#b48ccf', '#dcc0ea', '#a77fc4', '#e9d6f2'], true), { rep: [1, 1] });
  for (const kind of [0, 1]) {
    const list = trees.filter(t => t[2] === kind); if (!list.length) continue;
    const tpl = treeTemplate(kind);
    const bI = new THREE.InstancedMesh(tpl.bark, barkM, list.length);
    const lM = M({ map: kind ? leafBloom : leafGreen, alphaTest: .45, side: THREE.DoubleSide, roughness: .85 });
    const lI = new THREE.InstancedMesh(tpl.leaf, lM, list.length);
    list.forEach(([x, z], i) => { const sc = rr(.85, 1.2); tmp.position.set(x, 0, z); tmp.rotation.set(0, rr(0, 6.28), 0); tmp.scale.set(sc, sc * rr(.92, 1.12), sc); tmp.updateMatrix(); bI.setMatrixAt(i, tmp.matrix); lI.setMatrixAt(i, tmp.matrix); lI.setColorAt(i, new THREE.Color().setHSL(0, 0, rr(.82, 1.05))); });
    bI.castShadow = lI.castShadow = true; bI.receiveShadow = lI.receiveShadow = true; root.add(bI, lI);
  }
  trees.forEach(([x, z]) => W.circles.push({ x, z, r: .45 }));
  // grass beds under tree lines
  for (const [x, z, w, d] of [[-36, 2, 3, 58], [26, 2, 3, 60], [-3, 34, 56, 3]]) { const g = mesh(new THREE.BoxGeometry(w, .25, d), grassM, { cast: false }); g.position.set(x, .12, z); root.add(g); const e = mesh(new THREE.BoxGeometry(w + .3, .2, d + .3), stoneM, { cast: false }); e.position.set(x, .1, z); root.add(e); }

  // lamps
  const lampPos = [];
  const lp = roadPath(ROAD.w / 2 + 1.1); for (let i = 0; i < lp.length; i += 7) lampPos.push([lp[i].x, lp[i].z]); W.roadLampCount = lampPos.length;
  for (let x = -96; x <= 96; x += 16) lampPos.push([x, 90.6]);
  for (let z = 96; z <= 136; z += 10) { lampPos.push([-6.4, z]); lampPos.push([6.4, z]); }
  [[-8, -46], [16, -46], [-20, -36.5], [36, -46], [38, 18], [38, -16]].forEach(p => lampPos.push(p));
  const postG = mergeGeometries([new THREE.CylinderGeometry(.18, .26, .6, 8).translate(0, .3, 0), new THREE.CylinderGeometry(.07, .09, 3.6, 8).translate(0, 2.3, 0), new THREE.TorusGeometry(.22, .03, 4, 12).rotateX(PI / 2).translate(0, 3.8, 0), new THREE.ConeGeometry(.34, .35, 6).translate(0, 4.65, 0)]);
  const lantG = new THREE.CylinderGeometry(.26, .18, .55, 6).translate(0, 4.2, 0);
  const posts2 = new THREE.InstancedMesh(postG, ironM, lampPos.length);
  const lanternM = nightMat(M({ color: 0xfff3dc, emissive: 0xffc56f, emissiveIntensity: .05, roughness: .2 }), 6);
  const lants = new THREE.InstancedMesh(lantG, lanternM, lampPos.length);
  lampPos.forEach(([x, z], i) => { tmp.position.set(x, 0, z); tmp.rotation.set(0, 0, 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); posts2.setMatrixAt(i, tmp.matrix); lants.setMatrixAt(i, tmp.matrix); W.circles.push({ x, z, r: .3 }); });
  posts2.castShadow = true; root.add(posts2, lants); W.lampPos = lampPos;
  W.__landmarks(); finishFacades();

  // benches
  const benchG = mergeGeometries([
    new THREE.BoxGeometry(2, .08, .14).translate(0, .48, -.2), new THREE.BoxGeometry(2, .08, .14).translate(0, .48, 0), new THREE.BoxGeometry(2, .08, .14).translate(0, .48, .2),
    new THREE.BoxGeometry(2, .12, .06).translate(0, .75, -.3), new THREE.BoxGeometry(2, .12, .06).translate(0, .93, -.33)]);
  const legG = mergeGeometries([new THREE.BoxGeometry(.08, .5, .55).translate(-.9, .25, 0), new THREE.BoxGeometry(.08, .5, .55).translate(.9, .25, 0), new THREE.BoxGeometry(.08, .6, .06).translate(-.9, .75, -.32), new THREE.BoxGeometry(.08, .6, .06).translate(.9, .75, -.32)]);
  const benchPos = [[-14, 20, PI], [4, 20, PI], [-16, -8, 0], [6, -8, 0], [-24, 6, PI / 2], [14, 6, -PI / 2], [-60, 89, PI], [-30, 89, PI], [30, 89, PI], [60, 89, PI], [-8, -44, 0], [16, -44, 0]];
  const benches = new THREE.InstancedMesh(benchG, M({ color: 0x7a5236, roughness: .8 }), benchPos.length);
  const legs = new THREE.InstancedMesh(legG, ironM, benchPos.length);
  benchPos.forEach(([x, z, r], i) => { tmp.position.set(x, 0, z); tmp.rotation.set(0, r, 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); benches.setMatrixAt(i, tmp.matrix); legs.setMatrixAt(i, tmp.matrix); W.circles.push({ x, z, r: .8 }); });
  benches.castShadow = legs.castShadow = true; root.add(benches, legs); W.benchPos = benchPos;

  // red phone box + post box
  const phone = new THREE.Group(); phone.position.set(-38, 0, 38); root.add(phone);
  const redM = M({ color: 0xb3121b, roughness: .45 });
  phone.add(mesh(new THREE.BoxGeometry(1.1, 2.6, 1.1), redM).translateY(1.3));
  phone.add(mesh(new THREE.BoxGeometry(1.25, .3, 1.25), redM).translateY(2.75));
  const crownBox = mesh(new THREE.CylinderGeometry(.62, .62, 1.25, 16, 1, false, 0, PI), redM); crownBox.rotation.z = PI / 2; crownBox.scale.set(1, 1, .35); crownBox.position.y = 2.9; phone.add(crownBox);
  const pw = nightMat(M({ color: 0x2a3436, emissive: 0xfff0c8, emissiveIntensity: 0, roughness: .2 }), 1.2);
  for (let i = 0; i < 4; i++) { const p = mesh(new THREE.PlaneGeometry(.8, 1.6), pw, { cast: false }); const a = i * PI / 2; p.position.set(Math.sin(a) * .56, 1.5, Math.cos(a) * .56); p.rotation.y = a; phone.add(p); }
  const telT = T.tex(T.sign('TELEPHONE', { w: 512, h: 96, font: '700 60px Georgia,serif', bg: '#111', fg: '#fff', border: false }));
  for (let i = 0; i < 4; i++) { const p = mesh(new THREE.PlaneGeometry(.9, .17), nightMat(M({ map: telT, emissiveMap: telT, emissive: 0xffffff, emissiveIntensity: .1 }), 1)); const a = i * PI / 2; p.position.set(Math.sin(a) * .63, 2.6, Math.cos(a) * .63); p.rotation.y = a; phone.add(p); }
  W.circles.push({ x: -38, z: 38, r: .85 });
  W.spots.phone = new THREE.Vector3(-36.6, 0, 38);
  const pb = new THREE.Group(); pb.position.set(30, 0, 38); root.add(pb);
  pb.add(mesh(new THREE.CylinderGeometry(.33, .36, 1.45, 18), redM).translateY(.72)); pb.add(mesh(new THREE.SphereGeometry(.34, 18, 8, 0, PI * 2, 0, PI / 2), redM).translateY(1.45)); W.circles.push({ x: 30, z: 38, r: .4 });

  // flower planters around plaza
  const pots = new THREE.InstancedMesh(new THREE.CylinderGeometry(.7, .55, .7, 14).translate(0, .35, 0), stoneM, 30);
  const potF = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.62, 1), M({ roughness: .9 }), 30); let poi = 0;
  for (const [x, z] of [[-10, -32], [-2, -32], [6, -32], [14, -32], [-34, -32], [24, -32], [-28, 36], [-16, 36], [8, 36], [20, 36], [-48.5, -45], [-48.5, 36], [36, -40], [36, 30], [10, 90.2], [-10, 90.2]]) {
    tmp.position.set(x, 0, z); tmp.rotation.set(0, 0, 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); pots.setMatrixAt(poi, tmp.matrix); tmp.position.y = .95; tmp.updateMatrix(); potF.setMatrixAt(poi, tmp.matrix);
    potF.setColorAt(poi, new THREE.Color([0xb28ad0, 0xf2d4e0, 0x6f8f4a, 0xe6e0f6][poi % 4])); poi++; W.circles.push({ x, z, r: .75 });
  }
  pots.count = potF.count = poi; pots.castShadow = potF.castShadow = true; root.add(pots, potF);

  return root;
}

const tmp = new THREE.Object3D();
function windowGeo(w, h) {
  const t = .14, d = .16, parts = [
    new THREE.BoxGeometry(t, h + 2 * t, d).translate(-w / 2 - t / 2, 0, d / 2), new THREE.BoxGeometry(t, h + 2 * t, d).translate(w / 2 + t / 2, 0, d / 2),
    new THREE.BoxGeometry(w, t, d).translate(0, h / 2 + t / 2, d / 2), new THREE.BoxGeometry(w, t, d).translate(0, -h / 2 - t / 2, d / 2),
    new THREE.BoxGeometry(w + .42, .1, .3).translate(0, -h / 2 - t - .05, .14), new THREE.BoxGeometry(w + .5, .18, .26).translate(0, h / 2 + t + .14, .12),
    new THREE.BoxGeometry(w + .3, .06, .2).translate(0, h / 2 + t + .3, .1),
    new THREE.BoxGeometry(w, .07, .06).translate(0, 0, .05), new THREE.BoxGeometry(.04, h, .04).translate(-w / 6, 0, .04), new THREE.BoxGeometry(.04, h, .04).translate(w / 6, 0, .04),
    new THREE.BoxGeometry(w, .04, .04).translate(0, h / 4, .04), new THREE.BoxGeometry(w, .04, .04).translate(0, -h / 4, .04)];
  return mergeGeometries(parts);
}
function balconyGeo(w) {
  const parts = [new THREE.BoxGeometry(w, .08, .6).translate(0, 0, .3), new THREE.BoxGeometry(w, .05, .05).translate(0, .95, .58)];
  for (let i = 0; i <= 12; i++) parts.push(new THREE.BoxGeometry(.025, .95, .025).translate(-w / 2 + i * w / 12, .48, .58));
  for (const x of [-w / 2, w / 2]) parts.push(new THREE.BoxGeometry(.04, .95, .6).translate(x, .48, .3));
  return mergeGeometries(parts.map(g => g.index ? g : g));
}
function porticoGeo() {
  const parts = [new THREE.BoxGeometry(2.4, .2, .9).translate(0, .1, .45), new THREE.BoxGeometry(2.6, .32, .62).translate(0, 3.2, .31), new THREE.BoxGeometry(2.8, .12, .7).translate(0, 3.42, .35)];
  for (const x of [-.95, .95]) { parts.push(new THREE.CylinderGeometry(.12, .14, 2.9, 12).translate(x, 1.65, .45)); parts.push(new THREE.BoxGeometry(.32, .12, .32).translate(x, 3.04, .45)); }
  parts.push(new THREE.BoxGeometry(1.6, .14, .12).translate(0, 2.06, .06));
  return mergeGeometries(parts.map(g => g.toNonIndexed()));
}
function dormerGeo() {
  const parts = [new THREE.BoxGeometry(1.5, 1.6, 1.4).translate(0, 0, 0), new THREE.ConeGeometry(1.15, .8, 4, 1).rotateY(PI / 4).scale(1, 1, 1.2).translate(0, 1.2, 0)];
  return mergeGeometries(parts.map(g => g.toNonIndexed()));
}
function treeTemplate(blossom) {
  const barks = [new THREE.CylinderGeometry(.17, .3, 3.6, 9, 4).translate(0, 1.8, 0)];
  const tips = [];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * PI * 2 + rr(-.3, .3), tilt = rr(.55, .95), L = rr(1.8, 2.6), y0 = rr(2.6, 3.4);
    const br = new THREE.CylinderGeometry(.05, .11, L, 6).translate(0, L / 2, 0);
    br.rotateZ(tilt); br.rotateY(a); br.translate(0, y0, 0); barks.push(br);
    tips.push(new THREE.Vector3(-Math.sin(tilt) * L * Math.cos(a), y0 + Math.cos(tilt) * L, Math.sin(tilt) * L * Math.sin(a)));
  }
  const leaves = [], c = new THREE.Vector3(0, 5.1, 0);
  const N = blossom ? 150 : 170;
  for (let i = 0; i < N; i++) {
    let p;
    if (i < tips.length * 10) { const tp = tips[i % tips.length]; p = tp.clone().add(new THREE.Vector3(rr(-1, 1), rr(-.6, .9), rr(-1, 1))); }
    else { const u = rr(0, 1), v = rr(-1, 1), th = u * PI * 2, r = Math.pow(rr(.35, 1), .5); p = new THREE.Vector3(Math.cos(th) * Math.sqrt(1 - v * v) * 2.6 * r, v * 1.9 * r, Math.sin(th) * Math.sqrt(1 - v * v) * 2.6 * r).add(c); }
    const g = new THREE.PlaneGeometry(1.6, 1.6);
    g.rotateX(rr(-1.2, 1.2)); g.rotateY(rr(0, 6.28)); g.rotateZ(rr(-.6, .6)); g.translate(p.x, p.y, p.z);
    const nrm = p.clone().sub(c).add(new THREE.Vector3(0, .6, 0)).normalize();
    const na = g.attributes.normal; for (let k = 0; k < na.count; k++) na.setXYZ(k, nrm.x, nrm.y, nrm.z);
    leaves.push(g);
  }
  return { bark: mergeGeometries(barks.map(g => g.toNonIndexed())), leaf: mergeGeometries(leaves) };
}
function suv(g, sx, sy) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * sx, u.getY(i) * sy); return g; }

function roadPath(off) { // rounded rectangle, clockwise seen from above (+y), sampled ~1m
  const { x0, x1, z0, z1, r } = ROAD; const pts = [];
  const R = r + off;
  const corners = [[x1 - r, z1 - r, 0], [x1 - r, z0 + r, -PI / 2], [x0 + r, z0 + r, PI], [x0 + r, z1 - r, PI / 2]];
  // clockwise from +x,+z corner: travel along east edge toward -z, etc.
  const seg = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L)); for (let i = 0; i < n; i++) pts.push(new THREE.Vector3(ax + (bx - ax) * i / n, 0, az + (bz - az) * i / n)); };
  const arc = (cx, cz, a0) => { const n = Math.max(4, Math.round(R * PI / 2)); for (let i = 0; i < n; i++) { const a = a0 - i / n * PI / 2; pts.push(new THREE.Vector3(cx + Math.cos(a) * R, 0, cz + Math.sin(a) * R)); } };
  // east edge
  seg(x1 + off, z1 - r, x1 + off, z0 + r); arc(x1 - r, z0 + r, 0); // to north edge
  seg(x1 - r, z0 - off, x0 + r, z0 - off); arc(x0 + r, z0 + r, -PI / 2);
  seg(x0 - off, z0 + r, x0 - off, z1 - r); arc(x0 + r, z1 - r, PI);
  seg(x0 + r, z1 + off, x1 - r, z1 + off); arc(x1 - r, z1 - r, PI / 2);
  return pts;
}
function ribbon(pts, hw, y) {
  const n = pts.length, pos = [], uv = [], idx = []; let acc = 0;
  for (let i = 0; i <= n; i++) {
    const p = pts[i % n], a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1, nx = -tz / l, nz = tx / l;
    if (i > 0) acc += pts[i % n].distanceTo(pts[(i - 1) % n]);
    pos.push(p.x + nx * hw, y, p.z + nz * hw, p.x - nx * hw, y, p.z - nz * hw); uv.push(0, acc / 6, 1, acc / 6);
    if (i < n) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  // ensure normals up
  const nm = g.attributes.normal; for (let i = 0; i < nm.count; i++) nm.setXYZ(i, 0, 1, 0);
  return g;
}
function sailTower(L, bulge, H, lean, sweep) {
  const M2 = 22, N = 34, pos = [], uv = [], idx = [], edge = [];
  const ring = 2 * M2 + 1;
  for (let i = 0; i <= N; i++) {
    const t = i / N, y = t * H;
    const sc = 1 - .82 * Math.pow(t, 1.35), Lt = L * sc, bt = bulge * (1 - .6 * t);
    const shift = lean * L * t * t, zs = sweep * L * t;
    const sec = [];
    for (let j = 0; j <= M2; j++) { const s = j / M2, x = (s - .5) * Lt + shift, z = bt * (1 - (2 * s - 1) ** 2) + zs; sec.push([x, z]); }
    for (let j = M2 - 1; j >= 0; j--) { const s = j / M2, x = (s - .5) * Lt + shift, z = bt * .38 * (1 - (2 * s - 1) ** 2) + zs - bt * .05; sec.push([x, z]); }
    sec.push(sec[0]);
    let acc = 0;
    for (let j = 0; j < sec.length; j++) { if (j) acc += Math.hypot(sec[j][0] - sec[j - 1][0], sec[j][1] - sec[j - 1][1]); pos.push(sec[j][0], y, sec[j][1]); uv.push(acc / 24, y / 28.8); }
    edge.push(new THREE.Vector3(sec[M2][0], y, sec[M2][1]));
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < ring - 1; j++) { const a = i * ring + j, b = a + ring; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return { geo: g, h: H, edge, position: new THREE.Vector3(), rotation: new THREE.Euler() };
}

export function groundBounds(x, z, onRing) {
  // returns corrected [x,z]
  if (onRing) {
    const dx = x - RING.cx, dz = z - RING.cz, d = Math.hypot(dx, dz) || 1;
    const c = Math.min(RING.r1 - .95, Math.max(RING.r0 + .35, d)); return [RING.cx + dx / d * c, RING.cz + dz / d * c];
  }
  if (z > 91.2) {
    if (z > 140.6) return [Math.max(-60, Math.min(60, x)), Math.min(z, 152)];
    if (Math.abs(x) > 6) return [x, z < 116 ? 91.2 : 140.6];
    return [x, z];
  }
  z = Math.max(-94, z); x = z > 78.5 ? Math.max(-100, Math.min(100, x)) : Math.max(-53.5, Math.min(79.5, x));
  return [x, z];
}
