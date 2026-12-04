import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FX } from './fx.js';
import { W, buildWorld, groundBounds, MAT, chanX, BRIDGES, BLVD } from './world2.js';
import { Crowd } from './crowd.js';
import { buildOffice, DEPTS } from './office.js';
import { buildMall } from './mall.js';
import { buildLobby } from './lobby.js';
import { buildCabin } from './cabin.js';
import { AIOps, NAMES as OPSN } from './aiops.js';
import { HUB } from './office.js';
import { bakeRoomEnv } from './deco.js';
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
let S = { ...DEF }, ST = { talked: false, orbs: Array(12).fill(0), bouquet: false, sky: false, office: false, badge: false, wish: [], cart: [], bags: 0 }, savedPos = null;
try { const d = JSON.parse(localStorage.getItem(SKEY) || 'null'); if (d) { Object.assign(S, d.S || {}); Object.assign(ST, d.ST || {}); savedPos = d.pos || null; } } catch (e) { }
function save() { try { localStorage.setItem(SKEY, JSON.stringify({ S, ST, pos: (player && cur === 'city' && !player.onRing && !ride) ? [player.g.position.x, player.g.position.z, player.face] : savedPos })); } catch (e) { } }

/* ---------------- renderer ---------------- */
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); T.setRenderer(renderer);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
T.setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
const camera = new THREE.PerspectiveCamera(58, 1, .1, 6000);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xb9c9d6, 90, 650);

const QUAL = { low: { dpr: 1.5, sh: 1024, bloom: false, ao: false, npc: 12 }, mid: { dpr: 2.5, sh: 2048, bloom: true, ao: false, npc: 22 }, high: { dpr: 3, sh: 4096, bloom: true, ao: true, npc: 34 } };
const NPCN = { low: 34, mid: 70, high: 100 };
let composer, bloom, gtao, grade, renderPass;
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uVig: { value: .36 }, uSat: { value: 1.08 }, uWarm: { value: .02 }, uT: { value: 0 }, uGrain: { value: .018 }, uCA: { value: .0012 }, uPx: { value: new THREE.Vector2(1 / 800, 1 / 800) }, uSharp: { value: .2 } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  // cinematic finish: edge-only chromatic fringe, soft filmic S-curve, split toning (cool shadows / warm highlights), gentle vignette, fine animated grain
  fragmentShader: `uniform sampler2D tDiffuse;uniform float uVig,uSat,uWarm,uT,uGrain,uCA,uSharp;uniform vec2 uPx;varying vec2 vUv;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  void main(){vec2 d=vUv-.5;float r2=dot(d,d);vec2 o=d*uCA*r2*4.;
  vec4 c=texture2D(tDiffuse,vUv);c.r=texture2D(tDiffuse,vUv+o).r;c.b=texture2D(tDiffuse,vUv-o).b;vec3 nb=texture2D(tDiffuse,vUv+vec2(uPx.x,0.)).rgb+texture2D(tDiffuse,vUv-vec2(uPx.x,0.)).rgb+texture2D(tDiffuse,vUv+vec2(0.,uPx.y)).rgb+texture2D(tDiffuse,vUv-vec2(0.,uPx.y)).rgb;vec3 det=c.rgb*4.-nb;c.rgb+=clamp(det,-.06,.06)*uSharp;
  float l=dot(c.rgb,vec3(.2126,.7152,.0722));c.rgb=mix(vec3(l),c.rgb,uSat);
  c.rgb=clamp(c.rgb,0.,1.);c.rgb=mix(c.rgb,c.rgb*c.rgb*(3.-2.*c.rgb),.22);
  l=dot(c.rgb,vec3(.2126,.7152,.0722));c.rgb+=mix(vec3(-.012,.004,.02),vec3(.03,.012,-.022),smoothstep(.15,.75,l));
  c.rgb+=vec3(uWarm,uWarm*.4,-uWarm);c.rgb*=1.-uVig*smoothstep(.04,.5,r2)*.9;
  c.rgb+=(h(vUv*vec2(913.,577.)+fract(uT)*97.)-.5)*uGrain;gl_FragColor=c;}`
};
function setupComposer() {
  const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt);
  renderPass = new RenderPass(scene, camera); composer.addPass(renderPass);
  gtao = new GTAOPass(scene, camera, 2, 2); gtao.output = GTAOPass.OUTPUT.Default; gtao.blendIntensity = .85;
  { const ro = gtao.renderOverride.bind(gtao); gtao.renderOverride = (...args) => { const hid = []; for (const k in crowds) for (const m of crowds[k].meshes()) if (m.visible) { m.visible = false; hid.push(m); } ro(...args); hid.forEach(m => m.visible = true); }; }
  gtao.updateGtaoMaterial({ radius: .55, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: 12, distanceFallOff: 1 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, radiusExponent: 1, rings: 2, samples: 12 });
  composer.addPass(gtao);
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .38, .45, 1.05); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  grade = new ShaderPass(GradeShader); composer.addPass(grade);
}
setupComposer();
// adaptive resolution: start at a safe density, step it up while frames are fast, down when they are slow
const GOV = { dpr: 0, ema: 1 / 60, n: 0, good: 0, aoOff: false };
const dprMax = () => Math.min(devicePixelRatio, QUAL[S.q].dpr), dprMin = () => Math.min(devicePixelRatio, S.q === 'low' ? 1 : 1.25);
function dprNow() { if (!GOV.dpr) GOV.dpr = Math.min(dprMax(), Math.max(dprMin(), TOUCH ? 1.75 : 2)); return Math.min(GOV.dpr, dprMax()); }
function govern(raw) {
  if (!inGame || document.hidden || raw > .25) return; GOV.ema += (raw - GOV.ema) * .05; if (++GOV.n < 45) return; GOV.n = 0;
  const fps = 1 / GOV.ema, cur0 = dprNow();
  if (fps < 46) { GOV.good = 0; if (cur0 > dprMin() + .01) { GOV.dpr = Math.max(dprMin(), cur0 - .25); resize(); } else if (QUAL[S.q].ao && gtao.enabled) { gtao.enabled = false; GOV.aoOff = true; } }
  else if (fps > 57) { if (++GOV.good >= 3 && cur0 < dprMax() - .01) { GOV.good = 0; GOV.dpr = Math.min(dprMax(), cur0 + .25); resize(); } }
  else GOV.good = 0;
}
function resize() {
  const w = innerWidth, h = innerHeight, q = QUAL[S.q];
  renderer.setPixelRatio(dprNow()); renderer.setSize(w, h, false); if (grade) { const pr = renderer.getPixelRatio(); grade.uniforms.uPx.value.set(1 / (w * pr), 1 / (h * pr)); }
  composer.setPixelRatio(dprNow()); composer.setSize(w, h);
  gtao.enabled = q.ao && !GOV.aoOff; bloom.enabled = q.bloom;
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

const OF = { scene: null }, ML = { scene: null }, LB = { scene: null }, CB = { scene: null }; const INT = { office: OF, mall: ML, lobby: LB, cabin: CB };
const ops = new AIOps(); let autoWalk = null, cutscene = false;
const sceneOf = (sc) => sc === 'city' ? scene : INT[sc].scene;
const goldTint = { gold: [0xc9a465, '#d8bb82', '#f1dfb4'], rose: [0xd39a86, '#e3b2a0', '#f6d8cc'], emerald: [0x7fb69b, '#8fcaa9', '#d3efdf'] };

/* ---------------- characters (sprites cut from the AROMAKER character sheet) ---------------- */
const SPR = ['mascot', 'p_wine', 'p_ivory', 'v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'people'];
const RV = ['R_navy', 'R_navy', 'R_navy', 'R_gown', 'R_trench', 'R_trench', 'R_grey', 'R_floral'];
const RVT = ['R_navy', 'R_beige', 'R_black', 'R_gown', 'R_trench', 'R_grey', 'R_floral'];
const streetV = () => Math.random() < .45 ? rpick(RVT) : rpick(NPCV);
const NPCV = ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v1', 'v3', 'mascot'];
let crowd = null, ocrowd = null, mcrowd = null, lcrowd = null, faceTex = [];
const crowds = {};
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
function spawnHeart(pos) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false })); sp.position.copy(pos); sp.scale.setScalar(.25); sceneOf(cur).add(sp); hearts.push({ sp, t: 0, v: new THREE.Vector3((Math.random() - .5) * .6, 1, (Math.random() - .5) * .6) }); }
function updateHearts(dt) { for (let i = hearts.length - 1; i >= 0; i--) { const h = hearts[i]; h.t += dt; h.sp.position.addScaledVector(h.v, dt); h.sp.scale.setScalar(.25 + h.t * .35); h.sp.material.opacity = 1 - h.t / 1.6; if (h.t > 1.6) { h.sp.parent.remove(h.sp); hearts.splice(i, 1); } } }
// emote bubble with the expressions from the sheet
const bubble = new THREE.Group(); const bubBg = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, transparent: true, depthWrite: false })); const bubFace = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
bubBg.scale.setScalar(.95); bubFace.position.z = .01; bubble.add(bubBg, bubFace); bubble.visible = false; bubBg.renderOrder = 30; bubFace.renderOrder = 31; bubFace.material.depthTest = false; bubBg.material.depthTest = false;
const EMOTES = ['kiss', 'hair', 'wink', 'perfume']; let emoteI = 0;
function doEmote() {
  if (!player || !inGame) return; const e = EMOTES[emoteI++ % EMOTES.length]; player.emote = e; player.emoteT = 0; player.emoteD = e === 'hair' ? 2.4 : 2.2;
  const fi = { kiss: 2, wink: 0, perfume: 3 }[e];
  if (fi !== undefined) { bubFace.material.map = faceTex[fi]; bubFace.material.needsUpdate = true; const a = faceTex[fi].userData.aspect; bubFace.scale.set(.78 * a, .78, 1); bubble.visible = true; sceneOf(cur).add(bubble); }
  if (e === 'kiss') setTimeout(() => { for (let i = 0; i < 4; i++) setTimeout(() => spawnHeart(player.g.position.clone().add(new THREE.Vector3(0, 1.55, 0))), i * 160); snd('chime'); }, 350);
  if (e === 'perfume') setTimeout(() => { burst(player.g.position.clone().add(new THREE.Vector3(0, 1.3, 0)), 0xffd9f0, 40); snd('chime'); }, 300);
}
function updateEmote(dt) {
  if (!player) return; const H = player.hs[cur]; H.frame = -1;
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
  if (player) { for (const k in player.hs) crowds[k].setVariant(player.hs[k], playerVariant()); return player; }
  player = { g: new THREE.Group(), vel: new THREE.Vector3(), face: 0, y: 0, vy: 0, grounded: true, onRing: false, stepPh: 0, hs: {} };
  for (const k in crowds) { player.hs[k] = crowds[k].add(playerVariant()); player.hs[k].visible = false; player.hs[k].plain = true; }
  player.h = player.hs.city; player.h.visible = true; return player;
}
function placePlayer(x, z, face, sc = 'city', walkIn = 0) {
  setScene(sc);
  sceneOf(sc).add(player.g);
  player.g.position.set(x, sc === 'city' && player.onRing ? W.ringProject(x, z).y : 0, z); player.face = face; player.vel.set(0, 0, 0); player.y = player.g.position.y; player.vy = 0;
  camYaw = face + PI; camDistCur = camDist;
  snapCam = true;
  if (walkIn) { autoWalk = { to: new THREE.Vector2(x + Math.sin(face) * walkIn, z + Math.cos(face) * walkIn), t: 0, max: 2.2 }; camDistCur = camDist * .55; }
}
let snapCam = true;
function colliders() { return cur === 'city' ? W : INT[cur]; }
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
  if (cutscene) tv.set(0, 0, 0);
  if (autoWalk) { autoWalk.t += dt; const dx = autoWalk.to.x - p.x, dz = autoWalk.to.y - p.z, d = Math.hypot(dx, dz);
    if (d < .18 || autoWalk.t > autoWalk.max) { const f = autoWalk.then; autoWalk = null; if (f) f(); } else tv.set(dx / d * 1.55, 0, dz / d * 1.55); }
  const acc = player.grounded ? 10 : 2.5;
  player.vel.x = damp(player.vel.x, tv.x, acc, dt); player.vel.z = damp(player.vel.z, tv.z, acc, dt);
  const sp = Math.hypot(player.vel.x, player.vel.z);
  if (!ride) {
    p.x += player.vel.x * dt; p.z += player.vel.z * dt;
    if (cur === 'city') { if (player.onRing) { const w = W.ringProject(p.x, p.z); p.x = w.x; p.z = w.z; player.ringY = w.y; } else { collide(p, .36, player.y); const b = groundBounds(p.x, p.z); p.x = b[0]; p.z = b[1]; } }
    else { collide(p, .36); const b = INT[cur].bounds(p.x, p.z); p.x = b[0]; p.z = b[1]; }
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
  const H = player.hs[cur]; for (const k in player.hs) player.hs[k].visible = k === cur; H.pos.copy(player.g.position); H.face = player.face; H.speed = player.grounded ? sp : 0;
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
  if (cine) { cine.t = (performance.now() - cine.t0) / 1000; const s = cine.spk.pos, a = cine.a0 - cine.t * .1, r = 3.2 - Math.min(1, cine.t / 4) * .8; camera.position.set(s.x + Math.sin(a) * r, 1.55 + Math.sin(cine.t * .5) * .08, s.z + Math.cos(a) * r); camera.lookAt(s.x, 1.25, s.z); if (cine.t > cine.dur) cine.end(); return; }
  if (cur === 'cabin') { camera.position.set(.95, 2.2, -.98 + Math.sin(performance.now() / 260) * .004 * (CB.moving ? 1 : 0)); camera.lookAt(-.2, .95, .7); return; }
  const sp = Math.hypot(player.vel.x, player.vel.z);
  // auto-follow behind when moving and not dragging
  if (sp > .6 && clock.elapsedTime - lastDrag > 1.6 && !ride) { let d = (player.face + PI) - camYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); camYaw += d * (1 - Math.exp(-.9 * dt)) * clamp(sp / 3, .2, 1); }
  camTarget.set(p.x, p.y + 1.25, p.z);
  const maxD = cur === 'office' ? Math.min(camDist, 4.6) : cur === 'mall' ? Math.min(camDist, 7) : camDist;
  rayDir.set(Math.sin(camYaw) * Math.cos(camPitch), Math.sin(camPitch), Math.cos(camYaw) * Math.cos(camPitch));
  let d = maxD;
  for (const b of colliders().colliders) { const t = rayBox(camTarget, rayDir, b); if (t !== null && t < d) d = Math.max(.6, t - .35); }
  camDistCur = d < camDistCur ? damp(camDistCur, d, 25, dt) : damp(camDistCur, d, 3, dt);
  camPos.copy(camTarget).addScaledVector(rayDir, camDistCur);
  if (cur !== 'city') { const I = INT[cur]; camPos.x = clamp(camPos.x, -I.L / 2 + .3, I.L / 2 - .3); camPos.z = clamp(camPos.z, -I.D / 2 + .3, (I.camZ ?? I.D / 2 - .3)); camPos.y = clamp(camPos.y, .5, I.H - .3); }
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
  const p = rpick(NAV), c = crowd.add(streetV(), p.x, p.y);
  Object.assign(c, { role, face: Math.random() * 6.28, sp: 1.15 + Math.random() * .3, plan: [], id: npcs.length, scale: .94 + Math.random() * .1 });
  npcs.push(c); return c;
}
function startPlan(c, skip) { c.plan = planFor(c); if (skip && c.plan[0] && c.plan[0].k === 'appear') c.plan.shift(); c.visible = true; c.inLobby = false; }
function spawnNPCs() {
  const roles = ['shopper', 'shopper', 'office', 'shopper', 'tourist', 'stroller', 'office', 'shopper', 'tourist', 'stroller'];
  for (let i = 0; i < NPCN.high; i++) { const c = spawnNPC(roles[i % roles.length]); startPlan(c, true); }
  // café terrace diners (seated: lowered so the table hides the legs)
  W.cafeSeats.forEach(([x, z, f], i) => { if (i % 3 === 2) return; const c = crowd.add(rpick(NPCV), x, z); c.face = f; c.sit = true; c.scale = .96; statics.push(c); });
  // staff and guests inside the glass hall
  applyNpcCount();
}
function applyNpcCount() { const n = NPCN[S.q]; npcs.forEach((c, i) => { c.active = i < n; if (!c.active) c.visible = false; else if (!c.hidden) c.visible = true; }); }
let frameNo = 0;
function stepTo(c, tx, tz, dt) {
  const p = c.pos, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
  if (d < .4) { c.speed = 0; c.cs = (c.cs || 0) * .5; return true; }
  let vx = dx / d, vz = dz / d, slow = 1;
  if (player && !c.noAvoid) { const px = player.g.position.x - p.x, pz = player.g.position.z - p.z, pd = Math.hypot(px, pz); if (pd < 1.8 && (px * vx + pz * vz) > 0) { const sg = Math.sign(vx * pz - vz * px) || 1; vx -= pz / pd * .8 * sg; vz += px / pd * .8 * sg; const l = Math.hypot(vx, vz); vx /= l; vz /= l; slow = .6; } }
  const want = c.sp * slow * Math.min(1, .35 + d / 1.4); c.cs = (c.cs ?? 0) + (want - (c.cs ?? 0)) * Math.min(1, dt * 2.6);
  const ox = p.x, oz = p.z; p.x += vx * c.cs * dt; p.z += vz * c.cs * dt;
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

/* office staff (inside HQ) + interior walkers */
const officeStaff = [], walkers = { office: [], mall: [], lobby: [], cabin: [] };
const SEATV = ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'mascot', 'v1', 'v6'];
function spawnOfficeStaff() {
  OF.seats.forEach(([x, z, f], i) => { if (i % 5 === 4) return; const c = ocrowd.add(rpick(SEATV), x, z); c.face = f; c.sit = true; c.typing = true; officeStaff.push(c); });
  OF.meetSeats.forEach(([x, z, f], i) => { if (i === 3 || i === 6) return; const c = ocrowd.add(rpick(SEATV), x, z); c.face = f; c.sit = true; officeStaff.push(c); });
  ['R_navy', 'R_trench', 'v2', 'R_floral', 'v5', 'R_grey', 'v3'].forEach((v) => { const p = rpick(OF.nav); const c = ocrowd.add(v, p.x, p.y); Object.assign(c, { sp: 1.05 + Math.random() * .25, plan: [], noAvoid: false }); walkers.office.push(c); });
}
function spawnAmbassadors() {
  CITY_DOORS = W.shops.filter(sh => Math.hypot(sh.door.x - 21.4, sh.door.z + 34) > 5 && Math.hypot(sh.door.x + 21.6, sh.door.z - 22) > 5).map((sh, i) => ({ side: Math.sign(sh.door.x), z: sh.door.z, mi: i }));
  SPK.city = spawnSpecial('mascot', 1.5, 85.4, PI, 'AROMAKER 代言人', 'Brand Ambassador', crowd, scene); W.circles.push({ x: 1.5, z: 85.4, r: .4 });
  SPK.lobby = spawnSpecial('mascot', 1.8, 8.6, PI, 'AROMAKER 代言人', 'Brand Ambassador', lcrowd, LB.scene); LB.circles.push({ x: 1.8, z: 8.6, r: .4 });
  SPK.mall = spawnSpecial('mascot', 1.9, 33.6, PI, 'AROMAKER 代言人', 'Brand Ambassador', mcrowd, ML.scene); ML.circles.push({ x: 1.9, z: 33.6, r: .4 });
  // realistic shoppers standing at shop windows (seen from behind, like real window-shopping)
  const back = ['R_navy', 'R_gown', 'R_trench', 'R_grey', 'R_floral'];
  W.shops.forEach((sh, i) => { if (i % 3) return; const w = sh.window; const c = crowd.add(back[i % back.length], w.x - sh.side * .5, w.z + (Math.random() - .5)); c.face = sh.side > 0 ? PI / 2 : -PI / 2; c.scale = .97 + Math.random() * .05; W.circles.push({ x: c.pos.x, z: c.pos.z, r: .35 }); });
  ML.shops.forEach((sh, i) => { if (i % 3 !== 1 && !sh.flagship) return; const c = mcrowd.add(back[i % back.length], sh.win.x, sh.win.y); c.face = sh.side > 0 ? PI / 2 : -PI / 2; ML.circles.push({ x: c.pos.x, z: c.pos.z, r: .35 }); });
}
function spawnLobby() {
  { const [x, z, f] = LB.receptionist; const c = spawnSpecial('v6', x, z, f, 'Grace', '接待處', lcrowd, LB.scene); LB.circles.push({ x, z, r: .4 }); }
  { const p = LB.spots.guard; const c = spawnSpecial('R_navy', p.x, p.z, 0, 'Henry', '大樓保全', lcrowd, LB.scene); LB.circles.push({ x: p.x, z: p.z, r: .45 }); LB.guard = c; }
  { const [x, z, f] = LB.barista; const c = lcrowd.add('v2', x, z); c.face = f; }
  LB.seats.forEach(([x, z, f]) => { const c = lcrowd.add(rpick(SEATV), x, z); c.face = f; c.sit = true; });
  for (let i = 0; i < 14; i++) { const c = lcrowd.add(i % 3 ? streetV() : rpick(['R_navy', 'R_trench', 'v1', 'v3']), 0, 0); Object.assign(c, { sp: 1.05 + Math.random() * .25, plan: [{ k: 'wait', t: i * 1.6 }, { k: 'tp', x: 0, z: 0, vis: false }] }); c.visible = false; walkers.lobby.push(c); }
}
function spawnMall() {
  ML.clerks.forEach(([x, z, f], i) => { const c = mcrowd.add(rpick(['v1', 'v2', 'v4', 'v6', 'R_trench', 'R_navy']), x, z); c.face = f; });
  ML.seats.forEach(([x, z, f], i) => { if (i % 2) return; const c = mcrowd.add(rpick(SEATV), x, z); c.face = f; c.sit = true; });
  for (const [x, y, z, f] of ML.galRail) { const c = mcrowd.add(Math.random() < .5 ? streetV() : rpick(['R_navy', 'R_gown', 'R_trench', 'R_floral']), x, z); c.pos.y = y; c.face = f; }
  for (const L of Object.keys(ML.gal)) for (let i = 0; i < 9; i++) { const p = rpick(ML.gal[L]); const c = mcrowd.add(streetV(), p.x, p.z); c.pos.y = +L; Object.assign(c, { sp: 1 + Math.random() * .3, plan: [], gal: +L, inLobby: true, scale: .95 + Math.random() * .08 }); walkers.mall.push(c); }
  const riders = []; ML.esc.forEach((e, k) => { for (let i = 0; i < 2; i++) { const c = mcrowd.add(rpick(['R_navy', 'R_trench', 'R_grey', 'v1', 'v3', 'v5']), e.a.x, e.a.z); riders.push({ c, e, t: i * .5 + k * .13 }); } });
  ML.anim.push((t, dt) => { for (const r of riders) { r.t = (r.t + (dt || .016) * .055) % 1; const { a, m0, m1, b } = r.e, u = r.t; const P = u < .08 ? a.clone().lerp(m0, u / .08) : u < .92 ? m0.clone().lerp(m1, (u - .08) / .84) : m1.clone().lerp(b, (u - .92) / .08); r.c.pos.copy(P); r.c.face = Math.atan2(b.x - a.x, b.z - a.z); r.c.speed = (u < .08 || u > .92) ? 1 : 0; } });
  for (let i = 0; i < 40; i++) { const p = rpick(ML.nav); const c = mcrowd.add(streetV(), p.x, p.y); Object.assign(c, { sp: 1.05 + Math.random() * .3, plan: [], scale: .95 + Math.random() * .08 }); walkers.mall.push(c); if (Math.random() < .5) c.bag = new THREE.Color(rpick(ML.shops).col).getHex(); }
}
function walkerPlan(c, sc) {
  const P = []; const go = (v) => P.push({ k: 'go', to: v.clone() }), wait = (t, face) => P.push({ k: 'wait', t, face });
  if (sc === 'lobby') {
    const Wy = LB.way, lane = V2(rpick(LB.lanes), 0), jit = (v, a = .6) => V2(v.x + (Math.random() - .5) * a, v.y + (Math.random() - .5) * a);
    const r = Math.random(), tp = (v, vis) => P.push({ k: 'tp', x: v.x, z: v.y, vis });
    if (r < .4) { // visitor or staff arriving: door → (reception) → gate lane → lift → ride up
      tp(Wy.door, true); if (Math.random() < .6) { go(jit(Wy.recep, 1.2)); wait(2 + Math.random() * 3, PI); }
      go(V2(lane.x, Wy.pre.y)); go(V2(lane.x, Wy.post.y)); go(jit(Wy.lift, 4)); P.push({ k: 'lift' }); wait(1.2, PI); tp(Wy.lift, false); wait(4 + Math.random() * 8);
    } else if (r < .75) { // leaving: lift → gate → door
      tp(jit(Wy.lift, 4), true); P.push({ k: 'lift' }); wait(.8, 0); go(V2(lane.x, Wy.post.y)); go(V2(lane.x, Wy.pre.y)); if (Math.random() < .3) { go(jit(Wy.cafe, .8)); wait(3 + Math.random() * 4, PI / 2); }
      go(jit(Wy.door, .6)); tp(Wy.door, false); wait(3 + Math.random() * 6);
    } else { // guests: café / lounge / directory
      tp(Wy.door, true); go(jit(Wy.dir, .5)); wait(2 + Math.random() * 2, PI); go(jit(Math.random() < .5 ? Wy.cafe : Wy.lounge, 1)); wait(4 + Math.random() * 6, Math.random() * 6); go(jit(Wy.door, .6)); tp(Wy.door, false); wait(2 + Math.random() * 5);
    }
    return P;
  }
  if (sc === 'mall' && c.gal) { const p = rpick(ML.gal[c.gal].filter(q => Math.sign(q.x) === Math.sign(c.pos.x))); go(V2(p.x, p.z)); wait(1 + Math.random() * 4, Math.random() < .5 ? (c.pos.x > 0 ? -PI / 2 : PI / 2) : undefined); return P; }
  if (sc === 'mall') {
    const sh = rpick(ML.shops), sf = sh.side > 0 ? PI / 2 : -PI / 2;
    go(V2(sh.front.x + (Math.random() - .5) * .8, sh.front.y + (Math.random() - .5) * 2)); wait(2 + Math.random() * 4, sf);
    if (Math.random() < .55) { const d = V2(sh.door.x, sh.door.z); go(V2(sh.front.x, sh.cz)); go(d); go(sh.inside); wait(4 + Math.random() * 7, sf + PI * (Math.random() < .5 ? 0 : 1)); go(d); go(V2(sh.front.x, sh.cz)); if (Math.random() < .5) P.push({ k: 'bag', col: new THREE.Color(sh.col).getHex() }); }
    else { go(rpick(ML.nav)); wait(1 + Math.random() * 3); }
  } else {
    const r = Math.random();
    if (r < .3) { go(V2(OF.spots.tea.x + (Math.random() - .5) * 2, OF.spots.tea.z + 1)); wait(4 + Math.random() * 5, PI); }
    else if (r < .6) { const b = rpick(OF.boards); go(V2(b.pos.x + (Math.random() - .5), b.pos.z)); wait(3 + Math.random() * 4, Math.atan2(b.pos.x - b.pos.x, -1)); }
    else { go(rpick(OF.nav)); wait(1.5 + Math.random() * 4); }
  }
  return P;
}
function updateWalkers(list, dt) {
  for (const c of list) {
    if (!c.plan.length) c.plan = walkerPlan(c, cur);
    const st = c.plan[0]; c.speed = 0;
    if (st.k === 'go') { if (stepTo(c, st.to.x, st.to.y, dt)) c.plan.shift(); }
    else if (st.k === 'wait') { st.t -= dt; if (st.face !== undefined) { let df = st.face - c.face; df = Math.atan2(Math.sin(df), Math.cos(df)); c.face += df * (1 - Math.exp(-4 * dt)); } if (st.t <= 0) c.plan.shift(); }
    else if (st.k === 'bag') { c.bag = st.col; c.plan.shift(); }
    else if (st.k === 'tp') { c.pos.x = st.x; c.pos.z = st.z; c.visible = st.vis; c.plan.shift(); }
    else if (st.k === 'lift') { openLift(INT[cur], c.pos.x); c.plan.shift(); }
  }
  for (let i = 0; i < list.length; i++) { const A = list[i]; for (let j = i + 1; j < list.length; j++) { const B = list[j], a = A.pos, b = B.pos, dx = b.x - a.x, dz = b.z - a.z, d = dx * dx + dz * dz; if (Math.abs(a.y - b.y) < 1 && d < .36 && d > 1e-4) { const l = Math.sqrt(d), k = (.6 - l) * .5; a.x -= dx / l * k; a.z -= dz / l * k; b.x += dx / l * k; b.z += dz / l * k; } } }
}
function updateOfficeStaff() { }

/* ---------------- named characters + labels ---------------- */
function labelSprite(t, sub, scale = 1) { const tx = new THREE.CanvasTexture(T.label(t, sub)); tx.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthWrite: false, transparent: true })); s.scale.set(2 * scale, .5 * scale, 1); s.renderOrder = 10; return s; }
function spawnSpecial(variant, x, z, face, name, role, cr, sc) {
  const c = (cr || crowd).add(variant, x, z); c.face = face; c.plain = true;
  const l = labelSprite(name, role, .9); l.position.set(x, 2.1, z); (sc || scene).add(l); c.label = l; return c;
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
    const nc = new THREE.Color(NOTES[ORB_NOTE[i]][3]); const cm = orbCoreM.clone(); cm.emissive = nc.clone().lerp(new THREE.Color(0xffffff), .15);
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(.22, 3), cm); g.add(core);
    const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(.42, 0), orbWireM); g.add(wire);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: nc, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .9 })); glow.scale.setScalar(2.2); g.add(glow);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.05, .3, 14, 8, 1, true), new THREE.MeshBasicMaterial({ color: nc, transparent: true, opacity: .14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.y = 7; g.add(beam);
    g.visible = !ST.orbs[i]; scene.add(g); orbs.push({ g, wire, base: p[1], i });
  });
}
const fx = new FX(S.q === 'low');
const bursts = [];
function burst(pos, col = 0xffd58a, n = 50) {
  const g = new THREE.BufferGeometry(), arr = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) { arr.set([pos.x, pos.y, pos.z], i * 3); const v = new THREE.Vector3(Math.random() - .5, Math.random() * .9 + .2, Math.random() - .5).normalize().multiplyScalar(2 + Math.random() * 3); vel.push(v); }
  g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  if (!window.__dot) { const c = document.createElement('canvas'); c.width = c.height = 64; const g2 = c.getContext('2d'); const r = g2.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.4, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g2.fillStyle = r; g2.fillRect(0, 0, 64, 64); window.__dot = new THREE.CanvasTexture(c); }
  const m = new THREE.PointsMaterial({ color: col, size: .16, map: window.__dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(g, m); sceneOf(cur).add(pts); bursts.push({ pts, vel, t: 0 });
}
function updateOrbs(t, dt) {
  for (const o of orbs) {
    if (!o.g.visible) continue;
    if (!o.mag) o.g.position.y = o.base + Math.sin(t * 2 + o.i) * .15; o.wire.rotation.y = t * 1.2 + o.i; o.wire.rotation.x = t * .7;
    if (player && cur === 'city' && inGame && !ride) {
      const pp = player.g.position, dd = Math.hypot(pp.x - o.g.position.x, pp.z - o.g.position.z); if (Math.abs(pp.y + 1 - o.g.position.y) < 2.5 && dd < 3.4) o.mag = true;
      if (o.mag) { o.g.position.lerp(new THREE.Vector3(pp.x, pp.y + 1.1, pp.z), Math.min(1, dt * 7)); o.g.scale.setScalar(Math.max(.4, Math.min(1, dd / 2))); if (dd < .55) { o.mag = false; o.g.scale.setScalar(1); collectOrb(o); } }
    }
  }
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i]; b.t += dt; const a = b.pts.geometry.attributes.position;
    for (let k = 0; k < b.vel.length; k++) { b.vel[k].y -= 4 * dt; a.setXYZ(k, a.getX(k) + b.vel[k].x * dt, a.getY(k) + b.vel[k].y * dt, a.getZ(k) + b.vel[k].z * dt); }
    a.needsUpdate = true; b.pts.material.opacity = 1 - b.t / 1.1;
    if (b.t > 1.1) { b.pts.parent.remove(b.pts); b.pts.geometry.dispose(); bursts.splice(i, 1); }
  }
}
function noteCard(nt) { const el = $('noteCard'); el.querySelector('i').style.background = nt[3]; el.querySelector('i').style.boxShadow = `0 0 18px ${nt[3]}`; el.querySelector('small').textContent = nt[2] === 3 ? '珍藏收藏 · COLLECTION' : `${TIER[nt[2]]} · ${TIER_EN[nt[2]]} NOTE`; el.querySelector('b').textContent = nt[0]; el.querySelector('em').textContent = nt[1]; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); clearTimeout(noteCard.t); noteCard.t = setTimeout(() => el.classList.remove('on'), 2600); }
function collectOrb(o) {
  o.g.visible = false; ST.orbs[o.i] = 1; const nt = NOTES[ORB_NOTE[o.i]]; burst(o.g.position, new THREE.Color(nt[3]).getHex(), 50); snd('chime'); noteCard(nt);
  const n = ST.orbs.reduce((a, b) => a + b, 0); $('orbN').textContent = n;
  $('orbs').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }], { duration: 400 });
  renderQuests(); save(); dayEv('orb');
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
  renderer.toneMappingExposure = cur === 'office' ? .72 : cur === 'mall' ? .74 : cur === 'lobby' ? .72 : .74 + night * .35 + wx * .12;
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
function dlgAdvance() { if (!dlgOpen) return; if (dlgShown < dlgFull.length) { dlgShown = dlgFull.length; $('dTxt').textContent = dlgFull; renderChoices(); } else { const b = $('dCh').querySelector('button'); b && b.click(); } }
$('dTxt').onclick = dlgAdvance;
function closeDlg() { dlgOpen = false; $('dlg').classList.add('hide'); document.body.classList.remove('talk'); }
function updateDlg(dt) { if (!dlgOpen || dlgShown >= dlgFull.length) return; const before = Math.floor(dlgShown); dlgShown = Math.min(dlgFull.length, dlgShown + dt * 38); if (Math.floor(dlgShown) !== before) { $('dTxt').textContent = dlgFull.slice(0, Math.floor(dlgShown)); if (dlgShown >= dlgFull.length) renderChoices(); } }

/* ---------------- game: 調香師之旅 · The Perfumer's Journey ---------------- */
const NOTES = [['佛手柑', 'Bergamot', 0, '#f3d36b'], ['粉紅胡椒', 'Pink Pepper', 0, '#f08a9a'], ['西西里檸檬', 'Sicilian Lemon', 0, '#f2e27a'], ['黑醋栗', 'Blackcurrant', 0, '#a46cc0'],
  ['紫藤', 'Wisteria', 1, '#b48ae0'], ['大馬士革玫瑰', 'Damask Rose', 1, '#e86a8a'], ['茉莉', 'Jasmine', 1, '#fff0c8'], ['鳶尾', 'Orris', 1, '#9aa6e0'],
  ['檀香', 'Sandalwood', 2, '#c8955a'], ['琥珀', 'Amber', 2, '#e0a040'], ['白麝香', 'White Musk', 2, '#efe6dc'], ['香草', 'Vanilla', 2, '#ead2a0']];
const TIER = ['前調', '中調', '基調'], TIER_EN = ['TOP', 'HEART', 'BASE'];
const ORB_NOTE = [1, 2, 4, 3, 5, 6, 8, 7, 11, 10, 9, 0];
const hasNote = (ni) => !!ST.orbs[ORB_NOTE.indexOf(ni)];
const tc = (t) => ST.orbs.reduce((a, v, i) => a + (v && NOTES[ORB_NOTE[i]][2] === t ? 1 : 0), 0);
const nearestOrb = (t) => { let b = null, bd = 1e9; const pp = player ? player.g.position : new THREE.Vector3(); for (const o of orbs) if (o.g.visible && NOTES[ORB_NOTE[o.i]][2] === t) { const d = o.g.position.distanceTo(pp); if (d < bd) { bd = d; b = o.g.position; } } return b ? { sc: 'city', p: b } : null; };
const parfumShop = () => ML.shops && ML.shops.find(x => x.flagship === 'parfum');
const CH = [
  { n: '第一章', t: '倫敦初見', en: 'Arrival in London', d: '沿著紫藤大道，收集清新的前調精華。', steps: [
    { t: () => '與禮賓 Eleanor 交談', done: () => ST.talked, tg: () => ({ sc: 'city', p: W.spots.flagship.clone().add(new THREE.Vector3(2, 0, 1.5)) }) },
    { t: () => `收集前調精華 ${tc(0)}/4`, done: () => tc(0) >= 4, tg: () => nearestOrb(0) },
    { t: () => '在水道玻璃橋上拍照留念', done: () => ST.sky, tg: () => ({ sc: 'city', p: W.spots.bridgePhoto }) }] },
  { n: '第二章', t: '品牌之心', en: 'Heart of the Maison', d: '走進 A 塔，看見 AROMAKER 的 AI 團隊如何運作。', steps: [
    { t: () => `收集中調精華 ${tc(1)}/4`, done: () => tc(1) >= 4, tg: () => nearestOrb(1) },
    { t: () => '在總部大廳登記訪客證', done: () => ST.pass, tg: () => ({ sc: 'lobby', p: LB.spots.reception }) },
    { t: () => '搭電梯參觀 8F AI 總部', done: () => ST.office, tg: () => ({ sc: 'office', p: OF.spots.hub || OF.spots.reception }) }] },
  { n: '第三章', t: '調香師之夜', en: "The Perfumer's Night", d: '集齊基調，在泰晤士河畔調一瓶只屬於你的香水。', steps: [
    { t: () => `收集基調精華 ${tc(2)}/4`, done: () => tc(2) >= 4, tg: () => nearestOrb(2) },
    { t: () => '走進 AROMAKER LONDON 購物中心', done: () => ST.mall, tg: () => ({ sc: 'mall', p: ML.spawn }) },
    { t: () => '在調香吧調製你的專屬香水', done: () => !!ST.perfume, tg: () => ({ sc: 'mall', p: parfumShop().counter }) }] },
];
const SIDE = [{ t: () => '支線 · 在倫敦花店挑一束花', done: () => ST.bouquet, tg: () => ({ sc: 'city', p: W.spots.florist }) }, { t: () => '支線 · 在購物中心買下第一件單品', done: () => (ST.bags || 0) > 0, tg: () => ({ sc: 'mall', p: ML.spawn }) }];
function questList() { return CH.flatMap(c => c.steps).map(x => ({ t: x.t(), done: x.done(), tg: x.tg })); }
function chIndex() { const i = CH.findIndex(c => c.steps.some(x => !x.done())); return i < 0 ? CH.length : i; }
let curQ = null, curStep = null, curAway = false;
function curTarget() {
  if (!curStep || !inGame) return null; const T0 = curStep.tg(); if (!T0 || !T0.p) return null;
  curAway = T0.sc !== cur; if (!curAway) return T0.p;
  if (cur === 'city') return T0.sc === 'mall' ? W.spots.mallDoor : W.spots.officeDoor;
  if (cur === 'lobby') return T0.sc === 'office' ? LB.spots.lift : LB.spots.exit;
  if (cur === 'office') return OF.spots.exit;
  if (cur === 'mall') return ML.spots.exit;
  return null;
}
function renderQuests() {
  const ci = chIndex(); const ch = CH[Math.min(ci, CH.length - 1)];
  curStep = ci < CH.length ? ch.steps.find(x => !x.done()) : SIDE.find(x => !x.done()) || null; curQ = curStep;
  const done = ch.steps.filter(x => x.done()).length, total = CH.reduce((a, c) => a + c.steps.length, 0), all = CH.reduce((a, c) => a + c.steps.filter(x => x.done()).length, 0);
  const q = $('quest'); q.innerHTML = '';
  const h = document.createElement('div'); h.className = 'qh'; h.innerHTML = `<span class="qc"></span><b></b><em></em>`; h.children[0].textContent = ci < CH.length ? `${ch.n} · ${done}/${ch.steps.length}` : '旅程完成'; h.children[1].textContent = ci < CH.length ? ch.t : 'AROMAKER 調香師'; h.children[2].textContent = ci < CH.length ? ch.en : 'Maître Parfumeur';
  const bar = document.createElement('div'); bar.className = 'qbar'; bar.innerHTML = `<i style="width:${Math.round(all / total * 100)}%"></i>`;
  const ul = document.createElement('ul'); ul.id = 'qList';
  const list = ci < CH.length ? ch.steps : SIDE;
  list.forEach(x => { const li = document.createElement('li'); if (x.done()) li.className = 'done'; else if (x === curStep) li.className = 'cur'; const i = document.createElement('i'); const sp = document.createElement('span'); sp.textContent = x.t(); li.append(i, sp); if (x === curStep) { const d = document.createElement('small'); d.id = 'qDist'; li.append(d); } ul.append(li); });
  q.append(h, bar, ul);
  $('orbN').textContent = ST.orbs.reduce((a, b) => a + b, 0); renderNotes(); renderRank();
  if (inGame && ST.ch === undefined) { ST.ch = ci; save(); chQ.push(['start', Math.min(ci, CH.length - 1)]); setTimeout(pumpChapter, 3000); }
  if (inGame && ci > (ST.ch || 0)) { const prev = ST.ch || 0; ST.ch = ci; save(); queueChapter(prev, ci); }
}
function renderNotes() { const el = $('orbDots'); if (!el) return; el.innerHTML = ''; NOTES.forEach((n, i) => { const d = document.createElement('i'); if (hasNote(i)) d.style.background = n[3]; el.append(d); }); }
let chQ = [];
function queueChapter(prev, next) { if (prev < next) chQ.push(['done', prev]); if (next < CH.length) chQ.push(['start', next]); else chQ.push(['end']); pumpChapter(); }
function pumpChapter() {
  if (!chQ.length || !$('chap').classList.contains('hide')) return;
  if (cutscene || dlgOpen || cine) { setTimeout(pumpChapter, 800); return; }
  const [k, i] = chQ.shift();
  if (k === 'end') { setTimeout(showEnding, 400); return; }
  if (k === 'rank') { const R = RANKS[i], u = UNLOCK[i]; const el = $('chap'); $('chK').textContent = `等級提升 · LEVEL ${i + 1}`; $('chT').textContent = R[1]; $('chE').textContent = R[2]; $('chD').textContent = u ? `解鎖新造型：${u[1]}（設定 › 角色造型）` : '你的調香之路更進一步'; el.className = 'done'; void el.offsetWidth; el.classList.add('on'); snd('fanfare');
    if (player) for (let j = 0; j < 3; j++) setTimeout(() => burst(player.g.position.clone().add(new THREE.Vector3(0, 1.6, 0)), 0xc9a6ea, 60), j * 250);
    if (player && cur === 'city') for (let j = 0; j < 5; j++) setTimeout(() => fx.shell(player.g.position.x + (Math.random() - .5) * 30, 26 + Math.random() * 10, player.g.position.z - 30 - Math.random() * 20), j * 380);
    setTimeout(() => { el.classList.remove('on'); setTimeout(() => { el.classList.add('hide'); setTimeout(pumpChapter, 300); }, 750); }, 3900); return; }
  const c = CH[i]; $('chK').textContent = k === 'done' ? `${c.n} 完成` : c.n; $('chT').textContent = c.t; $('chE').textContent = c.en; $('chD').textContent = k === 'done' ? '新的香氣篇章即將展開' : c.d;
  const el = $('chap'); el.className = k === 'done' ? 'done' : ''; void el.offsetWidth; el.classList.add('on'); snd(k === 'done' ? 'fanfare' : 'chime');
  if (k === 'done' && player && cur === 'city') for (let j = 0; j < 4; j++) setTimeout(() => fx.shell(player.g.position.x + (Math.random() - .5) * 30, 26 + Math.random() * 10, player.g.position.z - 30 - Math.random() * 20), j * 450);
  if (k === 'done' && player) for (let j = 0; j < 3; j++) setTimeout(() => burst(player.g.position.clone().add(new THREE.Vector3(0, 1.6, 0)), 0xffe2a0, 60), j * 250);
  setTimeout(() => { el.classList.remove('on'); setTimeout(() => { el.classList.add('hide'); setTimeout(pumpChapter, 300); }, 750); }, 3900);
}
function bottleSVGn(ids, big) {
  const c = ids.map(i => NOTES[i][3]); const w = big ? 150 : 90, hgt = big ? 200 : 120; const gid = 'bf' + (bottleSVGn.n = (bottleSVGn.n || 0) + 1);
  return `<svg viewBox="0 0 90 120" width="${w}" height="${hgt}"><defs><linearGradient id="${gid}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${c[2] || '#e8d6b0'}"/><stop offset=".5" stop-color="${c[1] || '#f3e6cf'}"/><stop offset="1" stop-color="${c[0] || '#fff8e8'}"/></linearGradient></defs>
    <rect x="35" y="6" width="20" height="16" rx="3" fill="#d8bb82"/><rect x="39" y="20" width="12" height="8" fill="#b8955a"/>
    <rect x="14" y="28" width="62" height="86" rx="10" fill="rgba(255,255,255,.18)" stroke="#f1dfb4" stroke-width="2"/>
    <rect class="fill" x="18" y="${ids.length ? 34 : 110}" width="54" height="${ids.length ? 76 : 0}" rx="7" fill="url(#${gid})" opacity=".92"/>
    <rect x="28" y="62" width="34" height="22" rx="2" fill="#0d2420" stroke="#d8bb82" stroke-width="1"/><text x="45" y="76" font-size="5.2" letter-spacing=".3" text-anchor="middle" fill="#f1dfb4" font-family="Georgia">AROMAKER</text>
    <rect x="20" y="34" width="6" height="70" rx="3" fill="rgba(255,255,255,.35)"/></svg>`;
}
let pick = [null, null, null];
function openPerfumer() {
  if (![0, 1, 2].every(t => tc(t) > 0)) { const miss = [0, 1, 2].filter(t => !tc(t)).map(t => TIER[t]).join('、'); say('Olivier', '首席調香師', ['歡迎來到 AROMAKER 調香吧。調一瓶香水需要前調、中調、基調各一種精華。', `你還缺少：${miss}。城市裡的金色光柱會帶你找到它們。`], [{ t: '先去收集', pri: true }, { t: '直接選購香水', fn: () => openShop('flagship') }]); return; }
  pick = ST.perfume ? ST.perfume.notes.slice() : [0, 1, 2].map(t => NOTES.findIndex((n, i) => n[2] === t && hasNote(i)));
  const rows = $('pfRows'); rows.innerHTML = '';
  [0, 1, 2].forEach(t => { const r = document.createElement('div'); r.className = 'pfr'; const lb = document.createElement('label'); lb.innerHTML = `<b>${TIER[t]}</b><small>${TIER_EN[t]}</small>`; r.append(lb); const g = document.createElement('div'); g.className = 'chips';
    NOTES.forEach((n, i) => { if (n[2] !== t) return; const b = document.createElement('button'); const own = hasNote(i); b.className = 'chip' + (own ? '' : ' lock') + (pick[t] === i ? ' on' : ''); b.dataset.ni = i; b.innerHTML = `<i style="background:${own ? n[3] : '#3a4a46'}"></i><span>${own ? n[0] : '未收集'}</span>`; if (own) b.onclick = () => { pick[t] = i; snd('click'); openPerfumerRefresh(); }; g.append(b); });
    r.append(g); rows.append(r); });
  openPerfumerRefresh(); $('pf').classList.remove('hide'); $('pfRes').classList.add('hide'); $('pfMain').classList.remove('hide'); document.body.classList.add('talk');
}
function pfName(p) { return `${NOTES[p[1]][0]}・${NOTES[p[2]][0]}`; }
function openPerfumerRefresh() {
  $('pfRows').querySelectorAll('.chip').forEach((b) => { const ni = +b.dataset.ni; b.classList.toggle('on', pick[NOTES[ni][2]] === ni); });
  $('pfBottle').innerHTML = bottleSVGn(pick, true); $('pfName').textContent = `「${pfName(pick)}」`; $('pfEn').textContent = `${NOTES[pick[0]][1]} · ${NOTES[pick[1]][1]} · ${NOTES[pick[2]][1]}`;
}
if ($('pfGo')) $('pfGo').onclick = () => {
  $('pfMain').classList.add('hide'); $('pfRes').classList.remove('hide'); $('pfResB').innerHTML = bottleSVGn(pick, true); $('pfResN').textContent = `「${pfName(pick)}」`; $('pfResE').textContent = `前調 ${NOTES[pick[0]][0]} · 中調 ${NOTES[pick[1]][0]} · 基調 ${NOTES[pick[2]][0]}`;
  const first = !ST.perfume; ST.perfume = { notes: pick.slice(), name: pfName(pick) }; ST.bags = (ST.bags || 0) + 1; for (const k in player.hs) player.hs[k].bag = 0x0d2420; save(); snd('fanfare');
  for (let j = 0; j < 4; j++) setTimeout(() => burst(player.g.position.clone().add(new THREE.Vector3(0, 1.5, 0)), new THREE.Color(NOTES[pick[j % 3]][3]).getHex(), 60), j * 200);
  if (first) toast('任務完成：調製你的專屬香水'); dayEv('craft');
};
if ($('pfClose')) $('pfClose').onclick = $('pfOk').onclick = () => { $('pf').classList.add('hide'); document.body.classList.remove('talk'); renderQuests(); };
function showEnding() {
  const p = ST.perfume; $('badge').innerHTML = `<div class="eb">${p ? bottleSVGn(p.notes, true) : ''}</div><div class="ek">THE PERFUMER'S JOURNEY · 旅程完成</div><h2>AROMAKER 調香師</h2><p class="en">Maître Parfumeur de Londres</p><p class="et"></p><button class="cta gold" style="width:100%" id="bBadge">繼續漫步倫敦</button>`;
  $('badge').querySelector('.et').textContent = p ? `你的專屬香水「${p.name}」已收進購物袋。三個篇章、十二種精華，歡迎正式成為 AROMAKER 的調香師。` : '三個篇章全部完成。';
  $('bBadge').onclick = () => $('badge').classList.add('hide'); $('badge').classList.remove('hide'); ST.badge = true; save(); snd('fanfare');
  if (player) for (let i = 0; i < 5; i++) setTimeout(() => burst(player.g.position.clone().add(new THREE.Vector3(0, 1.6, 0)), [0xffe2a0, 0xc9a6ea, 0xffffff][i % 3], 70), i * 220);
}
function showBadge() { showEnding(); }
/* ======== GAME SYSTEMS: growth (XP & rank), feedback, exploration (hidden bottles), sharing (photo mode) ======== */
const RANKS = [[0, '見習調香師', 'Apprentice'], [120, '香氣學徒', 'Scent Student'], [320, '調香師', 'Perfumer'], [620, '資深調香師', 'Senior Perfumer'], [1000, '首席調香師', 'Maître Parfumeur']];
const UNLOCK = { 1: ['wine', '酒紅造型'], 2: ['ivory', '象牙白造型'] };
const charNeed = { black: 0, wine: 1, ivory: 2 };
function xpNow() { const o = ST.orbs.reduce((a, b) => a + b, 0), st = CH.flatMap(c => c.steps).filter(x => x.done()).length, v = (ST.vault || []).filter(Boolean).length;
  return o * 20 + st * 40 + v * 40 + Math.min(ST.photos || 0, 12) * 10 + Math.min(ST.bags || 0, 10) * 15 + (ST.perfume ? 100 : 0) + (ST.bouquet ? 20 : 0) + (ST.dailyXP || 0); }
const rankOf = (x) => { let r = 0; RANKS.forEach((k, i) => { if (x >= k[0]) r = i; }); return r; };
let lastXp = null;
function renderRank() {
  const x = xpNow(), r = rankOf(x), nx = RANKS[r + 1], el = $('rank'); if (!el) return;
  el.querySelector('b').textContent = `Lv.${r + 1}`; el.querySelector('span').textContent = RANKS[r][1];
  el.querySelector('i').style.width = nx ? `${Math.round((x - RANKS[r][0]) / (nx[0] - RANKS[r][0]) * 100)}%` : '100%';
  const vn = (ST.vault || []).filter(Boolean).length; if ($('vaultN')) $('vaultN').textContent = vn;
  if (lastXp !== null && x > lastXp && inGame) xpPop(x - lastXp);
  lastXp = x;
  if (ST.rank === undefined) ST.rank = r;
  if (inGame && r > ST.rank) { for (let k = ST.rank + 1; k <= r; k++) chQ.push(['rank', k]); ST.rank = r; save(); setTimeout(pumpChapter, 600); }
  syncLocks();
}
function xpPop(n) { const el = document.createElement('div'); el.className = 'xpop'; el.textContent = `+${n} 調香經驗`; document.body.append(el); setTimeout(() => el.remove(), 1500); try { navigator.vibrate && navigator.vibrate(18); } catch (e) { } }
function syncLocks() { const r = rankOf(xpNow()); $('sChar').querySelectorAll('button').forEach(b => { const need = charNeed[b.dataset.v] || 0; b.classList.toggle('lock', r < need); b.title = r < need ? `達到「${RANKS[need][1]}」解鎖` : ''; }); }
$('sChar').querySelectorAll('button').forEach(b => b.onclick = () => { const need = charNeed[b.dataset.v] || 0; if (rankOf(xpNow()) < need) { toast(`🔒 ${b.textContent}：達到「${RANKS[need][1]}」解鎖`); snd('click'); return; } S.char = b.dataset.v; syncSet(); if (player) spawnPlayer(); save(); });
// hidden collector's bottles inside the buildings — rewards exploring every interior
const VAULT = [];
function buildVault() {
  const gm = new THREE.MeshStandardMaterial({ color: 0xf6d27a, metalness: .9, roughness: .18, emissive: 0x7a5410, emissiveIntensity: .9 });
  const bodyG = new THREE.CylinderGeometry(.13, .15, .3, 8), capG = new THREE.OctahedronGeometry(.09);
  const flag = (sh) => ML.shops.find(x => x.flagship === sh);
  const P = [['lobby', LB.spots.cafe, 1, .8], ['lobby', LB.spots.directory, -1.2, .4], ['lobby', LB.spots.gates, 4.2, 1.2], ['office', OF.spots.tea, .9, .6], ['office', OF.spots.meeting, -1, .6], ['office', OF.spots.reception, 1.4, -.6],
    ['mall', ML.spots.fountain, 2.2, 1.2], ['mall', flag('jewel').counter, -.6, 1.4], ['mall', flag('atelier').counter, -1.2, 1.6]];
  ST.vault = ST.vault || Array(P.length).fill(0);
  P.forEach(([sc, sp, dx, dz], i) => { if (!sp) return; const g = new THREE.Group(); g.position.set(sp.x + dx, 1.1, sp.z + dz);
    const b = new THREE.Mesh(bodyG, gm), c = new THREE.Mesh(capG, gm); c.position.y = .24; b.castShadow = true; g.add(b, c);
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd98a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .85 })); gl.scale.setScalar(1.3); g.add(gl);
    g.visible = !ST.vault[i]; sceneOf(sc).add(g); VAULT.push({ g, sc, i }); });
}
function updateVault(t) {
  for (const v of VAULT) { if (!v.g.visible || v.sc !== cur) continue; v.g.rotation.y = t * 1.6; v.g.position.y = 1.1 + Math.sin(t * 2.2 + v.i) * .08;
    if (player && inGame && Math.hypot(player.g.position.x - v.g.position.x, player.g.position.z - v.g.position.z) < 1.25) {
      v.g.visible = false; ST.vault[v.i] = 1; save(); dayEv('vault'); snd('chime'); burst(v.g.position.clone(), 0xffd98a, 60);
      const n = ST.vault.filter(Boolean).length; noteCard(['珍藏香水瓶', `Collector's Bottle ${n}/9`, 3, '#f6d27a']); if (n === 9) setTimeout(() => toast('九支珍藏香水瓶全數收藏！'), 1800); renderQuests(); } }
}
// glowing guide trail on the floor toward the current objective
const trailTex = new THREE.CanvasTexture(T.canvas(64, 64, (g) => { g.fillStyle = 'rgba(255,232,180,1)'; g.beginPath(); g.moveTo(32, 8); g.lineTo(56, 40); g.lineTo(44, 40); g.lineTo(32, 24); g.lineTo(20, 40); g.lineTo(8, 40); g.closePath(); g.fill(); })); trailTex.colorSpace = THREE.SRGBColorSpace;
const trailMat = new THREE.MeshBasicMaterial({ map: trailTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd58a, toneMapped: false });
const trail = new THREE.InstancedMesh(new THREE.PlaneGeometry(.62, .62).rotateX(-PI / 2), trailMat, 14); trail.renderOrder = 18; trail.frustumCulled = false; trail.count = 0;
const _tm = new THREE.Object3D();
function updateTrail(t, tg) {
  const sc = sceneOf(cur); if (trail.parent !== sc) sc.add(trail);
  if (!tg || !player || cutscene) { trail.count = 0; return; }
  const p = player.g.position, dx = tg.x - p.x, dz = tg.z - p.z, d = Math.hypot(dx, dz); if (d < 3.5) { trail.count = 0; return; }
  const ux = dx / d, uz = dz / d, ang = Math.atan2(-ux, -uz), n = Math.min(14, Math.floor((Math.min(d, 18) - 1.5) / 1.1)), ph = (t * 1.4) % 1;
  for (let k = 0; k < n; k++) { const s = 1.4 + (k + ph) * 1.1; _tm.position.set(p.x + ux * s, (p.y || 0) + .06, p.z + uz * s); _tm.rotation.set(0, ang, 0); const f = Math.min(1, (k + ph) / 1.5) * (1 - k / n); _tm.scale.setScalar(.6 + f * .5); _tm.updateMatrix(); trail.setMatrixAt(k, _tm.matrix); }
  trail.count = n; trail.instanceMatrix.needsUpdate = true; trailMat.opacity = .8 + Math.sin(t * 4) * .2;
}
// photo mode: hide the UI, frame the shot with the brand mark, and keep a picture
const PLACE = { city: '紫藤大道 · Wisteria Boulevard', lobby: 'A 塔 · 1F 大廳', office: 'AI 總部 · 8F', mall: '泰晤士河畔購物中心', cabin: 'A 塔電梯' };
function photoMode(on) { document.body.classList.toggle('photo', on); $('photo').classList.toggle('hide', !on); if (on) { $('phPlace').textContent = PLACE[cur] || 'AROMAKER LONDON'; closePanels(); snd('click'); } }
function takePhoto() {
  try { renderNow(); const src = renderer.domElement, w = src.width, h = src.height, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(src, 0, 0);
    const k = Math.min(w, h) / 400, m = 16 * k; g.strokeStyle = 'rgba(241,223,180,.9)'; g.lineWidth = 2 * k; g.strokeRect(m, m, w - m * 2, h - m * 2);
    const gr = g.createLinearGradient(0, h - 120 * k, 0, h); gr.addColorStop(0, 'rgba(8,20,18,0)'); gr.addColorStop(1, 'rgba(8,20,18,.75)'); g.fillStyle = gr; g.fillRect(0, h - 120 * k, w, 120 * k);
    T.drawEmblem(g, w / 2 - 10 * k, h - 96 * k, 30 * k, '#f1dfb4'); g.fillStyle = '#f1dfb4'; g.textAlign = 'center'; g.font = `500 ${18 * k}px "Cormorant Garamond",Georgia,serif`; g.fillText('A R O M A K E R   L O N D O N', w / 2, h - 46 * k);
    g.font = `${9 * k}px "Noto Sans TC",sans-serif`; g.fillStyle = 'rgba(241,223,180,.8)'; g.fillText(`${PLACE[cur] || ''}  ·  ${new Date().toLocaleDateString('zh-TW')}`, w / 2, h - 28 * k);
    $('shotImg').src = c.toDataURL('image/jpeg', .9); c.width = c.height = 1; $('shot').classList.remove('hide');
    $('flash').classList.remove('on'); void $('flash').offsetWidth; $('flash').classList.add('on'); snd('chime');
    ST.photos = (ST.photos || 0) + 1; save(); renderQuests(); dayEv('photo');
  } catch (e) { toast('拍照失敗，請再試一次'); }
}
if ($('bPhoto')) { $('bPhoto').onclick = () => photoMode(true); $('phExit').onclick = () => photoMode(false); $('phShoot').onclick = takePhoto; $('shotX').onclick = () => $('shot').classList.add('hide'); }
/* ======== MEMBERSHIP · A-POINTS · DAILY · VANITY · INVITE · BESPOKE ======== */
// tiers follow the real AROMAKER memberships (Stripe plans on www.aromaker.com): none / stylish / premier / elite
const TIERS = [['訪客', 'Guest', 3, 0], ['Stylish 會員', 'Stylish', 5, 0], ['Premier 會員', 'Premier', 8, 0], ['Private Circle', 'Private Circle', 10, 0]];
const PLAN_RANK = { stylish: 1, premier: 2, elite: 3 };
const SITE = 'https://www.aromaker.com';
const onSite = /(^|\.)aromaker\.com$/.test(location.hostname) && !location.hostname.startsWith('world.');
const MEM = { checked: false, user: null, plan: 'none', status: 'inactive', founder: false };
const siteUrl = (p) => (onSite ? '' : SITE) + p;
async function syncMembership() {
  if (!onSite) { MEM.checked = true; return; }
  try {
    const input = encodeURIComponent(JSON.stringify({ 0: { json: null }, 1: { json: null } }));
    const r = await fetch(`/api/trpc/auth.me,membership.overview?batch=1&input=${input}`, { credentials: 'same-origin', headers: { 'content-type': 'application/json' } });
    const j = await r.json(); const me = j?.[0]?.result?.data?.json, ov = j?.[1]?.result?.data?.json;
    MEM.user = me || null; const pf = ov?.profile;
    if (pf) { MEM.plan = pf.membershipPlan || 'none'; MEM.status = pf.accessStatus || 'inactive'; }
  } catch (e) { /* offline or not signed in: play as guest */ }
  MEM.checked = true;
  if (MEM.user && !ST.nick) ST.nick = (MEM.user.name || '').slice(0, 12);
  if (MEM.user) { ST.uid = MEM.user.id; save(); }
  try { renderRank(); if (!$('pMember').classList.contains('hide')) renderMember(); } catch (e) { }
}
const memberActive = () => MEM.status === 'active' && PLAN_RANK[MEM.plan] > 0;
const rankBonus = () => { const r = rankOf(xpNow()); return r >= 4 ? .2 : r >= 2 ? .1 : 0; };
const spend12 = () => (ST.orders || []).filter(o => o.st !== 'refund' && Date.now() - o.t < 365 * 864e5).reduce((a, o) => a + o.paid, 0);
const rankCredit = () => { const r = rankOf(xpNow()); return r >= 4 ? 5000 : r >= 2 ? 2000 : 0; };
function tierIdx() { return memberActive() ? PLAN_RANK[MEM.plan] : 0; }
function ptsBalance() { const now = Date.now(); return (ST.ledger || []).reduce((a, l) => a + ((l.v < 0 || ((l.avail || 0) <= now && (l.exp || 1e15) > now)) ? l.v : 0), 0); }
const ptsPending = () => (ST.ledger || []).reduce((a, l) => a + (l.v > 0 && (l.avail || 0) > Date.now() ? l.v : 0), 0);
function memberCode() { if (!ST.code) { ST.code = 'AROMA-' + Math.random().toString(36).slice(2, 8).toUpperCase(); save(); } return ST.code; }
// daily scent tasks: three per day, chosen from what is still possible, no streak penalty
const DAILY = [['photo', '拍一張品牌照片'], ['orb', '收集 1 個香氣精華'], ['vault', '找到 1 支珍藏香水瓶'], ['mall', '走進購物中心'], ['office', '參觀 8F AI 總部'], ['shop', '把任一商品放入購物袋'], ['craft', '在調香吧調一次香']];
const today = () => new Date().toISOString().slice(0, 10);
function dailyNow() {
  if (!ST.daily || ST.daily.d !== today()) {
    const ok = DAILY.filter(([k]) => !(k === 'orb' && ST.orbs.every(Boolean)) && !(k === 'vault' && (ST.vault || []).every(Boolean)));
    let h = 0; for (const ch of today()) h = (h * 31 + ch.charCodeAt(0)) % 997; const pick = []; while (pick.length < 3 && pick.length < ok.length) { const k = ok.at(h % ok.length)[0]; if (!pick.includes(k)) pick.push(k); h = (h * 7 + 3) % 997; }
    ST.daily = { d: today(), keys: pick, done: [], claimed: false }; save();
  } return ST.daily;
}
function dayEv(k) { const d = dailyNow(); if (d.keys.includes(k) && !d.done.includes(k)) { d.done.push(k); save(); const nm = DAILY.find(x => x[0] === k)[1]; toast(`每日任務完成：${nm}（${d.done.length}/3）`); if (d.done.length === 3) setTimeout(() => toast('今日香氣任務全部完成！到「會員」領取 60 經驗'), 2800); } }
// private bespoke perfumery — AI proposes, a human perfumer signs off
const BSTEP = [['review', '調香師簽核中'], ['make', '生產中'], ['ship', '已出貨'], ['done', '已送達']];
function bespokeTick() { const now = Date.now(); for (const b of ST.bespoke || []) { const i = BSTEP.findIndex(x => x[0] === b.st); const due = b.t + [120, 300, 600][i] * 1000; if (i < 3 && now > due) { b.st = BSTEP[i + 1][0]; save();
      const msg = [['lab', 'ops', `私人訂製「${b.name}」調香師簽核通過（示範模式），排入生產`], ['ops', 'cs', `私人訂製「${b.name}」完成灌裝與刻字，已出貨`], ['cs', 'ceo', `私人訂製「${b.name}」已送達，客人好評`]][i];
      ops.emit({ from: msg[0], to: msg[1], text: msg[2], kind: 'done' }); toast(`私人訂製「${b.name}」：${BSTEP[i + 1][1]}`); } } }
setInterval(bespokeTick, 15000);
const QUIZ = [['這瓶香水最常在什麼時候用？', [['日常通勤', 0], ['約會與聚餐', 1], ['晚宴與典禮', 2]]], ['你希望別人怎麼形容你？', [['明亮自在', 0], ['優雅溫柔', 1], ['神秘迷人', 2]]], ['偏愛哪個季節的空氣？', [['春夏的清透', 0], ['秋冬的溫暖', 2]]]];
let bq = null;
function openBespoke() {
  closePanels(); bq = { step: 0, ans: [] }; $('pBes').classList.remove('hide'); $('scrim').classList.remove('hide'); renderBespoke();
}
function bespokeProposals() {
  const a = bq.ans.reduce((x, y) => x + y, 0), own = (t) => NOTES.map((n, i) => i).filter(i => NOTES[i][2] === t && hasNote(i));
  const pickN = (t, k) => { const pool = own(t).length ? own(t) : NOTES.map((n, i) => i).filter(i => NOTES[i][2] === t); return pool.at((a + k) % pool.length); };
  const vibe = ['清新', '柔美', '深邃'];
  return [0, 1, 2].map(k => { const ns = [pickN(0, k), pickN(1, k + bq.ans[1]), pickN(2, k + bq.ans[2])]; return { notes: ns, name: `${NOTES[ns[1]][0]}・${NOTES[ns[2]][0]}`, tag: ['AI 方案 A · 貼近你的收藏', 'AI 方案 B · 依問答推薦', 'AI 方案 C · 調香師風格延伸'][k], desc: `${vibe[Math.min(2, Math.round(a / 2))]}基調：以${NOTES[ns[0]][0]}開場，${NOTES[ns[1]][0]}為心，${NOTES[ns[2]][0]}收尾。` }; });
}
const bespokeThisYear = () => (ST.bespoke || []).filter(b => new Date(b.t).getFullYear() === new Date().getFullYear() && !b.paidOut).length;
function bespokePrice() { const t = tierIdx(), r = rankOf(xpNow()); if (t >= 3) return 0; if (t === 2 && bespokeThisYear() < 2) return 0; let p = 2800; if (t === 0) p += 500; if (t === 1) p = Math.round(p * .85); if (r >= 4) p = Math.round(p * .9); return p; }
function renderBespoke() {
  const box = $('besBody'); box.innerHTML = ''; const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; box.append(e); return e; };
  if (bq.step < QUIZ.length) { const [q, opts] = QUIZ[bq.step]; h('div', 'bk', `AI 禮賓訪談 · ${bq.step + 1}/${QUIZ.length}`); h('div', 'bq', q); const g = h('div', 'bopts');
    for (const [t, v] of opts) { const b = document.createElement('button'); b.className = 'chip'; b.textContent = t; b.onclick = () => { bq.ans.push(v); bq.step++; snd('click'); renderBespoke(); }; g.append(b); } return; }
  if (bq.step === QUIZ.length) { h('div', 'bk', 'AI 調香研究室 · 三個方案'); h('div', 'bnote', '依你的問答與已收集的香氣精華提出，選一個送交調香師'); const props = bespokeProposals();
    for (const pr of props) { const c = h('button', 'bprop'); c.innerHTML = `<span class="bb">${bottleSVGn(pr.notes, false)}</span><span class="bt2"><small></small><b></b><em></em></span>`; c.querySelector('small').textContent = pr.tag; c.querySelector('b').textContent = `「${pr.name}」`; c.querySelector('em').textContent = pr.desc; c.onclick = () => { bq.pick = pr; bq.step++; snd('click'); renderBespoke(); }; } return; }
  const pr = bq.pick, price = bespokePrice(), t = tierIdx();
  h('div', 'bk', 'AI 財務 · 報價草案'); const c = h('div', 'bsum'); c.innerHTML = `<span class="bb">${bottleSVGn(pr.notes, false)}</span><span class="bt2"><b></b><em></em><strong></strong></span>`; c.querySelector('b').textContent = `「${pr.name}」10 ml · 刻字`; c.querySelector('em').textContent = pr.desc; c.querySelector('strong').textContent = price ? `預估 ${NT(price)}${t === 0 ? '（含訪客加價 NT$500）' : ''}${rankOf(xpNow()) >= 4 ? '（首席九折）' : ''}` : '金冠會員年度免費一次';
  const inp = h('input', 'binp'); inp.placeholder = '刻字（最多 12 字，可留白）'; inp.maxLength = 12;
  h('div', 'bnote', '送出後由真人調香師檢查過敏原與法規並簽核，簽核前不會生產或收費。※ 示範模式：簽核與出貨會自動模擬。');
  const go = h('button', 'cta gold', '送交調香師簽核'); go.style.width = '100%';
  go.onclick = () => { const b = { id: 'BS' + Date.now().toString(36).toUpperCase().slice(-5), name: pr.name, notes: pr.notes, engrave: inp.value.trim(), price, t: Date.now(), st: 'review' }; ST.bespoke = ST.bespoke || []; ST.bespoke.unshift(b); save();
    ops.emit({ from: 'cs', to: 'lab', text: `私人訂製需求單「${b.name}」：AI 已提出三方案，客人選定方案`, kind: 'task' }); setTimeout(() => ops.emit({ from: 'lab', to: 'fin', text: `私人訂製「${b.name}」配方送調香師簽核 · 報價 ${price ? NT(price) : '會員免費'}`, kind: 'approve' }), 1800);
    snd('fanfare'); burst(player.g.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 0xc9a6ea, 60); closeBespoke(); toast(`已送出私人訂製「${b.name}」，可在「會員 › 訂單與訂製」追蹤`); };
}
function closeBespoke() { $('pBes').classList.add('hide'); $('scrim').classList.add('hide'); }
// member panel
let memTab = 'card';
function openMember(tab) { if (tab) memTab = tab; closePanels(); $('pMember').classList.remove('hide'); $('scrim').classList.remove('hide'); renderMember(); snd('click'); }
function renderMember() {
  document.querySelectorAll('#memTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === memTab));
  const box = $('memBody'); box.innerHTML = ''; const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; box.append(e); return e; };
  const ti = tierIdx(), T0 = TIERS[ti], r = rankOf(xpNow());
  if (memTab === 'card') {
    const card = h('div', `mcard t${ti}`); card.innerHTML = `<div class="mt"><svg viewBox="0 0 46 60" width="20" height="26"><use href="#em"/></svg><span>AROMAKER LONDON</span></div><div class="mn"></div><div class="mtier"></div><div class="mno"></div>`;
    card.querySelector('.mn').textContent = ST.nick || (MEM.user && MEM.user.name) || '倫敦訪客'; card.querySelector('.mtier').textContent = `${T0[0]} · ${T0[1]}`; card.querySelector('.mno').textContent = `No. ${memberCode()}`;
    const st = h('div', 'mstats'); st.innerHTML = `<div><b></b><span>可用 A 點數</span></div><div><b></b><span>待入帳</span></div><div><b></b><span>遊戲等級</span></div>`; const bs = st.querySelectorAll('b'); bs[0].textContent = ptsBalance().toLocaleString(); bs[1].textContent = ptsPending().toLocaleString(); bs[2].textContent = `Lv.${r + 1}`;
    if (MEM.user && memberActive()) h('div', 'mprog', `已登入 ${MEM.user.email || MEM.user.name || ''} · 會員方案與遊戲權益同步`);
    else if (MEM.user) h('div', 'mprog', `已登入，但目前沒有有效的會員方案（${MEM.status}）。加入 Stylish 即可解鎖 5% 回饋與私人訂製會員價。`);
    else h('div', 'mprog', onSite ? '尚未登入。登入 AROMAKER 會員後，遊戲等級與權益會依你的會員方案同步。' : '會員方案同步只在 www.aromaker.com 進行，這裡以訪客身分遊玩。');
    { const row = h('div', 'mlinks'); const link = (txt, path, cls) => { const a2 = document.createElement('a'); a2.className = 'cta ' + cls; a2.textContent = txt; a2.href = siteUrl(path); a2.target = onSite ? '_self' : '_blank'; a2.rel = 'noopener'; row.append(a2); };
      if (!MEM.user) link('會員登入', '/login', 'dark');
      link(memberActive() ? '管理會員方案' : '查看會員方案', '/membership', 'gold'); }
    h('div', 'mperk', `你的權益：每 NT$100 回饋 ${T0[2]} 點${rankBonus() ? `，遊戲等級再加 ${rankBonus() * 100}%` : ''}${ti >= 1 ? '、AI 私人造型秘書、私人收藏與線上沙龍、私人訂製會員價 85 折' : ''}${ti >= 2 ? '、個人編號 Passport、每年 2 次私人訂製免費提案' : ''}${ti >= 3 ? '、年度專屬訂製計畫，私人訂製全數包含' : ''}`);
    const nk = h('input', 'binp'); nk.placeholder = '設定暱稱（顯示在會員卡上）'; nk.value = ST.nick || ''; nk.maxLength = 12; nk.onchange = () => { ST.nick = nk.value.trim(); save(); renderMember(); };
    h('div', 'bnote', '會員方案以 AROMAKER 會員帳號為準；遊戲點數、收藏與任務進度目前存在此瀏覽器。');
  } else if (memTab === 'daily') {
    const d = dailyNow(); h('div', 'bk', `每日香氣任務 · ${d.d}`);
    for (const k of d.keys) { const row = h('div', 'drow' + (d.done.includes(k) ? ' ok' : '')); row.innerHTML = '<i></i><span></span>'; row.querySelector('span').textContent = DAILY.find(x => x[0] === k)[1]; }
    const btn = h('button', 'cta gold', d.claimed ? '今日獎勵已領取' : d.done.length === 3 ? '領取 60 調香經驗' : `完成 ${d.done.length}/3`); btn.style.width = '100%'; btn.disabled = d.claimed || d.done.length < 3;
    btn.onclick = () => { d.claimed = true; ST.dailyXP = (ST.dailyXP || 0) + 60; save(); renderQuests(); renderMember(); snd('fanfare'); };
    h('div', 'bnote', '每天 0 點刷新，沒完成也不會扣分。');
  } else if (memTab === 'vanity') {
    h('div', 'bk', '我的梳妝間'); const g = h('div', 'vgrid');
    const add = (svg, name, sub) => { const c = document.createElement('div'); c.className = 'vit'; c.innerHTML = `<div class="vb">${svg}</div><b></b><small></small>`; c.querySelector('b').textContent = name; c.querySelector('small').textContent = sub; g.append(c); };
    if (ST.perfume) add(bottleSVGn(ST.perfume.notes, false), `「${ST.perfume.name}」`, '調香吧作品');
    for (const b of ST.bespoke || []) add(bottleSVGn(b.notes, false), `「${b.name}」`, `私人訂製 · ${BSTEP.find(x => x[0] === b.st)[1]}`);
    for (const t of (ST.twins || []).slice(0, 24)) add(`<div class="vtw" style="background:${t.col}">🛍️</div>`, t.n, `數位分身 No.${String(t.no).padStart(4, '0')}`);
    if (!g.children.length) h('div', 'bnote', '還沒有收藏。調一瓶香水，或在購物中心買下第一件單品，它的數位分身就會出現在這裡。');
    h('div', 'mperk', `珍藏香水瓶 ${(ST.vault || []).filter(Boolean).length}/9 · 品牌照片 ${ST.photos || 0} 張 · 香氣精華 ${ST.orbs.reduce((a, b) => a + b, 0)}/12`);
  } else if (memTab === 'orders') {
    h('div', 'bk', '私人訂製'); if (!(ST.bespoke || []).length) h('div', 'bnote', '尚未預約。到 A 塔 8F 的私人訂製諮詢室，或按下方按鈕。');
    for (const b of ST.bespoke || []) { const c = h('div', 'ord'); const i = BSTEP.findIndex(x => x[0] === b.st); c.innerHTML = `<div class="oh"><b></b><span></span></div><div class="steps">${BSTEP.map((x, k) => `<i class="${k <= i ? 'on' : ''}">${x[1]}</i>`).join('')}</div>`; c.querySelector('b').textContent = `「${b.name}」${b.engrave ? ' · 刻字：' + b.engrave : ''}`; c.querySelector('span').textContent = b.price ? NT(b.price) : '會員免費'; }
    const bk = h('button', 'cta dark', '預約私人訂製'); bk.style.width = '100%'; bk.onclick = () => { if (cur === 'office') openBespoke(); else { closePanels(); toast('私人訂製諮詢室在 A 塔 8F AI 總部，跟著導引前往'); } };
    h('div', 'bk', '購物訂單'); if (!(ST.orders || []).length) h('div', 'bnote', '還沒有訂單。');
    for (const o of (ST.orders || []).slice(0, 10)) { const c = h('div', 'ord'); c.innerHTML = '<div class="oh"><b></b><span></span></div><small></small>'; c.querySelector('b').textContent = `${o.id} · ${o.items.length} 件`; c.querySelector('span').textContent = NT(o.paid); c.querySelector('small').textContent = `${new Date(o.t).toLocaleDateString('zh-TW')} · 回饋 ${o.pts} 點${o.redeem ? ` · 折抵 ${o.redeem} 點` : ''}`; }
  } else if (memTab === 'invite') {
    const code = memberCode(); h('div', 'bk', '邀請好友'); const cd = h('div', 'icode', code);
    h('div', 'mperk', '好友用你的邀請碼完成首次消費後，你們各得 200 點 A 點數與 100 調香經驗（每月最多 10 位）。');
    const sh = h('button', 'cta gold', '分享邀請'); sh.style.width = '100%';
    sh.onclick = async () => { const text = `我在 AROMAKER LONDON 的倫敦世界當調香師，一起來逛！邀請碼 ${code}`; try { if (navigator.share) await navigator.share({ title: 'AROMAKER LONDON', text }); else { await navigator.clipboard.writeText(text); toast('邀請文字已複製'); } } catch (e) { toast('邀請碼：' + code); } };
    h('div', 'bnote', '好友名單、同遊、送禮與排行榜需要會員雲端系統，將在第二、四階段上線。');
  }
}
if ($('bMember')) { $('bMember').onclick = () => openMember(); document.querySelectorAll('#memTabs button').forEach(b => b.onclick = () => { memTab = b.dataset.t; renderMember(); snd('click'); }); $('besClose').onclick = closeBespoke; }
// quest marker (follows the player into every scene)
const markTex = new THREE.CanvasTexture(T.canvas(160, 200, (g) => { const gr = g.createLinearGradient(0, 0, 0, 170); gr.addColorStop(0, '#fff4d6'); gr.addColorStop(1, '#d4a85a'); g.shadowColor = 'rgba(255,214,140,.9)'; g.shadowBlur = 22; g.fillStyle = gr; g.beginPath(); g.moveTo(80, 186); g.lineTo(30, 92); g.quadraticCurveTo(80, 0, 130, 92); g.closePath(); g.fill(); g.shadowBlur = 0; g.fillStyle = '#10302a'; g.beginPath(); g.arc(80, 82, 24, 0, 7); g.fill(); T.drawEmblem(g, 69, 64, 36, '#f1dfb4'); }));
markTex.colorSpace = THREE.SRGBColorSpace;
const marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: markTex, depthTest: false, transparent: true, fog: false })); marker.scale.set(1.1, 1.4, 1); marker.renderOrder = 20; scene.add(marker);
const ringM = new THREE.MeshBasicMaterial({ color: 0xffd58a, transparent: true, opacity: .6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const tgRing = new THREE.Mesh(new THREE.RingGeometry(.7, .82, 48).rotateX(-PI / 2), ringM); tgRing.renderOrder = 19;
let qdT = 0;
function updateMarker(t) {
  const tg = (cur !== 'cabin' && !cutscene) ? curTarget() : null; const sc = sceneOf(cur);
  if (marker.parent !== sc) { sc.add(marker); sc.add(tgRing); }
  updateTrail(t, tg); marker.visible = tgRing.visible = !!tg; if (!tg) return;
  const d = player.g.position.distanceTo(tg); marker.position.set(tg.x, (tg.y || 0) + 3.2 + Math.sin(t * 3) * .15, tg.z);
  const s = clamp(d / 18, 1, 3.2); marker.scale.set(1.1 * s, 1.37 * s, 1); marker.material.opacity = clamp((d - 2) / 4, 0, 1);
  tgRing.position.set(tg.x, (tg.y || 0) + .03, tg.z); const k = (t * .8) % 1; tgRing.scale.setScalar(.6 + k * 1.6); ringM.opacity = (1 - k) * .7 * clamp((d - 1) / 3, 0, 1);
  if ((qdT += 1) % 15 === 0 && $('qDist')) $('qDist').textContent = curAway ? (d > 1.5 ? `出口 ${Math.round(d)} m` : '從這裡出發') : (d > 1.5 ? `${Math.round(d)} m` : '就在這裡');
}

/* ---------------- panels ---------------- */
const PANELS = ['pMap', 'pSet', 'pShop', 'pMember', 'pBes'];
function panelOpen() { return PANELS.some(p => !$(p).classList.contains('hide')); }
function togglePanel(id) { const open = $(id).classList.contains('hide'); closePanels(); if (open) { $(id).classList.remove('hide'); $('scrim').classList.remove('hide'); if (id === 'pMap') drawMap(); if (id === 'pSet') syncSet(); snd('click'); } }
function closePanels() { PANELS.forEach(p => $(p).classList.add('hide')); $('scrim').classList.add('hide'); }
document.querySelectorAll('[data-close]').forEach(b => b.onclick = closePanels); $('scrim').onclick = closePanels;
$('bMap').onclick = () => togglePanel('pMap'); $('bSet').onclick = () => togglePanel('pSet');

function seg(id, key, fn) { $(id).querySelectorAll('button').forEach(b => b.onclick = () => { S[key] = b.dataset.v; syncSet(); fn && fn(); save(); }); }
function syncSet() { for (const [id, k] of [['sChar', 'char'], ['sAcc', 'acc'], ['sWx', 'wx'], ['sQ', 'q'], ['sSnd', 'snd']]) $(id).querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === S[k])); }
seg('sChar', 'char', () => { if (player) spawnPlayer(); });
seg('sAcc', 'acc', applyAccent); seg('sWx', 'wx', () => applyTime(S.t)); seg('sQ', 'q', applyQuality); seg('sSnd', 'snd', () => { if (AC) master.gain.value = S.snd === 'on' ? .9 : 0; });
$('bReset').onclick = () => { ST = { talked: false, orbs: Array(12).fill(0), bouquet: false, sky: false, office: false, badge: false, wish: [], cart: [], bags: 0, ch: 0, rank: 0, vault: Array(9).fill(0), photos: 0, intro: true }; orbs.forEach(o => o.g.visible = true); VAULT.forEach(v => v.g.visible = true); lastXp = null; S.char = 'black'; if (player) spawnPlayer(); renderQuests(); save(); toast('遊戲進度已重設'); };
$('bTitle').onclick = () => { closePanels(); toTitle(); };
function applyAccent() { const a = goldTint[S.acc]; for (const m of W.gold) m.color.setHex(a[0]); document.documentElement.style.setProperty('--gold', a[1]); document.documentElement.style.setProperty('--gold2', a[2]); }
function applyQuality() { const q = QUAL[S.q]; GOV.dpr = 0; GOV.aoOff = false; resize(); sun.shadow.mapSize.set(q.sh, q.sh); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } applyNpcCount(); }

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
  ['露天咖啡座', 'city', 12, 18, PI / 2], ['大道盡頭觀景', 'city', 6, -36, PI], ['左側精品拱廊', 'city', -19, 12, -PI / 2], ['右側精品拱廊', 'city', 19, -24, PI / 2], ['總部大樓 1F 大廳', 'lobby'], ['AI 總部辦公室 8F', 'office'], ['AROMAKER 購物中心', 'mall'],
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
    if (p[1] === 'mall') { enterMall(); return; }
    if (p[1] === 'lobby') { enterLobby(); return; }
    if (cur !== 'city') { if (player.g.parent) player.g.parent.remove(player.g); setScene('city'); }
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
    const tg = curTarget(); if (tg) { let dx = (tg.x - pp.x) * sc, dz = (tg.z - pp.z) * sc; const m = Math.hypot(dx, dz), R = w / 2 - 12; if (m > R) { dx *= R / m; dz *= R / m; } g.fillStyle = '#10302a'; g.beginPath(); g.arc(dx, dz, 7, 0, 7); g.fill(); g.fillStyle = '#f1dfb4'; g.beginPath(); g.arc(dx, dz, 3.5, 0, 7); g.fill(); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.translate(w / 2, w / 2); g.rotate(camYaw + PI - player.face);
    g.fillStyle = '#c0392b'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -12); g.lineTo(9, 9); g.lineTo(0, 4); g.lineTo(-9, 9); g.closePath(); g.fill(); g.stroke();
  } else { g.fillStyle = '#10302a'; g.fillRect(0, 0, w, w); g.fillStyle = '#f1dfb4'; g.font = '600 22px "Noto Sans TC"'; g.textAlign = 'center'; g.fillText(cur === 'mall' ? '購物中心' : cur === 'cabin' ? '電梯' : cur === 'lobby' ? '總部 1F 大廳' : 'AI 總部 8F', w / 2, w / 2 + 8); }
  g.restore();
}

/* ---------------- shop / florist ---------------- */
const BOTTLES = [['No.01 Mayfair Amber', '琥珀・雪松・香草', '#d9a35a'], ['No.02 Kensington Rose', '玫瑰・荔枝・白麝香', '#e7a3b0'], ['No.03 Thames Mist', '海鹽・鼠尾草・葡萄柚', '#9cc4c8'], ['No.04 Soho Noir', '黑胡椒・皮革・廣藿香', '#4b3d3a'], ['No.05 Hyde Park Fig', '無花果・綠葉・杉木', '#8fae7a'], ['No.06 Chelsea Iris', '鳶尾・紫羅蘭・麂皮', '#b6a4d4']];
const BOUQ = [['白色英式玫瑰', '十二朵大衛奧斯汀白玫瑰', '#f6f1ea'], ['粉色芍藥', '當季芍藥與尤加利葉', '#eeb3c2'], ['倫敦野花', '矢車菊、洋甘菊與薰衣草', '#a9a0d8']];
function bottleSVG(col) { return `<svg viewBox="0 0 80 100" width="70" height="88"><rect x="33" y="6" width="14" height="14" rx="2" fill="#c9a465"/><rect x="36" y="18" width="8" height="8" fill="#e8dcc0"/><rect x="16" y="26" width="48" height="66" rx="8" fill="${col}" opacity=".9"/><rect x="16" y="26" width="48" height="66" rx="8" fill="url(#gl)"/><rect x="26" y="50" width="28" height="18" fill="#fff" opacity=".85"/><text x="40" y="62" font-size="6" text-anchor="middle" fill="#333" font-family="Georgia">AROMAKER</text><defs><linearGradient id="gl" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/></linearGradient></defs></svg>`; }
function bouqSVG(col) { let s = '<svg viewBox="0 0 80 100" width="70" height="88"><path d="M28 60 L40 96 L52 60z" fill="#d9c7a0"/><path d="M40 60v34" stroke="#4c7a3a" stroke-width="2"/>'; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; s += `<circle cx="${40 + Math.cos(a) * 14}" cy="${42 + Math.sin(a) * 12}" r="9" fill="${col}" stroke="#0002"/>`; } return s + `<circle cx="40" cy="42" r="9" fill="${col}"/></svg>`; }
const STORE_ITEMS = { couture: ['香檳金訂製長禮服', '象牙白緞面晚宴服', '刺繡蕾絲高級訂製', '紫藤薄紗禮服'], jewel: ['鑽石流蘇項鍊', '藍寶石墜飾', '玫瑰金陀飛輪腕錶', '珍珠鑽石耳環'], atelier: ['銀色流光禮服（魔鏡試穿）', '珍珠白拖尾禮服', '薰衣草紗裙', '香檳色百褶禮服'], suit: ['海軍藍雙排扣西裝', '灰色法蘭絨背心', '牛津白襯衫'], cake: ['司康佐凝脂奶油', '伯爵茶磅蛋糕', '三層下午茶'], book: ['倫敦散步地圖集', '英國香氛史', '經典偵探小說'], shoe: ['雕花牛津鞋', '切爾西靴', '樂福鞋'], bread: ['酸種麵包', '玫瑰覆盆子塔', '奶油可頌'], ring: ['金色細戒', '珍珠耳環', '鍊條手環'], hat: ['羊毛紳士帽', '寬簷淑女帽', '格紋報童帽'], vase: ['維多利亞花瓶', '黃銅座鐘', '骨瓷茶杯組'], bag: ['皮革托特包', '手提公事包', '小羊皮手拿包'],
  dress: ['絲質晚宴長裙', '羊絨長大衣', '印花襯衫洋裝'], bridal: ['蕾絲婚紗', '緞面拖尾禮服', '珍珠頭紗'], watch: ['玫瑰金機械錶', '皮革錶帶腕錶', '復刻懷錶'], beauty: ['玫瑰保濕精華', '絲絨唇膏', '香氛身體乳'], flower: ['英式玫瑰花束', '紫藤乾燥花圈', '薰衣草花籃'], tea: ['伯爵茶罐', '英式早餐茶', '骨瓷茶壺'], home: ['紫藤香氛蠟燭', '亞麻寢具組', '擴香瓶'], toy: ['倫敦衛兵泰迪熊', '雙層巴士模型', '黑色計程車積木'] };
const ITEM_ICON = { couture: '👗', jewel: '💎', atelier: '🪞', suit: '🧥', cake: '🍰', book: '📖', shoe: '👞', bread: '🥐', ring: '💍', hat: '🎩', vase: '🏺', bag: '👜', dress: '👗', bridal: '👰', watch: '⌚', beauty: '💄', flower: '💐', tea: '🫖', home: '🕯️', toy: '🧸' };
const priceOf = (n) => { let h = 7; for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) % 9973; return (28 + (h % 46) * 10) * 40; };
const NT = (v) => `NT$${Math.round(v).toLocaleString()}`;
if (ST.cart) for (const it of ST.cart) if (it.p < 1000) it.p *= 40;
const CITY_KIND = [[/Parfum|Perfum/, 'perfume', '倫敦香水'], [/Couture|Silk|Mayfair/, 'dress', '女裝'], [/Leather/, 'bag', '皮件'], [/Jewel/, 'ring', '珠寶'], [/Gallery|Antique/, 'vase', '古董藝廊'], [/Atelier/, 'hat', '帽飾'], [/Café|Tea/, 'tea', '茶館'], [/Pâtisserie/, 'cake', '甜點'], [/Tailor/, 'suit', '男裝訂製'], [/Florist/, 'flower', '花藝'], [/Bridal/, 'bridal', '婚紗']];
function storeMeta(sh) { if (sh.item) return sh; const m = CITY_KIND.find(([r]) => r.test(sh.name)) || [0, 'bag', '精品']; return Object.assign(sh, { item: m[1], kind: m[1], sub: m[2], fg: '#e4c98f' }); }
function cartTotal() { return (ST.cart || []).reduce((a, b) => a + b.p, 0); }
function renderCart() { const c = ST.cart || []; $('cartTxt').textContent = c.length ? `購物袋 ${c.length} 件 · ${NT(cartTotal())}` : '購物袋是空的'; }
function toggleCart(n, shop, p) { ST.cart = ST.cart || []; const i = ST.cart.findIndex(x => x.n === n); if (i < 0) { ST.cart.push({ n, shop, p }); toast(`已放入購物袋：${n}`); snd('chime'); dayEv('shop'); } else { ST.cart.splice(i, 1); toast('已從購物袋取出'); } save(); renderCart(); }
function checkout() {
  const c = ST.cart || []; if (!c.length) { toast('購物袋是空的，先挑幾樣吧'); return; }
  closePanels();
  const sub = cartTotal(), bal = ptsBalance(), maxR = Math.min(bal, Math.floor(sub * .3)), tier = TIERS[tierIdx()];
  const earn = (paid) => Math.floor(paid / 100 * tier[2] * (1 + rankBonus()));
  let paid = false; const pay = (redeem) => { if (paid || !(ST.cart || []).length) return; paid = true; placeOrder(c.slice(), sub, redeem, earn(sub - redeem)); };
  const lines = [`共 ${c.length} 件：${c.map(x => x.n).join('、')}。`, `小計 ${NT(sub)}。你是${tier[0]}，這筆可得 ${earn(sub)} 點 A 點數（鑑賞期 7 天後入帳）。`];
  if (maxR > 0) lines.push(`你有 ${bal} 點可用，最多可折抵 ${NT(maxR)}（訂單 30%）。`);
  lines.push('※ 示範結帳，不會實際扣款；正式版將導向 AROMAKER 官網金流。');
  const ch = []; if (maxR > 0) ch.push({ t: `折抵 ${maxR} 點並付款`, pri: true, fn: () => pay(maxR) });
  ch.push({ t: maxR > 0 ? '不折抵，直接付款' : '確認付款', pri: !maxR, fn: () => pay(0) }, { t: '再逛逛', pri: false });
  say('收銀台', 'AROMAKER LONDON', lines, ch);
}
function placeOrder(items, sub, redeem, pts) {
  const id = 'AM' + Date.now().toString(36).toUpperCase().slice(-6), now = Date.now();
  ST.orders = ST.orders || []; ST.orders.unshift({ id, items, sub, redeem, paid: sub - redeem, pts, t: now, st: 'paid' });
  ST.ledger = ST.ledger || []; if (redeem) ST.ledger.push({ t: now, v: -redeem, why: `訂單 ${id} 折抵` });
  ST.ledger.push({ t: now, v: pts, why: `訂單 ${id} 回饋`, avail: now + 7 * 864e5, exp: now + 372 * 864e5 });
  ST.twins = ST.twins || []; for (const it of items) ST.twins.unshift({ n: it.n, shop: it.shop, col: it.col || '#10302a', no: (ST.twins.length + 1), t: now, order: id });
  ST.bags = (ST.bags || 0) + items.length; const col = new THREE.Color(items[items.length - 1].col || '#10302a').getHex(); for (const k in player.hs) player.hs[k].bag = col;
  ST.cart = []; save(); renderCart(); renderQuests(); burst(player.g.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xffd58a, 40); snd('chime');
  toast(`訂單 ${id} 完成 · ${items.length} 件數位分身已放進梳妝間`);
}
$('bCheckout').onclick = checkout;
function openStore(sh) {
  storeMeta(sh);
  $('shopT').textContent = sh.name; $('shopS').textContent = `${sh.sub} · 點選放入購物袋，逛完一起結帳`;
  const G = $('shopG'); G.innerHTML = '';
  (STORE_ITEMS[sh.item] || []).forEach((n) => {
    const el = document.createElement('div'); el.className = 'card'; const p = priceOf(n);
    el.innerHTML = `<div class="bt" style="background:${sh.col}"><div style="font-size:46px;line-height:1">${ITEM_ICON[sh.item] || '🛍️'}</div></div><b></b><small></small><div class="p"><span class="pr">${NT(p)}</span><button></button></div>`;
    el.querySelector('b').textContent = n; el.querySelector('small').textContent = sh.name;
    const b = el.querySelector('button'); b.textContent = (ST.cart || []).some(x => x.n === n) ? '已放入' : '放入購物袋';
    b.onclick = () => { toggleCart(n, sh.name, p); if (ST.cart.length) ST.cart[ST.cart.length - 1].col = sh.col; openStore(sh); };
    G.append(el);
  });
  renderCart(); $('cartBar').style.display = '';
  if ($('pShop').classList.contains('hide')) togglePanel('pShop');
}
function openShop(kind) {
  const isF = kind === 'florist'; $('shopT').textContent = isF ? 'The London Florist' : 'AROMAKER 旗艦店';
  $('shopS').textContent = isF ? '挑一束花帶在身上，之後會出現在你的任務紀錄裡' : '倫敦系列香水 · 點選加入心願單';
  const G = $('shopG'); G.innerHTML = '';
  (isF ? BOUQ : BOTTLES).forEach(([n, d, c]) => {
    const el = document.createElement('div'); el.className = 'card';
    el.innerHTML = `<div class="bt" style="background:${isF ? '#f3efe5' : '#0d2420'}">${isF ? bouqSVG(c) : bottleSVG(c)}</div><b></b><small></small><div class="p"><span class="pr">${isF ? 'NT$1,800' : 'NT$5,800 · 50 ml'}</span><button></button></div>`;
    el.querySelector('b').textContent = n; el.querySelector('small').textContent = d;
    const b = el.querySelector('button'); const on = isF ? ST.bouquetName === n : (ST.cart || []).some(x => x.n === n); b.textContent = isF ? (on ? '已選擇' : '選這束') : (on ? '已放入' : '放入購物袋');
    b.onclick = () => { if (isF) { ST.bouquet = true; ST.bouquetName = n; toast(`你挑了「${n}」`); snd('chime'); renderQuests(); } else { toggleCart(n, 'AROMAKER', 5800); const it = ST.cart.find(x => x.n === n); if (it) it.col = '#10302a'; } save(); openShop(kind); };
    G.append(el);
  });
  renderCart(); $('cartBar').style.display = isF ? 'none' : '';
  if ($('pShop').classList.contains('hide')) togglePanel('pShop');
}

/* ---------------- scenes ---------------- */
function setScene(sc) {
  if (ML.video) { if (sc === 'mall') ML.video.play().catch(() => { }); else ML.video.pause(); }
  cur = sc; const s = sceneOf(sc); try { applyTime(S.t); } catch (e) { }
  renderPass.scene = s; gtao.scene = s;
  sun.castShadow = sc === 'city';
  $('aiFeed').classList.toggle('hide', sc !== 'office'); if (sc === 'office') renderFeed();
}
function enterOffice() {
  if (player.g.parent) player.g.parent.remove(player.g);
  player.onRing = false;
  placePlayer(OF.spawn.x, OF.spawn.z, PI, 'office');
  camPitch = .25; camDist = Math.min(camDist, 4);
  if (!ST.office) { ST.office = true; renderQuests(); save(); setTimeout(() => toast('任務完成：參觀 AROMAKER 總部辦公室'), 500); }
}
/* ---------------- AI company: live operations (feed, data packets, couriers, live boards) ---------------- */
const KCOL = { brief: '#9fdcff', task: '#d8bb82', done: '#5be39a', auto: '#5be39a', approve: '#ffb347', signed: '#5be39a' };
function deptPos(id) { if (id === 'ceo') return new THREE.Vector3(19.5, 0, -12); const d = DEPTS.find(x => x.id === id); return new THREE.Vector3((d.x0 + d.x1) / 2, 0, (d.z0 + d.z1) / 2); }
function renderFeed() {
  const st = ops.stats; $('aiSt').innerHTML = `<div><b>${st.done.toLocaleString()}</b><span>今日完成任務</span></div><div><b>${st.auto}</b><span>自主核准</span></div><div><b style="color:${st.pending.length ? '#ffb347' : '#fff4dc'}">${st.pending.length}</b><span>待董事長簽核</span></div>`;
  $('aiLog').innerHTML = ops.log.slice(0, 5).map(e => `<li class="${e.kind === 'approve' ? 'ap' : e.kind === 'signed' ? 'sg' : ''}"><em>${e.time.slice(0, 5)} ${OPSN[e.from]} → ${OPSN[e.to]}</em>${e.text}</li>`).join('');
}
const packets = []; let pkTex = null;
function spawnPacket(e) {
  if (!pkTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(255,255,255,.7)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); pkTex = new THREE.CanvasTexture(c); }
  const a = deptPos(e.from), b = deptPos(e.to), h = new THREE.Vector3(HUB.x, 2.1, HUB.z);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: pkTex, color: new THREE.Color(KCOL[e.kind] || '#9fdcff'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  sp.scale.setScalar(.55); OF.scene.add(sp);
  const c1 = new THREE.QuadraticBezierCurve3(a.clone().setY(2.4), a.clone().lerp(h, .5).setY(4.2), h), c2 = new THREE.QuadraticBezierCurve3(h, h.clone().lerp(b, .5).setY(4.2), b.clone().setY(2.4));
  const trail = []; for (let i = 0; i < 6; i++) { const t2 = new THREE.Sprite(sp.material.clone()); t2.scale.setScalar(.38 - i * .05); t2.material.opacity = .5 - i * .07; OF.scene.add(t2); trail.push(t2); }
  packets.push({ sp, trail, c1, c2, t: 0, e });
}
function updatePackets(dt) {
  for (let i = packets.length - 1; i >= 0; i--) { const P = packets[i]; P.t += dt / 3.2; const t = P.t;
    const at = (u) => u < .5 ? P.c1.getPoint(Math.min(1, u * 2)) : P.c2.getPoint(Math.min(1, (u - .5) * 2));
    P.sp.position.copy(at(Math.min(1, t))); P.trail.forEach((s, k) => s.position.copy(at(Math.max(0, Math.min(1, t - (k + 1) * .02)))));
    if (t >= 1) { const d = DEPTS.find(x => x.id === P.e.to); if (d && d.boardMat) d.boardFlash = 1.4; for (const s of [P.sp, ...P.trail]) { OF.scene.remove(s); s.material.dispose(); } packets.splice(i, 1); } }
  for (const d of DEPTS) if (d.boardFlash) { d.boardFlash = Math.max(0, d.boardFlash - dt); d.boardMat.emissiveIntensity = .7 + d.boardFlash * .8; }
}
ops.on((e) => {
  for (const id of [e.from, e.to]) { const d = DEPTS.find(x => x.id === id); if (!d) continue; d.kpi = [`${e.time.slice(0, 5)} ${e.text}`.slice(0, 26), ...d.kpi.filter(k => !k.startsWith(e.time.slice(0, 2)) || true)].slice(0, 3); if (d.redraw) d.redraw(); }
  if (cur === 'office') {
    renderFeed(); spawnPacket(e);
    if (e.kind === 'approve') toast(`待簽核：${e.text.split(' · ')[0]} → 董事長室`);
    const idle = walkers.office.filter(c => c.plan.length <= 1); if (idle.length && e.to !== 'ceo') { const c = rpick(idle); const a = OF.boards.find(b => b.d.id === e.from) || rpick(OF.boards), b = OF.boards.find(b => b.d.id === e.to) || rpick(OF.boards); c.plan = [{ k: 'go', to: V2(a.pos.x, a.pos.z) }, { k: 'wait', t: 1.6, face: 0 }, { k: 'go', to: V2(b.pos.x, b.pos.z) }, { k: 'wait', t: 3 + Math.random() * 3 }]; }
  }
});
/* ---------------- welcome: the brand ambassador greets you at each entrance ---------------- */
const SPK = {}; const welcomed = {}; let cine = null;
const WELCOME = {
  city: ['WELCOME TO', 'AROMAKER LONDON', '倫敦香氛街區 · 紫藤大道', '歡迎來到 AROMAKER LONDON！我是品牌代言人。沿著紫藤大道走，左邊是購物中心，右邊是總部大樓 A 塔，盡頭就是旗艦店，我們逛逛吧～'],
  lobby: ['WELCOME TO', 'AROMAKER HEADQUARTERS', 'A 塔 · 1F 大廳', '歡迎來到 AROMAKER 總部！先到前面的接待處登記訪客證，刷證過閘門，再搭電梯上 8F，看看我們的 AI 團隊怎麼自己運作。'],
  mall: ['WELCOME TO', 'AROMAKER LONDON', '泰晤士河畔 · 天空購物中心', '歡迎光臨！四間旗艦沙龍：高級訂製、頂級珠寶、試衣魔鏡、調香吧，還有十間精品店都能直接走進去。中庭的金色天球儀是最美的拍照點～'],
};
function npcBubble(c, fi, dur = 1.6) {
  const g = new THREE.Group(); const bg = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, transparent: true, depthWrite: false })); bg.scale.setScalar(1.05); g.add(bg);
  const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: faceTex[fi], transparent: true, depthWrite: false })); const a = faceTex[fi].userData.aspect || 1; f.scale.set(.78 * a, .78, 1); f.position.z = .01; g.add(f);
  sceneOf(cur).add(g); const t0 = performance.now();
  const tick = () => { const t = (performance.now() - t0) / 1000, k = t / dur; g.position.set(c.pos.x, 2.3 + Math.sin(t * 5) * .03, c.pos.z); g.scale.setScalar(Math.min(1, t * 6) * (k > .85 ? Math.max(0, (1 - k) / .15) : 1) * .62); if (k < 1) requestAnimationFrame(tick); else g.parent && g.parent.remove(g); };
  tick();
}
function welcome(kind, force) {
  const spk = SPK[kind]; if (!spk || (welcomed[kind] && !force) || !player) return; welcomed[kind] = true;
  const pp = player.g.position; spk.face = Math.atan2(pp.x - spk.pos.x, pp.z - spk.pos.z);
  cutscene = true; autoWalk = null; document.body.classList.add('cine');
  const [k, t, sub, q] = WELCOME[kind]; $('wlK').textContent = k; $('wlT').textContent = t; $('wlS').textContent = sub; $('wlQ').textContent = '';
  $('welcome').classList.remove('hide'); snd('chime');
  let n = 0; const typer = setInterval(() => { n += 2; $('wlQ').textContent = q.slice(0, n); if (n >= q.length) clearInterval(typer); }, 45);
  cine = { t: 0, t0: performance.now(), dur: 6.4, spk, a0: spk.face + .85 }; if (spk.label) spk.label.visible = false;
  const T = [setTimeout(() => npcBubble(spk, 0, 1.4), 500), setTimeout(() => { spk.frame = 1; }, 1700), setTimeout(() => { spk.frame = -1; npcBubble(spk, 2, 1.6); for (let i = 0; i < 5; i++) setTimeout(() => spawnHeart(spk.pos.clone().add(new THREE.Vector3(0, 1.55, 0))), 300 + i * 150); snd('chime'); }, 3000),
    setTimeout(() => { burst(spk.pos.clone().add(new THREE.Vector3(0, 1.6, 0)), 0xffd9f0, 70); burst(spk.pos.clone().add(new THREE.Vector3(0, 2.2, 0)), 0xd8bb82, 40); }, 4300)];
  const end = () => { if (!cine) return; T.forEach(clearTimeout); clearInterval(typer); spk.frame = -1; if (spk.label) spk.label.visible = true; cine = null; cutscene = false; document.body.classList.remove('cine'); $('welcome').classList.add('hide'); camYaw = player.face + PI; camDistCur = camDist * .7; };
  cine.end = end; $('welcome').onclick = end;
}
function goThrough(x, z, fn) { if (cine && cine.end) cine.end(); if ((autoWalk && autoWalk.then) || cutscene || $('fade').classList.contains('on')) return; autoWalk = { to: new THREE.Vector2(x, z), t: 0, max: 1.4, then: () => crossTo(fn) }; }
function enterMall() {
  dayEv('mall');
  if (!ST.mall) { ST.mall = true; save(); setTimeout(renderQuests, 1200); }
  if (player.g.parent) player.g.parent.remove(player.g);
  player.onRing = false;
  placePlayer(ML.spawn.x, ML.spawn.z, PI, 'mall', 1.8);
  camPitch = .2; camDist = Math.min(camDist, 6);
  setTimeout(() => welcome('mall'), 1000);
}
let CITY_DOORS = [];
function enterMallShop(mi) {
  dayEv('mall');
  if (!ST.mall) { ST.mall = true; save(); setTimeout(renderQuests, 1200); }
  if (player.g.parent) player.g.parent.remove(player.g);
  const sh = ML.shops[mi % ML.shops.length]; player.onRing = false;
  placePlayer(sh.door.x + sh.side * 1.5, sh.cz + .2, sh.side > 0 ? PI / 2 : -PI / 2, 'mall', .7); camDistCur = 1.6;
  toast(`${sh.name} · AROMAKER LONDON`); if (!welcomed.mall) setTimeout(() => welcome('mall'), 1600);
}
function exitMallNow() { if (player.g.parent) player.g.parent.remove(player.g); placePlayer(-21.2, 22, PI / 2, 'city', 1.8); }
function exitMall() { fadeTo(exitMallNow); }
function enterLobby() {
  if (player.g.parent) player.g.parent.remove(player.g);
  player.onRing = false;
  placePlayer(LB.spawn.x, LB.spawn.z, PI, 'lobby', 1.8);
  camPitch = .2; camDist = Math.min(camDist, 6);
  setTimeout(() => welcome('lobby'), 900);
}
function exitLobbyNow() { if (player.g.parent) player.g.parent.remove(player.g); placePlayer(19.6, -34, -PI / 2, 'city', 1.8); }
function exitLobby() { fadeTo(exitLobbyNow); }
function openLift(I, x) { if (!I.lifts) return; const l = I.lifts.reduce((a, b) => Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a); l.target = 1; l.until = (I.t || 0) + 3; }
function rideLift(dir) {
  if (cutscene || (autoWalk && autoWalk.then)) return;
  const from = dir === 'up' ? LB : OF, fromN = dir === 'up' ? 1 : 8, toN = dir === 'up' ? 8 : 1;
  const l = from.lifts.reduce((a, b) => Math.abs(b.x - player.g.position.x) < Math.abs(a.x - player.g.position.x) ? b : a);
  l.target = 1; l.until = (from.t || 0) + 4;
  const doorZ = dir === 'up' ? LB.liftZ + .2 : OF.D / 2 - .5;
  cutscene = false;
  autoWalk = { to: new THREE.Vector2(l.x, doorZ), t: 0, max: 2.2, then: () => crossTo(() => {
    if (player.g.parent) player.g.parent.remove(player.g);
    placePlayer(CB.spawn.x, CB.spawn.z, 0, 'cabin'); cutscene = true; CB.doorTarget = 0; CB.doorsOpen = 1; CB.setFloor(fromN, 0); snd('chime');
    let f = fromN; const step = toN > fromN ? 1 : -1;
    setTimeout(() => { CB.moving = true; const iv = setInterval(() => { f += step; CB.setFloor(f, step); if (f === toN) { clearInterval(iv); CB.moving = false; setTimeout(() => { CB.setFloor(toN, 0); snd('chime'); CB.doorTarget = 1;
      setTimeout(() => crossTo(() => { if (player.g.parent) player.g.parent.remove(player.g); cutscene = false;
        if (dir === 'up') { const x = OF.lifts[0].x; placePlayer(x, OF.D / 2 - .9, PI, 'office', 2); dayEv('office'); OF.lifts[0].target = 1; OF.lifts[0].until = (OF.t || 0) + 3; if (!ST.office) { ST.office = true; renderQuests(); save(); setTimeout(() => toast('任務完成：參觀 AROMAKER 總部辦公室'), 900); } toast('8F · AROMAKER AI 總部'); }
        else { placePlayer(l.x === undefined ? 0 : LB.lifts[1].x, LB.liftZ + .3, 0, 'lobby', 2.2); LB.lifts[1].target = 1; LB.lifts[1].until = (LB.t || 0) + 3; toast('1F · 總部大廳'); }
      }), 900); }, 500); } }, 380); }, 900);
  }) };
}
function exitOffice() { fadeTo(() => { if (player.g.parent) player.g.parent.remove(player.g); placePlayer(W.spots.officeDoor.x + .5, W.spots.officeDoor.z + 2, 0, 'city'); }); }

const xf = document.createElement('canvas'); xf.id = 'xfade'; document.body.appendChild(xf);
function renderNow() { const s = sceneOf(cur); renderer.shadowMap.needsUpdate = true; if (QUAL[S.q].bloom || QUAL[S.q].ao) composer.render(); else renderer.render(s, camera); }
// dissolve: freeze the current frame, swap the world underneath, and melt the old frame away while the walk continues
function crossTo(fn) { try { renderNow(); const c = renderer.domElement; xf.width = c.width; xf.height = c.height; xf.getContext('2d').drawImage(c, 0, 0); } catch (e) { } xf.style.transition = 'none'; xf.style.opacity = '1'; fn(); requestAnimationFrame(() => requestAnimationFrame(() => { xf.style.transition = 'opacity .75s cubic-bezier(.4,0,.2,1)'; xf.style.opacity = '0'; })); }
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
  ensureAudio(); inGame = true; setTimeout(renderQuests, 200); syncMembership();
  $('title').classList.add('hide'); $('hud').classList.remove('hide');
  if (TOUCH) { $('joy').classList.remove('hide'); $('tbtn').classList.remove('hide'); }
  if (!player) spawnPlayer();
  if (opts.office) { fadeTo(() => enterOffice()); renderQuests(); return; }
  if (!fromTravel) {
    player.onRing = false;
    if (savedPos && !opts.fresh && Math.abs(savedPos[0] - chanX(savedPos[1])) > 2.2) placePlayer(savedPos[0], savedPos[1], savedPos[2] || PI, 'city'); else placePlayer(4.6, 92, PI, 'city');
    camPitch = .3;
    setTimeout(() => { const pp = player.g.position, f = player.face; const sp = SPK.city; if (sp) { let best = null; for (const [fw, sd] of [[2.6, 1.2], [2.6, -1.2], [2.2, 2.2], [2.2, -2.2], [3.2, 0]]) { const x = pp.x + Math.sin(f) * fw + Math.cos(f) * sd, z = pp.z + Math.cos(f) * fw - Math.sin(f) * sd; if (Math.abs(x - chanX(z)) > 2.9 && Math.abs(x) < 22) { best = [x, z]; break; } } if (best) sp.pos.set(best[0], 0, best[1]); sp.label.position.set(sp.pos.x, 2.1, sp.pos.z); } welcome('city'); }, 1400);
    if (!ST.talked) setTimeout(() => toast('前往 AROMAKER 旗艦店門口，找禮賓 Eleanor'), 8200);
  }
  renderQuests();
}
function toTitle() { inGame = false; if (cur !== 'city') { if (player.g.parent) player.g.parent.remove(player.g); setScene('city'); } $('title').classList.remove('hide'); $('hud').classList.add('hide'); $('joy').classList.add('hide'); $('tbtn').classList.add('hide'); closeDlg(); save(); }
/* ---- world-view film: plays before the first entry, replayable from the title and settings ---- */
function playIntro(then) {
  const v = $('introV'), box = $('intro'); if (!v) { then && then(); return; }
  if (!v.src) v.src = 'world.mp4';
  box.classList.remove('hide', 'tap'); v.currentTime = 0; v.muted = !!S.filmMute; $('introMute').textContent = v.muted ? '🔇' : '🔊';
  let fin = false; const done = () => { if (fin) return; fin = true; v.pause(); box.classList.add('hide'); v.onended = v.ontimeupdate = null; ST.intro = true; save(); then && then(); };
  v.onended = done; $('introSkip').onclick = (e) => { e.stopPropagation(); done(); };
  $('introMute').onclick = (e) => { e.stopPropagation(); v.muted = !v.muted; S.filmMute = v.muted; save(); $('introMute').textContent = v.muted ? '🔇' : '🔊'; };
  v.ontimeupdate = () => { if (v.duration) $('introBar').style.width = (v.currentTime / v.duration * 100) + '%'; };
  box.onclick = () => { if (v.paused) v.play().then(() => box.classList.remove('tap')).catch(() => { }); };
  v.play().catch(() => { v.muted = true; $('introMute').textContent = '🔇'; v.play().catch(() => box.classList.add('tap')); });
}
$('bEnter').onclick = () => ST.intro ? startGame(false) : playIntro(() => startGame(false));
if ($('bFilm')) $('bFilm').onclick = () => playIntro(null);
if ($('bFilm2')) $('bFilm2').onclick = () => { closePanels(); playIntro(null); };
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
  const raw = clock.getDelta(), dt = Math.min(raw, 1 / 20), t = clock.elapsedTime; frameNo++; govern(raw);
  S.tmode = 19.95; S.t = 19.95;
  if (frameNo % 20 === 1) applyTime(S.t);
  overcast.position.copy(camera.position); cloudM.uniforms.uTime.value = t; clouds.position.x = camera.position.x; clouds.position.z = camera.position.z;
  for (const a of W.anim) a(t, dt);
  for (const m of W.waterMats) { m.normalMap.offset.x = t * .012; m.normalMap.offset.y = t * .02; }
  if (worldReady) {
    if (inGame && player) { updateRide(dt); updatePlayer(dt); updateCamera(dt); }
    else { titleT += dt; const a = Math.sin(titleT * .05) * .12; camera.position.set(Math.sin(a) * 6, 4.2 + Math.sin(titleT * .1) * .3, 78 + Math.cos(titleT * .07) * 2); camera.lookAt(0, 30, -64); camera.fov = innerWidth < innerHeight ? 76 : 50; camera.updateProjectionMatrix(); }
    if (cur === 'city') { updateNPCs(dt); updatePigeons(t, dt); updateRain(dt); }
    if (cur === 'city' && inGame && player && !$('fade').classList.contains('on') && W.portal) { const pp = player.g.position; if (pp.x < -21.1 && Math.abs(pp.z - 22) < 1.9 && (performance.now() - (window.__lastMall || 0)) > 3000) { window.__lastMall = performance.now(); goThrough(-22.8, 22, enterMall); }
      // every arcade shop door on the boulevard is a real entrance: walk in and you are inside that boutique in the mall
      if ((performance.now() - (window.__lastMall || 0)) > 3000) for (const d of CITY_DOORS) if (Math.abs(pp.x) > 22.25 && Math.sign(pp.x) === d.side && Math.abs(pp.z - d.z) < .95) { window.__lastMall = performance.now(); goThrough(d.side * 22.9, d.z, () => enterMallShop(d.mi)); break; } }
    if (cur === 'city' && inGame && player && W.hq && !$('fade').classList.contains('on')) { const pp = player.g.position; if (pp.x > 20.0 && Math.abs(pp.z + 34) < 1.2 && (performance.now() - (window.__lastMall || 0)) > 4000) { window.__lastMall = performance.now(); goThrough(21.8, -34, enterLobby); } }
    if (cur === 'mall' && inGame && player && !$('fade').classList.contains('on') && player.g.position.z > ML.exitZ && Math.abs(player.g.position.x) < 1.3 && (performance.now() - (window.__lastMall || 0)) > 4000) { window.__lastMall = performance.now(); goThrough(0, ML.D / 2 - .4, exitMallNow); }
    if (cur === 'lobby' && inGame && player) {
      const pp = player.g.position;
      if (!$('fade').classList.contains('on') && pp.z > LB.exitZ && Math.abs(pp.x) < 1.4 && (performance.now() - (window.__lastMall || 0)) > 3000) { window.__lastMall = performance.now(); goThrough(0, LB.D / 2 + .3, exitLobbyNow); }
      if (!ST.pass && pp.z < LB.gateZ + .95 && pp.z > LB.gateZ - 1.2) { pp.z = LB.gateZ + .95; if (performance.now() - (window.__gateMsg || 0) > 3000) { window.__gateMsg = performance.now(); toast('閘門關閉 · 請先到接待處登記訪客證'); } }
      for (const g of LB.gates) { let want = 0; const near = (p) => Math.abs(p.x - g.x) < .9 && Math.abs(p.z - g.z) < 1.4; if (ST.pass && near(pp)) want = 1; for (const c of walkers.lobby) if (c.visible && near(c.pos)) want = 1; g.open += (want - g.open) * Math.min(1, dt * 6); g.fl1.rotation.y = -g.open * PI / 2; g.fl2.rotation.y = g.open * PI / 2; }
    }
    ops.update(dt); if (cur === 'office') updatePackets(dt);
    if (cur !== 'city') { updateWalkers(walkers[cur], dt); for (const a of INT[cur].anim) a(t, dt); }
    if (frameNo % 60 === 0) updateOfficeStaff();
    updateEmote(dt); crowds[cur].update(camera, dt);
    updateHearts(dt); W.timeU && (W.timeU.value = t);
    updateOrbs(t, dt); updateVault(t); updateMarker(t);
    try { fx.update(t, dt, { cur, city: scene, scene: sceneOf(cur), player, camera, night: nightF, nearPos: (nearI && !dlgOpen && !cutscene) ? nearI.pos() : null, renderer, active: inGame && !cutscene }); if (bloom) bloom.strength = cur === 'city' ? .38 + .22 * nightF : .44; grade.uniforms.uT.value = t; } catch (e) { } updateInteract(); updateDlg(dt); updateAudio(dt);
    if (frameNo % 2 === 0 && inGame) drawMini();
    // shadow camera follows
    const fp = inGame && player ? player.g.position : new THREE.Vector3(0, 0, -20);
    const snap = 110 / QUAL[S.q].sh; sun.target.position.set(Math.round(fp.x / snap) * snap, 0, Math.round(fp.z / snap) * snap);
    sun.position.copy(lightDir).multiplyScalar(160).add(sun.target.position);
    if (frameNo % 120 === 0 && inGame) save();
  }
  const s = sceneOf(cur);
  if (W.streakU) W.streakU.value.copy(camera.position);
  renderer.shadowMap.needsUpdate = S.q === 'high' || frameNo % 2 === 0;
  if (QUAL[S.q].bloom || QUAL[S.q].ao) composer.render(); else renderer.render(s, camera);
}

/* ---------------- boot ---------------- */
function bootErr(e) { try { const m = (e && (e.message || e.reason && e.reason.message)) || String(e); const el = document.getElementById('loadTxt'); if (el && !worldReady) el.textContent = '載入發生錯誤：' + m.slice(0, 120); console.error(e); } catch (_) { } }
window.addEventListener('error', (e) => bootErr(e.error || e)); window.addEventListener('unhandledrejection', (e) => bootErr(e.reason || e));
renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); const t = document.getElementById('toast'); if (t) { t.textContent = '手機記憶體不足，畫面重新載入中…'; t.classList.add('on'); } setTimeout(() => location.reload(), 1500); });
(async function boot() {
  resize();
  await fontsReady;
  const TT = window.__TT = {}; let t0 = performance.now(); const mark = (k) => { const n = performance.now(); TT[k] = Math.round(n - t0); t0 = n; };
  buildWorld(scene); mark('world');
  OF.scene = null; Object.assign(OF, buildOffice(renderer, MAT.gold)); mark('office'); Object.assign(ML, buildMall(renderer, MAT.gold)); try { fx.addShafts(ML.scene); } catch (e) { } try { fx.addLampHalos(scene, W.lampPos); } catch (e) { } Object.assign(LB, buildLobby(renderer, MAT.gold)); Object.assign(CB, buildCabin(renderer, MAT.gold)); mark('mall');
  W.gold.push(MAT.gold);
  buildNav(); buildOrbs(); buildPigeons(); buildMapBase(); buildPoiList();
  mark('misc'); const tex = await loadSprites(); mark('sprites'); { const bt = await new THREE.TextureLoader().loadAsync('sprites/backdrop.webp'); bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = 8; W.backdrop(bt); } crowd = new Crowd(scene, tex, 120); ocrowd = new Crowd(OF.scene, tex, 60); mcrowd = new Crowd(ML.scene, tex, 150); lcrowd = new Crowd(LB.scene, tex, 50); Object.assign(crowds, { city: crowd, office: ocrowd, mall: mcrowd, lobby: lcrowd, cabin: new Crowd(CB.scene, tex, 4) }); spawnPlayer(); player.h.visible = false;
  applyAccent(); applyQuality(); tmodeLabel(); syncSet(); applyTime(S.t);
  renderer.compile(scene, camera); mark('compile');
  EXITS = [V2(-14, 99), V2(14, 99), V2(0, 99), V2(-21, -3), V2(21, -7), V2(-21, 47), V2(21, 43), V2(-6, -41.2), V2(8, -41.2)];
  LOBBY_DOOR = V2(3, -41.2);
  VIEWS = [[V2(-6, -39), PI], [V2(6, 70), PI], [V2(chanX(33) - 3, 33), PI], [V2(-3, 20), PI], [V2(16, -38), PI * .95], [V2(-14, -38), PI * 1.05]];
  spawnNPCs();
  eleanor = spawnSpecial('v3', -3.5, -40.6, 0, 'Eleanor', '禮賓');
  florist = spawnSpecial('v4', -17.9, 58, PI / 2, 'Olivia', '花藝師');
  W.circles.push({ x: -3.5, z: -40.6, r: .5 });
  for (const d of DEPTS) { const [x, z, f] = d.staffAt; const c = spawnSpecial(d.staff[2], x, z, f, d.staff[0], d.staff[1], ocrowd, OF.scene); OF.circles.push({ x, z, r: .45 }); c.info = d.staff; c.dept = d; OF.staff.push(c); }
  { const c = spawnSpecial('v4', 16, 12.2, 0, 'Grace', 'AI 接待', ocrowd, OF.scene); c.info = ['Grace', 'AI 接待']; c.dept = { lines: ['歡迎來到 AROMAKER AI 總部，我是接待 Grace。', '這一層分成兩層架構：靠窗的是策略幕僚層——市場分析、營運決策、投資；靠這側的是執行層——行銷、影音製作、客服、財務。中間發光的是 AI 中樞，所有任務都在那裡派工，並通過四道安全閘門。', '董事長室在右後方的玻璃房，會議室正在開週會，歡迎四處參觀。'] }; OF.staff.push(c); OF.circles.push({ x: 16, z: 12.2, r: .45 }); }
  for (const f of [spawnOfficeStaff, updateOfficeStaff, spawnMall, spawnLobby, spawnAmbassadors, setupInteractions, buildVault, renderQuests]) { try { f(); } catch (e) { console.error(e); } }
  updateLoad();
  mark('spawn'); worldReady = true; updateLoad(); frame();
  if (pendingStart) pendingStart();
  // warm the interiors in the background: upload their textures and compile their shaders before the player walks in
  const warm = async (I) => { const texs = new Set(); I.scene.traverse((o) => { const ms = o.material ? [].concat(o.material) : []; for (const m of ms) for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap']) if (m[k]) texs.add(m[k]); }); if (I.scene.background && I.scene.background.isTexture) texs.add(I.scene.background); for (const t of texs) { renderer.initTexture(t); await new Promise(r => setTimeout(r, 0)); } try { await renderer.compileAsync(I.scene, camera); } catch (e) { renderer.compile(I.scene, camera); } };
  setTimeout(async () => { for (const [I, cy, k] of [[LB, 2.6, .9], [OF, 2.2, .85], [CB, 1.4, .9]]) { try { bakeRoomEnv(renderer, I.scene, 0, cy, 0, k); } catch (e) { console.warn(e); } await new Promise(r => setTimeout(r, 30)); } try { await warm(LB); await warm(OF); await warm(ML); } catch (e) { console.warn(e); } TT.warm = 'done'; }, 600);
  window.__dbg0 = () => JSON.stringify({ aw: autoWalk && [autoWalk.to.x, autoWalk.to.y, autoWalk.t], cutscene, cur, p: player.g.position.toArray().map(v => +v.toFixed(2)), dlg: dlgOpen });
  window.__CD = () => CITY_DOORS;
  window.__game = { fx, renderer, renderQuests, pumpChapter, get chQ() { return chQ; }, get cine() { return cine; }, get cutscene() { return cutscene; }, get dlgOpen() { return dlgOpen; }, camera, OF, ML, crowds, scene, S, ST, get player() { return player; }, startGame, travel, POIS, applyTime, W, npcs, get cur() { return cur; }, interact, near: () => nearI && nearI.label(), ride: () => ride, enterOffice, setCam: (y, p, d) => { camYaw = y; camPitch = p; camDist = d; } };
})();

function setupInteractions() {
  const V = (v) => () => v;
  addInter({ scene: 'city', pos: () => eleanor.pos, r: 2.6, label: () => '與禮賓 Eleanor 交談', act: talkEleanor });
  addInter({ scene: 'city', pos: V(W.spots.flagship), r: 2.6, label: () => '進入 AROMAKER 旗艦店', act: () => openShop('flagship') });
  addInter({ scene: 'city', pos: V(W.spots.florist), r: 3, label: () => '向花藝師 Olivia 挑選花束', act: () => { say('Olivia', '花藝師', ['晚安！今天的紫藤和薰衣草剛從花市送來。要挑哪一束？'], [{ t: '看看花束', fn: () => openShop('florist'), pri: true }, { t: '先逛逛', pri: false }]); } });
  addInter({ scene: 'city', pos: V(W.spots.bridgePhoto), r: 3.2, label: () => '在玻璃橋上拍照留念', act: () => { camYaw = player.face; camPitch = .42; camDist = 5; doEmote(); burst(player.g.position.clone().add(new THREE.Vector3(0, 1.6, 0)), 0xffffff, 60); snd('chime'); if (!ST.sky) { ST.sky = true; renderQuests(); save(); toast('任務完成：在玻璃橋上拍照留念'); } else toast('拍好了！'); } });
  addInter({ scene: 'city', pos: V(W.spots.officeDoor), r: 2.6, label: () => '進入 AROMAKER 總部大樓（A 塔）', act: () => goThrough(21.8, -34, enterLobby) });
  addInter({ scene: 'lobby', pos: V(LB.spots.exit), r: 2.2, label: () => '返回倫敦街區', act: exitLobby });
  addInter({ scene: 'lobby', pos: V(LB.spots.reception), r: 2.2, label: () => ST.pass ? '接待處（已登記訪客證）' : '在接待處登記訪客證', act: () => { if (ST.pass) { say('Grace', '接待處', ['您的訪客證已經生效，請刷證通過閘門，搭乘電梯到 8F。'], []); return; } say('Grace', '接待處', ['早安，歡迎光臨 AROMAKER 總部。', '我幫您登記訪客證——這張證可以刷過安檢閘門，並搭乘電梯到 8F 的 AI 總部辦公樓層。'], [{ t: '領取訪客證', pri: true, fn: () => { ST.pass = true; save(); snd('chime'); burst(player.g.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xffd58a, 30); toast('已取得訪客證 · 閘門已開放'); } }]); } });
  addInter({ scene: 'lobby', pos: V(LB.spots.gates), r: 1.8, label: () => ST.pass ? '刷訪客證通過閘門' : '閘門 · 請先到接待處登記', act: () => { if (!ST.pass) toast('請先到接待處登記訪客證'); else toast('嗶——請通行'); } });
  addInter({ scene: 'lobby', pos: V(LB.spots.lift), r: 2.4, label: () => '搭乘電梯', act: () => { if (!ST.pass) { toast('請先到接待處登記訪客證'); return; } say('電梯', 'ELEVATOR', ['要前往哪一層？'], [{ t: '8F · AI 總部辦公樓層', pri: true, fn: () => rideLift('up') }, { t: '12F · 頂樓會所（籌備中）', pri: false, fn: () => toast('12F 頂樓會所尚在籌備中，敬請期待') }]); } });
  for (const k of ['city', 'lobby', 'mall']) addInter({ scene: k, pos: () => SPK[k].pos, r: 1.8, label: () => '與 AROMAKER 代言人打招呼', act: () => welcome(k, true) });
  addInter({ scene: 'lobby', pos: () => LB.guard.pos, r: 2, label: () => '與保全 Henry 交談', act: () => say('Henry', '大樓保全', ST.pass ? ['訪客證沒問題，請直接刷證通過閘門，電梯在正後方。'] : ['您好，閘門需要刷證才能通過。', '請先到前面的接待處找 Grace 登記訪客證。']) });
  addInter({ scene: 'lobby', pos: V(LB.spots.directory), r: 1.8, label: () => '樓層指引', act: () => say('樓層指引', 'DIRECTORY', ['12F · 頂樓露台 · 品牌會所（籌備中）', '8F · AI 總部辦公樓層：策略幕僚層、執行層、AI 中樞、董事長室、會議室、香氛實驗室', '1F · 大廳 · 接待處 · 安檢閘門 · AROMAKER Coffee · 貴賓休息區', '動線：接待處登記 → 刷證過閘門 → 電梯直達 8F']) });
  addInter({ scene: 'lobby', pos: V(LB.spots.cafe), r: 2, label: () => 'AROMAKER Coffee 點一杯', act: () => say('咖啡師', 'AROMAKER Coffee', ['今天推薦伯爵茶拿鐵，佛手柑的香氣跟我們的 No.03 很像喔。'], [{ t: '來一杯 £4.8', pri: true, fn: () => { burst(player.g.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xfff0d0, 25); toast('伯爵茶拿鐵，很倫敦'); } }]) });
  for (const sh of W.shops) addInter({ scene: 'city', pos: V(sh.door), r: 1.7, label: () => `進入 ${sh.name}`, act: () => sh.i === 0 ? openShop('flagship') : openStore(sh) });
  addInter({ scene: 'city', pos: V(W.spots.cafe), r: 3, label: () => '在露天咖啡座點一杯', act: () => say('咖啡座侍者', 'Covent Garden Café', ['晚安！今晚的特調是伯爵茶拿鐵，坐在紫藤下看塔燈亮起剛剛好。'], [{ t: '來一杯', fn: () => burst(player.g.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xfff0d0, 25) }]) });
  addInter({ scene: 'office', pos: V(OF.spots.exit), r: 2.4, label: () => '搭電梯回 1F 大廳', act: () => rideLift('down') });
  addInter({ scene: 'office', pos: V(OF.spots.plan), r: 1.8, label: () => '8F 樓層平面圖', act: () => say('8F 樓層平面圖', 'AI 總部', ['靠窗一排是策略幕僚層：市場分析部、營運決策部、投資部，右後方是董事長室。', '中間是 AI 中樞與四道安全閘門，左邊是財務部與香氛研發實驗室，右邊是茶水吧和會議室。', '靠這側是執行層：行銷部、影音製作部、客服中心。地上的金色導引線會帶你走完整層。']) });
  addInter({ scene: 'city', pos: V(W.spots.mallDoor), r: 2.8, label: () => '進入 AROMAKER LONDON 購物中心', act: () => goThrough(-22.9, 22, enterMall) });
  addInter({ scene: 'mall', pos: V(ML.spots.exit), r: 2.6, label: () => '返回倫敦街區', act: exitMall });
  for (const sh of ML.shops) addInter({ scene: 'mall', pos: V(sh.counter), r: 1.9, label: () => sh.flagship === 'parfum' ? '調香吧 · 調製你的專屬香水' : `在 ${sh.name} 選購`, act: () => sh.flagship === 'parfum' ? openPerfumer() : sh.kind === 'perfume' ? openShop('flagship') : openStore(sh) });
  for (const sh of ML.shops) addInter({ scene: 'mall', pos: V(new THREE.Vector3(sh.front.x, 0, sh.front.y)), r: 1.4, label: () => `${sh.name} · ${sh.sub}（走進店內選購）`, act: () => toast(`歡迎光臨 ${sh.name}，請到店內櫃台選購`) });
  for (const k of ['kiosk-18', 'kiosk18']) addInter({ scene: 'mall', pos: V(ML.spots[k]), r: 2, label: () => 'AROMAKER 香氛試香台', act: () => openShop('flagship') });
  addInter({ scene: 'mall', pos: V(ML.spots.fountain), r: 2.4, label: () => '在金色天球儀前拍照', act: () => { camYaw = player.face; camPitch = .3; camDist = 5; doEmote(); burst(player.g.position.clone().add(new THREE.Vector3(0, 1.6, 0)), 0xffffff, 60); snd('chime'); toast('拍好了！'); } });
  for (const b of OF.boards) addInter({ scene: 'office', pos: V(b.pos), r: 1.8, label: () => `${b.d.name} · 部門看板`, act: () => say(b.d.name, `${b.d.layer} · ${b.d.en}`, b.d.kpi.map(k => '・' + k)) });
  addInter({ scene: 'office', pos: V(OF.spots.hub), r: 2.4, label: () => 'AI 中樞 · 任務派工', act: () => say('AI 中樞', 'AI HUB', ['所有部門的 AI 員工都透過這裡接收與回報任務。策略幕僚層定方向，執行層負責產出，中樞負責派工、排序與追蹤。', '每一個動作都要依序通過四道閘門：身分驗證 → 權限分級 → 頻率與額度限制 → 稽核日誌。異常行為會自動降級權限。']) });
  addInter({ scene: 'office', pos: V(OF.spots.kill), r: 1.6, label: () => '緊急停止開關', act: () => say('緊急停止開關', 'KILL SWITCH', ['這顆紅色按鈕可以在一秒內暫停所有 AI 員工的對外動作，只保留稽核紀錄。', '它從未被按下過——但它一直在這裡。'], [{ t: '不要按' }]) });
  addInter({ scene: 'office', pos: V(OF.spots.meeting), r: 2.2, label: () => '私人訂製諮詢室 · AI 調香', act: () => say('Grace', 'AI 禮賓 · 私人訂製', ['歡迎來到私人訂製諮詢室。我先問你三個問題，AI 調香研究室會依你的答案和收集的香氣精華提出三個方案。', '你選定後，配方會送交真人調香師檢查過敏原與法規並簽核，簽核通過才會生產。'], [{ t: '開始訂製', pri: true, fn: openBespoke }, { t: '下次再說' }]) });
  if (OF.spots.robot) addInter({ scene: 'office', pos: V(OF.spots.robot), r: 2, label: () => '與服務機器人 Nova 互動', act: () => say('Nova', 'AI 服務機器人', ['你好，我是 Nova。我在 AI 中樞旁負責實體任務：送樣品、搬運香材、引導訪客。', '牆上那八面大屏，是 AROMAKER 各個工作室的即時畫面：調香實驗室、高訂設計、珠寶工坊、私人訂製沙龍、AI 營運中心、品牌廣告、物流客服，還有全球會員沙龍。']) });
  if (OF.spots.logi) addInter({ scene: 'office', pos: V(OF.spots.logi), r: 2.2, label: () => '禮盒包裝線 · 出貨中', act: () => say('禮盒包裝線', 'FULFILMENT', ['你在購物中心下的訂單，會在這條產線由機械手臂完成黑白禮盒包裝。', `目前累計出貨 ${ST.bags || 0} 個購物袋。訂單成立後 AI 客服 Thea 會即時通知你出貨進度。`]) });
  addInter({ scene: 'office', pos: V(OF.spots.tea), r: 2, label: () => '茶水吧 · 來杯伯爵茶', act: () => { burst(player.g.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xfff0d0, 25); toast('伯爵茶的佛手柑香氣，很倫敦'); } });
  addInter({ scene: 'office', pos: V(OF.spots.ceo), r: 2.2, label: () => ops.stats.pending.length ? `董事長辦公桌 · ${ops.stats.pending.length} 件待簽核` : '董事長辦公桌', act: () => { const P = ops.stats.pending; if (!P.length) { say('董事長辦公桌', 'AROMAKER LONDON', ['目前沒有待簽核的事項。AI 員工正依權限分級自動運作：小額自主核准、中額部門主管核准，超過門檻才會送到這張桌子。'], [{ t: '回到工作' }]); return; } say('待簽核事項', `${P.length} 件 · 超過自主核准門檻`, P.map(p => `・${OPSN[p.from]}：${p.text}`), [{ t: '全部核准', pri: true, fn: () => { const n = ops.approveAll(); snd('chime'); toast(`已核准 ${n} 件，AI 員工將自動執行`); } }, { t: '稍後再看', pri: false }]); } });
  const lines = { Thea: ['我負責會員服務。完成倫敦任務的旅人，會收到私人調香沙龍的邀請。'], Iris: ['我負責品牌行銷。這週的短影音主題是「雨中的倫敦」，素材會從這座世界裡直接取景。'], Theo: ['我負責會員服務。完成倫敦任務的旅人，會收到私人調香沙龍的邀請。'], Mila: ['我負責電商營運。旗艦店裡的心願單，之後可以直接串接官網的購物車。'] };
  for (const c of OF.staff) addInter({ scene: 'office', pos: () => c.pos, r: 2.2, label: () => `與 ${c.info[0]}（${c.info[1]}）交談`, act: () => say(c.info[0], c.info[1], c.dept.lines) });
}
function talkEleanor() {
  if (!ST.talked) {
    say('Eleanor', '禮賓', ['歡迎來到 AROMAKER LONDON，我是禮賓 Eleanor。', '倫敦藏著 12 種香氣精華：前調、中調、基調各四種。跟著金色光柱就能找到它們。', '集齊之後，到購物中心的調香吧，調一瓶只屬於你的香水——那就是你成為 AROMAKER 調香師的證明。'], [{ t: '開始調香師之旅', fn: () => { ST.talked = true; renderQuests(); save(); }, pri: true }]);
  } else if (ST.perfume) {
    say('Eleanor', '禮賓', [`調香師，歡迎回來。你的「${ST.perfume.name}」聞起來就像倫敦的黃昏。`, ST.bouquetName ? `再配上「${ST.bouquetName}」，今晚很完美。` : '想再調一瓶，隨時到調香吧找 Olivier。'], [{ t: '謝謝' }]);
  } else {
    const ci = chIndex(), c = CH[Math.min(ci, 2)], st = c.steps.find(x => !x.done());
    say('Eleanor', '禮賓', [`你正在「${c.n} · ${c.t}」。前調 ${tc(0)}/4、中調 ${tc(1)}/4、基調 ${tc(2)}/4。`, st ? `下一步：${st.t()}。跟著頭頂的金色標記走就對了。` : '繼續探索吧！'], [{ t: '繼續旅程' }]);
  }
}
