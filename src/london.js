import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from './tex.js';
import { unionFlag } from './landmarks.js';
const PI = Math.PI;
const M = (o) => new THREE.MeshStandardMaterial(o);
const RED = 0xb3121f;
const nI = (g) => g.index ? g.toNonIndexed() : g;
const merge = (list) => mergeGeometries(list.map(nI));
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const cyl = (rt, rb, h, n, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(rt, rb, h, n).translate(x, y, z);
function group(parts, x, z, ry = 0, s = 1) { const g = new THREE.Group(); for (const [geo, mat, cast = true] of parts) { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; g.add(m); } g.position.set(x, 0, z); g.rotation.y = ry; g.scale.setScalar(s); return g; }
const signTex = (txt, o = {}) => T.tex(T.sign(txt, Object.assign({ w: 512, h: 96, font: '700 54px Georgia,serif', bg: '#141414', fg: '#f6f1ea', border: false }, o)));

/* K6 telephone kiosk */
function phoneBox(night) {
  const red = M({ color: RED, roughness: .35 });
  const glow = M({ color: 0xfff4dc, emissive: 0xffe2a8, emissiveIntensity: .5, roughness: .2 }); night.push([glow, .6]);
  const shell = merge([box(1, .14, 1, 0, .07), box(.12, 2.35, .12, -.44, 1.3, -.44), box(.12, 2.35, .12, .44, 1.3, -.44), box(.12, 2.35, .12, -.44, 1.3, .44), box(.12, 2.35, .12, .44, 1.3, .44), box(1.02, .3, 1.02, 0, 2.6, 0), cyl(.2, .5, .3, 4, 0, 2.86, 0).rotateY(PI / 4), cyl(.05, .05, .1, 6, 0, 3.05, 0)]);
  const glass = merge([0, 1, 2, 3].map(i => box(.78, 1.95, .03, 0, 1.2, .46).rotateY(i * PI / 2)));
  const mull = merge([0, 1, 2, 3].flatMap(i => [box(.04, 1.95, .05, -.13, 1.2, .47), box(.04, 1.95, .05, .13, 1.2, .47), ...[.45, .75, 1.05, 1.35, 1.65, 1.95].map(y => box(.78, .03, .05, 0, y, .47))].map(g => g.rotateY(i * PI / 2))));
  const st = signTex('TELEPHONE', { bg: '#f6f1ea', fg: '#141414', font: '700 64px Georgia,serif' });
  const sm = M({ map: st, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: .6 }); night.push([sm, .8]);
  const signs = merge([0, 1, 2, 3].map(i => new THREE.PlaneGeometry(.72, .14).translate(0, 2.6, .515).rotateY(i * PI / 2)));
  return [[shell, red], [glass, glow, false], [mull, red], [signs, sm, false]];
}
/* pillar post box */
function postBox() {
  const red = M({ color: RED, roughness: .3 }), blk = M({ color: 0x111111, roughness: .5 });
  const lathe = new THREE.LatheGeometry([[0, 0], [.3, 0], [.3, .08], [.26, .12], [.26, 1.15], [.3, 1.2], [.3, 1.3], [.22, 1.42], [.12, 1.5], [0, 1.52]].map(([a, b]) => new THREE.Vector2(a, b)), 24);
  return [[lathe, red], [merge([box(.3, .04, .06, 0, 1.0, .25), box(.2, .14, .02, 0, .8, .26)]), blk], [cyl(.32, .32, .06, 24, 0, .03, 0), blk]];
}
/* Routemaster-style double-decker */
function bus(night) {
  const red = M({ color: RED, roughness: .3, metalness: .1 }), win = M({ color: 0x1c2026, emissive: 0xffd9a0, emissiveIntensity: .2, roughness: .1, metalness: .3 }), blk = M({ color: 0x111111, roughness: .6 }), cream = M({ color: 0xf1e6cc, roughness: .5 });
  night.push([win, .55]);
  const L = 8.4, Wd = 2.5;
  const body = merge([box(Wd, 2.1, L, 0, 1.45, 0), box(Wd - .05, 1.9, L - .3, 0, 3.45, 0), cyl(Wd / 2, Wd / 2, L - .3, 16, 0, 0, 0).rotateZ(PI / 2).rotateY(PI / 2).scale(1, .25, 1).translate(0, 4.4, 0)]);
  const wins = merge([...[-1, 1].flatMap(s => [box(.04, .8, L - 1.2, s * Wd / 2, 1.85, .2), box(.04, .8, L - .9, s * (Wd / 2 - .02), 3.65, 0)]), box(Wd - .4, .8, .04, 0, 3.65, L / 2 - .14), box(Wd - .4, .9, .04, 0, 1.9, L / 2 + .01)]);
  const band = merge([-1, 1].map(s => box(.05, .12, L, s * Wd / 2, 2.55, 0)));
  const wheels = merge([[-1, 2.6], [1, 2.6], [-1, -2.6], [1, -2.6]].map(([s, z]) => cyl(.52, .52, .32, 18, 0, 0, 0).rotateZ(PI / 2).translate(s * (Wd / 2 - .1), .52, z)));
  const dest = signTex('AROMAKER  ·  MAYFAIR', { bg: '#111', fg: '#ffd86a', font: '700 52px sans-serif' });
  const dm = M({ map: dest, emissive: 0xffffff, emissiveMap: dest, emissiveIntensity: .9 }); night.push([dm, 1.2]);
  const lamps = M({ color: 0xffffff, emissive: 0xfff4dc, emissiveIntensity: 1.5 }); night.push([lamps, 2]);
  const route = signTex('12', { w: 128, h: 96, bg: '#111', fg: '#fff', font: '700 70px sans-serif' });
  return [[body, red], [wins, win, false], [band, cream, false], [wheels, blk], [new THREE.PlaneGeometry(1.8, .32).translate(0, 2.95, L / 2 + .01), dm, false], [merge([-1, 1].map(s => cyl(.14, .14, .06, 14).rotateX(PI / 2).translate(s * .85, .9, L / 2 + .02))), lamps, false], [new THREE.PlaneGeometry(.4, .3).translate(.95, 2.95, L / 2 + .012), M({ map: route }), false]];
}
/* black cab */
function cab() {
  const blk = M({ color: 0x0d0d0f, roughness: .18, metalness: .6, envMapIntensity: 1.2 }), win = M({ color: 0x1a1f26, roughness: .05, metalness: .5 }), tyre = M({ color: 0x151515, roughness: .8 }), chrome = M({ color: 0xdddddd, metalness: 1, roughness: .15 });
  const lamp = M({ color: 0xffb030, emissive: 0xffa020, emissiveIntensity: 1.4 });
  const body = merge([box(1.8, .75, 4.5, 0, .7, 0), box(1.7, .75, 2.5, 0, 1.45, -.2), cyl(.9, .9, 1.8, 12, 0, 0, 0).rotateZ(PI / 2).scale(1, .3, .5).translate(0, 1.06, 1.6)]);
  const wins = merge([-1, 1].map(s => box(.03, .55, 2.2, s * .86, 1.5, -.2)).concat([box(1.5, .5, .03, 0, 1.5, 1.06), box(1.5, .5, .03, 0, 1.5, -1.46)]));
  const wh = merge([[-1, 1.45], [1, 1.45], [-1, -1.45], [1, -1.45]].map(([s, z]) => cyl(.38, .38, .25, 16).rotateZ(PI / 2).translate(s * .82, .38, z)));
  const grille = merge([box(.7, .45, .05, 0, .75, 2.27), cyl(.13, .13, .05, 14).rotateX(PI / 2).translate(-.65, .85, 2.27), cyl(.13, .13, .05, 14).rotateX(PI / 2).translate(.65, .85, 2.27)]);
  return [[body, blk], [wins, win, false], [wh, tyre], [grille, chrome, false], [box(.45, .14, .2, 0, 1.9, .3), lamp, false]];
}
/* Royal Guard with bearskin + sentry box */
function guard() {
  const tunic = M({ color: 0xb8141f, roughness: .6 }), blk = M({ color: 0x0b0b0b, roughness: .9 }), skin = M({ color: 0xe6b994, roughness: .7 }), gold = M({ color: 0xd8b25a, metalness: 1, roughness: .3 }), white = M({ color: 0xf6f6f2, roughness: .5 });
  const legs = merge([cyl(.09, .08, .85, 10, -.11, .45, 0), cyl(.09, .08, .85, 10, .11, .45, 0), box(.14, .08, .28, -.11, .04, .05), box(.14, .08, .28, .11, .04, .05)]);
  const torso = merge([cyl(.23, .2, .7, 14, 0, 1.22, 0), cyl(.07, .07, .62, 8, -.29, 1.2, 0).rotateZ(.06), cyl(.07, .07, .62, 8, .29, 1.2, 0).rotateZ(-.06)]);
  const head = new THREE.SphereGeometry(.13, 14, 10).translate(0, 1.72, 0);
  const bear = merge([cyl(.17, .15, .55, 16, 0, 2.02, 0), new THREE.SphereGeometry(.17, 14, 8, 0, PI * 2, 0, PI / 2).translate(0, 2.29, 0)]);
  const trim = merge([box(.46, .06, .42, 0, .9, 0), ...[1.05, 1.2, 1.35].map(y => box(.04, .04, .02, 0, y, .22))]);
  const rifle = merge([cyl(.025, .025, 1.1, 6, .32, 1.3, .08), box(.05, .25, .05, .32, .75, .08)]);
  const sentry = merge([box(1.1, .1, 1, 0, .05, -.2), box(.08, 2.6, 1, -.55, 1.3, -.2), box(.08, 2.6, 1, .55, 1.3, -.2), box(1.1, 2.6, .08, 0, 1.3, -.7), new THREE.ConeGeometry(.85, .6, 4).rotateY(PI / 4).scale(1, 1, .8).translate(0, 2.9, -.2)]);
  return [[legs, blk], [torso, tunic], [head, skin], [bear, blk], [trim, white], [rifle, blk], [merge([box(.04, .04, .02, -.06, 1.45, .2), box(.04, .04, .02, .06, 1.45, .2)]), gold, false], [sentry, M({ color: 0x1d2b4a, roughness: .5 })]];
}

export function addLondon(scene, W, { chanX, BLVD, SEASON = { key: 'summer', festive: false } }) {
  const night = [];
  const free = (x, z, r) => !W.circles.some(c => Math.hypot(c.x - x, c.z - z) < c.r + r) && !W.colliders.some(b => x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) && Math.abs(x - chanX(z)) > 3.2;
  const place = (parts, x, z, ry, r) => { if (!free(x, z, r)) return false; scene.add(group(parts, x, z, ry)); W.circles.push({ x, z, r }); return true; };
  const pb = phoneBox(night), po = postBox();
  // phone boxes and pillar boxes along both pavements
  for (const [x, z] of [[-19.6, 10], [-19.6, 11.25], [19.6, 64], [19.6, 65.25], [-19.6, 78], [19.6, -22]]) place(pb, x, z, x < 0 ? PI / 2 : -PI / 2, .75);
  for (const [x, z] of [[-19.8, 30], [19.8, 50], [-19.8, -18], [19.8, 86]]) place(po, x, z, x < 0 ? PI / 2 : -PI / 2, .4);
  // Routemaster + black cabs parked at the boulevard entrance
  const bx = -15.5, bz = 88;
  if (free(bx, bz, 1)) { scene.add(group(bus(night), bx, bz, PI)); for (let z = bz - 4; z <= bz + 4; z += 1.4) W.circles.push({ x: bx, z, r: 1.35 }); }
  for (const [x, z, ry] of [[15.5, 90, 0], [15.5, 84, 0]]) if (free(x, z, 1)) { scene.add(group(cab(), x, z, ry)); for (const dz of [-1.4, 0, 1.4]) W.circles.push({ x, z: z + dz, r: 1 }); }
  // Royal Guards flanking the flagship entrance
  const gd = guard();
  W.guards = [];
  for (const x of [-.9, 4.9]) { const g = group(gd, x, -39.9, 0); scene.add(g); W.circles.push({ x, z: -40.1, r: .6 }); W.guards.push(g); }
  // Union Jack bunting across the boulevard
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-.2, 0, 0, .2, 0, 0, 0, -.38, 0], 3)); tri.computeVertexNormals();
  const flags = [], cols = [], ropes = [];
  const C3 = [new THREE.Color(0xc8102e), new THREE.Color(0xf6f6f2), new THREE.Color(0x012169)];
  const o = new THREE.Object3D();
  for (const z of [-26, -2, 22, 46, 70, 92]) {
    const x0 = -BLVD.x + .6, x1 = BLVD.x - .6, n = 46;
    const pts = []; for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t; pts.push(new THREE.Vector3(x, 8.2 - Math.sin(t * PI) * 1.6, z)); }
    ropes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .015, 4));
    for (let i = 1; i < n; i++) { o.position.copy(pts[i]); o.rotation.set(0, (i % 2) * .15 - .07, 0); o.updateMatrix(); flags.push(o.matrix.clone()); cols.push(C3[i % 3]); }
  }
  const fm = M({ side: THREE.DoubleSide, roughness: .8 });
  const fi = new THREE.InstancedMesh(tri, fm, flags.length); flags.forEach((m, i) => { fi.setMatrixAt(i, m); fi.setColorAt(i, cols[i]); }); scene.add(fi);
  scene.add(new THREE.Mesh(mergeGeometries(ropes), M({ color: 0x3a3a3a })));
  // Christmas in London (mid-November to Twelfth Night): warm-white lights strung across the street, wreaths on the shop doors, a lit tree on the plaza
  if (SEASON.festive) {
    const bulbs = [], o2 = new THREE.Object3D();
    for (const z of [-26, -14, -2, 10, 22, 34, 46, 58, 70, 82, 92]) {
      const x0 = -BLVD.x + .6, x1 = BLVD.x - .6, n = 70, sag = 2.1 + (Math.abs(z) % 3) * .2;
      const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push(new THREE.Vector3(x0 + (x1 - x0) * t, 9.3 - Math.sin(t * PI) * sag, z + 3.2)); }
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, .012, 3), M({ color: 0x222222 })));
      for (let i = 1; i < n; i++) { o2.position.copy(pts[i]); o2.updateMatrix(); bulbs.push(o2.matrix.clone()); }
      // short drops hanging from the line like a curtain of lights
      for (let i = 3; i < n; i += 4) for (let k = 1; k <= 3; k++) { o2.position.copy(pts[i]).add(new THREE.Vector3(0, -k * .34, 0)); o2.updateMatrix(); bulbs.push(o2.matrix.clone()); }
    }
    const bm = M({ color: 0xfff1d0, emissive: 0xffd89a, emissiveIntensity: .35, roughness: .3 }); night.push([bm, 3.2]);
    const bi = new THREE.InstancedMesh(new THREE.SphereGeometry(.05, 6, 4), bm, bulbs.length); bulbs.forEach((m, i) => bi.setMatrixAt(i, m)); bi.castShadow = false; scene.add(bi);
    // wreaths
    const wr = [], bow = [], o3 = new THREE.Object3D();
    for (const sp of W.shops) { const x = sp.side * (BLVD.x - .32); o3.position.set(x, 4.55, sp.door.z); o3.rotation.set(0, sp.side > 0 ? -PI / 2 : PI / 2, 0); o3.updateMatrix(); wr.push(o3.matrix.clone()); o3.position.y -= .3; o3.updateMatrix(); bow.push(o3.matrix.clone()); }
    if (wr.length) {
      const wi = new THREE.InstancedMesh(new THREE.TorusGeometry(.34, .11, 6, 18), M({ color: 0x1f4a2a, roughness: .9 }), wr.length); wr.forEach((m, i) => wi.setMatrixAt(i, m)); scene.add(wi);
      const bwi = new THREE.InstancedMesh(merge([box(.26, .14, .06), box(.07, .26, .05, -.05, -.14, 0).rotateZ(.3), box(.07, .26, .05, .05, -.14, 0).rotateZ(-.3)]), M({ color: 0xa3121c, roughness: .55 }), bow.length); bow.forEach((m, i) => bwi.setMatrixAt(i, m)); scene.add(bwi);
    }
    // the tree: a tall Norway spruce, simply lit with vertical strings of white lights (the London way)
    for (const [x, z] of [[-11, -26], [-12, -18], [12, -18], [-8, -14]]) {
      if (!free(x, z, 2.4)) continue;
      const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g); W.circles.push({ x, z, r: 2.4 });
      const needles = M({ color: 0x1c3a26, roughness: .95 });
      const tiers = []; for (let i = 0; i < 9; i++) { const y = 1.2 + i * 1.05, r = 2.5 * (1 - i / 9.6); tiers.push(new THREE.ConeGeometry(r, 2.1, 14, 1, true).translate(0, y + 1, 0)); }
      const tm = new THREE.Mesh(merge(tiers), needles); tm.castShadow = true; g.add(tm);
      g.add(new THREE.Mesh(cyl(.22, .3, 1.4, 8, 0, .7, 0), M({ color: 0x4a3626, roughness: 1 })));
      g.add(new THREE.Mesh(cyl(1.3, 1.5, .5, 16, 0, .25, 0), M({ color: 0x6b5a44, roughness: .8 })));
      const lb = []; for (let s = 0; s < 16; s++) { const a = s / 16 * PI * 2; for (let k = 0; k < 18; k++) { const y = 1.6 + k * .52, r = 2.55 * (1 - (y - .4) / 10.4) + .05; if (r < .15) continue; o3.position.set(Math.cos(a + k * .02) * r, y, Math.sin(a + k * .02) * r); o3.rotation.set(0, 0, 0); o3.updateMatrix(); lb.push(o3.matrix.clone()); } }
      const li = new THREE.InstancedMesh(new THREE.SphereGeometry(.06, 6, 4), bm, lb.length); lb.forEach((m, i) => li.setMatrixAt(i, m)); g.add(li);
      const star = M({ color: 0xffe7a8, emissive: 0xffd27a, emissiveIntensity: .6, metalness: .6, roughness: .3 }); night.push([star, 2.5]);
      g.add(new THREE.Mesh(new THREE.OctahedronGeometry(.32, 0).scale(1, 1.4, .4).translate(0, 11.1, 0), star));
      W.xmasTree = g; break;
    }
  }
  // street name plates on block corners
  const plate = T.tex(T.canvas(512, 160, (g, w, h) => { g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, w, h); g.strokeStyle = '#111'; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = '#111'; g.font = '700 58px "Gill Sans","Helvetica Neue",Arial,sans-serif'; g.textAlign = 'center'; g.fillText('AROMAKER AVENUE', w / 2, 86); g.fillStyle = '#c8102e'; g.font = '700 32px Arial'; g.fillText('W1', w / 2 + 210, 86); g.fillStyle = '#111'; g.font = '600 24px Arial'; g.fillText('CITY OF WESTMINSTER', w / 2, 128); }));
  const pm = M({ map: plate, roughness: .4 });
  for (const [x, z] of [[-BLVD.x + .02, 96], [BLVD.x - .02, 96], [-BLVD.x + .02, 46], [BLVD.x - .02, 42], [-BLVD.x + .02, -4], [BLVD.x - .02, -8]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, .5), pm); m.position.set(x, 3.1, z); m.rotation.y = x < 0 ? PI / 2 : -PI / 2; scene.add(m); }
  // hanging Union Jacks on poles from first floors
  const ft = T.tex(unionFlag(300, 150)); const fl = M({ map: ft, side: THREE.DoubleSide, roughness: .8 });
  for (const z of [6, 34, 58, 82]) for (const s of [-1, 1]) { const pole = new THREE.Mesh(cyl(.03, .03, 2.4, 6).rotateZ(s * -PI / 3.2), M({ color: 0xd8b25a, metalness: 1, roughness: .3 })); pole.position.set(s * (BLVD.x - .9), 8.2, z); scene.add(pole); const f = new THREE.Mesh(new THREE.PlaneGeometry(1.4, .7), fl); f.position.set(s * (BLVD.x - 1.75), 8.55, z); f.rotation.y = PI / 2; scene.add(f); }
  for (const [mat, k] of night) W.night.push({ mat, k });
}

/* shared London decor for interiors */
export function londonBunting(scene, x0, x1, z, y, sag = 1) {
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-.18, 0, 0, .18, 0, 0, 0, -.34, 0], 3)); tri.computeVertexNormals();
  const C3 = [new THREE.Color(0xc8102e), new THREE.Color(0xf6f6f2), new THREE.Color(0x012169)], o = new THREE.Object3D(), ms = [], cs = [], n = Math.round((x1 - x0) / .45);
  const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push(new THREE.Vector3(x0 + (x1 - x0) * t, y - Math.sin(t * PI) * sag, z)); }
  for (let i = 1; i < n; i++) { o.position.copy(pts[i]); o.updateMatrix(); ms.push(o.matrix.clone()); cs.push(C3[i % 3]); }
  const im = new THREE.InstancedMesh(tri, M({ side: THREE.DoubleSide, roughness: .8 }), ms.length); ms.forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, cs[i]); }); scene.add(im);
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, .012, 4), M({ color: 0x3a3a3a })));
}
export function flagBanner() { const c = unionFlag(400, 200); const v = T.canvas(200, 400, (g) => { g.translate(200, 0); g.rotate(PI / 2); g.drawImage(c, 0, 0); }); return T.tex(v); }
export function londonPrint(kind) {
  return T.tex(T.canvas(384, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f3e9d6'); gr.addColorStop(1, '#e2cfae'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1d2b4a'; g.strokeStyle = '#1d2b4a'; g.lineWidth = 6;
    if (kind === 0) { g.fillRect(162, 120, 60, 330); g.beginPath(); g.moveTo(152, 120); g.lineTo(192, 40); g.lineTo(232, 120); g.fill(); g.fillStyle = '#f3e9d6'; g.beginPath(); g.arc(192, 175, 22, 0, 7); g.fill(); g.fillStyle = '#c8102e'; g.font = '700 34px Georgia'; g.textAlign = 'center'; g.fillText('WESTMINSTER', w / 2, 490); }
    else if (kind === 1) { for (const x of [100, 284]) { g.fillRect(x - 22, 110, 44, 300); g.beginPath(); g.moveTo(x - 30, 110); g.lineTo(x, 60); g.lineTo(x + 30, 110); g.fill(); } g.fillRect(20, 300, 344, 22); g.fillRect(122, 170, 140, 14); g.fillStyle = '#c8102e'; g.font = '700 34px Georgia'; g.textAlign = 'center'; g.fillText('TOWER BRIDGE', w / 2, 490); }
    else { g.fillStyle = '#b3121f'; g.fillRect(60, 170, 264, 210); g.fillStyle = '#f3e9d6'; for (let i = 0; i < 4; i++) { g.fillRect(76 + i * 62, 190, 48, 50); g.fillRect(76 + i * 62, 280, 48, 50); } g.fillStyle = '#111'; g.beginPath(); g.arc(120, 385, 24, 0, 7); g.arc(264, 385, 24, 0, 7); g.fill(); g.fillStyle = '#1d2b4a'; g.font = '700 34px Georgia'; g.textAlign = 'center'; g.fillText('ROUTEMASTER', w / 2, 490); }
    g.strokeStyle = '#8a6a3a'; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28);
  }));
}

/* THE AROMAKER ARCADE — grand Victorian entrance on the west arcade (faces +x onto the boulevard) */
export function mallPortal(root, W, goldM) {
  const X = -23.6, Z = 22, PW = 8.6, PH = 10.2;
  const add = (g, m, x, y, z, ry = 0, cast = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = cast; o.receiveShadow = true; root.add(o); return o; };
  const stone = M({ color: 0xf2ead8, roughness: .7 }), stone2 = M({ color: 0xe6dcc6, roughness: .75 }), iron = M({ color: 0x15201c, roughness: .45, metalness: .6 });
  const warm = M({ color: 0xffe9c2, emissive: 0xffc878, emissiveIntensity: 1.1, roughness: .2 }); W.night.push({ mat: warm, k: 1.6 });
  const R = PI / 2;
  // frontispiece wall (hides the shop bay behind) with rusticated base
  add(new THREE.BoxGeometry(.7, PH, PW), stone, X + .3, PH / 2, Z);
  for (let y = .45; y < 3.6; y += .45) add(new THREE.BoxGeometry(.06, .04, PW - .2), stone2, X + .67, y, Z, 0, false);
  // arched opening (dark recess) + painted arcade vista inside
  const archS = new THREE.Shape(); archS.moveTo(-2.3, 0); archS.lineTo(2.3, 0); archS.lineTo(2.3, 4.4); archS.absarc(0, 4.4, 2.3, 0, PI, false); archS.lineTo(-2.3, 0);
  const vista = T.tex(T.canvas(512, 700, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#8d89d3'); gr.addColorStop(.35, '#f6e3c4'); gr.addColorStop(1, '#efe6d6'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const vx = w / 2, vy = h * .52;
    g.fillStyle = '#123a32'; g.beginPath(); g.moveTo(vx - 12, vy); g.lineTo(vx + 12, vy); g.lineTo(w * .7, h); g.lineTo(w * .3, h); g.fill();
    for (let i = 0; i < 9; i++) { const t = Math.pow(i / 9, 1.7), y0 = vy - (vy - 20) * (1 - t), y1 = vy + (h - vy) * (1 - t), x0 = vx - (vx - 10) * (1 - t);
      g.fillStyle = i % 2 ? '#2b1c14' : '#0d241f'; g.fillRect(x0, y0 + (y1 - y0) * .35, 10 + 30 * (1 - t), (y1 - y0) * .6); g.fillRect(w - x0 - 10 - 30 * (1 - t), y0 + (y1 - y0) * .35, 10 + 30 * (1 - t), (y1 - y0) * .6);
      g.fillStyle = 'rgba(255,214,150,.9)'; g.beginPath(); g.arc(vx, y0 + 40 * (1 - t), 4 + 12 * (1 - t), 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(30,40,36,.6)'; g.lineWidth = 3; for (let i = 0; i < 12; i++) { const t = i / 12; g.beginPath(); g.arc(vx, vy + 60, 30 + 300 * (1 - t), PI, 0); g.stroke(); }
  }));
  const vm = M({ map: vista, emissive: 0xffffff, emissiveMap: vista, emissiveIntensity: .7, roughness: .9 }); W.night.push({ mat: vm, k: .9 });
  add(new THREE.ShapeGeometry(archS, 24), vm, X + .62, 0, Z, R, false);
  // arch surround: gold archivolt + keystone + cream pilasters
  const ring = new THREE.Shape(); ring.absarc(0, 0, 2.62, 0, PI, false); ring.lineTo(-2.3, 0); ring.absarc(0, 0, 2.3, PI, 0, true); ring.lineTo(2.62, 0);
  add(new THREE.ExtrudeGeometry(ring, { depth: .16, bevelEnabled: false, curveSegments: 32 }), goldM, X + .66, 4.4, Z, R);
  add(new THREE.BoxGeometry(.3, .9, .6), stone, X + .78, 6.95, Z);
  for (const s of [-1, 1]) { add(new THREE.BoxGeometry(.22, 4.4, .32), goldM, X + .72, 2.2, Z + s * 2.46); }
  // fanlight glazing bars inside the arch (glowing)
  for (let i = 1; i < 8; i++) { const a = i / 8 * PI; const bar = add(new THREE.BoxGeometry(.05, 2.3, .05), iron, X + .7, 4.4 + Math.sin(a) * 1.15, Z + Math.cos(a) * 1.15, 0, false); bar.rotation.x = a - PI / 2; }
  add(new THREE.TorusGeometry(1.2, .04, 6, 24, PI), iron, X + .7, 4.4, Z, R, false);
  // giant columns with gilded capitals + entablature + pediment
  for (const s of [-1, 1]) for (const dz of [3.1, 3.9]) {
    const z = Z + s * dz;
    add(new THREE.CylinderGeometry(.3, .34, 6.6, 24), stone, X + 1.2, 3.6, z); add(new THREE.BoxGeometry(.8, .3, .8), stone2, X + 1.2, .15, z); add(new THREE.CylinderGeometry(.42, .3, .4, 24), goldM, X + 1.2, 7.1, z);
    W.circles.push({ x: X + 1.2, z, r: .42 });
  }
  add(new THREE.BoxGeometry(1.5, .9, PW + .2), stone, X + .95, 7.75, Z);
  const fr = T.tex(T.sign('THE AROMAKER ARCADE', { w: 2048, h: 180, font: '600 120px "Cormorant Garamond",Georgia,serif', bg: '#0d241f', fg: '#e4c98f', border: false }));
  const fm = M({ map: fr, emissive: 0xffffff, emissiveMap: fr, emissiveIntensity: .45, roughness: .4 }); W.night.push({ mat: fm, k: .9 });
  add(new THREE.PlaneGeometry(7.6, .66), fm, X + 1.71, 7.75, Z, R, false);
  add(new THREE.BoxGeometry(1.7, .2, PW + .5), goldM, X + 1, 8.3, Z);
  const ped = new THREE.Shape([new THREE.Vector2(-4.4, 0), new THREE.Vector2(4.4, 0), new THREE.Vector2(0, 1.7)]);
  add(new THREE.ExtrudeGeometry(ped, { depth: 1.1, bevelEnabled: false }), stone, X + .35, 8.4, Z, R);
  const em = T.tex(T.emblemCanvas('#e2c68b'));
  add(new THREE.PlaneGeometry(.75, .93), M({ map: em, transparent: true, metalness: .8, roughness: .3, emissive: 0x6a5226, emissiveMap: em }), X + 1.47, 9.05, Z, R, false);
  // clock under the pediment? — a round lantern clock on the keystone
  add(new THREE.CylinderGeometry(.5, .5, .12, 32).rotateZ(PI / 2), goldM, X + .96, 6.95, Z);
  const cf = T.tex(T.canvas(256, 256, (g) => { g.fillStyle = '#fbf6ea'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill(); g.fillStyle = '#111'; g.font = '600 30px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle'; ['XII', 'III', 'VI', 'IX'].forEach((t, i) => g.fillText(t, 128 + Math.sin(i * PI / 2) * 92, 128 - Math.cos(i * PI / 2) * 92)); g.lineWidth = 8; g.strokeStyle = '#111'; g.beginPath(); g.moveTo(128, 128); g.lineTo(128, 60); g.moveTo(128, 128); g.lineTo(180, 140); g.stroke(); }));
  add(new THREE.CircleGeometry(.44, 32), M({ map: cf, emissive: 0xffffff, emissiveMap: cf, emissiveIntensity: .3 }), X + 1.03, 6.95, Z, R, false);
  // glass doors: two leaf doors + a brass revolving door in the middle
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .18, roughness: .02, depthWrite: false });
  for (const s of [-1, 1]) { add(new THREE.PlaneGeometry(1.1, 3.2), glass, X + .9, 1.6, Z + s * 1.75, R, false); add(new THREE.BoxGeometry(.08, 3.3, 1.2), goldM, X + .9, 1.65, Z + s * 1.75).scale.set(1, 1, .05); }
  const rev = new THREE.Group(); rev.position.set(X + 1.3, 0, Z); root.add(rev);
  add(new THREE.CylinderGeometry(1.15, 1.15, .2, 32), goldM, X + 1.3, 3.3, Z);
  add(new THREE.CylinderGeometry(1.15, 1.15, .06, 32), goldM, X + 1.3, .03, Z);
  for (let i = 0; i < 4; i++) { const wing = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3.1).translate(.55, 1.6, 0), glass); wing.rotation.y = i * PI / 2; rev.add(wing); const fr2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, .06, .06).translate(.55, 3.15, 0), goldM); fr2.rotation.y = i * PI / 2; rev.add(fr2); }
  rev.add(new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 3.2, 10).translate(0, 1.6, 0), goldM));
  // steps + red carpet + brass stanchions with velvet ropes
  for (let i = 0; i < 2; i++) add(new THREE.BoxGeometry(1.2 - i * .4, .14, 6.4 - i * .6), stone2, X + 1.5 + i * .2 + .4, .07 + i * .14, Z, 0);
  const carpet = M({ color: 0x8e1022, roughness: .9 });
  add(new THREE.PlaneGeometry(4.6, 2.1).rotateX(-PI / 2), carpet, X + 4.5, .02, Z, 0, false);
  add(new THREE.PlaneGeometry(4.6, .08).rotateX(-PI / 2), goldM, X + 4.5, .025, Z - 1.06, 0, false); add(new THREE.PlaneGeometry(4.6, .08).rotateX(-PI / 2), goldM, X + 4.5, .025, Z + 1.06, 0, false);
  const velvet = M({ color: 0x7a0d1c, roughness: .6 });
  for (const s of [-1, 1]) {
    const pts = [];
    for (let i = 0; i < 4; i++) { const x = X + 3 + i * 1.3, z = Z + s * 1.35; add(new THREE.CylinderGeometry(.05, .05, .95, 10), goldM, x, .5, z); add(new THREE.SphereGeometry(.08, 12, 8), goldM, x, 1.0, z); add(new THREE.CylinderGeometry(.18, .2, .05, 16), goldM, x, .03, z); W.circles.push({ x, z, r: .2 }); pts.push(new THREE.Vector3(x, .9, z)); }
    for (let i = 0; i < 3; i++) { const a = pts[i], b = pts[i + 1], m = a.clone().add(b).multiplyScalar(.5); m.y -= .22; add(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 12, .028, 6), velvet, 0, 0, 0, 0, false); }
  }
  // iron-and-glass marquee canopy with a fringe of bulbs
  const cx0 = X + .6, cx1 = X + 4.2, cw = 7.2;
  add(new THREE.BoxGeometry(cx1 - cx0, .08, cw), new THREE.MeshPhysicalMaterial({ color: 0xe8f0ee, transparent: true, opacity: .35, roughness: .1 }), (cx0 + cx1) / 2, 4.95, Z, 0, false);
  add(new THREE.BoxGeometry(cx1 - cx0, .22, .1), iron, (cx0 + cx1) / 2, 4.9, Z - cw / 2); add(new THREE.BoxGeometry(cx1 - cx0, .22, .1), iron, (cx0 + cx1) / 2, 4.9, Z + cw / 2); add(new THREE.BoxGeometry(.12, .3, cw), iron, cx1, 4.88, Z);
  for (let z = Z - cw / 2 + .6; z < Z + cw / 2; z += .9) add(new THREE.BoxGeometry(cx1 - cx0, .06, .05), iron, (cx0 + cx1) / 2, 5.0, z, 0, false);
  const bulbs = []; for (let z = Z - cw / 2 + .2; z <= Z + cw / 2 - .1; z += .3) bulbs.push(new THREE.Vector3(cx1 + .02, 4.72, z));
  for (let x = cx0 + .3; x < cx1; x += .3) for (const s of [-1, 1]) bulbs.push(new THREE.Vector3(x, 4.72, Z + s * (cw / 2 + .02)));
  const bi = new THREE.InstancedMesh(new THREE.SphereGeometry(.055, 8, 6), warm, bulbs.length); const o = new THREE.Object3D(); bulbs.forEach((p, i) => { o.position.copy(p); o.updateMatrix(); bi.setMatrixAt(i, o.matrix); }); root.add(bi);
  for (const s of [-1, 1]) { const z = Z + s * (cw / 2 - .2); add(new THREE.CylinderGeometry(.07, .09, 4.9, 12), iron, cx1 - .1, 2.45, z); add(new THREE.CylinderGeometry(.2, .2, .1, 12), goldM, cx1 - .1, .05, z); W.circles.push({ x: cx1 - .1, z, r: .2 });
    // lantern on each post
    add(new THREE.BoxGeometry(.32, .5, .32), warm, cx1 + .15, 3.4, z, 0, false); add(new THREE.ConeGeometry(.28, .25, 4).rotateY(PI / 4), iron, cx1 + .15, 3.78, z); }
  // spiral topiaries in urns at the base
  for (const s of [-1, 1]) { const z = Z + s * 3.5, x = X + 2.6; add(new THREE.CylinderGeometry(.42, .3, .7, 20), M({ color: 0x1a1d22, roughness: .3, metalness: .4 }), x, .35, z); for (let k = 0; k < 4; k++) add(new THREE.SphereGeometry(.38 - k * .07, 14, 10), M({ color: 0x3e6a32, roughness: .9 }), x, 1.0 + k * .45, z); W.circles.push({ x, z, r: .45 }); }
  // keep the façade from being walked through except at the doors
  W.colliders.push({ x0: X - .2, x1: X + .65, z0: Z - PW / 2, z1: Z - 1.2, y1: 9 }, { x0: X - .2, x1: X + .65, z0: Z + 1.2, z1: Z + PW / 2, y1: 9 });
  W.anim.push((t) => { rev.rotation.y = t * .35; });
  return { door: new THREE.Vector3(X + 1.4, 0, Z), rev };
}

/* AROMAKER HEADQUARTERS — granite & bronze tower entrance on the east arcade (faces -x onto the boulevard) */
export function hqPortal(root, W, goldM) {
  const X = 23.6, Z = -34, PW = 10, PH = 11;
  const add = (g, m, x, y, z, ry = 0, cast = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = cast; o.receiveShadow = true; root.add(o); return o; };
  const granite = new THREE.MeshPhysicalMaterial({ color: 0x15181b, roughness: .18, clearcoat: 1, clearcoatRoughness: .08, metalness: .1 });
  const bronze = new THREE.MeshPhysicalMaterial({ color: 0x8a6a42, metalness: 1, roughness: .32 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xcfe3e0, transparent: true, opacity: .22, roughness: .02, metalness: .2, depthWrite: false });
  const warm = M({ color: 0xffe9c2, emissive: 0xffc878, emissiveIntensity: 1, roughness: .2 }); W.night.push({ mat: warm, k: 1.5 });
  const R = -PI / 2;
  // granite frontispiece with bronze fins
  add(new THREE.BoxGeometry(1.0, PH, PW), granite, X - .45, PH / 2, Z);
  for (let i = 0; i < 9; i++) { const z = Z - PW / 2 + .6 + i * (PW - 1.2) / 8; if (Math.abs(z - Z) < 2.2) continue; add(new THREE.BoxGeometry(.18, PH - .6, .08), bronze, X - 1.02, PH / 2, z); }
  add(new THREE.BoxGeometry(.3, .25, PW + .3), bronze, X - 1.0, PH - .1, Z);
  // lit lobby glimpse behind the glass (warm interior)
  const lob = T.tex(T.canvas(512, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f6e6c8'); gr.addColorStop(.7, '#e9d3a8'); gr.addColorStop(.71, '#1c1d20'); gr.addColorStop(1, '#f1ece2'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) { g.fillStyle = (i + j) % 2 ? '#1c1d20' : '#f1ece2'; g.fillRect(i * 64, 380 + j * 44, 64, 44); } g.fillStyle = '#0f2722'; g.fillRect(150, 300, 212, 80); g.fillStyle = '#c9a465'; g.fillRect(150, 296, 212, 6); g.fillStyle = '#fff4dc'; for (const x of [90, 256, 420]) { g.beginPath(); g.arc(x, 80, 26, 0, 7); g.fill(); } }));
  const lm = M({ map: lob, emissive: 0xffffff, emissiveMap: lob, emissiveIntensity: .6 }); W.night.push({ mat: lm, k: .85 });
  add(new THREE.PlaneGeometry(4.2, 4.4), lm, X - .96, 2.2, Z, R, false);
  // glass vestibule with bronze frame and revolving door
  const vx0 = X - 3.3, vx1 = X - .95, vz = 2.2;
  for (const s of [-1, 1]) { add(new THREE.PlaneGeometry(vx1 - vx0, 4.2), glass, (vx0 + vx1) / 2, 2.1, Z + s * vz, 0, false); add(new THREE.BoxGeometry(vx1 - vx0, .08, .08), bronze, (vx0 + vx1) / 2, 4.2, Z + s * vz); add(new THREE.BoxGeometry(.1, 4.2, .1), bronze, vx0, 2.1, Z + s * vz); W.colliders.push({ x0: vx0, x1: vx1, z0: Z + s * vz - .08, z1: Z + s * vz + .08, y1: 5 }); }
  add(new THREE.BoxGeometry(vx1 - vx0 + .1, .12, vz * 2 + .1), bronze, (vx0 + vx1) / 2, 4.26, Z);
  add(new THREE.PlaneGeometry(vz * 2, 4.2), glass, vx0, 2.1, Z, R, false);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(.1, 4.2, .1), bronze, vx0, 2.1, Z + s * 1.3);
  const rev = new THREE.Group(); rev.position.set(vx0 - .02, 0, Z); root.add(rev);
  for (let i = 0; i < 4; i++) { const wng = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 3).translate(.57, 1.5, 0), glass); wng.rotation.y = i * PI / 2; rev.add(wng); const f = new THREE.Mesh(new THREE.BoxGeometry(1.15, .05, .05).translate(.57, 3.02, 0), bronze); f.rotation.y = i * PI / 2; rev.add(f); }
  rev.add(new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 3.1, 10).translate(0, 1.55, 0), bronze));
  add(new THREE.CylinderGeometry(1.25, 1.25, .16, 32), bronze, vx0 - .02, 3.1, Z);
  W.anim.push((t) => { rev.rotation.y = -t * .35; });
  // blade canopy with downlights
  add(new THREE.BoxGeometry(4.2, .14, 5.4), bronze, X - 3.1, 4.55, Z);
  const dl = []; for (let x = X - 4.8; x < X - 1.4; x += 1.1) for (const dz of [-1.8, 0, 1.8]) dl.push([x, Z + dz]);
  const di = new THREE.InstancedMesh(new THREE.CircleGeometry(.07, 14).rotateX(PI / 2), warm, dl.length); const o = new THREE.Object3D(); dl.forEach(([x, z], i) => { o.position.set(x, 4.47, z); o.updateMatrix(); di.setMatrixAt(i, o.matrix); }); root.add(di);
  // gilded lettering on the granite
  const ttl = T.tex(T.canvas(2048, 300, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#e2c68b'; g.font = '500 150px "Cormorant Garamond",Georgia,serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('AROMAKER', w / 2, 120); g.font = '500 56px Georgia'; g.fillText('H E A D Q U A R T E R S   ·   A   T O W E R', w / 2, 240); }));
  const tm = M({ map: ttl, transparent: true, metalness: .85, roughness: .3, emissive: 0x6a5226, emissiveMap: ttl }); W.night.push({ mat: tm, k: 1 });
  add(new THREE.PlaneGeometry(8.4, 1.23), tm, X - .97, 6.4, Z, R, false);
  const em = T.tex(T.emblemCanvas('#e2c68b'));
  add(new THREE.PlaneGeometry(1.1, 1.36), M({ map: em, transparent: true, metalness: .8, roughness: .3, emissive: 0x6a5226, emissiveMap: em }), X - .97, 8.6, Z, R, false);
  // planters with clipped box balls + flagpoles
  for (const s of [-1, 1]) { const z = Z + s * 3.4, x = X - 1.2; add(new THREE.BoxGeometry(1, .8, 1), granite, x, .4, z); for (const [dx, dz, r] of [[0, 0, .42], [.2, .2, .28]]) add(new THREE.SphereGeometry(r, 16, 12), M({ color: 0x2f5a2a, roughness: .9 }), x + dx * 0, 1.15 + dz, z, 0); W.circles.push({ x, z, r: .7 }); }
  const fu = T.tex(unionFlag(300, 150)); const fl = M({ map: fu, side: THREE.DoubleSide, roughness: .8 });
  const fa = T.tex(T.canvas(300, 150, (g, w, h) => { g.fillStyle = '#0d241f'; g.fillRect(0, 0, w, h); T.drawEmblem(g, w / 2, 20, 110, '#e2c68b'); }));
  for (const [s, fm] of [[-1, fl], [1, M({ map: fa, side: THREE.DoubleSide, roughness: .8 })]]) { const z = Z + s * 4.6, x = X - 1.8; add(new THREE.CylinderGeometry(.04, .05, 7, 10), bronze, x, 3.5, z); add(new THREE.PlaneGeometry(1.6, .8), fm, x, 6.4, z + s * .82, PI / 2, false); W.circles.push({ x, z, r: .2 }); }
  return { door: new THREE.Vector3(vx0 - .2, 0, Z) };
}
