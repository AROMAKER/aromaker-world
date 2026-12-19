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
import { realify } from './realism.js';
import { initPeople, People3D, P3, actor, OUT2LOOK } from './people3d.js';
import { buildOffice, DEPTS } from './office.js';
import { buildMall } from './mall.js';
import { buildLobby } from './lobby.js';
import { buildCabin } from './cabin.js';
import { buildEstate } from './estate.js';
import { buildAirTaxi, buildVertiport, ambientFlyers, buildPerkKiosk } from './transit.js';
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
const LOWEND = TOUCH && ((navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4));
const DEF = { look: 'auto', viewV: 2, view: 'tp', tsrc: 'local', wxMode: 'live', lang: 'auto', char: 'black', acc: 'gold', wx: 'clear', q: LOWEND ? 'low' : TOUCH ? 'mid' : 'high', snd: 'on', tmode: 19.95, t: 19.95 };
let S = { ...DEF }, ST = { talked: false, orbs: Array(12).fill(0), bouquet: false, sky: false, office: false, badge: false, wish: [], cart: [], bags: 0 }, savedPos = null;
try { const d = JSON.parse(localStorage.getItem(SKEY) || 'null'); if (d) { Object.assign(S, d.S || {}); if (S.viewV !== 2) { S.viewV = 2; S.view = 'tp'; } Object.assign(ST, d.ST || {}); savedPos = d.pos || null; } } catch (e) { }
function save() { ST.savedAt = Date.now(); try { if (typeof cloudQueue === 'function') cloudQueue(); } catch (e) { } try { localStorage.setItem(SKEY, JSON.stringify({ S, ST, pos: (player && cur === 'city' && !player.onRing && !ride) ? [player.g.position.x, player.g.position.z, player.face] : savedPos })); } catch (e) { } }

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
const NPCN = { low: 8, mid: 12, high: 16 };
let composer, bloom, gtao, grade, renderPass;
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uVig: { value: .36 }, uSat: { value: 1.08 }, uWarm: { value: .02 }, uT: { value: 0 }, uGrain: { value: .005 }, uCA: { value: .0005 }, uPx: { value: new THREE.Vector2(1 / 800, 1 / 800) }, uSharp: { value: .08 } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  // cinematic finish: edge-only chromatic fringe, soft filmic S-curve, split toning (cool shadows / warm highlights), gentle vignette, fine animated grain
  fragmentShader: `uniform sampler2D tDiffuse;uniform float uVig,uSat,uWarm,uT,uGrain,uCA,uSharp;uniform vec2 uPx;varying vec2 vUv;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  void main(){vec2 d=vUv-.5;float r2=dot(d,d);vec2 o=d*uCA*r2*4.;
  vec4 c=texture2D(tDiffuse,vUv);c.r=texture2D(tDiffuse,vUv+o).r;c.b=texture2D(tDiffuse,vUv-o).b;vec3 nb=texture2D(tDiffuse,vUv+vec2(uPx.x,0.)).rgb+texture2D(tDiffuse,vUv-vec2(uPx.x,0.)).rgb+texture2D(tDiffuse,vUv+vec2(0.,uPx.y)).rgb+texture2D(tDiffuse,vUv-vec2(0.,uPx.y)).rgb;vec3 det=c.rgb*4.-nb;c.rgb+=clamp(det,-.06,.06)*uSharp;
  float l=dot(c.rgb,vec3(.2126,.7152,.0722));c.rgb=mix(vec3(l),c.rgb,uSat);
  c.rgb=mix(c.rgb,1.-exp(-c.rgb*1.35),.55);c.rgb=clamp(c.rgb,0.,1.);c.rgb=mix(c.rgb,c.rgb*c.rgb*(3.-2.*c.rgb),.16);
  l=dot(c.rgb,vec3(.2126,.7152,.0722));c.rgb+=mix(vec3(-.006,.002,.01),vec3(.018,.008,-.012),smoothstep(.15,.75,l));
  c.rgb+=vec3(uWarm,uWarm*.4,-uWarm);c.rgb*=1.-uVig*smoothstep(.04,.5,r2)*.9;
  c.rgb+=(h(vUv*vec2(913.,577.))-.5)*uGrain;gl_FragColor=c;}`
};
function setupComposer() {
  const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt);
  renderPass = new RenderPass(scene, camera); composer.addPass(renderPass);
  gtao = new GTAOPass(scene, camera, 2, 2); gtao.output = GTAOPass.OUTPUT.Default; gtao.blendIntensity = .85;
  { const ro = gtao.renderOverride.bind(gtao); gtao.renderOverride = (...args) => { const hid = []; for (const k in crowds) for (const m of crowds[k].meshes()) if (m.visible) { m.visible = false; hid.push(m); } for (const m of gtao.scene.children) if (m.userData.noAO && m.visible) { m.visible = false; hid.push(m); } ro(...args); hid.forEach(m => m.visible = true); }; }
  gtao.updateGtaoMaterial({ radius: .55, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: 12, distanceFallOff: 1 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, radiusExponent: 1, rings: 2, samples: 12 });
  composer.addPass(gtao);
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .38, .45, 1.05); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  grade = new ShaderPass(GradeShader); composer.addPass(grade);
}
setupComposer();
// adaptive resolution: start at a safe density, step it up while frames are fast, down when they are slow
const shadowKey = new THREE.Vector3(1e9, 0, 1e9);
const GOV = { dpr: 0, downs: 0, last: 0, ema: 1 / 60, n: 0, good: 0, aoOff: false };
const dprMax = () => Math.min(devicePixelRatio, QUAL[S.q].dpr), dprMin = () => Math.min(devicePixelRatio, S.q === 'low' ? 1 : 1.25);
function dprNow() { if (!GOV.dpr) GOV.dpr = Math.min(dprMax(), Math.max(dprMin(), TOUCH ? 1.75 : 2)); return Math.min(GOV.dpr, dprMax()); }
function govern(raw) {
  if (!inGame || document.hidden || raw > .25) return; GOV.ema += (raw - GOV.ema) * .05; if (++GOV.n < 45) return; GOV.n = 0;
  const fps = 1 / GOV.ema, cur0 = dprNow();
  const now = performance.now(), moving = player && Math.hypot(player.vel.x, player.vel.z) > .3; if (now - GOV.last < 4000) return;
  if (fps < 42) { GOV.good = 0; if (cur0 > dprMin() + .01) { GOV.dpr = Math.max(dprMin(), cur0 - .25); GOV.downs++; GOV.last = now; resize(); } else if (QUAL[S.q].ao && gtao.enabled) { gtao.enabled = false; GOV.aoOff = true; } }
  else if (fps > 58 && !GOV.downs && !moving) { if (++GOV.good >= 6 && cur0 < dprMax() - .01) { GOV.good = 0; GOV.dpr = Math.min(dprMax(), cur0 + .25); GOV.last = now; resize(); } }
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
  uniforms: { uZen: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uBrand: { value: 0 },
    uLZ: { value: new THREE.Color().setRGB(113 / 255, 117 / 255, 188 / 255, THREE.SRGBColorSpace) }, uLM: { value: new THREE.Color().setRGB(141 / 255, 137 / 255, 211 / 255, THREE.SRGBColorSpace) }, uLH: { value: new THREE.Color().setRGB(181 / 255, 153 / 255, 209 / 255, THREE.SRGBColorSpace) },
    uRZ: { value: new THREE.Color().setRGB(51 / 255, 75 / 255, 141 / 255, THREE.SRGBColorSpace) }, uRM: { value: new THREE.Color().setRGB(71 / 255, 94 / 255, 167 / 255, THREE.SRGBColorSpace) }, uRH: { value: new THREE.Color().setRGB(124 / 255, 123 / 255, 192 / 255, THREE.SRGBColorSpace) } },
  vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}',
  fragmentShader: `uniform vec3 uZen,uMid,uHor,uSun,uSunCol,uLZ,uLM,uLH,uRZ,uRM,uRH;varying vec3 vD;
  uniform float uBrand;
  void main(){float t=max(vD.y,0.);float sx=clamp(vD.x*.9+.5,0.,1.);vec3 hz=mix(mix(uHor,uHor*vec3(1.02,.99,.97),sx),mix(uLH,uRH,sx),uBrand),md=mix(uMid,mix(uLM,uRM,sx),uBrand),zn=mix(uZen,mix(uLZ,uRZ,sx),uBrand);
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

const OF = { scene: null }, ML = { scene: null }, LB = { scene: null }, CB = { scene: null }, ES = { scene: null }; const INT = { office: OF, mall: ML, lobby: LB, cabin: CB, estate: ES };
const ops = new AIOps(); let autoWalk = null, cutscene = false;
const sceneOf = (sc) => sc === 'city' ? scene : INT[sc].scene;
const goldTint = { gold: [0xc9a465, '#d8bb82', '#f1dfb4'], rose: [0xd39a86, '#e3b2a0', '#f6d8cc'], emerald: [0x7fb69b, '#8fcaa9', '#d3efdf'] };

/* ---------------- characters (sprites cut from the AROMAKER character sheet) ---------------- */
const SPR = ['mascot', 'p_wine', 'p_ivory', 'v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'people'];
const RV = ['R_navy', 'R_navy', 'R_navy', 'R_gown', 'R_trench', 'R_trench', 'R_grey', 'R_floral'];
const RVT = ['R_navy', 'R_beige', 'R_black', 'R_gown', 'R_trench', 'R_grey', 'R_floral'];
const streetV = () => Math.random() < .45 ? rpick(RVT) : rpick(NPCV);
const NPCV = ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v1', 'v3', 'mascot'];
let crowd = null, ocrowd = null, mcrowd = null, lcrowd = null, faceTex = []; let PPL = {};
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
  if (!player || !inGame) return;
  if (S.view !== 'fp') { player.poseT = 3.2; snd('chime'); try { navigator.vibrate && navigator.vibrate(10); } catch (e) { } return; } const e = EMOTES[emoteI++ % EMOTES.length]; player.emote = e; player.emoteT = 0; player.emoteD = e === 'hair' ? 2.4 : 2.2;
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
let camYaw = PI, camPitch = .24, camDist = innerWidth < innerHeight ? 4.4 : 4.0, camDistCur = 4.3, lastDrag = -10;
const drags = new Map();
canvas.addEventListener('pointerdown', (e) => { canvas.focus(); drags.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now(), multi: drags.size > 0 }); canvas.setPointerCapture(e.pointerId); ensureAudio(); });
canvas.addEventListener('pointermove', (e) => {
  const d = drags.get(e.pointerId); if (!d) return;
  if (drags.size === 2) { // pinch
    const ps = [...drags.values()], old = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y); d.x = e.clientX; d.y = e.clientY;
    const ps2 = [...drags.values()], nw = Math.hypot(ps2[0].x - ps2[1].x, ps2[0].y - ps2[1].y); camDist = clamp(camDist * old / Math.max(nw, 1), 2.2, 12); return;
  }
  const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY;
  const k = TOUCH ? 1.5 : 1; camYaw -= dx * .0048 * k; camPitch = clamp(camPitch + dy * .0036 * k, -.2, 1.2); lastDrag = clock.elapsedTime;
});
const endDrag = (e) => { const d = drags.get(e.pointerId); drags.delete(e.pointerId);
  if (e.type === 'pointerup' && d && !d.multi && !drags.size && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 10 && performance.now() - d.t0 < 400) tapTo(e.clientX, e.clientY); };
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
  $('bEmo').onclick = () => doEmote(); $('bAsk2').onclick = () => openAsk(); $('bShot2').onclick = () => photoMode(true);
  $('quest').onclick = () => { if (TOUCH) $('quest').classList.toggle('open'); };
}

/* ---------------- anonymous usage counters (fixed event names only; no personal data) ---------------- */
const TRK = { q: [], dev: TOUCH ? (Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet') : 'desktop' };
function trk(e) { TRK.q.push(e); if (TRK.q.length >= 25) trkFlush(); }
function trkFlush() { if (!TRK.q.length) return; const events = TRK.q.splice(0, 30); try { fetch(`${location.hostname.endsWith('www.aromaker.com') || location.hostname === 'aromaker.com' ? '' : 'https://www.aromaker.com'}/api/trpc/world.track`, { method: 'POST', keepalive: true, credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ json: { events, device: TRK.dev } }) }).catch(() => { }); } catch (e) { } }
setInterval(trkFlush, 20000); addEventListener('pagehide', trkFlush); document.addEventListener('visibilitychange', () => { if (document.hidden) trkFlush(); });
/* ---------------- tap to walk: tap the ground to stroll there; tap a person, shop or spot to walk over and open it ---------------- */
const tapRay = new THREE.Raycaster(), tapNdc = new THREE.Vector2(), tapPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), tapHit = new THREE.Vector3(), tapV = new THREE.Vector3();
const tapMark = new THREE.Mesh(new THREE.RingGeometry(.22, .3, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe2a6, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
tapMark.renderOrder = 19; let tapMarkT = 9;
function tapTo(cx, cy) {
  if (!inGame || !player || dlgOpen || panelOpen() || ride || cutscene || document.body.classList.contains('photo') || (autoWalk && !autoWalk.tap)) return;
  const r = canvas.getBoundingClientRect(); tapNdc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  const p = player.g.position; let pick = null, best = 52;
  for (const it of INTER) { if (it.scene !== cur || (it.ok && !it.ok())) continue; const q = it.pos(); tapV.set(q.x, (q.y || 0) + 1.1, q.z).project(camera); if (tapV.z > 1) continue;
    const sx = (tapV.x + 1) / 2 * r.width + r.left, sy = (1 - tapV.y) / 2 * r.height + r.top, dpx = Math.hypot(sx - cx, sy - cy); if (dpx < best && Math.hypot(q.x - p.x, q.z - p.z) < 40) { best = dpx; pick = it; } }
  let tx, tz;
  if (pick) { const q = pick.pos(), dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz) || 1, stand = Math.min(pick.r * .55, 1.1); tx = q.x + dx / d * stand; tz = q.z + dz / d * stand; }
  else { tapRay.setFromCamera(tapNdc, camera); tapPlane.constant = -(player.onRing ? player.y : 0); if (!tapRay.ray.intersectPlane(tapPlane, tapHit)) return; tx = tapHit.x; tz = tapHit.z; if (Math.hypot(tx - p.x, tz - p.z) > 45) return; }
  const sc = sceneOf(cur); if (tapMark.parent !== sc) sc.add(tapMark); tapMark.position.set(tx, (player.onRing ? player.y : 0) + .03, tz); tapMarkT = 0;
  const dist = Math.hypot(tx - p.x, tz - p.z);
  if (pick && dist < pick.r * .9) { snd('click'); pick.act(); return; }
  autoWalk = { to: new THREE.Vector2(tx, tz), t: 0, max: dist / 2.6 + 2.5, tap: true, spd: dist > 7 ? 3.4 : 2.2, then: pick ? () => { const q = pick.pos(), pp = player.g.position; if (!dlgOpen && !panelOpen() && Math.hypot(q.x - pp.x, q.z - pp.z) < pick.r) { snd('click'); pick.act(); } } : null };
  snd('click'); trk('tap_walk'); try { navigator.vibrate && navigator.vibrate(8); } catch (e) { }
}
function updateTapMark(dt) { if (tapMarkT > 1.2) { tapMark.material.opacity = 0; return; } tapMarkT += dt; const k = tapMarkT / 1.2; tapMark.scale.setScalar(1 + k * 1.6); tapMark.material.opacity = .9 * (1 - k); }

/* ---------------- player ---------------- */
let player = null, cur = 'city', inGame = false, ride = null;
function spawnPlayer() {
  if (player) { for (const k in player.hs) crowds[k].setVariant(player.hs[k], playerVariant()); return player; }
  player = { g: new THREE.Group(), vel: new THREE.Vector3(), face: 0, y: 0, vy: 0, grounded: true, onRing: false, stepPh: 0, hs: {} };
  for (const k in crowds) { player.hs[k] = crowds[k].add(playerVariant()); player.hs[k].visible = false; player.hs[k].plain = true; player.hs[k].no3d = true; }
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
  if (autoWalk && autoWalk.tap && (ix || iz)) autoWalk = null;
  let mag = Math.min(1, Math.hypot(ix, iz));
  const run = !locked && (keys.ShiftLeft || keys.ShiftRight || runToggle || (joy.on && mag > .96));
  fwd.set(-Math.sin(camYaw), 0, -Math.cos(camYaw)); right.set(Math.cos(camYaw), 0, -Math.sin(camYaw));
  const dir = new THREE.Vector3().addScaledVector(fwd, iz).addScaledVector(right, ix);
  if (dir.lengthSq() > 1e-4) dir.normalize();
  const real = S.view !== 'fp';
  const top = real ? (run ? 2.5 : 1.35) : (run ? 4.6 : 1.75);
  const tv = dir.multiplyScalar(top * mag);
  if (cutscene) tv.set(0, 0, 0);
  if (autoWalk) { autoWalk.t += dt; const dx = autoWalk.to.x - p.x, dz = autoWalk.to.y - p.z, d = Math.hypot(dx, dz);
    if (d < .18 || autoWalk.t > autoWalk.max) { const f = autoWalk.then; autoWalk = null; if (f) f(); } else { const v = Math.min(autoWalk.spd || 1.55, S.view !== 'fp' ? 2.3 : 9); tv.set(dx / d * v, 0, dz / d * v); } }
  const acc = player.grounded ? 10 : 2.5;
  player.vel.x = damp(player.vel.x, tv.x, acc, dt); player.vel.z = damp(player.vel.z, tv.z, acc, dt);
  const sp = Math.hypot(player.vel.x, player.vel.z);
  if (!ride) {
    p.x += player.vel.x * dt; p.z += player.vel.z * dt;
    if (cur === 'city') { if (player.onRing) { const w = W.ringProject(p.x, p.z); p.x = w.x; p.z = w.z; player.ringY = w.y; } else { collide(p, .36, player.y); const b = groundBounds(p.x, p.z); p.x = b[0]; p.z = b[1]; } }
    else { collide(p, .36); const b = INT[cur].bounds(p.x, p.z); p.x = b[0]; p.z = b[1]; }
    // jump & gravity
    const base = player.onRing ? (player.ringY ?? W.ringProject(p.x, p.z).y) : 0;
    if (wantJump && S.view !== 'fp') { wantJump = false; doEmote(); }
    if (wantJump && player.grounded && !locked) { player.vy = 4.6; player.grounded = false; snd('jump'); }
    wantJump = false;
    player.vy -= 15 * dt; player.y += player.vy * dt;
    if (player.y <= base) { if (!player.grounded && player.vy < -3) snd('land'); player.y = base; player.vy = 0; player.grounded = true; }
    p.y = player.y;
  }
  if (sp > .15) { const tf = Math.atan2(player.vel.x, player.vel.z); let d = tf - player.face; d = Math.atan2(Math.sin(d), Math.cos(d)); player.face += d * (1 - Math.exp(-(S.view !== 'fp' ? 6.5 : 12) * dt)); player.turn = d; if (mag > .05 || autoWalk) player.poseT = 0; }
  if (player.poseT > 0 && !(mag > .05 || autoWalk) && S.view !== 'fp') { const c = camera.position, tf = Math.atan2(c.x - p.x, c.z - p.z); let d = tf - player.face; d = Math.atan2(Math.sin(d), Math.cos(d)); player.face += d * (1 - Math.exp(-4 * dt)); }
  if (sp <= .15) player.turn = 0;
  player.g.rotation.y = player.face;
  if (sp > .3 && player.emote === 'hair') player.emote = null;
  const H = player.hs[cur]; for (const k in player.hs) player.hs[k].visible = k === cur && S.view === 'fp' && false; H.pos.copy(player.g.position); H.face = player.face; H.speed = player.grounded ? sp : 0;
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
  if (FLY) return;
  const p = player.g.position;
  if (cine) { cine.t = (performance.now() - cine.t0) / 1000; const s = cine.spk.pos, a = cine.a0 - cine.t * .1, r = 3.2 - Math.min(1, cine.t / 4) * .8; camera.position.set(s.x + Math.sin(a) * r, 1.55 + Math.sin(cine.t * .5) * .08, s.z + Math.cos(a) * r); camera.lookAt(s.x, 1.25, s.z); if (cine.t > cine.dur) cine.end(); return; }
  if (cur === 'cabin') { camera.position.set(.95, 2.2, -.98 + Math.sin(performance.now() / 260) * .004 * (CB.moving ? 1 : 0)); camera.lookAt(-.2, .95, .7); return; }
  // first-person: you walk through London yourself; your own avatar stays out of view
  const fp = S.view === 'fp' && !ride;
  if (player.g.visible === fp) { player.g.visible = !fp; document.body.classList.toggle('fp', fp); }
  if (fp) {
    const eye = (player.onRing ? player.y : 0) + 1.6 + Math.sin(performance.now() / 160) * Math.min(.018, Math.hypot(player.vel.x, player.vel.z) * .006);
    camPos.set(p.x, eye, p.z);
    if (snapCam) { camera.position.copy(camPos); snapCam = false; } else camera.position.lerp(camPos, 1 - Math.exp(-22 * dt));
    const lp = clamp(camPitch - .2, -.6, .9);
    camera.lookAt(camera.position.x - Math.sin(camYaw) * Math.cos(lp), camera.position.y - Math.sin(lp), camera.position.z - Math.cos(camYaw) * Math.cos(lp));
    const sp0 = Math.hypot(player.vel.x, player.vel.z), base = camera.aspect < 1 ? 74 : 62; fovCur = damp(fovCur, sp0 > 3 ? base + 4 : base, 3, dt); camera.fov = fovCur; camera.updateProjectionMatrix();
    return;
  }
  const sp = Math.hypot(player.vel.x, player.vel.z);
  // auto-follow behind when moving and not dragging
  if (sp > .6 && clock.elapsedTime - lastDrag > 1.6 && !ride) { let d = (player.face + PI) - camYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); camYaw += d * (1 - Math.exp(-.9 * dt)) * clamp(sp / 3, .2, 1); }
  const portrait = camera.aspect < 1; camTarget.set(p.x, p.y + (portrait ? 1.55 : 1.25), p.z);
  const maxD = cur === 'office' ? Math.min(camDist, 4.6) : cur === 'mall' ? Math.min(camDist, 7) : cur === 'estate' ? Math.min(camDist, 8) : camDist;
  rayDir.set(Math.sin(camYaw) * Math.cos(camPitch), Math.sin(camPitch), Math.cos(camYaw) * Math.cos(camPitch));
  let d = maxD;
  for (const b of colliders().colliders) { if ((b.x1 - b.x0) < .9 && (b.z1 - b.z0) < .9) continue; const t = rayBox(camTarget, rayDir, b); if (t !== null && t < d) d = Math.max(.6, t - .35); }
  camDistCur = d < camDistCur ? damp(camDistCur, d, 12, dt) : damp(camDistCur, d, 2.2, dt);
  camPos.copy(camTarget).addScaledVector(rayDir, camDistCur);
  if (cur !== 'city') { const I = INT[cur]; camPos.x = clamp(camPos.x, -I.L / 2 + .3, I.L / 2 - .3); camPos.z = clamp(camPos.z, -I.D / 2 + .3, (I.camZ ?? I.D / 2 - .3)); camPos.y = clamp(camPos.y, .5, I.H - .3); }
  if (cur !== 'city') { const I = INT[cur], hz = Math.hypot(camPos.x - camTarget.x, camPos.z - camTarget.z), want = camDistCur * Math.cos(camPitch); if (want - hz > .2) camPos.y = Math.min((I.H || 30) - .35, camTarget.y + 2.6, camPos.y + (want - hz) * .45); }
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
  // café terrace diners (seated: lowered so the table hides the legs)
  // staff and guests inside the glass hall
  // passers-by: real-proportioned 3D Londoners (drawn as rigged people, never as cut-out cards)
  for (let i = 0; i < 16; i++) { const c = spawnNPC(roles[i % roles.length]); startPlan(c, true); }
  applyNpcCount();
  setupRequests();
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
const officeStaff = [], walkers = { office: [], mall: [], lobby: [], cabin: [], estate: [] };
const SEATV = ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'mascot', 'v1', 'v6'];
function spawnOfficeStaff() {
  OF.seats.forEach(([x, z, f], i) => { if (i % 5 === 4) return; const c = ocrowd.add(rpick(SEATV), x, z); c.face = f; c.sit = true; c.typing = true; officeStaff.push(c); });
  OF.meetSeats.forEach(([x, z, f], i) => { if (i === 3 || i === 6) return; const c = ocrowd.add(rpick(SEATV), x, z); c.face = f; c.sit = true; officeStaff.push(c); });
}
function spawnAmbassadors() {
  CITY_DOORS = W.shops.filter(sh => Math.hypot(sh.door.x - 21.4, sh.door.z + 34) > 5 && Math.hypot(sh.door.x + 21.6, sh.door.z - 22) > 5).map((sh, i) => ({ side: Math.sign(sh.door.x), z: sh.door.z, mi: i }));
  SPK.city = spawnReal(1.5, 85.4, PI, 'AROMAKER 代言人', 'Brand Ambassador', scene); W.circles.push({ x: 1.5, z: 85.4, r: .4 });
  SPK.lobby = spawnReal(1.8, 8.6, PI, 'AROMAKER 代言人', 'Brand Ambassador', LB.scene); LB.circles.push({ x: 1.8, z: 8.6, r: .4 });
  SPK.mall = spawnReal(1.9, 33.6, PI, 'AROMAKER 代言人', 'Brand Ambassador', ML.scene); ML.circles.push({ x: 1.9, z: 33.6, r: .4 });
  // realistic shoppers standing at shop windows (seen from behind, like real window-shopping)
  const back = ['R_navy', 'R_gown', 'R_trench', 'R_grey', 'R_floral'];
}
function spawnLobby() {
  { const [x, z, f] = LB.receptionist; const c = spawnSpecial('O_smart', x, z, f, 'Grace', '接待處', lcrowd, LB.scene); LB.circles.push({ x, z, r: .4 }); }
  { const p = LB.spots.guard; const c = spawnSpecial('R_navy', p.x, p.z, 0, 'Henry', '大樓保全', lcrowd, LB.scene); LB.circles.push({ x: p.x, z: p.z, r: .45 }); LB.guard = c; }
  { const [x, z, f] = LB.barista; const c = lcrowd.add('v2', x, z); c.face = f; }
}
function spawnMall() {
  ML.clerks.forEach(([x, z, f], i) => { const c = mcrowd.add(rpick(['v1', 'v2', 'v4', 'v6', 'R_trench', 'R_navy']), x, z); c.face = f; });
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
const LABELS = [];
/* The brand ambassador appears as herself: the real AROMAKER ambassador (as on aromaker.uk), life-size, always turned to you. */
let AMB_TEX = null; const REALS = [];
const softShadow = (() => { const t = new THREE.CanvasTexture(T.canvas(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, 'rgba(0,0,0,.62)'); r.addColorStop(.45, 'rgba(0,0,0,.32)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); })); return t; })();
const reflFade = (() => { const t = new THREE.CanvasTexture(T.canvas(4, 128, (g) => { const r = g.createLinearGradient(0, 0, 0, 128); r.addColorStop(0, '#000'); r.addColorStop(.55, '#000'); r.addColorStop(1, '#fff'); g.fillStyle = r; g.fillRect(0, 0, 4, 128); })); return t; })();
const SCENE_TINT = { city: [1, .965, .975], mall: [1.02, .965, .9], lobby: [1, .975, .95], office: [.98, .98, 1], estate: [1.02, 1, .96] };
/* The AROMAKER ambassador, built from her official model sheet: front, left, back and right views,
   chosen by where the camera stands, so she reads as a real person from every side. */
const AMB_V = { front: .4053, sideL: .31, back: .3545, sideR: .3182 }; let AMB_T = null;
// her wardrobe: what she wears follows the place and the hour, the way a person dresses
const WARD = { business: { front: .342, back: .344, sideL: .257, sideR: .257, arm: .35, zh: '商務套裝', en: 'business suit' }, smart: { front: .33, back: .335, sideL: .25, sideR: .25, arm: .55, zh: '黑色長大衣', en: 'long black coat' } };
const WARD_T = {};
function wardTex(look) { if (look === 'evening') return ambTex(); if (WARD_T[look]) return WARD_T[look]; const tl = new THREE.TextureLoader(), T = {}; for (const v of ['front', 'back', 'sideL', 'sideR']) { const t = tl.load(v === 'front' ? `sprites/out_${look}.webp` : `sprites/out_${look}_${v}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; T[v] = t; } return WARD_T[look] = T; }
let lookT = 0;
function pickLook() {
  if (S.look && S.look !== 'auto') return S.look;
  const out = cur === 'city' || cur === 'estate';
  if (cur === 'office') return 'business';                                // at work: the suit
  if (nightF > .5 && cur !== 'mall') return 'evening';                    // after dark: the gown
  if (out && S.wx === 'rain') return 'smart';                             // rain: the long coat
  if (cur === 'estate' || cur === 'mall') return 'smart';                 // country visit, shopping: the coat
  return 'business';                                                      // daytime in town
}
function ambTex() { if (AMB_T) return AMB_T; const tl = new THREE.TextureLoader(); AMB_T = {}; for (const k in AMB_V) { const t = tl.load(`sprites/amb_${k}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; AMB_T[k] = t; } return AMB_T; }
const FIG_TINT = new THREE.Color(1, 1, 1), WHITE_TINT = new THREE.Color(1, 1, 1);
function makeFigure(H = 1.76, withRefl = false) {
  let T0 = ambTex(), ASP = AMB_V; const g = new THREE.Group(), pivot = new THREE.Group(); g.add(pivot);
  const U = { uWalk: { value: 0 }, uPh: { value: 0 }, uH: { value: H }, uSide: { value: 0 }, uArm: { value: 1 } };
  // gait in a long gown: hips sway, shoulders counter-sway, the hem kicks forward with the stepping leg,
  // a soft rise on each step; the plane is gently rounded so the figure keeps volume as the camera moves
  const sway = (m) => { m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U); sh.vertexShader = 'uniform float uWalk, uPh, uH, uSide, uArm;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float hh = clamp(abs(position.y) / uH, 0., 1.), xx = position.x;
      float hem = smoothstep(.42, .0, hh), hip = exp(-pow((hh - .53) / .1, 2.)), sho = exp(-pow((hh - .8) / .07, 2.)), leg = smoothstep(.55, .1, hh);
      float st = sin(uPh), w = uWalk;
      float arm = smoothstep(.27, .36, abs(xx)) * smoothstep(.36, .46, hh) * smoothstep(.84, .76, hh) * (1. - uSide) * uArm;
      float pend = smoothstep(.8, .42, hh);                      // 0 at the shoulder, 1 at the hand
      transformed.x += (st * .022 * w * hip + st * .016 * w * leg) * (1. - arm) - st * .008 * w * sho;
      transformed.z += sign(xx) * st * .07 * w * hem * hem + (1. - 4. * xx * xx) * .05;
      transformed.z += -sign(xx) * st * .085 * w * arm * pend;   // front/back: arms swing toward/away from the camera
      float sarm = uSide * smoothstep(.4, .48, hh) * smoothstep(.72, .6, hh) * (1. - smoothstep(.0, .3, abs(xx)));
      transformed.x += -st * .05 * w * sarm * pend;              // side view: the near arm swings forward and back
      transformed.y += (abs(st) - .5) * .014 * w * (.4 + .6 * smoothstep(.0, .5, hh));`); }; return m; };
  const mk = (op) => sway(new THREE.MeshBasicMaterial({ map: T0.front, transparent: true, alphaTest: .04, depthWrite: false, toneMapped: false, opacity: op }));
  const mat = mk(1), mat2 = mk(0);
  const geo = new THREE.PlaneGeometry(1, H, 10, 40).translate(0, H / 2, 0);
  const m = new THREE.Mesh(geo, mat); m.renderOrder = 22; pivot.add(m);
  const m2 = new THREE.Mesh(geo, mat2); m2.renderOrder = 21; pivot.add(m2);
  const rmat = sway(new THREE.MeshBasicMaterial({ map: T0.front, alphaMap: reflFade, transparent: true, opacity: .2, depthWrite: false, toneMapped: false }));
  const refl = new THREE.Mesh(new THREE.PlaneGeometry(1, H, 10, 40).translate(0, -H / 2, 0), rmat); refl.geometry.scale(1, -1, 1); refl.renderOrder = 3; refl.visible = withRefl; pivot.add(refl);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .7).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: softShadow, transparent: true, depthWrite: false })); sh.position.y = .012; sh.renderOrder = 2; g.add(sh);
  const f = { g, pivot, m, m2, mat, mat2, rmat, refl, H, view: '', fade: 0, U, look: 'evening' };
  f.setView = (v) => { if (f.view === v) return; if (f.view) { mat2.map = mat.map; m2.scale.x = m.scale.x; f.fade = 1; mat2.needsUpdate = true; }
    f.view = v; U.uSide.value = v === 'sideL' || v === 'sideR' ? 1 : 0; mat.map = T0[v]; rmat.map = T0[v]; mat.needsUpdate = rmat.needsUpdate = true; const w = H * ASP[v]; m.scale.x = w; refl.scale.x = w; };
  f.tick = (dt) => { const tn = cur === 'city' || cur === 'estate' ? FIG_TINT : WHITE_TINT; mat.color.copy(tn); mat2.color.copy(tn); if (f.fade > 0) { f.fade = Math.max(0, f.fade - dt / .14); mat2.opacity = f.fade * f.fade; mat.opacity = 1 - f.fade * .2; } else { mat2.opacity = 0; mat.opacity = 1; } };
  f.setLook = (look) => { if (f.look === look) return; f.look = look; T0 = wardTex(look); ASP = look === 'evening' ? AMB_V : WARD[look]; U.uArm.value = look === 'evening' ? 1 : WARD[look].arm; const v = f.view; f.view = ''; mat2.map = mat.map; m2.scale.x = m.scale.x; mat2.needsUpdate = true; f.setView(v || 'front'); f.fade = 1; };
  f.setView('front'); return f;
}
function aimFigure(f, pos, face) {
  const c = camera.position, a = Math.atan2(c.x - pos.x, c.z - pos.z); f.pivot.rotation.y = a;
  let r = a - face; r = Math.atan2(Math.sin(r), Math.cos(r)); const ar = Math.abs(r);
  const m = .06, v = f.view; let nv = ar < PI * .27 ? 'front' : ar > PI * .73 ? 'back' : r > 0 ? 'sideL' : 'sideR';
  if (v && nv !== v) { const ok = (v === 'front' && ar < PI * .27 + m) || (v === 'back' && ar > PI * .73 - m) || ((v === 'sideL' || v === 'sideR') && ar > PI * .27 - m && ar < PI * .73 + m && (r > 0) === (v === 'sideL')); if (ok) nv = v; }
  f.setView(nv);
}
function spawnReal(x, z, face, name, role, sc) { if (name === 'AROMAKER 代言人') { name = 'Clara'; role = L('品牌接待大使', 'Brand host'); }
  const scn = sc || scene, kind = scn === scene ? 'city' : scn === (ML && ML.scene) ? 'mall' : scn === (LB && LB.scene) ? 'lobby' : 'city';
  const f = makeFigure(1.76, kind !== 'city'); f.g.position.set(x, 0, z); scn.add(f.g);
  const l = labelSprite(name, role, .48); l.position.set(x, 2.34, z); if (name === 'Clara') l.userData.role = ['品牌接待大使', 'Brand host']; scn.add(l); LABELS.push(l);
  const o = { pos: f.g.position, face, frame: -1, label: l, plain: true, real: true, fig: f, g: f.g, m: f.m, mat: f.mat, rmat: f.rmat, kind, t0: Math.random() * 6 }; REALS.push(o); return o;
}
function tintFigure(f, kind, t, t0, speed = 0, dt = .016) {
  const tint = SCENE_TINT[kind] || SCENE_TINT.city, k = kind === 'city' ? (1 - nightF * .42) * (S.wx === 'rain' ? .9 : 1) : .97;
  f.mat.color.setRGB(tint[0] * k, tint[1] * k, tint[2] * k); f.mat2.color.copy(f.mat.color); f.rmat.color.copy(f.mat.color);
  const walk = Math.min(1, speed / 1.4); f.U.uWalk.value = damp(f.U.uWalk.value, walk, 8, dt); f.U.uPh.value += dt * Math.max(3.2, speed * 4.4) * (f.U.uWalk.value > .02 ? 1 : 0); if (f.U.uWalk.value < .02) f.U.uPh.value = 0;
  f.m.scale.y = f.m2.scale.y = 1 + Math.sin(t * 1.5 + t0) * .003 * (1 - walk); f.m.rotation.z = f.m2.rotation.z = 0; f.m.position.y = f.m2.position.y = 0; f.tick(dt);
}
function updateReals(t) {
  const dtR = Math.min(.05, t - (updateReals.lt || t)); updateReals.lt = t;
  for (const o of REALS) { if (!o.g.parent || o.g.parent !== sceneOf(cur)) continue;
    if (P3.ready) { const pl = player && player.p3 && S.view !== 'fp' ? player.p3.lk : ''; const p = actor(o, pl === 'business' ? 'clara_smart' : 'clara_business', o.g.parent); if (p) { o.fig.g.visible = false; turnToPlayer(o, p, dtR); p.update(dtR, 0); o.label.position.set(o.pos.x, 1.62, o.pos.z); continue; } }
    aimFigure(o.fig, o.pos, o.face); { const pl = player && player.fig && S.view !== 'fp' ? player.fig.look : ''; const want = pl === 'business' ? 'smart' : 'business'; if (o.fig.look !== want) o.fig.setLook(want); } tintFigure(o.fig, o.kind, t, o.t0, 0, dtR); o.label.position.set(o.pos.x, 2.12, o.pos.z); }
  // the player is the ambassador herself in third-person view
  if (player && S.view !== 'fp' && P3.ready) {
    // the player is Clara, a rigged 3D person: walk / run blend from the real ground speed
    if ((lookT -= dtR) <= 0 || !player.p3) { lookT = 1.5; const lk = pickLook(); const first = !player.p3; if (!player.p3 || player.p3.lk !== lk) { const p = actor(player, 'clara_' + lk, player.g); if (p) { p.lk = lk; if (!first && player.lookSet) toast(L('代言人換上了' + (lk === 'evening' ? '晚禮服' : WARD[lk].zh), 'She changes into her ' + (lk === 'evening' ? 'evening gown' : WARD[lk].en))); player.lookSet = true; } } }
    if (player.fig) player.fig.g.visible = false;
    const p = player.p3;
    if (p) {
      if (p.root.parent !== player.g) player.g.add(p.root);
      p.root.visible = !FLY; p.root.position.set(0, 0, 0); p.root.rotation.y = player.face - player.g.rotation.y;
      if (player.poseT > 0) { player.poseT -= dtR; if (!p.posed) { p.play('pose'); p.posed = true; } } else p.posed = false;
      const sp = Math.hypot(player.vel.x, player.vel.z); p.update(dtR, player.grounded ? sp : 0);
      // a trail of gold dust at her heels: the world answers every step
      if (player.grounded && sp > .6 && S.q !== 'low' && (player.dustT = (player.dustT || 0) - dtR) <= 0) { player.dustT = sp > 3 ? .09 : .18; const g = player.g.position; burst(new THREE.Vector3(g.x + (Math.random() - .5) * .3, g.y + .05, g.z + (Math.random() - .5) * .3), 0xe8c88a, sp > 3 ? 7 : 4, .28, .07); }
    }
  } else if (player && S.view !== 'fp') {
    if (player.p3) player.p3.root.visible = false;
    if (!player.fig) { player.fig = makeFigure(1.72, false); }
    if (player.fig.g.parent !== player.g) player.g.add(player.fig.g);
    player.fig.g.position.set(0, 0, 0); player.fig.g.visible = !FLY;
    const wp = player.g.position; player.fig.g.updateMatrixWorld();
    aimFigure(player.fig, wp, player.face); player.fig.pivot.rotation.y -= player.g.rotation.y;
    const sp = Math.hypot(player.vel.x, player.vel.z); tintFigure(player.fig, cur === 'city' ? 'city' : cur, t, 0, player.grounded ? sp : 0, dtR);
    if (player.poseT > 0) player.poseT -= dtR;
    if ((lookT -= dtR) <= 0) { lookT = 1.5; const lk = pickLook(); if (lk !== player.fig.look) { const first = !player.fig.lookSet; player.fig.setLook(lk); player.fig.lookSet = true; if (!first) toast(L('代言人換上了' + (lk === 'evening' ? '晚禮服' : WARD[lk].zh), 'She changes into her ' + (lk === 'evening' ? 'evening gown' : WARD[lk].en))); } }
    player.fig.refl.visible = cur === 'mall' || cur === 'lobby';
  } else { if (player && player.fig) player.fig.g.visible = false; if (player && player.p3) player.p3.root.visible = false; }
}
const OUTFIT = { evening: .331, business: .342, casual: .366, travel: .398, resort: .377, sporty: .344, smart: .33 };
const OUT_T = {};
// idle body language per look: weight shift, a hand that drifts, a head tilt; all slow and small, as people stand
const IDLE = { business: [.9, .012, .006, .02], resort: [.7, .018, .01, .03], smart: [.8, .01, .004, .015], casual: [1.1, .016, .012, .03], travel: [.6, .012, .008, .02], sporty: [1.3, .02, .014, .035], evening: [.75, .014, .006, .02] };
function spawnOutfit(look, x, z, face, name, role, sc) {
  if (!OUT_T[look]) { const t = new THREE.TextureLoader().load(`sprites/out_${look}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; OUT_T[look] = t; }
  const H = 1.72, w = H * OUTFIT[look], idl = IDLE[look] || IDLE.business, g = new THREE.Group(), pivot = new THREE.Group(); g.add(pivot);
  const U = { uT: { value: Math.random() * 20 }, uH: { value: H }, uA: { value: idl[1] }, uB: { value: idl[2] }, uC: { value: idl[3] } };
  const mat = new THREE.MeshBasicMaterial({ map: OUT_T[look], transparent: true, alphaTest: .04, depthWrite: false, toneMapped: false });
  mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U); sh.vertexShader = 'uniform float uT, uH, uA, uB, uC;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    float hh = clamp(position.y / uH, 0., 1.), xx = position.x;
    float hip = exp(-pow((hh - .52) / .14, 2.)), head = smoothstep(.82, .95, hh), hand = smoothstep(.3, .38, abs(xx)) * exp(-pow((hh - .5) / .09, 2.));
    float ws = sin(uT * .45) * .6 + sin(uT * .23) * .4;                       // slow weight shift from foot to foot
    transformed.x += ws * uA * hip * (1. - hand) + ws * uA * .4 * (1. - hip) * smoothstep(.6, .3, hh) * 0.;
    transformed.x += head * (sin(uT * .31) * uC * .5) * (hh - .82) * 4.;     // a gentle head tilt
    transformed.z += hand * sign(xx) * sin(uT * .5 + xx * 3.) * uB * 3.;       // a hand that drifts
    transformed.z += (1. - 4. * xx * xx) * .045;                              // a little volume
    transformed.y += sin(uT * 1.6) * .003 * smoothstep(.3, .8, hh);           // breathing`); };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H, 10, 40).translate(0, H / 2, 0), mat); m.renderOrder = 22; pivot.add(m);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, .62).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: softShadow, transparent: true, depthWrite: false })); sh.position.y = .012; sh.renderOrder = 2; g.add(sh);
  g.position.set(x, 0, z); const scn = sc || scene; scn.add(g);
  const l = labelSprite(name, role, .62); l.position.set(x, 2.08, z); scn.add(l); LABELS.push(l);
  const kind = scn === scene ? 'city' : scn === (ML && ML.scene) ? 'mall' : scn === (LB && LB.scene) ? 'lobby' : scn === (OF && OF.scene) ? 'office' : 'estate';
  const o = { pos: g.position, face, frame: -1, label: l, plain: true, real: true, outfit: look, g, pivot, m, mat, U, kind }; OUTFITS.push(o); return o;
}
const OUTFITS = [];
function turnToPlayer(o, p, dt) {
  p.root.position.set(o.pos.x, o.pos.y || 0, o.pos.z);
  let want = o.face || 0; if (player && player.g.parent === p.root.parent) { const dx = player.g.position.x - o.pos.x, dz = player.g.position.z - o.pos.z; if (dx * dx + dz * dz < 30) want = Math.atan2(dx, dz); }
  let d = want - p.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); p.root.rotation.y += d * Math.min(1, dt * 3);
  // a nod hello when the player walks up (once per approach)
  const near = want !== (o.face || 0); if (near && !o.greeted && Math.abs(d) < .5) { o.greeted = true; p.play('wave'); } if (!near) o.greeted = false;
}
function updateOutfits(dt) {
  for (const o of OUTFITS) { if (!o.g.parent || o.g.parent !== sceneOf(cur)) continue;
    if (P3.ready) { const p = actor(o, OUT2LOOK[o.outfit] || 'w_navy', o.g.parent); if (p) { o.g.visible = false; o.label.position.y = 1.6; turnToPlayer(o, p, dt); p.update(dt, 0); continue; } } const c = camera.position; o.pivot.rotation.y = Math.atan2(c.x - o.pos.x, c.z - o.pos.z); o.U.uT.value += dt;
    const tint = SCENE_TINT[o.kind] || SCENE_TINT.city, k = o.kind === 'city' || o.kind === 'estate' ? (1 - nightF * .42) * (S.wx === 'rain' ? .9 : 1) : .97; o.mat.color.setRGB(tint[0] * k, tint[1] * k, tint[2] * k); }
}
function spawnSpecial(variant, x, z, face, name, role, cr, sc) {
  if (/^O_/.test(variant)) return spawnOutfit(variant.slice(2), x, z, face, name, role, sc);
  const c = (cr || crowd).add(variant, x, z); c.face = face; c.plain = true;
  const l = labelSprite(name, role, .62); l.position.set(x, 2.05, z); (sc || scene).add(l); c.label = l; LABELS.push(l); return c;
}

/* ---------------- orbs ---------------- */
const ORB_POS = [[-12, 1.2, 80], [10, 1.2, 62], [-19, 1.2, 30], [chanX(33), 1.4, 33], [17, 1.2, 24], [-8, 1.2, 4], [12, 1.2, -24], [chanX(-14), 1.4, -14], [0, 1.2, -39], [-16, 1.2, -38], [-20, 1.2, -30], [20, 1.2, 92]];
{ const a = W.ringAng !== undefined ? 0 : 0; }
const orbs = [];
const orbCoreM = new THREE.MeshStandardMaterial({ color: 0xfff2cf, emissive: 0xf3c56b, emissiveIntensity: 2.6, roughness: .2 });
const orbWireM = new THREE.MeshStandardMaterial({ color: 0xd8b26a, metalness: 1, roughness: .25, wireframe: true });
function buildOrbs() {
  
  const beamTex = T.tex(T.canvas(8, 128, (c, w, h) => { const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(.35, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }), { srgb: false });
  ORB_POS.forEach((p, i) => {
    const g = new THREE.Group(); g.position.set(...p);
    const nc = new THREE.Color(NOTES[ORB_NOTE[i]][3]); const cm = orbCoreM.clone(); cm.emissive = nc.clone().lerp(new THREE.Color(0xffffff), .15);
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(.22, 3), cm); g.add(core);
    const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(.42, 0), orbWireM); g.add(wire);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: nc, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .9 })); glow.scale.setScalar(2.2); g.add(glow);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.42, .5, 3.4, 24, 1, true), new THREE.MeshBasicMaterial({ color: nc, map: beamTex, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.y = .9; g.add(beam);
    g.visible = !ST.orbs[i]; scene.add(g); orbs.push({ g, wire, base: p[1], i });
  });
}
const fx = new FX(S.q === 'low');
const bursts = [];
function burst(pos, col = 0xffd58a, n = 50, spd = 1, size = .16) {
  const g = new THREE.BufferGeometry(), arr = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) { arr.set([pos.x, pos.y, pos.z], i * 3); const v = new THREE.Vector3(Math.random() - .5, Math.random() * .9 + .2, Math.random() - .5).normalize().multiplyScalar((2 + Math.random() * 3) * spd); vel.push(v); }
  g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  if (!window.__dot) { const c = document.createElement('canvas'); c.width = c.height = 64; const g2 = c.getContext('2d'); const r = g2.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.4, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g2.fillStyle = r; g2.fillRect(0, 0, 64, 64); window.__dot = new THREE.CanvasTexture(c); }
  const m = new THREE.PointsMaterial({ color: col, size, map: window.__dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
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
  o.g.visible = false; ST.orbs[o.i] = 1; (ST.orbOrder = ST.orbOrder || []).includes(o.i) || ST.orbOrder.push(o.i); const nt = NOTES[ORB_NOTE[o.i]]; burst(o.g.position, new THREE.Color(nt[3]).getHex(), 50); snd('chime'); noteCard(nt); dropToBottle(o.g.position, nt[3]);
  const n = ST.orbs.reduce((a, b) => a + b, 0); $('orbN').textContent = n;
  $('orbs').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }], { duration: 400 });
  renderQuests(); save(); dayEv('orb');
}

/* ---------------- pigeons ---------------- */
const pigeons = [];
function buildPigeons() {
  // feral rock dove: blue-grey body, darker head, iridescent green-violet neck, two black wing bars, dark tail band, coral feet
  const bodyM = new THREE.MeshStandardMaterial({ color: 0x8e96a2, roughness: .85 }), headM = new THREE.MeshStandardMaterial({ color: 0x66707c, roughness: .7 });
  const neckM = new THREE.MeshStandardMaterial({ color: 0x4f7a68, roughness: .3, metalness: .45, emissive: 0x2a1a3a, emissiveIntensity: .25 });
  const darkM = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: .7 }), footM = new THREE.MeshStandardMaterial({ color: 0xc8706a, roughness: .6 });
  const wingT = new THREE.CanvasTexture(T.canvas(128, 64, (g) => { g.fillStyle = '#9aa2ae'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#7a828e'; g.fillRect(84, 0, 44, 64); g.fillStyle = '#26292e'; for (const x of [40, 58]) g.fillRect(x, 6, 7, 56); g.fillStyle = '#3a3e45'; g.fillRect(110, 0, 18, 64); })); wingT.colorSpace = THREE.SRGBColorSpace;
  const wingM = new THREE.MeshStandardMaterial({ map: wingT, roughness: .85, side: THREE.DoubleSide });
  const bodyG = new THREE.LatheGeometry([[0, -.15], [.045, -.13], [.085, -.07], [.1, 0], [.092, .06], [.07, .1], [.035, .13], [0, .14]].map(([r, y]) => new THREE.Vector2(r, y)), 12).rotateX(PI / 2).scale(1, .92, 1);
  const neckG = new THREE.SphereGeometry(.055, 10, 8).scale(1, 1.15, 1), headG = new THREE.SphereGeometry(.043, 10, 8);
  const beakG = new THREE.ConeGeometry(.011, .035, 6).rotateX(PI / 2);
  const tailG = new THREE.BoxGeometry(.085, .012, .11).translate(0, 0, -.055), bandG = new THREE.BoxGeometry(.088, .014, .025).translate(0, 0, -.1);
  const legG = new THREE.CylinderGeometry(.007, .007, .06, 5);
  const ws = new THREE.Shape(); ws.moveTo(0, -.05); ws.lineTo(.12, -.06); ws.quadraticCurveTo(.27, -.05, .3, .01); ws.lineTo(.2, .045); ws.lineTo(0, .055); ws.lineTo(0, -.05);
  const wingG = new THREE.ShapeGeometry(ws, 6).rotateX(-PI / 2);
  { const uv = wingG.attributes.uv, pa = wingG.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, pa.getX(i) / .3, pa.getZ(i) / .11 + .5); }
  const flocks = [[-10, 40], [9, 8], [-6, 74], [-8, -24]];
  for (const [fx, fz] of flocks) for (let i = 0; i < 8; i++) {
    const g = new THREE.Group(); const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
    add(bodyG, bodyM, 0, .05, 0); add(neckG, neckM, 0, .1, .1);
    const h = new THREE.Group(); h.position.set(0, .15, .13); g.add(h);
    const hd = new THREE.Mesh(headG, headM); hd.castShadow = true; h.add(hd); const bk = new THREE.Mesh(beakG, darkM); bk.position.set(0, -.008, .048); h.add(bk);
    const tl = new THREE.Group(); tl.position.set(0, .06, -.13); tl.rotation.x = -.15; g.add(tl); tl.add(new THREE.Mesh(tailG, bodyM), new THREE.Mesh(bandG, darkM));
    for (const x of [-.03, .03]) add(legG, footM, x, -.01, .01);
    const wl = new THREE.Group(), wr = new THREE.Group(); wl.position.set(.05, .09, .04); wr.position.set(-.05, .09, .04); wl.add(new THREE.Mesh(wingG, wingM)); const wrm = new THREE.Mesh(wingG, wingM); wrm.scale.x = -1; wr.add(wrm); g.add(wl, wr);
    g.position.set(fx + (Math.random() - .5) * 5, .04, fz + (Math.random() - .5) * 5); g.rotation.y = Math.random() * 6; g.scale.setScalar(.95 + Math.random() * .15);
    scene.add(g); pigeons.push({ g, h, wl, wr, st: 'ground', t: Math.random() * 5, v: new THREE.Vector3(), home: [fx, fz], fold: 1 });
  }
}
// wings: fold = 1 tucked along the back, 0 spread; flap around the body axis
function pigeonWings(b, flap) { b.wl.rotation.set(0, 1.5 * b.fold, flap * (1 - b.fold) + .08 * b.fold); b.wr.rotation.set(0, -1.5 * b.fold, -flap * (1 - b.fold) - .08 * b.fold); }
function updatePigeons(t, dt) {
  const pp = player && cur === 'city' ? player.g.position : null;
  for (const b of pigeons) {
    const g = b.g; b.t += dt;
    if (b.st === 'ground') {
      b.fold = Math.min(1, b.fold + dt * 4); const pk = Math.max(0, Math.sin(b.t * 5 + g.id)); b.h.position.y = .15 - pk * .09; b.h.position.z = .13 + pk * .03; b.h.rotation.x = pk * .9; pigeonWings(b, 0);
      if (Math.sin(b.t * .7 + g.id) > .97) { g.rotation.y += dt * 2; g.translateZ(dt * .4); }
      if (pp && pp.distanceTo(g.position) < (Math.hypot(player.vel.x, player.vel.z) > 3 ? 5 : 3)) { b.st = 'fly'; b.t = 0; const a = Math.atan2(g.position.x - pp.x, g.position.z - pp.z) + (Math.random() - .5); b.v.set(Math.sin(a) * 6, 4 + Math.random() * 2, Math.cos(a) * 6); if (Math.random() < .3) snd('flap'); }
    } else {
      b.fold = Math.max(0, b.fold - dt * 6); const flap = Math.sin(b.t * (b.st === 'land' && b.t > 1.6 ? 14 : 26)) * .95; pigeonWings(b, flap); b.h.rotation.x = 0; b.h.position.y = .15;
      if (b.st === 'fly') { b.v.y -= dt * .6; g.position.addScaledVector(b.v, dt); g.rotation.y = Math.atan2(b.v.x, b.v.z); if (b.t > 2.6 + Math.random()) { b.st = 'land'; const [hx, hz] = b.home; b.land = new THREE.Vector3(hx + (Math.random() - .5) * 8, .04, hz + (Math.random() - .5) * 8); } }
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
  // real sun over London for today's date (low and golden in December, dark by half past four; long June evenings); the signature twilight keeps its painted arc
  let el, az;
  if (S.tsrc === 'concept') { el = Math.sin((h - 7.6) / 12 * PI) * 58; az = 200 + (h - 12) * 11; }
  else { const now = new Date(), doy = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 864e5), dec = -23.44 * Math.cos(2 * PI / 365 * (doy + 10)) * PI / 180, lat = 51.5 * PI / 180;
    const bst = (() => { try { return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', timeZoneName: 'short' }).format(now).includes('BST'); } catch (e) { return false; } })();
    const H = (h - (bst ? 1 : 0) - 12) * 15 * PI / 180, se = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
    el = Math.asin(se) * 180 / PI; az = 180 + Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat)) * 180 / PI; }
  sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - el), THREE.MathUtils.degToRad(az));
  const day = S.tsrc === 'concept' ? smooth(-2, 14, el) : smooth(-3, 9, el), dusk = clamp(1 - Math.abs(el - 5) / 14, 0, 1), tw = clamp(1 - Math.abs(el + 4.5) / 8, 0, 1), night = 1 - smooth(-3, 6, el);
  { // people take the light of the street: warm under lamps at night, golden at dusk, cooler and softer in rain
    const wxk = S.wx === 'rain' ? 1 : S.wx === 'cloud' ? .5 : 0; FIG_TINT.setRGB(.8 + .2 * day, .74 + .26 * day, .68 + .32 * day); FIG_TINT.r += dusk * .04 * (1 - night); FIG_TINT.b -= dusk * .05 * (1 - night);
    FIG_TINT.multiply(new THREE.Color(1 - .1 * wxk, 1 - .07 * wxk, 1 - .02 * wxk)); }
  nightF = night;
  const wx = S.wx === 'rain' ? 1 : S.wx === 'cloud' ? .6 : 0;
  { // sky palette: day -> golden -> lavender twilight -> night
    const P = (z, m, hz) => [C(z), C(m), C(hz)];
    const BR = S.tsrc === 'concept'; const D = P(0x557fb6, 0x9ab4d2, 0xdce5ec), G = BR ? P(0x4a5ea6, 0x9a8fc8, 0xf2c39a) : P(0x46689e, 0x93a8c0, 0xf1c897), TW = BR ? P(0x495da4, 0x8985cc, 0xb39dd6) : P(0x26365e, 0x5a6690, 0xd9a183), N = P(0x050818, 0x0e1534, 0x1a2046), R = P(0x5a6470, 0x7a8490, 0x9aa2aa);
    const u = skyMat.uniforms; const mix = (k) => { const c = D[k].clone().lerp(G[k], smooth(14, 4, el)).lerp(TW[k], smooth(2, -3, el)).lerp(N[k], smooth(-9, -15, el)); return c.lerp(R[k], wx * (1 - night * .6)); };
    u.uZen.value.copy(mix(0)); u.uMid.value.copy(mix(1)); u.uHor.value.copy(mix(2)); u.uSun.value.copy(sunDir); u.uSunCol.value.setRGB(1, .93, .8).multiplyScalar(day * (1 - wx) * .6); u.uBrand.value = S.tsrc === 'concept' ? 1 : 0;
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
  scene.fog.color.copy(fc); overcast.material.color.copy(fc); overcast.material.opacity = wx * .86; overcast.visible = wx > 0; scene.fog.near = S.wx === 'rain' ? 40 : S.wx === 'cloud' ? 160 : 220; scene.fog.far = S.wx === 'rain' ? 1100 : S.wx === 'cloud' ? 2600 : 5200; // London visibility: kilometres on a clear day, a grey veil in rain
  renderer.toneMappingExposure = cur === 'office' ? .72 : cur === 'mall' ? .74 : cur === 'lobby' ? .72 : cur === 'estate' ? .78 : .76 + .14 * day * (1 - dusk) + night * .33 + wx * .12;
  if (crowd) { crowd.level = .98 * (1 - wx * .12); ocrowd.level = 1; }
  starM.opacity = 0; moon.visible = false;
  if (W.backdropU) { W.backdropU.uDay.value = clamp(day * (1 - dusk * .8), 0, 1) * (S.tsrc === 'concept' ? 0 : 1); W.backdropU.uNight.value = clamp(smooth(-4, -14, el), 0, 1) * .85 * (S.tsrc === 'concept' ? 0 : 1); W.backdropU.uWet.value = wx; }
  for (const n of W.night) n.mat.emissiveIntensity = (n.mat.userData.d0 ??= n.mat.emissiveIntensity) * (1 - night) + n.k * night;
  for (const l of nightLights) l.intensity = night * 30;
  if (W.poolMat) W.poolMat.opacity = .12 + .5 * night * (1 - wx * .3);
  const wet = S.wx === 'rain'; for (const m of W.wet) { m.roughness = wet ? .08 : (m.userData.dry ?? .22); m.envMapIntensity = wet ? 1.4 : (m.userData.dry ? .45 : .75); }
  rain.visible = wet; $('wx').textContent = LIVE.label && S.wxMode === 'live' ? `${LIVE.label}${LIVE.temp != null ? ` ${Math.round(LIVE.temp)}°` : ''}` : { clear: L('晴', 'Clear'), cloud: L('陰', 'Cloudy'), rain: L('雨', 'Rain') }[S.wx];
  const key = Math.round(h * 6) + S.wx;
  if (key !== lastEnvKey) { lastEnvKey = key; const old = envRT; envRT = pmrem.fromScene(envScene, 0, 1, 8000); scene.environment = envRT.texture; scene.environmentIntensity = .35 + .4 * day + .3 * tw; if (old) old.dispose(); }
  if (OF.viewM) { OF.viewM.map = night > .5 ? OF.nightP : OF.dayP; OF.viewM.color.setScalar(.45 + .55 * Math.max(day, night)); OF.sun.intensity = 1.1 * day + .1; }
  // clock face
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
  if (mm !== lastMin) { lastMin = mm; if (W.clockTex) { W.clockTex.image = T.clockFace(hh, mm); W.clockTex.needsUpdate = true; } $('clockT').textContent = clockChip(); if (mm === 0 && hh !== lastBell && inGame && cur === 'city') { lastBell = hh; bell(Math.min(4, hh % 12 || 12)); } }
}
let lastMin = -1, lastBell = -1;
const TMODES = [[19.95, '暮光']];
function tmodeLabel() { const m = TMODES.find(x => x[0] === S.tmode) || TMODES[0]; $('timeLbl').textContent = m[1]; }
$('bTime').onclick = () => { const order = ['local', 'london', 'concept'], nx = order[(order.indexOf(S.tsrc) + 1) % 3]; S.tsrc = nx; save(); syncSet(); S.t = realHour(); applyTime(S.t); fetchWeather(true); toast({ local: L('場景跟著你的當地時間與天氣', 'Scene follows your local time and weather'), london: L('場景跟著倫敦即時時間與天氣', 'Scene follows live London time and weather'), concept: L('場景固定為品牌暮光', 'Scene set to signature twilight') }[nx]); return; const i = TMODES.findIndex(x => x[0] === S.tmode); const n = TMODES[(i + 1) % TMODES.length]; S.tmode = n[0]; if (n[0] !== 'auto') S.t = n[0]; tmodeLabel(); applyTime(S.t); save(); toast(`時段：${n[1]}`); };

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

/* ---------------- scent requests: Londoners who are looking for a note ----------------
   Three passers-by a day carry a gold mark. Walk up: each tells you who the scent is for and which
   note they are hunting. Bring that note (collect its brand mark) and they thank you: +30 XP each. */
const REQ_NAMES = ['Oliver', 'Amelia', 'Harry', 'Isla', 'George', 'Freya', 'Arthur', 'Poppy', 'Theo', 'Imogen'];
const REQ_STORY = [
  [(n) => `我想送媽媽一款帶${n}的香氣，她剛搬來倫敦，想讓她有家的感覺。`, (n) => `I want a scent with ${n} for my mum. She has just moved to London and I want it to feel like home.`],
  [(n) => `下週是我們的週年紀念，她說過最喜歡${n}的味道。`, (n) => `It's our anniversary next week, and ${n} is the note she always says she loves.`],
  [(n) => `明天有一場很重要的面試，聽說${n}會讓人更有自信。`, (n) => `I have a big interview tomorrow. Someone told me ${n} makes you feel more confident.`],
  [(n) => `想把巴黎旅行的回憶裝進瓶子裡，那裡到處都是${n}的氣味。`, (n) => `I want to bottle my trip to Paris. ${n} was in the air everywhere.`],
  [(n) => `我在找一個安靜下來的味道，朋友推薦${n}。`, (n) => `I'm looking for something calming. A friend recommended ${n}.`],
];
let REQS = [];
let reqTex = null;
function reqIcon() {
  if (!reqTex) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 10, 64, 64, 60); gr.addColorStop(0, '#fff3cf'); gr.addColorStop(.5, '#d9b46a'); gr.addColorStop(1, 'rgba(201,164,92,0)'); g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.fillStyle = '#2a1d0c'; g.font = 'bold 64px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('✦', 64, 68); reqTex = new THREE.CanvasTexture(c); reqTex.colorSpace = THREE.SRGBColorSpace; }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: reqTex, transparent: true, depthWrite: false, toneMapped: false })); sp.scale.setScalar(.42); sp.renderOrder = 30; return sp;
}
const ownedNotes = () => new Set(ST.orbs.map((v, i) => (v ? ORB_NOTE[i] : -1)).filter((v) => v >= 0));
function setupRequests() {
  const day = dayKey(); ST.req = ST.req && ST.req.d === day ? ST.req : { d: day, done: [] };
  for (const r of REQS) r.icon.removeFromParent();
  REQS = [];
  let seed = 0; for (const ch of day) seed = (seed * 31 + ch.charCodeAt(0)) % 9973;
  const pool = npcs.filter((c) => c.active); const notes = ORB_NOTE.slice();
  for (let k = 0; k < 3 && pool.length; k++) {
    const c = pool.splice((seed + k * 7) % pool.length, 1)[0];
    const r = { c, k, name: REQ_NAMES[(seed + k * 3) % REQ_NAMES.length], story: REQ_STORY[(seed + k) % REQ_STORY.length], note: notes[(seed + k * 5) % notes.length], icon: reqIcon() };
    scene.add(r.icon); REQS.push(r);
    addInter({ scene: 'city', r: 2.6, pos: () => c.pos, ok: () => c.visible && !ST.req.done.includes(r.k) && REQS.includes(r), label: () => L(`香氛委託 · ${r.name}`, `Scent request · ${r.name}`), act: () => talkRequest(r) });
  }
}
setTimeout(() => { try { if (inGame && REQS.some((r) => !ST.req.done.includes(r.k))) toast(L('✦ 今天有 3 位倫敦人在找香氣，走近頭上有金色印記的人', '✦ Three Londoners are looking for a scent today: walk up to anyone with a gold mark')); } catch (e) { } }, 45000);
function talkRequest(r) {
  const c = r.c, nt = NOTES[r.note], nm = L(nt[0], nt[1]);
  if (player) c.plan.unshift({ k: 'wait', t: 9, face: Math.atan2(player.g.position.x - c.pos.x, player.g.position.z - c.pos.z) });
  const p = PPL.city && PPL.city.active.get(c);
  if (ownedNotes().has(r.note)) {
    ST.req.done.push(r.k); ST.reqXp = (ST.reqXp || 0) + 30; save(); renderRank(); snd('fanfare'); burst(c.pos.clone().setY(1.2), new THREE.Color(nt[3]).getHex(), 60); if (p) p.play('hop');
    r.icon.visible = false;
    say(r.name, L('倫敦市民', 'Londoner'), [L(`這就是我在找的${nm}！謝謝你，${r.name} 欠你一次。`, `That's the ${nm} I was looking for! Thank you, I owe you one.`), L(`委託完成 +30 XP（今天 ${ST.req.done.length}/3）`, `Request complete, +30 XP (${ST.req.done.length}/3 today)`)]);
    renderQuests();
  } else {
    if (p) p.play('wave');
    say(r.name, L('倫敦市民', 'Londoner'), [L(r.story[0](nm), r.story[1](nm)), L(`如果你在街上找到「${nm}」的品牌印記，回來告訴我好嗎？`, `If you find the "${nm}" brand mark around the streets, come back and tell me?`)]);
  }
}
function updateRequests(t) {
  for (const r of REQS) { const c = r.c, on = cur === 'city' && c.visible && !c.hidden && !ST.req.done.includes(r.k); r.icon.visible = on; if (on) { const sc = (PPL.city && PPL.city.active.get(c)) ? 1.62 : 2.1; r.icon.position.set(c.pos.x, sc + Math.sin(t * 2.4 + r.k) * .06, c.pos.z); } }
}

/* ---------------- dialogue ---------------- */
let dlgOpen = false, dlgQ = [], dlgFull = '', dlgShown = 0, dlgCur = null;
function say(who, role, lines, choices) { const pk = NPC_PERSONA[who]; if (pk && !(choices || []).some(c => c && c.ai)) { choices = [...(choices && choices.length ? choices : [{ t: L('好的', 'OK'), pri: false }]), { t: L(`✦ 和 ${who.split(' ')[0]} 自由聊聊`, `✦ Chat with ${who.split(' ')[0]}`), pri: false, ai: 1, fn: () => openAsk(null, pk) }]; } if (isEN() && lines.some(x => CJK.test(x))) { const cached = lines.map(x => TR.cache[x.trim()]); if (cached.every(Boolean) || TR.off) lines = lines.map((x, i) => cached[i] || x); else { trList(lines).then((l2) => { if (dlgCur && dlgCur.who === who) say0(who, role, l2, choices); }); return say0(who, role, ['…'], choices); } } return say0(who, role, lines, choices); }
function say0(who, role, lines, choices) { dlgQ = lines.slice(); dlgCur = { who, role, choices }; dlgOpen = true; $('dlg').classList.remove('hide'); document.body.classList.add('talk'); $('dWho').innerHTML = ''; $('dWho').append(who, Object.assign(document.createElement('small'), { textContent: role })); nextLine(); }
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
  { n: '第一章', t: '倫敦初見', en: 'Arrival in London', d: '沿著紫藤大道逛精品街，收集散落街區的品牌印記。', steps: [
    { t: () => `收集品牌印記 ${tc(0)}/4`, done: () => tc(0) >= 4, tg: () => nearestOrb(0) },
    { t: () => '與禮賓 Eleanor 交談', done: () => ST.talked, tg: () => ({ sc: 'city', p: W.spots.flagship.clone().add(new THREE.Vector3(2, 0, 1.5)) }) },
    { t: () => '在水道玻璃橋上拍照留念', done: () => ST.sky, tg: () => ({ sc: 'city', p: W.spots.bridgePhoto }) }] },
  { n: '第二章', t: '品牌之心', en: 'Heart of the Maison', d: '走進 A 塔，看見 AROMAKER 的 AI 團隊如何運作。', steps: [
    { t: () => `收集品牌印記 ${tc(1) + 4}/8`, done: () => tc(1) >= 4, tg: () => nearestOrb(1) },
    { t: () => '在總部大廳登記訪客證', done: () => ST.pass, tg: () => ({ sc: 'lobby', p: LB.spots.reception }) },
    { t: () => '搭電梯參觀 8F AI 總部', done: () => ST.office, tg: () => ({ sc: 'office', p: OF.spots.hub || OF.spots.reception }) }] },
  { n: '第三章', t: '會員之夜', en: "Members' Night", d: '走進泰晤士河畔購物中心，在會員禮遇中心認識 AROMAKER 會員的專屬權益。', steps: [
    { t: () => `收集品牌印記 ${tc(2) + 8}/12`, done: () => tc(2) >= 4, tg: () => nearestOrb(2) },
    { t: () => '走進 AROMAKER LONDON 購物中心', done: () => ST.mall, tg: () => ({ sc: 'mall', p: ML.spawn }) },
    { t: () => '到會員禮遇中心領取迎賓禮', done: () => !!ST.gift, tg: () => ({ sc: 'mall', p: KIOSK.mall || ML.spawn }) }] },
];
const SIDE = [{ t: () => '支線 · 到香料莊園收成第一畦黑醋栗', done: () => !!(ST.farm && ST.farm.harvests), tg: () => ({ sc: 'estate', p: ES.plots && ES.plots[0] ? new THREE.Vector3(ES.plots[0].x + 1.6, 0, ES.plots[0].z) : null }) }, { t: () => '支線 · 在蒸餾穀倉做出第一份莊園香精', done: () => !!(ST.farm && (ST.farm.essences || []).length), tg: () => ({ sc: 'estate', p: ES.spots && ES.spots.still }) }, { t: () => '支線 · 在倫敦花店挑一束花', done: () => ST.bouquet, tg: () => ({ sc: 'city', p: W.spots.florist }) }, { t: () => '支線 · 在購物中心買下第一件單品', done: () => (ST.bags || 0) > 0, tg: () => ({ sc: 'mall', p: ML.spawn }) }];
function questList() { return CH.flatMap(c => c.steps).map(x => ({ t: x.t(), done: x.done(), tg: x.tg })); }
function chIndex() { const i = CH.findIndex(c => c.steps.some(x => !x.done())); return i < 0 ? CH.length : i; }
let curQ = null, curStep = null, curAway = false;
function curTarget() {
  if (!curStep || !inGame) return null; const T0 = curStep.tg(); if (!T0 || !T0.p) return null;
  curAway = T0.sc !== cur; if (!curAway) return T0.p;
  if (cur === 'city') return T0.sc === 'mall' ? W.spots.mallDoor : T0.sc === 'estate' ? ESTATE_STOP : W.spots.officeDoor;
  if (cur === 'lobby') return T0.sc === 'office' ? LB.spots.lift : LB.spots.exit;
  if (cur === 'office') return OF.spots.exit;
  if (cur === 'mall') return ML.spots.exit;
  if (cur === 'estate') return ES.spots.exit;
  return null;
}
function renderQuests() {
  const ci = chIndex(); const ch = CH[Math.min(ci, CH.length - 1)];
  curStep = ci < CH.length ? ch.steps.find(x => !x.done()) : SIDE.find(x => !x.done()) || null; curQ = curStep;
  const done = ch.steps.filter(x => x.done()).length, total = CH.reduce((a, c) => a + c.steps.length, 0), all = CH.reduce((a, c) => a + c.steps.filter(x => x.done()).length, 0);
  const q = $('quest'); q.innerHTML = '';
  const h = document.createElement('div'); h.className = 'qh'; h.innerHTML = `<span class="qc"></span><b></b><em></em>`; h.children[0].textContent = ci < CH.length ? `${L(ch.n, ['Chapter I', 'Chapter II', 'Chapter III'][ci] || ch.n)} · ${done}/${ch.steps.length}` : L('旅程完成', 'Journey complete'); h.children[1].textContent = ci < CH.length ? ch.t : 'AROMAKER 調香師'; h.children[2].textContent = ci < CH.length ? ch.en : 'Maître Parfumeur';
  const bar = document.createElement('div'); bar.className = 'qbar'; bar.innerHTML = `<i style="width:${Math.round(all / total * 100)}%"></i>`;
  const ul = document.createElement('ul'); ul.id = 'qList';
  const list = ci < CH.length ? ch.steps : SIDE;
  list.forEach(x => { const li = document.createElement('li'); if (x.done()) li.className = 'done'; else if (x === curStep) li.className = 'cur'; const i = document.createElement('i'); const sp = document.createElement('span'); sp.textContent = x.t(); li.append(i, sp); if (x === curStep) { const d = document.createElement('small'); d.id = 'qDist'; li.append(d); } ul.append(li); });
  q.append(h, bar, ul); q.onclick = () => q.classList.toggle('open');
  $('orbN').textContent = ST.orbs.reduce((a, b) => a + b, 0); renderNotes(); renderRank();
  if (inGame && ST.ch === undefined) { ST.ch = ci; save(); chQ.push(['start', Math.min(ci, CH.length - 1)]); setTimeout(pumpChapter, 3000); }
  if (inGame && ci > (ST.ch || 0)) { const prev = ST.ch || 0; ST.ch = ci; save(); queueChapter(prev, ci); }
}
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
// the bottle fills in the order you found each note, so every visitor's bottle looks different
function renderBottle(extra = 0) {
  const g = $('bLiq'); if (!g) return; const order = (ST.orbOrder || []).filter((i) => ST.orbs[i]);
  ST.orbs.forEach((v, i) => { if (v && !order.includes(i)) order.push(i); });
  const top = 11.5, bot = 28.3, step = (bot - top) / 12; let y = bot, html = '';
  order.forEach((oi, k) => { const c = NOTES[ORB_NOTE[oi]][3]; y -= step; html += `<rect x="0" y="${y.toFixed(2)}" width="22" height="${(step + .4).toFixed(2)}" fill="${c}" opacity=".92"/>`; });
  if (order.length) html += `<rect x="0" y="${(y - .5).toFixed(2)}" width="22" height=".9" fill="rgba(255,255,255,.55)"/>`;
  g.innerHTML = html;
}
// a drop of the note's colour flies from where you found it into your bottle
function dropToBottle(worldPos, color) {
  const b = $('bottle'); if (!b || RM) { renderBottle(); return; }
  const v = worldPos.clone().project(camera), sx = (v.x * .5 + .5) * innerWidth, sy = (-v.y * .5 + .5) * innerHeight, r = b.getBoundingClientRect(), tx = r.left + r.width / 2, ty = r.top + r.height * .6;
  const d = document.createElement('div'); d.className = 'drop'; d.style.background = color; document.body.append(d);
  const mx = (sx + tx) / 2 + (sx > tx ? 60 : -60), my = Math.min(sy, ty) - 90;
  const k = [0, .25, .5, .75, 1].map((f) => { const u = 1 - f, x = u * u * sx + 2 * u * f * mx + f * f * tx, y = u * u * sy + 2 * u * f * my + f * f * ty; return { transform: `translate(${x}px,${y}px) rotate(-45deg) scale(${1.4 - f * .8})`, opacity: f > .92 ? 0 : 1 }; });
  d.animate(k, { duration: 820, easing: 'cubic-bezier(.45,0,.2,1)' }).onfinish = () => { d.remove(); renderBottle(); b.classList.remove('wob'); void b.getBoundingClientRect(); b.classList.add('wob'); snd('drip'); try { navigator.vibrate && navigator.vibrate([12, 40, 18]); } catch (e) { } };
}
// a scent nearby: the closest brand mark you have not found, within 45 m, pointed at from the screen edge
const SEEK_V = new THREE.Vector3(); let seekF = 0;
function updateSeek() {
  const el = $('seek'); if (!el) return; if ((seekF++ & 3) !== 0) return;
  if (!(inGame && cur === 'city' && player && !ride && !cutscene && S.view !== 'fp')) { el.classList.remove('on'); return; }
  const pp = player.g.position; let best = null, bd = 45;
  // prefer one you can already see, so the pointer agrees with what is on screen
  let bs = 1e9; for (const o of orbs) { if (!o.g.visible || ST.orbs[o.i]) continue; const d = Math.hypot(pp.x - o.g.position.x, pp.z - o.g.position.z); if (d > 45) continue; SEEK_V.copy(o.g.position).project(camera); const vis = SEEK_V.z < 1 && Math.abs(SEEK_V.x) < .9 && Math.abs(SEEK_V.y) < .8; const sc = d * (vis ? .55 : 1); if (sc < bs) { bs = sc; bd = d; best = o; } }
  if (!best || bd < 3.2) { el.classList.remove('on'); return; }
  SEEK_V.copy(best.g.position); SEEK_V.y += .6; SEEK_V.project(camera);
  const W = innerWidth, H = innerHeight, mT = TOUCH ? 150 : 110, mB = TOUCH ? 210 : 90, mX = 34;
  let x = (SEEK_V.x * .5 + .5) * W, y = (-SEEK_V.y * .5 + .5) * H; const behind = SEEK_V.z > 1;
  const inside = !behind && x > mX && x < W - mX && y > mT && y < H - mB;
  const cx = W / 2, cy = (mT + H - mB) / 2; let dx = x - cx, dy = y - cy; if (behind) { dx = -dx; dy = -dy; if (Math.abs(dy) < 1) dy = 1; }
  if (!inside) { const sx = (W / 2 - mX) / Math.max(1e-3, Math.abs(dx)), sy = ((H - mT - mB) / 2) / Math.max(1e-3, Math.abs(dy)), k = Math.min(sx, sy); x = cx + dx * k; y = cy + dy * k; }
  const ang = inside ? 180 : Math.atan2(dy, dx) * 180 / PI + 90;
  el.style.left = x + 'px'; el.style.top = (inside ? y - 34 : y) + 'px'; el.querySelector('svg').style.transform = `rotate(${ang}deg)`;
  el.style.setProperty('--sk', NOTES[ORB_NOTE[best.i]][3]); el.querySelector('b').textContent = `${Math.round(bd)} m`;
  el.classList.add('on'); el.classList.toggle('near', bd < 12);
}
function renderNotes() { renderBottle(); const el = $('orbDots'); if (!el) return; el.innerHTML = ''; NOTES.forEach((n, i) => { const d = document.createElement('i'); if (hasNote(i)) d.style.background = n[3]; el.append(d); }); }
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
  if (k === 'done') setTimeout(offerSociety, 6500);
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
function openPerfumer() { trk('perfume_open');
  if (![0, 1, 2].every(t => tc(t) > 0)) { const miss = [0, 1, 2].filter(t => !tc(t)).map(t => TIER[t]).join('、'); say('Olivier', '首席調香師', ['歡迎來到 AROMAKER 調香吧。調一瓶香水需要前調、中調、基調各一種精華。', `你還缺少：${miss}。城市裡的金色光柱會帶你找到它們。`], [{ t: '先去收集', pri: true }, { t: '直接選購香水', fn: () => openShop('flagship') }]); return; }
  pick = ST.perfume ? ST.perfume.notes.slice() : [0, 1, 2].map(t => NOTES.findIndex((n, i) => n[2] === t && hasNote(i)));
  const rows = $('pfRows'); rows.innerHTML = '';
  [0, 1, 2].forEach(t => { const r = document.createElement('div'); r.className = 'pfr'; const lb = document.createElement('label'); lb.innerHTML = `<b>${TIER[t]}</b><small>${TIER_EN[t]}</small>`; r.append(lb); const g = document.createElement('div'); g.className = 'chips';
    NOTES.forEach((n, i) => { if (n[2] !== t) return; const b = document.createElement('button'); const own = hasNote(i); b.className = 'chip' + (own ? '' : ' lock') + (pick[t] === i ? ' on' : ''); b.dataset.ni = i; b.innerHTML = `<i style="background:${own ? n[3] : '#3a4a46'}"></i><span>${own ? n[0] : '未收集'}</span>`; if (own) b.onclick = () => { pick[t] = i; snd('click'); openPerfumerRefresh(); }; g.append(b); });
    r.append(g); rows.append(r); });
  openPerfumerRefresh(); $('pf').classList.remove('hide'); $('pfRes').classList.add('hide'); $('pfMain').classList.remove('hide'); document.body.classList.add('talk');
}
function pfName(p) { return `${NOTES[p[1]][0]}・${NOTES[p[2]][0]}`; }
// formula certificate: a provenance record for every formula the player composes (not a financial asset)
function issueFormula(notes, name) {
  ST.formulas = ST.formulas || []; const same = ST.formulas.find(f => f.notes.join() === notes.join()); if (same) return same;
  const seq = (ST.certSeq = (ST.certSeq || 0) + 1), d = new Date();
  const origin = typeof estateOrigin === 'function' ? estateOrigin(notes) : '';
  const f = { notes, name, t: Date.now(), cert: `AMF-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}-${(ST.uid || memberCode().slice(6)).toString().slice(-4)}-${String(seq).padStart(3, '0')}`, by: ST.nick || (MEM.user && MEM.user.name) || '倫敦訪客', origin };
  const limit = memberActive() ? 99 : 1; ST.formulas.unshift(f); if (ST.formulas.length > limit) ST.formulas.length = limit; save(); return f;
}
function renderCert(f) { const el = $('pfCert'); if (!el || !f) return; el.innerHTML = '<b>配方證書</b> <span></span><br><small></small>'; el.querySelector('span').textContent = f.cert; el.querySelector('small').textContent = `創作者 ${f.by} · ${new Date(f.t).toLocaleDateString('zh-TW')}${f.origin ? ' · 莊園原料 ' + f.origin : ''}${memberActive() ? '' : ' · 訪客可保存 1 份配方'}`; }
function openPerfumerRefresh() {
  $('pfRows').querySelectorAll('.chip').forEach((b) => { const ni = +b.dataset.ni; b.classList.toggle('on', pick[NOTES[ni][2]] === ni); });
  $('pfBottle').innerHTML = bottleSVGn(pick, true); $('pfName').textContent = `「${pfName(pick)}」`; $('pfEn').textContent = `${NOTES[pick[0]][1]} · ${NOTES[pick[1]][1]} · ${NOTES[pick[2]][1]}`;
}
if ($('pfGo')) $('pfGo').onclick = () => {
  $('pfMain').classList.add('hide'); $('pfRes').classList.remove('hide'); $('pfResB').innerHTML = bottleSVGn(pick, true); $('pfResN').textContent = `「${pfName(pick)}」`; $('pfResE').textContent = `前調 ${NOTES[pick[0]][0]} · 中調 ${NOTES[pick[1]][0]} · 基調 ${NOTES[pick[2]][0]}`;
  const first = !ST.perfume; ST.perfume = issueFormula(pick.slice(), pfName(pick)); renderCert(ST.perfume); ST.bags = (ST.bags || 0) + 1; for (const k in player.hs) player.hs[k].bag = 0x0d2420; save(); snd('fanfare');
  for (let j = 0; j < 4; j++) setTimeout(() => burst(player.g.position.clone().add(new THREE.Vector3(0, 1.5, 0)), new THREE.Color(NOTES[pick[j % 3]][3]).getHex(), 60), j * 200);
  if (first) toast('任務完成：調製你的專屬香水'); dayEv('craft');
};
if ($('pfReal')) $('pfReal').onclick = () => { $('pf').classList.add('hide'); document.body.classList.remove('talk'); if (ST.perfume) makeReal(ST.perfume); };
if ($('pfClose')) $('pfClose').onclick = $('pfOk').onclick = () => { $('pf').classList.add('hide'); document.body.classList.remove('talk'); renderQuests(); };
function showEnding() {
  const p = ST.perfume; $('badge').innerHTML = `<div class="eb"><svg viewBox="0 0 46 60" width="46" height="60"><use href="#em"/></svg></div><div class="ek">THE LONDON MEMBER'S JOURNEY · 旅程完成</div><h2>AROMAKER 倫敦會員之旅</h2><p class="en">Welcome to the Maison</p><p class="et"></p><button class="cta gold" style="width:100%" id="bBadge">繼續漫步倫敦</button>`;
  $('badge').querySelector('.et').textContent = `三個篇章、十二枚品牌印記全部集齊。你已走過紫藤大道、總部大樓與河畔購物中心，也認識了 AROMAKER 會員的禮遇。${memberActive() ? '感謝你成為 AROMAKER 會員。' : '想把旅程延伸到真實的訂製服務，可以在會員禮遇中心查看會員方案。'}`;
  $('bBadge').onclick = () => $('badge').classList.add('hide'); $('badge').classList.remove('hide'); ST.badge = true; save(); snd('fanfare');
  if (player) for (let i = 0; i < 5; i++) setTimeout(() => burst(player.g.position.clone().add(new THREE.Vector3(0, 1.6, 0)), [0xffe2a0, 0xc9a6ea, 0xffffff][i % 3], 70), i * 220);
}
function showBadge() { showEnding(); }
/* ======== GAME SYSTEMS: growth (XP & rank), feedback, exploration (hidden bottles), sharing (photo mode) ======== */
const RANKS = [[0, '時尚新客', 'Newcomer'], [120, '風格玩家', 'Style Insider'], [320, '品味鑑賞家', 'Connoisseur'], [620, '時尚策展人', 'Curator'], [1000, 'AROMAKER Icon', 'Icon']];
const UNLOCK = { 1: ['wine', '酒紅造型'], 2: ['ivory', '象牙白造型'] };
const charNeed = { black: 0, wine: 1, ivory: 2 };
function xpNow() { const o = ST.orbs.reduce((a, b) => a + b, 0), st = CH.flatMap(c => c.steps).filter(x => x.done()).length, v = (ST.vault || []).filter(Boolean).length;
  return (ST.reelXp || 0) + o * 20 + st * 40 + v * 40 + Math.min(ST.photos || 0, 12) * 10 + Math.min(ST.bags || 0, 10) * 15 + (ST.perfume ? 100 : 0) + (ST.gift ? 100 : 0) + (ST.bouquet ? 20 : 0) + (ST.dailyXP || 0) + (ST.reqXp || 0) + ((ST.farm && ST.farm.xp) || 0); }
const rankOf = (x) => { let r = 0; RANKS.forEach((k, i) => { if (x >= k[0]) r = i; }); return r; };
let lastXp = null;
function renderRank() {
  const x = xpNow(), r = rankOf(x), nx = RANKS[r + 1], el = $('rank'); if (!el) return;
  el.querySelector('b').textContent = `Lv.${r + 1}`; el.querySelector('span').textContent = `${L(RANKS[r][1], RANKS[r][2])} · ${TIERS[tierIdx()][1]}`;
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
const PLACE = { city: '紫藤大道 · Wisteria Boulevard', lobby: 'A 塔 · 1F 大廳', office: 'AI 總部 · 8F', mall: '泰晤士河畔購物中心', cabin: 'A 塔電梯', estate: '科茲窩 · AROMAKER 香料莊園' };
function coach(t) { const el = $('coach'); if (!el) return; el.textContent = t; el.classList.add('on'); clearTimeout(coach.t); coach.t = setTimeout(() => el.classList.remove('on'), 6500); el.onclick = () => el.classList.remove('on'); }
function photoMode(on) { document.body.classList.toggle('photo', on); $('photo').classList.toggle('hide', !on); if (on) { $('phPlace').textContent = PLACE[cur] || 'AROMAKER LONDON'; closePanels(); snd('click'); } }
const SHOT = { blob: null };
async function shareShot() { trk('share');
  const b = SHOT.blob; if (!b) return; const f = new File([b], `AROMAKER-London-${Date.now()}.jpg`, { type: 'image/jpeg' });
  try { if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: 'AROMAKER LONDON', text: '我在 AROMAKER 倫敦世界拍的照片 · www.aromaker.com' }); dayEv('share'); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  saveShot();
}
function saveShot() { const b = SHOT.blob; if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `AROMAKER-London-${new Date().toISOString().slice(0, 10)}.jpg`; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); toast('照片已儲存'); }
function takePhoto() { trk('photo');
  try { renderNow(); const src = renderer.domElement, w = src.width, h = src.height, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(src, 0, 0);
    const k = Math.min(w, h) / 400, m = 16 * k; g.strokeStyle = 'rgba(241,223,180,.9)'; g.lineWidth = 2 * k; g.strokeRect(m, m, w - m * 2, h - m * 2);
    const gr = g.createLinearGradient(0, h - 120 * k, 0, h); gr.addColorStop(0, 'rgba(8,20,18,0)'); gr.addColorStop(1, 'rgba(8,20,18,.75)'); g.fillStyle = gr; g.fillRect(0, h - 120 * k, w, 120 * k);
    T.drawEmblem(g, w / 2 - 10 * k, h - 96 * k, 30 * k, '#f1dfb4'); g.fillStyle = '#f1dfb4'; g.textAlign = 'center'; g.font = `500 ${18 * k}px "Cormorant Garamond",Georgia,serif`; g.fillText('A R O M A K E R   L O N D O N', w / 2, h - 46 * k);
    g.font = `${9 * k}px "Noto Sans TC",sans-serif`; g.fillStyle = 'rgba(241,223,180,.8)'; g.fillText(`${PLACE[cur] || ''}  ·  ${new Date().toLocaleDateString('zh-TW')}`, w / 2, h - 28 * k);
    $('shotImg').src = c.toDataURL('image/jpeg', .9); c.toBlob((b) => { SHOT.blob = b; c.width = c.height = 1; }, 'image/jpeg', .9); $('shot').classList.remove('hide');
    $('flash').classList.remove('on'); void $('flash').offsetWidth; $('flash').classList.add('on'); snd('chime');
    ST.photos = (ST.photos || 0) + 1; save(); renderQuests(); dayEv('photo');
  } catch (e) { toast('拍照失敗，請再試一次'); }
}
if ($('bPhoto')) { $('bPhoto').onclick = () => photoMode(true); $('phExit').onclick = () => photoMode(false); $('phShoot').onclick = takePhoto; $('shotX').onclick = () => $('shot').classList.add('hide'); if ($('shotShare')) $('shotShare').onclick = shareShot; if ($('shotSave')) $('shotSave').onclick = saveShot; }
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
  if (MEM.user) { await cloudPull(); await refreshPoints(); await claimEstateGoods(); await claimReelXp(); }
  try { renderRank(); if (!$('pMember').classList.contains('hide')) renderMember(); } catch (e) { }
}
// cloud save: signed-in members on www.aromaker.com keep game progress in their account (game-only state)
let cloudT = 0, cloudReady = false;
async function trpcPost(path, input) { const r = await fetch(`/api/trpc/${path}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ json: input }) }); const j = await r.json(); return j?.result?.data?.json; }
async function trpcGet(path) { const r = await fetch(`/api/trpc/${path}?input=${encodeURIComponent(JSON.stringify({ json: null }))}`, { credentials: 'same-origin' }); const j = await r.json(); return j?.result?.data?.json; }
function cloudQueue() { if (!cloudReady || !onSite || !MEM.user) return; clearTimeout(cloudT); cloudT = setTimeout(cloudPush, 8000); }
async function cloudPush() { try { const res = await trpcPost('game.save', { data: JSON.stringify({ ST }), clientUpdatedAt: ST.savedAt || Date.now() }); if (res && res.saved === false && res.clientUpdatedAt > (ST.savedAt || 0) + 2000) await cloudPull(true); } catch (e) { } }
async function cloudPull(fromPush) {
  try {
    const row = await trpcGet('game.load'); const notMine = !MEM.user || ST.uid !== MEM.user.id; // this device's progress was never synced to this account
    if (row && row.data && (notMine || row.clientUpdatedAt > (ST.savedAt || 0) + 2000)) {
      const d = JSON.parse(row.data); if (!d || !d.ST) return;
      localStorage.setItem(SKEY, JSON.stringify({ S, ST: d.ST, pos: null }));
      if (!sessionStorage.getItem('am-cloud-sync')) { sessionStorage.setItem('am-cloud-sync', '1'); toast('已從你的會員帳號載入遊戲進度'); setTimeout(() => location.reload(), 1200); }
      return;
    }
    cloudReady = true; if (!fromPush && MEM.user) { ST.uid = MEM.user.id; save(); cloudPush(); }
  } catch (e) { }
}
const memberActive = () => MEM.status === 'active' && PLAN_RANK[MEM.plan] > 0;
const rankBonus = () => { const r = rankOf(xpNow()); return r >= 4 ? .2 : r >= 2 ? .1 : 0; };
const spend12 = () => (ST.orders || []).filter(o => o.st !== 'refund' && Date.now() - o.t < 365 * 864e5).reduce((a, o) => a + o.paid, 0);
const rankCredit = () => { const r = rankOf(xpNow()); return r >= 4 ? 5000 : r >= 2 ? 2000 : 0; };
function tierIdx() { return memberActive() ? PLAN_RANK[MEM.plan] : 0; }
// A 點數 come only from paid aromaker.com orders; the server keeps the ledger. Play never creates points.
const PTS = { available: 0, pending: 0, rate: 3, ok: false };
async function refreshPoints() { if (!onSite || !MEM.user) return; try { const r = await trpcGet('points.summary'); if (r) { PTS.available = r.available | 0; PTS.pending = r.pending | 0; PTS.expiringSoon = r.expiringSoon | 0; PTS.nextExpiry = r.nextExpiry; PTS.rate = r.earnRatePercent || 3; PTS.ok = true; } } catch (e) { } }
async function claimEstateGoods() { if (!onSite || !MEM.user) return; try { const r = await trpcCall('game.claimEntitlements', null); const g = (r && r.grants) || []; if (!g.length) return; const F = farm(); F.rare = F.rare || {}; for (const x of g) F.rare[x.plant] = (F.rare[x.plant] || 0) + x.quantity; save(); toast(`已收到購買的種子：${g.map(x => `${(PLANTS[x.plant] || {}).n || x.plant} ×${x.quantity}`).join('、')}`); snd('fanfare'); } catch (e) { } }
// XP earned by playing member reels on aromaker.com/reels arrives here
async function claimReelXp() { if (!onSite || !MEM.user) return; try { const r = await trpcCall('reels.claimXp', null); const x = (r && r.xp) || 0; if (x > 0) { ST.reelXp = (ST.reelXp || 0) + x; save(); renderRank(); toast(L(`會員短影音互動 +${x} 調香經驗`, `Member reels +${x} XP`)); } } catch (e) { } }
/* ---------- member reels: a screen in London and in the mall ---------- */
const REELS = { items: [], i: 0, at: 0 };
const RSITE = onSite ? '' : 'https://www.aromaker.com';
async function loadReels() { if (Date.now() - REELS.at < 120000 && REELS.items.length) return; try { const r = await fetch(`${RSITE}/api/trpc/reels.feed?input=${encodeURIComponent(JSON.stringify({ json: { limit: 8 } }))}`, { credentials: onSite ? 'same-origin' : 'omit' }); const j = await r.json(); REELS.items = (j && j.result && j.result.data && j.result.data.json && j.result.data.json.items) || []; REELS.at = Date.now(); } catch (e) { REELS.items = []; } }
function showReel(k) {
  const n = REELS.items.length; $('reelEmpty').classList.toggle('hide', !!n); $('reelBox').classList.toggle('hide', !n); $('reelPrev').disabled = $('reelNext').disabled = n < 2;
  $('reelPost').href = `https://www.aromaker.com/reels/new`;
  if (!n) { $('reelGo').href = 'https://www.aromaker.com/reels'; $('reelGo').textContent = L('前往會員短影音', 'Open member reels'); return; }
  REELS.i = ((k % n) + n) % n; const it = REELS.items[REELS.i], v = $('reelVid');
  v.src = RSITE + it.videoUrl; if (it.posterUrl) v.poster = RSITE + it.posterUrl; v.muted = true; v.play().catch(() => { });
  $('reelWho').textContent = it.author; $('reelCap').textContent = it.caption || '';
  $('reelDots').innerHTML = REELS.items.map((_, i) => `<i class="${i === REELS.i ? 'on' : ''}"></i>`).join('');
  const kinds = new Set((it.interactions || []).map((x) => x.kind)); const play = [kinds.has('shop') && L('點單品', 'shop the look'), kinds.has('quiz') && L('猜香調', 'scent quiz'), kinds.has('mark') && L('抓印記', 'catch the mark'), kinds.has('poll') && L('投票', 'poll')].filter(Boolean);
  $('reelGo').href = `https://www.aromaker.com/reels/${it.id}`; $('reelGo').textContent = play.length ? L(`開啟並遊玩：${play.join('、')}`, `Open and play: ${play.join(', ')}`) : L('開啟短影音', 'Open the reel');
}
async function openReels() { trk('reels_open'); closePanels(); closeDlg(); $('pReel').classList.remove('hide'); $('scrim').classList.remove('hide'); await loadReels(); showReel(REELS.i); }
$('reelPrev').onclick = () => showReel(REELS.i - 1); $('reelNext').onclick = () => showReel(REELS.i + 1);
$('reelVid').onclick = () => { const v = $('reelVid'); v.muted = !v.muted; };
// the screen itself: a slim gold-framed totem with a lit 9:16 panel
function buildReelTotem() {
  const g = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color: 0xd7b56f, metalness: .9, roughness: .25 });
  const c = document.createElement('canvas'); c.width = 360; c.height = 640; const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 640); gr.addColorStop(0, '#1d2a25'); gr.addColorStop(1, '#0b1210'); x.fillStyle = gr; x.fillRect(0, 0, 360, 640);
  x.strokeStyle = 'rgba(243,214,140,.55)'; x.lineWidth = 3; x.strokeRect(18, 18, 324, 604);
  x.fillStyle = '#f3d68c'; x.beginPath(); x.arc(180, 270, 58, 0, PI * 2); x.fill(); x.fillStyle = '#1b1407'; x.beginPath(); x.moveTo(162, 238); x.lineTo(162, 302); x.lineTo(214, 270); x.closePath(); x.fill();
  x.fillStyle = '#f6ead0'; x.textAlign = 'center'; x.font = '600 40px Georgia, serif'; x.fillText('MEMBER REELS', 180, 400); x.font = '500 30px sans-serif'; x.fillStyle = 'rgba(246,234,208,.8)'; x.fillText('會員短影音', 180, 446);
  x.font = '600 22px sans-serif'; x.fillStyle = '#f3d68c'; x.fillText('SHOP · QUIZ · CATCH · RACE', 180, 520);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 2.4), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); scr.position.y = 2.05; g.add(scr);
  const back = scr.clone(); back.rotation.y = PI; g.add(back);
  const fr = new THREE.Mesh(new THREE.BoxGeometry(1.47, 2.52, .08), gold); fr.position.set(0, 2.05, 0); fr.scale.z = .9; g.add(fr); scr.position.z = .046; back.position.z = -.046;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(.06, .09, .85, 12), gold); post.position.y = .42; g.add(post);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.42, .48, .06, 28), gold); base.position.y = .03; g.add(base);
  g.userData.update = (t) => { scr.material.color.setScalar(.88 + Math.sin(t * 2.2) * .12); };
  return g;
}
const rareLeft = (k) => { const F = farm(); return ((F.rare || {})[k] || 0) + (F.seeds || 0); };
function ptsBalanceLocal() { const now = Date.now(); return (ST.ledger || []).reduce((a, l) => a + ((l.v < 0 || ((l.avail || 0) <= now && (l.exp || 1e15) > now)) ? l.v : 0), 0); }
const ptsBalance = () => PTS.available;
const ptsPendingLocal = () => (ST.ledger || []).reduce((a, l) => a + (l.v > 0 && (l.avail || 0) > Date.now() ? l.v : 0), 0);
function memberCode() { if (!ST.code) { ST.code = 'AROMA-' + Math.random().toString(36).slice(2, 8).toUpperCase(); save(); } return ST.code; }
// daily scent tasks: three per day, chosen from what is still possible, no streak penalty
const DAILY = [['photo', '拍一張品牌照片'], ['orb', '收集 1 個香氣精華'], ['vault', '找到 1 支珍藏香水瓶'], ['mall', '走進購物中心'], ['office', '參觀 8F AI 總部'], ['farm', '到香料莊園照顧花園'], ['shop', '把任一商品放入購物袋'], ['craft', '在調香吧調一次香']];
const today = () => new Date().toISOString().slice(0, 10);
function dailyNow() {
  if (!ST.daily || ST.daily.d !== today()) {
    const ok = DAILY.filter(([k]) => !(k === 'orb' && ST.orbs.every(Boolean)) && !(k === 'vault' && (ST.vault || []).every(Boolean)));
    let h = 0; for (const ch of today()) h = (h * 31 + ch.charCodeAt(0)) % 997; const pick = []; while (pick.length < 3 && pick.length < ok.length) { const k = ok.at(h % ok.length)[0]; if (!pick.includes(k)) pick.push(k); h = (h * 7 + 3) % 997; }
    ST.daily = { d: today(), keys: pick, done: [], claimed: false }; save();
  } return ST.daily;
}
function dayEv(k) { const d = dailyNow(); if (d.keys.includes(k) && !d.done.includes(k)) { d.done.push(k); save(); const nm = DAILY.find(x => x[0] === k)[1]; toast(`每日任務完成：${nm}（${d.done.length}/3）`); if (d.done.length === 3) setTimeout(() => toast('今日香氣任務全部完成！到「會員」領取 60 經驗'), 2800); } }
/* ======== AROMAKER 香料莊園 · planting, care, harvest, distilling ======== */
const PLANTS = {
  blackcurrant: { n: '黑醋栗', note: 3, days: 2 },
  wisteria: { n: '紫藤', note: 4, days: 3 },
  rose: { n: '大馬士革玫瑰', note: 5, days: 4 },
  orris: { n: '鳶尾根', note: 7, days: 14, rare: true },
  bergamot: { n: '佛手柑', note: 0, days: 3, gh: true, tree: true },
  lemon: { n: '西西里檸檬', note: 2, days: 3, gh: true, tree: true },
  pepper: { n: '粉紅胡椒', note: 1, days: 4, gh: true },
  jasmine: { n: '茉莉', note: 6, days: 5, gh: true },
  vanilla: { n: '香草', note: 11, days: 7, gh: true, rare: true },
};
const PLOTS_BY_TIER = [4, 8, 12, 24], SEEDS_BY_TIER = [0, 1, 3, 6], STAGE_N = ['剛播種', '發芽', '含苞', '盛開', '可收成'];
const ESTATE_STOP = new THREE.Vector3(-4.6, 0, 88.6), CITY_PAD = new THREE.Vector3(-8.6, 0, 88.6);
const SKY = {}; let FLY = null;
const dayKey = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
function farm() {
  if (!ST.farm) { const d = 864e5; ST.farm = { plots: [{ p: 'blackcurrant', t0: Date.now() - 2 * d, care: [dayKey(Date.now() - 2 * d), dayKey(Date.now() - d), dayKey()] }], seeds: 1, crops: [], essences: [], xp: 0, harvests: 0, grant: '' }; save(); }
  const F = ST.farm, m = new Date().toISOString().slice(0, 7);
  if (F.grant !== m && memberActive()) { const n = SEEDS_BY_TIER[tierIdx()]; if (n) { F.seeds += n; toast(`本月會員稀有種子 ${n} 包已放進種子舖`); } F.grant = m; save(); }
  return F;
}
const plotCap = () => PLOTS_BY_TIER[tierIdx()];
const gardenName = () => `${ST.nick || (MEM.user && MEM.user.name) || '我'}的花園`;
function plotState(i) {
  const F = farm(), P = F.plots[i]; if (i >= plotCap()) return { lock: true };
  if (!P) return null; const D = PLANTS[P.p], frac = (Date.now() - P.t0) / (D.days * 864e5);
  const stage = frac < .15 ? 0 : frac < .45 ? 1 : frac < .8 ? 2 : frac < 1 ? 3 : 4;
  return { kind: P.p, stage: Math.min(stage, 3), ready: stage >= 4, color: NOTES[D.note][3], tree: !!D.tree, name: D.n, frac };
}
function plotGrade(P) { const D = PLANTS[P.p]; const c = new Set(P.care || []).size; const k = c / Math.max(1, Math.min(D.days, 7)); return k >= .8 ? 'A' : k >= .5 ? 'B' : 'C'; }
function farmXP(n) { const F = farm(), d = dayKey(); if (F.xpDay !== d) { F.xpDay = d; F.xpToday = 0; } const g = Math.max(0, Math.min(n, 120 - F.xpToday)); F.xpToday += g; F.xp += g; save(); renderRank(); }
function syncPlots() { if (!ES.plots) return; for (const P of ES.plots) ES.setPlot(P.i, plotState(P.i)); }
function estateOrigin(notes) { const F = ST.farm; if (!F) return ''; const e = (F.essences || []).find(x => notes.includes(PLANTS[x.p].note)); return e ? `${e.g} 級${PLANTS[e.p].n} · ${e.garden} · ${e.d}` : ''; }
function plantChooser(i) {
  const F = farm(), t = tierIdx(), opts = [];
  for (const [k, D] of Object.entries(PLANTS)) { if (D.gh && t < 2) continue; if (D.rare && rareLeft(k) < 1) continue; opts.push({ t: `${D.n} · ${D.days} 天${D.rare ? ' · 稀有種子' : ''}`, pri: !D.rare && !D.gh, fn: () => plantAt(i, k) }); }
  const lines = [`在第 ${i + 1} 畦播種。生長時間跟著真實時間走，每天來照顧一次，照顧的天數決定收成品質。`, `你有稀有種子 ${F.seeds} 包。${t < 2 ? '溫室植物（佛手柑、檸檬、粉紅胡椒、茉莉、香草）需要 Premier 會員。' : '你可以種溫室植物。'}`];
  opts.push({ t: '先不種', pri: false }); say('Thomas', '莊園園丁', lines, opts.slice(0, 7));
}
function plantAt(i, k) { const F = farm(), D = PLANTS[k]; if (D.rare) { F.rare = F.rare || {}; if ((F.rare[k] || 0) > 0) F.rare[k]--; else if (F.seeds > 0) F.seeds--; else return; } F.plots[i] = { p: k, t0: Date.now(), care: [dayKey()] }; save(); syncPlots(); snd('chime'); burst(new THREE.Vector3(ES.plots[i].x, .6, ES.plots[i].z), new THREE.Color(NOTES[D.note][3]).getHex(), 24); dayEv('farm'); farmXP(5); toast(`種下${D.n}，${D.days} 天後收成`); }
function plotAct(i) {
  if (i >= plotCap()) { const need = PLOTS_BY_TIER.findIndex(n => n > i); say('Thomas', '莊園園丁', [`這一畦要 ${TIERS[need][0]}才能使用。`, '會員的花園更大，每月還會收到稀有種子。'], [{ t: '查看會員方案', pri: true, fn: () => openExternal(siteUrl(memberActive() ? '/membership' : '/membership-guide')) }, { t: '好的', pri: false }]); return; }
  const F = farm(), P = F.plots[i]; if (!P) { plantChooser(i); return; }
  const st = plotState(i), D = PLANTS[P.p];
  if (st.ready) { const g = plotGrade(P); F.crops.push({ p: P.p, g, d: dayKey() }); F.plots[i] = null; F.harvests = (F.harvests || 0) + 1; save(); syncPlots(); snd('fanfare'); burst(new THREE.Vector3(ES.plots[i].x, .8, ES.plots[i].z), new THREE.Color(NOTES[D.note][3]).getHex(), 60); farmXP(30); renderQuests(); toast(`收成 ${g} 級${D.n}！帶到蒸餾穀倉做成香精`); return; }
  const today = dayKey(); P.care = P.care || [];
  if (!P.care.includes(today)) { P.care.push(today); save(); snd('chime'); dayEv('farm'); farmXP(5); burst(new THREE.Vector3(ES.plots[i].x, .7, ES.plots[i].z), 0x9fdcff, 20); toast(`照顧好了 · ${D.n}${STAGE_N[st.stage]}，目前品質 ${plotGrade(P)} 級`); return; }
  const left = Math.max(0, D.days * 864e5 - (Date.now() - P.t0)), h = Math.ceil(left / 36e5);
  say('Thomas', '莊園園丁', [`${D.n}正在${STAGE_N[st.stage]}，大約 ${h >= 24 ? Math.ceil(h / 24) + ' 天' : h + ' 小時'}後可以收成。`, `今天已經照顧過了，目前品質 ${plotGrade(P)} 級。明天再來。`], [{ t: '好的' }]);
}
function distill() {
  const F = farm(); if (!F.crops.length) { say('Arthur', '蒸餾師', ['銅製蒸餾器已經熱好了，但你還沒有收成。', '先到花園收成植物，再帶來這裡蒸餾成香精。'], [{ t: '好的' }]); return; }
  const opts = F.crops.slice(0, 6).map((c, k) => ({ t: `${c.g} 級${PLANTS[c.p].n}（${c.d}）`, pri: k === 0, fn: () => {
    const c2 = F.crops.splice(F.crops.indexOf(c), 1)[0], D = PLANTS[c2.p]; const e = { p: c2.p, g: c2.g, d: dayKey(), garden: gardenName() }; F.essences.unshift(e); F.essences = F.essences.slice(0, 60);
    const oi = ORB_NOTE.indexOf(D.note), fresh = oi >= 0 && !ST.orbs[oi]; if (oi >= 0) ST.orbs[oi] = 1; save(); ES.steamOn = 4; snd('fanfare'); farmXP(40); renderQuests();
    setTimeout(() => { noteCard(NOTES[D.note]); toast(`${e.g} 級${D.n}香精完成${fresh ? ' · 新香調已解鎖' : ''}，產地「${e.garden}」`); }, 1200);
  } }));
  opts.push({ t: '稍後再蒸餾', pri: false });
  say('Arthur', '蒸餾師', ['把收成放進銅製蒸餾器，水蒸氣會帶走植物的香氣分子，冷凝後就是香精。', '每份香精都會記下產地、收成日期和品質，調香時會寫進你的配方證書。'], opts);
}
function enterEstate() {
  if (player.g.parent) player.g.parent.remove(player.g); player.onRing = false;
  placePlayer(ES.spawn.x, ES.spawn.z, PI, 'estate', 1.2); camPitch = .3; syncPlots(); farm();
  if (!ST.estate) { ST.estate = true; save(); setTimeout(() => say('Thomas', '莊園園丁', ['歡迎來到 AROMAKER 香料莊園！這裡是科茲窩的鄉間。', '左手邊是你的花園，第一畦黑醋栗我已經幫你種好，現在就能收成。右邊是薰衣草田，北邊是蒸餾穀倉，入口旁是種子舖和茶屋。', `訪客有 4 畦花圃，會員更多。這包稀有種子送你，可以種一株鳶尾根。`], [{ t: '開始耕作', pri: true }]), 900); }
}

/* ---------------- AROMAKER SKYWAY: boarding, take-off, cruise over the countryside, landing ---------------- */
const SKY_DEST = { city: { n: '倫敦 · 紫藤大道', code: 'LDN' }, estate: { n: '科茲窩 · 香料莊園', code: 'CTS' } };
const KIOSK = {};
function openLounge() {
  if (!ST.gift) { ST.gift = true; renderRank(); save(); renderQuests(); if (player) burst(player.g.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xf1dfb4, 40); snd('fanfare');
    say('會員禮遇中心', "MEMBERS' LOUNGE", ['歡迎來到 AROMAKER 會員禮遇中心。這是你的迎賓禮：100 點風格經驗，等級往上一步。', 'AROMAKER 會員分為 Stylish、Premier 與 Private Circle。Premier 每年有兩份訂製設計簡報，服裝、珠寶、腕錶都能用；加入後，倫敦世界裡的莊園花圃、溫室與展出名額也會一起升級。'], [{ t: '查看會員禮遇', pri: true, fn: () => openMember('perks') }, { t: '稍後再看' }]); return; }
  openMember('perks');
}
function boardSkyway(from) {
  const to = from === 'city' ? 'estate' : 'city';
  say('Skyway', 'AROMAKER 空中計程車', [`歡迎搭乘 AROMAKER SKYWAY。這是一架全電動、零排放的垂直起降空中計程車。`, `本班次 ${SKY_DEST[from].code} → ${SKY_DEST[to].code}，飛行約 18 分鐘，巡航高度 450 公尺。`, '其他航線：法國格拉斯 Hyperloop、台北亞軌道航班，目前規劃中。'],
    [{ t: `登機前往${SKY_DEST[to].n}`, pri: true, fn: () => setTimeout(() => skyway(from, to), 250) }, { t: '格拉斯 · 規劃中', pri: false, fn: () => toast('格拉斯香水之都 Hyperloop 歐洲線規劃中，敬請期待') }, { t: '稍後再搭', pri: false }]);
}
function skyHud(on, from, to) {
  let h = $('skyHud'); if (!h) { h = document.createElement('div'); h.id = 'skyHud'; document.body.append(h); }
  if (!on) { h.classList.remove('on'); return; }
  h.innerHTML = `<div class="sh-top"><b>AROMAKER SKYWAY</b><span>${SKY_DEST[from].code} → ${SKY_DEST[to].code}</span></div><div class="sh-route"><i>${SKY_DEST[from].n}</i><div class="sh-bar"><em id="shFill"></em><s id="shPlane">✈</s></div><i>${SKY_DEST[to].n}</i></div><div class="sh-stats"><span>高度 <b id="shAlt">0</b> m</span><span>速度 <b id="shSpd">0</b> km/h</span><span>剩餘 <b id="shEta">18</b> 分</span><span>電量 <b>96</b>%</span></div>`;
  h.classList.add('on');
}
function skyHudSet(prog, alt, spd) { const f = $('shFill'), pl = $('shPlane'); if (!f) return; f.style.width = (prog * 100).toFixed(1) + '%'; pl.style.left = (prog * 100).toFixed(1) + '%'; $('shAlt').textContent = Math.round(alt); $('shSpd').textContent = Math.round(spd); $('shEta').textContent = Math.max(0, Math.ceil(18 * (1 - prog))); }
function skyway(from, to) {
  if (FLY || cutscene || !player) return; closeDlg(); closePanels(); cutscene = true; document.body.classList.add('skyfly'); autoWalk = null;
  const taxi = from === 'city' ? SKY.cityTaxi : ES.taxi; if (from === 'city') SKY.cityFlying = true; else ES.taxiFlying = true;
  player.g.visible = false; snd('chime'); skyHud(true, from, to);
  FLY = { ph: 'up', t: 0, from, to, taxi, base: taxi.position.clone(), rot: taxi.rotation.y, cam: new THREE.Vector3().copy(camera.position), look: taxi.position.clone(), a0: camYaw };
  if (from === 'estate') ES.skyBusy = 1;
}
const easeIO = (x) => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
/* flight model: the taxi is moved by forces, never by keyframes. Attitude follows the actual acceleration
   (nose down to accelerate, nose up to brake, bank into turns), rotors spool before lift-off, ground effect cushions the
   last metre, and skids settle with a small damped bounce. */
const G = 9.81, _acc = new THREE.Vector3(), _fw = new THREE.Vector3(), _rt = new THREE.Vector3();
function flyStep(F, tx, dt, accCmd) { // integrate one step and set attitude from the resulting acceleration
  const a = accCmd; F.v.addScaledVector(a, dt); F.p.addScaledVector(F.v, dt);
  const sp = Math.hypot(F.v.x, F.v.z); if (sp > 1.5) { const want = Math.atan2(F.v.x, F.v.z); let d = want - F.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); F.yaw += d * Math.min(1, dt * 1.6); }
  else if (F.yawTo != null) { let d = F.yawTo - F.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); F.yaw += Math.sign(d) * Math.min(Math.abs(d), dt * .5); }
  _fw.set(Math.sin(F.yaw), 0, Math.cos(F.yaw)); _rt.set(-_fw.z, 0, _fw.x);
  const pitchT = THREE.MathUtils.clamp(a.dot(_fw) / G, -.26, .26), rollT = THREE.MathUtils.clamp(-a.dot(_rt) / G * 1.4, -.35, .35);
  F.pitch += (pitchT - F.pitch) * Math.min(1, dt * 2.2); F.roll += (rollT - F.roll) * Math.min(1, dt * 2.2);
  tx.rotation.order = 'YXZ'; tx.rotation.set(F.pitch, F.yaw, F.roll); tx.position.copy(F.p);
}
const toward = (cur, want, maxA) => { const d = want - cur; return THREE.MathUtils.clamp(d, -maxA, maxA); };
function initFlight(F, taxi, home) { F.p = taxi.position.clone(); F.v = new THREE.Vector3(); F.yaw = taxi.rotation.y; F.pitch = 0; F.roll = 0; F.home = home; F.ground = home.y; F.rpm = 0; }
function updateFly(dt, t) {
  if (!FLY) return; const F = FLY; dt = Math.min(dt, .05) * (window.__flyX || 1); F.t += dt; for (const k in player.hs) player.hs[k].visible = false;
  const tx = F.taxi, wash = (h, k) => { const port = F.port; if (port && port.userData.port.wash) port.userData.port.wash(k * Math.max(0, 1 - h / 9)); };
  if (F.ph === 'up') {
    if (!F.p) { initFlight(F, tx, F.base.clone()); F.port = F.from === 'city' ? SKY.cityPort : ES.port; F.dep = F.yaw + (F.from === 'city' ? PI : PI / 2); F.yawTo = F.dep; }
    const T0 = F.t, h = F.p.y - F.ground; _acc.set(0, 0, 0); F.yawTo = T0 > 2.6 ? F.dep : null;
    // 0–1.6 s spool-up on the skids · 1.6–4.6 s vertical climb to a 4 m hover, holding position · 4.6–5.6 s yaw to the departure heading · then transition to forward flight
    if (T0 > 1.6) { const tgtH = T0 < 5.6 ? 4 : 4 + (T0 - 5.6) * 3.2; const vyT = THREE.MathUtils.clamp((tgtH - h) * 1.1, -1, T0 < 5.6 ? 1.6 : 4.5); _acc.y = toward(F.v.y, vyT, 2.2 * dt) / dt; }
    if (T0 > 5.6) { const fw = new THREE.Vector3(Math.sin(F.yaw), 0, Math.cos(F.yaw)); const sp = F.v.dot(fw), want = Math.min(32, (T0 - 5.6) * 6); _acc.addScaledVector(fw, toward(sp, want, 3.4 * dt) / dt); }
    else { _acc.x = -F.v.x * 2 - (F.p.x - F.home.x) * 1.5; _acc.z = -F.v.z * 2 - (F.p.z - F.home.z) * 1.5; }
    if (T0 > 1.6 && T0 < 4.6) { _acc.x += Math.sin(t * 2.3) * .25; _acc.z += Math.cos(t * 1.7) * .25; } // gentle hover drift
    flyStep(F, tx, dt, _acc); if (F.p.y < F.ground) { F.p.y = F.ground; F.v.y = Math.max(0, F.v.y); tx.position.y = F.ground; }
    tx.userData.taxi.update(t, dt, Math.min(1, T0 / 1.4), THREE.MathUtils.clamp((T0 - 5.6) * .3, 0, 1)); wash(h, Math.min(1, T0 / 1.2));
    // camera: low on the deck, then rising to a chase position
    const ca = F.yaw + PI + .9 - Math.min(.9, Math.max(0, T0 - 5) * .25), cd = 11 + Math.max(0, T0 - 5.6) * 2.2;
    F.cam.lerp(new THREE.Vector3(F.p.x + Math.sin(ca) * cd, F.ground + 1.6 + h * .8, F.p.z + Math.cos(ca) * cd), 1 - Math.exp(-2.5 * dt)); F.look.lerp(F.p, 1 - Math.exp(-5 * dt));
    skyHudSet(Math.min(.1, Math.max(0, T0 - 5.6) * .015), h * 6, Math.hypot(F.v.x, F.v.z) * 3.6);
    if (T0 > 10.5 && !F.x) { F.x = 1; crossTo(() => {
      if (F.from === 'city') { SKY.cityFlying = false; tx.position.copy(SKY.cityHome); tx.rotation.set(0, SKY.cityRot, 0); } else { tx.rotation.set(0, ES.taxiRot, 0); }
      if (F.port && F.port.userData.port.wash) F.port.userData.port.wash(0);
      if (player.g.parent) player.g.parent.remove(player.g); setScene('estate'); ES.taxiFlying = true; F.ph = 'cruise'; F.t = 0; F.taxi = ES.taxi; F.p = null; }); } }
  else if (F.ph === 'cruise') { // high cruise over the hills: steady speed, gentle S-turns banked by the flight model
    if (!F.p) { initFlight(F, tx, ES.taxiHome.clone()); F.p.set(-170, 64, -70); F.v.set(78, 0, 0); F.yaw = PI / 2; }
    const u = F.t / 7; _acc.set(0, (64 + Math.sin(u * 5) * 2 - F.p.y) * .6 - F.v.y, 0); const lat = Math.cos(u * 4.2) * 9; _acc.z = lat - F.v.z * .3;
    flyStep(F, tx, dt, _acc); tx.userData.taxi.update(t, dt, 1, 1);
    const back = new THREE.Vector3(Math.sin(F.yaw), 0, Math.cos(F.yaw)).multiplyScalar(-14); F.cam.lerp(new THREE.Vector3(F.p.x + back.x + 6 * Math.sin(u * PI), F.p.y + 4.2, F.p.z + back.z + 7), 1 - Math.exp(-3 * dt)); F.look.copy(F.p);
    skyHudSet(.1 + u * .78, 450, Math.hypot(F.v.x, F.v.z) * 3.6);
    if (F.t > 7 && !F.y) { F.y = 1; crossTo(() => {
      const dest = F.to; if (dest === 'city') { ES.taxi.position.copy(ES.taxiHome); ES.taxi.rotation.set(0, ES.taxiRot, 0); ES.taxiFlying = false; setScene('city'); F.taxi = SKY.cityTaxi; SKY.cityFlying = true; F.home2 = SKY.cityHome.clone(); F.port = SKY.cityPort; F.park = SKY.cityRot; }
      else { F.taxi = ES.taxi; F.home2 = ES.taxiHome.clone(); ES.skyBusy = 1; F.port = ES.port; F.park = ES.taxiRot; }
      // approach: 70 m out, 26 m up, 21 m/s, on a straight glide toward the pad
      const appr = dest === 'city' ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(.35, 0, -1).normalize(); F.taxi.position.copy(F.home2).addScaledVector(appr, 70); F.taxi.position.y = F.home2.y + 26;
      initFlight(F, F.taxi, F.home2); F.v.copy(appr).multiplyScalar(-21); F.yaw = Math.atan2(F.v.x, F.v.z); F.yawTo = F.park; F.ph = 'land'; F.t = 0; F.stage = 'approach'; }); } }
  else if (F.ph === 'land') {
    const h = F.p.y - F.ground, to = new THREE.Vector3(F.home.x - F.p.x, 0, F.home.z - F.p.z), dist = to.length(); _acc.set(0, 0, 0);
    if (F.stage === 'approach') { // brake to a stop 6 m above the pad: required deceleration v²/2d, nose comes up
      const sp = Math.hypot(F.v.x, F.v.z), dir = dist > .01 ? to.clone().normalize() : new THREE.Vector3(); const need = sp * sp / (2 * Math.max(.5, dist));
      _acc.addScaledVector(dir, -Math.min(5.5, need * 1.08)); _acc.addScaledVector(dir.clone().multiplyScalar(sp).sub(new THREE.Vector3(F.v.x, 0, F.v.z)), 1.5);
      const hT = 6 + Math.max(0, dist - 4) * .28; _acc.y = ((hT - h) * .8 - F.v.y) * 1.2;
      if ((dist < .6 && sp < .7) || F.t > 16) { F.stage = 'hover'; F.st = F.t; } }
    else if (F.stage === 'hover') { _acc.x = to.x * 2 - F.v.x * 2.4; _acc.z = to.z * 2 - F.v.z * 2.4; _acc.y = ((6 - h) - F.v.y) * 1.5; if (F.t - F.st > 1.4) F.stage = 'descend'; }
    else if (F.stage === 'descend') { // vertical let-down, slowing into ground effect
      _acc.x = to.x * 2.5 - F.v.x * 2.5; _acc.z = to.z * 2.5 - F.v.z * 2.5; const vyT = -(h > 1.2 ? 1.3 : .25 + h * .6); _acc.y = (vyT - F.v.y) * 2.5;
      if (h <= .02) { F.stage = 'touch'; F.st = F.t; F.bounce = Math.min(.08, -F.v.y * .1); F.v.set(0, 0, 0); F.p.y = F.ground; } }
    if (F.stage !== 'touch') { flyStep(F, tx, dt, _acc); if (F.p.y < F.ground) F.p.y = F.ground; }
    else { const k = F.t - F.st; tx.position.copy(F.home); tx.position.y = F.ground - Math.sin(k * 14) * Math.exp(-k * 5) * (F.bounce || .04); F.pitch *= 1 - Math.min(1, dt * 4); F.roll *= 1 - Math.min(1, dt * 4); let d = F.park - F.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); F.yaw += d * Math.min(1, dt * 3); tx.rotation.set(F.pitch, F.yaw, F.roll); }
    const spooling = F.stage === 'touch' ? Math.max(0, 1 - (F.t - F.st) / 2.2) : 1; tx.userData.taxi.update(t, dt, spooling, F.stage === 'approach' ? .6 : 0); wash(h, spooling);
    // camera: parked on the ground beside the pad, panning with the taxi
    const camP = F.to === 'estate' ? new THREE.Vector3(.8, 2.6, 32.4) : new THREE.Vector3(F.home.x + 5, F.ground + 2.2, F.home.z - 9.5);
    F.cam.lerp(camP, 1 - Math.exp(-2 * dt)); F.look.lerp(new THREE.Vector3(tx.position.x, tx.position.y + 1, tx.position.z), 1 - Math.exp(-4 * dt));
    const prog = F.stage === 'approach' ? .88 + (1 - Math.min(1, dist / 70)) * .08 : .97; skyHudSet(F.stage === 'touch' ? 1 : prog, h * 6, Math.hypot(F.v.x, F.v.z) * 3.6);
    if (F.stage === 'touch' && F.t - F.st > 2.6 && !F.z) { F.z = 1; const dest = F.to; ES.skyBusy = 0; if (F.port && F.port.userData.port.wash) F.port.userData.port.wash(0);
      if (dest === 'estate') { ES.taxiFlying = false; tx.rotation.set(0, ES.taxiRot, 0); enterEstate(); placePlayer(ES.spots.exit.x - .4, ES.spots.exit.z - .6, PI, 'estate'); toast('抵達科茲窩 · AROMAKER 莊園'); }
      else { SKY.cityFlying = false; tx.rotation.set(0, SKY.cityRot, 0); placePlayer(ESTATE_STOP.x + 1.4, ESTATE_STOP.z - 1.2, PI, 'city'); toast('抵達倫敦 · 紫藤大道'); }
      player.g.visible = true; cutscene = false; document.body.classList.remove('skyfly'); skyHud(false); window.__skyCd = performance.now(); snapCam = true; FLY = null; } }
  if (FLY) { camera.position.copy(F.cam); camera.lookAt(F.look); }
}

function exitEstate() { fadeTo(() => { if (player.g.parent) player.g.parent.remove(player.g); placePlayer(ESTATE_STOP.x + 1.2, ESTATE_STOP.z - 1.2, PI, 'city'); toast('回到紫藤大道'); }); }
function setupEstate() {
  const V = (v) => () => v;
  if (ML.spots.mirror) addInter({ scene: 'mall', pos: V(ML.spots.mirror), r: 2.2, label: () => 'AROMAKER 智慧試衣鏡 · 上傳照片試穿服裝、珠寶、腕錶', act: () => openFitting() });
  // Members' Lounge kiosks in every district
  { const off = (v, x, z) => v ? v.clone().add(new THREE.Vector3(x, 0, z)) : null; const spots = { city: off(W.spots.flagship, -2.6, 3.2), mall: off(ML.spots.fountain || (ML.spawn && ML.spawn.clone().add(new THREE.Vector3(0, 0, -6))), -3.6, 0), lobby: off(LB.spots.reception || LB.spots.exit, 3.4, 2.4), estate: new THREE.Vector3(-4.6, 0, 30.4) };
    const sc = { city: { scene, circles: W.circles, anim: W.anim }, mall: ML, lobby: LB, estate: ES };
    for (const k in spots) if (spots[k] && sc[k] && sc[k].scene) try { const kk = buildPerkKiosk(); kk.scale.setScalar(1.45); kk.position.copy(spots[k]); kk.rotation.y = k === 'estate' ? PI : 0; sc[k].scene.add(kk); KIOSK[k] = spots[k].clone().add(new THREE.Vector3(0, 0, 1.4)); (sc[k].circles || (sc[k].circles = [])).push({ x: spots[k].x, z: spots[k].z, r: 1.45 }); sc[k].anim.push((t) => kk.userData.kiosk.update(t));
      addInter({ scene: k, pos: V(spots[k]), r: 2.3, label: () => !ST.gift ? '會員禮遇中心 · 領取迎賓禮' : '會員禮遇中心 · 查看會員權益', act: () => openLounge() }); } catch (e) { console.error('kiosk', k, e); } }
  // member reels screens beside the lounge kiosks
  { const off = (v, x, z) => v ? v.clone().add(new THREE.Vector3(x, 0, z)) : null; const spots = { city: off(W.spots.flagship, 2.8, 3.2), mall: off(ML.spots.fountain || (ML.spawn && ML.spawn.clone().add(new THREE.Vector3(0, 0, -6))), 3.8, 0) };
    const sc = { city: { scene, circles: W.circles, anim: W.anim }, mall: ML };
    for (const k in spots) if (spots[k] && sc[k] && sc[k].scene) try { const tt = buildReelTotem(); tt.position.copy(spots[k]); sc[k].scene.add(tt); (sc[k].circles || (sc[k].circles = [])).push({ x: spots[k].x, z: spots[k].z, r: .6 }); sc[k].anim.push((t) => tt.userData.update(t));
      addInter({ scene: k, pos: V(spots[k]), r: 2.2, label: () => L('會員短影音 · 看短片、玩互動、比速度', 'Member reels · watch, play and race'), act: () => openReels() }); } catch (e) { console.error('reels', k, e); } }
  // AROMAKER SKYWAY vertiport on the boulevard
  { const port = buildVertiport(); port.position.copy(CITY_PAD); port.scale.setScalar(.8); port.rotation.y = PI / 2; scene.add(port); SKY.cityPort = port;
    const taxi = buildAirTaxi(); taxi.position.set(CITY_PAD.x, .18, CITY_PAD.z); taxi.rotation.y = PI; taxi.scale.setScalar(.95); scene.add(taxi); SKY.cityTaxi = taxi; SKY.cityHome = taxi.position.clone(); SKY.cityRot = PI;
    W.circles.push({ x: CITY_PAD.x, z: CITY_PAD.z, r: 2.7 }); SKY.cityFlyers = ambientFlyers(scene, 3, 90, 60);
    W.anim.push((t, dt) => { if (!SKY.cityFlying) taxi.userData.taxi.update(t, dt || .016, 0); port.userData.port.update(t, !!FLY); SKY.cityFlyers(t, dt || .016, S.wx !== 'rain'); }); }
  addInter({ scene: 'city', pos: V(ESTATE_STOP), r: 2.6, label: () => 'AROMAKER SKYWAY · 走上停機坪即可起飛前往莊園', act: () => boardSkyway('city') });
  addInter({ scene: 'estate', pos: V(ES.spots.exit), r: 3, label: () => 'AROMAKER SKYWAY · 走上停機坪或走出大門即可飛回倫敦', act: () => boardSkyway('estate') });
  for (const P of ES.plots) addInter({ scene: 'estate', pos: () => new THREE.Vector3(P.x + 1.6 * (P.x > -10 ? 1 : -1), 0, P.z), r: 1.25, label: () => { if (P.i >= plotCap()) return `第 ${P.i + 1} 畦 · 會員解鎖`; const s = plotState(P.i); if (!s) return `第 ${P.i + 1} 畦 · 空花圃，播種`; if (s.ready) return `收成 ${s.name}`; const cared = ((farm().plots[P.i] || {}).care || []).includes(dayKey()); return `${s.name} · ${STAGE_N[s.stage]} · ${cared ? '今天已照顧' : '照顧一下'}`; }, act: () => plotAct(P.i) });
  addInter({ scene: 'estate', pos: V(ES.spots.still), r: 2.4, label: () => { const n = (farm().crops || []).length; return n ? `蒸餾 · ${n} 份收成待處理` : '銅製蒸餾器'; }, act: distill });
  addInter({ scene: 'estate', pos: V(ES.spots.seed), r: 2.2, label: () => { const F = farm(), R = F.rare || {}; return `種子舖 · 稀有種子 ${(F.seeds || 0) + (R.orris || 0) + (R.vanilla || 0)} 包`; }, act: seedShop });
  addInter({ scene: 'estate', pos: V(ES.spots.greenhouse), r: 2.4, label: () => tierIdx() >= 2 ? '溫室 · 可種植溫室植物' : '溫室 · Premier 會員可種植', act: () => say('Thomas', '莊園園丁', ['溫室裡種的是英國戶外長不好的植物：佛手柑、西西里檸檬、粉紅胡椒、茉莉、香草。', tierIdx() >= 2 ? '你是 Premier 以上會員，在任一花圃播種時就能選溫室植物。' : 'Premier 與 Private Circle 會員可以種植溫室植物。'], [{ t: '好的' }]) });
  addInter({ scene: 'estate', pos: V(ES.spots.tea), r: 2.2, label: () => '莊園茶屋', act: () => { burst(player.g.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xfff0d0, 25); say('Margaret', '莊園茶屋', ['來杯司康配伯爵茶吧。', `你的花園目前收成 ${farm().harvests || 0} 次、蒸餾出 ${(farm().essences || []).length} 份香精。`, '拜訪朋友的花園、交換插枝，會在會員雲端系統開放後啟用。'], [{ t: '謝謝' }]); } });
  addInter({ scene: 'estate', pos: V(ES.spots.lavender), r: 2.6, label: () => '薰衣草田', act: () => { burst(player.g.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xa88ae0, 40); toast('風吹過薰衣草田，空氣裡是乾淨的草本香'); } });
  // villagers
  const cr = crowds.estate, sp = (v, x, z, f, nm, role) => { const c = spawnSpecial(v, x, z, f, nm, role, cr, ES.scene); ES.circles.push({ x, z, r: .4 }); return c; };
  sp('R_grey', -4.2, 16.6, PI / 2, 'Thomas', '莊園園丁'); sp('O_sporty', -8, 20.6, 0, 'Beatrice', '種子舖'); sp('R_trench', 18.4, -6.2, -PI / 2, 'Arthur', '蒸餾師'); sp('O_travel', 9.5, 22.6, PI, 'Margaret', '莊園茶屋');
  setInterval(() => { if (cur === 'estate') syncPlots(); }, 30000);
  ES.getPlayer = () => player && player.g.position; ES.getCam = () => camera.position;
  ES.onThunder = () => { if (!AC || S.snd !== 'on' || cur !== 'estate') return; const t = AC.currentTime, b = AC.createBuffer(1, AC.sampleRate * 3, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = AC.createBufferSource(); s.buffer = b; const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160; const g = AC.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.5, t + .1); g.gain.exponentialRampToValueAtTime(.0001, t + 2.9); s.connect(lp).connect(g).connect(master); s.start(t); s.stop(t + 3); };
  let lastWx = ''; setInterval(() => { if (cur === 'estate' && ES.wxName) { const n = ES.wxName(); if (n !== lastWx) { if (lastWx) toast(`莊園天氣轉為${n}`); lastWx = n; } $('wx').textContent = n; } else if (lastWx) { lastWx = ''; $('wx').textContent = { clear: '晴', cloud: '陰', rain: '雨' }[S.wx]; } }, 1000);
  $('clock').addEventListener('click', () => { if (cur === 'estate' && ES.nextWeather) { const n = ES.nextWeather(); lastWx = n; $('wx').textContent = n; toast(`莊園天氣：${n}（點時鐘可切換）`); } });
}
// private bespoke perfumery — AI proposes, a human perfumer signs off
const BSTEP = [['review', '調香師簽核中'], ['make', '生產中'], ['ship', '已出貨'], ['done', '已送達']];
function bespokeTick() { const now = Date.now(); for (const b of ST.bespoke || []) { const i = BSTEP.findIndex(x => x[0] === b.st); const due = b.t + [120, 300, 600][i] * 1000; if (i < 3 && now > due) { b.st = BSTEP[i + 1][0]; save();
      const msg = [['lab', 'ops', `私人訂製「${b.name}」調香師簽核通過（示範模式），排入生產`], ['ops', 'cs', `私人訂製「${b.name}」完成灌裝與刻字，已出貨`], ['cs', 'ceo', `私人訂製「${b.name}」已送達，客人好評`]][i];
      ops.emit({ from: msg[0], to: msg[1], text: msg[2], kind: 'done' }); toast(`私人訂製「${b.name}」：${BSTEP[i + 1][1]}`); } } }
setInterval(bespokeTick, 15000);
const QUIZ = [['這瓶香水最常在什麼時候用？', [['日常通勤', 0], ['約會與聚餐', 1], ['晚宴與典禮', 2]]], ['你希望別人怎麼形容你？', [['明亮自在', 0], ['優雅溫柔', 1], ['神秘迷人', 2]]], ['偏愛哪個季節的空氣？', [['春夏的清透', 0], ['秋冬的溫暖', 2]]]];
const DQUIZ = [['這件作品會在什麼場合出現？', [['日常', 0], ['晚宴與典禮', 1], ['重要紀念日', 2]]], ['你想要的感覺？', [['俐落現代', 0], ['優雅古典', 1], ['大膽雕塑感', 2]]]];
const DSTYLE = { clothing: [['倫敦俐落剪裁', '結構肩線、羊毛與絲的對比，適合日常到晚宴。'], ['黃昏絲緞', '斜裁絲緞、流動垂墜，紫藤色調。'], ['雕塑晚宴服', '立體褶飾與大裙襬，舞台感。']], jewellery: [['紫藤垂墜', '細鏈串起小粒寶石，像垂下的紫藤。'], ['倫敦建築', '幾何金屬線條，取自泰晤士河橋梁。'], ['家族紀念', '可刻字的圓牌與傳承寶石。']], watch: [['極簡錶盤', '細刻度、薄錶殼、皮革錶帶。'], ['夜空錶盤', '琺瑯藍面盤與金色星點。'], ['機械鏤空', '透出機芯的鏤空結構。']] };
let bq = null;
function openBespoke() { closePanels(); bq = { step: 'cat', ans: [] }; $('pBes').classList.remove('hide'); $('scrim').classList.remove('hide'); renderBespoke(); }
function bespokeProposals() {
  const a = bq.ans.reduce((x, y) => x + y, 0), own = (t) => NOTES.map((n, i) => i).filter(i => NOTES[i][2] === t && hasNote(i));
  const pickN = (t, k) => { const pool = own(t).length ? own(t) : NOTES.map((n, i) => i).filter(i => NOTES[i][2] === t); return pool.at((a + k) % pool.length); };
  const vibe = ['清新', '柔美', '深邃'];
  return [0, 1, 2].map(k => { const ns = [pickN(0, k), pickN(1, k + (bq.ans[1] || 0)), pickN(2, k + (bq.ans[2] || 0))]; return { notes: ns, name: `${NOTES[ns[1]][0]}・${NOTES[ns[2]][0]}`, tag: ['AI 方案 A · 貼近你的收藏', 'AI 方案 B · 依問答推薦', 'AI 方案 C · 調香師風格延伸'][k], desc: `${vibe[Math.min(2, Math.round(a / 2))]}的${NOTES[ns[1]][0]}，收尾是${NOTES[ns[2]][0]}` }; });
}
const bespokeThisYear = () => (ST.bespoke || []).filter(b => b.kind && b.kind !== 'perfume' && new Date(b.t).getFullYear() === new Date().getFullYear()).length;
function bsLabel(b) { if (b.st === 'handoff') return '已轉至 aromaker.uk'; const x = BSTEP.find(y => y[0] === b.st); return x ? x[1] : ''; }
function renderBespoke() {
  const box = $('besBody'); box.innerHTML = ''; const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; box.append(e); return e; };
  const chips = (opts, fn) => { const g = h('div', 'bopts'); for (const [t, v] of opts) { const b = document.createElement('button'); b.className = 'chip'; b.textContent = t; b.onclick = () => { snd('click'); fn(v); renderBespoke(); }; g.append(b); } };
  const t = tierIdx();
  if (bq.step === 'cat') { h('div', 'bk', 'AI 禮賓 · 私人訂製諮詢'); h('div', 'bq', '今天想訂製什麼？'); h('div', 'bnote', 'AI 先陪你整理方向；正式委託、報價與付款由 aromaker.uk 處理。');
    chips([['香水 · 50 ml', 'perfume'], ['服裝設計', 'clothing'], ['珠寶設計', 'jewellery'], ['腕錶設計', 'watch']], (v) => { bq.kind = v; bq.step = 0; bq.ans = []; }); return; }
  const Q = bq.kind === 'perfume' ? QUIZ : DQUIZ;
  if (typeof bq.step === 'number' && bq.step < Q.length) { const [q, opts] = Q[bq.step]; h('div', 'bk', `AI 禮賓訪談 · ${bq.step + 1}/${Q.length}`); h('div', 'bq', q); chips(opts, (v) => { bq.ans.push(v); bq.step++; }); return; }
  if (bq.kind === 'perfume') {
    if (!bq.pick) { h('div', 'bk', 'AI 調香研究室 · 三個方案'); h('div', 'bnote', '依你的問答與收集的香氣精華提出，選一個帶到 AI 調香師');
      for (const pr of bespokeProposals()) { const c = h('button', 'bprop'); c.innerHTML = `<span class="bb">${bottleSVGn(pr.notes, false)}</span><span class="bt2"><small></small><b></b><em></em></span>`; c.querySelector('small').textContent = pr.tag; c.querySelector('b').textContent = `「${pr.name}」`; c.querySelector('em').textContent = pr.desc; c.onclick = () => { bq.pick = pr; snd('click'); renderBespoke(); }; } return; }
    const pr = bq.pick; h('div', 'bk', '訂製香水 · 官方售價'); const c = h('div', 'bsum'); c.innerHTML = `<span class="bb">${bottleSVGn(pr.notes, false)}</span><span class="bt2"><b></b><em></em><strong></strong></span>`; c.querySelector('b').textContent = `「${pr.name}」50 ml`; c.querySelector('em').textContent = pr.desc; c.querySelector('strong').textContent = `Eau de Parfum ${GBP(PERFUME_PRICE.edp)} · Extrait ${GBP(PERFUME_PRICE.extrait)}`;
    h('div', 'bnote', 'AI 調香師會再確認濃度、過敏原與刻字，付款與出貨由 aromaker.uk 處理。');
    const go = h('button', 'cta gold', '帶著配方前往 AI 調香師'); go.style.width = '100%';
    go.onclick = () => { const f = issueFormula(pr.notes, pr.name); ST.bespoke = ST.bespoke || []; ST.bespoke.unshift({ id: f.cert, kind: 'perfume', name: pr.name, notes: pr.notes, t: Date.now(), st: 'handoff' }); save();
      ops.emit({ from: 'cs', to: 'lab', text: `客人帶著配方「${pr.name}」前往 aromaker.uk AI 調香師`, kind: 'task' }); closeBespoke(); makeReal(f); };
    return;
  }
  const [cname, fees] = DFEE[bq.kind];
  if (bq.pickD === undefined) { h('div', 'bk', `AI 設計師 · ${cname}三個方向`); h('div', 'bnote', '依你的回答提出，選一個帶到設計工坊');
    DSTYLE[bq.kind].forEach(([n, d], i) => { const c = h('button', 'bprop'); c.innerHTML = '<span class="bt2"><small></small><b></b><em></em></span>'; c.querySelector('small').textContent = `方向 ${'ABC'[i]}`; c.querySelector('b').textContent = n; c.querySelector('em').textContent = d; c.onclick = () => { bq.pickD = i; snd('click'); renderBespoke(); }; }); return; }
  const [dn, dd] = DSTYLE[bq.kind][bq.pickD];
  h('div', 'bk', `${cname}設計委託 · 官方設計費`); h('div', 'bq', `「${dn}」`); h('div', 'bnote', dd);
  const tb = h('table', 'dfee'); tb.innerHTML = '<tr><th>訪客</th><th>Stylish</th><th>Premier</th><th>Private Circle</th></tr><tr>' + fees.map((f, i) => `<td class="${i === t ? 'me' : ''}">${GBP(f)}</td>`).join('') + '</tr>';
  h('div', 'mperk', t >= 3 ? '你是 Private Circle：依入會時議定的年度訂製計畫進行。' : t === 2 ? `你是 Premier：年繳會員每年 2 份設計簡報（各含 1 次修改）與 2 次 20 分鐘線上審閱；月繳會員連續付款 3 個月解鎖第 1 份、9 個月解鎖第 2 份。今年已透過世界送出 ${bespokeThisYear()} 份。` : t === 1 ? `你是 Stylish：每件 ${GBP(fees[1])}（會員設計費）。` : `訪客每件 ${GBP(fees[0])}；加入 Stylish 即享會員設計費。`);
  h('div', 'bnote', '設計費為每件、含適用增值稅。實體打樣、生產 CAD、版型、材料、製作與運送另外報價。');
  const go = h('button', 'cta gold', '帶著設計方向前往設計工坊'); go.style.width = '100%';
  go.onclick = async () => { const brief = `AROMAKER ${cname}設計委託\n方向：${dn}\n${dd}\n場合：${DQUIZ[0][1].find(x => x[1] === bq.ans[0])[0]} · 感覺：${DQUIZ[1][1].find(x => x[1] === bq.ans[1])[0]}`; await copyText(brief);
    ST.bespoke = ST.bespoke || []; ST.bespoke.unshift({ id: 'AD' + Date.now().toString(36).toUpperCase().slice(-5), kind: bq.kind, name: `${cname} · ${dn}`, t: Date.now(), st: 'handoff', fee: fees[t] }); save();
    ops.emit({ from: 'cs', to: 'ops', text: `客人帶著${cname}設計方向「${dn}」前往 aromaker.uk 設計工坊`, kind: 'task' }); closeBespoke(); toast('設計方向已複製，貼到設計工坊即可開始'); openExternal(UK + '/?view=atelier'); };
  const back = h('button', 'cta dark', '換個方向'); back.style.width = '100%'; back.style.marginTop = '8px'; back.onclick = () => { bq.pickD = undefined; renderBespoke(); };
}
function closeBespoke() { $('pBes').classList.add('hide'); $('scrim').classList.add('hide'); }
// AROMAKER 調香團隊作品 (house works, clearly labelled as the brand's own) shown beside members' own formulas
const HOUSE_WORKS = [['Wisteria Lane No.07', [4, 5, 10], 'Rosa · AROMAKER 香氛研發實驗室'], ['倫敦黃昏', [0, 7, 9], 'Olivier · AROMAKER 首席調香師'], ['泰晤士雨後', [2, 6, 10], 'Rosa · AROMAKER 香氛研發實驗室'], ['科茲窩玫瑰', [3, 5, 11], 'Olivier · AROMAKER 首席調香師'], ['夜間藝廊', [1, 7, 8], 'AROMAKER 調香團隊']];
const WALL_SLOTS = [0, 1, 3, 6];
// member panel
let memTab = 'card';
function openMember(tab) { if (tab) memTab = tab; closePanels(); $('pMember').classList.remove('hide'); $('scrim').classList.remove('hide'); renderMember(); snd('click'); }
function renderMember() {
  document.querySelectorAll('#memTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === memTab));
  const box = $('memBody'); box.innerHTML = ''; const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; box.append(e); return e; };
  const ti = tierIdx(), T0 = TIERS[ti], r = rankOf(xpNow());
  if (memTab === 'perks') {
    const ti2 = tierIdx(); h('div', 'bk', "AROMAKER 會員禮遇 · Members' Privileges");
    h('div', 'bnote', memberActive() ? `你目前是 ${TIERS[ti2][0]}。以下權益以 AROMAKER 官方會員方案為準。` : '你目前以訪客身分遊玩。以下是 AROMAKER 官方會員方案的權益，加入後在倫敦世界也會同步升級。');
    const PLANS = [
      { k: 1, n: 'Stylish', p: '£290／年 · 或 £29／月', c: 'pk1', f: ['AI 私人造型秘書（服務啟用時）', '私人收藏、線上會員沙龍與經審核的引介', '服裝、珠寶、腕錶設計簡報享會員價（自啟用起）', '創作者申請資格'], w: ['莊園花圃 8 畦', '每月 1 顆稀有種子', '調香師之牆展出 1 件', '配方證書不限份數'] },
      { k: 2, n: 'Premier', p: '£990／年 · 或 £99／月', c: 'pk2', f: ['包含 Stylish 全部數位權益', '編號個人會員 Passport（符合資格期間）', '每會員年 2 份訂製設計簡報，各含 1 次修改', '每會員年 2 次 20 分鐘線上設計審閱', '線上個人服務請求優先處理'], w: ['莊園花圃 12 畦', '每月 3 顆稀有種子', '解鎖莊園玻璃溫室', '調香師之牆展出 3 件'] },
      { k: 3, n: 'Private Circle', p: '£3,600 起／年 · 邀請制', c: 'pk3', f: ['包含 Premier 全部數位權益', '入會前議定年度專屬服務計畫：專屬時數、工坊協調與交付內容', '實體製作另行報價', '策展與引介偏好於年度簡報中議定，引介需雙方同意'], w: ['莊園花圃 24 畦', '每月 6 顆稀有種子', '解鎖莊園玻璃溫室', '調香師之牆展出 6 件'] },
    ];
    for (const P of PLANS) { const c = h('div', `pkcard ${P.c}${ti2 === P.k ? ' on' : ''}`);
      c.innerHTML = `<div class="pkh"><b></b><span></span>${ti2 === P.k ? '<em>你的方案</em>' : ''}</div><div class="pkp"></div><ul class="pkf"></ul><div class="pkw">倫敦世界禮遇</div><ul class="pkg"></ul>`;
      c.querySelector('b').textContent = P.n; c.querySelector('.pkh span').textContent = 'AROMAKER MEMBERSHIP'; c.querySelector('.pkp').textContent = P.p;
      for (const f of P.f) { const li = document.createElement('li'); li.textContent = f; c.querySelector('.pkf').append(li); } for (const f of P.w) { const li = document.createElement('li'); li.textContent = f; c.querySelector('.pkg').append(li); } }
    h('div', 'bnote', '三種會員目前皆為線上服務，不含實體門市預約與實體活動；實體商品與配送另行購買。月繳 Premier 的設計簡報於連續付款滿 3 個月與 9 個月後開放，年繳自啟用起適用。');
    { const row = h('div', 'mlinks'); const a2 = document.createElement('a'); a2.className = 'cta gold'; a2.textContent = memberActive() ? '管理會員方案' : '查看並加入會員'; a2.href = siteUrl(memberActive() ? '/membership' : '/membership-guide'); a2.target = onSite ? '_self' : '_blank'; a2.rel = 'noopener'; row.append(a2); if (!MEM.user) { const b2 = document.createElement('a'); b2.className = 'cta dark'; b2.textContent = '會員登入'; b2.href = siteUrl('/login'); b2.target = onSite ? '_self' : '_blank'; b2.rel = 'noopener'; row.append(b2); } }
  } else if (memTab === 'card') {
    const card = h('div', `mcard t${ti}`); card.innerHTML = `<div class="mt"><svg viewBox="0 0 46 60" width="20" height="26"><use href="#em"/></svg><span>AROMAKER LONDON</span></div><div class="mn"></div><div class="mtier"></div><div class="mno"></div>`;
    card.querySelector('.mn').textContent = ST.nick || (MEM.user && MEM.user.name) || '倫敦訪客'; card.querySelector('.mtier').textContent = `${T0[0]} · ${T0[1]}`; card.querySelector('.mno').textContent = `No. ${memberCode()}`;
    const st = h('div', 'mstats'); st.innerHTML = `<div><b></b><span>A 點數</span></div><div><b></b><span>配方證書</span></div><div><b></b><span>遊戲等級</span></div>`; const bs = st.querySelectorAll('b'); bs[0].textContent = ptsBalance().toLocaleString(); bs[1].textContent = String((ST.formulas || []).length); bs[2].textContent = `Lv.${r + 1}`;
    if (MEM.user && MEM.user.role === 'admin') { const box = h('div', 'mprog', '倫敦世界數據（近 7 天）：讀取中…'); trpcGet('world.stats').then((r) => { const f = r && r.funnel; if (!f) { box.textContent = '倫敦世界數據：暫時無法讀取'; return; } const ph = r.events.enter ? (r.events.enter.phone || 0) : 0; box.textContent = `倫敦世界數據（近 7 天）· 進入 ${f.enter} 次（手機 ${ph}）· 停留 1 分鐘 ${f.stay1mPct}% · 3 分鐘 ${f.stay3mPct}% · 10 分鐘 ${f.stay10mPct}% · 問 AI ${f.askPct}% · 加入購物袋 ${f.bagAddPct}% · 開始結帳 ${f.checkoutPct}%`; }).catch(() => { box.textContent = '倫敦世界數據：暫時無法讀取'; }); }
    { // one line first; the full rules stay one tap away
      const d = document.createElement('details'); d.className = 'bnote ptsRules';
      d.innerHTML = `<summary>${L('在 aromaker.com 買官方商品就能累積 A 點數（3–10%），下次折抵最多 20%。', 'Earn A points (3–10%) on official aromaker.com purchases and use them for up to 20% off next time.')} <u>${L('完整規則', 'Full rules')}</u></summary><p>${L('A 點數：只由 aromaker.com 已付款的官方商品訂單產生（訪客 3%、Stylish 5%、Premier 8%、Private Circle 10%，1 點 = £0.01），付款 14 天後可用、12 個月後到期；只能折抵官方現貨商品，單筆最多 20%，不能折抵會員費、設計委託費與訂製香水；退款時一併扣回。遊玩不會產生 A 點數。', 'A points come only from paid official orders on aromaker.com (guest 3%, Stylish 5%, Premier 8%, Private Circle 10%; 1 point = £0.01). They can be used 14 days after payment and expire after 12 months. They work only on official in-stock pieces, up to 20% of an order, not on membership fees, design commissions or bespoke perfume, and are taken back if an order is refunded. Playing never earns A points.')}</p>`;
      box.append(d); }
    if (MEM.user && (PTS.pending || PTS.expiringSoon)) h('div', 'mprog', `A 點數：${PTS.pending ? `${PTS.pending.toLocaleString()} 點鑑賞期中（付款 14 天後可用）` : ''}${PTS.pending && PTS.expiringSoon ? ' · ' : ''}${PTS.expiringSoon ? `${PTS.expiringSoon.toLocaleString()} 點將在 30 天內到期` : ''}`);
    if (MEM.user && memberActive()) h('div', 'mprog', `已登入 ${MEM.user.email || MEM.user.name || ''} · 會員方案與遊戲權益同步`);
    else if (MEM.user) h('div', 'mprog', `已登入，但目前沒有有效的會員方案（${MEM.status}）。加入 Stylish 即可使用線上會員沙龍、AI 造型秘書與設計簡報會員價。`);
    else h('div', 'mprog', onSite ? '尚未登入。登入 AROMAKER 會員後，遊戲等級與權益會依你的會員方案同步。' : '會員方案同步只在 www.aromaker.com 進行，這裡以訪客身分遊玩。');
    { const row = h('div', 'mlinks'); const link = (txt, path, cls) => { const a2 = document.createElement('a'); a2.className = 'cta ' + cls; a2.textContent = txt; a2.href = siteUrl(path); a2.target = onSite ? '_self' : '_blank'; a2.rel = 'noopener'; row.append(a2); };
      if (!MEM.user) link('會員登入', '/login', 'dark');
      link(memberActive() ? '管理會員方案' : '查看會員方案', '/membership', 'gold'); }
    h('div', 'mperk', ['訪客：可探索全部公開場景、香料莊園 4 格花圃、保存 1 份配方；設計委託適用訪客設計費。', 'Stylish：線上會員沙龍與 Circle 引介、AI 造型秘書、私人收藏、會員設計費、莊園 8 格花圃。', 'Premier：Stylish 全部權益、編號 Passport、每年 2 份設計簡報（各含 1 次修改）與 2 次 20 分鐘線上審閱、莊園 12 格花圃與溫室。', 'Private Circle：Premier 全部權益、年度專屬訂製計畫、私人線上引介、私人圍牆花園 24 格。'][ti] + ' A 點數回饋將於下一階段開放。');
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
    if (ST.perfume && !(ST.formulas || []).length) add(bottleSVGn(ST.perfume.notes, false), `「${ST.perfume.name}」`, '調香吧作品');
    for (const f of ST.formulas || []) add(bottleSVGn(f.notes, false), `「${f.name}」`, `配方證書 ${f.cert}`);
    for (const b of ST.bespoke || []) if (b.notes && b.kind !== 'perfume') add(bottleSVGn(b.notes, false), `「${b.name}」`, `私人訂製 · ${bsLabel(b)}`);
    for (const t of (ST.twins || []).slice(0, 24)) add(`<div class="vtw" style="background:${t.col}">🛍️</div>`, t.n, `數位分身 No.${String(t.no).padStart(4, '0')}`);
    if (!g.children.length) h('div', 'bnote', '還沒有收藏。調一瓶香水，或在購物中心買下第一件單品，它的數位分身就會出現在這裡。');
    h('div', 'mperk', `珍藏香水瓶 ${(ST.vault || []).filter(Boolean).length}/9 · 品牌照片 ${ST.photos || 0} 張 · 香氣精華 ${ST.orbs.reduce((a, b) => a + b, 0)}/12`);
  } else if (memTab === 'wall') {
    h('div', 'bk', '調香師之牆 · 購物中心中庭'); const slots = WALL_SLOTS[ti], mine = (ST.formulas || []).slice(0, slots);
    h('div', 'bnote', slots ? `你的方案可展出 ${slots} 件配方。展出作品會附上配方證書編號與莊園產地。` : '訪客可以觀賞與收藏作品；加入 Stylish 即可展出自己的配方。');
    for (const f of mine) { const c = h('div', 'wcard'); c.innerHTML = `<div class="vb">${bottleSVGn(f.notes, false)}</div><div class="t"><b></b><br><span></span></div>`; c.querySelector('b').textContent = `「${f.name}」`; c.querySelector('span').textContent = `${f.by} · ${f.cert}${f.origin ? ' · ' + f.origin : ''}`; }
    if (slots && !mine.length) h('div', 'bnote', '你還沒有配方。到調香吧完成第一瓶，就能掛上這面牆。');
    h('div', 'bk', 'AROMAKER 調香團隊作品'); ST.saved = ST.saved || [];
    for (const [n, notes, by] of HOUSE_WORKS) { const c = h('div', 'wcard'); const on = ST.saved.includes(n); c.innerHTML = `<div class="vb">${bottleSVGn(notes, false)}</div><div class="t"><b></b><br><span></span></div><button class="cta ${on ? 'dark' : 'gold'}"></button>`; c.querySelector('b').textContent = `「${n}」`; c.querySelector('span').textContent = `${by} · ${notes.map(k => NOTES[k][0]).join(' · ')}`;
      const b = c.querySelector('button'); b.textContent = on ? '已收藏' : '收藏'; b.onclick = () => { const i = ST.saved.indexOf(n); if (i < 0) ST.saved.push(n); else ST.saved.splice(i, 1); save(); snd('click'); renderMember(); }; }
    h('div', 'bnote', '每季由真人調香師從展出作品中評選限量款。入選的配方創作者與 AROMAKER 簽訂創作者合約後，依限量款實際售出瓶數，獲得每瓶淨售價 5% 的設計分潤（創作收入，不是投資報酬）。');
  } else if (memTab === 'orders') {
    h('div', 'bk', '私人訂製'); if (!(ST.bespoke || []).length) h('div', 'bnote', '尚未預約。到 A 塔 8F 的私人訂製諮詢室，或按下方按鈕。');
    for (const b of ST.bespoke || []) { const c = h('div', 'ord'); c.innerHTML = '<div class="oh"><b></b><span></span></div><small></small>'; c.querySelector('b').textContent = `「${b.name}」${b.engrave ? ' · 刻字：' + b.engrave : ''}`; c.querySelector('span').textContent = bsLabel(b); c.querySelector('small').textContent = `${new Date(b.t).toLocaleDateString('zh-TW')}${b.st === 'handoff' ? ' · 委託進度請在 aromaker.uk 帳戶查看' : ''}`; }
    const bk = h('button', 'cta dark', '預約私人訂製'); bk.style.width = '100%'; bk.onclick = () => { if (cur === 'office') openBespoke(); else { closePanels(); toast('私人訂製諮詢室在 A 塔 8F AI 總部，跟著導引前往'); } };
    h('div', 'bk', '官方訂單'); h('div', 'bnote', '在 aromaker.com 與 aromaker.uk 完成的訂單，請到各網站的會員帳戶查看。');
    { const row = h('div', 'mlinks'); for (const [txt, url] of [['aromaker.com 訂單', siteUrl('/members')], ['aromaker.uk 訂單', UK + '/track']]) { const a2 = document.createElement('a'); a2.className = 'cta dark'; a2.textContent = txt; a2.href = url; a2.target = '_blank'; a2.rel = 'noopener'; row.append(a2); } }
  } else if (memTab === 'invite') {
    const code = memberCode(); h('div', 'bk', '邀請好友'); const cd = h('div', 'icode', code);
    h('div', 'mperk', '把邀請碼分享給朋友，一起逛倫敦世界、拜訪彼此的香料莊園。邀請獎勵將隨會員雲端系統開放。');
    const sh = h('button', 'cta gold', '分享邀請'); sh.style.width = '100%';
    sh.onclick = async () => { const text = `我在逛 AROMAKER LONDON 的倫敦時尚世界，一起來！邀請碼 ${code}`; try { if (navigator.share) await navigator.share({ title: 'AROMAKER LONDON', text }); else { await navigator.clipboard.writeText(text); toast('邀請文字已複製'); } } catch (e) { toast('邀請碼：' + code); } };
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
const PANELS = ['pMap', 'pSet', 'pShop', 'pMember', 'pBes', 'pFit', 'pQuick', 'pAsk', 'pReel'];
function panelOpen() { return PANELS.some(p => !$(p).classList.contains('hide')); }
function togglePanel(id) { const open = $(id).classList.contains('hide'); closePanels(); if (open) { $(id).classList.remove('hide'); $('scrim').classList.remove('hide'); document.body.classList.add('sheet'); if (id === 'pMap') { mapTab = cur === 'estate' ? 'estate' : 'world'; drawMap(); } if (id === 'pSet') syncSet(); snd('click'); } }
function closePanels() { try { $('reelVid').pause(); } catch (e) { } PANELS.forEach(p => $(p).classList.add('hide')); $('scrim').classList.add('hide'); document.body.classList.remove('sheet'); }
document.querySelectorAll('[data-close]').forEach(b => b.onclick = closePanels); $('scrim').onclick = closePanels;
$('bMap').onclick = () => togglePanel('pMap'); $('bSet').onclick = () => togglePanel('pSet');

function seg(id, key, fn) { $(id).querySelectorAll('button').forEach(b => b.onclick = () => { S[key] = b.dataset.v; syncSet(); fn && fn(); save(); }); }
function syncSet() { for (const [id, k] of [['sView', 'view'], ['sLook', 'look'], ['sLang', 'lang'], ['sTime', 'tsrc'], ['sChar', 'char'], ['sAcc', 'acc'], ['sWx', 'wxMode'], ['sQ', 'q'], ['sSnd', 'snd']]) $(id).querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === S[k])); }
seg('sChar', 'char', () => { if (player) spawnPlayer(); });
seg('sView', 'view', () => { snapCam = true; }); seg('sLook', 'look', () => { lookT = 0; }); seg('sLang', 'lang', () => { applyLang(); trScan(); }); seg('sTime', 'tsrc', () => { S.t = realHour(); applyTime(S.t); fetchWeather(true); }); seg('sAcc', 'acc', applyAccent); seg('sWx', 'wxMode', () => { if (S.wxMode === 'live') fetchWeather(true); else S.wx = S.wxMode; applyTime(S.t); if (cur === 'estate' && ES.setWeather) { ES.setWeather(S.wx === 'rain' ? 'rain' : S.wx === 'cloud' ? 'overcast' : 'clear'); $('wx').textContent = ES.wxName(); } }); seg('sQ', 'q', applyQuality); seg('sSnd', 'snd', () => { if (AC) master.gain.value = S.snd === 'on' ? .9 : 0; });
$('bReset').onclick = () => { ST = { talked: false, orbs: Array(12).fill(0), bouquet: false, sky: false, office: false, badge: false, wish: [], cart: [], bags: 0, ch: 0, rank: 0, vault: Array(9).fill(0), photos: 0, intro: true }; orbs.forEach(o => o.g.visible = true); VAULT.forEach(v => v.g.visible = true); lastXp = null; S.char = 'black'; if (player) spawnPlayer(); renderQuests(); save(); toast('遊戲進度已重設'); };
$('bTitle').onclick = () => { closePanels(); toTitle(); };
function applyAccent() { const a = goldTint[S.acc]; for (const m of W.gold) m.color.setHex(a[0]); document.documentElement.style.setProperty('--gold', a[1]); document.documentElement.style.setProperty('--gold2', a[2]); }
function applyQuality() { const q = QUAL[S.q]; GOV.dpr = 0; GOV.downs = 0; GOV.aoOff = false; resize(); sun.shadow.mapSize.set(q.sh, q.sh); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } applyNpcCount(); }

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
  ['露天咖啡座', 'city', 12, 18, PI / 2], ['大道盡頭觀景', 'city', 6, -36, PI], ['左側精品拱廊', 'city', -19, 12, -PI / 2], ['右側精品拱廊', 'city', 19, -24, PI / 2], ['總部大樓 1F 大廳', 'lobby'], ['AI 總部辦公室 8F', 'office'], ['AROMAKER 購物中心', 'mall'], ['科茲窩香料莊園', 'estate'],
];
function drawCityMap() {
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
/* ---------------- integrated world map: overview · London · Cotswolds estate ---------------- */
let mapTab = 'world';
const ESTATE_POIS = [['莊園入口 · 專車站', 0, 30.6, PI], ['我的花園', -3.9, 7.5, -PI / 2], ['薰衣草田', 6, 10, -PI / 2], ['蒸餾穀倉', 21, -5.6, PI], ['種子舖', -8, 22.4, PI], ['莊園茶屋', 9.5, 21.6, PI], ['玻璃溫室', -16.8, -15.6, PI], ['天鵝池塘', -18.4, 6, -PI / 2], ['噴泉庭院', 0, -4.4, PI], ['莊園主屋露台', 0, -15.4, PI], ['涼亭', -24, 18.5, -PI / 2]];
const WORLD_PINS = () => [
  { k: 'city', n: '紫藤大道', sub: 'Wisteria Boulevard · 倫敦', x: .68, y: .47, p: POIS[0], ic: 'street' },
  { k: 'lobby', n: 'AROMAKER 總部大樓', sub: '1F 大廳 · 8F AI 總部', x: .84, y: .25, p: POIS.find(q => q[1] === 'lobby'), ic: 'tower', alt: POIS.find(q => q[1] === 'office') },
  { k: 'mall', n: '泰晤士河畔購物中心', sub: '旗艦精品 · 購物', x: .82, y: .72, p: POIS.find(q => q[1] === 'mall'), ic: 'mall' },
  { k: 'estate', n: '科茲窩香料莊園', sub: 'AROMAKER Estate · Cotswolds', x: .2, y: .45, p: POIS.find(q => q[1] === 'estate'), ic: 'manor' },
];
const curRegion = () => cur === 'estate' ? 'estate' : cur === 'mall' ? 'mall' : (cur === 'lobby' || cur === 'office' || cur === 'cabin') ? 'lobby' : 'city';
function mapIcon(g, ic, x, y, s = 1) {
  g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = '#f1dfb4'; g.strokeStyle = '#10302a'; g.lineWidth = 1.5;
  if (ic === 'tower') { g.fillRect(-7, -22, 14, 26); g.strokeRect(-7, -22, 14, 26); g.fillRect(-3, -30, 6, 8); for (let i = 0; i < 4; i++) { g.fillStyle = '#10302a'; g.fillRect(-4, -18 + i * 5, 3, 2); g.fillRect(1, -18 + i * 5, 3, 2); } }
  else if (ic === 'mall') { g.beginPath(); g.moveTo(-14, 4); g.lineTo(-14, -10); g.quadraticCurveTo(0, -22, 14, -10); g.lineTo(14, 4); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#10302a'; g.fillRect(-3, -6, 6, 10); }
  else if (ic === 'manor') { g.fillRect(-16, -10, 32, 14); g.strokeRect(-16, -10, 32, 14); g.beginPath(); g.moveTo(-17, -10); g.lineTo(-10, -19); g.lineTo(-3, -10); g.moveTo(3, -10); g.lineTo(10, -19); g.lineTo(17, -10); g.fill(); g.stroke(); g.fillStyle = '#10302a'; for (const x of [-12, -6, 4, 10]) g.fillRect(x, -6, 3, 4); g.fillRect(-2, -4, 4, 8); }
  else { g.beginPath(); for (let i = 0; i < 3; i++) { g.rect(-14 + i * 10, -12 + (i % 2) * 4, 8, 16 - (i % 2) * 4); } g.fill(); g.stroke(); }
  g.restore();
}
function drawWorldMap() {
  const cv = $('mapCv'), g = cv.getContext('2d'), w = cv.width, h = cv.height, R = (a, b) => a + Math.random() * (b - a); cv._hits = [];
  // land
  const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#5f7a45'); bg.addColorStop(.5, '#6e8a50'); bg.addColorStop(1, '#55703f'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Cotswold patchwork fields on the west
  for (let i = 0; i < 160; i++) { const x = rnd() * w * .5, y = rnd() * h, fw = 30 + rnd() * 60, fh = 22 + rnd() * 50; g.save(); g.translate(x, y); g.rotate((rnd() - .5) * .5); g.fillStyle = rnd() < .75 ? `hsl(${84 + rnd() * 20},${24 + rnd() * 12}%,${38 + rnd() * 12}%)` : `hsl(${48 + rnd() * 8},${30 + rnd() * 10}%,${58 + rnd() * 8}%)`; g.fillRect(-fw / 2, -fh / 2, fw, fh); g.strokeStyle = 'rgba(40,62,30,.7)'; g.lineWidth = 2; g.strokeRect(-fw / 2, -fh / 2, fw, fh); g.restore(); }
  for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(40,66,32,.75)'; g.beginPath(); g.arc(rnd() * w * .5, rnd() * h, 3 + rnd() * 4, 0, 7); g.fill(); }
  // London: urban area and the Thames
  const ug = g.createRadialGradient(w * .74, h * .44, 20, w * .74, h * .44, w * .32); ug.addColorStop(0, 'rgba(196,186,168,.95)'); ug.addColorStop(.7, 'rgba(170,165,150,.75)'); ug.addColorStop(1, 'rgba(170,165,150,0)'); g.fillStyle = ug; g.fillRect(w * .4, 0, w * .6, h);
  for (let i = 0; i < 700; i++) { const a = rnd() * 7, d = Math.sqrt(rnd()) * w * .27, x = w * .74 + Math.cos(a) * d, y = h * .44 + Math.sin(a) * d * .9; g.fillStyle = `rgba(${120 + rnd() * 50},${115 + rnd() * 40},${105 + rnd() * 40},.55)`; g.fillRect(x, y, 4 + rnd() * 8, 3 + rnd() * 6); }
  g.strokeStyle = '#5f8fae'; g.lineWidth = 16; g.lineCap = 'round'; g.beginPath(); g.moveTo(w * .42, h * .78); g.bezierCurveTo(w * .55, h * .5, w * .62, h * .78, w * .74, h * .6); g.bezierCurveTo(w * .84, h * .46, w * .9, h * .7, w + 10, h * .58); g.stroke();
  g.strokeStyle = 'rgba(220,235,245,.45)'; g.lineWidth = 3; g.stroke();
  // parks
  for (const [x, y, r] of [[.8, .36, 22], [.66, .3, 16], [.88, .5, 14]]) { g.fillStyle = '#6f9150'; g.beginPath(); g.ellipse(w * x, h * y, r * 1.4, r, 0, 0, 7); g.fill(); }
  // Cotswold hills shading
  for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(255,250,220,.12)'; g.lineWidth = 2; g.beginPath(); g.ellipse(w * .2, h * .45, 60 + i * 26, 34 + i * 16, -.2, PI * 1.05, PI * 1.95); g.stroke(); }
  // route between the estate and London
  const P = WORLD_PINS(), E = P[3], C = P[0];
  g.shadowColor = '#8fe8ff'; g.shadowBlur = 12; g.setLineDash([14, 8]); g.strokeStyle = '#8fe8ff'; g.lineWidth = 5; g.beginPath(); g.moveTo(w * E.x + 24, h * E.y + 4); g.bezierCurveTo(w * .36, h * .62, w * .5, h * .3, w * C.x - 18, h * C.y + 6); g.stroke(); g.setLineDash([]); g.shadowBlur = 0;
  g.fillStyle = 'rgba(8,30,38,.9)'; g.beginPath(); g.roundRect(w * .33, h * .2, 236, 38, 19); g.fill(); g.fillStyle = '#f1dfb4'; g.font = '700 19px "Noto Sans TC"'; g.textAlign = 'center'; g.fillStyle = '#8fe8ff'; g.fillText('SKYWAY 空中計程車 · 18 分', w * .33 + 118, h * .2 + 26);
  // planned long-distance lines leaving the map
  for (const [x0, y0, x1, y1, t1, t2, c] of [[w * .9, h * .78, w - 8, h * .97, '→ 法國格拉斯', 'HYPERLOOP 歐洲線 · 規劃中', '#f0a6ff'], [w * .9, h * .2, w - 8, h * .02, '↗ 台北 · 香意國際', '亞軌道航班 · 規劃中', '#ffd27a'], [w * .2, h * .2, w * .14, 6, '↑ 蘇格蘭高地', 'MAGLEV 北線 · 規劃中', '#9dffb0']]) { g.setLineDash([6, 8]); g.strokeStyle = c; g.lineWidth = 3; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]); const lx = Math.min(w - 120, Math.max(120, x1 - 20)), ly = y1 < h / 2 ? Math.max(y1 + 40, 70) : y1 - 40; g.textAlign = 'center'; g.font = '700 17px "Noto Sans TC"'; g.lineWidth = 5; g.strokeStyle = 'rgba(8,30,38,.9)'; g.strokeText(t1, lx - 40, ly); g.fillStyle = c; g.fillText(t1, lx - 40, ly); g.font = '500 13px "Noto Sans TC"'; g.strokeText(t2, lx - 40, ly + 18); g.fillStyle = '#e8f8ff'; g.fillText(t2, lx - 40, ly + 18); }
  // region titles
  g.textAlign = 'center'; g.fillStyle = 'rgba(255,247,228,.9)'; g.font = 'italic 600 50px "Cormorant Garamond", serif'; g.fillText('Cotswolds', w * .2, h * .1); g.fillText('London', w * .78, h * .1);
  g.font = '600 19px "Noto Sans TC"'; g.fillStyle = 'rgba(255,247,228,.75)'; g.fillText('科茲窩鄉間', w * .2, h * .1 + 28); g.fillText('倫敦市區', w * .78, h * .1 + 28);
  // compass
  g.save(); g.translate(w - 52, h - 56); g.strokeStyle = '#f1dfb4'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 24, 0, 7); g.stroke(); g.fillStyle = '#f1dfb4'; g.beginPath(); g.moveTo(0, -22); g.lineTo(6, 0); g.lineTo(0, 6); g.lineTo(-6, 0); g.fill(); g.font = '600 13px serif'; g.fillText('N', 0, -30); g.restore();
  // pins with live status
  const here = curRegion(), orbN = ST.orbs.reduce((a, b) => a + b, 0);
  const status = { city: `香氣精華 ${orbN}/12`, lobby: 'AI 調香研究室 · 會員中心', mall: `已購 ${ST.bags || 0} 件`, estate: `${ES.wxName ? '天氣 ' + ES.wxName() + ' · ' : ''}花圃 ${Math.min(plotCap(), 24)}/24${(farm().plots || []).some((q, i) => { const st = q && plotState(i); return st && st.ready; }) ? ' · 有作物可收成' : ''}` };
  for (const pin of P) { const x = w * pin.x, y = h * pin.y;
    if (pin.k === here) { const t = performance.now() / 600; g.strokeStyle = `rgba(241,223,180,${.5 + .4 * Math.sin(t)})`; g.lineWidth = 3; g.beginPath(); g.arc(x, y - 8, 34 + 4 * Math.sin(t), 0, 7); g.stroke(); }
    g.fillStyle = 'rgba(16,48,42,.88)'; g.beginPath(); g.arc(x, y - 8, 28, 0, 7); g.fill(); g.strokeStyle = '#d8bb82'; g.lineWidth = 2; g.stroke(); mapIcon(g, pin.ic, x, y, .95);
    g.font = '700 25px "Noto Sans TC"'; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = 'rgba(16,48,42,.9)'; g.strokeText(pin.n, x, y + 48); g.fillStyle = '#fff7e4'; g.fillText(pin.n, x, y + 48);
    g.font = '500 17px "Noto Sans TC"'; g.lineWidth = 5; g.strokeText(pin.sub, x, y + 72); g.fillStyle = '#e9dcbd'; g.fillText(pin.sub, x, y + 72);
    const st = status[pin.k]; g.font = '700 17px "Noto Sans TC"'; const tw = g.measureText(st).width + 22; g.fillStyle = 'rgba(216,187,130,.94)'; g.beginPath(); g.roundRect(x - tw / 2, y + 82, tw, 30, 15); g.fill(); g.fillStyle = '#10302a'; g.fillText(st, x, y + 103);
    if (pin.k === here) { g.fillStyle = '#c0392b'; g.font = '700 18px "Noto Sans TC"'; g.lineWidth = 4; g.strokeStyle = '#fff7e4'; g.strokeText('● 你在這裡', x, y - 48); g.fillText('● 你在這裡', x, y - 48); }
    cv._hits.push({ x, y: y - 8, r: 44, act: () => { if (pin.k === 'estate' && cur === 'city') { closePanels(); skyway('city', 'estate'); } else if (pin.k === 'city' && cur === 'estate') { closePanels(); skyway('estate', 'city'); } else travel(pin.p); } }); }
  $('mapInfo').textContent = '點地點圖示直接前往 · 切換上方分頁看倫敦市區或莊園的詳細地圖';
}
function drawEstateMap() {
  const cv = $('mapCv'), g = cv.getContext('2d'), w = cv.width, h = cv.height; cv._hits = [];
  const s = Math.min(w / 72, h / 72) * .98, ox = w / 2, oy = h / 2 + 4, X = (x) => ox + x * s, Z = (z) => oy + z * s;
  g.fillStyle = '#5f7a45'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#6f9150'; g.fillRect(X(-34), Z(-34), 68 * s, 68 * s);
  for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.03)'; g.fillRect(X(-18 + i * 3.6), Z(-17.5), 3.6 * s, 14.5 * s); }
  const rect = (x0, z0, x1, z1, fill, stroke) => { g.fillStyle = fill; g.fillRect(X(x0), Z(z0), (x1 - x0) * s, (z1 - z0) * s); if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.5; g.strokeRect(X(x0), Z(z0), (x1 - x0) * s, (z1 - z0) * s); } };
  const gravel = '#d9ccb0';
  rect(-1.7, -16, 1.7, 33, gravel); rect(-20, 16.2, 18, 18.6, gravel); rect(-18.1, -2.5, -15.9, 17.5, gravel); rect(1, -5.7, 19, -3.5, gravel); rect(-13.5, -20.4, 13.5, -16, gravel); rect(-16.2, -.3, -3.8, 15.3, gravel); rect(15.5, -9.5, 24.5, -4.5, gravel);
  g.fillStyle = gravel; g.beginPath(); g.arc(X(0), Z(-11), 6.2 * s, 0, 7); g.fill();
  // lavender with rows
  rect(7, -1.5, 30.5, 21.5, '#8c74c6'); g.strokeStyle = 'rgba(70,50,120,.6)'; g.lineWidth = 2; for (let z = -1; z <= 21; z += 1.25) { g.beginPath(); g.moveTo(X(7.2), Z(z)); g.lineTo(X(30.3), Z(z)); g.stroke(); }
  // fountain court
  g.strokeStyle = '#3f6a32'; g.lineWidth = .45 * s; g.beginPath(); g.arc(X(0), Z(-11), 5.6 * s, 0, 7); g.stroke(); g.fillStyle = '#7fb0c8'; g.beginPath(); g.arc(X(0), Z(-11), 3 * s, 0, 7); g.fill(); g.strokeStyle = '#e8dfc8'; g.lineWidth = 2; g.stroke();
  // pond
  g.fillStyle = '#6f9fbc'; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * PI * 2, rr = 5 + Math.sin(a * 3) * .6 + Math.cos(a * 2) * .5; const x = X(-25 + Math.cos(a) * rr * 1.15), y = Z(6 + Math.sin(a) * rr); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); g.fill(); g.strokeStyle = '#a69c88'; g.lineWidth = 3; g.stroke();
  // buildings
  const bld = (x0, z0, x1, z1, col = '#d8cba6') => rect(x0, z0, x1, z1, col, '#5a5c62');
  bld(-9, -29, 9, -20); bld(-13.5, -27.9, -7.5, -17.3); bld(7.5, -27.9, 13.5, -17.3); bld(-2.5, -20.5, 2.5, -18.4); bld(-22.6, -25.1, -14, -17.7, '#cfe3e0'); bld(16, -16.5, 26, -9.5, '#c8b48c');
  bld(-11.2, 23.3, -4.8, 27.7); bld(6.2, 23.3, 12.8, 27.7); bld(25.1, 23.3, 28.9, 28.7); bld(21, -29.2, 27, -24.8);
  g.fillStyle = '#c9b493'; g.beginPath(); g.arc(X(-27.5), Z(18.5), 3 * s, 0, 7); g.fill(); g.strokeStyle = '#6a5c4e'; g.lineWidth = 2; g.stroke();
  // beds with live state
  const cap = plotCap(); ES.plots.forEach((P) => { const st = plotState(P.i); const col = P.i >= cap ? '#4c6e2e' : !st ? '#5b4230' : st.ready ? '#e8b85a' : '#7fa860'; rect(P.x - 1.15, P.z - .65, P.x + 1.15, P.z + .65, col, '#8b7a64'); if (P.i >= cap) { g.fillStyle = '#c9a25a'; g.beginPath(); g.arc(X(P.x), Z(P.z), 2.5, 0, 7); g.fill(); } else if (st && st.ready) { g.strokeStyle = '#fff2c0'; g.lineWidth = 2; g.strokeRect(X(P.x - 1.3), Z(P.z - .8), 2.6 * s, 1.6 * s); } });
  // trees & wall
  for (const [x, z] of [[-30, -10], [30, -18], [-22, -30], [16, -31], [32.2, 2], [-30, 30], [18, 31], [-17, -31.5], [32.4, 16], [-31, -24], [-20, 25], [-28, 26], [-21, 30], [17, 27.5], [-31.5, 13]]) { g.fillStyle = 'rgba(46,80,38,.9)'; g.beginPath(); g.arc(X(x), Z(z), 2.2 * s, 0, 7); g.fill(); }
  g.strokeStyle = '#a89878'; g.lineWidth = .6 * s; g.strokeRect(X(-34), Z(-34), 68 * s, 68 * s); g.fillStyle = gravel; g.fillRect(X(-2.6), Z(33.5), 5.2 * s, 1.2 * s);
  // labels & pins
  g.textAlign = 'center'; g.font = '700 22px "Noto Sans TC"';
  const lab = (t, x, z) => { g.lineWidth = 6; g.strokeStyle = 'rgba(16,48,42,.85)'; g.strokeText(t, X(x), Z(z)); g.fillStyle = '#fff7e4'; g.fillText(t, X(x), Z(z)); };
  lab('莊園主屋', 0, -24); lab('薰衣草田', 19, 10); lab('天鵝池塘', -25, 6.5); lab('蒸餾穀倉', 21, -12.5); lab('溫室', -18.3, -21); lab('種子舖', -8, 26); lab('茶屋', 9.5, 26); lab('涼亭', -27.5, 19); lab('我的花園', -10, -1);
  for (const p of ESTATE_POIS) { const x = X(p[1]), y = Z(p[2]); g.fillStyle = '#10302a'; g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill(); g.strokeStyle = '#d8bb82'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#f1dfb4'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); cv._hits.push({ x, y, r: 26, act: () => travel([p[0], 'estateSpot', p[1], p[2], p[3]]), tip: p[0] }); }
  if (player && cur === 'estate') { const pp = player.g.position; g.save(); g.translate(X(pp.x), Z(pp.z)); g.rotate(-player.face + PI); g.fillStyle = '#c0392b'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -14); g.lineTo(10, 10); g.lineTo(0, 5); g.lineTo(-10, 10); g.closePath(); g.fill(); g.stroke(); g.restore(); }
  // legend & weather
  g.fillStyle = 'rgba(16,48,42,.88)'; g.beginPath(); g.roundRect(12, 12, 330, 132, 14); g.fill(); g.textAlign = 'left'; g.font = '700 20px "Noto Sans TC"'; g.fillStyle = '#f1dfb4'; g.fillText(`${gardenName()} · 天氣 ${ES.wxName ? ES.wxName() : '晴'}`, 26, 42);
  for (const [i, c, t] of [[0, '#7fa860', '生長中'], [1, '#e8b85a', '可收成'], [2, '#5b4230', '空花圃'], [3, '#4c6e2e', '會員解鎖']]) { const x = 26 + (i % 2) * 150, y = 64 + Math.floor(i / 2) * 34; g.fillStyle = c; g.fillRect(x, y, 22, 16); g.fillStyle = '#e9dcbd'; g.font = '500 18px "Noto Sans TC"'; g.fillText(t, x + 30, y + 15); }
  $('mapInfo').textContent = '點圓點直接走到莊園裡的地點 · 花圃顏色即時顯示作物狀態';
}

const LINES = [
  { id: 'SKYWAY', n: '空中計程車', c: '#8fe8ff', st: '營運中', time: '18 分', stops: [['estate', '科茲窩香料莊園'], ['city', '紫藤大道 Vertiport']] },
  { id: 'CITY POD', n: '城市自動駕駛艙', c: '#f1dfb4', st: '營運中', time: '3–6 分', stops: [['city', '紫藤大道'], ['lobby', 'AROMAKER 總部大樓'], ['mall', '泰晤士河畔購物中心']] },
  { id: 'HYPERLOOP', n: '歐洲線 · 英法海底真空管道', c: '#f0a6ff', st: '規劃中 2027', time: '55 分', stops: [['city', '倫敦樞紐'], [null, '巴黎'], [null, '法國格拉斯 香水之都']] },
  { id: 'MAGLEV', n: '北線磁浮', c: '#9dffb0', st: '規劃中', time: '1 小時 40 分', stops: [['city', '倫敦樞紐'], [null, '約克'], [null, '蘇格蘭高地 石楠香草園']] },
  { id: 'ORBITAL', n: '亞軌道航班', c: '#ffd27a', st: '規劃中', time: '90 分', stops: [['city', '倫敦太空港'], [null, '台北 · 香意國際旗艦']] },
];
function drawTransitMap() {
  const cv = $('mapCv'), g = cv.getContext('2d'), w = cv.width, h = cv.height; cv._hits = [];
  const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#07141c'); bg.addColorStop(1, '#0d2630'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(143,232,255,.07)'; g.lineWidth = 1; for (let x = 0; x < w; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.textAlign = 'left'; g.fillStyle = '#8fe8ff'; g.font = '600 15px "Noto Sans TC"'; g.fillText('AROMAKER TRANSIT NETWORK', 34, 42); g.fillStyle = '#e8f8ff'; g.font = '700 28px "Noto Sans TC"'; g.fillText('未來交通網', 34, 78);
  const here = curRegion(), t = performance.now() / 1000; let y = 140;
  for (const L of LINES) { const live = L.st === '營運中', x0 = 70, x1 = w - 80, n = L.stops.length;
    g.font = '800 19px "Noto Sans TC"'; g.fillStyle = L.c; g.fillText(L.id, 34, y - 26); const iw = g.measureText(L.id).width; g.font = '500 16px "Noto Sans TC"'; g.fillStyle = '#e8f8ff'; g.fillText(`${L.n} · ${L.time}`, 44 + iw, y - 26);
    g.font = '700 14px "Noto Sans TC"'; const sw = g.measureText(L.st).width + 20; g.fillStyle = live ? 'rgba(143,232,255,.18)' : 'rgba(255,255,255,.08)'; g.beginPath(); g.roundRect(w - 46 - sw, y - 44, sw, 26, 13); g.fill(); g.fillStyle = live ? '#8fe8ff' : '#c8d4da'; g.textAlign = 'center'; g.fillText(L.st, w - 46 - sw / 2, y - 26); g.textAlign = 'left';
    g.shadowColor = L.c; g.shadowBlur = live ? 14 : 4; g.strokeStyle = L.c; g.lineWidth = live ? 6 : 4; if (!live) g.setLineDash([12, 10]); g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.setLineDash([]); g.shadowBlur = 0;
    if (live) { const u = (t * .12 + y * .001) % 1; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x0 + (x1 - x0) * u, y, 5, 0, 7); g.fill(); }
    L.stops.forEach(([k, nm], i) => { const x = x0 + (x1 - x0) * (n === 1 ? .5 : i / (n - 1)); const isHere = k && k === here && live;
      g.fillStyle = '#07141c'; g.beginPath(); g.arc(x, y, 12, 0, 7); g.fill(); g.strokeStyle = L.c; g.lineWidth = 4; g.stroke(); if (isHere) { g.fillStyle = L.c; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
      g.textAlign = i === 0 ? 'left' : i === n - 1 ? 'right' : 'center'; g.font = '600 16px "Noto Sans TC"'; g.fillStyle = k && live ? '#ffffff' : 'rgba(232,248,255,.6)'; g.fillText(nm, i === 0 ? x - 12 : i === n - 1 ? x + 12 : x, y + 34); if (isHere) { g.fillStyle = L.c; g.font = '700 13px "Noto Sans TC"'; g.fillText('你在這裡', i === 0 ? x - 12 : i === n - 1 ? x + 12 : x, y + 52); }
      g.textAlign = 'left';
      cv._hits.push({ x, y, r: 30, act: () => { if (!live || !k) { toast(`${L.id} ${nm} · ${L.st}，敬請期待`); return; } if (L.id === 'SKYWAY' && (k === 'estate') !== (cur === 'estate')) { closePanels(); if (cur === 'estate') skyway('estate', 'city'); else if (cur === 'city') skyway('city', 'estate'); else travel(WORLD_PINS().find(p => p.k === k).p); return; } travel(WORLD_PINS().find(p => p.k === k).p); } }); });
    y += 132; }
  $('mapInfo').textContent = '點營運中路線的站點出發；SKYWAY 會實際搭乘空中計程車飛過科茲窩鄉間';
}
function drawMap() { document.querySelectorAll('#mapTabs button').forEach(b => b.classList.toggle('on', b.dataset.v === mapTab)); if (mapTab === 'estate') drawEstateMap(); else if (mapTab === 'transit') drawTransitMap(); else if (mapTab === 'city') { drawCityMap(); const cv = $('mapCv'); cv._hits = POIS.filter(p => p[1] === 'city').map(p => ({ x: cv._xf.X(p[2]), y: cv._xf.Z(p[3]), r: 40, act: () => travel(p) })); $('mapInfo').textContent = '紫藤大道 · 點地點直接前往'; } else drawWorldMap(); buildPoiList(); }
$('mapCv').addEventListener('click', (e) => {
  const cv = $('mapCv'), r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * cv.width / r.width, y = (e.clientY - r.top) * cv.height / r.height;
  let best = null, bd = 1e9; for (const hh of cv._hits || []) { const d = Math.hypot(hh.x - x, hh.y - y); if (d < hh.r && d < bd) { bd = d; best = hh; } }
  if (best) best.act();
});
document.querySelectorAll('#mapTabs button').forEach(b => b.onclick = () => { mapTab = b.dataset.v; snd('click'); drawMap(); });
function buildPoiList() { const l = $('poiList'); l.innerHTML = ''; const list = mapTab === 'transit' ? [] : mapTab === 'estate' ? ESTATE_POIS.map(p => [p[0], 'estateSpot', p[1], p[2], p[3]]) : mapTab === 'city' ? POIS.filter(p => p[1] === 'city') : POIS.filter(p => p[1] !== 'city').concat([POIS[0]]); list.forEach(p => { const b = document.createElement('button'); b.textContent = p[0]; b.onclick = () => travel(p); l.append(b); }); }
function travel(p) {
  closePanels(); closeDlg();
  fadeTo(() => {
    if (!inGame) startGame(true);
    if (p[1] === 'office') { enterOffice(); return; }
    if (p[1] === 'mall') { enterMall(); return; }
    if (p[1] === 'lobby') { enterLobby(); return; }
    if (p[1] === 'estate') { enterEstate(); return; }
    if (p[1] === 'spot') { const [, , sc, x, z, f, after] = p; welcomed[sc] = true; const go = { mall: enterMall, lobby: enterLobby, office: enterOffice, estate: enterEstate }[sc]; if (cur !== sc) { if (go) go(); else { if (player.g.parent) player.g.parent.remove(player.g); setScene(sc); } } if (player.g.parent) player.g.parent.remove(player.g); placePlayer(x, z, f, sc, 1.2); camPitch = .28; toast(p[0]); if (after) setTimeout(after, 500); return; }
    if (p[1] === 'estateSpot') { if (cur !== 'estate') enterEstate(); if (player.g.parent) player.g.parent.remove(player.g); placePlayer(p[2], p[3], p[4], 'estate', 1.2); camPitch = .3; toast(p[0]); return; }
    if (cur !== 'city') { if (player.g.parent) player.g.parent.remove(player.g); setScene('city'); }
    player.onRing = false; ride = null;
    placePlayer(p[2], p[3], p[4], 'city'); toast(p[0]);
  });
}
// minimap
function drawMini() {
  if (document.body.dataset.sc !== cur) document.body.dataset.sc = cur;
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
  } else { g.fillStyle = '#10302a'; g.fillRect(0, 0, w, w); g.fillStyle = '#f1dfb4'; g.font = '600 22px "Noto Sans TC"'; g.textAlign = 'center'; g.fillText(cur === 'mall' ? '購物中心' : cur === 'cabin' ? '電梯' : cur === 'lobby' ? '總部 1F 大廳' : cur === 'estate' ? '香料莊園' : 'AI 總部 8F', w / 2, w / 2 + 8); }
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
const GBP = (v) => `£${Number(v).toLocaleString('en-GB')}`;
const UK = 'https://www.aromaker.uk';
const PERFUME_PRICE = { edp: 145, extrait: 175 };
const DFEE = { clothing: ['服裝', [75, 65, 55, 45]], jewellery: ['珠寶', [95, 85, 75, 65]], watch: ['腕錶', [120, 105, 90, 80]] };
function openExternal(url) { try { window.open(url, '_blank', 'noopener'); } catch (e) { location.href = url; } }
async function copyText(t) { try { await navigator.clipboard.writeText(t); return true; } catch (e) { return false; } }
function formulaBrief(f) { return `AROMAKER 配方「${f.name}」\n前調 ${NOTES[f.notes[0]][0]}（${NOTES[f.notes[0]][1]}）\n中調 ${NOTES[f.notes[1]][0]}（${NOTES[f.notes[1]][1]}）\n基調 ${NOTES[f.notes[2]][0]}（${NOTES[f.notes[2]][1]}）${f.cert ? `\n配方證書 ${f.cert}` : ''}${f.origin ? `\n莊園原料：${f.origin}` : ''}\n請依此配方為我調製 50 ml。`; }
async function makeReal(f) {
  const ok = await copyText(formulaBrief(f));
  say('Olivier', '首席調香師', [`「${f.name}」可以由 AROMAKER 調香工坊做成真的香水：50 ml Eau de Parfum ${GBP(PERFUME_PRICE.edp)}，Extrait de Parfum ${GBP(PERFUME_PRICE.extrait)}。`, ok ? '配方已複製。到 aromaker.uk 開啟 AI 調香師，貼上配方，確認濃度與刻字後付款。' : '到 aromaker.uk 開啟 AI 調香師，告訴它這瓶的前、中、基調，確認濃度與刻字後付款。', '付款與出貨由 aromaker.uk 處理，以該網站條款為準。'], [{ t: '前往 AI 調香師', pri: true, fn: () => openExternal(UK + '/') }, { t: '稍後再說', pri: false }]);
}
if (ST.cart) for (const it of ST.cart) if (it.p < 1000) it.p *= 40;
const CITY_KIND = [[/Parfum|Perfum/, 'perfume', '倫敦香水'], [/Couture|Silk|Mayfair/, 'dress', '女裝'], [/Leather/, 'bag', '皮件'], [/Jewel/, 'ring', '珠寶'], [/Gallery|Antique/, 'vase', '古董藝廊'], [/Atelier/, 'hat', '帽飾'], [/Café|Tea/, 'tea', '茶館'], [/Pâtisserie/, 'cake', '甜點'], [/Tailor/, 'suit', '男裝訂製'], [/Florist/, 'flower', '花藝'], [/Bridal/, 'bridal', '婚紗']];
function storeMeta(sh) { if (sh.item) return sh; const m = CITY_KIND.find(([r]) => r.test(sh.name)) || [0, 'bag', '精品']; return Object.assign(sh, { item: m[1], kind: m[1], sub: m[2], fg: '#e4c98f' }); }
function cartTotal() { return (ST.cart || []).reduce((a, b) => a + b.p, 0); }
function renderCart() { renderBag(); }
function toggleCart(n, shop, p) { ST.cart = ST.cart || []; const i = ST.cart.findIndex(x => x.n === n); if (i < 0) { ST.cart.push({ n, shop, p }); toast(`已加入心願單：${n}`); snd('chime'); dayEv('shop'); } else { ST.cart.splice(i, 1); toast('已從心願單移除'); } save(); renderCart(); }


/* ---------------- app-style tab bar & one-tap teleports ---------------- */
const QUICK = () => [
  { k: 'boulevard', ic: '🏛️', t: '紫藤大道', p: POIS[0] },
  { k: 'mall', ic: '🛍️', t: '購物中心', p: POIS.find(q => q[1] === 'mall') },
  { k: 'mirror', ic: '🪞', t: 'Atelier 試衣鏡', p: ML.spots.mirror ? ['Atelier 智慧試衣鏡', 'spot', 'mall', ML.spots.mirror.x - 1.2, ML.spots.mirror.z + 1.4, PI * .75, () => openFitting()] : POIS.find(q => q[1] === 'mall') },
  { k: 'couture', ic: '👗', t: '高級訂製', p: (() => { const sh = ML.shops.find(x => x.flagship === 'couture'); return sh ? ['AROMAKER Couture', 'spot', 'mall', sh.inside.x, sh.inside.y, PI, null] : POIS.find(q => q[1] === 'mall'); })() },
  { k: 'jewel', ic: '💎', t: '珠寶腕錶', p: (() => { const sh = ML.shops.find(x => x.flagship === 'jewel'); return sh ? ['AROMAKER Haute Joaillerie', 'spot', 'mall', sh.inside.x, sh.inside.y, PI, null] : POIS.find(q => q[1] === 'mall'); })() },
  { k: 'lounge', ic: '👑', t: '會員禮遇中心', p: KIOSK.mall ? ['會員禮遇中心', 'spot', 'mall', KIOSK.mall.x, KIOSK.mall.z + .6, PI, () => openLounge()] : POIS.find(q => q[1] === 'mall') },
  { k: 'hq', ic: '🏢', t: 'AI 總部 8F', p: POIS.find(q => q[1] === 'office') || POIS.find(q => q[1] === 'lobby') },
  { k: 'estate', ic: '🌿', t: '科茲窩莊園', p: POIS.find(q => q[1] === 'estate') },
];
function openQuick() {
  closePanels(); closeDlg(); const el = $('quickBody'); el.innerHTML = '';
  for (const q of QUICK()) { if (!q.p) continue; const b = document.createElement('button'); b.className = 'qk'; b.innerHTML = `<span class="qi">${q.ic}</span><b></b>`; b.querySelector('b').textContent = q.t; b.onclick = () => { snd('click'); travel(q.p); }; el.append(b); }
  for (const [ic, t, fn] of [['✦', L('問問 Eleanor', 'Ask Eleanor'), () => openAsk()], ['🗺️', '世界地圖', () => togglePanel('pMap')], ['📷', '拍照模式', () => { const b = document.querySelector('#top button:nth-of-type(3)'); if (b) b.click(); }], ['🌗', '切換日夜', () => $('bTime').click()]]) { const b = document.createElement('button'); b.className = 'qk sub'; b.innerHTML = `<span class="qi">${ic}</span><b></b>`; b.querySelector('b').textContent = t; b.onclick = () => { closePanels(); fn(); }; el.append(b); }
  $('pQuick').classList.remove('hide'); $('scrim').classList.remove('hide');
}
function dockSet(k) { document.querySelectorAll('#dock button').forEach(b => b.classList.toggle('on', b.dataset.k === k)); }
function wireDock() {
  const act = { go: openQuick, mall: () => travel(QUICK()[1].p), fit: () => { const q = QUICK()[2]; if (cur === 'mall' && ML.spots.mirror && player.g.position.distanceTo(ML.spots.mirror) < 6) openFitting(); else travel(q.p); }, bag: () => openBag(), vip: () => openMember('perks'), me: () => togglePanel('pSet') };
  document.querySelectorAll('#dock button').forEach(b => b.onclick = () => { snd('click'); dockSet(b.dataset.k); act[b.dataset.k](); });
  setInterval(() => { const v = $('dockVip'); if (v) v.textContent = memberActive() ? L('會員', 'Member') : L('加入會員', 'Join'); }, 1500);
  setInterval(() => { const n = bagCount(); const bd = $('dockBag'); if (bd) { bd.textContent = n; bd.style.display = n ? '' : 'none'; } }, 800);
}



/* ---------------- real time, date and weather where the visitor is (or live London) ---------------- */
const TZ_CITY = { 'Asia/Taipei': ['台北', 'Taipei', 25.04, 121.56], 'Europe/London': ['倫敦', 'London', 51.51, -0.13], 'Asia/Hong_Kong': ['香港', 'Hong Kong', 22.32, 114.17], 'Asia/Tokyo': ['東京', 'Tokyo', 35.68, 139.69], 'Asia/Shanghai': ['上海', 'Shanghai', 31.23, 121.47], 'Asia/Singapore': ['新加坡', 'Singapore', 1.35, 103.82], 'Asia/Kuala_Lumpur': ['吉隆坡', 'Kuala Lumpur', 3.14, 101.69], 'Asia/Seoul': ['首爾', 'Seoul', 37.57, 126.98], 'Europe/Paris': ['巴黎', 'Paris', 48.86, 2.35], 'Europe/Dublin': ['都柏林', 'Dublin', 53.35, -6.26], 'America/New_York': ['紐約', 'New York', 40.71, -74.01], 'America/Los_Angeles': ['洛杉磯', 'Los Angeles', 34.05, -118.24], 'Australia/Sydney': ['雪梨', 'Sydney', -33.87, 151.21] };
const myTZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/London'; } catch (e) { return 'Europe/London'; } })();
const zoneNow = () => S.tsrc === 'london' ? 'Europe/London' : myTZ;
function cityOf(tz) { const c = TZ_CITY[tz]; if (c) return { name: L(c[0], c[1]), lat: c[2], lon: c[3] }; const n = (tz.split('/').pop() || 'London').replace(/_/g, ' '); return { name: n, lat: null, lon: null }; }
function realHour() { if (window.__tFix != null) return window.__tFix; if (S.tsrc === 'concept') return 19.95; try { const p = new Intl.DateTimeFormat('en-GB', { timeZone: zoneNow(), hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date()); const g = (t) => +(p.find(x => x.type === t) || {}).value || 0; return (g('hour') % 24) + g('minute') / 60; } catch (e) { return 19.95; } }
function dateLabel() { try { return new Intl.DateTimeFormat(isEN() ? 'en-GB' : 'zh-TW', { timeZone: zoneNow(), month: 'long', day: 'numeric', weekday: 'short' }).format(new Date()); } catch (e) { return ''; } }
function clockChip() { const h = realHour(), hh = Math.floor(h), mm = Math.floor((h - hh) * 60), t = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`; return S.tsrc === 'concept' ? `${L('倫敦', 'London')} 19:57` : `${cityOf(zoneNow()).name} ${t}`; }
const LIVE = { label: '', temp: null, code: -1, at: 0, city: '' };
const WMO = (c) => c <= 1 ? ['clear', '晴', 'Clear'] : c <= 3 ? ['cloud', '多雲', 'Cloudy'] : c <= 48 ? ['cloud', '霧', 'Fog'] : c <= 67 || (c >= 80 && c <= 82) ? ['rain', '雨', 'Rain'] : c <= 77 || c === 85 || c === 86 ? ['cloud', '雪', 'Snow'] : ['rain', '雷雨', 'Storm'];
async function fetchWeather(force) {
  if (S.wxMode !== 'live') return; if (!force && Date.now() - LIVE.at < 15 * 60e3) return;
  let c = cityOf(zoneNow()); if (c.lat == null) c = cityOf('Europe/London');
  try { const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,weather_code&timezone=auto`); const j = await r.json(); const cur0 = j && j.current; if (!cur0) return;
    const w = WMO(cur0.weather_code | 0); LIVE.code = cur0.weather_code | 0; LIVE.temp = cur0.temperature_2m; LIVE.label = L(w[1], w[2]); LIVE.zh = w[1]; LIVE.en = w[2]; LIVE.city = c.name; LIVE.at = Date.now();
    const changed = S.wx !== w[0]; S.wx = w[0]; applyTime(S.t); if (cur === 'estate' && ES.setWeather) ES.setWeather(w[0] === 'rain' ? (LIVE.code >= 95 ? 'storm' : 'rain') : w[0] === 'cloud' ? (LIVE.code === 45 || LIVE.code === 48 ? 'fog' : 'overcast') : 'clear');
    if (changed && inGame) toast(L(`${c.name}現在${w[1]} ${Math.round(LIVE.temp)}°，倫敦世界跟著一起變天`, `${c.name} is ${w[2].toLowerCase()} at ${Math.round(LIVE.temp)}°; the London World follows`));
  } catch (e) { /* offline: keep the current sky */ }
}
setInterval(() => fetchWeather(), 5 * 60e3);
/** A small scent forecast from the visitor's own weather and hour. */
function scentForecast() {
  const h = realHour(), night = h < 6 || h >= 19, wx = S.wx, t = LIVE.temp;
  if (wx === 'rain') return night ? L('雨夜適合鳶尾、雪松與一點琥珀，安靜又溫暖。', 'A rainy night calls for orris, cedar and a touch of amber: quiet and warm.') : L('下雨天，試試佛手柑配白麝香，讓濕氣變得清爽。', 'On a rainy day, bergamot with white musk keeps things fresh.');
  if (t != null && t >= 27) return L('天氣熱，選橙花、綠茶或海鹽，輕盈不黏膩。', 'It is warm out: neroli, green tea or sea salt stay light.');
  if (t != null && t <= 10) return L('天冷了，香草、廣藿香和木質調最有擁抱感。', 'Cold weather loves vanilla, patchouli and woods, like a warm embrace.');
  if (night) return L('夜晚適合玫瑰與煙燻木質，留下一點神秘。', 'Evening suits rose and smoky woods; leave a little mystery.');
  return h < 12 ? L('早晨用柑橘與薰衣草開場，整天都清爽。', 'Start the morning with citrus and lavender for a clear head.') : L('午後來點無花果或茶香，輕鬆又有質感。', 'Afternoons suit fig or tea notes: relaxed but refined.');
}

/* ---------------- AI translation for English visitors (on www.aromaker.com) ---------------- */
// the world's AI runs on www.aromaker.com; on world.aromaker.com it is reached cross-origin without cookies
async function aiCall(path, input) { const r = await fetch(`${onSite ? '' : 'https://www.aromaker.com'}/api/trpc/${path}`, { method: 'POST', credentials: onSite ? 'same-origin' : 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ json: input }) }); const j = await r.json(); if (j && j.error) throw new Error(j.error.json?.message || L('服務暫時無法使用', 'Service temporarily unavailable')); return j?.result?.data?.json; }
const NATIVE_EN = {"這是我本人、已滿 18 歲的照片。我同意把照片送到 AI 影像服務生成試穿效果；AROMAKER 不保存你上傳的原始照片。": "This is a photo of me and I am 18 or over. I agree to send it to an AI imaging service to create the try-on; AROMAKER does not keep your original photo.", "AI 正在為你試穿，約需 20–40 秒…": "The AI is dressing you, about 20–40 seconds…", "AI 真實試穿在 www.aromaker.com 登入會員後可使用；這裡先用疊戴模式試戴珠寶與腕錶。": "AI try-on is available after you sign in at www.aromaker.com; here you can layer jewellery and watches onto your photo.", "AI 試穿服務目前未開放，先用疊戴模式：把珠寶、腕錶拖到你照片上的位置，用下方滑桿調整大小。": "AI try-on is not open yet. Layer mode: drag jewellery and watches onto your photo and resize them with the slider below.", "✨ AI 真實試穿": "✨ AI try-on", "一次可選 1 件服裝、最多 2 件珠寶、1 支腕錶": "Pick 1 garment, up to 2 jewellery pieces and 1 watch", "上傳一張你的照片": "Upload a photo of yourself", "上傳照片": "Upload photo", "📷 上傳照片": "📷 Upload photo", "📷 換一張照片": "📷 Change photo", "換一張照片": "Change photo", "下載": "Download", "使用 AI 真實試穿需要先登入會員帳號。": "Sign in to your member account to use AI try-on.", "即時疊戴試穿（珠寶與腕錶）": "Layer try-on (jewellery and watches)", "委託訂製這套": "Commission this look", "存到梳妝間": "Save to dressing room", "已選：": "Selected: ", "會員設計簡報權益": "Member design brief perks", "正面或微側身、全身或半身、光線充足的照片效果最好": "Front-on or slightly turned, full or half length, in good light works best", "生成的試穿圖是 AI 示意，實際版型、尺寸與材質以訂製成品為準。": "The try-on image is an AI illustration; cut, size and materials follow the finished bespoke piece.", "服裝": "Clothing", "珠寶": "Jewellery", "腕錶": "Watches", "品牌印記": "Brand marks", "會員短影音": "Member reels", "點片中單品、猜香調、抓品牌印記、比速度": "Shop the look, guess the note, catch the brand mark, race the clock", "第一批會員短影音即將登場。Stylish 以上會員可以發佈短影音，每支都經過審核才公開。": "The first member reels are on their way. Stylish members and above can post, and every reel is reviewed before it goes live.", "發佈我的短影音": "Post my reel", "Clara · 品牌接待大使": "Clara · Brand host", "點擊略過": "Tap to skip", "奔跑": "Run", "互動": "Talk", "表情": "Pose", "擺姿勢": "Pose", "跳躍": "Jump", "✦ 問 AI": "✦ Ask AI", "拍照": "Photo", "第一章": "Chapter I", "第二章": "Chapter II", "第三章": "Chapter III", "倫敦初見": "Arrival in London", "品牌之心": "Heart of the Maison", "會員之夜": "Members' Evening", "與禮賓 Eleanor 交談": "Talk to Eleanor, the concierge", "在水道玻璃橋上拍照留念": "Take a photo on the glass canal bridge", "在總部大廳登記訪客證": "Collect a visitor pass in the HQ lobby", "搭電梯參觀 8F AI 總部": "Ride up to the 8F AI headquarters", "走進 AROMAKER LONDON 購物中心": "Step into the AROMAKER LONDON mall", "到會員禮遇中心領取迎賓禮": "Collect your welcome gift at the Members' Lounge", "支線 · 到香料莊園收成第一畦黑醋栗": "Side quest · Harvest your first blackcurrant bed at the estate", "支線 · 在蒸餾穀倉做出第一份莊園香精": "Side quest · Distil your first estate essence", "支線 · 在倫敦花店挑一束花": "Side quest · Choose a bouquet at the London florist", "支線 · 在購物中心買下第一件單品": "Side quest · Buy your first piece at the mall", "與 AROMAKER 代言人打招呼": "Say hello to the AROMAKER ambassador", "與禮賓 Eleanor 交談 ": "Talk to Eleanor", "倫敦時尚世界 · 紫藤大道": "London fashion world · Wisteria Boulevard", "A 塔 · 1F 大廳": "Tower A · Ground-floor lobby", "泰晤士河畔 · 天空購物中心": "Thames-side Sky Mall", "歡迎來到 AROMAKER LONDON 時尚世界！沿著紫藤大道走，左邊是購物中心，右邊是總部大樓 A 塔，盡頭是旗艦店。會員禮遇中心就在旗艦店旁，記得去看看你的會員權益～": "Welcome to the AROMAKER LONDON fashion world! Stroll down Wisteria Boulevard: the mall is on your left, Tower A headquarters on your right, and the flagship store at the end. The Members' Lounge sits beside the flagship, so do pop in.", "歡迎來到 AROMAKER 總部！先到前面的接待處登記訪客證，刷證過閘門，再搭電梯上 8F，看看我們的 AI 團隊怎麼自己運作。": "Welcome to AROMAKER headquarters! Collect a visitor pass at reception, tap through the gates, then take the lift to 8F to see our AI team at work.", "歡迎光臨！四間旗艦沙龍：高級訂製、頂級珠寶、試衣魔鏡、調香吧，還有十間精品店都能直接走進去。中庭的金色天球儀是最美的拍照點～": "Welcome! Four flagship salons, Couture, Haute Joaillerie, the fitting mirror and the Parfumerie, plus ten boutiques you can walk straight into. The golden armillary in the atrium is the prettiest photo spot.", "歡迎來到 AROMAKER LONDON 時尚世界，我是禮賓 Eleanor。": "Welcome to the AROMAKER LONDON fashion world. I'm Eleanor, your concierge.", "街區裡散落 12 枚品牌印記，跟著金色光柱就能找到。集印記的同時，順路逛逛高級訂製、珠寶與腕錶精品。": "Twelve brand marks are scattered around the district; follow the golden beams of light to find them, and browse couture, jewellery and watches along the way.", "旅程最後，到購物中心的會員禮遇中心領取迎賓禮，看看 AROMAKER 會員能享有哪些禮遇。": "To finish, collect your welcome gift at the Members' Lounge in the mall and see what AROMAKER membership offers.", "開始倫敦會員之旅": "Begin my London journey", "先看會員禮遇": "See member benefits first", "繼續": "Continue", "好的": "OK", "謝謝": "Thank you", "查看會員禮遇": "View member benefits", "禮賓": "Concierge", "進入世界": "Enter the world", "載入中…": "Loading…", "AI 中樞 · 營運模擬（示意情境）": "AI hub · operations simulation (illustrative)", "AI 回覆僅供參考；價格與訂單以官網為準。": "AI replies are a guide; prices and orders follow the official website.", "AI 整理方向 · aromaker.uk 正式委託": "AI shapes the direction · commission formally at aromaker.uk", "AROMAKER Atelier · 智慧試衣鏡": "AROMAKER Atelier · smart mirror", "AROMAKER 倫敦會員": "AROMAKER London member", "AROMAKER 旗艦店為你保留了一份專屬香氣諮詢。": "The AROMAKER flagship has kept a private scent consultation for you.", "AROMAKER 調香吧": "AROMAKER perfume bar", "WASD 移動 · Shift 奔跑 · 空白鍵 跳躍 · E 互動 · F 表情 · 拖曳 轉視角 · M 地圖": "WASD move · Shift run · Space jump · E talk · F pose · drag to look · M map", "▶ 觀看世界觀影片 · 90 秒": "▶ Watch the film · 90 sec", "一鍵直達商場、試衣鏡與各項功能": "Go straight to the mall, the mirror and everything else", "上一支": "Previous", "下一支": "Next", "上傳你的照片，試穿禮服、珠寶與腕錶": "Upload a photo to try on gowns, jewellery and watches", "世界地圖": "World map", "主選單": "Menu", "五項倫敦任務全部完成。": "All five London quests complete.", "交通網": "Transport", "代言人穿搭": "Ambassador's outfit", "作品之牆": "Gallery wall", "依場合自動": "Dress for the occasion", "倫敦任務": "London quests", "倫敦即時": "London live", "倫敦市區": "Central London", "倫敦市區與科茲窩莊園 · 點選地點即可快速移動": "Central London and the Cotswolds estate · tap a place to go there", "做成真的香水 · 50 ml £145 起": "Make it real · 50 ml from £145", "傳送": "Go", "儲存": "Save", "全景": "Overview", "其他旅程": "More journeys", "分享": "Share", "切換時段": "Change time", "即時": "Live", "參觀辦公室": "Visit the office", "品牌主色": "Brand colour", "品牌暮光": "Brand twilight", "品牌設定": "Brand settings", "商務": "Business", "商場": "Mall", "回到標題": "Back to start", "均衡": "Balanced", "外觀、畫質與世界設定會記在此瀏覽器": "Look, quality and world settings are saved in this browser", "夜遊倫敦": "London by night", "大衣": "Coat", "天氣": "Weather", "官方商品經 Stripe 安全付款；訂製款可在 Atelier 智慧試衣鏡試穿後委託設計。": "Official pieces are paid securely with Stripe; for bespoke, try it on in the Atelier mirror and commission a design.", "從 21:30 開始，街燈與窗光全開": "From 21:30, with every street lamp and window lit", "心願單是空的": "Your wishlist is empty", "快速傳送": "Quick travel", "我的當地": "My local time", "拖曳轉換角度 · 按表情擺姿勢": "Drag to turn · tap Pose to strike a pose", "播放世界觀影片": "Play the film", "收藏與購買": "Collect and buy", "收進梳妝間": "Keep in my dressing room", "時尚新客": "New to fashion", "時間": "Time", "晚禮服": "Evening gown", "晴": "Clear", "智慧試衣鏡": "Smart mirror", "會員": "Members", "會員、A 點數、每日任務、梳妝間與私人訂製": "Membership, A points, daily tasks, dressing room and bespoke", "會員中心": "Member centre", "會員卡": "Member card", "會員禮遇": "Member perks", "梳妝間": "Dressing room", "正在建造倫敦…": "Building London…", "每日任務": "Daily tasks", "流暢": "Smooth", "玫瑰金": "Rose gold", "略過 ›": "Skip ›", "畫質": "Quality", "直接開始收集 12 個香氣精華": "Start collecting the 12 scent notes", "私人禮賓 · Eleanor": "Private concierge · Eleanor", "私人訂製": "Bespoke", "私人訂製 · Bespoke": "Bespoke", "第一人稱（寫實）": "First person (realistic)", "第三人稱（看見角色）": "Third person (see your character)", "精緻": "Detailed", "細雨中的濕地反光與霧氣": "Wet reflections and mist in the drizzle", "經典黑皮革": "Classic black leather", "繼續拍照": "Keep shooting", "繼續漫步": "Keep strolling", "翡翠綠": "Emerald", "聲音": "Sound", "自動": "Auto", "自動日景": "Auto daylight", "視角": "View", "角色造型": "Character style", "訂單與訂製": "Orders and bespoke", "設定": "Settings", "試衣鏡": "Mirror", "語言 Language": "Language 語言", "語音輸入": "Voice input", "調製香水": "Blend a perfume", "象牙白": "Ivory", "購物袋": "Bag", "送出": "Send", "選擇前調、中調、基調，調一瓶只屬於你的香水": "Choose top, heart and base notes to blend a perfume that is yours alone", "邀請": "Invite", "酒紅": "Burgundy", "重設遊戲進度": "Reset game progress", "開啟": "On", "開啟並遊玩互動": "Open and play", "關閉": "Off", "陰": "Cloudy", "離開拍照": "Leave photo mode", "雨": "Rain", "雨中倫敦": "London in the rain", "音效": "Sound effects", "香料莊園": "Spice estate", "香檳金": "Champagne gold", "香氣尋寶": "Scent hunt", "點一下開始播放": "Tap to play", "購物袋是空的": "Your bag is empty", "購物袋是空的。AROMAKER 旗艦店與 Parfumerie 的官方商品可以直接加入。": "Your bag is empty. Official pieces from the AROMAKER flagship and the Parfumerie can be added straight here.", "購物袋 · Shopping Bag": "Shopping bag", "官方商品以英鎊計價，經 Stripe 安全付款": "Official pieces priced in GBP, paid securely with Stripe", "會員登入": "Member sign-in", "查看會員方案": "See memberships", "倫敦訪客": "London guest", "A 點數": "A points", "配方證書": "Recipe certificates", "遊戲等級": "Game level", "總部大樓 1F 大廳": "HQ lobby, ground floor", "AI 總部辦公室 8F": "AI HQ office, 8th floor", "AROMAKER 購物中心": "AROMAKER mall", "科茲窩香料莊園": "Cotswolds spice estate", "大道入口": "Boulevard entrance", "點地點圖示直接前往 · 切換上方分頁看倫敦市區或莊園的詳細地圖": "Tap a place to go there · switch tabs above for detailed maps of London or the estate", "香料莊園 ": "Spice estate", "紫藤大道": "Wisteria Boulevard", "購物中心": "Mall", "Atelier 試衣鏡": "Atelier mirror", "高級訂製": "Haute couture", "珠寶腕錶": "Jewellery & watches", "會員禮遇中心": "Members' lounge", "AI 總部 8F": "AI HQ 8F", "科茲窩莊園": "Cotswolds estate", "拍照模式": "Photo mode", "切換日夜": "Day or night", "AI 私人造型秘書（服務啟用時）": "AI personal style secretary (where available)", "私人收藏、線上會員沙龍與經審核的引介": "Private collections, online salons and reviewed introductions", "服裝、珠寶、腕錶設計簡報享會員價（自啟用起）": "Member rates on clothing, jewellery and watch design briefs", "創作者申請資格（不含個人 Passport）": "Apply to become a House creator", "莊園花圃 8 畦": "8 estate flower beds", "每月 1 顆稀有種子": "1 rare seed a month", "調香師之牆展出 1 件": "1 piece on the perfumers' wall", "配方證書不限份數": "Unlimited recipe certificates", "包含 Stylish 全部數位權益": "Everything in Stylish online", "編號個人會員 Passport（符合資格期間）": "Numbered personal Passport while eligible", "每會員年 2 份訂製設計簡報，各含 1 次修改": "2 bespoke design briefs a year, each with one revision", "每會員年 2 次 20 分鐘線上設計審閱": "2 online design reviews of 20 minutes a year", "線上個人服務請求優先處理": "Priority for online personal service requests", "莊園花圃 12 畦": "12 estate flower beds", "每月 3 顆稀有種子": "3 rare seeds a month", "解鎖莊園玻璃溫室": "Unlocks the estate glasshouse", "調香師之牆展出 3 件": "3 pieces on the perfumers' wall", "包含 Premier 全部數位權益": "Everything in Premier online", "入會前議定年度專屬服務計畫：專屬時數、工坊協調與交付內容": "An annual service plan agreed before joining: dedicated hours, maker coordination and deliverables", "實體製作另行報價": "Physical making quoted separately", "策展與引介偏好於年度簡報中議定，引介需雙方同意": "Curation and introductions agreed in the annual brief; introductions need both sides' consent", "莊園花圃 24 畦": "24 estate flower beds", "每月 6 顆稀有種子": "6 rare seeds a month", "調香師之牆展出 6 件": "6 pieces on the perfumers' wall", "£290／年 · 或 £29／月": "£290 a year · or £29 a month", "£990／年 · 或 £99／月": "£990 a year · or £99 a month", "£3,600 起／年 · 邀請制": "From £3,600 a year · by invitation", "倫敦世界禮遇": "London world perks", "創作者申請資格": "Apply to become a House creator", "AROMAKER 會員禮遇 · Members' Privileges": "AROMAKER membership perks", "你目前以訪客身分遊玩。以下是 AROMAKER 官方會員方案的權益，加入後在倫敦世界也會同步升級。": "You are playing as a guest. These are the official AROMAKER membership benefits; once you join, your London world upgrades too."};
const TR = { cache: (() => { try { return JSON.parse(localStorage.getItem('am_tr') || '{}'); } catch (e) { return {}; } })(), q: new Map(), t: 0, busy: false, off: false };
const CJK = /[㐀-鿿]/;
const TR_SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CANVAS', 'SVG']);
function trNode(n) {
  if (!isEN() || TR.off) return; const v = n.nodeValue; if (!v || !CJK.test(v)) return; const p = n.parentElement; if (!p || TR_SKIP.has(p.tagName) || p.closest('#dTxt,#askLog,[data-notr]')) return;
  const k = v.trim(); if (TR.cache[k]) { const nv = v.replace(k, TR.cache[k]); if (nv !== v) n.nodeValue = nv; return; } // never rewrite a node to itself: that would wake the observer forever
  if (!TR.q.has(k)) TR.q.set(k, []); TR.q.get(k).push(n); clearTimeout(TR.t); TR.t = setTimeout(trFlush, 180);
}
for (const k in NATIVE_EN) TR.cache[k] = NATIVE_EN[k];
async function trFlush() {
  if (TR.busy || !TR.q.size) return; TR.busy = true; const keys = [...TR.q.keys()].slice(0, 30), nodes = keys.map(k => TR.q.get(k)); keys.forEach(k => TR.q.delete(k));
  try { const r = await aiCall('world.translate', { texts: keys, to: 'en' }); const out = (r && r.texts) || [];
    keys.forEach((k, i) => { const e = out[i]; if (!e || e === k) return; TR.cache[k] = e; for (const n of nodes[i]) if (n.nodeValue && n.nodeValue.includes(k)) n.nodeValue = n.nodeValue.replace(k, e); });
    try { const ks = Object.keys(TR.cache); if (ks.length > 3000) for (const k of ks.slice(0, 600)) delete TR.cache[k]; localStorage.setItem('am_tr', JSON.stringify(TR.cache)); } catch (e) { }
  } catch (e) { if (/PRECONDITION|unavailable/i.test(String(e && e.message))) TR.off = true; }
  TR.busy = false; if (TR.q.size) setTimeout(trFlush, 400);
}
async function trList(lines) {
  if (!isEN() || !lines.some(x => CJK.test(x))) return lines; const need = lines.filter(x => CJK.test(x) && !TR.cache[x.trim()]);
  if (need.length && !TR.off) { try { const r = await aiCall('world.translate', { texts: need.map(x => x.trim()), to: 'en' }); (r.texts || []).forEach((e, i) => { if (e) TR.cache[need[i].trim()] = e; }); } catch (e) { } }
  return lines.map(x => TR.cache[x.trim()] || x);
}
function trScan(root = document.body) { if (!isEN()) return; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) trNode(n); }
new MutationObserver((ms) => { if (!isEN()) return; for (const m of ms) { if (m.type === 'characterData') trNode(m.target); else m.addedNodes.forEach(a => a.nodeType === 3 ? trNode(a) : a.nodeType === 1 && trScan(a)); } }).observe(document.body, { subtree: true, childList: true, characterData: true });

/* ---------------- Ask Eleanor: a private AI reply that knows your time, weather, city and style ---------------- */
const PERSONA = {
  eleanor: { n: 'Eleanor', zh: '私人禮賓', en: 'Private concierge', hi: ['想聊香氣、穿搭，還是今天該去哪裡逛？', 'Shall we talk scent, style, or where to go today?'], q: [['今天適合什麼香氣？', 'Which scent suits today?'], ['幫我配一套倫敦週末穿搭', 'Style me for a London weekend'], ['第一次來，從哪裡開始？', 'First time here: where should I start?'], ['送禮給重要的人，有什麼建議？', 'A gift for someone special?']] },
  olivier: { n: 'Olivier', zh: '首席調香師', en: 'Head perfumer', hi: ['想調一瓶什麼樣的香氣？告訴我你的心情。', 'What kind of scent shall we make? Tell me your mood.'], q: [['幫我設計一瓶適合今晚的香水', 'Design a perfume for tonight'], ['前調中調基調怎麼搭？', 'How do top, heart and base notes work?'], ['我適合木質調還是花香調？', 'Am I a woody or a floral person?']] },
  rosa: { n: 'Rosa Bellini', zh: '服裝珠寶腕錶設計', en: 'Clothing, jewellery & watch design', hi: ['想為什麼場合打扮？我幫你想設計方向。', 'What is the occasion? I will sketch a direction with you.'], q: [['婚禮賓客要怎麼穿？', 'What should I wear as a wedding guest?'], ['幫我挑一支配西裝的腕錶', 'Pick a watch to go with a suit'], ['珍珠要怎麼戴才不老氣？', 'How do I wear pearls in a modern way?']] },
  thomas: { n: 'Thomas', zh: '莊園園丁', en: 'Estate gardener', hi: ['莊園今天很安靜。想種點什麼嗎？', 'The estate is quiet today. Fancy planting something?'], q: [['這個季節適合種什麼？', 'What should I plant this season?'], ['鳶尾根為什麼要等那麼久？', 'Why does orris take so long?'], ['薰衣草要怎麼照顧？', 'How do I look after lavender?']] },
  arthur: { n: 'Arthur', zh: '莊園蒸餾師', en: 'Estate distiller', hi: ['蒸餾器剛暖好。想知道花怎麼變成香氣嗎？', 'The still is warm. Want to know how flowers become scent?'], q: [['蒸餾是怎麼做的？', 'How does distillation work?'], ['原精和精油有什麼不同？', 'What is the difference between absolute and essential oil?']] },
  olivia: { n: 'Olivia', zh: '倫敦花藝師', en: 'London florist', hi: ['今天想送花給誰？', 'Who are the flowers for today?'], q: [['道歉該送什麼花？', 'Which flowers say sorry?'], ['幫我配一束生日花束', 'Make me a birthday bouquet']] },
  margaret: { n: 'Margaret', zh: '莊園茶屋', en: 'Estate tea house', hi: ['來，坐一下。想喝點什麼？', 'Come, sit down. What would you like to drink?'], q: [['下午茶配什麼茶？', 'Which tea for afternoon tea?'], ['睡前喝什麼比較放鬆？', 'Something calming before bed?']] },
};
const NPC_PERSONA = { Eleanor: 'eleanor', Olivier: 'olivier', Thomas: 'thomas', Arthur: 'arthur', Olivia: 'olivia', Margaret: 'margaret', 'Rosa Bellini': 'rosa' };
const ASK = { hist: (() => { try { return JSON.parse(localStorage.getItem('am_ask') || '{}'); } catch (e) { return {}; } })(), persona: 'eleanor' };
const askSave = () => { try { for (const k in ASK.hist) ASK.hist[k] = ASK.hist[k].slice(-16); localStorage.setItem('am_ask', JSON.stringify(ASK.hist)); } catch (e) { } };
const qkP = (k) => { const q = QUICK().find(x => x.k === k); return q && q.p; };
const AI_ACT = {
  boulevard: [['回到紫藤大道', 'Back to Wisteria Boulevard'], () => travel(POIS[0])],
  flagship: [['逛旗艦店', 'Visit the flagship store'], () => openShop('flagship')],
  mall: [['去購物中心', 'Go to the mall'], () => travel(qkP('mall'))],
  parfum: [['帶我去調香吧', 'Take me to the Parfumerie'], () => { const sh = ML.shops.find(x => x.flagship === 'parfum'); if (sh) travel(['Parfumerie', 'spot', 'mall', sh.inside.x, sh.inside.y, PI, () => openPerfumer()]); else travel(qkP('mall')); }],
  mirror: [['去試衣鏡試穿', 'Try it at the fitting mirror'], () => travel(qkP('mirror'))],
  couture: [['去高級訂製', 'Visit AROMAKER Couture'], () => travel(qkP('couture'))],
  jewel: [['去珠寶腕錶', 'See jewellery & watches'], () => travel(qkP('jewel'))],
  lounge: [['去會員禮遇中心', 'Go to the Members\u2019 Lounge'], () => travel(qkP('lounge'))],
  estate: [['去科茲窩莊園', 'Go to the Cotswolds estate'], () => travel(qkP('estate'))],
  seeds: [['去莊園種子舖', 'Visit the seed shop'], () => travel(['種子舖', 'spot', 'estate', ES.spots.seed.x + 1.2, ES.spots.seed.z + 1.2, PI * .75, () => seedShop()])],
  tea: [['去莊園茶屋', 'Visit the tea house'], () => travel(['莊園茶屋', 'spot', 'estate', ES.spots.tea.x + 1.2, ES.spots.tea.z + 1.2, PI * .75])],
  hq: [['去 AI 總部', 'Visit the AI headquarters'], () => travel(qkP('hq'))],
  bag: [['打開購物袋', 'Open my bag'], () => openBag()],
  membership: [['看會員方案', 'See memberships'], () => openExternal(siteUrl(memberActive() ? '/membership' : '/membership-guide'))],
  photo: [['拍一張照', 'Take a photo'], () => photoMode(true)],
};
function askActions(acts) { if (!acts || !acts.length) return; const d = document.createElement('div'); d.className = 'aacts'; for (const k of acts) { const a = AI_ACT[k]; if (!a) continue; const b = document.createElement('button'); b.textContent = `→ ${L(a[0][0], a[0][1])}`; b.onclick = () => { snd('click'); trk('ask_action'); closePanels(); try { a[1](); } catch (e) { } }; d.append(b); } $('askLog').append(d); $('askLog').scrollTop = 1e6; }
function askType(el, text) { el.textContent = ''; let i = 0; const step = () => { i = Math.min(text.length, i + Math.max(2, Math.ceil(text.length / 60))); el.textContent = text.slice(0, i); $('askLog').scrollTop = 1e6; if (i < text.length) setTimeout(step, 24); }; step(); }
// voice input (Web Speech API where the browser offers it)
const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let askRec = null;
function askMic() {
  if (!SR) { toast(L('這個瀏覽器不支援語音輸入', 'Voice input is not available in this browser')); return; }
  if (askRec) { askRec.stop(); return; }
  const r = new SR(); askRec = r; r.lang = isEN() ? 'en-GB' : 'zh-TW'; r.interimResults = true; r.maxAlternatives = 1; $('askMic').classList.add('on');
  let fin = ''; r.onresult = (e) => { let t = ''; for (let i = e.resultIndex; i < e.results.length; i++) { if (e.results[i].isFinal) fin += e.results[i][0].transcript; else t += e.results[i][0].transcript; } $('askIn').value = fin + t; };
  r.onend = () => { askRec = null; $('askMic').classList.remove('on'); if (fin.trim()) askSend(fin.trim()); };
  r.onerror = () => { askRec = null; $('askMic').classList.remove('on'); };
  try { r.start(); } catch (e) { askRec = null; $('askMic').classList.remove('on'); }
}
function openAsk(seed, persona) { trk('ask_open');
  if (typeof seed === 'string' && PERSONA[seed] && !persona) { persona = seed; seed = null; }
  closePanels(); closeDlg(); ASK.persona = persona || ASK.persona || 'eleanor'; const P = PERSONA[ASK.persona]; const log = $('askLog'); log.innerHTML = '';
  const H = ASK.hist[ASK.persona] || [];
  if (!H.length) askBubble('a', L(`${greetPart()}${ST.nick ? `，${ST.nick}` : ''}。我是 ${P.n}。${LIVE.label ? `${LIVE.city}現在${LIVE.zh || LIVE.label}${LIVE.temp != null ? ` ${Math.round(LIVE.temp)}°` : ''}，` : ''}${P.hi[0]}`, `${greetPart()}${ST.nick ? `, ${ST.nick}` : ''}. I'm ${P.n}. ${LIVE.label ? `It's ${(LIVE.en || LIVE.label).toLowerCase()}${LIVE.temp != null ? ` and ${Math.round(LIVE.temp)}°` : ''} in ${LIVE.city}. ` : ''}${P.hi[1]}`));
  else { for (const m of H) { askBubble(m.role === 'user' ? 'u' : 'a', m.text); } const clr = document.createElement('button'); clr.className = 'aclr'; clr.textContent = L('重新開始對話', 'Start a new conversation'); clr.onclick = () => { ASK.hist[ASK.persona] = []; askSave(); openAsk(null, ASK.persona); }; $('askLog').prepend(clr); }
  const who = $('askWho'); who.innerHTML = ''; for (const k of Object.keys(PERSONA)) { const b = document.createElement('button'); b.className = k === ASK.persona ? 'on' : ''; b.textContent = PERSONA[k].n.split(' ')[0]; b.title = L(PERSONA[k].zh, PERSONA[k].en); b.onclick = () => openAsk(null, k); who.append(b); }
  const chips = $('askChips'); chips.innerHTML = ''; for (const q of P.q) { const t = L(q[0], q[1]); const b = document.createElement('button'); b.textContent = t; b.onclick = () => askSend(t); chips.append(b); }
  $('askT').textContent = `${P.n} · ${L(P.zh, P.en)}`; $('askS').textContent = L('依你的當地時間、天氣與喜好私人回覆', 'Personal replies shaped by your local time, weather and taste'); $('askIn').placeholder = L(`想問 ${P.n.split(' ')[0]} 什麼？`, `Ask ${P.n.split(' ')[0]} anything…`); $('askGo').textContent = L('送出', 'Send'); $('askNote').textContent = L('AI 回覆僅供參考；價格與訂單以官網為準。', 'AI replies are guidance only; prices and orders are confirmed on the official site.');
  $('pAsk').classList.remove('hide'); $('scrim').classList.remove('hide'); if (seed) askSend(seed); else if (!TOUCH) setTimeout(() => $('askIn').focus(), 200);
}
$('askGo').onclick = () => askSend(); if ($('askMic')) { $('askMic').onclick = askMic; if (!SR) $('askMic').style.display = 'none'; } $('askIn').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); askSend(); } });
function askBubble(who, text) { const d = document.createElement('div'); d.className = 'ab ' + who; d.textContent = text; $('askLog').append(d); $('askLog').scrollTop = 1e6; return d; }
async function askSend(text) {
  const msg = (text ?? $('askIn').value).trim(); if (!msg) return; trk('ask_send'); $('askIn').value = ''; askBubble('u', msg); const wait = askBubble('a typing', '…');
  const h = realHour(), f = (ST.formulas || []).slice(-1)[0];
  try {
    const H = (ASK.hist[ASK.persona] = ASK.hist[ASK.persona] || []); const r = await aiCall('world.concierge', { persona: ASK.persona, message: msg, lang: isEN() ? 'en' : 'zh', history: H.slice(-6), context: { city: cityOf(zoneNow()).name, localTime: `${dateLabel()} ${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`, weather: LIVE.label || undefined, tempC: LIVE.temp == null ? undefined : LIVE.temp, place: (PLACE[cur] || '').slice(0, 40), nick: (ST.nick || '').slice(0, 24) || undefined, recentFormula: f ? String(f.name || '').slice(0, 120) : undefined, wishlist: (ST.wish || []).slice(0, 8).map(x => String(x).slice(0, 60)) } });
    wait.remove(); const bub = askBubble('a', ''); askType(bub, r.reply); askActions(r.actions); H.push({ role: 'user', text: msg }, { role: 'assistant', text: r.reply }); askSave(); snd('chime');
  } catch (e) { wait.remove(); askBubble('a', e.message && !/fetch/i.test(e.message) ? e.message : L('禮賓暫時無法回覆，請稍後再試。', 'The concierge cannot reply just now. Please try again shortly.')); }
}

/* ---------------- a daily welcome between London and Taipei: real local times, the visitor's name, one line for today ---------------- */
const isEN = () => (S.lang === 'en' || (S.lang !== 'zh' && !/^zh/i.test(navigator.language || 'zh')));
const L = (zh, en) => isEN() ? en : zh;
const DAY_LINES = [
  ['倫敦的霧散得慢，正好讓你慢慢挑。', 'London fog lifts slowly, which suits a slow choice.'],
  ['好的香氣不必大聲，靠近的人自然會記得。', 'A good scent never needs to be loud; those close to you will remember.'],
  ['今天穿一件讓你想走遠一點的衣服。', 'Wear something today that makes you want to walk a little further.'],
  ['台北的雨和倫敦的雨，聞起來其實很像。', 'Rain in Taipei and rain in London smell more alike than you think.'],
  ['鳶尾根要等上好幾年，值得的東西都不急。', 'Orris root takes years to ripen; worthwhile things are rarely in a hurry.'],
  ['你的品味，就是你最安靜的自我介紹。', 'Your taste is the quietest way to introduce yourself.'],
  ['在泰晤士河邊停一下，什麼都不買也很好。', 'Pause by the Thames. Buying nothing is perfectly fine too.'],
  ['一點點佛手柑，就能讓星期一亮起來。', 'A touch of bergamot can brighten a Monday.'],
  ['被記得的不是香水的名字，而是你出現的那一刻。', 'People remember the moment you arrived, not the name of the perfume.'],
  ['給自己留一個只屬於你的味道。', 'Keep one scent that belongs only to you.'],
  ['好的西裝和好的香氣一樣，都是為了讓你更像你。', 'A good suit and a good scent do the same job: make you more yourself.'],
  ['今晚的倫敦，燈會為你多亮一會兒。', 'Tonight, London keeps its lights on a little longer for you.'],
  ['慢慢逛，莊園的花不會跑掉。', 'Take your time; the estate flowers are not going anywhere.'],
  ['從台北到倫敦，九千多公里，一步就到。', 'Over nine thousand kilometres from Taipei to London, and here in a single step.'],
];
const clockIn = (tz) => { try { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()); } catch (e) { return '--:--'; } };
function greetPart() { const hh = Math.floor(realHour()); return hh < 5 ? L('夜深了', 'Good evening') : hh < 12 ? L('早安', 'Good morning') : hh < 18 ? L('午安', 'Good afternoon') : L('晚安', 'Good evening'); }
function langLanding() {
  const set = (id, zh, en) => { const e = $(id); if (e) e.textContent = L(zh, en); };
  const k = document.querySelector('#title .tl-k'); if (k) k.textContent = L('倫敦時尚世界', 'THE LONDON FASHION WORLD');
  { const ev = $('tlEvent'); if (ev) { const S0 = W.season || {}; const t = S0.festive ? L('冬季限定 · 聖誕倫敦', 'WINTER · CHRISTMAS IN LONDON') : S0.key === 'bloom' ? L('春季限定 · 紫藤花開', 'SPRING · WISTERIA IN BLOOM') : S0.key === 'autumn' ? L('秋季 · 金色倫敦', 'AUTUMN · GOLDEN LONDON') : S0.key === 'summer' ? L('夏季 · 倫敦長日', 'SUMMER · LONG LONDON EVENINGS') : ''; ev.textContent = t; ev.classList.toggle('on', !!t); } }
  { const b = $('bEnter'); if (b && !pendingStart) { b.textContent = ''; const g1 = document.createElement('span'); g1.className = 'gem'; const g2 = g1.cloneNode(); b.append(g1, L('進入世界', 'Enter the world'), g2); } }
  const tr = $('trips'); if (tr && tr.firstChild) tr.firstChild.textContent = L('其他旅程 ', 'More journeys ');
  set('bOffice', '參觀辦公室', 'Visit the office'); set('bFilm', '▶ 品牌影片 90 秒', '▶ Film · 90 s');
}
function applyLang() { try { for (const l of LABELS) if (l.userData && l.userData.role) { const tx = new THREE.CanvasTexture(T.label('Clara', L(l.userData.role[0], l.userData.role[1]))); tx.colorSpace = THREE.SRGBColorSpace; l.material.map = tx; l.material.needsUpdate = true; } } catch (e) { } try { if (typeof updateLoad === 'function' && !inGame) setTimeout(updateLoad, 0); } catch (e) { } try { langLanding(); } catch (e) { }
  const dock = { go: ['傳送', 'Travel'], mall: ['商場', 'Mall'], fit: ['試衣鏡', 'Mirror'], bag: ['購物袋', 'Bag'], me: ['設定', 'Settings'] };
  document.querySelectorAll('#dock button').forEach((b) => { const k = b.dataset.k, sp = b.querySelector('span'); if (dock[k] && sp) sp.textContent = L(...dock[k]); });
  const v = $('dockVip'); if (v) v.textContent = memberActive() ? L('會員', 'Member') : L('加入會員', 'Join');
  if ($('shotShare')) { $('shotShare').textContent = L('分享', 'Share'); $('shotSave').textContent = L('儲存', 'Save'); $('shotX').textContent = L('繼續拍照', 'Keep shooting'); }
  document.documentElement.lang = isEN() ? 'en-GB' : 'zh-Hant-TW';
}
function greet(force) {
  const today = dayKey();
  if (!force && ST.greetDay === today) return;
  if (cutscene || dlgOpen || panelOpen() || !inGame) { setTimeout(() => greet(force), 2500); return; }
  if (ST.greetDay !== today) { ST.visitDays = (ST.visitDays || 0) + 1; ST.greetDay = today; save(); }
  const el = $('greet'), nick = ST.nick || (MEM.user && MEM.user.name) || '', day = Math.floor(Date.now() / 864e5), line = DAY_LINES[day % DAY_LINES.length];
  el.innerHTML = ''; const h = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; el.appendChild(e); return e; };
  const lg = h('button', 'glang', isEN() ? '中文' : 'English'); lg.onclick = () => { S.lang = isEN() ? 'zh' : 'en'; save(); syncSet(); applyLang(); trScan(); greet(true); };
  h('div', 'gk', 'AROMAKER LONDON');
  h('h3', '', nick ? L(`${greetPart()}，${nick}。`, `${greetPart()}, ${nick}.`) : L(`${greetPart()}，歡迎來到倫敦。`, `${greetPart()}, and welcome to London.`));
  const cl = h('div', 'gclock'); for (const [zh, en, tz] of [['倫敦', 'London', 'Europe/London'], ['台北', 'Taipei', 'Asia/Taipei']]) { const c = document.createElement('div'); const t = document.createElement('b'); t.textContent = clockIn(tz); const n = document.createElement('span'); n.textContent = L(zh, en); c.append(t, n); cl.appendChild(c); }
  h('div', 'gdate', `${dateLabel()}${LIVE.label ? ` · ${cityOf(zoneNow()).name} ${LIVE.label}${LIVE.temp != null ? ` ${Math.round(LIVE.temp)}°` : ''}` : ''}`);
  h('div', 'gscent', `${L('今日香氣', 'Today’s scent')} · ${scentForecast()}`);
  h('p', 'gline', isEN() ? `“${line[1]}”` : `「${line[0]}」`);
  h('div', 'gvisit', ST.visitDays > 1 ? L(`這是你第 ${ST.visitDays} 天來到 AROMAKER 倫敦`, `Day ${ST.visitDays} of your AROMAKER London`) : L('第一次來？跟著地上的金色箭頭走就好', 'First visit? Just follow the golden arrows on the ground'));
  const b = h('button', 'cta gold', L('開始今天的漫步', 'Begin today’s stroll')); b.onclick = () => { el.classList.remove('on'); snd('click'); setTimeout(() => el.classList.add('hide'), 500); };
  const b2 = h('button', 'gask', L('✦ 問問 Eleanor：今天穿什麼、擦什麼', '✦ Ask Eleanor what to wear today')); b2.onclick = () => { trk('greet_ask'); el.classList.remove('on'); setTimeout(() => el.classList.add('hide'), 500); openAsk(); };
  el.classList.remove('hide'); void el.offsetWidth; el.classList.add('on'); snd('chime');
}
/* ---------------- estate seed shop: fixed-content seeds and the natural materials kit, paid through the official checkout ---------------- */
let ESTATE_GOODS = null;
async function loadEstateGoods() {
  if (ESTATE_GOODS) return ESTATE_GOODS;
  if (onSite) { try { const r = await trpcGet('catalog.estateGoods'); if (Array.isArray(r) && r.length) return (ESTATE_GOODS = r); } catch (e) { } }
  return (ESTATE_GOODS = [{ id: null, handle: 'estate-seed-orris', title: 'Estate Seed · Orris Root', priceInPence: 800 }, { id: null, handle: 'estate-seed-vanilla', title: 'Estate Seed · Vanilla', priceInPence: 500 }, { id: null, handle: 'natural-materials-tasting-kit', title: 'Natural Materials Tasting Kit', priceInPence: 3500 }]);
}
async function seedShop() {
  const F = farm(), R = F.rare || {}, t = tierIdx(), G = await loadEstateGoods(), by = (h) => G.find(x => x.handle === h);
  const buy = async (h) => { const p = by(h); if (!p) { toast('這項商品暫時無法購買'); return; } await loadCatalog(); if (!CATALOG.find(c => c.handle === p.handle)) CATALOG.push(p); addToBag(p); openBag(); };
  const lines = [`你的種子：通用稀有種子 ${F.seeds || 0} 包（可種鳶尾根或香草）、鳶尾根 ${R.orris || 0}、香草 ${R.vanilla || 0}。`,
    '鳶尾根種子 £8（14 天，後調裡最珍貴）、香草種子 £5（7 天，溫室植物，Premier 以上可種）。內容固定，不抽獎，也不賣加速生長。',
    '天然原料試香組 £35：6 支 5 ml 天然調香原料，寄到府上，並附鳶尾根與香草種子各 1 包。',
    memberActive() ? `你的方案每月另外贈送 ${SEEDS_BY_TIER[t]} 包稀有種子。` : '會員每月贈送稀有種子：Stylish 1 包、Premier 3 包、Private Circle 6 包。'];
  const opts = [{ t: '鳶尾根種子 · £8', pri: true, fn: () => buy('estate-seed-orris') }];
  if (t >= 2) opts.push({ t: '香草種子 · £5', pri: false, fn: () => buy('estate-seed-vanilla') });
  opts.push({ t: '天然原料試香組 · £35', pri: false, fn: () => buy('natural-materials-tasting-kit') });
  if (!memberActive()) opts.push({ t: '查看會員方案', pri: false, fn: () => openExternal(siteUrl(memberActive() ? '/membership' : '/membership-guide')) });
  opts.push({ t: '先逛逛', pri: false });
  say('Beatrice', '種子舖', lines, opts);
}
/* ---------------- concierge offers: the real AROMAKER services, at the moment they matter ----------------
   Official prices only; every button leads to the official site to pay. Each kind shows at most once a day,
   never twice within 2½ minutes, and never on top of a dialog or panel. */
const OFFERS = (() => { try { return JSON.parse(localStorage.getItem('am_offer') || '{}'); } catch (e) { return {}; } })();
let offerLast = -1e9, offerT = 0;
function offer(kind, o, tries = 0) {
  if (OFFERS[kind] === dayKey() || !inGame) return;
  if (!o.force && performance.now() - offerLast < 150000) return;
  if (dlgOpen || panelOpen() || document.body.classList.contains('skyfly') || !$('chap').classList.contains('hide')) { if (tries < 8) setTimeout(() => offer(kind, o, tries + 1), 5000); return; }
  OFFERS[kind] = dayKey(); try { localStorage.setItem('am_offer', JSON.stringify(OFFERS)); } catch (e) { }
  offerLast = performance.now(); trk('offer_show');
  const el = $('offer'); el.innerHTML = ''; const h = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; el.appendChild(e); return e; };
  h('div', 'ok', o.k); h('h4', '', o.t); if (o.d) h('p', '', o.d);
  if (o.lines) { const l = h('div', 'ol'); for (const [a, sub, pr] of o.lines) { const r = document.createElement('div'); const L = document.createElement('span'); L.textContent = a; if (sub) { const sm = document.createElement('small'); sm.textContent = sub; L.appendChild(sm); } const P = document.createElement('b'); P.textContent = pr; r.append(L, P); l.appendChild(r); } }
  const ob = h('div', 'ob'); const close = () => { el.classList.remove('on'); document.body.classList.remove('offerOn'); setTimeout(() => el.classList.add('hide'), 450); };
  const b2 = document.createElement('button'); b2.textContent = o.alt || L('稍後再說', 'Maybe later'); b2.onclick = () => { snd('click'); close(); };
  const b1 = document.createElement('button'); b1.className = 'pri'; b1.textContent = o.cta; b1.onclick = () => { snd('click'); trk('offer_click'); close(); o.fn(); };
  ob.append(b2, b1); if (o.note) h('div', 'on2', o.note);
  el.classList.remove('hide'); void el.offsetWidth; el.classList.add('on'); document.body.classList.add('offerOn'); snd('chime');
  clearTimeout(offerT); offerT = setTimeout(close, 16000);
}
function offerSociety() {
  if (memberActive()) return;
  offer('society', { k: 'AROMAKER SOCIETY', t: L('成為會員，倫敦為你多開一扇門', 'Membership opens one more door in London'), d: L('會員權益在官網與這個世界同步生效。', 'Benefits apply on the website and in this world alike.'),
    lines: [['Stylish', L('線上會員沙龍 · 會員設計費 · 莊園 8 畦花圃', 'Online salons · member design fees · 8 estate beds'), L('£29／月', '£29 / month')], ['Premier', L('編號 Passport · 每年 2 份設計簡報 · 莊園 12 畦', 'Numbered Passport · 2 design briefs a year · 12 beds'), L('£99／月', '£99 / month')], ['Private Circle', L('邀請制 · 年度專屬訂製計畫', 'By invitation · annual bespoke programme'), L('£3,600 起', 'from £3,600')]],
    cta: L('查看會員方案', 'See memberships'), fn: () => openExternal(siteUrl(memberActive() ? '/membership' : '/membership-guide')), note: L('年繳 Stylish £290、Premier £990 · 以 Stripe 英鎊付款', 'Annual: Stylish £290, Premier £990 · paid in GBP via Stripe') });
}
function offerCommission(kinds) {
  const t = tierIdx(), tn = [L('訪客價', 'Visitor rate'), L('Stylish 會員價', 'Stylish rate'), L('Premier 會員價', 'Premier rate'), L('Private Circle 價', 'Private Circle rate')][t];
  const rows = Object.entries(DFEE).filter(([k]) => !kinds || kinds.includes(k)).map(([k, [n, fees]]) => [L(`${n}設計委託`, `${({ clothing: "Clothing", jewellery: "Jewellery", watch: "Watch" })[k] || n} design`), tn, GBP(fees[t])]);
  offer('commission', { force: true, k: 'AROMAKER ATELIER', t: L('把這套造型做成你的', 'Make this look your own'), d: L('設計師依你試穿的單品，為你畫出專屬設計稿。', 'A designer sketches a bespoke piece from the items you tried on.'), lines: rows,
    cta: L('委託設計', 'Commission a design'), fn: () => $('fitBrief') ? $('fitBrief').click() : openExternal(UK + '/?view=atelier'), note: t === 2 ? L('Premier 可改用年度設計簡報額度', 'Premier can use an annual design brief instead') : L('打樣、製作與運送另行報價', 'Samples, making and delivery are quoted separately') });
}
function offerBoutique() {
  offer('boutique', { k: 'THE BOUTIQUE', t: L('今晚的精選', 'Tonight\u2019s selection'), d: L('購物中心的品牌現貨，結帳走官方商店。', 'In-stock house pieces, with checkout through the official store.'),
    lines: [['Nocturne Discovery Set', L('夜間香氛探索組', 'Evening discovery set'), '£95'], ['Private Atelier Gift', L('私人工坊禮盒', 'Private atelier gift box'), '£145']],
    cta: L('逛旗艦店', 'Visit the flagship'), fn: () => openShop('flagship') });
}
/* ---------------- AROMAKER Atelier smart fitting mirror ---------------- */
const LOOK = [
  ['g-champagne-gown', 'garment', '香檳金斜裁絲緞長禮服', '#d9bf8a'], ['g-ivory-suit', 'garment', '象牙白雙排扣西裝', '#efe6d4'], ['g-wisteria-tulle', 'garment', '紫藤薄紗層次禮服', '#b9a3d8'],
  ['g-velvet-tuxedo', 'garment', '墨綠絲絨晚宴外套', '#1f4a3c'], ['g-black-column', 'garment', '黑色緞面極簡長洋裝', '#1b1b1e'], ['g-camel-coat', 'garment', '駝色羊絨裹身大衣', '#b88a5a'],
  ['j-diamond-tassel', 'jewellery', '白金鑽石流蘇項鍊', '#e8eef4'], ['j-pearl-drops', 'jewellery', '南洋珍珠垂墜耳環', '#f4efe6'], ['j-sapphire-pendant', 'jewellery', '藍寶石墜飾項鍊', '#2a46b8'], ['j-rose-bangle', 'jewellery', '玫瑰金鑽石手環', '#d9a08a'],
  ['w-rose-dress', 'watch', '玫瑰金機械正裝錶', '#d9a08a'], ['w-steel-diver', 'watch', '午夜藍鋼製潛水錶', '#1d2a5a'], ['w-pearl-ladies', 'watch', '珍珠母貝鑽圈女錶', '#f4efe6'],
];
const KIND_ZH = { garment: '服裝', jewellery: '珠寶', watch: '腕錶' };
function pieceSVG(id, col) {
  const k = id[0], g = `<defs><linearGradient id="pg${id}" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="${col}"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient></defs>`, f = `url(#pg${id})`;
  if (k === 'g') { const coat = id.includes('coat') || id.includes('suit') || id.includes('tuxedo');
    return `<svg viewBox="0 0 80 110" width="66" height="92">${g}${coat ? `<path d="M26 14 L40 22 L54 14 L64 30 L60 98 L20 98 L16 30Z" fill="${f}"/><path d="M40 22 L36 60 L40 98 L44 60Z" fill="#000" opacity=".18"/><path d="M26 14 L16 30 L10 70 L18 72 L22 40" fill="${f}"/><path d="M54 14 L64 30 L70 70 L62 72 L58 40" fill="${f}"/><circle cx="44" cy="52" r="1.6" fill="#c9a25a"/><circle cx="44" cy="62" r="1.6" fill="#c9a25a"/>`
      : `<path d="M32 10 Q40 16 48 10 L50 34 Q52 44 46 48 L60 104 L20 104 L34 48 Q28 44 30 34Z" fill="${f}"/><path d="M34 48 Q40 52 46 48" stroke="#fff" stroke-opacity=".35" fill="none"/><path d="M40 52 L38 104" stroke="#000" stroke-opacity=".12"/>`}<path d="M40 2 v8" stroke="#c9a25a" stroke-width="1.5"/></svg>`; }
  if (k === 'j') { if (id.includes('pearl')) return `<svg viewBox="0 0 80 110" width="66" height="92">${g}<circle cx="28" cy="40" r="3" fill="#c9a25a"/><circle cx="52" cy="40" r="3" fill="#c9a25a"/><path d="M28 43v10M52 43v10" stroke="#c9a25a"/><circle cx="28" cy="62" r="9" fill="${f}"/><circle cx="52" cy="62" r="9" fill="${f}"/></svg>`;
    if (id.includes('bangle')) return `<svg viewBox="0 0 80 110" width="66" height="92">${g}<ellipse cx="40" cy="56" rx="26" ry="14" fill="none" stroke="${f}" stroke-width="6"/><ellipse cx="40" cy="56" rx="26" ry="14" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1" stroke-dasharray="2 3"/></svg>`;
    return `<svg viewBox="0 0 80 110" width="66" height="92">${g}<path d="M14 20 Q40 66 66 20" fill="none" stroke="#c9a25a" stroke-width="1.6"/>${id.includes('tassel') ? [0, 1, 2, 3, 4].map(i => `<path d="M${34 + i * 3} 44 v${16 + (i % 2) * 6}" stroke="#e8eef4" stroke-width="1.6"/><circle cx="${34 + i * 3}" cy="${62 + (i % 2) * 6}" r="2" fill="#fff"/>`).join('') : `<path d="M40 44 l9 12 l-9 14 l-9 -14z" fill="${f}" stroke="#e8eef4"/>`}</svg>`; }
  return `<svg viewBox="0 0 80 110" width="66" height="92">${g}<rect x="32" y="8" width="16" height="30" rx="4" fill="#3a2a20"/><rect x="32" y="72" width="16" height="30" rx="4" fill="#3a2a20"/><circle cx="40" cy="55" r="20" fill="#c9a25a"/><circle cx="40" cy="55" r="16" fill="${f}"/><path d="M40 55 L40 44 M40 55 L48 58" stroke="#111" stroke-width="1.6"/><rect x="60" y="52" width="5" height="6" rx="1" fill="#c9a25a"/></svg>`;
}
const FIT = { photo: null, picks: [], tab: 'garment', ai: null, busy: false, result: null, consent: false, overlays: [] };
async function fitAvailability() { if (FIT.ai !== null) return FIT.ai; if (!onSite) return (FIT.ai = false); try { const r = await trpcGet('fitting.availability'); FIT.ai = !!(r && r.ai); } catch (e) { FIT.ai = false; } return FIT.ai; }
function shrinkPhoto(file) { return new Promise((res, rej) => { const img = new Image(); img.onload = () => { const m = 1024, k = Math.min(1, m / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); res(c.toDataURL('image/jpeg', .88)); }; img.onerror = rej; img.src = URL.createObjectURL(file); }); }
async function trpcCall(path, input) { const r = await fetch(`/api/trpc/${path}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ json: input }) }); const j = await r.json(); if (j && j.error) throw new Error(j.error.json?.message || '服務暫時無法使用'); return j?.result?.data?.json; }
function openFitting(preKind) { trk('fitting_open');
  closeDlg(); closePanels(); if (preKind) FIT.tab = preKind; FIT.result = null; renderFitting(); $('pFit').classList.remove('hide'); $('scrim').classList.remove('hide'); fitAvailability().then(() => renderFitting());
}
function renderFitting() {
  const R = $('fitBody'); if (!R) return; const ai = FIT.ai, P = FIT.picks;
  R.innerHTML = `<div class="fit-stage"><div class="fit-frame" id="fitFrame">${FIT.result ? `<img class="fit-img" src="${FIT.result}" alt="試穿結果">` : FIT.photo ? `<img class="fit-img" src="${FIT.photo}" alt="你的照片">` : '<div class="fit-empty"><b>上傳一張你的照片</b><span>正面或微側身、全身或半身、光線充足的照片效果最好</span></div>'}<div class="fit-ov" id="fitOv"></div>${FIT.busy ? '<div class="fit-busy"><i></i><span>AI 正在為你試穿，約需 20–40 秒…</span></div>' : ''}</div>
    <div class="fit-acts"><label class="fit-up">📷 ${FIT.photo ? '換一張照片' : '上傳照片'}<input id="fitFile" type="file" accept="image/jpeg,image/png,image/webp" hidden></label>${FIT.result ? '<a class="fit-btn" id="fitDl" download="aromaker-fitting.jpg">下載</a><button class="fit-btn" id="fitSave">存到梳妝間</button>' : ''}</div></div>
    <div class="fit-side"><div class="fit-tabs">${['garment', 'jewellery', 'watch'].map(k => `<button data-k="${k}" class="${FIT.tab === k ? 'on' : ''}">${KIND_ZH[k]}</button>`).join('')}</div>
    <div class="fit-grid">${LOOK.filter(x => x[1] === FIT.tab).map(([id, , zh, col]) => `<button class="fit-card${P.includes(id) ? ' on' : ''}" data-id="${id}">${pieceSVG(id, col)}<span>${zh}</span></button>`).join('')}</div>
    <div class="fit-picked">${P.length ? '已選：' + P.map(id => LOOK.find(x => x[0] === id)[2]).join('、') : '一次可選 1 件服裝、最多 2 件珠寶、1 支腕錶'}</div>
    <label class="fit-consent"><input type="checkbox" id="fitOk" ${FIT.consent ? 'checked' : ''}> 這是我本人、已滿 18 歲的照片。我同意把照片送到 AI 影像服務生成試穿效果；AROMAKER 不保存你上傳的原始照片。</label>
    <button class="fit-go" id="fitGo" ${FIT.busy ? 'disabled' : ''}>${ai ? '✨ AI 真實試穿' : '即時疊戴試穿（珠寶與腕錶）'}</button>
    <div class="fit-note">${ai ? (MEM.user ? '生成的試穿圖是 AI 示意，實際版型、尺寸與材質以訂製成品為準。' : '使用 AI 真實試穿需要先登入會員帳號。') : onSite ? 'AI 試穿服務目前未開放，先用疊戴模式：把珠寶、腕錶拖到你照片上的位置，用下方滑桿調整大小。' : 'AI 真實試穿在 www.aromaker.com 登入會員後可使用；這裡先用疊戴模式試戴珠寶與腕錶。'}</div>
    ${!ai && FIT.overlays.length ? '<input id="fitSize" type="range" min="20" max="220" value="' + (FIT.overlays[FIT.overlays.length - 1].s) + '">' : ''}
    <div class="fit-buy"><button class="fit-btn" id="fitBrief">委託訂製這套</button><button class="fit-btn" id="fitPerks">會員設計簡報權益</button></div></div>`;
  R.querySelectorAll('.fit-tabs button').forEach(b => b.onclick = () => { FIT.tab = b.dataset.k; renderFitting(); });
  R.querySelectorAll('.fit-card').forEach(b => b.onclick = () => { const id = b.dataset.id, kind = id[0]; if (P.includes(id)) FIT.picks = P.filter(x => x !== id); else { const lim = { g: 1, j: 2, w: 1 }[kind]; const same = P.filter(x => x[0] === kind); FIT.picks = (same.length >= lim ? P.filter(x => x !== same[0]) : P).concat(id); } snd('click'); renderFitting(); });
  $('fitFile').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; if (f.size > 25e6) { toast('照片太大了，請選 25MB 以下的照片'); return; } try { FIT.photo = await shrinkPhoto(f); FIT.result = null; FIT.overlays = []; renderFitting(); } catch (er) { toast('讀不到這張照片，請換一張'); } };
  $('fitOk').onchange = (e) => { FIT.consent = e.target.checked; };
  if ($('fitDl')) $('fitDl').href = FIT.result;
  if ($('fitSave')) $('fitSave').onclick = () => { ST.fits = [{ url: FIT.result, picks: FIT.picks.slice(), t: Date.now() }, ...(ST.fits || [])].slice(0, 6); save(); toast('已存到梳妝間'); };
  $('fitBrief').onclick = () => { const names = FIT.picks.map(id => LOOK.find(x => x[0] === id)[2]); if (!names.length) { toast('先選幾件想試的單品'); return; } copyText(`AROMAKER 訂製委託：${names.join('、')}。來源：倫敦世界 Atelier 智慧試衣鏡。`); toast('已複製委託內容，貼給 aromaker.uk 設計工坊即可'); openExternal(UK + '/?view=atelier'); };
  $('fitPerks').onclick = () => { $('pFit').classList.add('hide'); openMember('perks'); };
  if ($('fitSize')) $('fitSize').oninput = (e) => { const o = FIT.overlays[FIT.overlays.length - 1]; if (o) { o.s = +e.target.value; drawOverlays(); } };
  $('fitGo').onclick = fitGo; drawOverlays();
}
function drawOverlays() { const ov = $('fitOv'); if (!ov || FIT.result) return; ov.innerHTML = ''; FIT.overlays.forEach((o, i) => { const d = document.createElement('div'); d.className = 'fit-o'; d.style.left = o.x + '%'; d.style.top = o.y + '%'; d.style.width = o.s + 'px'; d.innerHTML = pieceSVG(o.id, LOOK.find(x => x[0] === o.id)[3]).replace(/width="66" height="92"/, 'width="100%" height="100%"');
  d.onpointerdown = (e) => { e.preventDefault(); const r = ov.getBoundingClientRect(); const mv = (ev) => { o.x = Math.max(0, Math.min(100, (ev.clientX - r.left) / r.width * 100)); o.y = Math.max(0, Math.min(100, (ev.clientY - r.top) / r.height * 100)); d.style.left = o.x + '%'; d.style.top = o.y + '%'; }; const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); FIT.overlays.splice(i, 1); FIT.overlays.push(o); };
  ov.append(d); }); }
async function fitGo() {
  if (!FIT.photo) { toast('先上傳一張你的照片'); return; } if (!FIT.picks.length) { toast('先選擇想試穿的單品'); return; }
  if (!FIT.ai) { // on-device try-on: jewellery & watches are layered onto the photo and can be dragged into place
    const acc = FIT.picks.filter(id => id[0] !== 'g'); if (!acc.length) { toast('服裝需要 AI 真實試穿，疊戴模式先試珠寶與腕錶'); return; }
    FIT.overlays = acc.map((id, i) => ({ id, x: id[0] === 'w' ? 30 : 50, y: id.includes('pearl-drops') ? 24 : id[0] === 'w' ? 62 : 36 + i * 4, s: id[0] === 'w' ? 70 : 90 })); renderFitting(); toast('把單品拖到合適的位置，滑桿可調整大小'); return; }
  if (!MEM.user) { toast('請先登入會員帳號'); location.href = siteUrl('/login'); return; }
  if (!FIT.consent) { toast('請先勾選照片使用同意'); return; }
  FIT.busy = true; renderFitting();
  try { const r = await trpcCall('fitting.tryOn', { photo: FIT.photo, pieces: FIT.picks, consent: true }); FIT.result = r.url; snd('fanfare'); setTimeout(() => offerCommission([...new Set(FIT.picks.map(id => ({ garment: 'clothing', jewel: 'jewellery', jewellery: 'jewellery', watch: 'watch' })[LOOK.find(x => x[0] === id)[1]]).filter(Boolean))]), 2500); toast('試穿完成'); }
  catch (e) { toast(e.message || '試穿暫時失敗，請稍後再試'); }
  FIT.busy = false; renderFitting();
}

/* ---------------- official shopping bag & Stripe checkout ---------------- */
let CATALOG = null;
async function loadCatalog() { if (CATALOG) return CATALOG; if (onSite) { try { const r = await trpcGet('catalog.products'); if (Array.isArray(r) && r.length) return (CATALOG = r); } catch (e) { } }
  return (CATALOG = [{ id: null, handle: 'nocturne-discovery-set', title: 'Nocturne Discovery Set', shortDescription: '香氛探索組', priceInPence: 9500 }, { id: null, handle: 'private-atelier-gift', title: 'Private Atelier Gift', shortDescription: '私人工坊禮盒', priceInPence: 14500 }]); }
const pence = (p) => GBP((p / 100).toFixed(2).replace(/\.00$/, ''));
function bagCount() { return (ST.bag || []).reduce((a, b) => a + b.qty, 0); }
function bagTotal() { return (ST.bag || []).reduce((a, b) => a + b.qty * b.price, 0); }
function renderBag() { const n = bagCount(); if ($('cartTxt')) $('cartTxt').textContent = n ? `購物袋 ${n} 件 · ${pence(bagTotal())}` : '購物袋是空的'; if ($('bCheckout')) $('bCheckout').textContent = n ? '查看購物袋 · 結帳' : '逛官方商品'; }
function addToBag(p) { trk('bag_add'); ST.bag = ST.bag || []; const it = ST.bag.find(x => x.handle === p.handle); if (it) it.qty = Math.min(10, it.qty + 1); else ST.bag.push({ id: p.id, handle: p.handle, title: p.title, price: p.priceInPence, qty: 1 }); save(); renderBag(); snd('chime'); toast(`已放進購物袋：${p.title}`); }
async function openBag() { trk('bag_open');
  await loadCatalog(); const b = ST.bag || []; closePanels();
  $('shopT').textContent = '購物袋 · Shopping Bag'; $('shopS').textContent = '官方商品以英鎊計價，經 Stripe 安全付款';
  const G = $('shopG'); G.innerHTML = '';
  if (!b.length) { const e = document.createElement('div'); e.className = 'bnote'; e.textContent = '購物袋是空的。AROMAKER 旗艦店與 Parfumerie 的官方商品可以直接加入。'; G.append(e); }
  for (const it of b) { const el = document.createElement('div'); el.className = 'card';
    el.innerHTML = `<div class="bt" style="background:#10302a">${/^estate-seed/.test(it.handle) ? '<svg viewBox="0 0 64 64" width="64" height="64" fill="none" stroke="#d8bb82" stroke-width="2" stroke-linecap="round"><rect x="16" y="10" width="32" height="44" rx="4" fill="#173d33"/><path d="M32 46V30"/><path d="M32 34c-6 0-9-4-9-9 6 0 9 4 9 9zM32 31c0-6 4-9 9-9 0 6-4 9-9 9z" fill="#2f6b4f"/><path d="M22 16h20"/></svg>' : bottleSVG('#d8bb82')}</div><b></b><small></small><div class="p"><span class="pr"></span><span class="qty"><button data-d="-1">−</button><em></em><button data-d="1">＋</button></span></div>`;
    el.querySelector('b').textContent = it.title; el.querySelector('small').textContent = `單價 ${pence(it.price)}`; el.querySelector('.pr').textContent = pence(it.price * it.qty); el.querySelector('em').textContent = it.qty;
    el.querySelectorAll('.qty button').forEach(q => q.onclick = () => { it.qty += +q.dataset.d; if (it.qty <= 0) ST.bag = ST.bag.filter(x => x !== it); if (it.qty > 10) it.qty = 10; save(); renderBag(); openBag(); }); G.append(el); }
  if (b.length) { if (MEM.user) await refreshPoints();
    const sub = bagTotal(), canUse = Math.min(Math.floor(sub * .2), PTS.available), useP = canUse > 0 && ST.usePts !== false, paid = sub - (useP ? canUse : 0), earn = Math.floor(paid * (MEM.user ? PTS.rate : (tierIdx() ? [3, 5, 8, 10][tierIdx()] : 3)) / 100);
    const f = document.createElement('div'); f.className = 'bagfoot';
    f.innerHTML = `<div><span>小計</span><b>${pence(sub)}</b></div>` +
      (canUse > 0 ? `<label class="ptsuse"><input type="checkbox" id="bPts" ${useP ? 'checked' : ''}> 使用 A 點數折抵 <b>−${pence(canUse)}</b><small>可用 ${PTS.available.toLocaleString()} 點 · 單筆最多折抵 20%</small></label><div><span>應付</span><b>${pence(paid)}</b></div>` : '') +
      `<small class="ptsearn">這筆付款完成後約可得 <b>${earn.toLocaleString()}</b> A 點數（14 天後可用）${MEM.user ? '' : ' · 登入會員才會累積'}</small>` +
      `<small>運費與稅金於 Stripe 結帳頁確認</small><button class="cta gold" id="bPay">安全結帳 · Stripe</button>`;
    G.append(f); $('bPay').onclick = payBag; if ($('bPts')) $('bPts').onchange = (e) => { ST.usePts = e.target.checked; save(); openBag(); }; }
  $('cartBar').style.display = 'none'; if ($('pShop').classList.contains('hide')) togglePanel('pShop');
}
async function payBag() {
  const b = ST.bag || []; if (!b.length) return; trk('checkout_start');
  if (!onSite) { toast('請到 www.aromaker.com 的倫敦世界登入會員後結帳'); openExternal('https://www.aromaker.com/'); return; }
  if (!MEM.user) { toast('請先登入會員帳號再結帳'); location.href = siteUrl('/login'); return; }
  const btn = $('bPay'); if (btn) { btn.disabled = true; btn.textContent = '正在建立安全結帳…'; }
  try { await loadCatalog(); const lines = b.map(it => { const p = CATALOG.find(c => c.handle === it.handle); if (!p || !p.id) throw new Error(`「${it.title}」目前無法購買`); return { productId: p.id, quantity: it.qty }; });
    const order = await trpcCall('catalog.createOrderIntent', { lines }); const co = await trpcCall('catalog.createCheckout', { orderIntentReference: order.reference, redeemPoints: ST.usePts !== false && PTS.available > 0 });
    if (!co || !co.checkoutUrl) throw new Error('結帳頁暫時無法開啟'); ST.lastOrder = order.reference; ST.bag = []; save(); renderBag(); location.href = co.checkoutUrl; }
  catch (e) { toast(e.message || '結帳暫時失敗，請稍後再試'); if (btn) { btn.disabled = false; btn.textContent = '安全結帳 · Stripe'; } }
}

function checkout() {
  const c = ST.cart || []; if (!c.length) { toast('心願單是空的，先逛逛吧'); return; }
  closePanels();
  const perfume = c.some(x => x.shop === 'AROMAKER'), wear = c.some(x => x.shop !== 'AROMAKER');
  const lines = [`心願單 ${c.length} 件：${c.map(x => x.n).join('、')}。`, '商場裡的單品是展示款，不在這裡收款。收藏後會以數位分身放進你的梳妝間。'];
  if (perfume) lines.push('AROMAKER 香水可在官方商店購買，以英鎊結帳。');
  if (wear) lines.push('喜歡的服裝、珠寶與腕錶，可以到 aromaker.uk 設計工坊委託專屬設計。');
  const ch = [{ t: '收藏到梳妝間', pri: true, fn: () => placeOrder(c.slice()) }];
  if (perfume) ch.push({ t: '前往官方商店', pri: false, fn: () => openShop('flagship') });
  if (wear) ch.push({ t: '委託設計', pri: false, fn: () => openExternal(UK + '/?view=atelier') });
  ch.push({ t: '再逛逛', pri: false });
  say('禮賓', 'AROMAKER LONDON', lines, ch);
}
function placeOrder(items) {
  const now = Date.now(); ST.twins = ST.twins || [];
  for (const it of items) if (!ST.twins.some(t => t.n === it.n)) ST.twins.unshift({ n: it.n, shop: it.shop, col: it.col || '#10302a', no: (ST.twins.length + 1), t: now });
  ST.bags = (ST.bags || 0) + items.length; const col = new THREE.Color(items[items.length - 1].col || '#10302a').getHex(); for (const k in player.hs) player.hs[k].bag = col;
  ST.cart = []; save(); renderCart(); renderQuests(); burst(player.g.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xffd58a, 40); snd('chime');
  toast(`${items.length} 件數位分身已收進梳妝間`);
}
$('bCheckout').onclick = () => openBag();
function openStore(sh) {
  storeMeta(sh);
  $('shopT').textContent = sh.name; $('shopS').textContent = `${sh.sub} · 展示款，加入心願單後可收藏或委託設計`;
  const G = $('shopG'); G.innerHTML = '';
  const FASH = { couture: 'garment', atelier: 'garment', dress: 'garment', bridal: 'garment', jewel: 'jewellery', ring: 'jewellery', watch: 'watch' }, fk = FASH[sh.item];
  if (fk) { $('shopS').textContent = `${sh.sub} · 可到 Atelier 智慧試衣鏡試穿，或委託訂製`; const list = LOOK.filter(x => x[1] === fk || (sh.item === 'jewel' && x[1] === 'watch'));
    for (const [id, kind, zh, col] of list) { const el = document.createElement('div'); el.className = 'card'; el.innerHTML = `<div class="bt" style="background:${sh.col}">${pieceSVG(id, col)}</div><b></b><small></small><div class="p"><button class="try">試衣鏡試穿</button><button class="sv">收藏</button></div>`;
      el.querySelector('b').textContent = zh; el.querySelector('small').textContent = `${sh.name} · 訂製款`;
      el.querySelector('.try').onclick = () => { FIT.picks = FIT.picks.filter(x => x[0] !== id[0] || id[0] === 'j').concat(FIT.picks.includes(id) ? [] : [id]); if (cur === 'mall') openFitting(kind); else { toast('智慧試衣鏡在購物中心的 AROMAKER Atelier'); openFitting(kind); } };
      el.querySelector('.sv').onclick = () => { placeOrder([{ n: zh, shop: sh.name, col: sh.col }]); }; G.append(el); }
    renderBag(); $('cartBar').style.display = ''; if ($('pShop').classList.contains('hide')) togglePanel('pShop'); return; }
  (STORE_ITEMS[sh.item] || []).forEach((n) => {
    const el = document.createElement('div'); el.className = 'card'; const p = priceOf(n);
    el.innerHTML = `<div class="bt" style="background:${sh.col}"><div style="font-size:46px;line-height:1">${ITEM_ICON[sh.item] || '🛍️'}</div></div><b></b><small></small><div class="p"><span class="pr">展示款</span><button></button></div>`;
    el.querySelector('b').textContent = n; el.querySelector('small').textContent = sh.name;
    const b = el.querySelector('button'); b.textContent = (ST.cart || []).some(x => x.n === n) ? '已加入' : '加入心願單';
    b.onclick = () => { toggleCart(n, sh.name, p); if (ST.cart.length) ST.cart[ST.cart.length - 1].col = sh.col; openStore(sh); };
    G.append(el);
  });
  renderBag(); $('cartBar').style.display = '';
  if ($('pShop').classList.contains('hide')) togglePanel('pShop');
}
function openShop(kind) {
  const isF = kind === 'florist'; $('shopT').textContent = isF ? 'The London Florist' : 'AROMAKER 旗艦店';
  $('shopS').textContent = isF ? '挑一束花帶在身上，之後會出現在你的任務紀錄裡' : '官方商品可加入購物袋，經 Stripe 安全結帳';
  const G = $('shopG'); G.innerHTML = '';
  if (!isF) for (const [n, d, p, c] of [['Nocturne Discovery Set', '香氛探索組 · 煙燻鳶尾、雪松、琥珀', 95, '#2a2238'], ['Private Atelier Gift', '私人工坊禮盒', 145, '#3a2a1a']]) {
    const el = document.createElement('div'); el.className = 'card';
    el.innerHTML = `<div class="bt" style="background:${c}">${bottleSVG('#d8bb82')}</div><b></b><small></small><div class="p"><span class="pr">${GBP(p)}</span><button>加入購物袋</button></div>`;
    el.querySelector('b').textContent = n; el.querySelector('small').textContent = d; el.querySelector('button').onclick = async () => { await loadCatalog(); const prod = CATALOG.find(x => x.title === n) || { id: null, handle: n.toLowerCase().replace(/\s+/g, '-'), title: n, priceInPence: p * 100 }; addToBag(prod); }; G.append(el); }
  (isF ? BOUQ : BOTTLES).forEach(([n, d, c]) => {
    const el = document.createElement('div'); el.className = 'card';
    el.innerHTML = `<div class="bt" style="background:${isF ? '#f3efe5' : '#0d2420'}">${isF ? bouqSVG(c) : bottleSVG(c)}</div><b></b><small></small><div class="p"><span class="pr">${isF ? '任務花束' : '官方商店 · 英鎊'}</span><button></button></div>`;
    el.querySelector('b').textContent = n; el.querySelector('small').textContent = d;
    const b = el.querySelector('button'); const on = isF ? ST.bouquetName === n : (ST.cart || []).some(x => x.n === n); b.textContent = isF ? (on ? '已選擇' : '選這束') : (on ? '已加入' : '加入心願單');
    b.onclick = () => { if (isF) { ST.bouquet = true; ST.bouquetName = n; toast(`你挑了「${n}」`); snd('chime'); renderQuests(); } else { toggleCart(n, 'AROMAKER', 0); const it = ST.cart.find(x => x.n === n); if (it) it.col = '#10302a'; } save(); openShop(kind); };
    G.append(el);
  });
  renderBag(); $('cartBar').style.display = isF ? 'none' : '';
  if ($('pShop').classList.contains('hide')) togglePanel('pShop');
}

/* ---------------- scenes ---------------- */
function setScene(sc) {
  if (ML.video) { if (sc === 'mall') ML.video.play().catch(() => { }); else ML.video.pause(); }
  cur = sc; if (['city', 'mall', 'lobby', 'office', 'estate'].includes(sc)) trk('scene_' + sc); if (sc === 'mall') setTimeout(() => { if (cur === 'mall') offerBoutique(); }, 9000); const s = sceneOf(sc); try { applyTime(S.t); } catch (e) { }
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
  const st = ops.stats; $('aiSt').innerHTML = `<div><b>${st.done.toLocaleString()}</b><span>本次模擬完成</span></div><div><b>${st.auto}</b><span>自主核准（模擬）</span></div><div><b style="color:${st.pending.length ? '#ffb347' : '#fff4dc'}">${st.pending.length}</b><span>待董事長簽核</span></div>`;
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
const WELCOME_EN = {
  city: 'Welcome to AROMAKER LONDON! Walk down the boulevard: the mall is on your left, our headquarters in the A Tower on your right, and the flagship at the very end. The Members\u2019 Lounge is beside the flagship \u2014 do look in on your benefits.',
  lobby: 'Welcome to AROMAKER headquarters! Collect a visitor pass at reception ahead, tap through the gates and take the lift to 8F to see our AI team at work.',
  mall: 'Welcome! Four flagship salons \u2014 haute couture, fine jewellery, the fitting mirror and the scent bar \u2014 and ten boutiques you can walk straight into. The golden armillary in the atrium is the loveliest photo spot.',
};
const WELCOME = {
  city: ['WELCOME TO', 'AROMAKER LONDON', '倫敦時尚世界 · 紫藤大道', '歡迎來到 AROMAKER LONDON 時尚世界！沿著紫藤大道走，左邊是購物中心，右邊是總部大樓 A 塔，盡頭是旗艦店。會員禮遇中心就在旗艦店旁，記得去看看你的會員權益～'],
  lobby: ['WELCOME TO', 'AROMAKER HEADQUARTERS', 'A 塔 · 1F 大廳', '歡迎來到 AROMAKER 總部！先到前面的接待處登記訪客證，刷證過閘門，再搭電梯上 8F，看看我們的 AI 團隊怎麼自己運作。'],
  mall: ['WELCOME TO', 'AROMAKER LONDON', '泰晤士河畔 · 天空購物中心', '歡迎光臨！四間旗艦沙龍：高級訂製、頂級珠寶、試衣魔鏡、調香吧，還有十間精品店都能直接走進去。中庭的金色天球儀是最美的拍照點～'],
};
function npcBubble(c, fi, dur = 1.6) { if (c.real) return;
  const g = new THREE.Group(); const bg = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, transparent: true, depthWrite: false })); bg.scale.setScalar(1.05); g.add(bg);
  const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: faceTex[fi], transparent: true, depthWrite: false })); const a = faceTex[fi].userData.aspect || 1; f.scale.set(.78 * a, .78, 1); f.position.z = .01; g.add(f);
  sceneOf(cur).add(g); const t0 = performance.now();
  const tick = () => { const t = (performance.now() - t0) / 1000, k = t / dur; g.position.set(c.pos.x, 2.3 + Math.sin(t * 5) * .03, c.pos.z); g.scale.setScalar(Math.min(1, t * 6) * (k > .85 ? Math.max(0, (1 - k) / .15) : 1) * .62); if (k < 1) requestAnimationFrame(tick); else g.parent && g.parent.remove(g); };
  tick();
}
function welcome(kind, force) {
  const spk = SPK[kind]; ST.seen = ST.seen || {}; if (!spk || ((welcomed[kind] || ST.seen[kind]) && !force) || !player) return; welcomed[kind] = true; ST.seen[kind] = 1; save();
  const pp = player.g.position; spk.face = Math.atan2(pp.x - spk.pos.x, pp.z - spk.pos.z);
  cutscene = true; autoWalk = null; document.body.classList.add('cine');
  const [k, t, sub, q0] = WELCOME[kind]; const q = WELCOME_EN[kind] ? L(q0, WELCOME_EN[kind]) : q0; $('wlK').textContent = k; $('wlT').textContent = t; $('wlS').textContent = sub; $('wlQ').textContent = '';
  { const sk = document.getElementById('wlSkip'); if (sk) sk.textContent = L('點擊略過', 'Tap to skip'); }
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
  if (k === 'drip') { tone(1568, t, .18, 'sine', .07); tone(2349, t + .05, .3, 'sine', .04); }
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
  rainG2.gain.value = damp(rainG2.gain.value, S.wx === 'rain' && cur === 'city' ? .06 : cur === 'estate' && ES.rainAmt ? ES.rainAmt * .09 : 0, 2, dt);
  birdT -= dt; if (birdT < 0 && ((cur === 'city' && dayish > .5 && S.wx !== 'rain') || (cur === 'estate' && (ES.rainAmt || 0) < .05)) && S.snd === 'on') { birdT = 3 + Math.random() * 6; const t = AC.currentTime, f = 2400 + Math.random() * 1500; for (let i = 0; i < 3; i++) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(f, t + i * .12); o.frequency.exponentialRampToValueAtTime(f * 1.4, t + i * .12 + .08); g.gain.setValueAtTime(.0001, t + i * .12); g.gain.linearRampToValueAtTime(.025, t + i * .12 + .02); g.gain.exponentialRampToValueAtTime(.0001, t + i * .12 + .1); o.connect(g).connect(master); o.start(t + i * .12); o.stop(t + i * .12 + .12); } }
}

/* ---------------- title / game flow ---------------- */
let titleT = 0;
(function loadMeter() { const t0 = performance.now(); const setP = (v) => { const i = document.querySelector('#prog i'), p = document.getElementById('loadPct'); if (i) i.style.width = v + '%'; if (p) p.textContent = Math.round(v) + '%'; };
  const tick = () => { if (worldReady) { setP(100); return; } setP(Math.min(94, 100 * (1 - Math.exp(-(performance.now() - t0) / 3500)))); requestAnimationFrame(tick); }; requestAnimationFrame(tick); })();
function updateLoad() { try { $('title').classList.toggle('ready', !!worldReady); if (worldReady && !pendingStart) langLanding(); } catch (e) { } $('loadTxt').textContent = worldReady ? (TOUCH ? L('點地面或推搖桿就能走 · 進度自動保存在這台裝置', 'Tap the ground or use the joystick to walk · progress saves on this device') : L('WASD 步行 · F 擺姿勢 · 進度自動保存在這台裝置', 'WASD to walk · F to pose · progress saves on this device')) : L('正在建造倫敦…', 'Building London…'); $('prog').firstElementChild.style.width = worldReady ? '100%' : '40%'; if (worldReady) $('prog').style.opacity = 0; }
let pendingStart = null; try { langLanding(); } catch (e) { }
function startGame(fromTravel, opts = {}) {
  if (!worldReady) { pendingStart = () => startGame(fromTravel, opts); $('bEnter').textContent = L('載入中…', 'Loading…'); return; }
  pendingStart = null; try { langLanding(); } catch (e) { }
  ensureAudio(); inGame = true; document.body.classList.add('ingame'); applyLang(); fetchWeather(true); trScan(); if (!TRK.entered) { TRK.entered = 1; trk('enter'); trk(isEN() ? 'lang_en' : 'lang_zh'); trk(S.view === 'fp' ? 'view_fp' : 'view_tp'); setTimeout(() => trk('stay_1m'), 60e3); setTimeout(() => trk('stay_3m'), 180e3); setTimeout(() => { trk('stay_10m'); trkFlush(); }, 600e3); setTimeout(trkFlush, 3000); } setTimeout(() => greet(), 2500); if (!ST.tipTap) setTimeout(() => { if (!inGame) return; coach(TOUCH ? L('輕點地面就能走過去 · 點人物或店面會自動走去打開', 'Tap the ground to walk there · tap a person or shop to walk over and open it') : L('點地面就能走過去 · 點人物或店面會自動走去打開；也可以用 WASD', 'Click the ground to walk there · click a person or shop to open it · or use WASD')); ST.tipTap = 1; save(); }, 16000); setTimeout(renderQuests, 200); syncMembership();
  $('title').classList.add('hide'); $('hud').classList.remove('hide');
  if (TOUCH) { $('joy').classList.remove('hide'); $('tbtn').classList.remove('hide'); }
  if (!player) spawnPlayer();
  if (opts.office) { fadeTo(() => enterOffice()); renderQuests(); return; }
  if (!fromTravel) {
    player.onRing = false;
    if (savedPos && !opts.fresh && Math.abs(savedPos[0] - chanX(savedPos[1])) > 2.2) placePlayer(savedPos[0], savedPos[1], savedPos[2] || PI, 'city'); else placePlayer(4.6, 92, PI, 'city');
    camPitch = .3;
    setTimeout(() => { const pp = player.g.position, f = player.face; const sp = SPK.city; if (sp) { let best = null; for (const [fw, sd] of [[2.6, 1.2], [2.6, -1.2], [2.2, 2.2], [2.2, -2.2], [3.2, 0]]) { const x = pp.x + Math.sin(f) * fw + Math.cos(f) * sd, z = pp.z + Math.cos(f) * fw - Math.sin(f) * sd; if (Math.abs(x - chanX(z)) > 2.9 && Math.abs(x) < 22) { best = [x, z]; break; } } if (best) sp.pos.set(best[0], 0, best[1]); sp.label.position.set(sp.pos.x, 2.1, sp.pos.z); } welcome('city'); }, 1400);
    setTimeout(() => { const hp = $('help'); if (hp) hp.classList.add('gone'); }, 14000);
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
  if (frameNo % 20 === 1) { S.t = realHour(); applyTime(S.t); }
  overcast.position.copy(camera.position); cloudM.uniforms.uTime.value = t; clouds.position.x = camera.position.x; clouds.position.z = camera.position.z;
  for (const a of W.anim) a(t, dt);
  for (const m of W.waterMats) { m.normalMap.offset.x = t * .012; m.normalMap.offset.y = t * .02; }
  if (worldReady) {
    if (inGame && player) { updateRide(dt); updatePlayer(dt); updateCamera(dt); updateFly(dt, t); }
    else { titleT += dt; const a = Math.sin(titleT * .05) * .12; camera.position.set(Math.sin(a) * 6, 4.2 + Math.sin(titleT * .1) * .3, 78 + Math.cos(titleT * .07) * 2); camera.lookAt(0, 30, -64); camera.fov = innerWidth < innerHeight ? 76 : 50; camera.updateProjectionMatrix(); }
    if (cur === 'city') { updateNPCs(dt); updatePigeons(t, dt); updateRain(dt); }
    if (cur === 'city' && inGame && player && !$('fade').classList.contains('on') && W.portal) { const pp = player.g.position; if (pp.x < -21.1 && Math.abs(pp.z - 22) < 1.9 && (performance.now() - (window.__lastMall || 0)) > 3000) { window.__lastMall = performance.now(); goThrough(-22.8, 22, enterMall); }
      // every arcade shop door on the boulevard is a real entrance: walk in and you are inside that boutique in the mall
      if ((performance.now() - (window.__lastMall || 0)) > 3000) for (const d of CITY_DOORS) if (Math.abs(pp.x) > 22.25 && Math.sign(pp.x) === d.side && Math.abs(pp.z - d.z) < .95) { window.__lastMall = performance.now(); goThrough(d.side * 22.9, d.z, () => enterMallShop(d.mi)); break; } }
    if (cur === 'city' && inGame && player && W.hq && !$('fade').classList.contains('on')) { const pp = player.g.position; if (pp.x > 20.0 && Math.abs(pp.z + 34) < 1.2 && (performance.now() - (window.__lastMall || 0)) > 4000) { window.__lastMall = performance.now(); goThrough(21.8, -34, enterLobby); } }
    if (cur === 'mall' && inGame && player && !$('fade').classList.contains('on') && player.g.position.z > ML.exitZ && Math.abs(player.g.position.x) < 1.3 && (performance.now() - (window.__lastMall || 0)) > 4000) { window.__lastMall = performance.now(); goThrough(0, ML.D / 2 - .4, exitMallNow); }
    // seamless links: walk onto a Skyway pad or out of the estate gate and you fly; walk into the lift and it takes you up or down
    if (inGame && player && !FLY && !cutscene && !dlgOpen && !$('fade').classList.contains('on') && performance.now() - (window.__skyCd || 0) > 4500) { const pp = player.g.position, mv = Math.hypot(player.vel.x, player.vel.z) > .3;
      if (cur === 'city' && mv && Math.hypot(pp.x - CITY_PAD.x, pp.z - CITY_PAD.z) < 3.25) { window.__skyCd = performance.now(); toast('AROMAKER SKYWAY 登機 · 前往科茲窩香料莊園'); skyway('city', 'estate'); }
      else if (cur === 'estate' && mv && (Math.hypot(pp.x - 9.2, pp.z - 30.8) < 3.35 || (pp.z > 32.5 && Math.abs(pp.x) < 2.6))) { window.__skyCd = performance.now(); toast('AROMAKER SKYWAY 登機 · 返回倫敦紫藤大道'); skyway('estate', 'city'); }
      else if (cur === 'lobby' && mv && ST.pass && pp.z < -LB.D / 2 + 2.6 && LB.lifts.some(l => Math.abs(pp.x - l.x) < 1.15)) { window.__skyCd = performance.now(); rideLift('up'); }
      else if (cur === 'office' && mv && Math.hypot(pp.x - OF.spots.exit.x, pp.z - OF.spots.exit.z) < .95) { window.__skyCd = performance.now(); rideLift('down'); } }
    if (cur === 'lobby' && inGame && player) {
      const pp = player.g.position;
      if (!$('fade').classList.contains('on') && pp.z > LB.exitZ && Math.abs(pp.x) < 1.4 && (performance.now() - (window.__lastMall || 0)) > 3000) { window.__lastMall = performance.now(); goThrough(0, LB.D / 2 + .3, exitLobbyNow); }
      if (!ST.pass && pp.z < LB.gateZ + .95 && pp.z > LB.gateZ - 1.2) { pp.z = LB.gateZ + .95; if (performance.now() - (window.__gateMsg || 0) > 3000) { window.__gateMsg = performance.now(); toast('閘門關閉 · 請先到接待處登記訪客證'); } }
      for (const g of LB.gates) { let want = 0; const near = (p) => Math.abs(p.x - g.x) < .9 && Math.abs(p.z - g.z) < 1.4; if (ST.pass && near(pp)) want = 1; for (const c of walkers.lobby) if (c.visible && near(c.pos)) want = 1; g.open += (want - g.open) * Math.min(1, dt * 6); g.fl1.rotation.y = -g.open * PI / 2; g.fl2.rotation.y = g.open * PI / 2; }
    }
    ops.update(dt); if (cur === 'office') updatePackets(dt);
    if (cur !== 'city') { updateWalkers(walkers[cur], dt); for (const a of INT[cur].anim) a(t, dt); }
    if (frameNo % 60 === 0) updateOfficeStaff();
    updateEmote(dt); { const sc = sceneOf(cur); const ru = sc.userData; if (!ru.realT || t - ru.realT > 6) { ru.realT = t; realify(sc); } if (gtao) gtao.blendIntensity = cur === 'city' || cur === 'estate' ? .9 : 1.05; } if (PPL[cur]) PPL[cur].update(camera, dt); crowds[cur].update(camera, dt);
    if (player && (frameNo & 3) === 0) { const pp = player.g.position; for (const l of LABELS) { const d = Math.hypot(l.position.x - pp.x, l.position.z - pp.z), k = THREE.MathUtils.clamp((8 - d) / 3, 0, 1); l.visible = k > .02; if (l.material) { l.material.transparent = true; l.material.opacity = k; } } }
    updateHearts(dt); W.timeU && (W.timeU.value = t);
    updateOrbs(t, dt); updateVault(t); updateMarker(t); try { updateSeek(); } catch (e) { }
    try { fx.update(t, dt, { cur, city: scene, scene: sceneOf(cur), player, camera, night: nightF, nearPos: (nearI && !dlgOpen && !cutscene) ? nearI.pos() : null, renderer, active: inGame && !cutscene }); if (bloom) bloom.strength = cur === 'city' ? .38 + .22 * nightF : .44; grade.uniforms.uT.value = t; } catch (e) { } updateInteract(); updateTapMark(dt); try { updateReals(t); updateOutfits(dt); updateRequests(t); } catch (e) { window.__err = String(e && e.stack); } updateDlg(dt); updateAudio(dt);
    if (frameNo % 2 === 0 && inGame) drawMini();
    // shadow camera follows
    const fp = inGame && player ? player.g.position : new THREE.Vector3(0, 0, -20);
    const snap = 110 / QUAL[S.q].sh; sun.target.position.set(Math.round(fp.x / snap) * snap, 0, Math.round(fp.z / snap) * snap);
    sun.position.copy(lightDir).multiplyScalar(160).add(sun.target.position);
    if (frameNo % 120 === 0 && inGame) save();
  }
  const s = sceneOf(cur);
  if (W.streakU) W.streakU.value.copy(camera.position);
  { const tp = sun.target.position, moved = tp.x !== shadowKey.x || tp.z !== shadowKey.z; shadowKey.copy(tp); renderer.shadowMap.needsUpdate = S.q === 'high' || moved || frameNo % 2 === 0 || (player && Math.hypot(player.vel.x, player.vel.z) > .05); }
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
  OF.scene = null; Object.assign(OF, buildOffice(renderer, MAT.gold)); mark('office'); Object.assign(ML, buildMall(renderer, MAT.gold)); try { fx.addShafts(ML.scene); } catch (e) { } try { fx.addLampHalos(scene, W.lampPos); } catch (e) { } Object.assign(LB, buildLobby(renderer, MAT.gold)); Object.assign(CB, buildCabin(renderer, MAT.gold)); Object.assign(ES, buildEstate(renderer, MAT.gold)); mark('mall');
  W.gold.push(MAT.gold);
  buildNav(); buildOrbs(); buildPigeons(); buildMapBase(); buildPoiList();
  mark('misc'); const tex = await loadSprites(); mark('sprites'); { const bt = await new THREE.TextureLoader().loadAsync('sprites/tower_cut.webp'); bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = 8; W.backdrop(bt); } crowd = new Crowd(scene, tex, 120); ocrowd = new Crowd(OF.scene, tex, 60); mcrowd = new Crowd(ML.scene, tex, 150); lcrowd = new Crowd(LB.scene, tex, 50); Object.assign(crowds, { city: crowd, office: ocrowd, mall: mcrowd, lobby: lcrowd, cabin: new Crowd(CB.scene, tex, 4), estate: new Crowd(ES.scene, tex, 24) }); { const lo = S.q === 'low' ? .6 : 1; PPL = { city: new People3D(scene, crowd, Math.round(18 * lo)), office: new People3D(OF.scene, ocrowd, Math.round(18 * lo), 40), mall: new People3D(ML.scene, mcrowd, Math.round(14 * lo), 50), lobby: new People3D(LB.scene, lcrowd, 8, 40), cabin: new People3D(CB.scene, crowds.cabin, 3, 20), estate: new People3D(ES.scene, crowds.estate, 8, 60) }; initPeople(); } spawnPlayer(); player.h.visible = false;
  applyAccent(); applyQuality(); tmodeLabel(); syncSet(); applyTime(S.t);
  renderer.compile(scene, camera); mark('compile');
  EXITS = [V2(-14, 99), V2(14, 99), V2(0, 99), V2(-21, -3), V2(21, -7), V2(-21, 47), V2(21, 43), V2(-6, -41.2), V2(8, -41.2)];
  LOBBY_DOOR = V2(3, -41.2);
  VIEWS = [[V2(-6, -39), PI], [V2(6, 70), PI], [V2(chanX(33) - 3, 33), PI], [V2(-3, 20), PI], [V2(16, -38), PI * .95], [V2(-14, -38), PI * 1.05]];
  spawnNPCs();
  eleanor = spawnSpecial('O_travel', -3.5, -40.6, 0, 'Eleanor', '禮賓');
  florist = spawnSpecial('O_resort', -17.9, 58, PI / 2, 'Olivia', '花藝師');
  W.circles.push({ x: -3.5, z: -40.6, r: .5 });
  for (const d of DEPTS) { const [x, z, f] = d.staffAt; const c = spawnSpecial(d.staff[2], x, z, f, d.staff[0], d.staff[1], ocrowd, OF.scene); OF.circles.push({ x, z, r: .45 }); c.info = d.staff; c.dept = d; OF.staff.push(c); }
  { const c = spawnSpecial('O_casual', 16, 12.2, 0, 'Grace Holloway', 'Orchestrator Agent · 總機', ocrowd, OF.scene); c.info = ['Grace Holloway', 'Orchestrator Agent']; c.dept = { lines: ['歡迎來到 AROMAKER AI 總部，我是 Grace Holloway，總機型 Agent：你交代的事先到我這裡，我判斷該派給哪一位同事。', '這一層的每一位同事都是一個 AI Agent：靠窗的是策略層——研究 Ada、規劃 Owen、數據 Vera；這一側是執行層——品牌內容 Iris、影音 Leo、會員服務 Thea、財務 Felix，還有設計工作室的 Rosa。中間發光的是 AI 中樞，所有任務都在那裡派工，並通過四道安全閘門。', '董事長室在右後方的玻璃房，會議室正在開週會，歡迎四處參觀。'] }; OF.staff.push(c); OF.circles.push({ x: 16, z: 12.2, r: .45 }); }
  try { setupEstate(); } catch (e) { console.error('estate', e); window.__estErr = String(e && e.stack || e); }
  for (const f of [spawnOfficeStaff, updateOfficeStaff, spawnMall, spawnLobby, spawnAmbassadors, setupInteractions, buildVault, renderQuests]) { try { f(); } catch (e) { console.error(e); } }
  updateLoad();
  mark('spawn'); worldReady = true; updateLoad(); frame();
  if (pendingStart) pendingStart();
  // warm the interiors in the background: upload their textures and compile their shaders before the player walks in
  const warm = async (I) => { const texs = new Set(); I.scene.traverse((o) => { const ms = o.material ? [].concat(o.material) : []; for (const m of ms) for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap']) if (m[k]) texs.add(m[k]); }); if (I.scene.background && I.scene.background.isTexture) texs.add(I.scene.background); for (const t of texs) { renderer.initTexture(t); await new Promise(r => setTimeout(r, 0)); } try { await renderer.compileAsync(I.scene, camera); } catch (e) { renderer.compile(I.scene, camera); } };
  setTimeout(async () => { for (const [I, cy, k] of [[LB, 2.6, .9], [OF, 2.2, .85], [CB, 1.4, .9]]) { try { bakeRoomEnv(renderer, I.scene, 0, cy, 0, k); } catch (e) { console.warn(e); } await new Promise(r => setTimeout(r, 30)); } try { await warm(LB); await warm(OF); await warm(ML); } catch (e) { console.warn(e); } TT.warm = 'done'; }, 600);
  window.__dbg0 = () => JSON.stringify({ aw: autoWalk && [autoWalk.to.x, autoWalk.to.y, autoWalk.t], cutscene, cur, p: player.g.position.toArray().map(v => +v.toFixed(2)), dlg: dlgOpen });
  window.__CD = () => CITY_DOORS;
  try { wireDock(); } catch (e) { console.error('dock', e); }
  window.__game = { P3, get PPL() { return PPL; }, get REQS() { return REQS; }, talkRequest, enterMall, enterLobby, enterEstate, W, openReels, orbs, ST, greet, openAsk, askSend, fetchWeather, get LIVE() { return LIVE; }, realHour, seedShop, tapTo, dbg: () => ({ inGame, dlgOpen, panel: panelOpen(), ride: !!ride, cutscene: !!cutscene, photo: document.body.classList.contains("photo") }), get autoWalk() { return autoWalk; }, offerSociety, offerCommission, offerBoutique, KIOSK, openQuick, openFitting, openBag, FIT, ML, skyway, boardSkyway, get FLY() { return FLY; }, fx, renderer, farm, plotAct, distill, plotState, get ST() { return ST; }, ES, checkout, openBespoke, renderBespoke, get bq() { return bq; }, renderMember, openMember, renderQuests, pumpChapter, get chQ() { return chQ; }, get cine() { return cine; }, get cutscene() { return cutscene; }, get dlgOpen() { return dlgOpen; }, camera, OF, ML, crowds, scene, S, ST, get player() { return player; }, startGame, travel, POIS, applyTime, W, npcs, get cur() { return cur; }, interact, near: () => nearI && nearI.label(), ride: () => ride, enterOffice, setCam: (y, p, d) => { camYaw = y; camPitch = p; camDist = d; } };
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
  addInter({ scene: 'lobby', pos: V(LB.spots.lift), r: 2.4, label: () => ST.pass ? '走進電梯即可上 8F AI 總部' : '搭乘電梯', act: () => { if (!ST.pass) { toast('請先到接待處登記訪客證'); return; } say('電梯', 'ELEVATOR', ['要前往哪一層？'], [{ t: '8F · AI 總部辦公樓層', pri: true, fn: () => rideLift('up') }, { t: '12F · 頂樓會所（籌備中）', pri: false, fn: () => toast('12F 頂樓會所尚在籌備中，敬請期待') }]); } });
  for (const k of ['city', 'lobby', 'mall']) addInter({ scene: k, pos: () => SPK[k].pos, r: 1.8, label: () => L('和 Clara 打招呼', 'Say hello to Clara'), act: () => welcome(k, true) });
  addInter({ scene: 'lobby', pos: () => LB.guard.pos, r: 2, label: () => '與保全 Henry 交談', act: () => say('Henry', '大樓保全', ST.pass ? ['訪客證沒問題，請直接刷證通過閘門，電梯在正後方。'] : ['您好，閘門需要刷證才能通過。', '請先到前面的接待處找 Grace 登記訪客證。']) });
  addInter({ scene: 'lobby', pos: V(LB.spots.directory), r: 1.8, label: () => '樓層指引', act: () => say('樓層指引', 'DIRECTORY', ['12F · 頂樓露台 · 品牌會所（籌備中）', '8F · AI 總部辦公樓層：策略幕僚層、執行層、AI 中樞、董事長室、會議室、香氛實驗室', '1F · 大廳 · 接待處 · 安檢閘門 · AROMAKER Coffee · 貴賓休息區', '動線：接待處登記 → 刷證過閘門 → 電梯直達 8F']) });
  addInter({ scene: 'lobby', pos: V(LB.spots.cafe), r: 2, label: () => 'AROMAKER Coffee 點一杯', act: () => say('咖啡師', 'AROMAKER Coffee', ['今天推薦伯爵茶拿鐵，佛手柑的香氣跟我們的 No.03 很像喔。'], [{ t: '來一杯 £4.8', pri: true, fn: () => { burst(player.g.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xfff0d0, 25); toast('伯爵茶拿鐵，很倫敦'); } }]) });
  for (const sh of W.shops) addInter({ scene: 'city', pos: V(sh.door), r: 1.7, label: () => `進入 ${sh.name}`, act: () => sh.i === 0 ? openShop('flagship') : openStore(sh) });
  addInter({ scene: 'city', pos: V(W.spots.cafe), r: 3, label: () => '在露天咖啡座點一杯', act: () => say('咖啡座侍者', 'Covent Garden Café', ['晚安！今晚的特調是伯爵茶拿鐵，坐在紫藤下看塔燈亮起剛剛好。'], [{ t: '來一杯', fn: () => burst(player.g.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xfff0d0, 25) }]) });
  addInter({ scene: 'office', pos: V(OF.spots.exit), r: 2.4, label: () => '走進電梯即可回 1F 大廳', act: () => rideLift('down') });
  addInter({ scene: 'office', pos: V(OF.spots.plan), r: 1.8, label: () => '8F 樓層平面圖', act: () => say('8F 樓層平面圖', 'AI 總部', ['靠窗一排是策略幕僚層：市場分析部、營運決策部、投資部，右後方是董事長室。', '中間是 AI 中樞與四道安全閘門，左邊是財務部與香氛研發實驗室，右邊是茶水吧和會議室。', '靠這側是執行層：行銷部、影音製作部、客服中心。地上的金色導引線會帶你走完整層。']) });
  addInter({ scene: 'city', pos: V(W.spots.mallDoor), r: 2.8, label: () => '進入 AROMAKER LONDON 購物中心', act: () => goThrough(-22.9, 22, enterMall) });
  addInter({ scene: 'mall', pos: V(ML.spots.exit), r: 2.6, label: () => '返回倫敦街區', act: exitMall });
  for (const sh of ML.shops) addInter({ scene: 'mall', pos: V(sh.counter), r: 1.9, label: () => sh.flagship === 'parfum' ? '調香吧 · 調製你的專屬香水' : `在 ${sh.name} 選購`, act: () => sh.flagship === 'parfum' ? openPerfumer() : sh.kind === 'perfume' ? openShop('flagship') : openStore(sh) });
  for (const sh of ML.shops) addInter({ scene: 'mall', pos: V(new THREE.Vector3(sh.front.x, 0, sh.front.y)), r: 1.4, label: () => `${sh.name} · ${sh.sub}（走進店內選購）`, act: () => toast(`歡迎光臨 ${sh.name}，請到店內櫃台選購`) });
  for (const k of ['kiosk-18', 'kiosk18']) addInter({ scene: 'mall', pos: V(ML.spots[k]), r: 2, label: () => 'AROMAKER 香氛試香台', act: () => openShop('flagship') });
  addInter({ scene: 'mall', pos: V(ML.spots.fountain.clone().add(new THREE.Vector3(3.4, 0, 0))), r: 2, label: () => '調香師之牆', act: () => openMember('wall') });
  addInter({ scene: 'mall', pos: V(ML.spots.fountain), r: 2.4, label: () => '在金色天球儀前拍照', act: () => { camYaw = player.face; camPitch = .3; camDist = 5; doEmote(); burst(player.g.position.clone().add(new THREE.Vector3(0, 1.6, 0)), 0xffffff, 60); snd('chime'); toast('拍好了！'); } });
  for (const b of OF.boards) addInter({ scene: 'office', pos: V(b.pos), r: 1.8, label: () => `${b.d.name} · 部門看板`, act: () => say(b.d.name, `${b.d.layer} · ${b.d.en}`, b.d.kpi.map(k => '・' + k)) });
  addInter({ scene: 'office', pos: V(OF.spots.hub), r: 2.4, label: () => 'AI 中樞 · 任務派工', act: () => say('AI 中樞', 'AI HUB', ['所有部門的 AI 員工都透過這裡接收與回報任務。策略幕僚層定方向，執行層負責產出，中樞負責派工、排序與追蹤。', '每一個動作都要依序通過四道閘門：身分驗證 → 權限分級 → 頻率與額度限制 → 稽核日誌。異常行為會自動降級權限。']) });
  addInter({ scene: 'office', pos: V(OF.spots.kill), r: 1.6, label: () => '緊急停止開關', act: () => say('緊急停止開關', 'KILL SWITCH', ['這顆紅色按鈕可以在一秒內暫停所有 AI 員工的對外動作，只保留稽核紀錄。', '它從未被按下過——但它一直在這裡。'], [{ t: '不要按' }]) });
  addInter({ scene: 'office', pos: V(OF.spots.meeting), r: 2.2, label: () => '私人訂製諮詢室 · 香水與設計委託', act: () => say('Grace', 'AI 禮賓 · 私人訂製', ['歡迎來到私人訂製諮詢室。香水、服裝、珠寶、腕錶都可以在這裡先和 AI 整理方向。', '確定後我會把方向交給 aromaker.uk：香水由 AI 調香師完成，設計由設計工坊正式委託，價格以官網為準。'], [{ t: '開始訂製', pri: true, fn: openBespoke }, { t: '下次再說' }]) });
  if (OF.spots.robot) addInter({ scene: 'office', pos: V(OF.spots.robot), r: 2, label: () => '與服務機器人 Nova 互動', act: () => say('Nova', 'AI 服務機器人', ['你好，我是 Nova。我在 AI 中樞旁負責實體任務：送樣品、搬運香材、引導訪客。', '牆上那八面大屏，是 AROMAKER 各個工作室的即時畫面：調香實驗室、高訂設計、珠寶工坊、私人訂製沙龍、AI 營運中心、品牌廣告、物流客服，還有全球會員沙龍。', '這整層樓的 AI 員工系統，是香意國際為企業打造的同一套服務。如果你也經營一家公司，可以免費設計你的 AI 公司藍圖。'], [{ t: '免費設計 AI 公司藍圖', pri: true, fn: () => openExternal('https://www.aromaker.app/blueprint') }, { t: '謝謝 Nova', pri: false }]) });
  if (OF.spots.logi) addInter({ scene: 'office', pos: V(OF.spots.logi), r: 2.2, label: () => '禮盒包裝線 · 出貨中', act: () => say('禮盒包裝線', 'FULFILMENT', ['AROMAKER 官方訂單會在這條產線由機械手臂完成黑白禮盒包裝。', '訂單與出貨進度請到 aromaker.com 或 aromaker.uk 的會員帳戶查看。']) });
  addInter({ scene: 'office', pos: V(OF.spots.tea), r: 2, label: () => '茶水吧 · 來杯伯爵茶', act: () => { burst(player.g.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xfff0d0, 25); toast('伯爵茶的佛手柑香氣，很倫敦'); } });
  addInter({ scene: 'office', pos: V(OF.spots.ceo), r: 2.2, label: () => ops.stats.pending.length ? `董事長辦公桌 · ${ops.stats.pending.length} 件待簽核` : '董事長辦公桌', act: () => { const P = ops.stats.pending; if (!P.length) { say('董事長辦公桌', 'AROMAKER LONDON', ['目前沒有待簽核的事項。AI 員工正依權限分級自動運作：小額自主核准、中額部門主管核准，超過門檻才會送到這張桌子。'], [{ t: '回到工作' }]); return; } say('待簽核事項', `${P.length} 件 · 超過自主核准門檻`, P.map(p => `・${OPSN[p.from]}：${p.text}`), [{ t: '全部核准', pri: true, fn: () => { const n = ops.approveAll(); snd('chime'); toast(`已核准 ${n} 件，AI 員工將自動執行`); } }, { t: '稍後再看', pri: false }]); } });
  const lines = { Thea: ['我負責會員服務。完成倫敦任務的旅人，會收到私人調香沙龍的邀請。'], Iris: ['我負責品牌行銷。這週的短影音主題是「雨中的倫敦」，素材會從這座世界裡直接取景。'], Theo: ['我負責會員服務。完成倫敦任務的旅人，會收到私人調香沙龍的邀請。'], Mila: ['我負責電商營運。旗艦店裡的心願單，之後可以直接串接官網的購物車。'] };
  for (const c of OF.staff) addInter({ scene: 'office', pos: () => c.pos, r: 2.2, label: () => `與 ${c.info[0]}（${c.info[1]}）交談`, act: () => say(c.info[0], c.info[1], c.dept.lines) });
}
function talkEleanor() {
  if (!ST.talked) {
    say('Eleanor', '禮賓', ['歡迎來到 AROMAKER LONDON 時尚世界，我是禮賓 Eleanor。', '街區裡散落 12 枚品牌印記，跟著金色光柱就能找到。集印記的同時，順路逛逛高級訂製、珠寶與腕錶精品。', '旅程最後，到購物中心的會員禮遇中心領取迎賓禮，看看 AROMAKER 會員能享有哪些禮遇。'], [{ t: '開始倫敦會員之旅', fn: () => { ST.talked = true; renderQuests(); save(); }, pri: true }, { t: '先看會員禮遇', fn: () => { ST.talked = true; renderQuests(); save(); openMember('perks'); } }]);
  } else if (ST.perfume) {
    say('Eleanor', '禮賓', ['歡迎回來。今天想逛高級訂製、珠寶還是腕錶？', memberActive() ? `你目前是 ${TIERS[tierIdx()][0]}，會員禮遇隨時可以在會員卡查看。` : '如果想把喜歡的設計做成真的，Premier 會員每年有兩份訂製設計簡報，服裝、珠寶、腕錶都能用。'], [{ t: L('問我今天的私人建議', 'Ask me for today’s advice'), fn: () => openAsk(), pri: true }, { t: '查看會員禮遇', fn: () => openMember('perks'), pri: false }, { t: '謝謝' }]);
  } else {
    const ci = chIndex(), c = CH[Math.min(ci, 2)], st = c.steps.find(x => !x.done());
    say('Eleanor', '禮賓', [`你正在「${c.n} · ${c.t}」。前調 ${tc(0)}/4、中調 ${tc(1)}/4、基調 ${tc(2)}/4。`, st ? `下一步：${st.t()}。跟著頭頂的金色標記走就對了。` : '繼續探索吧！'], [{ t: '繼續旅程' }]);
  }
}
