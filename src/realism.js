import * as THREE from 'three';

/* Surface life: real materials are never one flat colour. Every untextured standard material gets
   a world-space (so no UV seams) variation in tone and gloss at two scales, plus faint smudges on
   glossy surfaces, so stone, plaster, lacquer and floors read as made things rather than CG. */
const DONE = new WeakSet();
const NOISE = `
float rlH(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float rlN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(rlH(i), rlH(i + vec3(1,0,0)), f.x), mix(rlH(i + vec3(0,1,0)), rlH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(rlH(i + vec3(0,0,1)), rlH(i + vec3(1,0,1)), f.x), mix(rlH(i + vec3(0,1,1)), rlH(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
export function realifyMaterial(m, k = 1) {
  if (!m || DONE.has(m) || !(m.isMeshStandardMaterial) || m.vertexColors || m.transparent && m.opacity < .9 || m.userData.noReal) return;
  if (m.map && m.roughnessMap) return; // already fully textured
  DONE.add(m);
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : null;
  const metal = m.metalness > .5, tex = !!m.map;
  const amp = (tex ? .45 : 1) * k;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    if (!sh.vertexShader.includes('void main() {')) return;
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vRlW;\nvoid main() {')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
      { vec4 rw = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
        rw = instanceMatrix * rw;
        #endif
        vRlW = (modelMatrix * rw).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec3 vRlW;\n' + NOISE + '\nvoid main() {')
      .replace('#include <color_fragment>', `#include <color_fragment>
      float rlA = rlN(vRlW * 1.3), rlB = rlN(vRlW * 7.1), rlC = rlN(vRlW * 31.);
      diffuseColor.rgb *= 1. + ${(metal ? .025 : .07 * amp).toFixed(3)} * (rlA - .5) * 2. + ${(metal ? .01 : .03 * amp).toFixed(3)} * (rlB - .5) * 2.;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + (rlB - .5) * ${(.07 * amp).toFixed(3)} + (rlC - .5) * .03 + smoothstep(.62, .85, rlA) * (1. - roughnessFactor) * ${(.18 * amp).toFixed(3)}, .02, 1.);`);
  };
  m.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|real' + (metal ? 'm' : '') + amp.toFixed(2);
  m.needsUpdate = true;
}
export function realify(root, k = 1) {
  root.traverse((o) => {
    if (!o.isMesh || o.userData.noReal) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) realifyMaterial(m, k);
  });
}

/* a real bloom: rose/peony petals in four cupped rings (replaces round blobs in arrangements) */
export function bloomGeo(r = .07) {
  const parts = [];
  const rings = [[5, .55, .2, .62, .35], [7, .78, .28, .55, .15], [9, 1, .34, .5, -.02], [11, 1.15, .42, .46, -.16]];
  for (const [n, s, t0, t1, lift] of rings) for (let i = 0; i < n; i++) {
    const g = new THREE.SphereGeometry(r * s, 7, 5, 0, Math.PI * 2 / n * 1.35, Math.PI * t0, Math.PI * (t1 - t0));
    g.rotateY(i / n * Math.PI * 2 + s * 1.7); g.translate(0, r * lift, 0);
    parts.push(g);
  }
  parts.push(new THREE.SphereGeometry(r * .3, 8, 6).translate(0, r * .32, 0));
  let n = 0; for (const p of parts) n += p.attributes.position.count;
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3); const idx = []; let o = 0;
  for (const p of parts) { pos.set(p.attributes.position.array, o * 3); nrm.set(p.attributes.normal.array, o * 3); for (const v of p.index.array) idx.push(v + o); o += p.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setIndex(idx);
  return g;
}
