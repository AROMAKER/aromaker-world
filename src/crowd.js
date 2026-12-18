import * as THREE from 'three';
import PEOPLE from './people.json';
// realistic pedestrians cut from the concept painting: front/back cards
export const RTYPES = { R_navy: ['navyman', 'photog'], R_beige: ['beigesuit', 'whiteshirtB'], R_black: ['blackdress', 'blackdress'], R_gown: ['gown', 'gown'], R_trench: ['trench', 'trench'], R_grey: ['greycoat', 'greycoat'], R_floral: ['floralB', 'floralB'] };
const frameFor = (A) => A < 22.5 ? 0 : A < 67.5 ? 1 : A < 112.5 ? 2 : A < 157.5 ? 4 : 3;

/* Direction-aware billboard characters built from the mascot turnaround sheet.
   Atlas frames: 0 front · 1 three-quarter front · 2 side · 3 back · 4 three-quarter back.
   Frames 1, 2, 4 face screen-right in the source art; the mirror flag gives the left-facing views. */
const H = 1.68, ASPECT = 252.8 / 640;
const W = H * ASPECT;
const planeG = new THREE.PlaneGeometry(W, H).translate(0, H / 2, 0);

// per-frame bone rig (cell uv, y up) baked from the turnaround sheet: hip + knee pivots for the front/back leg layers
import RIG from './rig.json';
const RIGU = []; for (const r of RIG) { RIGU.push(new THREE.Vector4(r.hipA[0], r.hipA[1], r.kneeA[0], r.kneeA[1]), new THREE.Vector4(r.hipB[0], r.hipB[1], r.kneeB[0], r.kneeB[1]), new THREE.Vector4(r.mode, r.amp, 0, 0)); for (const a of r.arms2) { if (a) RIGU.push(new THREE.Vector4(a.sh[0], a.sh[1], a.el[0], a.el[1]), new THREE.Vector4(a.grip[0], a.grip[1], a.top, 1)); else RIGU.push(new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)); } }
const shadowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 2, 32, 32, 30); r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; })();

const PGL = `
varying vec4 vV;
vec3 rgb2hsv(vec3 c){ vec4 K = vec4(0., -1./3., 2./3., -1.); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g)); vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y); float e = 1.0e-10; return vec3(abs(q.z + (q.w - q.y) / (6. * d + e)), d / (q.x + e), q.x); }
vec3 hsv2rgb(vec3 c){ vec3 p = abs(fract(c.xxx + vec3(1., 2./3., 1./3.)) * 6. - 3.); return c.z * mix(vec3(1.), clamp(p - 1., 0., 1.), c.y); }
// per-person look: vV.x skin depth (0 = as painted, 1 = deep), vV.y outfit hue shift, vV.z outfit recolor amount, vV.w outfit value
vec3 restyle(vec3 c, float y, float yTop){
  vec3 h = rgb2hsv(c);
  float skin = smoothstep(.005, .03, h.x) * (1. - smoothstep(.105, .13, h.x)) * smoothstep(.12, .22, h.y) * (1. - smoothstep(.6, .72, h.y)) * smoothstep(.28, .42, h.z);
  vec3 deep = c * mix(vec3(1.), vec3(.6, .45, .35), vV.x);
  deep = mix(deep, deep * vec3(1.04, 1., .96), vV.x * .5);
  vec3 o = mix(c, deep, skin);
  // garments only: skip warm hair/skin hues and the head region so hair keeps its natural colour
  float warm = smoothstep(-.01, .015, h.x) * (1. - smoothstep(.13, .16, h.x));
  float cloth = (1. - skin) * (1. - warm) * smoothstep(.16, .3, h.y) * smoothstep(.06, .16, h.z) * (1. - smoothstep(yTop - .06, yTop, y));
  vec3 hc = vec3(fract(h.x + vV.y), min(1., h.y * 1.05), clamp(h.z * vV.w, 0., 1.));
  return mix(o, hsv2rgb(hc), cloth * vV.z);
}`;
// varied looks: skin depth, outfit palette shift, body build
const SKINS = [0, 0, 0, .3, .5, .72, .9];
function look(real) {
  const r = Math.random(), recol = Math.random() < (real ? .55 : .7);
  return { v: [SKINS[(Math.random() * SKINS.length) | 0], Math.random(), recol ? .85 + Math.random() * .15 : 0, .78 + Math.random() * .4], wx: .9 + Math.random() * .2, hy: real ? .93 + Math.random() * .12 : .96 + Math.random() * .08 };
}

const NEUT = { v: [0, 0, 0, 1], wx: 1, hy: 1 };
export class Crowd {
  constructor(scene, textures, cap = 64) {
    this.scene = scene; this.groups = {}; this.handles = []; this.cap = cap;
    for (const [name, tex] of Object.entries(textures)) {
      if (name === 'people') continue;
      const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: .02, alphaToCoverage: true, side: THREE.DoubleSide });
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uRig = { value: RIGU };
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aF;\nattribute vec2 aW;\nattribute vec4 aV;\nvarying vec4 vV;\nvarying float vSit;\nvarying vec2 vL;\nvarying float vFr;\nvarying vec2 vW;')
          .replace('#include <uv_vertex>', '#include <uv_vertex>\nvL = vec2(mix(uv.x, 1.0 - uv.x, aF.y), uv.y); vFr = aF.x; vW = aW; vSit = aF.z; vV = aV;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>
varying vec4 vV;
vec3 rgb2hsv(vec3 c){ vec4 K = vec4(0., -1./3., 2./3., -1.); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g)); vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y); float e = 1.0e-10; return vec3(abs(q.z + (q.w - q.y) / (6. * d + e)), d / (q.x + e), q.x); }
vec3 hsv2rgb(vec3 c){ vec3 p = abs(fract(c.xxx + vec3(1., 2./3., 1./3.)) * 6. - 3.); return c.z * mix(vec3(1.), clamp(p - 1., 0., 1.), c.y); }
// per-person look: vV.x skin depth (0 = as painted, 1 = deep), vV.y outfit hue shift, vV.z outfit recolor amount, vV.w outfit value
vec3 restyle(vec3 c, float y, float yTop){
  vec3 h = rgb2hsv(c);
  float skin = smoothstep(.005, .03, h.x) * (1. - smoothstep(.105, .13, h.x)) * smoothstep(.12, .22, h.y) * (1. - smoothstep(.6, .72, h.y)) * smoothstep(.28, .42, h.z);
  vec3 deep = c * mix(vec3(1.), vec3(.6, .45, .35), vV.x);
  deep = mix(deep, deep * vec3(1.04, 1., .96), vV.x * .5);
  vec3 o = mix(c, deep, skin);
  // garments only: skip warm hair/skin hues and the head region so hair keeps its natural colour
  float warm = smoothstep(-.01, .015, h.x) * (1. - smoothstep(.13, .16, h.x));
  float cloth = (1. - skin) * (1. - warm) * smoothstep(.16, .3, h.y) * smoothstep(.06, .16, h.z) * (1. - smoothstep(yTop - .06, yTop, y));
  vec3 hc = vec3(fract(h.x + vV.y), min(1., h.y * 1.05), clamp(h.z * vV.w, 0., 1.));
  return mix(o, hsv2rgb(hc), cloth * vV.z);
}
uniform vec4 uRig[35];
varying vec2 vL; varying float vFr; varying vec2 vW; varying float vSit;
const float AS = .40125; // cell width / height, rotations happen in square space
vec2 rotI(vec2 p, vec2 c, float a){ vec2 d = (p - c) * vec2(AS, 1.0); float co = cos(a), si = sin(a); d = vec2(co*d.x + si*d.y, -si*d.x + co*d.y); return c + d / vec2(AS, 1.0); }
vec4 bodyS(vec2 l){ if (l.x < .002 || l.x > .998 || l.y < 0.0 || l.y > 1.0) return vec4(0.); return texture2D(map, vec2((vFr + l.x) / 5.0, (928.0 + 640.0 * l.y) / 1568.0)); }
vec4 legS(vec2 l, float layer){ if (l.x < .002 || l.x > .998 || l.y < .002 || l.y > .485) return vec4(0.); return texture2D(map, vec2((vFr + l.x) / 5.0, ((1.0 - layer) * 320.0 + 288.0 + 640.0 * l.y) / 1568.0)); }
vec4 armS(vec2 l){ if (l.x < .002 || l.x > .998 || l.y < .302 || l.y > .748) return vec4(0.); return texture2D(map, vec2((vFr + l.x) / 5.0, (640.0 * l.y - 192.0) / 1568.0)); }
// rigid two-bone arm: upper arm about the shoulder, forearm about the elbow, a carried bag swings about the grip
vec4 arm(vec2 P, vec4 A, vec4 B, float id, float al, float be, float fwd, float pend, float side){
  if (B.w < .5) return vec4(0.);
  vec2 sh = A.xy, el = A.zw; vec4 c;
  vec2 q1 = P;
  if (side < .5) { q1.y = sh.y + (P.y - sh.y) / (1.0 - .07 * fwd); }
  q1 = rotI(q1, sh, al);
  if (q1.y > el.y - .012) { c = armS(q1); if (c.a > .5 && (q1.x < .5) == (id < .5)) return c; }
  vec2 q2 = rotI(q1, el, be);
  if (side < .5) { q2.y = el.y + (q2.y - el.y) / (1.0 - .24 * fwd); q2.x += (el.x - .5) * .06 * fwd; }
  if (B.y > 0.0 && q2.y < B.y) q2 = rotI(q2, B.xy, pend);
  if (q2.y < el.y + .03) { c = armS(q2); if (c.a > .5 && (q2.x < .5) == (id < .5)) return c; }
  return vec4(0.);
}
// one leg: thigh rotates about the hip, shin about the knee (side views); in front/back views the swing reads as foreshortening + lift
vec4 leg(vec2 P, vec4 J, float layer, float th, float kn, float lift, float side){
  float fwd = th / .42;
  vec2 hip = J.xy, knee = J.zw; vec4 c;
  if (P.y > hip.y - .026) return vec4(0.);
  if (vSit > .5 && side < .5) { // seated, seen from front/back: thighs point at the camera (foreshortened), shins hang down
    float kp = hip.y - (hip.y - knee.y) * .28;
    if (P.y > kp) { vec2 q = vec2(P.x, hip.y + (P.y - hip.y) / .28); c = legS(q, layer); if (c.a > .5) return c; }
    else { vec2 q = vec2(P.x, P.y + (hip.y - knee.y) * .72); if (q.y < knee.y + .03) { c = legS(q, layer); if (c.a > .5) return c; } }
    return vec4(0.);
  }
  if (side > .5) {
    vec2 q1 = rotI(P, hip, th);
    if (q1.y > knee.y - .012) { c = legS(q1, layer); if (c.a > .5) return c; }
    vec2 q2 = rotI(q1, knee, kn);
    if (q2.y < knee.y + .03) { c = legS(q2, layer); if (c.a > .5) return c; }
    return vec4(0.);
  }
  // front/back: swing knee drives forward (foreshortened shin), foot lifts and tracks toward the midline (heel catwalk),
  // the foot that is ahead sits a touch lower on screen (ground perspective), the swing-side hip drops slightly
  vec2 P0 = P; float below = clamp((hip.y - P.y) / max(hip.y - .02, .01), 0.0, 1.0);
  P0.x -= sign(.5 - hip.x) * .016 * lift * below * below;
  vec2 q1 = P0; q1.y = hip.y + (P0.y - hip.y) / (1.0 - .07 * lift); q1.x += (hip.x - .5) * .05 * lift;
  if (q1.y > knee.y - .012) { c = legS(q1, layer); if (c.a > .5) return c; }
  vec2 q2 = q1; q2.y = knee.y + (q1.y - knee.y) / (1.0 - .3 * lift);
  if (q2.y < knee.y + .03) { c = legS(q2, layer); if (c.a > .5) return c; }
  return vec4(0.);
}`)
          .replace('#include <map_fragment>', `
  int fi = int(vFr + .5);
  vec4 JA = uRig[fi*7], JB = uRig[fi*7+1], M = uRig[fi*7+2];
  // vW.x = sin(phase); sign of vW.y = sign(cos(phase)), |vW.y| = stride strength
  float w = vW.x, k = abs(vW.y), cw = sqrt(max(0.0, 1.0 - w*w)) * (vW.y < 0.0 ? -1.0 : 1.0);
  float side = M.x, amp = M.y * k;
  float thA = .42 * amp * w, thB = -.42 * amp * w;
  bool sit = vSit > .5;
  float knA = -(.08 * k + .95 * amp * pow(max(0.0, cw), 1.4));
  float knB = -(.08 * k + .95 * amp * pow(max(0.0, -cw), 1.4));
  float lA = k * pow(max(0.0, cw), 1.4), lB = k * pow(max(0.0, -cw), 1.4);
  vec2 P = vL;
  // weight shift: pelvis drifts over the stance leg in front/back views, shoulders counter-rotate
  if (side < .5) P.x -= w * .012 * k * (1.0 - smoothstep(JA.y, JA.y + .2, P.y));
  vec2 Pb = rotI(P, vec2(.5, JA.y), -.02 * k * w * smoothstep(JA.y, JA.y + .25, P.y));
  vec4 col = bodyS(Pb);
  if (sit) { thA = 1.45; thB = 1.32; knA = -1.45; knB = -1.32; lA = 0.0; lB = 0.0; }
  // arms swing opposite to the leg on the same side; the elbow flexes as the arm comes forward; a carried bag lags like a pendulum
  vec4 A0 = uRig[fi*7+3], B0 = uRig[fi*7+4], A1 = uRig[fi*7+5], B1 = uRig[fi*7+6];
  float pend = .22 * k * (w * .76 - cw * .64);
  float al0, al1, be0, be1, f0 = 0.0, f1 = 0.0;
  if (side > .5) { al0 = al1 = -.36 * amp * w; be0 = be1 = .06 * k + .22 * amp * max(0.0, -w); }
  else { f0 = k * max(0.0, -w); f1 = k * max(0.0, w); al0 = -.05 * k * w; al1 = -.05 * k * w; be0 = .1 * f0 * sign(A0.x - .5); be1 = -.1 * f1; }
  vec4 ar = arm(Pb, A0, B0, 0.0, al0, be0, f0, pend, side);
  if (ar.a < .5) ar = arm(Pb, A1, B1, 1.0, al1, be1, f1, pend, side);
  if (ar.a > .5) {
    bool hairOver = col.a > .5 && ((B0.w > .5 && Pb.x < .5 && Pb.y > B0.z - .004) || (B1.w > .5 && Pb.x >= .5 && Pb.y > B1.z - .004));
    if (!hairOver) col = ar;
  }
  if (col.a < .5) {
    vec4 a = leg(P, JA, 0.0, thA, knA, lA, side);
    if (a.a > .5) col = a;
    else { vec4 b = leg(P, JB, 1.0, thB, knB, lB, side); if (b.a > .5) col = vec4(b.rgb * (side > .5 ? .86 : 1.0), b.a); }
  }
  col.rgb = restyle(col.rgb, vL.y, .6);
  col.rgb *= mix(.86, 1.0, smoothstep(.55, .95, col.a));
  col.a = clamp((col.a - .5) / max(fwidth(col.a) * 1.25, .03) + .5, 0.0, 1.0);
  col.rgb *= mix(.8, 1.0, smoothstep(.0, .2, vL.y)) * mix(1.0, 1.04, smoothstep(.6, .95, vL.y));
  diffuseColor *= col;`);
      };
      const im = new THREE.InstancedMesh(planeG, mat, cap);
      const aF = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); aF.setUsage(THREE.DynamicDrawUsage);
      const aW = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); aW.setUsage(THREE.DynamicDrawUsage);
      const aV = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); aV.setUsage(THREE.DynamicDrawUsage);
      im.geometry = planeG.clone(); im.geometry.setAttribute('aF', aF); im.geometry.setAttribute('aW', aW); im.geometry.setAttribute('aV', aV);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.count = 0;
      for (let i = 0; i < cap; i++) im.setColorAt(i, new THREE.Color(1, 1, 1));
      scene.add(im); this.groups[name] = { im, aF, aW, aV, list: [] };
    }
    // blob shadows + carried shopping bags
    this.shadow = new THREE.InstancedMesh(new THREE.PlaneGeometry(.9, .55).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }), cap * 8);
    this.shadow.frustumCulled = false; this.shadow.renderOrder = 1; scene.add(this.shadow);
    const bagG = new THREE.BoxGeometry(.24, .28, .09).translate(0, -.14, 0);
    this.bags = new THREE.InstancedMesh(bagG, new THREE.MeshStandardMaterial({ roughness: .6 }), cap * 8);
    for (let i = 0; i < cap * 8; i++) this.bags.setColorAt(i, new THREE.Color(1, 1, 1));
    this.bags.frustumCulled = false; this.bags.castShadow = true; scene.add(this.bags);
    this.tmp = new THREE.Object3D(); this.col = new THREE.Color(); this.level = 1; this.t = 0;
    if (textures.people) {
      const cap2 = cap, mat = new THREE.MeshBasicMaterial({ map: textures.people, alphaTest: .3, alphaToCoverage: true, side: THREE.DoubleSide });
      mat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aR;\nattribute vec3 aW;\nattribute vec4 aV;\nvarying vec4 vV;\nvarying vec4 vR; varying vec3 vW; varying vec2 vQ;')
          .replace('#include <uv_vertex>', '#include <uv_vertex>\nvR = aR; vW = aW; vQ = uv; vV = aV;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nvarying vec4 vR; varying vec3 vW; varying vec2 vQ;' + PGL)
          .replace('#include <map_fragment>', `
  vec2 q = vQ; if (vW.z > .5) q.x = 1.0 - q.x;
  float w = vW.x, k = vW.y;
  // gentle stride: lower body sways and the two halves of the legs swing in opposition
  float low = 1.0 - smoothstep(.12, .5, q.y), foot = 1.0 - smoothstep(0.0, .3, q.y);
  q.x -= w * .018 * k * low;
  float hs = q.x < .5 ? 1.0 : -1.0;
  // each leg half lifts in turn: the shin foreshortens toward the knee and the foot rises (alternating steps)
  float lift = max(0.0, w * hs) * k, kn = .27;
  float side = smoothstep(.5 - .08, .5 + .08, q.x); side = hs > 0.0 ? 1.0 - side : side;
  if (q.y < kn) q.y = kn + (q.y - kn) / (1.0 - .22 * lift * side);
  q.y += .012 * lift * side * foot;
  q.x -= sin(q.y * 12.0 + w * 2.0) * .004 * k * low;
  q = clamp(q, .002, .998);
  vec4 col = texture2D(map, vec2(mix(vR.x, vR.z, q.x), mix(vR.y, vR.w, q.y)));
  col.rgb = restyle(col.rgb, vQ.y, .84);
  col.rgb *= mix(.82, 1.0, smoothstep(.0, .14, vQ.y));
  diffuseColor *= col;`);
      };
      const g = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0);
      const aR = new THREE.InstancedBufferAttribute(new Float32Array(cap2 * 4), 4); aR.setUsage(THREE.DynamicDrawUsage);
      const aW = new THREE.InstancedBufferAttribute(new Float32Array(cap2 * 3), 3); aW.setUsage(THREE.DynamicDrawUsage);
      const aV = new THREE.InstancedBufferAttribute(new Float32Array(cap2 * 4), 4); aV.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aR', aR); g.setAttribute('aW', aW); g.setAttribute('aV', aV);
      const im = new THREE.InstancedMesh(g, mat, cap2); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.count = 0;
      for (let i = 0; i < cap2; i++) im.setColorAt(i, new THREE.Color(1, 1, 1));
      scene.add(im); this.people = { im, aR, aW, aV, list: [] };
    }
  }
  meshes() { const a = Object.values(this.groups).map(g => g.im); if (this.people) a.push(this.people.im); a.push(this.shadow); return a; }
  add(variant, x = 0, z = 0) {
    if (RTYPES[variant] && this.people) { const h = { variant, real: true, pos: new THREE.Vector3(x, 0, z), face: 0, speed: 0, ph: Math.random() * 6, visible: true, lower: 0, bag: null, frame: -1, scale: .97 + Math.random() * .06, tint: 1, mir: Math.random() < .5 ? 1 : 0, lk: look(true) }; this.people.list.push(h); this.handles.push(h); return h; }
    const g = this.groups[variant] || this.groups.mascot;
    const h = { variant, pos: new THREE.Vector3(x, 0, z), face: 0, speed: 0, ph: Math.random() * 6, visible: true, lower: 0, bag: null, frame: -1, scale: 1, tint: 1, lk: look(false) };
    g.list.push(h); this.handles.push(h); return h;
  }
  setVariant(h, v) { if (h.real) return; const a = this.groups[h.variant].list; a.splice(a.indexOf(h), 1); h.variant = v; this.groups[v].list.push(h); }
  update(cam, dt) {
    this.t += dt; const T0 = this.t;
    const t = this.tmp, q = new THREE.Quaternion(), qz = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
    let si = 0, bi = 0;
    for (const g of Object.values(this.groups)) {
      let n = 0;
      for (const h of g.list) {
        if (!h.visible || h._3d || h._hide) continue;
        const tx = cam.position.x - h.pos.x, tz = cam.position.z - h.pos.z, tl = Math.hypot(tx, tz) || 1, ux = tx / tl, uz = tz / tl;
        const fx = Math.sin(h.face), fz = Math.cos(h.face);
        const dot = fx * ux + fz * uz, side = fx * uz - fz * ux;
        let a = Math.atan2(side, dot), fr, mir = 0;
        const A = Math.abs(a) * 180 / Math.PI;
        if (h.frame >= 0) { fr = h.frame; }
        else { fr = frameFor(A); if (h._fr !== undefined && fr !== h._fr && frameFor(Math.max(0, A - 7)) !== frameFor(Math.min(180, A + 7)) && (h._mir === (a < 0 ? 1 : 0) || h._fr === 0 || h._fr === 3)) fr = h._fr; if (a < 0 && fr !== 0 && fr !== 3) mir = 1; h._fr = fr; h._mir = mir; }
        // walking bob & sway
        h.k = (h.k ?? 0) + ((h.speed > .1 ? Math.min(1.35, .55 + h.speed * .32) : 0) - (h.k ?? 0)) * Math.min(1, dt * 8);
        if (h.k > .01) h.ph += dt * Math.min(13, 2.2 + h.speed * 3.1); else h.ph = Math.round(h.ph / Math.PI) * Math.PI;
        const k = h.k, s = Math.sin(h.ph);
        const idl = Math.max(0, 1 - k * 3), seed = (h.seed ??= Math.random() * 40);
        const breath = Math.sin(T0 * 1.7 + seed) * .006 * idl, typing = h.typing ? Math.abs(Math.sin(T0 * 9 + seed)) * .006 : 0;
        const RG = RIG[fr] || RIG[0], th = .42 * RG.amp * k * s;
        if (h.sit) h.lower = (RG.mode ? .3 : .21) * h.scale;
        // keep the stance foot on the ground: spread legs lower the pelvis, mid-stance lifts it slightly
        const bob = (RG.mode ? -.79 * h.scale * (1 - Math.cos(th)) + .012 * k * (1 - Math.abs(s)) : .014 * k * (1 - Math.abs(s))) + typing, tilt = s * .022 * k + Math.sin(T0 * .6 + seed) * .012 * idl * (h.lower ? .3 : 1);
        const yaw = Math.atan2(tx, tz);
        q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw); qz.setFromAxisAngle(Z, tilt); q.multiply(qz);
        t.position.set(h.pos.x, h.pos.y + bob - h.lower, h.pos.z); t.quaternion.copy(q); const L = h.plain ? null : h.lk; t.scale.set(h.scale * (1 - breath * .5) * (L ? L.wx : 1), h.scale * (1 + breath) * (L ? L.hy : 1), h.scale); t.updateMatrix();
        g.im.setMatrixAt(n, t.matrix); if (L) g.aV.setXYZW(n, L.v[0], L.v[1], L.v[2], L.v[3]); else g.aV.setXYZW(n, 0, 0, 0, 1); g.aF.setXYZ(n, fr, mir, h.sit ? 1 : 0); g.aW.setXY(n, h.frame >= 0 ? 0 : s, h.frame >= 0 ? 0 : k * (Math.cos(h.ph) < 0 ? -1 : 1));
        g.im.setColorAt(n, this.col.setScalar(this.level * h.tint));
        n++;
        if (!h.lower && si < this.shadow.count + 9999) { t.position.set(h.pos.x, h.pos.y + .02, h.pos.z); t.quaternion.identity(); t.scale.setScalar(h.scale); t.updateMatrix(); this.shadow.setMatrixAt(si++, t.matrix); }
        if (h.bag !== null && h.bag !== undefined) {
          const rx = uz, rz = -ux; // screen right
          const sideSign = mir ? -1 : 1;
          t.position.set(h.pos.x + rx * .27 * sideSign * h.scale, h.pos.y + .82 * h.scale + bob - h.lower, h.pos.z + rz * .27 * sideSign * h.scale);
          t.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw); t.scale.setScalar(h.scale); t.updateMatrix();
          this.bags.setMatrixAt(bi, t.matrix); this.bags.setColorAt(bi++, this.col.set(h.bag));
        }
      }
      g.im.count = n; g.im.instanceMatrix.needsUpdate = true; g.aF.needsUpdate = true; g.aW.needsUpdate = true; g.aV.needsUpdate = true; if (g.im.instanceColor) g.im.instanceColor.needsUpdate = true;
    }
    if (this.people) {
      const P = this.people; let n = 0;
      for (const h of P.list) {
        if (!h.visible || h._3d || h._hide) continue;
        const tx = cam.position.x - h.pos.x, tz = cam.position.z - h.pos.z, tl = Math.hypot(tx, tz) || 1;
        const dot = (Math.sin(h.face) * tx + Math.cos(h.face) * tz) / tl;
        h.view = dot > .12 ? 0 : dot < -.12 ? 1 : (h.view ?? 0);
        const md = PEOPLE[RTYPES[h.variant][h.view]];
        h.k = (h.k ?? 0) + ((h.speed > .1 ? Math.min(1.2, .5 + h.speed * .3) : 0) - (h.k ?? 0)) * Math.min(1, dt * 8);
        if (h.k > .01) h.ph += dt * Math.min(12, 2.2 + h.speed * 3); else h.ph = Math.round(h.ph / Math.PI) * Math.PI;
        const k = h.k, s = Math.sin(h.ph), bob = (1 - Math.abs(s)) * .03 * k, seed = (h.seed ??= Math.random() * 40), idl = Math.max(0, 1 - k * 3), br = Math.sin(T0 * 1.6 + seed) * .005 * idl;
        const ht = md.height * h.scale, wd = ht * md.aspect;
        q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(tx, tz)); qz.setFromAxisAngle(Z, s * .012 * k + Math.sin(T0 * .5 + seed) * .008 * idl); q.multiply(qz);
        t.position.set(h.pos.x, h.pos.y + bob - h.lower - md.sink * h.scale, h.pos.z); t.quaternion.copy(q); const L = h.plain ? NEUT : h.lk; t.scale.set(wd * L.wx, ht * (1 + br) * L.hy, 1); t.updateMatrix();
        P.im.setMatrixAt(n, t.matrix); P.aV.setXYZW(n, L.v[0], L.v[1], L.v[2], L.v[3]); P.aR.setXYZW(n, md.u0, md.v0, md.u1, md.v1); P.aW.setXYZ(n, s, k, h.mir);
        P.im.setColorAt(n, this.col.setScalar(this.level * h.tint * 1.02)); n++;
        if (!h.lower) { t.position.set(h.pos.x, h.pos.y + .02, h.pos.z); t.quaternion.identity(); t.scale.set(h.scale * 1.05, 1, h.scale * 1.05); t.updateMatrix(); this.shadow.setMatrixAt(si++, t.matrix); }
      }
      P.im.count = n; P.im.instanceMatrix.needsUpdate = true; P.aR.needsUpdate = true; P.aW.needsUpdate = true; P.aV.needsUpdate = true; if (P.im.instanceColor) P.im.instanceColor.needsUpdate = true;
    }
    this.shadow.count = si; this.shadow.instanceMatrix.needsUpdate = true;
    this.bags.count = bi; this.bags.instanceMatrix.needsUpdate = true; if (this.bags.instanceColor) this.bags.instanceColor.needsUpdate = true;
  }
}
export const SPRITE_H = H;
