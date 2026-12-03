import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { W, buildWorld, groundBounds, MAT, chanX, BRIDGES, BLVD } from './world2.js';
import { Crowd } from './crowd.js';
import { buildOffice } from './office.js';
import * as T from './tex.js';

const $ = (id) => document.getElementById(id);
const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const TOUCH = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
if (TOUCH) document.body.classList.add('touch');

/* ---------------- settings & save ---------------- */
const SKEY = 'aromaker-london-v2';
const DEF = { char: 'black', acc: 'gold', wx: 'clear', q: TOUCH ? 'mid' : 'high', snd: 'on', tmode: 19.95, t: 19.95 };
let S = { ...DEF }, ST = { talked: false, orbs: Array(12).fill(0), bouquet: false, sky: false, office: false, badge: false, wish: [] }, savedPos = null;
try { const d = JSON.parse(localStorage.getItem(SKEY) || 'null'); if (d) { Object.assign(S, d.S || {}); Object.assign(ST, d.ST || {}); savedPos = d.pos || null; } } catch (e) { }
function save() { try { localStorage.setItem(SKEY, JSON.stringify({ S, ST, pos: (player && cur === 'city' && !player.onRing && !ride) ? [player.g.position.x, player.g.position.z, player.face] : savedPos })); } catch (e) { } }

/* ---------------- renderer ---------------- */
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
T.setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
const camera = new THREE.PerspectiveCamera(58, 1, .1, 6000);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xb9c9d6, 90, 650);

const QUAL = { low: { dpr: 1.25, sh: 1024, bloom: false, ao: false, npc: 12 }, mid: { dpr: 2, sh: 2048, bloom: true, ao: false, npc: 22 }, high: { dpr: 2.5, sh: 4096, bloom: true, ao: true, npc: 34 } };
const NPCN = { low: 34, mid: 70, high: 100 };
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
const skyMat = new THREE.ShaderMaterial({
  uniforms: { uZen: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() },
    uLZ: { value: new THREE.Color().setRGB(113 / 255, 117 / 255, 188 / 255, THREE.SRGBColorSpace) }, uLM: { value: new THREE.Color().setRGB(141 / 255, 137 / 255, 211 / 255, THREE.SRGBColorSpace) }, uLH: { value: new THREE.Color().setRGB(181 / 255, 153 / 255, 209 / 255, THREE.SRGBColorSpace) },
    uRZ: { value: new THREE.Color().setRGB(51 / 255, 75 / 255, 141 / 255, THREE.SRGBColorSpace) }, uRM: { value: new THREE.Color().setRGB(71 / 255, 94 / 255, 167 / 255, THREE.SRGBColorSpace) }, uRH: { value: new THREE.Color().setRGB(124 / 255, 123 / 255, 192 / 255, THREE.SRGBColorSpace) } },
  vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}',
  fragmentShader: `uniform vec3 uZen,uMid,uHor,uSun,uSunCol,uLZ,uLM,uLH,uRZ,uRM,uRH;varying vec3 vD;
  void main(){float t=max(vD.y,0.);float sx=clamp(vD.x*.9+.5,0.,1.);vec3 hz=mix(uLH,uRH,sx),md=mix(uLM,uRM,sx),zn=mix(uLZ,uRZ,sx);
  vec3 c=mix(hz,md,smoothstep(0.,.3,t));c=mix(c,zn,smoothstep(.25,.85,t));
  if(vD.y<0.)c=uHor*mix(1.,.55,smoothstep(0.,-.2,vD.y));
  float sd=max(dot(normalize(vD),normalize(uSun)),0.);c+=uSunCol*(pow(sd,6.)*.35+pow(sd,600.)*4.);gl_FragColor=vec4(c,1.);}`,
  side: THREE.BackSide, depthWrite: false, fog: false
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(4500, 48, 24), skyMat); sky.frustumCulled = false; sky.renderOrder = -2; scene.add(sky);
const envScene = new THREE.Scene(); const envSky = new THREE.Mesh(sky.geometry, skyMat); envScene.add(envSky);
const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null, lastEnvKey = '';
const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 400 });
sun.shadow.bias = -.0003; sun.shadow.normalBias = .035; sun.shadow.radius = 3; scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xcfe2ff, 0x6b5a45, .6); scene.add(hemi);
const nightLights = [[0, 6, -44], [-18, 4.5, -20], [18, 4.5, -20], [-18, 4.5, 12], [18, 4.5, 14], [-18, 4.5, 44], [18, 4.5, 44], [-18, 4.5, 76], [18, 4.5, 76], [0, 3, 30]].map(([x, y, z]) => { const l = new THREE.PointLight(0xffc98a, 0, 22, 1.8); l.position.set(x, y, z); scene.add(l); return l; });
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
const clouds = new THREE.Mesh(cloudGeo, cloudM); clouds.position.y = 650; clouds.renderOrder = -1; clouds.frustumCulled = false; clouds.visible = false; scene.add(clouds);

const overcast = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), new THREE.MeshBasicMaterial({ color: 0x8a969c, side: THREE.BackSide, transparent: true, opacity: 0, fog: false, depthWrite: false })); overcast.renderOrder = -1; scene.add(overcast);
const moonTex = new THREE.CanvasTexture(T.canvas(256, 256, (g) => { const c = T.canvas(256, 256, (h) => { h.fillStyle = '#fffaf0'; h.beginPath(); h.arc(128, 128, 46, 0, 7); h.fill(); h.globalCompositeOperation = 'destination-out'; h.beginPath(); h.arc(104, 110, 44, 0, 7); h.fill(); }); g.shadowColor = 'rgba(255,245,230,.9)'; g.shadowBlur = 30; g.drawImage(c, 0, 0); g.shadowBlur = 0; g.drawImage(c, 0, 0); }));
moonTex.colorSpace = THREE.SRGBColorSpace;
const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, fog: false, transparent: true, depthWrite: false })); moon.scale.setScalar(260); scene.add(moon);

/* ---------------- world ---------------- */
let worldReady = false;
const fontsReady = Promise.race([Promise.all([document.fonts.load('600 40px "Cormorant Garamond"'), document.fonts.load('700 40px "Noto Sans TC"', '倫敦')]), new Promise(r => setTimeout(r, 2200))]).catch(() => { });

const OF = { scene: null };
const goldTint = { gold: [0xc9a465, '#d8bb82', '#f1dfb4'], rose: [0xd39a86, '#e3b2a0', '#f6d8cc'], emerald: [0x7fb69b, '#8fcaa9', '#d3efdf'] };

/* ---------------- characters (sprites cut from the AROMAKER character sheet) ---------------- */
const SPR = ['mascot', 'p_wine', 'p_ivory', 'v1', 'v2', 'v3', 'v4', 'v5', 'v6'];
const NPCV = ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v1', 'v3', 'mascot'];
let crowd = null, ocrowd = null, faceTex = [];
const FACE_OFF = [[0, 188], [188, 200], [388, 201], [589, 180]], FACE_W = 769;
function playerVariant() { return { black: 'mascot', wine: 'p_wine', ivory: 'p_ivory' }[S.char] || 'mascot'; }
async function loadSprites() {
  const tl = new THREE.TextureLoader(), tex = {};
  await Promise.all(SPR.map(async (n) => { const t = await tl.loadAsync('sprites/' + n + '.webp'); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; tex[n] = t; }));
  const f = await tl.loadAsync('sprites/faces.webp'); f.colorSpace = THREE.SRGBColorSpace;
  faceTex = FACE_OFF.map(([x, w]) => { const t = f.clone(); t.repeat.set(w / FACE_W, 1); t.offset.set(x / FACE_W, 0); t.needsUpdate = true; t.userData.aspect = w / 256; return t; });
  return tex;
}
const heartTex = new THREE.CanvasTexture(T.canvas(128, 128, (g) => { g.fillStyle = '#ff7aa8'; g.beginPath(); g.moveTo(64, 112); g.bezierCurveTo(-10, 60, 20, 6, 64, 38); g.bezierCurveTo(108, 6, 138, 60, 64, 112); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(42, 48, 12, 8, -.6, 0, 7); g.fill(); }));
heartTex.colorSpace = THREE.SRGBColorSpace;
const ringTex = new THREE.CanvasTexture(T.canvas(256, 256, (g) => { g.fillStyle = 'rgba(255,250,240,.92)'; g.beginPath(); g.arc(128, 128, 118, 0, 7); g.fill(); g.strokeStyle = '#d8bb82'; g.lineWidth = 8; g.stroke(); }));
ringTex.colorSpace = THREE.SRGBColorSpace;
const hearts = [];
function spawnHeart(pos) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false })); sp.position.copy(pos); sp.scale.setScalar(.25); (cur === 'city' ? scene : OF.scene).add(sp); hearts.push({ sp, t: 0, v: new THREE.Vector3((Math.random() - .5) * .6, 1, (Math.random() - .5) * .6) }); }
function updateHearts(dt) { for (let i = hearts.length - 1; i >= 0; i--) { const h = hearts[i]; h.t += dt; h.sp.position.addScaledVector(h.v, dt); h.sp.scale.setScalar(.25 + h.t * .35); h.sp.material.opacity = 1 - h.t / 1.6; if (h.t > 1.6) { h.sp.parent.remove(h.sp); hearts.splice(i, 1); } } }
// emote bubble with the expressions from the sheet
const bubble = new THREE.Group(); const bubBg = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, transparent: true, depthWrite: false })); const bubFace = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
bubBg.scale.setScalar(.95); bubFace.position.z = .01; bubble.add(bubBg, bubFace); bubble.visible = false; bubBg.renderOrder = 30; bubFace.renderOrder = 31; bubFace.material.depthTest = false; bubBg.material.depthTest = false;
const EMOTES = ['kiss', 'hair', 'wink', 'perfume']; let emoteI = 0;
function doEmote() {
  if (!player || !inGame) return; const e = EMOTES[emoteI++ % EMOTES.length]; player.emote = e; player.emoteT = 0; player.emoteD = e === 'hair' ? 2.4 : 2.2;
  const fi = { kiss: 2, wink: 0, perfume: 3 }[e];
  if (fi !== undefined) { bubFace.material.map = faceTex[fi]; bubFace.material.needsUpdate = true; const a = faceTex[fi].userData.aspect; bubFace.scale.set(.78 * a, .78, 1); bubble.visible = true; (cur === 'city' ? scene : OF.scene).add(bubble); }
  if (e === 'kiss') setTimeout(() => { for (let i = 0; i < 4; i++) setTimeout(() => spawnHeart(player.g.position.clone().add(new THREE.Vector3(0, 1.55, 0))), i * 160); snd('chime'); }, 350);
  if (e === 'perfume') setTimeout(() => { burst(player.g.position.clone().add(new THREE.Vector3(0, 1.3, 0)), 0xffd9f0, 40); snd('chime'); }, 300);
}
function updateEmote(dt) {
  if (!player) return; const H = cur === 'city' ? player.h : player.ho; H.frame = -1;
  if (!player.emote) { bubble.visible = false; return; }
  player.emoteT += dt; const k = player.emoteT / player.emoteD;
  if (player.emote === 'hair') H.frame = 1;
  if (bubble.visible) { bubble.position.copy(player.g.position).add(new THREE.Vector3(0, 2.25 + Math.sin(player.emoteT * 5) * .03, 0)); const sc = Math.min(1, player.emoteT * 6) * (k > .85 ? (1 - k) / .15 : 1); bubble.scale.setScalar(Math.max(.001, sc)); }
  if (k >= 1) { player.emote = null; bubble.visible = false; }
}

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
  if (player) { crowd.setVariant(player.h, playerVariant()); ocrowd.setVariant(player.ho, playerVariant()); return player; }
  player = { g: new THREE.Group(), h: crowd.add(playerVariant()), ho: ocrowd.add(playerVariant()), vel: new THREE.Vector3(), face: 0, y: 0, vy: 0, grounded: true, onRing: false, stepPh: 0 };
  player.ho.visible = false; return player;
}
function placePlayer(x, z, face, sc = 'city') {
  setScene(sc);
  (sc === 'city' ? scene : OF.scene).add(player.g);
  player.g.position.set(x, sc === 'city' && player.onRing ? W.ringProject(x, z).y : 0, z); player.face = face; player.vel.set(0, 0, 0); player.y = player.g.position.y; player.vy = 0;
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
    if (cur === 'city') { if (player.onRing) { const w = W.ringProject(p.x, p.z); p.x = w.x; p.z = w.z; player.ringY = w.y; } else { collide(p, .36, player.y); const b = groundBounds(p.x, p.z); p.x = b[0]; p.z = b[1]; } }
    else { collide(p, .36); const b = OF.bounds(p.x, p.z); p.x = b[0]; p.z = b[1]; }
    // jump & gravity
    const base = player.onRing ? (player.ringY ?? W.ringProject(p.x, p.z).y) : 0;
    if (wantJump && player.grounded && !locked) { player.vy = 4.6; player.grounded = false; snd('jump'); }
    wantJump = false;
    player.vy -= 15 * dt; player.y += player.vy * dt;
    if (player.y <= base) { if (!player.grounded && player.vy < -3) snd('land'); player.y = base; player.vy = 0; player.grounded = true; }
    p.y = player.y;
  }
  if (sp > .15) { const tf = Math.atan2(player.vel.x, player.vel.z); let d = tf - player.face; d = Math.atan2(Math.sin(d), Math.cos(d)); player.face += d * (1 - Math.exp(-12 * dt)); player.turn = d; } else player.turn = 0;
  player.g.rotation.y = player.face;
  if (sp > .3 && player.emote === 'hair') player.emote = null;
  const H = cur === 'city' ? player.h : player.ho, Ho = cur === 'city' ? player.ho : player.h;
  H.visible = true; Ho.visible = false; H.pos.copy(player.g.position); H.face = player.face; H.speed = player.grounded ? sp : 0;
  // footsteps
  if (player.grounded && sp > .5) { const ph = (H.ph / PI) % 1; if (ph < player.stepPh) snd('step', sp > 3 ? 1 : .6); player.stepPh = ph; }
  if (!player.emote && sp < .1) { player.idleT = (player.idleT || 0) + dt; if (player.idleT > 10) { player.idleT = 0; player.emote = 'hair'; player.emoteT = 0; player.emoteD = 2.4; } } else player.idleT = 0;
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
  camPos.y = Math.max(camPos.y, (player.onRing ? player.y : 0) + .35);
  if (snapCam) { camera.position.copy(camPos); snapCam = false; } else camera.position.lerp(camPos, 1 - Math.exp(-14 * dt));
  camera.lookAt(camTarget);
  const base = camera.aspect < 1 ? 70 : 58, tf = sp > 3 ? base + 6 : base; fovCur = damp(fovCur, tf, 3, dt); camera.fov = fovCur; camera.updateProjectionMatrix();
}

/* ---------------- NPCs: commuters, shoppers, tourists, café diners, hall visitors ---------------- */
const npcs = [], statics = [];
let NAV = [];
const V2 = (x, z) => new THREE.Vector2(x, z);
const rpick = (a) => a[Math.floor(Math.random() * a.length)];
const sideOf = (x, z) => Math.sign(x - chanX(z)) || 1;
let EXITS, LOBBY_DOOR, VIEWS;
function buildNav() {
  for (let i = 0; i < 400; i++) { const x = lerp(-21, 21, Math.random()), z = lerp(-44, 97, Math.random()); if (!blocked(x, z, .8)) NAV.push(V2(x, z)); }
}
function clearLine(ax, az, bx, bz) { const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L); for (let i = 1; i < n; i++) { const t = i / n; if (blocked(ax + (bx - ax) * t, az + (bz - az) * t, .4)) return false; } return true; }
function goVia(P, from, to) { // insert a footbridge when crossing the channel
  if (to.y > -46 && from.y > -46 && sideOf(from.x, from.y) !== sideOf(to.x, to.y)) {
    const bz = BRIDGES.reduce((a, b) => Math.abs(b - (from.y + to.y) / 2) < Math.abs(a - (from.y + to.y) / 2) ? b : a);
    const s0 = sideOf(from.x, from.y); P.push({ k: 'go', to: V2(chanX(bz) + s0 * 3.2, bz) }); P.push({ k: 'go', to: V2(chanX(bz) - s0 * 3.2, bz) });
  }
  P.push({ k: 'go', to: to.clone() });
}
function planFor(c) {
  const h = S.t, P = []; let at = V2(c.pos.x, c.pos.z);
  const go = (v) => { goVia(P, at, v); at = v.clone(); };
  const wait = (t, face) => P.push({ k: 'wait', t, face });
  const appear = (v) => { P.push({ k: 'appear', at: v }); at = v.clone(); };
  if (c.role === 'office') {
    const evening = h > 16.5 && h < 21, morning = h > 6.5 && h < 10.5;
    if (evening || (!morning && Math.random() < .45)) { appear(LOBBY_DOOR); go(rpick(EXITS)); P.push({ k: 'leave' }); }
    else { appear(rpick(EXITS)); if (Math.random() < .3) { const s = rpick(W.shops); go(V2(s.window.x, s.window.z)); wait(2 + Math.random() * 3, s.side > 0 ? PI / 2 : -PI / 2); } go(LOBBY_DOOR); P.push({ k: 'leave' }); }
  } else if (c.role === 'shopper') {
    appear(rpick(EXITS));
    for (const s of W.shops.slice().sort(() => Math.random() - .5).slice(0, 2 + Math.floor(Math.random() * 3))) {
      go(V2(s.window.x, s.window.z)); wait(2.5 + Math.random() * 4, s.side > 0 ? PI / 2 : -PI / 2);
      if (Math.random() < .7) { go(V2(s.door.x, s.door.z)); P.push({ k: 'vanish', t: 6 + Math.random() * 12 }); P.push({ k: 'appear', at: V2(s.door.x, s.door.z), bag: new THREE.Color(s.col).getHex() }); }
    }
    if (Math.random() < .4) { go(LOBBY_DOOR); P.push({ k: 'lobby', t: 15 + Math.random() * 20 }); P.push({ k: 'appear', at: LOBBY_DOOR, bag: 0x10302a }); }
    go(rpick(EXITS)); P.push({ k: 'leave' });
  } else if (c.role === 'tourist') {
    appear(rpick(EXITS));
    for (const v of VIEWS.slice().sort(() => Math.random() - .5).slice(0, 3)) { go(v[0].clone().add(V2((Math.random() - .5) * 4, (Math.random() - .5) * 3))); wait(3 + Math.random() * 4, v[1]); }
    go(rpick(EXITS)); P.push({ k: 'leave' });
  } else { for (let i = 0; i < 4; i++) { go(rpick(NAV)); wait(1 + Math.random() * 5); } P.push({ k: 'leave', soft: true }); }
  return P;
}
function spawnNPC(role) {
  const p = rpick(NAV), c = crowd.add(rpick(NPCV), p.x, p.y);
  Object.assign(c, { role, face: Math.random() * 6.28, sp: 1.15 + Math.random() * .3, plan: [], id: npcs.length, scale: .94 + Math.random() * .1 });
  npcs.push(c); return c;
}
function startPlan(c, skip) { c.plan = planFor(c); if (skip && c.plan[0] && c.plan[0].k === 'appear') c.plan.shift(); c.visible = true; c.inLobby = false; }
function spawnNPCs() {
  const roles = ['shopper', 'shopper', 'office', 'shopper', 'tourist', 'stroller', 'office', 'shopper', 'tourist', 'stroller'];
  for (let i = 0; i < NPCN.high; i++) { const c = spawnNPC(roles[i % roles.length]); startPlan(c, true); }
  // café terrace diners (seated: lowered so the table hides the legs)
  W.cafeSeats.forEach(([x, z, f], i) => { if (i % 3 === 2) return; const c = crowd.add(rpick(NPCV), x, z); c.face = f; c.lower = .62; c.scale = .96; statics.push(c); });
  // staff and guests inside the glass hall
  applyNpcCount();
}
function applyNpcCount() { const n = NPCN[S.q]; npcs.forEach((c, i) => { c.active = i < n; if (!c.active) c.visible = false; else if (!c.hidden) c.visible = true; }); }
let frameNo = 0;
function stepTo(c, tx, tz, dt) {
  const p = c.pos, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
  if (d < .4) { c.speed = 0; return true; }
  let vx = dx / d, vz = dz / d, slow = 1;
  if (player && cur === 'city') { const px = player.g.position.x - p.x, pz = player.g.position.z - p.z, pd = Math.hypot(px, pz); if (pd < 1.8 && (px * vx + pz * vz) > 0) { const sg = Math.sign(vx * pz - vz * px) || 1; vx -= pz / pd * .8 * sg; vz += px / pd * .8 * sg; const l = Math.hypot(vx, vz); vx /= l; vz /= l; slow = .6; } }
  const ox = p.x, oz = p.z; p.x += vx * c.sp * slow * dt; p.z += vz * c.sp * slow * dt;
  if (!c.inLobby) collide(p, .3);
  c.speed = Math.hypot(p.x - ox, p.z - oz) / Math.max(dt, 1e-4);
  const tf = Math.atan2(vx, vz); let df = tf - c.face; df = Math.atan2(Math.sin(df), Math.cos(df)); c.face += df * (1 - Math.exp(-7 * dt));
  c.stuckT = (c.stuckT || 0) + dt;
  if (c.stuckT > 1.6) { if (Math.hypot(p.x - (c.sx ?? 0), p.z - (c.sz ?? 0)) < .5) c.plan.unshift({ k: 'go', to: V2(p.x + (Math.random() - .5) * 5, p.z + (Math.random() - .5) * 5) }); c.stuckT = 0; c.sx = p.x; c.sz = p.z; }
  return false;
}
function updateNPCs(dt) {
  for (const c of npcs) {
    if (!c.active) continue;
    const st = c.plan[0]; if (!st) { startPlan(c); continue; }
    c.speed = 0;
    if (st.k === 'appear') { c.pos.set(st.at.x, 0, st.at.y); c.visible = true; c.hidden = false; if (st.bag !== undefined) c.bag = st.bag; c.plan.shift(); }
    else if (st.k === 'go') { if (stepTo(c, st.to.x, st.to.y, dt)) c.plan.shift(); }
    else if (st.k === 'wait') { st.t -= dt; if (st.face !== undefined) { let df = st.face - c.face; df = Math.atan2(Math.sin(df), Math.cos(df)); c.face += df * (1 - Math.exp(-5 * dt)); } if (st.t <= 0) c.plan.shift(); }
    else if (st.k === 'vanish') { c.visible = false; c.hidden = true; st.t -= dt; if (st.t <= 0) c.plan.shift(); }
    else if (st.k === 'lobby') { if (!c.inLobby) { c.inLobby = true; c.pos.set(lerp(-8, 8, Math.random()), 0, -56); c.lt = null; } st.t -= dt; if (!c.lt || stepTo(c, c.lt.x, c.lt.y, dt)) c.lt = V2(lerp(-16, 16, Math.random()), lerp(-74, -56, Math.random())); if (st.t <= 0) { c.inLobby = false; c.plan.shift(); } }
    else if (st.k === 'leave') { c.visible = false; c.hidden = true; c.bag = null; c.plan = [{ k: 'vanish', t: 2 + Math.random() * 8 }, { k: 'reset' }]; }
    else if (st.k === 'reset') startPlan(c);
  }
  for (const c of statics) if (c.role === 'hall') { c.inLobby = true; if (!c.lt || stepTo(c, c.lt.x, c.lt.y, dt)) { c.lt = V2(lerp(-16, 16, Math.random()), lerp(-74, -57, Math.random())); c.wait = Math.random() * 4; } if (c.wait > 0) { c.wait -= dt; c.speed = 0; c.pos.x -= 0; } }
  // soft separation
  for (let i = 0; i < npcs.length; i++) { const A = npcs[i]; if (!A.visible) continue; for (let j = i + 1; j < npcs.length; j++) { const B = npcs[j]; if (!B.visible || A.inLobby !== B.inLobby) continue; const a = A.pos, b = B.pos, dx = b.x - a.x, dz = b.z - a.z, d = dx * dx + dz * dz; if (d < .36 && d > 1e-4) { const l = Math.sqrt(d), k = (.6 - l) * .5; a.x -= dx / l * k; a.z -= dz / l * k; b.x += dx / l * k; b.z += dz / l * k; } } }
}

/* office staff (inside HQ) */
const officeStaff = [];
function spawnOfficeStaff() {
  OF.desks.forEach(([x, z]) => { const c = ocrowd.add(rpick(NPCV), x, z + 1.05); c.face = PI; c.lower = .55; officeStaff.push(c); });
  OF.meetSeats.forEach(([x, z, f], i) => { if (i % 2) return; const c = ocrowd.add(rpick(NPCV), x, z); c.face = f; c.lower = .55; officeStaff.push(c); });
}
function updateOfficeStaff() { const h = S.t, work = h > 8.3 && h < 20; officeStaff.forEach((c, i) => { c.visible = work || i % 4 === 0; }); }

/* ---------------- named characters + labels ---------------- */
function labelSprite(t, sub, scale = 1) { const tx = new THREE.CanvasTexture(T.label(t, sub)); tx.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthWrite: false, transparent: true })); s.scale.set(2 * scale, .5 * scale, 1); s.renderOrder = 10; return s; }
function spawnSpecial(variant, x, z, face, name, role, cr, sc) {
  const c = (cr || crowd).add(variant, x, z); c.face = face;
  const l = labelSprite(name, role, .9); l.position.set(x, 2.1, z); (sc || scene).add(l); return c;
}

/* ---------------- orbs ---------------- */
const ORB_POS = [[-12, 1.2, 80], [10, 1.2, 62], [-19, 1.2, 30], [chanX(33), 1.4, 33], [17, 1.2, 24], [-8, 1.2, 4], [12, 1.2, -24], [chanX(-14), 1.4, -14], [0, 1.2, -39], [-16, 1.2, -38], [-20, 1.2, -30], [20, 1.2, 92]];
{ const a = W.ringAng !== undefined ? 0 : 0; }
const orbs = [];
const orbCoreM = new THREE.MeshStandardMaterial({ color: 0xfff2cf, emissive: 0xf3c56b, emissiveIntensity: 2.6, roughness: .2 });
const orbWireM = new THREE.MeshStandardMaterial({ color: 0xd8b26a, metalness: 1, roughness: .25, wireframe: true });
function buildOrbs() {
  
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
  const flocks = [[-10, 40], [9, 8], [-6, 74]];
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

/* ---------------- flying cars (as in the concept art) ---------------- */
const flyers = [];
function buildFlyers() {
  const body = new THREE.MeshStandardMaterial({ color: 0xe9edf2, metalness: .95, roughness: .15 }), dark = new THREE.MeshStandardMaterial({ color: 0x121820, metalness: .8, roughness: .1 });
  const glow = new THREE.MeshStandardMaterial({ color: 0xbfeaff, emissive: 0x8fdcff, emissiveIntensity: 3 });
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(1, 4.2, 6, 16).rotateX(PI / 2).scale(1, .55, 1), body); g.add(hull);
    const can = new THREE.Mesh(new THREE.SphereGeometry(.9, 16, 10, 0, PI * 2, 0, PI / 2).scale(1, .6, 1.8), dark); can.position.set(0, .35, .6); g.add(can);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(2.2, .08, 5.2), glow); strip.position.y = -.5; g.add(strip);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(1.6, .3, .2), glow); tail.position.set(0, 0, -3.1); g.add(tail);
    scene.add(g);
    const N = 26, tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: 0x9fe0ff, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false })); trail.frustumCulled = false; scene.add(trail);
    flyers.push({ g, trail, hist: [], R: 120 + i * 32, y: 70 + i * 16, w: (i % 2 ? 1 : -1) * (.05 + i * .008), a: i * 1.1, cx: (i % 3 - 1) * 40, cz: -110 - (i % 2) * 60 });
  }
}
function updateFlyers(t, dt) {
  for (const f of flyers) {
    f.a += f.w * dt; const x = f.cx + Math.cos(f.a) * f.R, z = f.cz + Math.sin(f.a) * f.R * .6, y = f.y + Math.sin(f.a * 2) * 6;
    const nx = f.cx + Math.cos(f.a + f.w * .3) * f.R, nz = f.cz + Math.sin(f.a + f.w * .3) * f.R * .6;
    f.g.position.set(x, y, z); f.g.lookAt(nx, y, nz); f.g.rotateZ(f.w > 0 ? -.25 : .25);
    f.hist.unshift(f.g.position.clone()); if (f.hist.length > 26) f.hist.pop();
    const a = f.trail.geometry.attributes.position; for (let i = 0; i < 26; i++) { const p = f.hist[Math.min(i, f.hist.length - 1)]; a.setXYZ(i, p.x, p.y - .4, p.z); } a.needsUpdate = true;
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
  const el = Math.sin((h - 7.6) / 12 * PI) * 58, az = 200 + (h - 12) * 11;
  sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - el), THREE.MathUtils.degToRad(az));
  const day = smooth(-2, 14, el), dusk = clamp(1 - Math.abs(el - 5) / 14, 0, 1), tw = clamp(1 - Math.abs(el + 4.5) / 8, 0, 1), night = 1 - smooth(-3, 6, el);
  nightF = night;
  const wx = S.wx === 'rain' ? 1 : S.wx === 'cloud' ? .6 : 0;
  { // sky palette: day -> golden -> lavender twilight -> night
    const P = (z, m, hz) => [C(z), C(m), C(hz)];
    const D = P(0x2f62b0, 0x5b8fd0, 0xb8d2ea), G = P(0x4a5ea6, 0x9a8fc8, 0xf2c39a), TW = P(0x495da4, 0x8985cc, 0xb39dd6), N = P(0x050818, 0x0e1534, 0x1a2046), R = P(0x5a6470, 0x7a8490, 0x9aa2aa);
    const u = skyMat.uniforms; const mix = (k) => { const c = D[k].clone().lerp(G[k], smooth(14, 4, el)).lerp(TW[k], smooth(2, -3, el)).lerp(N[k], smooth(-9, -15, el)); return c.lerp(R[k], wx * (1 - night * .6)); };
    u.uZen.value.copy(mix(0)); u.uMid.value.copy(mix(1)); u.uHor.value.copy(mix(2)); u.uSun.value.copy(sunDir); u.uSunCol.value.setRGB(0, 0, 0);
  }
  // sun / moon light
  if (el > -3) { sun.color.setRGB(1, lerp(.92, .62, dusk), lerp(.85, .42, dusk)); sun.intensity = (2.3 * day + .5 * dusk) * (1 - wx * .62); lightDir.copy(sunDir); }
  else { sun.color.set(0x9fb4ff); sun.intensity = .38 * (1 - wx * .5); lightDir.set(-sunDir.x, -sunDir.y, -sunDir.z); }
  hemi.intensity = (.18 + .34 * day) * (1 - wx * .2) + .3 * tw + .14 * night; hemi.color.copy(skyMat.uniforms.uMid.value).lerp(C(0xffffff), .35); hemi.groundColor.setRGB(.55, .42, .3);
  const fc = skyMat.uniforms.uHor.value.clone().lerp(skyMat.uniforms.uMid.value, .35).multiplyScalar(.9);
  cloudM.uniforms.uCov.value = .5 + wx * .42; cloudM.uniforms.uOp.value = 1 - night * .75;
  cloudM.uniforms.uLit.value.setRGB(1, lerp(.72, 1, day), lerp(.8, 1, day)).multiplyScalar(.2 + .8 * day + .55 * tw + .3 * dusk);
  cloudM.uniforms.uShade.value.copy(skyMat.uniforms.uMid.value).multiplyScalar(.85 + .2 * day);
  grade.uniforms.uWarm.value = .025 * dusk - .006 * night; grade.uniforms.uSat.value = 1.06 - wx * .12;
  scene.fog.color.copy(fc); overcast.material.color.copy(fc); overcast.material.opacity = wx * .86; overcast.visible = wx > 0; scene.fog.near = S.wx === 'rain' ? 25 : 180; scene.fog.far = S.wx === 'rain' ? 320 : S.wx === 'cloud' ? 800 : 1500;
  renderer.toneMappingExposure = cur === 'office' ? .68 : .74 + night * .35 + wx * .12;
  if (crowd) { crowd.level = .98 * (1 - wx * .12); ocrowd.level = 1; }
  starM.opacity = 0; moon.visible = false;
  for (const n of W.night) n.mat.emissiveIntensity = (n.mat.userData.d0 ??= n.mat.emissiveIntensity) * (1 - night) + n.k * night;
  for (const l of nightLights) l.intensity = night * 30;
  if (W.poolMat) W.poolMat.opacity = .12 + .5 * night * (1 - wx * .3);
  const wet = S.wx === 'rain'; for (const m of W.wet) { m.roughness = wet ? .08 : .22; m.envMapIntensity = wet ? 1.4 : .75; }
  rain.visible = wet; $('wx').textContent = { clear: '晴', cloud: '陰', rain: '雨' }[S.wx];
  const key = Math.round(h * 6) + S.wx;
  if (key !== lastEnvKey) { lastEnvKey = key; const old = envRT; envRT = pmrem.fromScene(envScene, 0, 1, 8000); scene.environment = envRT.texture; scene.environmentIntensity = .35 + .4 * day + .3 * tw; if (old) old.dispose(); }
  if (OF.viewM) { OF.viewM.map = night > .5 ? OF.nightP : OF.dayP; OF.viewM.color.setScalar(.45 + .55 * Math.max(day, night)); OF.sun.intensity = 1.1 * day + .1; }
  // clock face
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
  if (mm !== lastMin) { lastMin = mm; if (W.clockTex) { W.clockTex.image = T.clockFace(hh, mm); W.clockTex.needsUpdate = true; } $('clockT').textContent = `倫敦 ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`; if (mm === 0 && hh !== lastBell && inGame && cur === 'city') { lastBell = hh; bell(Math.min(4, hh % 12 || 12)); } }
}
let lastMin = -1, lastBell = -1;
const TMODES = [[19.95, '暮光']];
function tmodeLabel() { const m = TMODES.find(x => x[0] === S.tmode) || TMODES[0]; $('timeLbl').textContent = m[1]; }
$('bTime').onclick = () => { S.tmode = 19.95; S.t = 19.95; tmodeLabel(); applyTime(S.t); toast('場景依概念圖固定為紫色暮光'); return; const i = TMODES.findIndex(x => x[0] === S.tmode); const n = TMODES[(i + 1) % TMODES.length]; S.tmode = n[0]; if (n[0] !== 'auto') S.t = n[0]; tmodeLabel(); applyTime(S.t); save(); toast(`時段：${n[1]}`); };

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
    { t: '在水道玻璃橋上拍照留念', done: ST.sky, tg: () => W.spots.bridgePhoto },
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
seg('sChar', 'char', () => { if (player) spawnPlayer(); });
seg('sAcc', 'acc', applyAccent); seg('sWx', 'wx', () => applyTime(S.t)); seg('sQ', 'q', applyQuality); seg('sSnd', 'snd', () => { if (AC) master.gain.value = S.snd === 'on' ? .9 : 0; });
$('bReset').onclick = () => { ST = { talked: false, orbs: Array(12).fill(0), bouquet: false, sky: false, office: false, badge: false, wish: [] }; orbs.forEach(o => o.g.visible = true); renderQuests(); save(); toast('遊戲進度已重設'); };
$('bTitle').onclick = () => { closePanels(); toTitle(); };
function applyAccent() { const a = goldTint[S.acc]; for (const m of W.gold) m.color.setHex(a[0]); document.documentElement.style.setProperty('--gold', a[1]); document.documentElement.style.setProperty('--gold2', a[2]); }
function applyQuality() { const q = QUAL[S.q]; resize(); sun.shadow.mapSize.set(q.sh, q.sh); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } applyNpcCount(); }

/* ---------------- map ---------------- */
const MAPB = { x0: -40, x1: 40, z0: -70, z1: 104 };
let mapBase = null;
function buildMapBase() {
  const sc = 3, w = (MAPB.x1 - MAPB.x0) * sc, h = (MAPB.z1 - MAPB.z0) * sc;
  mapBase = T.canvas(w, h, (g) => {
    const X = (x) => (x - MAPB.x0) * sc, Z = (z) => (z - MAPB.z0) * sc;
    g.fillStyle = '#d9d0bd'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#7fb8d4'; g.lineWidth = 2.6 * sc; g.lineJoin = 'round'; g.beginPath(); W.channel.forEach((p, i) => i ? g.lineTo(X(p.x), Z(p.z)) : g.moveTo(X(p.x), Z(p.z))); g.stroke(); g.fillStyle = '#7fa3c0'; g.fillRect(0, Z(-140), w, Z(-200) - Z(-140) + 400);
    g.fillStyle = '#9bb07c'; for (const [x, z] of W.treePos) { g.beginPath(); g.arc(X(x), Z(z), 2.2 * sc, 0, 7); g.fill(); }
    g.fillStyle = '#b5a68a'; for (const b of W.colliders) if (b.y1 > 3.5) g.fillRect(X(b.x0), Z(b.z0), (b.x1 - b.x0) * sc, (b.z1 - b.z0) * sc);
        
    g.fillStyle = '#1c3c35'; g.fillRect(X(-50), Z(-66), 100 * sc, 4 * sc); g.fillStyle = '#c9ccd2'; for (const L of W.legs) { const p = L.getPointAt(0); g.beginPath(); g.arc(X(p.x), Z(p.z), 8 * sc, 0, 7); g.fill(); }
  });
}
const POIS = [
  ['大道入口', 'city', 0, 92, PI], ['AROMAKER 旗艦店', 'city', 2, -38.5, PI], ['水道玻璃橋', 'city', chanX(33) - 3.5, 33, PI / 2], ['倫敦花店', 'city', -14, 58, -PI / 2],
  ['露天咖啡座', 'city', 12, 18, PI / 2], ['大道盡頭觀景', 'city', 6, -36, PI], ['左側精品拱廊', 'city', -19, 12, -PI / 2], ['右側精品拱廊', 'city', 19, -24, PI / 2], ['總部辦公室', 'office'],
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
    player.onRing = false; ride = null;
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
function exitOffice() { fadeTo(() => { if (player.g.parent) player.g.parent.remove(player.g); placePlayer(W.spots.officeDoor.x + .5, W.spots.officeDoor.z + 2, 0, 'city'); }); }

function fadeTo(fn) { const f = $('fade'); f.classList.add('on'); setTimeout(() => { fn(); setTimeout(() => f.classList.remove('on'), 120); }, 460); }
let toastT = 0;
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600); }

/* ---------------- elevator ride ---------------- */
function startRide(up) {
  ride = { t: 0, up, dur: 9 }; player.vel.set(0, 0, 0);
  player.g.position.set(W.elev.x, up ? .2 : W.elev.top, W.elev.z); player.face = 0;
  snd('lift');
}
function updateRide(dt) {
  if (!ride) return; ride.t += dt; const k = smooth(0, 1, ride.t / ride.dur);
  const y = ride.up ? lerp(.2, W.elev.top, k) : lerp(W.elev.top, .2, k);
  W.cab.position.y = y - .1; player.g.position.set(W.elev.x, y, W.elev.z); player.y = y;
  camYaw += dt * .35;
  if (ride.t >= ride.dur) {
    const up = ride.up; ride = null;
    if (up) { player.onRing = true; const s = W.spots.elevTop; player.g.position.set(s.x, s.y, s.z); player.y = s.y; player.ringY = s.y; player.face = PI; if (!ST.sky) { ST.sky = true; renderQuests(); save(); toast('任務完成：登上空中環廊'); } else toast(`空中環廊 · ${Math.round(W.elev.top)} 公尺`); }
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
    if (savedPos && !opts.fresh) placePlayer(savedPos[0], savedPos[1], savedPos[2] || PI, 'city'); else placePlayer(0, 88, PI, 'city');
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
  if (k === 'night') { S.tmode = 22.5; S.t = 22.5; tmodeLabel(); applyTime(S.t); }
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
  S.tmode = 19.95; S.t = 19.95;
  if (frameNo % 3 === 0 || S.tmode !== 'auto') applyTime(S.t);
  overcast.position.copy(camera.position); cloudM.uniforms.uTime.value = t; clouds.position.x = camera.position.x; clouds.position.z = camera.position.z;
  for (const a of W.anim) a(t, dt);
  for (const m of W.waterMats) { m.normalMap.offset.x = t * .012; m.normalMap.offset.y = t * .02; }
  if (worldReady) {
    if (inGame && player) { updateRide(dt); updatePlayer(dt); updateCamera(dt); }
    else { titleT += dt; const a = Math.sin(titleT * .05) * .12; camera.position.set(Math.sin(a) * 6, 4.2 + Math.sin(titleT * .1) * .3, 78 + Math.cos(titleT * .07) * 2); camera.lookAt(0, 30, -64); camera.fov = innerWidth < innerHeight ? 76 : 50; camera.updateProjectionMatrix(); }
    if (cur === 'city') { updateNPCs(dt); updatePigeons(t, dt); updateRain(dt); }
    if (frameNo % 60 === 0) updateOfficeStaff();
    updateEmote(dt); (cur === 'city' ? crowd : ocrowd).update(camera, dt);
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
  buildNav(); buildOrbs(); buildPigeons(); buildMapBase(); buildPoiList();
  const tex = await loadSprites(); { const bt = await new THREE.TextureLoader().loadAsync('sprites/backdrop.webp'); bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = 8; W.backdrop(bt); } crowd = new Crowd(scene, tex, 120); ocrowd = new Crowd(OF.scene, tex, 40); spawnPlayer(); player.h.visible = false;
  applyAccent(); applyQuality(); tmodeLabel(); syncSet(); applyTime(S.t);
  renderer.compile(scene, camera);
  EXITS = [V2(-14, 99), V2(14, 99), V2(0, 99), V2(-21, -3), V2(21, -7), V2(-21, 47), V2(21, 43), V2(-6, -41.2), V2(8, -41.2)];
  LOBBY_DOOR = V2(3, -41.2);
  VIEWS = [[V2(-6, -39), PI], [V2(6, 70), PI], [V2(chanX(33) - 3, 33), PI], [V2(-3, 20), PI], [V2(16, -38), PI * .95], [V2(-14, -38), PI * 1.05]];
  spawnNPCs();
  eleanor = spawnSpecial('v3', -3.5, -40.6, 0, 'Eleanor', '禮賓');
  florist = spawnSpecial('v4', -17.9, 58, PI / 2, 'Olivia', '花藝師');
  W.circles.push({ x: -3.5, z: -40.6, r: .5 });
  const staffN = [['Iris', 'AI 品牌行銷', 'v1'], ['Thea', 'AI 會員服務', 'v2'], ['Mila', 'AI 電商營運', 'v6']];
  OF.staffPos.forEach(([x, z, f], i) => { const c = spawnSpecial(staffN[i][2], x, z, f, staffN[i][0], staffN[i][1], ocrowd, OF.scene); OF.circles.push({ x, z, r: .45 }); c.info = staffN[i]; OF.staff.push(c); });
  spawnOfficeStaff(); updateOfficeStaff();
  setupInteractions();
  renderQuests(); updateLoad();
  worldReady = true; updateLoad(); frame();
  if (pendingStart) pendingStart();
  window.__game = { S, ST, get player() { return player; }, startGame, travel, POIS, applyTime, W, npcs, get cur() { return cur; }, interact, near: () => nearI && nearI.label(), ride: () => ride, enterOffice, setCam: (y, p, d) => { camYaw = y; camPitch = p; camDist = d; } };
})();

function setupInteractions() {
  const V = (v) => () => v;
  addInter({ scene: 'city', pos: () => eleanor.pos, r: 2.6, label: () => '與禮賓 Eleanor 交談', act: talkEleanor });
  addInter({ scene: 'city', pos: V(W.spots.flagship), r: 2.6, label: () => '進入 AROMAKER 旗艦店', act: () => openShop('flagship') });
  addInter({ scene: 'city', pos: V(W.spots.florist), r: 3, label: () => '向花藝師 Olivia 挑選花束', act: () => { say('Olivia', '花藝師', ['晚安！今天的紫藤和薰衣草剛從花市送來。要挑哪一束？'], [{ t: '看看花束', fn: () => openShop('florist'), pri: true }, { t: '先逛逛', pri: false }]); } });
  addInter({ scene: 'city', pos: V(W.spots.bridgePhoto), r: 3.2, label: () => '在玻璃橋上拍照留念', act: () => { camYaw = player.face; camPitch = .42; camDist = 5; doEmote(); burst(player.g.position.clone().add(new THREE.Vector3(0, 1.6, 0)), 0xffffff, 60); snd('chime'); if (!ST.sky) { ST.sky = true; renderQuests(); save(); toast('任務完成：在玻璃橋上拍照留念'); } else toast('拍好了！'); } });
  addInter({ scene: 'city', pos: V(W.spots.officeDoor), r: 2.6, label: () => '進入 AROMAKER 總部辦公室', act: () => fadeTo(enterOffice) });
  for (const sh of W.shops) addInter({ scene: 'city', pos: V(sh.door), r: 1.7, label: () => `進入 ${sh.name}`, act: () => sh.i === 0 ? openShop('flagship') : openStore(sh) });
  addInter({ scene: 'city', pos: V(W.spots.cafe), r: 3, label: () => '在露天咖啡座點一杯', act: () => say('咖啡座侍者', 'Covent Garden Café', ['晚安！今晚的特調是伯爵茶拿鐵，坐在紫藤下看塔燈亮起剛剛好。'], [{ t: '來一杯', fn: () => burst(player.g.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xfff0d0, 25) }]) });
  addInter({ scene: 'office', pos: V(OF.spots.exit), r: 2.4, label: () => '返回倫敦街區', act: exitOffice });
  addInter({ scene: 'office', pos: V(OF.spots.ceo), r: 2.2, label: () => '董事長辦公桌', act: () => say('董事長辦公桌', 'AROMAKER LONDON', ['桌上的螢幕顯示著今日待辦：新品「Thames Mist」的上市排程、會員沙龍名單，以及旗艦店的世界導覽。', '窗外就是你剛走過的倫敦街區。'], [{ t: '回到工作' }]) });
  const lines = { Thea: ['我負責會員服務。完成倫敦任務的旅人，會收到私人調香沙龍的邀請。'], Iris: ['我負責品牌行銷。這週的短影音主題是「雨中的倫敦」，素材會從這座世界裡直接取景。'], Theo: ['我負責會員服務。完成倫敦任務的旅人，會收到私人調香沙龍的邀請。'], Mila: ['我負責電商營運。旗艦店裡的心願單，之後可以直接串接官網的購物車。'] };
  for (const c of OF.staff) addInter({ scene: 'office', pos: () => c.pos, r: 2.4, label: () => `與 ${c.info[0]} 交談`, act: () => say(c.info[0], c.info[1], lines[c.info[0]]) });
}
function talkEleanor() {
  const n = ST.orbs.reduce((a, b) => a + b, 0);
  if (!ST.talked) {
    say('Eleanor', '禮賓', ['歡迎來到 AROMAKER LONDON 的倫敦街區。我是這裡的禮賓 Eleanor。', '城市裡藏著 12 個香氣精華，跟著金色光柱就能找到。順路去倫敦花店挑一束花、在水道玻璃橋上拍張照，再到右側拱廊的總部辦公室看看。', '全部完成後回來找我，旗艦店會為你準備一份專屬香氣。'], [{ t: '好的，出發', fn: () => { ST.talked = true; renderQuests(); save(); toast('任務已加入：香氣精華 0/12'); }, pri: true }]);
  } else if (ST.badge) {
    say('Eleanor', '禮賓', ['倫敦調香師，歡迎回來。', ST.bouquetName ? `你帶來的「${ST.bouquetName}」很適合搭配 No.02 Kensington Rose。` : '旗艦店隨時為你開門。'], [{ t: '謝謝' }]);
  } else {
    const left = questList().filter(q => !q.done).map(q => q.t).join('、');
    say('Eleanor', '禮賓', [`目前收集了 ${n}/12 個香氣精華。還差：${left}。`], [{ t: '繼續探索' }]);
  }
}
