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

// per-frame leg rig (source-space uv, y up): [hemV, hipX, splitTop, splitBot], [mode, ampScale, band, 0]
const LEG = [
  new THREE.Vector4(.44, 0, .5, .5), new THREE.Vector4(0, 1, .17, 0),
  new THREE.Vector4(.45, 0, .5, .47), new THREE.Vector4(1, .85, .19, 0),
  new THREE.Vector4(.447, 0, .53, .5), new THREE.Vector4(1, 1, .2, 0),
  new THREE.Vector4(.442, 0, .5, .5), new THREE.Vector4(0, 1, .19, 0),
  new THREE.Vector4(.445, 0, .54, .52), new THREE.Vector4(0, 1, .19, 0),
];
const shadowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 2, 32, 32, 30); r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; })();

export class Crowd {
  constructor(scene, textures, cap = 64) {
    this.scene = scene; this.groups = {}; this.handles = []; this.cap = cap;
    for (const [name, tex] of Object.entries(textures)) {
      if (name === 'people') continue;
      const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: .5, side: THREE.DoubleSide });
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uLeg = { value: LEG };
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aF;\nattribute vec2 aW;\nvarying vec2 vL;\nvarying float vFr;\nvarying vec2 vW;')
          .replace('#include <uv_vertex>', '#include <uv_vertex>\nvL = vec2(mix(uv.x, 1.0 - uv.x, aF.y), uv.y); vFr = aF.x; vW = aW;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>
uniform vec4 uLeg[10];
varying vec2 vL; varying float vFr; varying vec2 vW;
vec2 rot2(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c*p.x - s*p.y, s*p.x + c*p.y); }
vec4 cell(vec2 l){ return texture2D(map, vec2((vFr + clamp(l.x, .002, .998)) / 5.0, clamp(l.y, .002, .998))); }`)
          .replace('#include <map_fragment>', `
  int fi = int(vFr + .5);
  vec4 A = uLeg[fi*2], B = uLeg[fi*2+1]; // A: hemV, -, splitTop, splitBot   B: mode(1 side swing / 0 lift), amp, band, -
  vec2 L = vL; float w = vW.x, k = vW.y * B.y;
  float hipY = A.x + .03;
  if (L.y < hipY && k > .001) {
    float footY = .015, t = clamp((hipY - L.y) / (hipY - footY), 0.0, 1.0);
    float sp = mix(A.z, A.w, t);
    float sL = 1.0 - smoothstep(sp - .06, sp + .06, L.x), sR = 1.0 - sL;
    float band = 1.0 - smoothstep(B.z, B.z + .05, abs(L.x - sp));
    vec2 d;
    if (B.x > .5) { float sw = .066 * k * w; d = vec2((sR - sL) * sw * t, (sR * max(0.0, w) + sL * max(0.0, -w)) * .035 * k * t); }
    else { float la = .16 * k * max(0.0, w), lb = .16 * k * max(0.0, -w); d = vec2((sL * la - sR * lb) * .12 * t, (sL * la + sR * lb) * t * (hipY - footY)); }
    d *= smoothstep(0.0, .3, t) * band;
    L -= d;
  }
  if (k > .001) {
    // weight shift: hips sway over the stance leg, shoulders counter-sway a touch, skirt hem lags behind
    float hipW = 1.0 - smoothstep(hipY - .02, hipY + .16, L.y);
    float sh = smoothstep(hipY + .12, hipY + .3, L.y) * (1.0 - smoothstep(.78, .9, L.y));
    float sideF = B.x > .5 ? .35 : 1.0;
    L.x -= (w * .016 * hipW * sideF - w * .006 * sh * sideF) * k;
    float hem = smoothstep(hipY + .06, hipY - .1, L.y) * (1.0 - smoothstep(hipY - .1, hipY - .25, L.y));
    L.x -= sin(asin(clamp(w, -1.0, 1.0)) - .9) * .008 * hem * k;
  }
  vec4 col = cell(L);
  col.rgb *= mix(.86, 1.0, smoothstep(.55, .95, col.a));
  col.rgb *= mix(.78, 1.0, smoothstep(.0, .2, vL.y)) * mix(1.0, 1.04, smoothstep(.6, .95, vL.y));
  diffuseColor *= col;`);
      };
      const im = new THREE.InstancedMesh(planeG, mat, cap);
      const aF = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); aF.setUsage(THREE.DynamicDrawUsage);
      const aW = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); aW.setUsage(THREE.DynamicDrawUsage);
      im.geometry = planeG.clone(); im.geometry.setAttribute('aF', aF); im.geometry.setAttribute('aW', aW);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.count = 0;
      for (let i = 0; i < cap; i++) im.setColorAt(i, new THREE.Color(1, 1, 1));
      scene.add(im); this.groups[name] = { im, aF, aW, list: [] };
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
      const cap2 = cap, mat = new THREE.MeshBasicMaterial({ map: textures.people, alphaTest: .5, side: THREE.DoubleSide });
      mat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aR;\nattribute vec3 aW;\nvarying vec4 vR; varying vec3 vW; varying vec2 vQ;')
          .replace('#include <uv_vertex>', '#include <uv_vertex>\nvR = aR; vW = aW; vQ = uv;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nvarying vec4 vR; varying vec3 vW; varying vec2 vQ;')
          .replace('#include <map_fragment>', `
  vec2 q = vQ; if (vW.z > .5) q.x = 1.0 - q.x;
  float w = vW.x, k = vW.y;
  // gentle stride: lower body sways and the two halves of the legs swing in opposition
  float low = 1.0 - smoothstep(.12, .5, q.y), foot = 1.0 - smoothstep(0.0, .3, q.y);
  q.x -= w * .018 * k * low;
  float hs = q.x < .5 ? 1.0 : -1.0;
  q.y -= max(0.0, w * hs) * .02 * k * foot;
  q.x -= sin(q.y * 12.0 + w * 2.0) * .004 * k * low;
  q = clamp(q, .002, .998);
  vec4 col = texture2D(map, vec2(mix(vR.x, vR.z, q.x), mix(vR.y, vR.w, q.y)));
  col.rgb *= mix(.82, 1.0, smoothstep(.0, .14, vQ.y));
  diffuseColor *= col;`);
      };
      const g = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0);
      const aR = new THREE.InstancedBufferAttribute(new Float32Array(cap2 * 4), 4); aR.setUsage(THREE.DynamicDrawUsage);
      const aW = new THREE.InstancedBufferAttribute(new Float32Array(cap2 * 3), 3); aW.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aR', aR); g.setAttribute('aW', aW);
      const im = new THREE.InstancedMesh(g, mat, cap2); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.count = 0;
      for (let i = 0; i < cap2; i++) im.setColorAt(i, new THREE.Color(1, 1, 1));
      scene.add(im); this.people = { im, aR, aW, list: [] };
    }
  }
  meshes() { const a = Object.values(this.groups).map(g => g.im); if (this.people) a.push(this.people.im); a.push(this.shadow); return a; }
  add(variant, x = 0, z = 0) {
    if (RTYPES[variant] && this.people) { const h = { variant, real: true, pos: new THREE.Vector3(x, 0, z), face: 0, speed: 0, ph: Math.random() * 6, visible: true, lower: 0, bag: null, frame: -1, scale: .97 + Math.random() * .06, tint: 1, mir: Math.random() < .5 ? 1 : 0 }; this.people.list.push(h); this.handles.push(h); return h; }
    const g = this.groups[variant] || this.groups.mascot;
    const h = { variant, pos: new THREE.Vector3(x, 0, z), face: 0, speed: 0, ph: Math.random() * 6, visible: true, lower: 0, bag: null, frame: -1, scale: 1, tint: 1 };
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
        if (!h.visible) continue;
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
        const bob = (1 - Math.abs(s)) * .032 * k + typing, tilt = s * .022 * k + Math.sin(T0 * .6 + seed) * .012 * idl * (h.lower ? .3 : 1);
        const yaw = Math.atan2(tx, tz);
        q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw); qz.setFromAxisAngle(Z, tilt); q.multiply(qz);
        t.position.set(h.pos.x, h.pos.y + bob - h.lower, h.pos.z); t.quaternion.copy(q); t.scale.set(h.scale * (1 - breath * .5), h.scale * (1 - Math.abs(s) * .015 * k + breath), h.scale); t.updateMatrix();
        g.im.setMatrixAt(n, t.matrix); g.aF.setXY(n, fr, mir); g.aW.setXY(n, h.frame >= 0 ? 0 : s, h.frame >= 0 ? 0 : k);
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
      g.im.count = n; g.im.instanceMatrix.needsUpdate = true; g.aF.needsUpdate = true; g.aW.needsUpdate = true; if (g.im.instanceColor) g.im.instanceColor.needsUpdate = true;
    }
    if (this.people) {
      const P = this.people; let n = 0;
      for (const h of P.list) {
        if (!h.visible) continue;
        const tx = cam.position.x - h.pos.x, tz = cam.position.z - h.pos.z, tl = Math.hypot(tx, tz) || 1;
        const dot = (Math.sin(h.face) * tx + Math.cos(h.face) * tz) / tl;
        h.view = dot > .12 ? 0 : dot < -.12 ? 1 : (h.view ?? 0);
        const md = PEOPLE[RTYPES[h.variant][h.view]];
        h.k = (h.k ?? 0) + ((h.speed > .1 ? Math.min(1.2, .5 + h.speed * .3) : 0) - (h.k ?? 0)) * Math.min(1, dt * 8);
        if (h.k > .01) h.ph += dt * Math.min(12, 2.2 + h.speed * 3); else h.ph = Math.round(h.ph / Math.PI) * Math.PI;
        const k = h.k, s = Math.sin(h.ph), bob = (1 - Math.abs(s)) * .03 * k, seed = (h.seed ??= Math.random() * 40), idl = Math.max(0, 1 - k * 3), br = Math.sin(T0 * 1.6 + seed) * .005 * idl;
        const ht = md.height * h.scale, wd = ht * md.aspect;
        q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(tx, tz)); qz.setFromAxisAngle(Z, s * .012 * k + Math.sin(T0 * .5 + seed) * .008 * idl); q.multiply(qz);
        t.position.set(h.pos.x, h.pos.y + bob - h.lower - md.sink * h.scale, h.pos.z); t.quaternion.copy(q); t.scale.set(wd, ht * (1 + br), 1); t.updateMatrix();
        P.im.setMatrixAt(n, t.matrix); P.aR.setXYZW(n, md.u0, md.v0, md.u1, md.v1); P.aW.setXYZ(n, s, k, h.mir);
        P.im.setColorAt(n, this.col.setScalar(this.level * h.tint * 1.02)); n++;
        if (!h.lower) { t.position.set(h.pos.x, h.pos.y + .02, h.pos.z); t.quaternion.identity(); t.scale.set(h.scale * 1.05, 1, h.scale * 1.05); t.updateMatrix(); this.shadow.setMatrixAt(si++, t.matrix); }
      }
      P.im.count = n; P.im.instanceMatrix.needsUpdate = true; P.aR.needsUpdate = true; P.aW.needsUpdate = true; if (P.im.instanceColor) P.im.instanceColor.needsUpdate = true;
    }
    this.shadow.count = si; this.shadow.instanceMatrix.needsUpdate = true;
    this.bags.count = bi; this.bags.instanceMatrix.needsUpdate = true; if (this.bags.instanceColor) this.bags.instanceColor.needsUpdate = true;
  }
}
export const SPRITE_H = H;
