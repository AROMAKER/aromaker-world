import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/* AROMAKER Petits: designer-vinyl chibi people (about 2.5 heads tall).
   Glossy toy finish, big lacquered eyes, sculpted hair. Every body segment is one merged
   geometry with baked vertex colour + roughness, so a character is ~8 draw calls. */

const PI = Math.PI;
const R = .2;                     // head radius
const HIP = .36;                  // hip pivot above the sole
const HC = R * .98;               // head centre above the neck pivot
export const PETIT_H = 1.2;      // model height at scale 1 (with hair)

// one shared vinyl material: per-vertex colour, roughness and gloss, plus a soft studio rim
export const VINYL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45, metalness: 0, side: THREE.DoubleSide });
VINYL.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aRM;\nvarying vec2 vRM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = aRM;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM;')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;')
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float fr = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 2.4);
        reflectedLight.indirectDiffuse += .32 * fr * mix(diffuseColor.rgb, vec3(1., .95, .86), .5); }`);
};
VINYL.customProgramCacheKey = () => 'petit-vinyl';

const C = (h) => (h && h.isColor ? h : new THREE.Color(h));
function paint(geo, col, rough = .45, metal = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo; const n = g.attributes.position.count;
  const c = new Float32Array(n * 3), rm = new Float32Array(n * 2), cc = C(col);
  for (let i = 0; i < n; i++) { c[i * 3] = cc.r; c[i * 3 + 1] = cc.g; c[i * 3 + 2] = cc.b; rm[i * 2] = rough; rm[i * 2 + 1] = metal; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aRM', new THREE.BufferAttribute(rm, 2));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
function at(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)); geo.applyMatrix4(_m); return geo;
}
const sph = (r, w = 24, h = 18) => new THREE.SphereGeometry(r, w, h);
const cap = (r, l, s = 14) => new THREE.CapsuleGeometry(r, l, 6, s);
const lathe = (pts, seg = 36, p0 = 0, pl = Math.PI * 2) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg, p0, pl);
const merge = (a) => mergeGeometries(a.filter(Boolean));
const shade = (h, k) => C(h).clone().multiplyScalar(k);
const mix = (a, b, t) => C(a).clone().lerp(C(b), t);

// point on the head surface: yaw (around), pitch (up), pushed out by `o`
function onHead(yaw, pitch, o = 0) { const r = R + o; return new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch) * r, Math.sin(pitch) * r * .96 + HC, Math.cos(yaw) * Math.cos(pitch) * r); }
function stick(geo, yaw, pitch, o = 0, roll = 0) { // place a feature flat on the face, facing out
  const p = onHead(yaw, pitch, o); const n = p.clone().sub(new THREE.Vector3(0, HC, 0)).normalize();
  _q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); const qr = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll);
  _m.compose(p, _q.multiply(qr), _s.set(1, 1, 1)); geo.applyMatrix4(_m); return geo;
}

/* ---------------------------------------------------------------- head, face and hair */
function buildHead(L) {
  const skin = C(L.skin), parts = [];
  parts.push(paint(at(sph(R, 40, 30), 0, HC, 0, 0, 0, 0, 1.04, .97, 1), skin, .5));          // head
  parts.push(paint(at(new THREE.CylinderGeometry(.04, .046, .07, 16), 0, .015, 0), skin, .5));      // neck
  parts.push(paint(stick(at(sph(.016, 12, 10), 0, 0, 0, 0, 0, 0, 1, .8, .9), 0, -.2, -.004), shade(skin, .95), .5)); // nose
  parts.push(paint(stick(at(new THREE.TorusGeometry(.022, .0055, 6, 16, PI * .8), 0, 0, 0, 0, 0, PI * 1.1), 0, -.36, -.003), C(L.lips || '#b25a5c'), .3)); // smile
  for (const s of [-1, 1]) {
    parts.push(paint(stick(at(sph(.034, 16, 10), 0, 0, 0, 0, 0, 0, 1.2, .62, .25), s * .62, -.22, -.004), mix(skin, '#ff8f8f', .42), .6)); // blush
    parts.push(paint(stick(at(cap(.0075, .05, 6), 0, 0, 0, 0, 0, PI / 2 - s * .12), s * .38, .2, .002), C(L.brow || L.hair.color), .6)); // brow
    parts.push(paint(at(sph(.035, 12, 10), s * R * 1.0, HC - R * .06, -.01, 0, 0, 0, .5, .8, .7), skin, .5)); // ear
  }
  parts.push(...hair(L));
  if (L.hat) parts.push(...hat(L));
  return merge(parts);
}
function buildEyes(L) { // separate so they can blink
  const parts = [], ink = C(L.eye || '#1c1418');
  for (const s of [-1, 1]) {
    parts.push(paint(stick(at(sph(.04, 20, 16), 0, 0, 0, 0, 0, 0, .95, 1.25, .45), s * .33, -.05, -.006), ink, .12));
    parts.push(paint(stick(at(sph(.013, 10, 8), 0, 0, 0), s * .33 - .03, .02, .012), '#ffffff', .1));
    parts.push(paint(stick(at(sph(.006, 8, 6), 0, 0, 0), s * .33 + .025, -.09, .01), '#ffffff', .1));
    if (L.sex === 'f') for (let k = 0; k < 3; k++) parts.push(paint(stick(at(cap(.004, .018, 4), 0, 0, 0, 0, 0, s * (.9 + k * .35)), s * (.43 + k * .015), .03 + k * .03, .004), ink, .3));
  }
  const g = merge(parts); g.translate(0, -(HC - R * .05), 0); return g; // pivot at eye height for the blink
}
function hair(L) {
  const H = L.hair, col = C(H.color), out = [], rough = .42;
  const P = (g) => out.push(paint(g, col, rough));
  const c = HC; // head centre height
  // crown: a cap tipped back so the forehead shows
  P(at(new THREE.SphereGeometry(R * 1.085, 40, 24, 0, PI * 2, 0, PI * .56), 0, c, -.006, -.42, 0, 0, 1.05, 1, 1.02));
  // fringe: side-swept sculpted locks
  const fr = H.fringe ?? (L.sex === 'f' ? 'swept' : 'short');
  if (fr === 'swept') for (let i = 0; i < 6; i++) { const y = -.5 + i * .2; P(stick(at(sph(.075, 16, 12), 0, 0, 0, 0, 0, 0, 1.15, .62, .38), y * .95, .48 - Math.abs(y + .15) * .18, -.006, -.6 + i * .08)); }
  if (fr === 'blunt') for (let i = 0; i < 7; i++) { const y = -.54 + i * .18; P(stick(at(sph(.06, 14, 10), 0, 0, 0, 0, 0, 0, .9, 1.05, .4), y, .34, -.008)); }
  if (fr === 'short') { for (let i = 0; i < 5; i++) { const y = -.4 + i * .2; P(stick(at(sph(.06, 14, 10), 0, 0, 0, 0, 0, 0, 1.1, .55, .45), y, .62, -.01, .3)); } }
  if (fr === 'quiff') P(at(sph(.11, 20, 14), .02, c + R * .82, R * .42, -.5, 0, -.15, 1.2, .7, .9));
  const st = H.style;
  if (st === 'long' || st === 'wave') {
    P(at(cap(.13, .2, 16), 0, c - R * .62, -R * .52, .12, 0, 0, 1.35, 1, .55));              // back fall
    for (const s of [-1, 1]) P(at(cap(.045, .2, 10), s * R * .86, c - R * .55, R * .12, .05, 0, s * .1, 1, 1, .8)); // framing locks
    if (st === 'wave') for (let i = 0; i < 5; i++) P(at(sph(.06, 12, 10), (i - 2) * .06, c - R * 1.25 - (i % 2) * .02, -R * .5, 0, 0, 0, 1, .8, .7));
  }
  if (st === 'bob') P(at(lathe([[R * .3, R * .5], [R * .98, .06], [R * 1.12, 0], [R * 1.2, -R * .55], [R * 1.12, -R * .8]], 40, .95, PI * 2 - 1.9), 0, c, -.01, 0, 0, 0, 1.04, 1, 1.0));
  if (st === 'bun') { P(at(sph(.085, 20, 16), 0, c + R * .78, -R * .62)); P(at(new THREE.TorusGeometry(.07, .014, 8, 24), 0, c + R * .66, -R * .5, -.9)); }
  if (st === 'pony') { P(at(sph(.05, 12, 10), 0, c + R * .35, -R * 1.02)); P(at(cap(.055, .2, 12), 0, c - R * .25, -R * 1.18, .35, 0, 0, 1, 1, .85)); P(at(sph(.05, 12, 10), 0, c - R * .95, -R * 1.02)); }
  if (st === 'curly') for (let i = 0; i < 26; i++) { const a = i / 26 * PI * 2, k = i % 3; P(at(sph(.052, 12, 10), Math.sin(a) * R * (.9 + k * .05), c + R * (.35 + .35 * Math.cos(a * 2) * .3 + k * .12), Math.cos(a) * R * .9 - .02)); }
  if (st === 'short' || st === 'crop') for (const s of [-1, 1]) P(at(cap(.02, .04, 6), s * R * .95, c - R * .2, R * .2, 0, 0, s * .1)); // sideburns
  return out;
}
function hat(L) {
  const col = C(L.hat), out = [], c = HC;
  out.push(paint(at(new THREE.CylinderGeometry(R * .95, R * 1.0, R * .5, 32), 0, c + R * .95, -.01, -.12), col, .5));
  out.push(paint(at(new THREE.CylinderGeometry(R * 1.55, R * 1.55, .012, 40), 0, c + R * .74, -.01, -.12), col, .5));
  out.push(paint(at(new THREE.CylinderGeometry(R * .97, R * .97, .03, 32), 0, c + R * .8, -.01, -.12), C(L.hatBand || '#c9a45c'), .3, .8));
  return out;
}

/* ---------------------------------------------------------------- body and clothes */
const TORSO = [[.002, .345], [.05, .343], [.1, .332], [.126, .305], [.132, .25], [.12, .17], [.104, .11], [.112, .05], [.12, 0], [.118, -.03], [.06, -.045]];
function buildTorso(L) {
  const O = L.outfit, out = [], top = C(O.top), acc = C(O.accent || '#c9a45c');
  const body = (prof, col, r = .55, sx = 1, sz = .8) => out.push(paint(at(lathe(prof), 0, 0, 0, 0, 0, 0, sx, 1, sz), col, r));
  if (O.type === 'gown') {
    body(TORSO.filter((p) => p[1] > .2), C(L.skin), .5);                        // shoulders
    body([[.128, .25], [.13, .22], [.12, .17], [.105, .11], [.11, .05], [.12, 0], [.06, -.04]], top, O.gloss ?? .25);
  } else body(TORSO, top, O.rough ?? .55);
  if (O.type === 'suit' || O.type === 'coat') {
    // lapels, a shirt and tie (suit) or a double row of buttons (coat)
    for (const s of [-1, 1]) out.push(paint(at(new THREE.BoxGeometry(.05, .14, .012), s * .042, .27, .093, -.18, s * .1, s * -.38), shade(top, .82), .5));
    if (O.type === 'suit') {
      out.push(paint(at(new THREE.ConeGeometry(.045, .12, 3, 1), 0, .3, .094, PI, 0, 0, 1, 1, .2), C(O.shirt || '#f4f1ea'), .5));
      out.push(paint(at(new THREE.BoxGeometry(.018, .09, .01), 0, .25, .101, -.12), C(O.tie || '#5c2a32'), .4));
      for (let i = 0; i < 2; i++) out.push(paint(at(sph(.009, 8, 6), 0, .17 - i * .045, .1), acc, .3, .8));
    } else for (const s of [-1, 1]) for (let i = 0; i < 3; i++) out.push(paint(at(sph(.01, 8, 6), s * .04, .22 - i * .055, .099 - i * .002), acc, .3, .8));
  }
  if (O.type === 'knit') out.push(paint(at(new THREE.TorusGeometry(.05, .016, 10, 24), 0, .345, 0, PI / 2), shade(top, .9), .7)); // rolled collar
  if (O.belt) out.push(paint(at(new THREE.TorusGeometry(.109, .012, 8, 36), 0, .1, 0, PI / 2, 0, 0, 1, 1, .82), C(O.belt), .35, O.belt === '#c9a45c' ? .8 : 0));
  // skirts: dress, gown, coat
  const sk = (to, r1, r2, col, rough = .55) => out.push(paint(at(lathe([[.104, .11], [r1, .03], [(r1 + r2) / 2 + .01, to * .5], [r2, to], [r2 - .006, to - .012], [.02, to - .01]]), 0, 0, 0, 0, 0, 0, 1, 1, .86), col, rough));
  if (O.type === 'dress') sk(-(O.len ?? .17), .13, .17, C(O.bottom || O.top), O.rough ?? .5);
  if (O.type === 'gown') sk(-.34, .13, .27, top, O.gloss ?? .25);
  if (O.type === 'coat') sk(-(O.len ?? .18), .128, .158, top, O.rough ?? .6);
  if (O.type === 'skirt') sk(-(O.len ?? .16), .125, .15, C(O.bottom), .55);
  if (O.skirtBelow) sk(-.16, .124, .142, C(O.skirtBelow), .55);
  if (O.scarf) out.push(paint(at(new THREE.TorusGeometry(.058, .022, 10, 24), 0, .35, .005, PI / 2 - .2), C(O.scarf), .6));
  return merge(out);
}
function buildArm(L, s) {
  const O = L.outfit, sleeve = O.type === 'gown' ? C(L.skin) : C(O.sleeve || O.top), out = [];
  out.push(paint(at(cap(.042, .17, 12), 0, -.11, 0), sleeve, O.type === 'gown' ? .5 : (O.rough ?? .55)));
  if (O.type === 'suit' || O.type === 'coat') out.push(paint(at(new THREE.CylinderGeometry(.044, .044, .02, 14), 0, -.2, 0), O.type === 'suit' ? C(O.shirt || '#f4f1ea') : shade(sleeve, .85), .5));
  out.push(paint(at(sph(.046, 16, 12), 0, -.245, .004, 0, 0, 0, .95, 1.05, .85), C(L.skin), .5));
  if (L.bag && s > 0) out.push(...bag(L));
  return merge(out);
}
function bag(L) {
  const col = C(L.bag), out = [];
  if (L.bagType === 'shopper') { // an AROMAKER shopping bag
    out.push(paint(at(new THREE.BoxGeometry(.13, .15, .05), 0, -.37, .0), C('#141316'), .5));
    out.push(paint(at(new THREE.BoxGeometry(.06, .01, .052), 0, -.35, .0), C('#c9a45c'), .3, .8));
    out.push(paint(at(new THREE.TorusGeometry(.03, .004, 6, 16, PI), 0, -.29, 0), C('#141316'), .4));
  } else {
    out.push(paint(at(new RoundedBoxGeometry(.12, .085, .05, 3, .018), 0, -.33, .02), col, .35));
    out.push(paint(at(new THREE.TorusGeometry(.036, .006, 6, 18, PI), 0, -.285, .02), shade(col, .8), .35));
    out.push(paint(at(new THREE.BoxGeometry(.02, .014, .006), 0, -.31, .047), C('#c9a45c'), .25, .9));
  }
  return out;
}
function buildLeg(L) {
  const O = L.outfit, out = [];
  const bare = ['dress', 'gown', 'skirt'].includes(O.type) || !!O.skirtBelow;
  const legCol = bare ? C(O.tights || L.skin) : C(O.legs || O.bottom || '#222');
  if (O.type !== 'gown') out.push(paint(at(cap(.05, .22, 12), 0, -.16, 0), legCol, bare && !O.tights ? .5 : .6));
  if (!bare) out.push(paint(at(new THREE.CylinderGeometry(.056, .06, .05, 14), 0, -.27, 0), legCol, .6)); // trouser hem
  const sh = C(O.shoes || '#121114');
  if (L.sex === 'f' && O.heels !== false) {
    out.push(paint(at(sph(.05, 16, 12), 0, -.318, .03, 0, 0, 0, .9, .55, 1.5), sh, .25));
    out.push(paint(at(new THREE.CylinderGeometry(.008, .006, .05, 8), 0, -.335, -.03), sh, .25));
  } else out.push(paint(at(sph(.058, 16, 12), 0, -.33, .028, 0, 0, 0, 1, .62, 1.55), sh, .3));
  return merge(out);
}

/* ---------------------------------------------------------------- the person */
let SHADOW = null;
function shadowTex() {
  if (SHADOW) return SHADOW; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(.6, 'rgba(0,0,0,.25)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return (SHADOW = new THREE.CanvasTexture(c));
}

export function makePetit(look) {
  const root = new THREE.Group(), model = new THREE.Group(); root.add(model);
  const hips = new THREE.Group(); hips.position.y = HIP; model.add(hips);
  const torso = new THREE.Group(); hips.add(torso);
  const head = new THREE.Group(); head.position.y = .325; torso.add(head);
  const eyes = new THREE.Mesh(undefined, VINYL); head.add(eyes); eyes.position.y = HC - R * .05;
  const arms = [new THREE.Group(), new THREE.Group()], legs = [new THREE.Group(), new THREE.Group()];
  arms[0].position.set(-.138, .3, 0); arms[1].position.set(.138, .3, 0); torso.add(arms[0], arms[1]);
  legs[0].position.set(-.064, 0, 0); legs[1].position.set(.064, 0, 0); hips.add(legs[0], legs[1]);
  const meshes = {};
  const mk = (k, parent) => { const m = new THREE.Mesh(undefined, VINYL); m.castShadow = false; m.frustumCulled = true; parent.add(m); meshes[k] = m; return m; };
  mk('torso', torso); mk('head', head); mk('armL', arms[0]); mk('armR', arms[1]); mk('legL', legs[0]); mk('legR', legs[1]); meshes.eyes = eyes; eyes.castShadow = false;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(.62, .62).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false })); shadow.position.y = .012; shadow.renderOrder = 1; root.add(shadow);
  const P = { root, model, hips, torso, head, eyes, arms, legs, meshes, look: null, ph: Math.random() * 6, t: Math.random() * 10, blink: 2 + Math.random() * 3, w: { walk: 0, run: 0 }, gesture: null, gt: 0, sit: false, typing: false };
  P.setOutfit = (L) => {
    for (const k in meshes) if (meshes[k].geometry) meshes[k].geometry.dispose();
    meshes.torso.geometry = buildTorso(L); meshes.head.geometry = buildHead(L); eyes.geometry = buildEyes(L);
    meshes.armL.geometry = buildArm(L, -1); meshes.armR.geometry = buildArm(L, 1); meshes.legL.geometry = buildLeg(L); meshes.legR.geometry = buildLeg(L);
    root.scale.setScalar((L.height || 1.3) / PETIT_H); P.L = L;
  };
  P.play = (name) => { P.gesture = name; P.gt = 0; };
  P.setSit = (on, typing) => { P.sit = !!on; P.typing = !!typing; };
  P.update = (dt, speed = 0) => {
    const sc = root.scale.y || 1, v = speed / sc; P.t += dt;
    const tw = v < .05 ? 0 : Math.min(1, v / .6), tr = Math.max(0, Math.min(1, (v - 2.2) / 1.2));
    P.w.walk += (tw - P.w.walk) * Math.min(1, dt * 8); P.w.run += (tr - P.w.run) * Math.min(1, dt * 6);
    const wk = P.w.walk, rn = P.w.run;
    P.ph += dt * (v > .05 ? 4.2 + v * 2.6 : 0);
    const s = Math.sin(P.ph), c = Math.cos(P.ph);
    const amp = .55 + rn * .35;
    // legs and arms in opposition, a toy-like bounce, the body swaying over the standing foot
    legs[0].rotation.x = s * amp * wk; legs[1].rotation.x = -s * amp * wk;
    arms[0].rotation.x = -s * (.5 + rn * .5) * wk; arms[1].rotation.x = s * (.5 + rn * .5) * wk;
    arms[0].rotation.z = -.1 - .04 * wk; arms[1].rotation.z = .1 + .04 * wk;
    hips.position.y = HIP + Math.abs(c) * (.022 + rn * .03) * wk;
    torso.rotation.z = s * .05 * wk; torso.rotation.y = s * .08 * wk; torso.rotation.x = rn * .18;
    // idle life: breathing, a curious head, blinking
    const idle = 1 - wk;
    torso.scale.y = 1 + Math.sin(P.t * 2.1) * .012 * idle;
    head.rotation.z = Math.sin(P.t * .7) * .06 * idle - s * .04 * wk; head.rotation.y = Math.sin(P.t * .37) * .25 * idle; head.rotation.x = -rn * .12;
    if ((P.blink -= dt) < 0) { P.blink = 2.5 + Math.random() * 3.5; P.blinkT = .13; }
    eyes.scale.y = P.blinkT > 0 ? Math.max(.08, Math.abs(P.blinkT - .065) / .065) : 1; if (P.blinkT > 0) P.blinkT -= dt;
    // gestures
    if (P.gesture) {
      P.gt += dt; const g = P.gt;
      if (P.gesture === 'agree') { head.rotation.x = Math.sin(g * 14) * .22 * Math.max(0, 1 - g / .9); if (g > .9) P.gesture = null; }
      else if (P.gesture === 'wave') { const k = Math.min(1, g * 5) * Math.max(0, Math.min(1, (1.6 - g) * 4)); arms[1].rotation.z = .1 + 2.6 * k; arms[1].rotation.x = 0; arms[1].rotation.y = Math.sin(g * 12) * .35 * k; head.rotation.z = .12 * k; if (g > 1.6) { P.gesture = null; arms[1].rotation.y = 0; } }
      else if (P.gesture === 'hop') { hips.position.y += Math.max(0, Math.sin(Math.min(1, g / .45) * PI)) * .12; arms[0].rotation.z = -.1 - 1.2 * Math.sin(Math.min(1, g / .45) * PI); arms[1].rotation.z = -arms[0].rotation.z; if (g > .45) P.gesture = null; }
      else if (P.gesture === 'pose') { const k = Math.min(1, g * 4) * Math.max(0, Math.min(1, (1.8 - g) * 4)); arms[1].rotation.z = .1 + .3 * k; arms[1].rotation.x = -.6 * k; arms[0].rotation.z = -.1 - .9 * k; arms[0].rotation.x = -.4 * k; torso.rotation.z = .1 * k; head.rotation.z = -.18 * k; legs[1].rotation.x = -.25 * k; if (g > 1.8) P.gesture = null; }
      else P.gesture = null;
    }
    if (P.sit) { // seated at a desk: thighs forward, hands working
      legs[0].rotation.x = legs[1].rotation.x = -1.45; hips.position.y = HIP + .07; torso.rotation.x = .06;
      if (P.typing) { arms[0].rotation.x = arms[1].rotation.x = -1.1 + Math.sin(P.t * 12) * .05; arms[0].rotation.z = -.25; arms[1].rotation.z = .25; }
    }
  };
  P.setOutfit(look);
  return P;
}
