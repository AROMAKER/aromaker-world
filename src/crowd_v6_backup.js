import * as THREE from 'three';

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
      const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: .45, side: THREE.DoubleSide, alphaToCoverage: true });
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
  vec4 col = cell(L);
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
    this.tmp = new THREE.Object3D(); this.col = new THREE.Color(); this.level = 1;
  }
  add(variant, x = 0, z = 0) {
    const g = this.groups[variant];
    const h = { variant, pos: new THREE.Vector3(x, 0, z), face: 0, speed: 0, ph: Math.random() * 6, visible: true, lower: 0, bag: null, frame: -1, scale: 1, tint: 1 };
    g.list.push(h); this.handles.push(h); return h;
  }
  setVariant(h, v) { const a = this.groups[h.variant].list; a.splice(a.indexOf(h), 1); h.variant = v; this.groups[v].list.push(h); }
  update(cam, dt) {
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
        else { fr = A < 22.5 ? 0 : A < 67.5 ? 1 : A < 112.5 ? 2 : A < 157.5 ? 4 : 3; if (a < 0 && fr !== 0 && fr !== 3) mir = 1; }
        // walking bob & sway
        h.k = (h.k ?? 0) + ((h.speed > .1 ? Math.min(1.35, .55 + h.speed * .32) : 0) - (h.k ?? 0)) * Math.min(1, dt * 8);
        if (h.k > .01) h.ph += dt * Math.min(13, 2.2 + h.speed * 3.1); else h.ph = Math.round(h.ph / Math.PI) * Math.PI;
        const k = h.k, s = Math.sin(h.ph);
        const bob = (1 - Math.abs(s)) * .032 * k, tilt = s * .022 * k;
        const yaw = Math.atan2(tx, tz);
        q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw); qz.setFromAxisAngle(Z, tilt); q.multiply(qz);
        t.position.set(h.pos.x, h.pos.y + bob - h.lower, h.pos.z); t.quaternion.copy(q); t.scale.set(h.scale, h.scale * (1 - Math.abs(s) * .015 * k), h.scale); t.updateMatrix();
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
    this.shadow.count = si; this.shadow.instanceMatrix.needsUpdate = true;
    this.bags.count = bi; this.bags.instanceMatrix.needsUpdate = true; if (this.bags.instanceColor) this.bags.instanceColor.needsUpdate = true;
  }
}
export const SPRITE_H = H;
