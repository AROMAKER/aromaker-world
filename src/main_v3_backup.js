import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { W, buildWorld, groundBounds, RING, ELEV, MAT } from './world.js';
import { buildOffice } from './office.js';
import { makeChibi, animate, MASCOT, randomLook, setProp, setShadow, HAIRS } from './chibi.js';
import * as T from './tex.js';

const $ = (id) => document.getElementById(id);
const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const TOUCH = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
if (TOUCH) document.body.classList.add('touch');

/* ---------------- settings & save ---------------- */
const SKEY = 'aromaker-london-v1';
const DEF = { char: 'black', acc: 'gold', wx: 'clear', q: TOUCH ? 'mid' : 'high', snd: 'on', tmode: 'auto', t: 10.2 };
let S = { ...DEF }, ST = { talked: false, orbs: Array(12).fill(0), bouquet: false, sky: false, office: false, badge: false, wish: [] }, savedPos = null;
try { const d = JSON.parse(localStorage.getItem(SKEY) || 'null'); if (d) { Object.assign(S, d.S || {}); Object.assign(ST, d.ST || {}); savedPos = d.pos || null; } } catch (e) { }
function save() { try { localStorage.setItem(SKEY, JSON.stringify({ S, ST, pos: (player && cur === 'city' && !player.onRing && !ride) ? [player.g.position.x, player.g.position.z, player.face] : savedPos })); } catch (e) { } }

/* ---------------- renderer ---------------- */
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .9;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
T.setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
const camera = new THREE.PerspectiveCamera(58, 1, .1, 6000);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xb9c9d6, 90, 650);

const QUAL = { low: { dpr: 1.25, sh: 1024, bloom: false, ao: false, npc: 12 }, mid: { dpr: 2, sh: 2048, bloom: true, ao: false, npc: 22 }, high: { dpr: 2.5, sh: 4096, bloom: true, ao: true, npc: 34 } };
const NPCN = { low: 14, mid: 26, high: 44 };
let composer, bloom, gtao, grade, renderPass;
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uVig: { value: .32 }, uSat: { value: 1.08 }, uWarm: { value: .02 } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float uVig,uSat,uWarm;varying vec2 vUv;
  void main(){vec4 c=texture2D(tDiffuse,vUv);float l=dot(c.rgb,vec3(.2126,.7152,.0722));c.rgb=mix(vec3(l),c.rgb,uSat);
  c.rgb=(c.rgb-.5)*1.05+.5;c.rgb+=vec3(uWarm,uWarm*.4,-uWarm);vec2 d=vUv-.5;c.rgb*=1.-uVig*dot(d,d)*1.6;gl_FragColor=c;}`
};
function setupComposer() {
  const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt);
  renderPass = new RenderPass(scene, camera); composer.addPass(renderPass);
  gtao = new GTAOPass(scene, camera, 2, 2); gtao.output = GTAOPass.OUTPUT.Default; gtao.blendIntensity = .85;
  gtao.updateGtaoMaterial({ radius: .55, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: 12, distanceFallOff: 1 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, radiusExponent: 1, rings: 2, samples: 12 });
  composer.addPass(gtao);
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .38, .45, 1.05); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  grade = new ShaderPass(GradeShader); composer.addPass(grade);
}
setupComposer();
function resize() {
  const w = innerWidth, h = innerHeight, q = QUAL[S.q];
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.dpr)); renderer.setSize(w, h, false);
  composer.setPixelRatio(Math.min(devicePixelRatio, q.dpr)); composer.setSize(w, h);
  gtao.enabled = q.ao; bloom.enabled = q.bloom;
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

/* ---------------- sky, lights ---------------- */
const sky = new Sky(); sky.scale.setScalar(4500); scene.add(sky);
const envScene = new THREE.Scene(); const envSky = new Sky(); envSky.scale.setScalar(4500); envScene.add(envSky);
const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null, lastEnvKey = '';
const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 400 });
sun.shadow.bias = -.0003; sun.shadow.normalBias = .035; sun.shadow.radius = 3; scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xcfe2ff, 0x6b5a45, .6); scene.add(hemi);
const nightLights = [[4, 4.5, -45], [40, 4, 10], [-44, 4, -40], [-44, 4, 10], [-5, 3.5, 6], [0, 4, 115], [55, 4, -25], [-38, 3.5, 38], [20, 4, 88], [-20, 4, 88]].map(([x, y, z]) => { const l = new THREE.PointLight(0xffc98a, 0, 22, 1.8); l.position.set(x, y, z); scene.add(l); return l; });
// stars + moon
const starG = new THREE.BufferGeometry(); { const p = []; for (let i = 0; i < 1800; i++) { const u = Math.random(), v = Math.random() * .9 + .1, th = u * PI * 2, ph = Math.acos(v); p.push(Math.sin(ph) * Math.cos(th) * 3000, Math.cos(ph) * 3000, Math.sin(ph) * Math.sin(th) * 3000); } starG.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); }
const starM = new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
const stars = new THREE.Points(starG, starM); scene.add(stars);
const glowTex = new THREE.CanvasTexture(T.canvas(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,240,200,.65)'); r.addColorStop(1, 'rgba(255,220,150,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }));
const cloudM = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uCov: { value: .42 }, uLit: { value: new THREE.Color(1, 1, 1) }, uShade: { value: new THREE.Color(.6, .65, .72) }, uOp: { value: 1 } },
  vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader: `uniform float uTime,uCov,uOp;uniform vec3 uLit,uShade;varying vec3 vW;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<6;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
  void main(){vec2 p=vW.xz*.0011+vec2(uTime*.006,uTime*.0022);float a=fbm(p);float b=fbm(p+vec2(.035,.02));
  float d=smoothstep(1.-uCov,1.-uCov+.32,a);float sh=clamp((a-b)*7.+.55,0.,1.);vec3 c=mix(uShade,uLit,sh);
  float e=1.-smoothstep(1800.,4200.,length(vW.xz-cameraPosition.xz));gl_FragColor=vec4(c,d*e*uOp);}`,
  transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide
});
const cloudGeo = new THREE.PlaneGeometry(9000, 9000).rotateX(PI / 2);
const clouds = new THREE.Mesh(cloudGeo, cloudM); clouds.position.y = 650; clouds.renderOrder = -1; clouds.frustumCulled = false; scene.add(clouds);
const envClouds = new THREE.Mesh(cloudGeo, cloudM); envClouds.position.y = 650; envScene.add(envClouds);
const overcast = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), new THREE.MeshBasicMaterial({ color: 0x8a969c, side: THREE.BackSide, transparent: true, opacity: 0, fog: false, depthWrite: false })); overcast.renderOrder = -1; scene.add(overcast);
const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xdfe8ff, fog: false, transparent: true, depthWrite: false })); moon.scale.setScalar(160); scene.add(moon);

/* ---------------- world ---------------- */
let worldReady = false;
const fontsReady = Promise.race([Promise.all([document.fonts.load('600 40px "Cormorant Garamond"'), document.fonts.load('700 40px "Noto Sans TC"', '倫敦')]), new Promise(r => setTimeout(r, 2200))]).catch(() => { });

const OF = { scene: null };
const goldTint = { gold: [0xc9a465, '#d8bb82', '#f1dfb4'], rose: [0xd39a86, '#e3b2a0', '#f6d8cc'], emerald: [0x7fb69b, '#8fcaa9', '#d3efdf'] };

/* ---------------- characters ---------------- */
const packLoaded = true;
const OUTFITS = { black: { top: 0x141212 }, wine: { top: 0x6e1424 }, ivory: { top: 0xece2d0 } };
function mascotLook() { return { ...MASCOT, ...(OUTFITS[S.char] || OUTFITS.black) }; }
const heartTex = new THREE.CanvasTexture(T.canvas(128, 128, (g) => { g.fillStyle = '#ff7aa8'; g.beginPath(); g.moveTo(64, 112); g.bezierCurveTo(-10, 60, 20, 6, 64, 38); g.bezierCurveTo(108, 6, 138, 60, 64, 112); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(42, 48, 12, 8, -.6, 0, 7); g.fill(); }));
heartTex.colorSpace = THREE.SRGBColorSpace;
const hearts = [];
function spawnHeart(pos) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false })); sp.position.copy(pos); sp.scale.setScalar(.25); (cur === 'city' ? scene : OF.scene).add(sp); hearts.push({ sp, t: 0, v: new THREE.Vector3(Math.sin(player.face) * .9, 1, Math.cos(player.face) * .9) }); }
function updateHearts(dt) { for (let i = hearts.length - 1; i >= 0; i--) { const h = hearts[i]; h.t += dt; h.sp.position.addScaledVector(h.v, dt); h.sp.scale.setScalar(.25 + h.t * .35); h.sp.material.opacity = 1 - h.t / 1.6; if (h.t > 1.6) { h.sp.parent.remove(h.sp); hearts.splice(i, 1); } } }
const EMOTES = ['kiss', 'hair', 'wave']; let emoteI = 0;
function doEmote() { if (!player || !inGame) return; const e = EMOTES[emoteI++ % EMOTES.length]; player.emote = e; player.emoteT = 0; player.emoteD = e === 'wave' ? 2.2 : 1.6; if (e === 'kiss') { setTimeout(() => { for (let i = 0; i < 3; i++) setTimeout(() => spawnHeart(player.g.position.clone().add(new THREE.Vector3(Math.sin(player.face) * .3, 1.45, Math.cos(player.face) * .3))), i * 180); snd('chime'); }, 600); } }

/* ---------------- input ---------------- */
const keys = {}; let joy = { x: 0, y: 0, on: false }, runToggle = false, wantJump = false;
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  keys[e.code] = true;
  if (e.code === 'Space') { wantJump = true; e.preventDefault(); }
  if (e.code === 'KeyE' || e.code === 'Enter') { if (!dlgOpen && !panelOpen()) interact(); else if (dlgOpen) dlgAdvance(); }
  if (e.code === 'KeyM' && inGame) togglePanel('pMap');
  if (e.code === 'KeyF' && !dlgOpen && !panelOpen()) doEmote();
  if (e.code === 'Escape') closePanels();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
let camYaw = PI, camPitch = .28, camDist = innerWidth < innerHeight ? 5.2 : 4.3, camDistCur = 4.3, lastDrag = -10;
const drags = new Map();
canvas.addEventListener('pointerdown', (e) => { canvas.focus(); drags.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); ensureAudio(); });
canvas.addEventListener('pointermove', (e) => {
  const d = drags.get(e.pointerId); if (!d) return;
  if (drags.size === 2) { // pinch
    const ps = [...drags.values()], old = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y); d.x = e.clientX; d.y = e.clientY;
    const ps2 = [...drags.values()], nw = Math.hypot(ps2[0].x - ps2[1].x, ps2[0].y - ps2[1].y); camDist = clamp(camDist * old / Math.max(nw, 1), 2.2, 12); return;
  }
  const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY;
  const k = TOUCH ? 1.5 : 1; camYaw -= dx * .0048 * k; camPitch = clamp(camPitch + dy * .0036 * k, -.2, 1.2); lastDrag = clock.elapsedTime;
});
const endDrag = (e) => drags.delete(e.pointerId);
canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('wheel', (e) => { camDist = clamp(camDist * (1 + Math.sign(e.deltaY) * .1), 2.2, 12); e.preventDefault(); }, { passive: false });
{ const j = $('joy'), knob = j.querySelector('i'); let id = null;
  const mv = (e) => { const r = j.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let dx = e.clientX - cx, dy = e.clientY - cy; const m = Math.hypot(dx, dy), R = r.width / 2 - 10; if (m > R) { dx *= R / m; dy *= R / m; } joy.x = dx / R; joy.y = -dy / R; knob.style.transform = `translate(${dx}px,${dy}px)`; };
  j.addEventListener('pointerdown', (e) => { id = e.pointerId; j.setPointerCapture(id); joy.on = true; mv(e); ensureAudio(); e.stopPropagation(); });
  j.addEventListener('pointermove', (e) => { if (e.pointerId === id) mv(e); });
  const up = (e) => { if (e.pointerId !== id) return; id = null; joy = { x: 0, y: 0, on: false }; knob.style.transform = ''; };
  j.addEventListener('pointerup', up); j.addEventListener('pointercancel', up);
  $('bRun').onclick = () => { runToggle = !runToggle; $('bRun').classList.toggle('on', runToggle); };
  $('bJump').onpointerdown = (e) => { wantJump = true; e.preventDefault(); };
  $('bAct').onclick = () => { if (dlgOpen) dlgAdvance(); else interact(); };
  $('bEmo').onclick = () => doEmote();
  $('quest').onclick = () => { if (TOUCH) $('quest').classList.toggle('open'); };
}

/* ---------------- player ---------------- */
let player = null, cur = 'city', inGame = false, ride = null;
function spawnPlayer() {
  if (player) { player.g.parent && player.g.parent.remove(player.g); }
  const c = makeChibi(mascotLook());
  player = Object.assign(c, { vel: new THREE.Vector3(), face: 0, y: 0, vy: 0, grounded: true, onRing: false, stepPh: 0 });
  return player;
}
function placePlayer(x, z, face, sc = 'city') {
  setScene(sc);
  (sc === 'city' ? scene : OF.scene).add(player.g);
  player.g.position.set(x, sc === 'city' && player.onRing ? RING.y : 0, z); player.face = face; player.vel.set(0, 0, 0); player.y = player.g.position.y; player.vy = 0;
  camYaw = face + PI; camDistCur = camDist;
  snapCam = true;
}
let snapCam = true;
function colliders() { return cur === 'city' ? W : OF; }
function collide(p, r, y = 0) {
  const C = colliders();
  for (let it = 0; it < 2; it++) {
    for (const b of C.colliders) {
      if (y > b.y1) continue;
      const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1); let dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 < 1e-6) { const l = p.x - b.x0, rr = b.x1 - p.x, f = p.z - b.z0, bk = b.z1 - p.z, m = Math.min(l, rr, f, bk); if (m === l) p.x = b.x0 - r; else if (m === rr) p.x = b.x1 + r; else if (m === f) p.z = b.z0 - r; else p.z = b.z1 + r; }
        else { const d = Math.sqrt(d2); p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
      }
    }
    for (const c of C.circles) { const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 1e-5 && y < 2.5) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; } }
  }
}
function blocked(x, z, r) { const p = { x, z }; collide(p, r); return Math.abs(p.x - x) > .01 || Math.abs(p.z - z) > .01; }

const fwd = new THREE.Vector3(), right = new THREE.Vector3();
function updatePlayer(dt) {
  const p = player.g.position;
  let ix = 0, iz = 0;
  const locked = dlgOpen || panelOpen() || !!ride || !inGame;
  if (!locked) {
    if (keys.KeyW || keys.ArrowUp) iz += 1; if (keys.KeyS || keys.ArrowDown) iz -= 1;
    if (keys.KeyA || keys.ArrowLeft) ix -= 1; if (keys.KeyD || keys.ArrowRight) ix += 1;
    if (joy.on) { ix = joy.x; iz = joy.y; }
  }
  let mag = Math.min(1, Math.hypot(ix, iz));
  const run = !locked && (keys.ShiftLeft || keys.ShiftRight || runToggle || (joy.on && mag > .96));
  fwd.set(-Math.sin(camYaw), 0, -Math.cos(camYaw)); right.set(Math.cos(camYaw), 0, -Math.sin(camYaw));
  const dir = new THREE.Vector3().addScaledVector(fwd, iz).addScaledVector(right, ix);
  if (dir.lengthSq() > 1e-4) dir.normalize();
  const top = run ? 4.6 : 1.75;
  const tv = dir.multiplyScalar(top * mag);
  const acc = player.grounded ? 10 : 2.5;
  player.vel.x = damp(player.vel.x, tv.x, acc, dt); player.vel.z = damp(player.vel.z, tv.z, acc, dt);
  const sp = Math.hypot(player.vel.x, player.vel.z);
  if (!ride) {
    p.x += player.vel.x * dt; p.z += player.vel.z * dt;
    if (cur === 'city') { collide(p, .36, player.y); const b = groundBounds(p.x, p.z, player.onRing); p.x = b[0]; p.z = b[1]; }
    else { collide(p, .36); const b = OF.bounds(p.x, p.z); p.x = b[0]; p.z = b[1]; }
    // jump & gravity
    const base = player.onRing ? RING.y : 0;
    if (wantJump && player.grounded && !locked) { player.vy = 4.6; player.grounded = false; snd('jump'); }
    wantJump = false;
    player.vy -= 15 * dt; player.y += player.vy * dt;
    if (player.y <= base) { if (!player.grounded && player.vy < -3) snd('land'); player.y = base; player.vy = 0; player.grounded = true; }
    p.y = player.y;
  }
  if (sp > .15) { const tf = Math.atan2(player.vel.x, player.vel.z); let d = tf - player.face; d = Math.atan2(Math.sin(d), Math.cos(d)); player.face += d * (1 - Math.exp(-12 * dt)); player.turn = d; } else player.turn = 0;
  player.g.rotation.y = player.face;
  if (sp > .3) player.emote = null;
  animate(player, dt, player.grounded ? sp : 0, 'stand');
  if (!player.grounded) { player.LL.th.rotation.x = -.5; player.RL.th.rotation.x = .2; player.LL.kn.rotation.x = .9; player.RL.kn.rotation.x = .4; player.L.sh.rotation.z = -.5; player.R.sh.rotation.z = .5; }
  player.g.rotation.z = damp(player.g.rotation.z || 0, -clamp(player.turn || 0, -.6, .6) * .12 * (sp / 4), 6, dt);
  // footsteps
  if (player.grounded && sp > .5) { const ph = (player.ph / PI) % 1; if (ph < player.stepPh) snd('step', sp > 3 ? 1 : .6); player.stepPh = ph; }
  if (!player.emote && sp < .1) { player.idleT = (player.idleT || 0) + dt; if (player.idleT > 9) { player.idleT = 0; player.emote = 'hair'; player.emoteT = 0; player.emoteD = 1.8; } } else player.idleT = 0;
}

/* ---------------- camera ---------------- */
const camTarget = new THREE.Vector3(), camPos = new THREE.Vector3(), rayDir = new THREE.Vector3();
let fovCur = 58;
function rayBox(o, d, b) {
  let t0 = 0, t1 = 1e9;
  for (const [oo, dd, mn, mx] of [[o.x, d.x, b.x0, b.x1], [o.y, d.y, -1, b.y1], [o.z, d.z, b.z0, b.z1]]) {
    if (Math.abs(dd) < 1e-8) { if (oo < mn || oo > mx) return null; continue; }
    let a = (mn - oo) / dd, c = (mx - oo) / dd; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return null;
  }
  return t0;
}
function updateCamera(dt) {
  const p = player.g.position;
  const sp = Math.hypot(player.vel.x, player.vel.z);
  // auto-follow behind when moving and not dragging
  if (sp > .6 && clock.elapsedTime - lastDrag > 1.6 && !ride) { let d = (player.face + PI) - camYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); camYaw += d * (1 - Math.exp(-.9 * dt)) * clamp(sp / 3, .2, 1); }
  camTarget.set(p.x, p.y + 1.25, p.z);
  const maxD = cur === 'office' ? Math.min(camDist, 4.2) : camDist;
  rayDir.set(Math.sin(camYaw) * Math.cos(camPitch), Math.sin(camPitch), Math.cos(camYaw) * Math.cos(camPitch));
  let d = maxD;
  for (const b of colliders().colliders) { const t = rayBox(camTarget, rayDir, b); if (t !== null && t < d) d = Math.max(.6, t - .35); }
  camDistCur = d < camDistCur ? damp(camDistCur, d, 25, dt) : damp(camDistCur, d, 3, dt);
  camPos.copy(camTarget).addScaledVector(rayDir, camDistCur);
  if (cur === 'office') { camPos.x = clamp(camPos.x, -OF.L / 2 + .3, OF.L / 2 - .3); camPos.z = clamp(camPos.z, -OF.D / 2 + .3, OF.D / 2 - .3); camPos.y = clamp(camPos.y, .5, OF.H - .3); }
  camPos.y = Math.max(camPos.y, (player.onRing ? RING.y : 0) + .35);
  if (snapCam) { camera.position.copy(camPos); snapCam = false; } else camera.position.lerp(camPos, 1 - Math.exp(-14 * dt));
  camera.lookAt(camTarget);
  const base = camera.aspect < 1 ? 70 : 58, tf = sp > 3 ? base + 6 : base; fovCur = damp(fovCur, tf, 3, dt); camera.fov = fovCur; camera.updateProjectionMatrix();
}

/* ---------------- NPCs: commuters, shoppers, tourists, cafe & pub, guards ---------------- */
const npcs = [];
const AREAS = [[-33, 22, -28, 32, 5], [-40, 40, -47.5, -40.5, 2], [-90, 90, 80, 90.5, 3], [36, 77, -8, 40, 2], [-48.5, -47, -78, 32, 1.5], [-5, 5, 94, 138, .7], [40, 78, -60, -42, 1], [-45, 40, 44, 78, 2.5]];
let NAV = [];
function buildNav() {
  const tot = AREAS.reduce((s, a) => s + a[4], 0);
  for (let i = 0; i < 320; i++) {
    let r = Math.random() * tot, a = AREAS[0]; for (const A of AREAS) { if ((r -= A[4]) < 0) { a = A; break; } }
    const x = lerp(a[0], a[1], Math.random()), z = lerp(a[2], a[3], Math.random());
    if (!blocked(x, z, .9)) NAV.push(new THREE.Vector2(x, z));
  }
}
function clearLine(ax, az, bx, bz) { const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L); for (let i = 1; i < n; i++) { const t = i / n; if (blocked(ax + (bx - ax) * t, az + (bz - az) * t, .45)) return false; } return true; }
const V2 = (x, z) => new THREE.Vector2(x, z);
let EXITS, LOBBY_DOOR, LANDMARKS_T;
function hour() { return S.t; }
function rpick(a) { return a[Math.floor(Math.random() * a.length)]; }
function planFor(c) {
  const h = hour(), P = [];
  const go = (v, run) => P.push({ k: 'go', to: v.clone ? v.clone() : v, run });
  const wait = (t, pose, face) => P.push({ k: 'wait', t, pose, face });
  if (c.role === 'office') {
    const morning = h > 6.5 && h < 10.5, evening = h > 16.5 && h < 20;
    if (evening || (!morning && Math.random() < .4)) { P.push({ k: 'appear', at: LOBBY_DOOR }); if (Math.random() < .3) { const s = W.shops[2]; go(V2(s.door.x + .8, s.door.z)); P.push({ k: 'vanish', t: 8 + Math.random() * 10 }); P.push({ k: 'appear', at: V2(s.door.x + .8, s.door.z) }); } go(rpick(EXITS)); P.push({ k: 'leave' }); }
    else { P.push({ k: 'appear', at: rpick(EXITS) }); if (Math.random() < .25) { go(V2(-5 + Math.random() * 6, 14)); wait(2 + Math.random() * 3, 'stand'); } go(LOBBY_DOOR); P.push({ k: 'leave' }); }
  } else if (c.role === 'shopper') {
    P.push({ k: 'appear', at: rpick(EXITS) });
    const shops = W.shops.slice().sort(() => Math.random() - .5).slice(0, 1 + Math.floor(Math.random() * 3));
    if (Math.random() < .35) shops.push('flagship');
    for (const s of shops) {
      if (s === 'flagship') { go(LOBBY_DOOR); P.push({ k: 'lobby', t: 18 + Math.random() * 20 }); P.push({ k: 'appear', at: LOBBY_DOOR, bag: 0x10302a }); continue; }
      go(V2(s.window.x, s.window.z)); wait(2.5 + Math.random() * 4, 'stand', -PI / 2);
      if (Math.random() < .75) { go(V2(s.door.x, s.door.z)); P.push({ k: 'vanish', t: 7 + Math.random() * 12 }); P.push({ k: 'appear', at: V2(s.door.x + .4, s.door.z), bag: s.bag }); }
    }
    if (Math.random() < .4) { go(V2(-5 + (Math.random() - .5) * 12, 6 + (Math.random() < .5 ? -8 : 8))); wait(3 + Math.random() * 4, 'stand'); }
    go(rpick(EXITS)); P.push({ k: 'leave' });
  } else if (c.role === 'tourist') {
    P.push({ k: 'appear', at: rpick(EXITS) });
    for (const l of LANDMARKS_T.slice().sort(() => Math.random() - .5).slice(0, 3)) { go(l[0].clone().add(V2((Math.random() - .5) * 3, (Math.random() - .5) * 3))); wait(3.5 + Math.random() * 3, 'phone', l[1]); }
    go(rpick(EXITS)); P.push({ k: 'leave' });
  } else { // stroller
    for (let i = 0; i < 4; i++) { go(rpick(NAV)); wait(1 + Math.random() * 5, 'stand'); }
    P.push({ k: 'leave', soft: true });
  }
  return P;
}
function spawnNPC(role, near) {
  const o = randomLook(role === 'stroller' ? (Math.random() < .5 ? 'shopper' : 'office') : role);
  if (role === 'office' && !o.prop) o.prop = 'briefcase';
  if (role === 'shopper') o.prop = null;
  const c = makeChibi(o); c.role = role; c.face = Math.random() * 6.28; c.speed = 1.15 + Math.random() * .35; c.plan = []; c.active = true; c.curSp = 0;
  scene.add(c.g);
  const p = near || rpick(NAV); c.g.position.set(p.x, 0, p.y);
  c.id = npcs.length; npcs.push(c); return c;
}
function startPlan(c, skipAppear) { c.plan = planFor(c); if (skipAppear && c.plan[0] && c.plan[0].k === 'appear') c.plan.shift(); c.g.visible = true; c.hidden = false; c.inLobby = false; }
const statics = [];
function spawnStatic(o, x, z, face, pose, sc = scene) { const c = makeChibi(o); c.g.position.set(x, 0, z); c.g.rotation.y = face; c.face = face; c.pose = pose; sc.add(c.g); statics.push(c); return c; }
function spawnNPCs() {
  const n = NPCN[S.q];
  const roles = ['office', 'office', 'shopper', 'shopper', 'shopper', 'tourist', 'stroller', 'office', 'shopper', 'tourist'];
  for (let i = 0; i < n; i++) { const c = spawnNPC(roles[i % roles.length]); startPlan(c, true); }
  // cafe & pub regulars, palace guards, lobby staff
  (W.cafeSeats || []).forEach(([x, z, f], i) => { if (i % 4 === 3) return; const o = randomLook('shopper'); o.prop = 'teacup'; spawnStatic(o, x, z, f, 'sit'); });
  (W.pubSeats || []).forEach(([x, z, f], i) => { if (i % 3 === 2) return; const o = randomLook(i % 2 ? 'office' : 'shopper'); o.prop = 'pint'; spawnStatic(o, x, z, f, 'sit'); });
  W.guardSpots.forEach((p, i) => { const g = spawnStatic(randomLook('guard'), p.x, p.z, 0, 'guard'); g.home = p.clone(); g.march = i * 9; });
  for (const [x, z, f] of [[-6, -52.5, 0], [12, -52.5, 0], [4, -71, 0]]) { const o = randomLook('office'); o.prop = null; spawnStatic(o, x, z, f, 'stand'); }
}
function applyNpcCount() { const n = NPCN[S.q]; npcs.forEach((c, i) => { c.active = i < n; if (!c.active) c.g.visible = false; else if (!c.hidden) c.g.visible = true; }); }
let frameNo = 0;
function stepTo(c, tx, tz, dt, speed) {
  const p = c.g.position, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
  if (d < .35) return true;
  let vx = dx / d, vz = dz / d, slow = 1;
  if (player && cur === 'city') { const px = player.g.position.x - p.x, pz = player.g.position.z - p.z, pd = Math.hypot(px, pz); if (pd < 1.8 && (px * vx + pz * vz) > 0) { const sgn = Math.sign(vx * pz - vz * px) || 1; vx -= pz / pd * .8 * sgn; vz += px / pd * .8 * sgn; const l = Math.hypot(vx, vz); vx /= l; vz /= l; slow = .6; } }
  const sp = speed * slow; const ox = p.x, oz = p.z;
  p.x += vx * sp * dt; p.z += vz * sp * dt; collide(p, .3);
  c.curSp = Math.hypot(p.x - ox, p.z - oz) / Math.max(dt, 1e-4);
  const tf = Math.atan2(p.x - ox || vx, p.z - oz || vz); let df = tf - c.face; df = Math.atan2(Math.sin(df), Math.cos(df)); c.face += df * (1 - Math.exp(-7 * dt));
  // stuck detection
  c.stuckT = (c.stuckT || 0) + dt; if (c.stuckT > 1.5) { if (Math.hypot(p.x - (c.sx ?? 0), p.z - (c.sz ?? 0)) < .5) { const det = rpick(NAV.filter(n => n.distanceTo(V2(p.x, p.z)) < 14 && clearLine(p.x, p.z, n.x, n.y)) .concat([V2(p.x + (Math.random() - .5) * 4, p.z + (Math.random() - .5) * 4)])); c.plan.unshift({ k: 'go', to: det }); } c.stuckT = 0; c.sx = p.x; c.sz = p.z; }
  return false;
}
function updateNPCs(dt) {
  const cp = camera.position;
  for (const c of npcs) {
    if (!c.active) continue;
    const st = c.plan[0]; c.curSp = 0; let pose = 'stand';
    if (!st) { startPlan(c); continue; }
    if (st.k === 'appear') { c.g.position.set(st.at.x, 0, st.at.y); c.g.visible = true; c.hidden = false; if (st.bag !== undefined) setProp(c, 'shopping', st.bag); c.plan.shift(); }
    else if (st.k === 'go') { if (stepTo(c, st.to.x, st.to.y, dt, c.speed)) c.plan.shift(); }
    else if (st.k === 'wait') { st.t -= dt; pose = st.pose || 'stand'; if (st.face !== undefined) { let df = st.face - c.face; df = Math.atan2(Math.sin(df), Math.cos(df)); c.face += df * (1 - Math.exp(-5 * dt)); } if (st.t <= 0) c.plan.shift(); }
    else if (st.k === 'vanish') { c.g.visible = false; c.hidden = true; st.t -= dt; if (st.t <= 0) c.plan.shift(); }
    else if (st.k === 'lobby') {
      if (!c.inLobby) { c.inLobby = true; c.g.position.set(4 + (Math.random() - .5) * 6, .1, -54); c.lt = null; }
      st.t -= dt; if (!c.lt || stepToFree(c, c.lt, dt)) c.lt = V2(-10 + Math.random() * 28, -70 + Math.random() * 17);
      if (st.t <= 0) { c.inLobby = false; c.g.position.y = 0; c.plan.shift(); }
    }
    else if (st.k === 'leave') { c.plan = []; c.g.visible = false; c.hidden = true; c.respawn = 2 + Math.random() * 8; c.plan.push({ k: 'vanish', t: c.respawn }); c.plan.push({ k: 'reset' }); if (c.o.prop === 'shopping') setProp(c, null); }
    else if (st.k === 'reset') { startPlan(c); }
    c.g.rotation.y = c.face;
    if (!c.g.visible) continue;
    const dist = cp.distanceTo(c.g.position); c.acc = (c.acc || 0) + dt;
    const every = dist < 30 ? 1 : dist < 70 ? 2 : 4;
    if ((frameNo + c.id) % every === 0) { animate(c, c.acc, c.curSp, pose); c.acc = 0; }
    setShadow(c, dist < 32);
  }
  for (const c of statics) {
    if (c.pose === 'guard') { c.march += dt; const cyc = c.march % 24; const h = c.home; let tx = h.x, tz = h.z, sp = 0;
      if (cyc > 10 && cyc < 16) { const k = (cyc - 10) / 6; tx = h.x + (k < .5 ? k * 2 : (1 - k) * 2) * 5 * (h.x < -58 ? -1 : 1); sp = 1.1; }
      const p = c.g.position, dx = tx - p.x; if (Math.abs(dx) > .05) { p.x += Math.sign(dx) * Math.min(Math.abs(dx), 1.1 * dt); c.face = dx > 0 ? PI / 2 : -PI / 2; } else { sp = 0; c.face = damp(c.face, 0, 5, dt); }
      c.g.rotation.y = c.face; animate(c, dt, Math.abs(dx) > .05 ? 1.1 : 0, 'guard'); continue; }
    const dist = cp.distanceTo(c.g.position); if (dist > 60 && frameNo % 3) continue;
    animate(c, dt * (dist > 60 ? 3 : 1), 0, c.pose); setShadow(c, dist < 32);
  }
  // soft separation
  for (let i = 0; i < npcs.length; i++) { const A = npcs[i]; if (!A.g.visible || A.inLobby) continue; for (let j = i + 1; j < npcs.length; j++) { const B = npcs[j]; if (!B.g.visible || B.inLobby) continue; const a = A.g.position, b = B.g.position; const dx = b.x - a.x, dz = b.z - a.z, d = dx * dx + dz * dz; if (d < .36 && d > 1e-4) { const l = Math.sqrt(d), k = (.6 - l) * .5; a.x -= dx / l * k; a.z -= dz / l * k; b.x += dx / l * k; b.z += dz / l * k; } } }
}
function stepToFree(c, t, dt) { const p = c.g.position, dx = t.x - p.x, dz = t.y - p.z, d = Math.hypot(dx, dz); if (d < .3) { c.curSp = 0; return Math.random() < .01; } const sp = .8; p.x += dx / d * sp * dt; p.z += dz / d * sp * dt; c.curSp = sp; const tf = Math.atan2(dx, dz); let df = tf - c.face; df = Math.atan2(Math.sin(df), Math.cos(df)); c.face += df * (1 - Math.exp(-6 * dt)); return false; }

/* office staff (inside HQ) */
const officeStaff = [];
function spawnOfficeStaff() {
  OF.desks.forEach(([x, z]) => { const o = randomLook('office'); o.prop = null; const c = spawnStatic(o, x, z + 1.05, PI, 'type', OF.scene); officeStaff.push(c); });
  OF.meetSeats.forEach(([x, z, f], i) => { if (i % 2) return; const o = randomLook('office'); o.prop = null; const c = spawnStatic(o, x, z, f, 'sit', OF.scene); officeStaff.push(c); });
}
function updateOfficeStaff() { const h = hour(), work = h > 8.3 && h < 18.7; officeStaff.forEach((c, i) => { c.g.visible = work || i % 4 === 0; }); }

/* ---------------- special NPCs, labels ---------------- */
function labelSprite(t, sub, scale = 1) { const tx = new THREE.CanvasTexture(T.label(t, sub)); tx.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthWrite: false, transparent: true })); s.scale.set(2 * scale, .5 * scale, 1); s.renderOrder = 10; return s; }
const specials = [];
function spawnSpecial(look, x, z, face, name, role, sc) {
  const c = makeChibi(look); c.g.position.set(x, 0, z); c.g.rotation.y = face; c.face = face; (sc || scene).add(c.g);
  const l = labelSprite(name, role, .9); l.position.set(0, 2.05, 0); c.g.add(l); specials.push(c); return c;
}

/* ---------------- orbs ---------------- */
const ORB_POS = [[-20, 1.2, 18], [12, 1.2, -20], [-51.5, 1.2, -12], [55, 1.4, -25], [40, 1.2, 24], [62, 1.2, -53], [-62, 1.2, 86], [0, 1.4, 124], [0, 0, 0], [-31, 1.2, -44], [24, 1.2, 30], [70, 1.2, 84]];
{ const a = W.ringAng !== undefined ? 0 : 0; }
const orbs = [];
const orbCoreM = new THREE.MeshStandardMaterial({ color: 0xfff2cf, emissive: 0xf3c56b, emissiveIntensity: 2.6, roughness: .2 });
const orbWireM = new THREE.MeshStandardMaterial({ color: 0xd8b26a, metalness: 1, roughness: .25, wireframe: true });
function buildOrbs() {
  const ra = W.ringAng + PI; ORB_POS[8] = [RING.cx + Math.cos(ra) * 22.9, RING.y + 1.2, RING.cz + Math.sin(ra) * 22.9];
  ORB_POS.forEach((p, i) => {
    const g = new THREE.Group(); g.position.set(...p);
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(.22, 3), orbCoreM); g.add(core);
    const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(.42, 0), orbWireM); g.add(wire);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd58a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .9 })); glow.scale.setScalar(2.2); g.add(glow);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.05, .3, 14, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd58a, transparent: true, opacity: .1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.y = 7; g.add(beam);
    g.visible = !ST.orbs[i]; scene.add(g); orbs.push({ g, wire, base: p[1], i });
  });
}
const bursts = [];
function burst(pos, col = 0xffd58a, n = 50) {
  const g = new THREE.BufferGeometry(), arr = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) { arr.set([pos.x, pos.y, pos.z], i * 3); const v = new THREE.Vector3(Math.random() - .5, Math.random() * .9 + .2, Math.random() - .5).normalize().multiplyScalar(2 + Math.random() * 3); vel.push(v); }
  g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const m = new THREE.PointsMaterial({ color: col, size: .16, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(g, m); (cur === 'city' ? scene : OF.scene).add(pts); bursts.push({ pts, vel, t: 0 });
}
function updateOrbs(t, dt) {
  for (const o of orbs) {
    if (!o.g.visible) continue;
    o.g.position.y = o.base + Math.sin(t * 2 + o.i) * .15; o.wire.rotation.y = t * 1.2 + o.i; o.wire.rotation.x = t * .7;
    if (player && cur === 'city' && inGame && !ride) {
      const pp = player.g.position; if (Math.abs(pp.y + 1 - o.g.position.y) < 2 && Math.hypot(pp.x - o.g.position.x, pp.z - o.g.position.z) < 1.3) collectOrb(o);
    }
  }
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i]; b.t += dt; const a = b.pts.geometry.attributes.position;
    for (let k = 0; k < b.vel.length; k++) { b.vel[k].y -= 4 * dt; a.setXYZ(k, a.getX(k) + b.vel[k].x * dt, a.getY(k) + b.vel[k].y * dt, a.getZ(k) + b.vel[k].z * dt); }
    a.needsUpdate = true; b.pts.material.opacity = 1 - b.t / 1.1;
    if (b.t > 1.1) { b.pts.parent.remove(b.pts); b.pts.geometry.dispose(); bursts.splice(i, 1); }
  }
}
function collectOrb(o) {
  o.g.visible = false; ST.orbs[o.i] = 1; burst(o.g.position); snd('chime');
  const n = ST.orbs.reduce((a, b) => a + b, 0); $('orbN').textContent = n;
  $('orbs').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }], { duration: 400 });
  toast(n >= 12 ? '12 個香氣精華全部收集完成' : `收集到香氣精華 · ${n}/12`); renderQuests(); save();
}

/* ---------------- pigeons ---------------- */
const pigeons = [];
function buildPigeons() {
  const bodyM = new THREE.MeshStandardMaterial({ color: 0x8a8f98, roughness: .8 }), headM = new THREE.MeshStandardMaterial({ color: 0x5d6f78, roughness: .6 });
  const bodyG = new THREE.SphereGeometry(.14, 10, 8).scale(1, .9, 1.5), headG = new THREE.SphereGeometry(.08, 8, 6), wingG = new THREE.BoxGeometry(.32, .02, .16).translate(.16, 0, 0);
  const flocks = [[2, 14], [-22, -12], [20, 82]];
  for (const [fx, fz] of flocks) for (let i = 0; i < 8; i++) {
    const g = new THREE.Group(); const b = new THREE.Mesh(bodyG, bodyM); b.castShadow = true; g.add(b);
    const h = new THREE.Mesh(headG, headM); h.position.set(0, .12, .18); g.add(h);
    const wl = new THREE.Mesh(wingG, bodyM), wr = new THREE.Mesh(wingG, bodyM); wl.position.set(.06, .04, 0); wr.position.set(-.06, .04, 0); wr.rotation.y = PI; g.add(wl, wr);
    g.position.set(fx + (Math.random() - .5) * 5, .14, fz + (Math.random() - .5) * 5); g.rotation.y = Math.random() * 6;
    scene.add(g); pigeons.push({ g, h, wl, wr, st: 'ground', t: Math.random() * 5, v: new THREE.Vector3(), home: [fx, fz] });
  }
}
function updatePigeons(t, dt) {
  const pp = player && cur === 'city' ? player.g.position : null;
  for (const b of pigeons) {
    const g = b.g; b.t += dt;
    if (b.st === 'ground') {
      b.h.position.y = .12 - Math.max(0, Math.sin(b.t * 5 + g.id)) * .07; b.wl.rotation.z = .1; b.wr.rotation.z = -.1;
      if (Math.sin(b.t * .7 + g.id) > .97) { g.rotation.y += dt * 2; g.translateZ(dt * .4); }
      if (pp && pp.distanceTo(g.position) < (Math.hypot(player.vel.x, player.vel.z) > 3 ? 5 : 3)) { b.st = 'fly'; b.t = 0; const a = Math.atan2(g.position.x - pp.x, g.position.z - pp.z) + (Math.random() - .5); b.v.set(Math.sin(a) * 6, 4 + Math.random() * 2, Math.cos(a) * 6); if (Math.random() < .3) snd('flap'); }
    } else {
      const flap = Math.sin(b.t * 30) * .9; b.wl.rotation.z = flap; b.wr.rotation.z = -flap;
      if (b.st === 'fly') { b.v.y -= dt * .6; g.position.addScaledVector(b.v, dt); g.rotation.y = Math.atan2(b.v.x, b.v.z); if (b.t > 2.6 + Math.random()) { b.st = 'land'; const [hx, hz] = b.home; b.land = new THREE.Vector3(hx + (Math.random() - .5) * 8, .14, hz + (Math.random() - .5) * 8); } }
      else { const d = b.land.clone().sub(g.position); const L = d.length(); if (L < .3) { b.st = 'ground'; g.position.copy(b.land); } else { d.normalize().multiplyScalar(Math.min(7, L * 1.4 + 1)); b.v.lerp(d, 1 - Math.exp(-3 * dt)); g.position.addScaledVector(b.v, dt); g.rotation.y = Math.atan2(b.v.x, b.v.z); } }
    }
  }
}

/* ---------------- vehicles ---------------- */
const cars = []; let pathLen = 0, pathCum = [];
function buildVehicles() {
  const P = W.roadPath; pathCum = [0]; for (let i = 1; i <= P.length; i++) pathCum.push(pathCum[i - 1] + P[i % P.length].distanceTo(P[i - 1])); pathLen = pathCum[P.length];
  const M = (o) => new THREE.MeshStandardMaterial(o);
  const glassN = M({ color: 0x1c2428, metalness: .7, roughness: .12, emissive: 0xffd9a0, emissiveIntensity: 0 }); W.night.push({ mat: glassN, k: .8 });
  const head = M({ color: 0xfff8e8, emissive: 0xfff4d6, emissiveIntensity: .2 }); W.night.push({ mat: head, k: 4 });
  const tail = M({ color: 0x5a0d0d, emissive: 0xff2a1a, emissiveIntensity: .3 }); W.night.push({ mat: tail, k: 3 });
  const wheelG = new THREE.CylinderGeometry(.48, .48, .35, 16).rotateZ(PI / 2), tyre = M({ color: 0x141414, roughness: .8 });
  const mk = (type) => {
    const g = new THREE.Group(), wheels = [];
    const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
    if (type === 'bus') {
      const red = M({ color: 0xb5121b, roughness: .35, metalness: .2 });
      add(new THREE.BoxGeometry(2.5, 4, 10.2), red, 0, 2.35, 0);
      add(new THREE.BoxGeometry(2.54, .85, 9.6), glassN, 0, 2.05, .1); add(new THREE.BoxGeometry(2.54, .85, 9.6), glassN, 0, 3.6, .1);
      add(new THREE.BoxGeometry(2.3, .9, .05), glassN, 0, 3.6, 5.11); add(new THREE.BoxGeometry(2.3, 1.2, .05), glassN, 0, 2.1, 5.11);
      add(new THREE.BoxGeometry(1.6, .3, .06), head, 0, 4.15, 5.12);
      add(new THREE.BoxGeometry(2.52, .12, 10.22), M({ color: 0xe9dfc8 }), 0, 2.9, 0);
      for (const x of [-.9, .9]) { add(new THREE.CylinderGeometry(.16, .16, .06, 14).rotateX(PI / 2), head, x, .95, 5.12); add(new THREE.BoxGeometry(.3, .25, .05), tail, x, .95, -5.12); }
      for (let i = 0; i < 6; i++) for (const y of [2.05, 3.6]) for (const sx of [-1.27, 1.27]) add(new THREE.BoxGeometry(.06, .86, .12), red, sx, y, -4.2 + i * 1.62);
      add(new THREE.BoxGeometry(2.56, .5, 10.24), M({ color: 0x1b1b1b, roughness: .6 }), 0, .55, 0);
      const ad = new THREE.CanvasTexture(T.sign('AROMAKER LONDON', { w: 1024, h: 128, font: '600 66px "Cormorant Garamond",Georgia,serif', bg: '#10302a', fg: '#e4c98f' })); ad.colorSpace = THREE.SRGBColorSpace;
      for (const sx of [-1, 1]) { const a = add(new THREE.PlaneGeometry(5, .6), M({ map: ad, roughness: .5 }), sx * 1.262, 2.78, -.4); a.rotation.y = sx * PI / 2; }
      add(new THREE.BoxGeometry(1.6, .22, .06), M({ color: 0x111, emissive: 0xffb84a, emissiveIntensity: 1.2 }), 0, 4.15, 5.13);
      add(new THREE.BoxGeometry(2.0, .5, .08), M({ color: 0x2a2a2a, metalness: .7, roughness: .3 }), 0, .7, 5.12);
      const hub = M({ color: 0xb8b8b8, metalness: .9, roughness: .3 });
      for (const [x, z] of [[-1.15, 3.4], [1.15, 3.4], [-1.15, -3], [1.15, -3]]) { const w = add(wheelG, tyre, x, .48, z); wheels.push(w); const hb = new THREE.Mesh(new THREE.CylinderGeometry(.24, .24, .37, 12).rotateZ(PI / 2), hub); w.add(hb); }
      g.userData.len = 10.2;
    } else {
      const blk = M({ color: 0x0d0e10, roughness: .25, metalness: .5 });
      add(new THREE.BoxGeometry(1.9, .95, 4.6), blk, 0, .85, 0);
      add(new THREE.BoxGeometry(1.76, .85, 2.5), blk, 0, 1.7, -.25);
      add(new THREE.BoxGeometry(1.8, .62, 2.3), glassN, 0, 1.72, -.25);
      const taxi = M({ color: 0xffc94a, emissive: 0xffb320, emissiveIntensity: .4 }); W.night.push({ mat: taxi, k: 2.5 });
      add(new THREE.BoxGeometry(.6, .2, .25), taxi, 0, 2.2, -.1);
      for (const x of [-.65, .65]) { add(new THREE.CylinderGeometry(.14, .14, .06, 12).rotateX(PI / 2), head, x, 1, 2.31); add(new THREE.BoxGeometry(.25, .18, .05), tail, x, 1, -2.31); }
      const hub = M({ color: 0xb8b8b8, metalness: .9, roughness: .3 });
      for (const [x, z] of [[-.9, 1.45], [.9, 1.45], [-.9, -1.45], [.9, -1.45]]) { const w = add(wheelG, tyre, x, .4, z); w.scale.setScalar(.84); wheels.push(w); w.add(new THREE.Mesh(new THREE.CylinderGeometry(.26, .26, .37, 12).rotateZ(PI / 2), hub)); }
      add(new THREE.BoxGeometry(1.2, .45, .06), M({ color: 0x8a8a8a, metalness: .9, roughness: .25 }), 0, .85, 2.31);
      g.userData.len = 4.6;
    }
    scene.add(g); return { g, wheels, s: 0, v: 0, max: type === 'bus' ? 6.5 : 8.5, type };
  };
  [['bus', 0], ['cab', .2], ['cab', .45], ['cab', .7], ['bus', .58]].forEach(([t, f]) => { const c = mk(t); c.s = f * pathLen; cars.push(c); });
}
function pathAt(s) {
  s = ((s % pathLen) + pathLen) % pathLen; let lo = 0, hi = pathCum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pathCum[m] <= s) lo = m; else hi = m; }
  const P = W.roadPath, a = P[lo % P.length], b = P[(lo + 1) % P.length], t = (s - pathCum[lo]) / (pathCum[lo + 1] - pathCum[lo]);
  return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), yaw: Math.atan2(b.x - a.x, b.z - a.z) };
}
function updateVehicles(dt) {
  const agents = []; if (player && cur === 'city') agents.push(player.g.position); for (const n of npcs) if (n.active) agents.push(n.g.position);
  for (const c of cars) {
    let target = c.max; const p = pathAt(c.s), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), L = c.g.userData.len / 2;
    for (const a of agents) { const dx = a.x - p.x, dz = a.z - p.z, ahead = dx * fx + dz * fz, lat = Math.abs(dx * fz - dz * fx); if (ahead > 0 && ahead < L + 7 && lat < 2.4) target = Math.min(target, Math.max(0, (ahead - L - 1.8) * 1.2)); }
    for (const o of cars) { if (o === c) continue; let gap = ((o.s - c.s) % pathLen + pathLen) % pathLen - (o.g.userData.len + c.g.userData.len) / 2; if (gap < 12) target = Math.min(target, Math.max(0, (gap - 2.5) * .9)); }
    c.v = damp(c.v, target, target < c.v ? 4 : 1.2, dt); c.s += c.v * dt;
    const q = pathAt(c.s); c.g.position.set(q.x, 0, q.z);
    let dy = q.yaw - c.g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); c.g.rotation.y += dy * (1 - Math.exp(-8 * dt));
    for (const w of c.wheels) w.rotation.x += c.v * dt / .45;
    if (player && cur === 'city') { const pp = player.g.position, dx = pp.x - q.x, dz = pp.z - q.z, cy = Math.cos(c.g.rotation.y), sy = Math.sin(c.g.rotation.y); const lx = dx * cy - dz * sy, lz = dx * sy + dz * cy; const hw = c.type === 'bus' ? 1.6 : 1.3; if (Math.abs(lx) < hw && Math.abs(lz) < L + .4 && pp.y < 3) { const px = lx > 0 ? hw : -hw; pp.x = q.x + px * cy + lz * sy; pp.z = q.z - px * sy + lz * cy; } }
  }
}

/* ---------------- rain ---------------- */
const RN = 2600; const rainG = new THREE.BufferGeometry(); const rainP = new Float32Array(RN * 6);
for (let i = 0; i < RN; i++) { const x = (Math.random() - .5) * 70, y = Math.random() * 40, z = (Math.random() - .5) * 70; rainP.set([x, y, z, x + .05, y - .7, z], i * 6); }
rainG.setAttribute('position', new THREE.BufferAttribute(rainP, 3));
const rain = new THREE.LineSegments(rainG, new THREE.LineBasicMaterial({ color: 0xaebfcc, transparent: true, opacity: .35, depthWrite: false })); rain.frustumCulled = false; rain.visible = false; scene.add(rain);
function updateRain(dt) {
  if (!rain.visible) return; rain.position.set(camera.position.x, 0, camera.position.z);
  const a = rainG.attributes.position.array; const fall = 24 * dt;
  for (let i = 0; i < RN; i++) { const k = i * 6; a[k + 1] -= fall; a[k + 4] -= fall; if (a[k + 4] < camera.position.y - 20 || a[k + 4] < 0) { const y = camera.position.y + 18 + Math.random() * 8; a[k + 1] = y; a[k + 4] = y - .7; } }
  rainG.attributes.position.needsUpdate = true;
}

/* ---------------- time of day ---------------- */
const sunDir = new THREE.Vector3(), lightDir = new THREE.Vector3(0, 1, 0); let nightF = 0;
const C = (h) => new THREE.Color(h);
const FOG = { day: C(0xa9bccb), dusk: C(0xdcae86), night: C(0x101c26), rain: C(0x8a969c) };
function applyTime(h) {
  const el = Math.sin((h - 6.5) / 12 * PI) * 58, az = (h / 24) * 360 - 90;
  sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - el), THREE.MathUtils.degToRad(az));
  const day = smooth(-4, 14, el), dusk = clamp(1 - Math.abs(el - 7) / 20, 0, 1), night = 1 - smooth(-9, 3, el);
  nightF = night;
  const wx = S.wx === 'rain' ? 1 : S.wx === 'cloud' ? .6 : 0;
  for (const s of [sky, envSky]) { const u = s.material.uniforms; u.sunPosition.value.copy(sunDir); u.turbidity.value = 2.2 + wx * 9 + dusk * 3; u.rayleigh.value = .9 + dusk * 1.8 - wx * .4; u.mieCoefficient.value = .004 + wx * .012; u.mieDirectionalG.value = .82; }
  // sun / moon light
  if (el > -3) { sun.color.setRGB(1, lerp(.92, .62, dusk), lerp(.85, .42, dusk)); sun.intensity = (2.3 * day + .5 * dusk) * (1 - wx * .62); lightDir.copy(sunDir); }
  else { sun.color.set(0x9fb4ff); sun.intensity = .38 * (1 - wx * .5); lightDir.set(-sunDir.x, -sunDir.y, -sunDir.z); }
  hemi.intensity = (.16 + .34 * day) * (1 - wx * .2) + .16 * night + .14 * dusk; hemi.color.setRGB(lerp(.55, .8, day), lerp(.62, .88, day), lerp(.85, 1, day));
  const fc = new THREE.Color().copy(FOG.day).lerp(FOG.dusk, dusk * .75).lerp(FOG.night, night).lerp(FOG.rain, wx * (1 - night * .7) * .8);
  cloudM.uniforms.uCov.value = .5 + wx * .42; cloudM.uniforms.uOp.value = 1 - night * .75;
  cloudM.uniforms.uLit.value.setRGB(lerp(1, 1, dusk), lerp(1, .78, dusk), lerp(1, .62, dusk)).multiplyScalar(.25 + .8 * day + .25 * dusk);
  cloudM.uniforms.uShade.value.setRGB(.55, .6, .68).multiplyScalar(.15 + .75 * day).lerp(fc, .35);
  grade.uniforms.uWarm.value = .025 * dusk - .01 * night; grade.uniforms.uSat.value = 1.06 - wx * .12;
  scene.fog.color.copy(fc); overcast.material.color.copy(fc); overcast.material.opacity = wx * .86; overcast.visible = wx > 0; scene.fog.near = S.wx === 'rain' ? 25 : 150; scene.fog.far = S.wx === 'rain' ? 280 : S.wx === 'cloud' ? 600 : 1200;
  renderer.toneMappingExposure = cur === 'office' ? .68 : .72 + night * .3 + wx * .12;
  starM.opacity = night * (1 - wx); moon.material.opacity = night * (1 - wx * .8); moon.position.copy(sunDir).multiplyScalar(-2600);
  for (const n of W.night) n.mat.emissiveIntensity = (n.mat.userData.d0 ??= n.mat.emissiveIntensity) * (1 - night) + n.k * night;
  for (const l of nightLights) l.intensity = night * 26;
  const wet = S.wx === 'rain'; for (const m of W.wet) { m.roughness = wet ? .32 : .86; m.color.setScalar(wet ? .72 : 1); m.envMapIntensity = wet ? 1.4 : 1; }
  rain.visible = wet; $('wx').textContent = { clear: '晴', cloud: '陰', rain: '雨' }[S.wx];
  const key = Math.round(h * 6) + S.wx;
  if (key !== lastEnvKey) { lastEnvKey = key; const old = envRT; envRT = pmrem.fromScene(envScene, 0, 1, 8000); scene.environment = envRT.texture; scene.environmentIntensity = .22 + .45 * day; if (old) old.dispose(); }
  if (OF.viewM) { OF.viewM.map = night > .5 ? OF.nightP : OF.dayP; OF.viewM.color.setScalar(.45 + .55 * Math.max(day, night)); OF.sun.intensity = 1.1 * day + .1; }
  // clock face
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
  if (mm !== lastMin && W.clockTex) { lastMin = mm; W.clockTex.image = T.clockFace(hh, mm); W.clockTex.needsUpdate = true; $('clockT').textContent = `倫敦 ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`; if (mm === 0 && hh !== lastBell && inGame && cur === 'city') { lastBell = hh; bell(Math.min(4, hh % 12 || 12)); } }
}
let lastMin = -1, lastBell = -1;
const TMODES = [['auto', '自動日景'], [8.2, '清晨'], [13, '午後'], [17.4, '黃昏'], [21.8, '夜晚']];
function tmodeLabel() { const m = TMODES.find(x => x[0] === S.tmode) || TMODES[0]; $('timeLbl').textContent = m[1]; }
$('bTime').onclick = () => { const i = TMODES.findIndex(x => x[0] === S.tmode); const n = TMODES[(i + 1) % TMODES.length]; S.tmode = n[0]; if (n[0] !== 'auto') S.t = n[0]; tmodeLabel(); applyTime(S.t); save(); toast(`時段：${n[1]}`); };

/* ---------------- interactions ---------------- */
let eleanor, florist;
const INTER = [];
function addInter(o) { INTER.push(o); }
let nearI = null;
function updateInteract() {
  nearI = null; let best = 1e9;
  if (player && inGame && !ride && !dlgOpen && !panelOpen()) {
    const p = player.g.position;
    for (const it of INTER) { if (it.scene !== cur || (it.ok && !it.ok())) continue; const q = it.pos(); if (Math.abs(q.y - p.y) > 3) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < it.r && d < best) { best = d; nearI = it; } }
  }
  const pr = $('prompt');
  if (nearI) { $('promptT').textContent = nearI.label(); pr.querySelector('kbd').textContent = TOUCH ? '●' : 'E'; pr.style.opacity = 1; pr.style.pointerEvents = 'auto'; }
  else { pr.style.opacity = 0; pr.style.pointerEvents = 'none'; }
  $('bAct').style.opacity = nearI || dlgOpen ? 1 : .45;
}
$('prompt').onclick = () => interact();
function interact() { if (nearI) { snd('click'); nearI.act(); } }

/* ---------------- dialogue ---------------- */
let dlgOpen = false, dlgQ = [], dlgFull = '', dlgShown = 0, dlgCur = null;
function say(who, role, lines, choices) { dlgQ = lines.slice(); dlgCur = { who, role, choices }; dlgOpen = true; $('dlg').classList.remove('hide'); document.body.classList.add('talk'); $('dWho').innerHTML = ''; $('dWho').append(who, Object.assign(document.createElement('small'), { textContent: role })); nextLine(); }
function nextLine() { dlgFull = dlgQ.shift(); dlgShown = 0; $('dTxt').textContent = ''; renderChoices(); }
function renderChoices() {
  const ch = $('dCh'); ch.innerHTML = '';
  if (dlgShown < dlgFull.length) return;
  if (dlgQ.length) { const b = mkBtn('繼續', true); b.onclick = () => nextLine(); ch.append(b); return; }
  const cs = dlgCur.choices || [{ t: '好的' }];
  for (const c of cs) { const b = mkBtn(c.t, c.pri !== false && cs.length === 1 || c.pri); b.onclick = () => { closeDlg(); c.fn && c.fn(); }; ch.append(b); }
}
function mkBtn(t, pri) { const b = document.createElement('button'); b.textContent = t; if (pri) b.className = 'pri'; return b; }
function dlgAdvance() { if (dlgShown < dlgFull.length) { dlgShown = dlgFull.length; $('dTxt').textContent = dlgFull; renderChoices(); } else { const b = $('dCh').querySelector('button'); b && b.click(); } }
$('dTxt').onclick = dlgAdvance;
function closeDlg() { dlgOpen = false; $('dlg').classList.add('hide'); document.body.classList.remove('talk'); }
function updateDlg(dt) { if (!dlgOpen || dlgShown >= dlgFull.length) return; const before = Math.floor(dlgShown); dlgShown = Math.min(dlgFull.length, dlgShown + dt * 38); if (Math.floor(dlgShown) !== before) { $('dTxt').textContent = dlgFull.slice(0, Math.floor(dlgShown)); if (dlgShown >= dlgFull.length) renderChoices(); } }

/* ---------------- quests ---------------- */
function questList() {
  const n = ST.orbs.reduce((a, b) => a + b, 0);
  return [
    { t: '與禮賓 Eleanor 交談', done: ST.talked, tg: () => W.spots.flagship.clone().add(new THREE.Vector3(2, 0, 1.5)) },
    { t: `收集香氣精華 ${n}/12`, done: n >= 12, tg: () => { let b = null, bd = 1e9; const pp = player ? player.g.position : new THREE.Vector3(); for (const o of orbs) if (o.g.visible) { const d = o.g.position.distanceTo(pp); if (d < bd) { bd = d; b = o.g.position; } } return b; } },
    { t: '在倫敦花店挑選一束花', done: ST.bouquet, tg: () => W.spots.florist },
    { t: '搭玻璃電梯登上空中環廊', done: ST.sky, tg: () => W.spots.elevator },
    { t: '參觀 AROMAKER 總部辦公室', done: ST.office, tg: () => W.spots.officeDoor },
  ];
}
let curQ = null;
function renderQuests() {
  const q = questList(); curQ = q.find(x => !x.done) || null;
  $('qList').innerHTML = ''; q.forEach(x => { const li = document.createElement('li'); if (x.done) li.className = 'done'; else if (x === curQ) li.className = 'cur'; const i = document.createElement('i'); const s = document.createElement('span'); s.textContent = x.t; li.append(i, s); $('qList').append(li); });
  $('qmin').textContent = `${q.filter(x => x.done).length}/5`;
  $('orbN').textContent = ST.orbs.reduce((a, b) => a + b, 0);
  if (!curQ && !ST.badge && inGame) { ST.badge = true; save(); setTimeout(showBadge, 900); }
}
function showBadge() { $('badge').classList.remove('hide'); snd('fanfare'); if (player) for (let i = 0; i < 4; i++) setTimeout(() => burst(player.g.position.clone().add(new THREE.Vector3(0, 1.6, 0)), 0xffe2a0, 70), i * 220); }
$('bBadge').onclick = () => $('badge').classList.add('hide');
// quest marker
const markTex = new THREE.CanvasTexture(T.canvas(128, 160, (g) => { g.fillStyle = '#f1dfb4'; g.strokeStyle = '#3a2a0c'; g.lineWidth = 6; g.beginPath(); g.moveTo(64, 150); g.lineTo(18, 70); g.quadraticCurveTo(64, -10, 110, 70); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#3a2a0c'; g.beginPath(); g.arc(64, 62, 18, 0, 7); g.fill(); }));
markTex.colorSpace = THREE.SRGBColorSpace;
const marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: markTex, depthTest: false, transparent: true, fog: false })); marker.scale.set(1.1, 1.4, 1); marker.renderOrder = 20; scene.add(marker);
function updateMarker(t) {
  const tg = curQ && cur === 'city' && inGame ? curQ.tg() : null;
  marker.visible = !!tg; if (!tg) return;
  const d = player.g.position.distanceTo(tg); marker.position.set(tg.x, (tg.y || 0) + 3.4 + Math.sin(t * 3) * .15, tg.z);
  const s = clamp(d / 18, 1, 4); marker.scale.set(1.1 * s, 1.4 * s, 1); marker.material.opacity = clamp((d - 2) / 4, 0, 1);
}

/* ---------------- panels ---------------- */
const PANELS = ['pMap', 'pSet', 'pShop'];
function panelOpen() { return PANELS.some(p => !$(p).classList.contains('hide')); }
function togglePanel(id) { const open = $(id).classList.contains('hide'); closePanels(); if (open) { $(id).classList.remove('hide'); $('scrim').classList.remove('hide'); if (id === 'pMap') drawMap(); if (id === 'pSet') syncSet(); snd('click'); } }
function closePanels() { PANELS.forEach(p => $(p).classList.add('hide')); $('scrim').classList.add('hide'); }
document.querySelectorAll('[data-close]').forEach(b => b.onclick = closePanels); $('scrim').onclick = closePanels;
$('bMap').onclick = () => togglePanel('pMap'); $('bSet').onclick = () => togglePanel('pSet');

function seg(id, key, fn) { $(id).querySelectorAll('button').forEach(b => b.onclick = () => { S[key] = b.dataset.v; syncSet(); fn && fn(); save(); }); }
function syncSet() { for (const [id, k] of [['sChar', 'char'], ['sAcc', 'acc'], ['sWx', 'wx'], ['sQ', 'q'], ['sSnd', 'snd']]) $(id).querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === S[k])); }
seg('sChar', 'char', () => { if (player && packLoaded) { const p = player.g.position.clone(), f = player.face, ring = player.onRing; spawnPlayer(); player.onRing = ring; placePlayer(p.x, p.z, f, cur); if (ring) { player.g.position.y = player.y = RING.y; } } });
seg('sAcc', 'acc', applyAccent); seg('sWx', 'wx', () => applyTime(S.t)); seg('sQ', 'q', applyQuality); seg('sSnd', 'snd', () => { if (AC) master.gain.value = S.snd === 'on' ? .9 : 0; });
$('bReset').onclick = () => { ST = { talked: false, orbs: Array(12).fill(0), bouquet: false, sky: false, office: false, badge: false, wish: [] }; orbs.forEach(o => o.g.visible = true); renderQuests(); save(); toast('遊戲進度已重設'); };
$('bTitle').onclick = () => { closePanels(); toTitle(); };
function applyAccent() { const a = goldTint[S.acc]; for (const m of W.gold) m.color.setHex(a[0]); document.documentElement.style.setProperty('--gold', a[1]); document.documentElement.style.setProperty('--gold2', a[2]); }
function applyQuality() { const q = QUAL[S.q]; resize(); sun.shadow.mapSize.set(q.sh, q.sh); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } applyNpcCount(); }

/* ---------------- map ---------------- */
const MAPB = { x0: -108, x1: 120, z0: -135, z1: 160 };
let mapBase = null;
function buildMapBase() {
  const sc = 3, w = (MAPB.x1 - MAPB.x0) * sc, h = (MAPB.z1 - MAPB.z0) * sc;
  mapBase = T.canvas(w, h, (g) => {
    const X = (x) => (x - MAPB.x0) * sc, Z = (z) => (z - MAPB.z0) * sc;
    g.fillStyle = '#d9d0bd'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7fa3a6'; g.fillRect(0, Z(92.4), w, Z(139.6) - Z(92.4));
    g.fillStyle = '#c7bca6'; g.fillRect(X(-7), Z(92), 14 * sc, 48 * sc);
    g.strokeStyle = '#8c8578'; g.lineWidth = 7 * sc; g.lineJoin = 'round'; g.beginPath(); W.roadPath.forEach((p, i) => i ? g.lineTo(X(p.x), Z(p.z)) : g.moveTo(X(p.x), Z(p.z))); g.closePath(); g.stroke();
    g.fillStyle = '#9bb07c'; for (const [x, z] of W.treePos) { g.beginPath(); g.arc(X(x), Z(z), 2.2 * sc, 0, 7); g.fill(); }
    g.fillStyle = '#b5a68a'; for (const b of W.colliders) if (b.y1 > 3.5) g.fillRect(X(b.x0), Z(b.z0), (b.x1 - b.x0) * sc, (b.z1 - b.z0) * sc);
    g.fillStyle = 'rgba(140,175,170,.55)'; g.fillRect(X(40), Z(-36), 30 * sc, 22 * sc);
    g.strokeStyle = '#c9a465'; g.lineWidth = 3.4 * sc; g.beginPath(); g.arc(X(RING.cx), Z(RING.cz), 22.9 * sc, 0, 7); g.stroke();
    g.fillStyle = '#1c3c35'; g.fillRect(X(-15), Z(-75), 38 * sc, 26 * sc);
    g.fillStyle = '#7fa3a6'; g.beginPath(); g.arc(X(-5), Z(6), 5.5 * sc, 0, 7); g.fill();
  });
}
const POIS = [
  ['廣場噴泉', 'city', -5, 14, PI], ['AROMAKER 旗艦店', 'city', 4.6, -44.6, PI], ['空中環廊電梯', 'city', -14.5, -39, PI * .8], ['倫敦花店', 'city', 36.5, 10, -PI / 2],
  ['Botanica 溫室', 'city', 35, -25, -PI / 2], ['西敏鐘樓', 'city', 62, -54, PI], ['皇家宮殿', 'city', -58, -86, PI], ['購物拱廊', 'city', -51.5, -4, 0], ['Crown & Rose 酒吧', 'city', -48.5, 68, -PI / 2], ['St James\'s 車站', 'city', -27, 60, PI / 2], ['泰晤士河畔', 'city', 0, 86, 0], ['倫敦塔橋', 'city', 0, 116, 0], ['總部辦公室', 'office'],
];
function drawMap() {
  const cv = $('mapCv'), g = cv.getContext('2d'), w = cv.width, h = cv.height;
  g.fillStyle = '#1b2b26'; g.fillRect(0, 0, w, h);
  const s = Math.min(w / mapBase.width, h / mapBase.height), ox = (w - mapBase.width * s) / 2, oy = (h - mapBase.height * s) / 2;
  g.drawImage(mapBase, ox, oy, mapBase.width * s, mapBase.height * s);
  const X = (x) => ox + (x - MAPB.x0) * 3 * s, Z = (z) => oy + (z - MAPB.z0) * 3 * s;
  cv._xf = { X, Z };
  for (const o of orbs) if (o.g.visible) { g.fillStyle = '#e8b85a'; g.strokeStyle = '#4a3410'; g.lineWidth = 2; g.beginPath(); g.arc(X(o.g.position.x), Z(o.g.position.z), 6, 0, 7); g.fill(); g.stroke(); }
  g.font = '600 19px "Noto Sans TC"'; g.textAlign = 'center';
  for (const p of POIS) { if (p[1] !== 'city') continue; const x = X(p[2]), y = Z(p[3]); g.fillStyle = '#10302a'; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); g.fillStyle = '#f1dfb4'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill();
    g.lineWidth = 5; g.strokeStyle = 'rgba(16,48,42,.85)'; g.strokeText(p[0], x, y - 14); g.fillStyle = '#fff7e4'; g.fillText(p[0], x, y - 14); }
  if (player && cur === 'city') { const pp = player.g.position; g.save(); g.translate(X(pp.x), Z(pp.z)); g.rotate(-player.face + PI); g.fillStyle = '#c0392b'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -14); g.lineTo(10, 10); g.lineTo(0, 5); g.lineTo(-10, 10); g.closePath(); g.fill(); g.stroke(); g.restore(); }
}
$('mapCv').addEventListener('click', (e) => {
  const cv = $('mapCv'), r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * cv.width / r.width, y = (e.clientY - r.top) * cv.height / r.height;
  let best = null, bd = 40; for (const p of POIS) { if (p[1] !== 'city') continue; const d = Math.hypot(cv._xf.X(p[2]) - x, cv._xf.Z(p[3]) - y); if (d < bd) { bd = d; best = p; } }
  if (best) travel(best);
});
function buildPoiList() { const l = $('poiList'); POIS.forEach(p => { const b = document.createElement('button'); b.textContent = p[0]; b.onclick = () => travel(p); l.append(b); }); }
function travel(p) {
  closePanels(); closeDlg();
  fadeTo(() => {
    if (!inGame) startGame(true);
    if (p[1] === 'office') { enterOffice(); return; }
    if (cur === 'office') { setScene('city'); }
    player.onRing = false; ride = null; W.cab.position.y = .1;
    placePlayer(p[2], p[3], p[4], 'city'); toast(p[0]);
  });
}
// minimap
function drawMini() {
  const cv = $('miniCv'), g = cv.getContext('2d'), w = cv.width;
  g.save(); g.clearRect(0, 0, w, w); g.fillStyle = '#d9d0bd'; g.fillRect(0, 0, w, w);
  if (cur === 'city' && player) {
    const pp = player.g.position, sc = 1.9;
    g.translate(w / 2, w / 2); g.rotate(camYaw); g.scale(sc / 3, sc / 3);
    g.drawImage(mapBase, -(pp.x - MAPB.x0) * 3, -(pp.z - MAPB.z0) * 3);
    g.setTransform(1, 0, 0, 1, 0, 0); g.translate(w / 2, w / 2); g.rotate(camYaw);
    for (const o of orbs) if (o.g.visible) { const dx = (o.g.position.x - pp.x) * sc, dz = (o.g.position.z - pp.z) * sc; if (Math.hypot(dx, dz) < w / 2 - 8) { g.fillStyle = '#e8b85a'; g.strokeStyle = '#4a3410'; g.lineWidth = 2; g.beginPath(); g.arc(dx, dz, 5, 0, 7); g.fill(); g.stroke(); } }
    const tg = curQ && curQ.tg(); if (tg) { let dx = (tg.x - pp.x) * sc, dz = (tg.z - pp.z) * sc; const m = Math.hypot(dx, dz), R = w / 2 - 12; if (m > R) { dx *= R / m; dz *= R / m; } g.fillStyle = '#10302a'; g.beginPath(); g.arc(dx, dz, 7, 0, 7); g.fill(); g.fillStyle = '#f1dfb4'; g.beginPath(); g.arc(dx, dz, 3.5, 0, 7); g.fill(); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.translate(w / 2, w / 2); g.rotate(camYaw + PI - player.face);
    g.fillStyle = '#c0392b'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -12); g.lineTo(9, 9); g.lineTo(0, 4); g.lineTo(-9, 9); g.closePath(); g.fill(); g.stroke();
  } else { g.fillStyle = '#10302a'; g.fillRect(0, 0, w, w); g.fillStyle = '#f1dfb4'; g.font = '600 26px "Noto Sans TC"'; g.textAlign = 'center'; g.fillText('總部辦公室', w / 2, w / 2 + 8); }
  g.restore();
}

/* ---------------- shop / florist ---------------- */
const BOTTLES = [['No.01 Mayfair Amber', '琥珀・雪松・香草', '#d9a35a'], ['No.02 Kensington Rose', '玫瑰・荔枝・白麝香', '#e7a3b0'], ['No.03 Thames Mist', '海鹽・鼠尾草・葡萄柚', '#9cc4c8'], ['No.04 Soho Noir', '黑胡椒・皮革・廣藿香', '#4b3d3a'], ['No.05 Hyde Park Fig', '無花果・綠葉・杉木', '#8fae7a'], ['No.06 Chelsea Iris', '鳶尾・紫羅蘭・麂皮', '#b6a4d4']];
const BOUQ = [['白色英式玫瑰', '十二朵大衛奧斯汀白玫瑰', '#f6f1ea'], ['粉色芍藥', '當季芍藥與尤加利葉', '#eeb3c2'], ['倫敦野花', '矢車菊、洋甘菊與薰衣草', '#a9a0d8']];
function bottleSVG(col) { return `<svg viewBox="0 0 80 100" width="70" height="88"><rect x="33" y="6" width="14" height="14" rx="2" fill="#c9a465"/><rect x="36" y="18" width="8" height="8" fill="#e8dcc0"/><rect x="16" y="26" width="48" height="66" rx="8" fill="${col}" opacity=".9"/><rect x="16" y="26" width="48" height="66" rx="8" fill="url(#gl)"/><rect x="26" y="50" width="28" height="18" fill="#fff" opacity=".85"/><text x="40" y="62" font-size="6" text-anchor="middle" fill="#333" font-family="Georgia">AROMAKER</text><defs><linearGradient id="gl" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/></linearGradient></defs></svg>`; }
function bouqSVG(col) { let s = '<svg viewBox="0 0 80 100" width="70" height="88"><path d="M28 60 L40 96 L52 60z" fill="#d9c7a0"/><path d="M40 60v34" stroke="#4c7a3a" stroke-width="2"/>'; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; s += `<circle cx="${40 + Math.cos(a) * 14}" cy="${42 + Math.sin(a) * 12}" r="9" fill="${col}" stroke="#0002"/>`; } return s + `<circle cx="40" cy="42" r="9" fill="${col}"/></svg>`; }
const STORE_ITEMS = { suit: ['海軍藍雙排扣西裝', '灰色法蘭絨背心', '牛津白襯衫'], cake: ['司康佐凝脂奶油', '伯爵茶磅蛋糕', '三層下午茶'], book: ['倫敦散步地圖集', '英國香氛史', '經典偵探小說'], shoe: ['雕花牛津鞋', '切爾西靴', '樂福鞋'], bread: ['酸種麵包', '玫瑰覆盆子塔', '奶油可頌'], ring: ['金色細戒', '珍珠耳環', '鍊條手環'], hat: ['羊毛紳士帽', '寬簷淑女帽', '格紋報童帽'], vase: ['維多利亞花瓶', '黃銅座鐘', '骨瓷茶杯組'], bag: ['皮革托特包', '手提公事包', '小羊皮手拿包'] };
function openStore(sh) {
  $('shopT').textContent = sh.name; $('shopS').textContent = `${sh.sub} · 點選加入心願單`;
  const G = $('shopG'); G.innerHTML = '';
  (STORE_ITEMS[sh.item] || []).forEach((n) => {
    const el = document.createElement('div'); el.className = 'card';
    el.innerHTML = `<div class="bt" style="background:${sh.col}"><svg viewBox="0 0 80 80" width="64" height="64"><circle cx="40" cy="40" r="26" fill="none" stroke="${sh.fg}" stroke-width="2"/><text x="40" y="47" font-size="20" text-anchor="middle" fill="${sh.fg}" font-family="Georgia">${sh.name[0]}</text></svg></div><b></b><small></small><div class="p"><span></span><button></button></div>`;
    el.querySelector('b').textContent = n; el.querySelector('small').textContent = sh.name;
    const b = el.querySelector('button'); const on = ST.wish.includes(n); b.textContent = on ? '已加入' : '加入心願單';
    b.onclick = () => { const i = ST.wish.indexOf(n); if (i < 0) ST.wish.push(n); else ST.wish.splice(i, 1); toast(i < 0 ? `已加入心願單：${n}` : '已移出心願單'); save(); openStore(sh); };
    G.append(el);
  });
  if ($('pShop').classList.contains('hide')) togglePanel('pShop');
}
function openShop(kind) {
  const isF = kind === 'florist'; $('shopT').textContent = isF ? 'The London Florist' : 'AROMAKER 旗艦店';
  $('shopS').textContent = isF ? '挑一束花帶在身上，之後會出現在你的任務紀錄裡' : '倫敦系列香水 · 點選加入心願單';
  const G = $('shopG'); G.innerHTML = '';
  (isF ? BOUQ : BOTTLES).forEach(([n, d, c]) => {
    const el = document.createElement('div'); el.className = 'card';
    el.innerHTML = `<div class="bt" style="background:${isF ? '#f3efe5' : '#0d2420'}">${isF ? bouqSVG(c) : bottleSVG(c)}</div><b></b><small></small><div class="p"><span>${isF ? '' : '50 ml'}</span><button></button></div>`;
    el.querySelector('b').textContent = n; el.querySelector('small').textContent = d;
    const b = el.querySelector('button'); const on = isF ? ST.bouquetName === n : ST.wish.includes(n); b.textContent = isF ? (on ? '已選擇' : '選這束') : (on ? '已加入' : '加入心願單');
    b.onclick = () => { if (isF) { ST.bouquet = true; ST.bouquetName = n; toast(`你挑了「${n}」`); snd('chime'); renderQuests(); } else { const i = ST.wish.indexOf(n); if (i < 0) ST.wish.push(n); else ST.wish.splice(i, 1); toast(i < 0 ? `已加入心願單：${n}` : '已移出心願單'); } save(); openShop(kind); };
    G.append(el);
  });
  if ($('pShop').classList.contains('hide')) togglePanel('pShop');
}

/* ---------------- scenes ---------------- */
function setScene(sc) {
  cur = sc; const s = sc === 'city' ? scene : OF.scene;
  renderPass.scene = s; gtao.scene = s;
  if (sc === 'office') { sun.castShadow = false; } else { sun.castShadow = true; }
}
function enterOffice() {
  if (player.g.parent) player.g.parent.remove(player.g);
  player.onRing = false;
  placePlayer(OF.spawn.x, OF.spawn.z, PI, 'office');
  camPitch = .25; camDist = Math.min(camDist, 4);
  if (!ST.office) { ST.office = true; renderQuests(); save(); setTimeout(() => toast('任務完成：參觀 AROMAKER 總部辦公室'), 500); }
}
function exitOffice() { fadeTo(() => { if (player.g.parent) player.g.parent.remove(player.g); placePlayer(W.spots.officeDoor.x + 1.5, W.spots.officeDoor.z, PI / 2, 'city'); }); }

function fadeTo(fn) { const f = $('fade'); f.classList.add('on'); setTimeout(() => { fn(); setTimeout(() => f.classList.remove('on'), 120); }, 460); }
let toastT = 0;
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600); }

/* ---------------- elevator ride ---------------- */
function startRide(up) {
  ride = { t: 0, up, dur: 5 }; player.vel.set(0, 0, 0);
  player.g.position.set(ELEV.x, up ? .2 : RING.y, ELEV.z); player.face = W.ringAng + PI;
  snd('lift');
}
function updateRide(dt) {
  if (!ride) return; ride.t += dt; const k = smooth(0, 1, ride.t / ride.dur);
  const y = ride.up ? lerp(.2, RING.y, k) : lerp(RING.y, .2, k);
  W.cab.position.y = y - .1; player.g.position.set(ELEV.x, y, ELEV.z); player.y = y;
  camYaw += dt * .35;
  if (ride.t >= ride.dur) {
    const up = ride.up; ride = null;
    if (up) { player.onRing = true; const s = W.spots.elevTop; player.g.position.set(s.x, RING.y, s.z); player.y = RING.y; player.face = W.ringAng + PI; if (!ST.sky) { ST.sky = true; renderQuests(); save(); toast('任務完成：登上空中環廊'); } else toast('空中環廊 · 24 公尺'); }
    else { player.onRing = false; const s = W.spots.elevator; player.g.position.set(s.x, 0, s.z); player.y = 0; }
  }
}

/* ---------------- audio ---------------- */
let AC = null, master, ambG, rainG2, birdT = 0;
function ensureAudio() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  master = AC.createGain(); master.gain.value = S.snd === 'on' ? .9 : 0; master.connect(AC.destination);
  const noise = (sec) => { const b = AC.createBuffer(1, AC.sampleRate * sec, AC.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = (l + .02 * w) / 1.02; d[i] = l * 3.5; } return b; };
  const white = (sec) => { const b = AC.createBuffer(1, AC.sampleRate * sec, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
  const src = AC.createBufferSource(); src.buffer = noise(4); src.loop = true; const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; ambG = AC.createGain(); ambG.gain.value = .12; src.connect(lp).connect(ambG).connect(master); src.start();
  const rs = AC.createBufferSource(); rs.buffer = white(3); rs.loop = true; const hp = AC.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800; rainG2 = AC.createGain(); rainG2.gain.value = 0; rs.connect(hp).connect(rainG2).connect(master); rs.start();
  AC._white = white(.3);
}
function tone(f, t0, dur, type = 'sine', vol = .2, dest = master) { const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + .01); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur); o.connect(g).connect(dest); o.start(t0); o.stop(t0 + dur + .05); }
function snd(k, v = 1) {
  if (!AC || S.snd !== 'on') return; const t = AC.currentTime;
  if (k === 'step') { const s = AC.createBufferSource(); s.buffer = AC._white; const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 500; f.Q.value = 1.2; const g = AC.createGain(); g.gain.setValueAtTime(.12 * v, t); g.gain.exponentialRampToValueAtTime(.001, t + .09); s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + .1); }
  if (k === 'chime') [1318, 1760, 2093, 2637].forEach((f, i) => tone(f, t + i * .07, .9, 'sine', .12));
  if (k === 'click') tone(880, t, .08, 'triangle', .06);
  if (k === 'jump') tone(320, t, .12, 'triangle', .05);
  if (k === 'land') tone(120, t, .12, 'sine', .12);
  if (k === 'flap') { for (let i = 0; i < 6; i++) { const s = AC.createBufferSource(); s.buffer = AC._white; const g = AC.createGain(); g.gain.setValueAtTime(.05, t + i * .06); g.gain.exponentialRampToValueAtTime(.001, t + i * .06 + .05); s.connect(g).connect(master); s.start(t + i * .06); s.stop(t + i * .06 + .06); } }
  if (k === 'lift') { [523, 659, 784].forEach((f, i) => tone(f, t + i * .18, 1.2, 'sine', .08)); }
  if (k === 'fanfare') [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, t + i * .14, .8, 'triangle', .09));
}
function bell(n) { if (!AC || S.snd !== 'on') return; const t = AC.currentTime; for (let i = 0; i < n; i++) { const t0 = t + i * 2.4; [164.8, 329.6, 392, 494, 659].forEach((f, k) => tone(f, t0, 4 - k * .5, 'sine', [.16, .08, .05, .04, .03][k])); } }
function updateAudio(dt) {
  if (!AC) return;
  const dayish = 1 - nightF;
  ambG.gain.value = damp(ambG.gain.value, cur === 'city' ? .1 + .05 * dayish : .03, 2, dt);
  rainG2.gain.value = damp(rainG2.gain.value, S.wx === 'rain' && cur === 'city' ? .06 : 0, 2, dt);
  birdT -= dt; if (birdT < 0 && cur === 'city' && dayish > .5 && S.wx !== 'rain' && S.snd === 'on') { birdT = 3 + Math.random() * 6; const t = AC.currentTime, f = 2400 + Math.random() * 1500; for (let i = 0; i < 3; i++) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(f, t + i * .12); o.frequency.exponentialRampToValueAtTime(f * 1.4, t + i * .12 + .08); g.gain.setValueAtTime(.0001, t + i * .12); g.gain.linearRampToValueAtTime(.025, t + i * .12 + .02); g.gain.exponentialRampToValueAtTime(.0001, t + i * .12 + .1); o.connect(g).connect(master); o.start(t + i * .12); o.stop(t + i * .12 + .12); } }
}

/* ---------------- title / game flow ---------------- */
let titleT = 0;
function updateLoad() { $('loadTxt').textContent = worldReady ? 'WASD／搖桿步行 · F 表情 · 進度存於此瀏覽器' : '正在建造倫敦…'; $('prog').firstElementChild.style.width = worldReady ? '100%' : '40%'; if (worldReady) $('prog').style.opacity = 0; }
let pendingStart = null;
function startGame(fromTravel, opts = {}) {
  if (!worldReady) { pendingStart = () => startGame(fromTravel, opts); $('bEnter').textContent = '載入中…'; return; }
  pendingStart = null; $('bEnter').textContent = '進入世界';
  ensureAudio(); inGame = true;
  $('title').classList.add('hide'); $('hud').classList.remove('hide');
  if (TOUCH) { $('joy').classList.remove('hide'); $('tbtn').classList.remove('hide'); }
  if (!player) spawnPlayer();
  if (opts.office) { fadeTo(() => enterOffice()); renderQuests(); return; }
  if (!fromTravel) {
    player.onRing = false;
    if (savedPos && !opts.fresh) placePlayer(savedPos[0], savedPos[1], savedPos[2] || PI, 'city'); else placePlayer(-2, 26, PI, 'city');
    camPitch = .3;
    if (!ST.talked) setTimeout(() => toast('前往 AROMAKER 旗艦店門口，找禮賓 Eleanor'), 1200);
  }
  renderQuests();
}
function toTitle() { inGame = false; if (cur === 'office') { if (player.g.parent) player.g.parent.remove(player.g); setScene('city'); } $('title').classList.remove('hide'); $('hud').classList.add('hide'); $('joy').classList.add('hide'); $('tbtn').classList.add('hide'); closeDlg(); save(); }
$('bEnter').onclick = () => startGame(false);
$('bOffice').onclick = () => startGame(false, { office: true });
$('trips').onclick = () => $('tripMenu').classList.toggle('hide');
$('tripMenu').querySelectorAll('button').forEach(b => b.onclick = () => {
  const k = b.dataset.trip;
  if (k === 'night') { S.tmode = 21.6; S.t = 21.6; tmodeLabel(); applyTime(S.t); }
  if (k === 'rain') { S.wx = 'rain'; applyTime(S.t); }
  if (k === 'hunt') { ST.talked = true; }
  save(); $('tripMenu').classList.add('hide'); startGame(false, { fresh: k === 'hunt' });
  if (k === 'hunt') setTimeout(() => toast('香氣尋寶開始：跟著金色光柱找精華'), 900);
});

/* ---------------- main loop ---------------- */
const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 1 / 20), t = clock.elapsedTime; frameNo++;
  if (S.tmode === 'auto') { S.t = (S.t + dt * 24 / 600) % 24; }
  if (frameNo % 3 === 0 || S.tmode !== 'auto') applyTime(S.t);
  overcast.position.copy(camera.position); cloudM.uniforms.uTime.value = t; clouds.position.x = camera.position.x; clouds.position.z = camera.position.z;
  for (const a of W.anim) a(t, dt);
  for (const m of W.waterMats) { m.normalMap.offset.x = t * .012; m.normalMap.offset.y = t * .02; }
  if (worldReady) {
    if (inGame && player) { updateRide(dt); updatePlayer(dt); updateCamera(dt); }
    else { titleT += dt; const a = titleT * .04 + .9; camera.position.set(4 + Math.sin(a) * 52, 9 + Math.sin(titleT * .1) * 2, 18 + Math.cos(a) * 40); camera.lookAt(4, 22, -55); camera.fov = 58; camera.updateProjectionMatrix(); }
    if (cur === 'city') { updateNPCs(dt); updateVehicles(dt); updatePigeons(t, dt); updateRain(dt); }
    for (const s of specials) { if (s.g.parent === (cur === 'city' ? scene : OF.scene)) animate(s, dt, 0, 'stand'); }
    if (cur === 'office') { for (const c of statics) if (c.g.parent === OF.scene && c.g.visible) animate(c, dt, 0, c.pose); if (frameNo % 60 === 0) updateOfficeStaff(); }
    updateHearts(dt); W.timeU && (W.timeU.value = t);
    updateOrbs(t, dt); updateMarker(t); updateInteract(); updateDlg(dt); updateAudio(dt);
    if (frameNo % 2 === 0 && inGame) drawMini();
    // shadow camera follows
    const fp = inGame && player ? player.g.position : new THREE.Vector3(0, 0, -20);
    const snap = 110 / QUAL[S.q].sh; sun.target.position.set(Math.round(fp.x / snap) * snap, 0, Math.round(fp.z / snap) * snap);
    sun.position.copy(lightDir).multiplyScalar(160).add(sun.target.position);
    if (frameNo % 120 === 0 && inGame) save();
  }
  const s = cur === 'city' ? scene : OF.scene;
  if (QUAL[S.q].bloom || QUAL[S.q].ao) composer.render(); else renderer.render(s, camera);
}

/* ---------------- boot ---------------- */
(async function boot() {
  resize();
  await fontsReady;
  buildWorld(scene);
  OF.scene = null; Object.assign(OF, buildOffice(renderer, MAT.gold));
  W.gold.push(MAT.gold);
  buildNav(); buildOrbs(); buildPigeons(); buildVehicles(); buildMapBase(); buildPoiList();
  applyAccent(); applyQuality(); tmodeLabel(); syncSet(); applyTime(S.t);
  renderer.compile(scene, camera);
  EXITS = [V2(-25, 60), V2(0, 140), V2(76, 20), V2(-48, -78), V2(76, -50), V2(-90, 86)];
  LOBBY_DOOR = V2(4, -47.6);
  LANDMARKS_T = [[V2(62, -54), PI], [V2(0, 96), 0], [V2(-58, -88.4), PI], [V2(-5, 15), PI], [V2(30, 88), .6], [V2(-14, -44), PI * .9]];
  spawnNPCs();
  eleanor = spawnSpecial({ hair: 'bun', hc: HAIRS.brown, outfit: 'dress', top: 0x1f4a3c, belt: true, heels: true, earrings: true, skin: '#eebd9c', lip: '#c9566a' }, 6.2, -45.4, 0, 'Eleanor', '禮賓');
  florist = spawnSpecial({ male: true, hair: 'short', hc: HAIRS.auburn, outfit: 'tee', top: 0x1f5a45, bottom: 0x2a3446, heels: false, shoe: 0x4a3020, skin: '#e8b896', short: true }, 42.7, 10, -PI / 2, 'Oliver', '花藝師');
  W.circles.push({ x: 6.2, z: -45.4, r: .5 });
  const staffN = [['Iris', 'AI 品牌行銷', { hair: 'long', hc: HAIRS.honey, outfit: 'suit', top: 0xece2d0, bottom: 0x22252c, legs: 'skin', heels: true, earrings: true }], ['Theo', 'AI 會員服務', { male: true, hair: 'short', hc: HAIRS.black, outfit: 'suit', top: 0x1d2a3d, bottom: 0x1f2430, heels: false, eye: ['#2d4f6b', '#7aa9c9'] }], ['Mila', 'AI 電商營運', { hair: 'bob', hc: HAIRS.black, outfit: 'dress', top: 0x6e1424, heels: true, earrings: true, skin: '#e0ad8a' }]];
  OF.staffPos.forEach(([x, z, f], i) => { const c = spawnSpecial(staffN[i][2], x, z, f, staffN[i][0], staffN[i][1], OF.scene); OF.circles.push({ x, z, r: .45 }); c.info = staffN[i]; OF.staff.push(c); });
  spawnOfficeStaff(); updateOfficeStaff();
  setupInteractions();
  renderQuests(); updateLoad();
  worldReady = true; frame();
  if (pendingStart) pendingStart();
  window.__game = { S, ST, get player() { return player; }, startGame, travel, POIS, applyTime, W, npcs, get cur() { return cur; }, interact, near: () => nearI && nearI.label(), ride: () => ride, enterOffice, setCam: (y, p, d) => { camYaw = y; camPitch = p; camDist = d; } };
})();

function setupInteractions() {
  const V = (v) => () => v;
  addInter({ scene: 'city', pos: () => eleanor.g.position, r: 2.6, label: () => '與禮賓 Eleanor 交談', act: talkEleanor });
  addInter({ scene: 'city', pos: V(W.spots.flagship), r: 2.6, label: () => '進入 AROMAKER 旗艦店', act: () => openShop('flagship') });
  addInter({ scene: 'city', pos: V(W.spots.florist), r: 3.2, label: () => '向花藝師 Oliver 挑選花束', act: () => { say('Oliver', '花藝師', ['早安！今天的花剛從哥倫比亞路花市送來。要挑哪一束？'], [{ t: '看看花束', fn: () => openShop('florist'), pri: true }, { t: '先逛逛', pri: false }]); } });
  addInter({ scene: 'city', pos: V(W.spots.elevator), r: 2.6, ok: () => !player.onRing, label: () => '搭乘玻璃電梯上空中環廊', act: () => startRide(true) });
  addInter({ scene: 'city', pos: V(W.spots.elevTop), r: 2.6, ok: () => player.onRing, label: () => '搭乘電梯回到地面', act: () => startRide(false) });
  addInter({ scene: 'city', pos: V(W.spots.officeDoor), r: 2.6, label: () => '進入 AROMAKER 總部辦公室', act: () => fadeTo(enterOffice) });
  addInter({ scene: 'city', pos: V(W.spots.phone), r: 2.2, label: () => '拿起紅色電話亭的話筒', act: () => say('話筒裡的聲音', '旗艦店專線', ['這裡是 AROMAKER LONDON 旗艦店。今晚 8 點有一場私人調香沙龍，名額保留給收集完香氣精華的旅人。'], [{ t: '記下了' }]) });
  addInter({ scene: 'city', pos: V(W.spots.clock), r: 4, label: () => '仰望西敏鐘樓', act: () => { say('西敏鐘樓', '倫敦地標', [`鐘面顯示現在是倫敦 ${$('clockT').textContent.replace('倫敦 ', '')}。每到整點，你會聽見鐘聲在廣場上迴盪。`]); } });
  for (const sh of W.shops) addInter({ scene: 'city', pos: V(sh.door), r: 1.6, label: () => `進入 ${sh.name}`, act: () => sh.i === 0 ? openShop('flagship') : openStore(sh) });
  addInter({ scene: 'city', pos: V(W.spots.pub), r: 3, label: () => '走進 The Crown & Rose 酒吧', act: () => say('酒保 Harry', 'The Crown & Rose', ['晚安！今天的生啤是倫敦艾爾。坐外面的那桌客人剛從辦公室下班。', '從 1862 年開到現在，這條街的故事我們都聽過。'], [{ t: '來一杯' }]) });
  addInter({ scene: 'city', pos: V(W.spots.palace), r: 4, label: () => '觀看皇家衛兵', act: () => say('皇家衛兵', '宮殿大門', ['衛兵每隔一段時間會沿著圍欄踏步換位。他們不會跟你說話，但你可以在這裡拍照。'], [{ t: '拍照', fn: () => doEmote() }]) });
  addInter({ scene: 'city', pos: V(W.spots.towerBridge), r: 4, label: () => '欣賞倫敦塔橋', act: () => say('倫敦塔橋', '泰晤士河', ['兩座哥德式塔樓之間是高空步道，藍色鋼索一路延伸到河岸。往南走就是南岸。'], [{ t: '好美' }]) });
  addInter({ scene: 'city', pos: V(W.spots.station), r: 3, label: () => "St James's 車站 · 快速移動", act: () => togglePanel('pMap') });
  addInter({ scene: 'office', pos: V(OF.spots.exit), r: 2.4, label: () => '返回倫敦街區', act: exitOffice });
  addInter({ scene: 'office', pos: V(OF.spots.ceo), r: 2.2, label: () => '董事長辦公桌', act: () => say('董事長辦公桌', 'AROMAKER LONDON', ['桌上的螢幕顯示著今日待辦：新品「Thames Mist」的上市排程、會員沙龍名單，以及旗艦店的世界導覽。', '窗外就是你剛走過的倫敦街區。'], [{ t: '回到工作' }]) });
  const lines = { Iris: ['我負責品牌行銷。這週的短影音主題是「雨中的倫敦」，素材會從這座世界裡直接取景。'], Theo: ['我負責會員服務。完成倫敦任務的旅人，會收到私人調香沙龍的邀請。'], Mila: ['我負責電商營運。旗艦店裡的心願單，之後可以直接串接官網的購物車。'] };
  for (const c of OF.staff) addInter({ scene: 'office', pos: () => c.g.position, r: 2.4, label: () => `與 ${c.info[0]} 交談`, act: () => say(c.info[0], c.info[1], lines[c.info[0]]) });
}
function talkEleanor() {
  const n = ST.orbs.reduce((a, b) => a + b, 0);
  if (!ST.talked) {
    say('Eleanor', '禮賓', ['歡迎來到 AROMAKER LONDON 的倫敦街區。我是這裡的禮賓 Eleanor。', '城市裡藏著 12 個香氣精華，跟著金色光柱就能找到。順路去倫敦花店挑一束花、搭玻璃電梯登上空中環廊，再到側門參觀我們的總部辦公室。', '全部完成後回來找我，旗艦店會為你準備一份專屬香氣。'], [{ t: '好的，出發', fn: () => { ST.talked = true; renderQuests(); save(); toast('任務已加入：香氣精華 0/12'); }, pri: true }]);
  } else if (ST.badge) {
    say('Eleanor', '禮賓', ['倫敦調香師，歡迎回來。', ST.bouquetName ? `你帶來的「${ST.bouquetName}」很適合搭配 No.02 Kensington Rose。` : '旗艦店隨時為你開門。'], [{ t: '謝謝' }]);
  } else {
    const left = questList().filter(q => !q.done).map(q => q.t).join('、');
    say('Eleanor', '禮賓', [`目前收集了 ${n}/12 個香氣精華。還差：${left}。`], [{ t: '繼續探索' }]);
  }
}
