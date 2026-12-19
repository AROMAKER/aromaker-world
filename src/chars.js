import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';

/* Realistic 3D people: a MakeHuman-based body kit (CC0) per sex, rigged to the Mixamo
   skeleton, dressed per outfit and animated with motion-captured clips. */

const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
export const KITS = {};
let ANIM = null;
const BASE_ = () => (window.__M3D ?? 'm3d/');

export async function loadKit(id, onProgress) {
  if (KITS[id]) return KITS[id];
  const u = BASE_() + 'kit_' + id + (window.__KSUF ?? '_p');
  const g = await loader.loadAsync(u + '.glb', onProgress).catch(() => loader.loadAsync(u + '.json', onProgress)); // .json: same model as glTF JSON for hosts that do not serve .glb
  const info = g.parser.json.extras || {};
  const pieces = {};
  g.scene.traverse((o) => { if (o.isSkinnedMesh) { pieces[o.name] = o; o.frustumCulled = false; } });
  return (KITS[id] = { id, gltf: g, info, pieces, idx: new Map(), mats: new Map() });
}

export async function loadAnims(url = 'anims.glb') {
  if (ANIM) return ANIM;
  const g = await loader.loadAsync(BASE_() + url).catch(() => loader.loadAsync(BASE_() + url.replace(/\.glb$/, '.json')));
  ANIM = {};
  for (const c of g.animations) ANIM[c.name] = c;
  return ANIM;
}

// clip tuned for a kit: rotations only, plus the hips path scaled to this body
function clipFor(kit, name) {
  const key = 'clip:' + name; if (kit[key]) return kit[key];
  const src = ANIM[name]; if (!src) return null;
  const k = (kit.info.hips_cm || 100) / 104;
  const tracks = [];
  for (const t of src.tracks) {
    if (t.name.endsWith('.quaternion')) tracks.push(t);
    else if (t.name === 'mixamorigHips.position') { const c = t.clone(); for (let i = 0; i < c.values.length; i++) c.values[i] *= k; tracks.push(c); }
  }
  return (kit[key] = new THREE.AnimationClip(name, src.duration, tracks));
}

const hasBit = (v, b) => Math.floor(v / 2 ** b) % 2 === 1;
function bodyIndex(kit, worn) {
  const bits = kit.info.bits || {}; const list = worn.filter((n) => bits[n] !== undefined).map((n) => bits[n]).sort((a, b) => a - b);
  const key = list.join(','); if (kit.idx.has(key)) return kit.idx.get(key);
  const geo = kit.pieces.body.geometry, cov = geo.attributes._cover, src = geo.index.array, out = [];
  const hid = new Uint8Array(cov.count);
  for (let i = 0; i < cov.count; i++) { const v = cov.array[i]; if (v) for (const b of list) if (hasBit(v, b)) { hid[i] = 1; break; } }
  for (let i = 0; i < src.length; i += 3) { const a = src[i], b = src[i + 1], c = src[i + 2]; if (hid[a] && hid[b] && hid[c]) continue; out.push(a, b, c); }
  const idx = new THREE.BufferAttribute(cov.count > 65535 ? new Uint32Array(out) : new Uint16Array(out), 1);
  kit.idx.set(key, idx); return idx;
}

// fabric: a fine woven micro-normal, procedural, so plain colours read as cloth up close
const FABRIC = { wool: [.9, 1.0, .0], silk: [.32, .55, .6], cotton: [.85, .7, .0], leather: [.42, .4, .0], satin: [.28, .9, .5] };
let WEAVE = null;
function weave() { // a twill weave as a tiny tangent-space normal map
  if (WEAVE) return WEAVE;
  const N = 64, d = new Uint8Array(N * N * 4), h = (x, y) => { const u = ((x + y) % 8 + 8) % 8, v = ((x - y) % 8 + 8) % 8; return Math.sin(u / 8 * Math.PI) * .7 + Math.sin(v / 8 * Math.PI) * .3 + ((x * 7 + y * 13) % 5) * .03; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = h(x + 1, y) - h(x - 1, y), dy = h(x, y + 1) - h(x, y - 1); const l = Math.hypot(dx, dy, 1); const i = (y * N + x) * 4; d[i] = (-dx / l * .5 + .5) * 255; d[i + 1] = (-dy / l * .5 + .5) * 255; d[i + 2] = (1 / l * .5 + .5) * 255; d[i + 3] = 255; }
  WEAVE = new THREE.DataTexture(d, N, N); WEAVE.wrapS = WEAVE.wrapT = THREE.RepeatWrapping; WEAVE.generateMipmaps = true; WEAVE.minFilter = THREE.LinearMipmapLinearFilter; WEAVE.magFilter = THREE.LinearFilter; WEAVE.anisotropy = 4; WEAVE.needsUpdate = true;
  return WEAVE;
}
const SKIRTS = new Set(['coat_skirt', 'skirt_pencil', 'gown']);
function clothMat(base, color, kind = 'wool', opt = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: opt.rough ?? FABRIC[kind][0], metalness: 0, side: THREE.DoubleSide });
  if (kind !== 'satin' && kind !== 'leather') { const t = weave().clone(); t.needsUpdate = true; const r = opt.skirt ? 30 : 260; t.repeat.set(r, r * (opt.skirt ? 1.2 : 1)); m.normalMap = t; const k = kind === 'wool' ? .5 : kind === 'cotton' ? .38 : .18; m.normalScale.set(k, k); }
  const amp = FABRIC[kind][1], sheen = FABRIC[kind][2];
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float fr = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.); reflectedLight.indirectSpecular += ${(sheen + amp * .15).toFixed(3)} * fr * diffuseColor.rgb * .4; }`);
  };
  m.customProgramCacheKey = () => 'cloth-' + kind;
  return m;
}

// tailoring: re-dye the suit cloth of a textured MakeHuman suit, keeping shirt, tie and stitching
function suitMat(src, color) {
  const m = src.clone(); const u = { uSuit: { value: color } };
  m.onBeforeCompile = (sh) => { sh.uniforms.uSuit = u.uSuit; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSuit;').replace('#include <map_fragment>', `#include <map_fragment>
    { float l = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)); float cl = 1. - smoothstep(.07, .22, l);
      diffuseColor.rgb = mix(diffuseColor.rgb, uSuit * clamp(l / .028, .55, 1.5), cl); }`); };
  m.customProgramCacheKey = () => 'suit'; return m;
}
const SKIN_T = {};
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _z = new THREE.Vector3(0, 0, 1);
export async function preloadSkins(kit, names) {
  await Promise.all(names.map((n) => new Promise((res) => { const t = skinTex(kit, n); if (!t || t.image) return res(); const iv = setInterval(() => { if (t.image) { clearInterval(iv); res(); } }, 30); setTimeout(() => { clearInterval(iv); res(); }, 8000); })));
}
function skinTex(kit, name) {
  if (!name || name === 'base') return null;
  const key = kit.id + name; if (SKIN_T[key]) return SKIN_T[key];
  const t = new THREE.TextureLoader().load(BASE_() + 'skin_' + kit.id + '_' + name + '.jpg'); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4;
  return (SKIN_T[key] = t);
}

/* outfit: { wear: { piece: [hex, kind] | hex }, hair: 'long01', hairTint: hex, skin: 'base'|'tan'|'deep', height: m } */
export function makePerson(kit, outfit) {
  const root = skClone(kit.gltf.scene);
  const parts = {}; root.traverse((o) => { if (o.isSkinnedMesh) { parts[o.name] = o; o.frustumCulled = false; o.castShadow = true; } });
  const body = parts.body;
  { const g0 = kit.pieces.body.geometry, g = new THREE.BufferGeometry(); for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); g.boundingSphere = g0.boundingSphere; g.boundingBox = g0.boundingBox; body.geometry = g; } // own index; attributes stay shared
  const holder = new THREE.Group(); holder.add(root);
  const mixer = new THREE.AnimationMixer(root);
  const P = { root: holder, model: root, parts, mixer, kit, actions: {}, state: 'idle', w: { idle: 1, walk: 0, run: 0 }, outfit: null, bones: {} };
  root.traverse((o) => { if (o.isBone) P.bones[o.name.replace('mixamorig', '')] = o; });
  for (const n of ['idle', 'walk', 'run']) { const c = clipFor(kit, n); if (c) { const a = mixer.clipAction(c); a.play(); a.setEffectiveWeight(n === 'idle' ? 1 : 0); P.actions[n] = a; } }
  if (P.actions.idle) P.actions.idle.time = Math.random() * P.actions.idle.getClip().duration;
  P.setOutfit = (o) => { applyOutfit(P, o); };
  P.play = (name, fade = .25) => { // one-shot gesture (agree / headShake)
    const c = clipFor(kit, name); if (!c) return; const a = mixer.clipAction(c); a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = false; a.setEffectiveWeight(1); a.fadeIn(fade).play(); P.gesture = a; P.gestureT = c.duration;
  };
  // speed in m/s drives a blended idle / walk / run; the gait cadence follows the ground speed
  P.update = (dt, speed = 0) => {
    const sc = P.root.scale.y || 1, v = speed / sc;
    const tw = v < .05 ? { idle: 1, walk: 0, run: 0 } : v < 2.2 ? { idle: Math.max(0, 1 - v / .5), walk: Math.min(1, v / .5), run: 0 } : { idle: 0, walk: Math.max(0, 1 - (v - 2.2) / 1.2), run: Math.min(1, (v - 2.2) / 1.2) };
    const k = Math.min(1, dt * 8);
    for (const n in P.w) { P.w[n] += (tw[n] - P.w[n]) * k; if (P.actions[n]) P.actions[n].setEffectiveWeight(P.w[n] * (P.gesture ? .35 : 1)); }
    if (P.actions.walk) P.actions.walk.timeScale = THREE.MathUtils.clamp(v / 1.25, .6, 1.6);
    if (P.actions.run) P.actions.run.timeScale = THREE.MathUtils.clamp(v / 3.6, .7, 1.4);
    if (P.gesture) { P.gestureT -= dt; if (P.gestureT <= 0) P.gesture = null; }
    mixer.update(dt);
    if (P.w.walk > .08 && P.bones.Hips && P.bones.LeftFoot) {
      P.model.updateMatrixWorld(true);
      P.bones.LeftFoot.getWorldPosition(_a); P.bones.RightFoot.getWorldPosition(_b);
      const s = THREE.MathUtils.clamp((_b.y - _a.y) / (.06 * (P.root.scale.y || 1)), -1, 1) * P.w.walk; // + : left foot planted
      const fem = kit.id === 'f' ? 1 : .45;
      P.bones.Hips.position.x += s * 2.2 * fem;
      P.bones.Hips.quaternion.multiply(_q.setFromAxisAngle(_z, -s * .07 * fem));
      if (P.bones.Spine1) P.bones.Spine1.quaternion.multiply(_q.setFromAxisAngle(_z, s * .05 * fem));
      if (kit.id === 'f') for (const [k, sg] of [['LeftArm', 1], ['RightArm', -1]]) if (P.bones[k]) P.bones[k].quaternion.premultiply(_q.setFromAxisAngle(_z, -sg * .12 * P.w.walk));
    }
    if (P.post) P.post(dt);
  };
  applyOutfit(P, outfit);
  return P;
}

// the AROMAKER figure look: satin-smooth sculpted skin and lacquered hair, lit with a soft studio rim
function figureMat(color, rough, rim = .35, metal = 0) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float fr = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 2.6);
        reflectedLight.indirectDiffuse += ${rim.toFixed(3)} * fr * mix(diffuseColor.rgb, vec3(1., .93, .82), .55);
        reflectedLight.indirectDiffuse *= .92 + .08 * fr; }`);
  };
  m.customProgramCacheKey = () => 'figure' + rim.toFixed(2);
  return m;
}
export const SKIN = { porcelain: '#dcbea6', ivory: '#d2ad90', sand: '#cfa07e', honey: '#ad7a55', cocoa: '#774c37', ebony: '#4a2f24' };

function applyOutfit(P, o) {
  const kit = P.kit; P.outfit = o;
  const wear = o.wear || {};
  const hair = [].concat(o.hair || []);
  const show = new Set(['body', ...Object.keys(wear), ...hair]);
  for (const [n, m] of Object.entries(P.parts)) {
    m.visible = show.has(n);
    if (!m.visible) continue;
    if (wear[n] !== undefined) {
      const spec = Array.isArray(wear[n]) ? wear[n] : [wear[n]];
      const hex = spec[0], kind = spec[1] || 'wool', key = n + hex + kind + (spec[2] ?? '');
      let mm = kit.mats.get(key);
      if (!mm) {
        if (kind === 'own') mm = kit.pieces[n].material;
        else if (kind === 'suit') mm = suitMat(kit.pieces[n].material, new THREE.Color(hex));
        else if (kind === 'metal') mm = figureMat(new THREE.Color(hex), .28, .2, .95);
        else { const r = spec[2] ?? { satin: .3, silk: .42, leather: .38, wool: .78, cotton: .82 }[kind] ?? .7; mm = figureMat(new THREE.Color(hex), r, kind === 'satin' ? .5 : .32); }
        kit.mats.set(key, mm);
      }
      m.material = mm;
    }
  }
  const tone = new THREE.Color(SKIN[o.skin] || o.skin || SKIN.porcelain);
  { const key = 'skin' + tone.getHexString(); let mm = kit.mats.get(key); if (!mm) { mm = figureMat(tone, .5, .26); kit.mats.set(key, mm); } P.parts.body.material = mm; if (P.parts.eyes) P.parts.eyes.material = mm; }
  for (const h of hair) {
    const m = P.parts[h]; if (!m) continue; const key = h + (o.hairTint || '#2a1d16'); let mm = kit.mats.get(key);
    if (!mm) {
      if (h.startsWith('hair_')) { mm = kit.pieces[h].material.clone(); mm.color = new THREE.Color(o.hairTint || '#2a1d16').multiplyScalar(1.9); mm.alphaToCoverage = true; mm.roughness = .5; } // a real-hair wig on the sculpted figure
      else mm = figureMat(new THREE.Color(o.hairTint || '#2a1d16'), .48, .22);
      kit.mats.set(key, mm);
    }
    m.material = mm;
  }
  P.parts.body.geometry.setIndex(bodyIndex(kit, [...Object.keys(wear), ...hair]));
  const H = o.height || 1.7; const s = H / ((kit.info.height_cm || 170) / 100); P.root.scale.setScalar(s);
  if (P.bones.Head) P.bones.Head.scale.setScalar(.93); // fashion-figure proportions
}
