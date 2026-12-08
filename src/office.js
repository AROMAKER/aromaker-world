import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from './tex.js';
import { mergeStatic } from './batch.js';
import { mergeAll, RB, addPlant, taskChairGeometry, sofaGroup, sconce, downlights, rectLight, noiseNormal, fabric, woodGrain, persianRug, chandelier, oilPainting, frameGeo } from './deco.js';
import { londonPrint, flagBanner } from './london.js';
import { rng, skyTex, skyPlane, ribbon, gownGeo, wisteriaGeo, rugCanvas } from './mallkit.js';
const PI = Math.PI;

/* AROMAKER AI 總部 — a full floor of AI departments (strategy layer, execution layer, AI hub + guardrails) */
export const DEPTS = [
  // north row — 策略幕僚層 (window side). Every department is run by one AI agent, each written as a specific person.
  { id: 'mkt', name: '市場研究部', en: 'RESEARCH AGENT', layer: '策略幕僚層', col: '#2f5d8a', x0: -23.4, x1: -13, z0: -16.4, z1: -8.6,
    staff: ['Ada Whitmore', 'Research Agent · 深度研究', 'O_smart'], kpi: ['任務：倫敦與台灣時尚市場掃描', '方法：多來源交叉查證、附出處', '輸出：每週決策簡報'],
    lines: ['我是 Ada Whitmore，AROMAKER 的研究型 Agent。出身倫敦政經學院的市場研究背景，最擅長把一個模糊的問題拆成十幾條線索，再一條條查到底。', '高級訂製、珠寶、腕錶的新品與價格帶，我都會跨來源交叉查證並附上出處，整理成簡報交給規劃部和董事長。我不猜數字，查不到就直說查不到。'] },
  { id: 'ops', name: '規劃部', en: 'PLANNING AGENT', layer: '策略幕僚層', col: '#3d6b55', x0: -11, x1: -1, z0: -16.4, z1: -8.6,
    staff: ['Owen Hartley', 'Planning Agent · 規劃架構', 'R_grey'], kpi: ['任務：把目標拆成可執行步驟', '方法：先列風險與取捨，再排順序', '輸出：分工表與時程'],
    lines: ['我是 Owen Hartley，規劃型 Agent。以前在建築事務所做專案統籌，習慣先畫藍圖再動工。', 'Ada 的研究進來後，我會列出可行方案、各自的風險與取捨，排出步驟和負責的 Agent，再交給 AI 中樞派工。'] },
  { id: 'inv', name: '數據分析部', en: 'DATA AGENT', layer: '策略幕僚層', col: '#7a5a2a', x0: 1, x1: 11, z0: -16.4, z1: -8.6,
    staff: ['Vera Lindqvist', 'Data Agent · 數據分析', 'O_travel'], kpi: ['任務：會員、銷售與投資數據', '方法：先驗證資料，再下結論', '輸出：儀表板與情境試算'],
    lines: ['我是 Vera Lindqvist，數據型 Agent，來自斯德哥爾摩，對數字很龜毛。', '開新店、聯名或廣告預算，我會先驗證資料品質，再跑情境試算。超過門檻的投資決策一定送董事長室，由人做最後決定。'] },
  // middle row
  { id: 'fin', name: '財務部', en: 'FINANCE AGENT', layer: '執行層', col: '#4a4a6a', x0: -23.4, x1: -16, z0: -5, z1: 4,
    staff: ['Felix Moreau', 'Finance Agent · 財務', 'R_beige'], kpi: ['任務：對帳、請款、月結報表', '權限：小額自主、中額主管、大額董事長', '輸出：結帳清單與差異分析'],
    lines: ['我是 Felix Moreau，財務型 Agent，前會計師事務所審計員。', '對帳、請款和月結報表我自動完成，但每一筆支出都走權限分級：小額我能核准，中額要部門主管，大額一定要董事長簽核。'] },
  { id: 'lab', name: '設計工作室', en: 'DESIGN AGENT', layer: '研發', col: '#8a5a7a', x0: -14, x1: -6.5, z0: -5, z1: 4,
    staff: ['Rosa Bellini', 'Design Agent · 服裝珠寶腕錶', 'O_evening'], kpi: ['任務：服裝、珠寶、腕錶設計簡報', '方法：依會員風格檔案提方向', '輸出：設計簡報與修改紀錄'],
    lines: ['我是 Rosa Bellini，設計型 Agent，在米蘭的高級訂製工坊長大。', '會員送來的靈感，我會整理成服裝、珠寶或腕錶的設計簡報；Premier 會員每年有兩份，各含一次修改。最後的版型與工藝，由真人工坊師傅定案。'] },
  // south row — 執行層
  { id: 'mar', name: '品牌內容部', en: 'BRAND VOICE AGENT', layer: '執行層', col: '#8a2f3f', x0: -23.4, x1: -15.2, z0: 7.6, z1: 16.4,
    staff: ['Iris Kwan', 'Brand Voice Agent · 品牌內容', 'O_casual'], kpi: ['任務：文案、社群、電子報', '方法：套用品牌語調指南', '輸出：初稿＋品質檢查'],
    lines: ['我是 Iris Kwan，品牌內容型 Agent，香港長大、在倫敦念時尚傳播。', '文案、社群和電子報都由我依 AROMAKER 的品牌語調寫初稿，再交給品質把關 Agent 檢查，才會發布。'] },
  { id: 'vid', name: '影音製作部', en: 'VIDEO AGENT', layer: '執行層', col: '#2a2a2e', x0: -13.4, x1: -5.2, z0: 7.6, z1: 16.4,
    staff: ['Leo Ashford', 'Video Agent · 短影音', 'R_trench'], kpi: ['任務：Reels、Shorts、品牌短片', '方法：挑素材、寫分鏡、上字幕', '輸出：1080p 成片'],
    lines: ['我是 Leo Ashford，影音型 Agent，以前是紀錄片剪接師。', '我從素材庫挑畫面、寫 25 秒分鏡、上繁體中文字幕，輸出 Reels 和 Shorts。這座倫敦世界本身就是我們的攝影棚。'] },
  { id: 'cs', name: '會員服務中心', en: 'MEMBER CARE AGENT', layer: '執行層', col: '#1f5a5a', x0: -3.4, x1: 5.6, z0: 7.6, z1: 16.4,
    staff: ['Thea Laurent', 'Member Care Agent · 會員服務', 'O_business'], kpi: ['任務：會員問答、訂單查詢', '方法：先查資料，不確定就轉真人', '輸出：回覆與轉介紀錄'],
    lines: ['我是 Thea Laurent，會員服務型 Agent，巴黎人，講話比較慢但很仔細。', '官網和 LINE 的會員問題都會先到我這裡：查訂單、說明會員權益、整理設計需求。遇到退款或客訴，我會立刻轉給真人同事。'] },
];
export const HUB = { x: 0, z: -.5, r: 3.4 };

export function buildOffice(renderer, goldM) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2a2550);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .32;
  const O = { scene, colliders: [], circles: [], spots: {}, staff: [], night: [], anim: [], seats: [], nav: [], boards: [] };
  const M = (o) => new THREE.MeshStandardMaterial(o);
  const add = (g, m, x, y, z, { cast = true, recv = true, ry = 0 } = {}) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = cast; o.receiveShadow = recv; scene.add(o); return o; };
  const box = (x0, x1, z0, z1) => O.colliders.push({ x0, x1, z0, z1, y1: 3 });
  const tmp = new THREE.Object3D();
  const mtx = (x, y, z, ry = 0, s = 1) => { tmp.position.set(x, y, z); tmp.rotation.set(0, ry, 0); tmp.scale.setScalar(s); tmp.updateMatrix(); return tmp.matrix.clone(); };
  const inst = (geo, mat, list, { cast = true } = {}) => { if (!list.length) return; const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = cast; im.receiveShadow = true; scene.add(im); return im; };
  const L = 48, D = 34, H = 7;
  const loadT = (u) => { const t = new THREE.TextureLoader().load(u); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const AI = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => loadT(`sprites/ai_${i}.webp`));
  const chrome = new THREE.MeshPhysicalMaterial({ color: 0xf4f1ee, metalness: .85, roughness: .16, clearcoat: 1, clearcoatRoughness: .08 });
  const led = new THREE.MeshBasicMaterial({ color: 0xfff1d6 }); led.color.multiplyScalar(1.5);
  const ledV = new THREE.MeshBasicMaterial({ color: 0xc9b4ff }); ledV.color.multiplyScalar(1.8);

  /* ---------- shell: white marble floor with gold inlay, white walls, glass dome over the Thames ---------- */
  const marble = T.tex(T.canvas(1024, 1024, (g, w, h) => {
    g.fillStyle = '#ebe7e2'; g.fillRect(0, 0, w, h);
    const r = rng(11);
    for (let i = 0; i < 2600; i++) { const v = 220 + r() * 30; g.fillStyle = `rgba(${v},${v - 3},${v - 7},.35)`; g.fillRect(r() * w, r() * h, 3 + r() * 9, 3 + r() * 9); }
    for (let k = 0; k < 16; k++) { g.strokeStyle = `rgba(${130 + r() * 50},${125 + r() * 40},${130 + r() * 40},${.1 + r() * .22})`; g.lineWidth = .6 + r() * 2.2; g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); for (let s = 0; s < 14; s++) { x += (r() - .3) * 90; y += (r() - .5) * 70; g.lineTo(x, y); } g.stroke(); }
    g.strokeStyle = 'rgba(150,140,130,.35)'; g.lineWidth = 2; for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(i * w / 2, 0); g.lineTo(i * w / 2, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 2); g.lineTo(w, i * h / 2); g.stroke(); }
  }), { rep: [L / 4, D / 4] });
  add(new THREE.PlaneGeometry(L, D).rotateX(-PI / 2), new THREE.MeshPhysicalMaterial({ map: marble, roughness: .14, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: 1.2 }), 0, 0, 0, { cast: false });
  // flowing gold inlay arcs (as in the reference corridors)
  { const gl = M({ color: 0xd8bb82, emissive: 0xffc768, emissiveIntensity: .9, metalness: .8, roughness: .25 });
    for (const [cx, cz, rx, rz, a0, a1] of [[0, -.5, 6.2, 5.2, 0, PI * 2], [0, -.5, 7, 6, 0, PI * 2], [16, 12.6, 6.4, 3.4, PI * .9, PI * 2.1]]) {
      const pts = []; for (let i = 0; i <= 120; i++) { const a = a0 + (a1 - a0) * i / 120; pts.push(new THREE.Vector3(cx + Math.cos(a) * rx, .012, cz + Math.sin(a) * rz)); }
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, .035, 3).scale(1, .3, 1), gl, 0, 0, 0, { cast: false }); } }
  add(new THREE.PlaneGeometry(L, D).rotateX(PI / 2), M({ color: 0xf6f2ec, roughness: .7 }), 0, H, 0, { cast: false });
  // ceiling: floating chrome halo rings with LED edges (image 5 / 6), linear light strips
  O.halos = [];
  for (const [cx, cz, rx, rz, y] of [[0, -.5, 8.5, 6.5, H - .8], [0, -.5, 5.2, 4, H - 1.35], [16, 12.4, 5.6, 3.2, H - .9], [-12, -12, 7, 3, H - .7]]) {
    const pts = []; for (let i = 0; i < 28; i++) { const a = i / 28 * PI * 2; pts.push(new THREE.Vector3(cx + Math.cos(a) * rx, y + Math.sin(a * 2) * .12, cz + Math.sin(a) * rz)); }
    const rb = ribbon(pts, .5, .12, true, 120); const m = add(rb.geo, chrome, 0, 0, 0, { cast: false }); m.rotation.set(0, 0, 0);
    for (const e of rb.edges) add(e, led, 0, 0, 0, { cast: false, recv: false });
    add(new THREE.TubeGeometry(rb.curve, 120, .02, 3, true), ledV, 0, -.08, 0, { cast: false, recv: false });
    O.halos.push([cx, cz, rx, rz, y]);
  }
  const strips = []; for (let x = -L / 2 + 2; x < L / 2; x += 4) for (let z = 4; z < D / 2; z += 4) strips.push(mtx(x, H - .02, z));
  inst(RB(2.2, .03, .12), led, strips, { cast: false });
  // walls: warm white lacquer with gold LED reveals
  const plasterN = noiseNormal(10, .9); const panel = new THREE.MeshPhysicalMaterial({ color: 0xf1ece4, roughness: .3, clearcoat: .6 }), creamW = M({ color: 0xf2efea, roughness: .8, normalMap: plasterN, normalScale: new THREE.Vector2(.15, .15) });
  for (const [w, x, z, ry] of [[L, 0, D / 2, PI], [D, -L / 2, 0, PI / 2], [D, L / 2, 0, -PI / 2]]) {
    add(new THREE.PlaneGeometry(w, 1.3), panel, x, .65, z, { ry, cast: false, recv: false });
    add(new THREE.PlaneGeometry(w, H - 1.3), creamW, x, 1.3 + (H - 1.3) / 2, z, { ry, cast: false, recv: false });
    for (const y of [1.3, 3.55]) { const tr = add(RB(w, .035, .035), led, x, y, z, { ry, cast: false }); tr.position.x += Math.sin(ry) * .03; tr.position.z += Math.cos(ry) * .03; }
  }
  // wainscot frames along south wall
  const frames = []; for (let x = -L / 2 + 1; x < L / 2 - .5; x += 2) frames.push(mtx(x, .65, D / 2 - .02, PI));
  inst(mergeAll([[1.7, .05, 0, .5], [1.7, .05, 0, -.5], [.05, 1, -.85, 0], [.05, 1, .85, 0]].map(([w, h, x, y]) => RB(w, h, .03).translate(x, y, 0))), goldM, frames, { cast: false });
  // north: full-height glass with a chrome diagrid, the Thames at dusk outside (shared skyline texture)
  const dayP = skyTex(), nightP = dayP;
  const viewM = new THREE.MeshBasicMaterial({ map: nightP }); O.viewM = viewM; O.dayP = dayP; O.nightP = nightP;
  add(skyPlane(120, 46, .08, .62), viewM, 0, 2, -D / 2 - 22, { cast: false, recv: false });
  for (const s of [-1, 1]) add(skyPlane(40, 46, s < 0 ? .7 : .0, .14), viewM, s * 50, 2, -D / 2 - 4, { ry: -s * PI / 2.6, cast: false, recv: false });
  { const n = 12, dg = [];
    for (let i = 0; i <= n; i++) { const x = -L / 2 + i * L / n; for (const s of [-1, 1]) { tmp.position.set(x + s * L / n / 2, H / 2, -D / 2 + .05); tmp.rotation.set(0, 0, s * Math.atan2(L / n, H)); tmp.scale.set(1, Math.hypot(L / n, H) / H, 1); tmp.updateMatrix(); dg.push(tmp.matrix.clone()); } }
    inst(RB(.11, H, .12), chrome, dg, { cast: false });
    const v = []; for (let i = 0; i <= n; i++) v.push(mtx(-L / 2 + i * L / n, H / 2, -D / 2 + .04)); inst(RB(.16, H, .16), chrome, v, { cast: false }); }
  add(RB(L, .14, .2), chrome, 0, .07, -D / 2, { cast: false }); add(RB(L, .3, .3), chrome, 0, H - .15, -D / 2, { cast: false });
  add(RB(L, .04, .04), led, 0, .16, -D / 2 + .14, { cast: false });
  add(new THREE.PlaneGeometry(L, H), new THREE.MeshPhysicalMaterial({ color: 0xd8d4f0, transparent: true, opacity: .06, roughness: 0, depthWrite: false }), 0, H / 2, -D / 2 + .02, { cast: false });
  // big wall screens: the eight AROMAKER AI studio visuals, high on the walls like LED media walls
  O.murals = [];
  const mural = (i, x, y, z, ry, w = 4.4) => { const h = w * 500 / 756;
    add(RB(w + .24, h + .24, .12), M({ color: 0x0b0b10, roughness: .25, metalness: .6 }), x - Math.sin(ry) * .06, y, z - Math.cos(ry) * .06, { ry, cast: false });
    const m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: AI[i - 1], emissiveIntensity: .95, roughness: .3 });
    const s = add(new THREE.PlaneGeometry(w, h), m, x + Math.sin(ry) * .005, y, z + Math.cos(ry) * .005, { ry, cast: false, recv: false });
    add(RB(w + .3, .03, .03), led, x, y - h / 2 - .16, z, { ry, cast: false });
    O.murals.push({ i, m, s }); return s; };
  // south wall (facing north), above the execution layer
  mural(2, -19.3, 5.6, D / 2 - .1, PI, 3.9); mural(6, -9.3, 5.6, D / 2 - .1, PI, 3.9); mural(7, 1.1, 5.6, D / 2 - .1, PI, 3.9); mural(8, 10.6, 5.6, D / 2 - .1, PI, 3.9);
  // west wall: strategy + lab   east wall: chairman + bespoke consultation
  mural(5, -L / 2 + .1, 5, -11.6, PI / 2); mural(1, -L / 2 + .1, 5, 0, PI / 2, 4);
  mural(3, L / 2 - .1, 5.1, -12, -PI / 2, 4); mural(4, L / 2 - .1, 5.1, -.4, -PI / 2, 4.2);

  /* ---------- shared furniture (instanced) ---------- */
  const white = new THREE.MeshPhysicalMaterial({ color: 0xfbf8f3, roughness: .18, clearcoat: 1, clearcoatRoughness: .1 }), walnut = new THREE.MeshPhysicalMaterial({ color: 0xe8dcc6, roughness: .25, clearcoat: .9, clearcoatRoughness: .12, metalness: .15 }), velvet = M({ color: 0xffffff, map: fabric('#e9e1d4'), roughness: .85, normalMap: noiseNormal(6, .8), normalScale: new THREE.Vector2(.3, .3) }), leather = new THREE.MeshPhysicalMaterial({ color: 0xe6dccc, roughness: .5, clearcoat: .3, normalMap: noiseNormal(8, 1.2), normalScale: new THREE.Vector2(.18, .18) });
  const deskM = [], deskLeg = [], chairM = [], monM = [], allScr = [];
  const deskG = RB(1.8, .06, .85);
  const legG = mergeAll([[-.85, -.36], [.85, -.36], [-.85, .36], [.85, .36]].map(([x, z]) => RB(.05, .74, .05).translate(x, .37, z)));
  const chairG = taskChairGeometry();
  const monG = mergeAll([RB(.9, .52, .04).translate(0, .38, 0), RB(.05, .28, .05).translate(0, .14, .03), RB(.3, .02, .2).translate(0, .01, .03)]);
  const screenGeo = new THREE.PlaneGeometry(.86, .48).translate(0, .38, .022);
  function deptScreen(d) {
    return T.tex(T.canvas(512, 288, (g, w, h) => {
      g.fillStyle = '#0b0d1e'; g.fillRect(0, 0, w, h);
      g.fillStyle = d.col; g.fillRect(0, 0, w, 40);
      g.fillStyle = '#f4e3bd'; g.font = '700 22px "Noto Sans TC",sans-serif'; g.fillText(d.name, 14, 28); g.font = '500 14px Georgia'; g.textAlign = 'right'; g.fillText(d.en, w - 14, 27); g.textAlign = 'left';
      g.strokeStyle = d.col; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 24; i++) { const x = 18 + i * 13, y = 200 - Math.sin(i * .45 + d.name.length) * 28 - i * 3; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      g.strokeStyle = '#d8bb82'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < 24; i++) { const x = 18 + i * 13, y = 230 - Math.cos(i * .3) * 18 - i * 2; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(216,187,130,${.3 + i * .12})`; g.fillRect(350, 62 + i * 34, 30 + ((i * 37 + d.name.length * 11) % 110), 20); }
      g.fillStyle = '#8fb8a8'; g.font = '13px sans-serif'; g.fillText('AI agent · online', 18, 272); g.fillStyle = '#5be39a'; g.beginPath(); g.arc(138, 268, 5, 0, 7); g.fill();
    }));
  }
  function boardTex(d) {
    const draw = (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#161838'); gr.addColorStop(1, '#0a0b1a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = d.col; g.fillRect(0, 0, w, 10);
      g.fillStyle = '#d8bb82'; g.font = '600 26px Georgia'; g.fillText(d.en, 40, 70);
      g.fillStyle = '#fff4dc'; g.font = '700 64px "Noto Sans TC",sans-serif'; g.fillText(d.name, 40, 150);
      g.fillStyle = 'rgba(216,187,130,.8)'; g.font = '500 26px "Noto Sans TC",sans-serif'; g.fillText(d.layer + ' · AI 員工 ' + d.staff[0], 40, 200);
      d.kpi.forEach((k, i) => { g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(40, 240 + i * 100, w - 80, 80); g.fillStyle = d.col; g.fillRect(40, 240 + i * 100, 8, 80); g.fillStyle = '#f6ead0'; g.font = '500 34px "Noto Sans TC",sans-serif'; g.fillText(k, 72, 292 + i * 100); });
    };
    const cv = T.canvas(1024, 600, draw), tx = T.tex(cv, { dynamic: true });
    d.redraw = () => { draw(cv.getContext('2d'), cv.width, cv.height); tx.needsUpdate = true; };
    return tx;
  }
  const plaqueTex = (d) => T.tex(T.sign(d.name, { w: 1024, h: 220, sub: d.en, font: '700 96px "Noto Sans TC",sans-serif', bg: '#15131f', fg: '#e4c98f' }));

  for (const d of DEPTS) {
    const cx = (d.x0 + d.x1) / 2, cz = (d.z0 + d.z1) / 2, w = d.x1 - d.x0, dd = d.z1 - d.z0;
    // area rug in department colour
    const rug = new THREE.Color(d.col).lerp(new THREE.Color(0xe6dfe8), .78);
    add(new THREE.PlaneGeometry(w - .6, dd - .6).rotateX(-PI / 2), M({ color: rug, roughness: .95 }), cx, .012, cz, { cast: false });
    add(new THREE.PlaneGeometry(w - .3, dd - .3).rotateX(-PI / 2), M({ color: 0xd8bb82, roughness: .6, metalness: .5 }), cx, .008, cz, { cast: false });
    // hanging plaque (double-sided)
    const pt = plaqueTex(d);
    const southRow = d.z0 > 6, front = southRow ? d.z0 + .2 : d.z1 - .2;
    for (const ry of [0, PI]) add(new THREE.PlaneGeometry(2.6, .56), M({ map: pt, emissive: 0xffffff, emissiveMap: pt, emissiveIntensity: .35 }), cx, 4.1, front + (ry ? -.01 : .01), { ry, cast: false });
    add(new THREE.CylinderGeometry(.008, .008, H - 4.38, 4), goldM, cx - 1.1, (H + 4.38) / 2, front, { cast: false }); add(new THREE.CylinderGeometry(.008, .008, H - 4.38, 4), goldM, cx + 1.1, (H + 4.38) / 2, front, { cast: false });
    if (d.id === 'lab') continue;
    // desks: 2 rows, 2–3 columns, screen tex per dept
    const cols = w > 9 ? 3 : 2, sm = M({ color: 0x111111, emissive: 0xffffff, emissiveMap: deptScreen(d), emissiveIntensity: .85 }), scr = [];
    const rows = southRow ? [cz + .4, cz - 2.4] : [cz - .6, cz + 2.2];
    const facing = southRow ? PI : 0; // monitors face the worker who looks toward the plaque side
    for (const rz of rows) for (let c = 0; c < cols; c++) {
      const x = cx + (c - (cols - 1) / 2) * 2.4;
      if (d.id === 'cs' || d.id === 'mkt' || d.id === 'vid') { /* full */ } else if (rz === rows[1] && c === cols - 1 && cols === 3) continue;
      deskM.push(mtx(x, .74, rz)); deskLeg.push(mtx(x, 0, rz));
      const sgn = southRow ? 1 : -1; // monitor on the far side, worker on the near side
      const mz = rz + sgn * -.25, wz = rz + sgn * .78;
      monM.push(mtx(x, .77, mz, southRow ? 0 : PI)); scr.push(mtx(x, .77, mz, southRow ? 0 : PI));
      if (d.id === 'vid') { monM.push(mtx(x - .55, .77, mz + sgn * .05, (southRow ? 0 : PI) + sgn * .3 * (southRow ? 1 : -1))); }
      chairM.push(mtx(x, 0, wz, southRow ? PI : 0));
      O.seats.push([x, wz, southRow ? PI : 0, d.id]);
      box(x - .92, x + .92, rz - .45, rz + .45);
    }
    inst(screenGeo, sm, scr, { cast: false }); allScr.push(...scr);
    // freestanding department board facing the corridor
    const bz = southRow ? d.z0 + .9 : d.z1 - .9, bry = southRow ? PI : 0, bx = d.x1 - 1.5;
    const bt = boardTex(d);
    add(RB(2.3, 1.42, .08), M({ color: 0x0b0b0b, roughness: .3, metalness: .5 }), bx, 1.55, bz, { ry: bry });
    d.boardMat = M({ map: bt, emissive: 0xffffff, emissiveMap: bt, emissiveIntensity: .7 }); add(new THREE.PlaneGeometry(2.2, 1.29), d.boardMat, bx, 1.55, bz + (southRow ? -.045 : .045), { ry: bry, cast: false });
    add(RB(.08, .85, .08), goldM, bx, .42, bz, { ry: bry }); add(RB(.8, .04, .4), goldM, bx, .02, bz, { ry: bry });
    O.circles.push({ x: bx, z: bz, r: .55 });
    O.boards.push({ d, pos: new THREE.Vector3(bx, 0, bz + (southRow ? -1.1 : 1.1)) });
    d.staffAt = [bx - 1.6, bz + (southRow ? -.9 : .9), southRow ? PI : 0];
  }
  { // desk props: keyboard, mug, notebook, desk lamp, small plant (alternating)
    const kb = [], mug = [], nb = [], lamp = [], pl = [], v = new THREE.Vector3();
    deskM.forEach((m, i) => { v.setFromMatrixPosition(m); const sgn = v.z > 6 ? 1 : -1;
      kb.push(mtx(v.x, .78, v.z + sgn * .12)); mug.push(mtx(v.x + .62, .78, v.z + sgn * .1)); nb.push(mtx(v.x - .6, .78, v.z + sgn * .08, (i % 3) * .3));
      if (i % 2) lamp.push(mtx(v.x - .78, .78, v.z - sgn * .25, sgn > 0 ? 0 : PI)); else pl.push(mtx(v.x - .78, .78, v.z - sgn * .25)); });
    inst(RB(.46, .02, .15).translate(0, .01, 0), M({ color: 0x2b2b2e, roughness: .5 }), kb, { cast: false });
    inst(new THREE.CylinderGeometry(.045, .04, .1, 14).translate(0, .05, 0), M({ color: 0xf4efe6, roughness: .3 }), mug, { cast: false });
    inst(RB(.24, .02, .32).translate(0, .01, 0), M({ color: 0x1d4a3e, roughness: .7 }), nb, { cast: false });
    inst(mergeAll([new THREE.CylinderGeometry(.08, .09, .02, 14).translate(0, .01, 0), new THREE.CylinderGeometry(.01, .01, .4, 6).translate(0, .21, 0), new THREE.ConeGeometry(.1, .14, 14, 1, true).translate(0, .45, .05)]), goldM, lamp, { cast: false });
    inst(mergeAll([new THREE.CylinderGeometry(.07, .06, .12, 12).translate(0, .06, 0).toNonIndexed(), new THREE.IcosahedronGeometry(.1, 1).translate(0, .2, 0).toNonIndexed()]), M({ color: 0xb894dc, roughness: .8 }), pl, { cast: false });
  }
  inst(deskG, white, deskM); { const e = []; const v = new THREE.Vector3(); deskM.forEach((m) => { v.setFromMatrixPosition(m); for (const k of [-1, 1]) e.push(mtx(v.x, .715, v.z + k * .43)); }); inst(RB(1.78, .014, .014), led, e, { cast: false }); } inst(legG, goldM, deskLeg); inst(chairG, leather, chairM); inst(monG, M({ color: 0x151515, roughness: .3, metalness: .4 }), monM);
  // video studio extras: ring light, camera on tripod, softbox
  add(new THREE.TorusGeometry(.45, .04, 8, 32), M({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2 }), -6.4, 1.7, 15.4, { cast: false });
  add(new THREE.CylinderGeometry(.02, .02, 1.7, 6), M({ color: 0x222 }), -6.4, .85, 15.4); add(RB(.3, .2, .2), M({ color: 0x111 }), -7.3, 1.45, 14.6); add(new THREE.ConeGeometry(.5, 1.3, 3, 1, true), M({ color: 0x111, side: THREE.DoubleSide }), -7.3, .65, 14.6);
  add(RB(2.4, 2.4, .05), M({ color: 0x1d6b4a, roughness: 1 }), -9.2, 1.4, 16.9); // green screen
  // client care: headset stand screens wall
  add(RB(5.2, 1.6, .06), M({ color: 0x0b0b0b }), 1.1, 2.6, 16.95);
  const csWall = T.tex(T.canvas(1024, 320, (g, w, h) => { g.fillStyle = '#0b0d1e'; g.fillRect(0, 0, w, h); g.fillStyle = '#e4c98f'; g.font = '700 44px "Noto Sans TC",sans-serif'; g.fillText('全通路客服 · LINE / 官網 / 電話', 30, 66); const ch = [['LINE', 812], ['官網', 431], ['電話', 211], ['Email', 78]]; ch.forEach(([n, v], i) => { g.fillStyle = '#1f5a5a'; g.fillRect(30, 110 + i * 50, v * 1.0, 34); g.fillStyle = '#fff'; g.font = '500 26px "Noto Sans TC"'; g.fillText(`${n}  ${v}`, 40, 136 + i * 50); }); }));
  add(new THREE.PlaneGeometry(5.1, 1.5), M({ map: csWall, emissive: 0xffffff, emissiveMap: csWall, emissiveIntensity: .7 }), 1.1, 2.6, 16.91, { ry: PI, cast: false });

  /* ---------- fragrance lab: perfume organ + lab benches ---------- */
  { const lx = -10.25, lz = -.5;
    const organ = new THREE.Group(); organ.position.set(lx, 0, -4.2); scene.add(organ);
    for (let t = 0; t < 4; t++) { const r = 2.8 - t * .45; const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .06, 40, 1, false, PI * .1, PI * .8), walnut); m.position.y = .8 + t * .38; m.rotation.y = PI; organ.add(m); }
    const bottleM = new THREE.MeshPhysicalMaterial({ color: 0xf2d39a, transmission: .6, roughness: .05, thickness: .2 });
    const vials = []; for (let t = 0; t < 4; t++) { const r = 2.7 - t * .45; for (let i = 0; i < 22 - t * 3; i++) { const a = PI * .12 + i / (21 - t * 3) * PI * .76; vials.push(mtx(lx + Math.cos(a) * r, .9 + t * .38, -4.2 + Math.sin(a) * r)); } }
    inst(new THREE.CylinderGeometry(.035, .04, .16, 8), bottleM, vials, { cast: false });
    box(lx - 2.9, lx + 2.9, -4.8, -2.4);
    for (const bz of [1.3, 3]) { add(RB(5, .9, .8), white, lx, .45, bz); add(RB(5.1, .04, .9), M({ color: 0x1a1a1a, roughness: .2 }), lx, .92, bz); box(lx - 2.5, lx + 2.5, bz - .4, bz + .4);
      for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(.05, .07, .22, 10), new THREE.MeshPhysicalMaterial({ color: [0xf6c6d0, 0xd9a35a, 0x9cc4c8, 0xb6a4d4, 0x8fae7a, 0xf2e6c8][i], transmission: .5, roughness: .05 }), lx - 2 + i * .8, 1.05, bz, { cast: false }); }
    O.boards.push({ d: DEPTS.find(d => d.id === 'lab'), pos: new THREE.Vector3(lx, 0, -1.6) });
    DEPTS.find(d => d.id === 'lab').staffAt = [lx + 2.2, -1.9, PI * .9];
  }

  /* ---------- finance: vault-like cabinet wall ---------- */
  { const fx = -19.7; for (let i = 0; i < 4; i++) add(RB(.9, 2, .5), M({ color: 0x2d2d3a, roughness: .4, metalness: .5 }), -23.1, 1, -4 + i * 1, { ry: PI / 2 }); box(-23.6, -22.6, -4.5, -.5); }

  /* ---------- AI hub with the four-gate guardrail ring ---------- */
  { const { x, z, r } = HUB;
    add(new THREE.CylinderGeometry(r, r + .15, .18, 64), M({ color: 0x15151f, roughness: .25, metalness: .4 }), x, .09, z);
    add(new THREE.TorusGeometry(r, .04, 8, 96).rotateX(PI / 2), M({ color: 0xffe3a6, emissive: 0xffc768, emissiveIntensity: 2.2 }), x, .19, z, { cast: false });
    // the AROMAKER "X" — two sweeping chrome ribbons crossing, orbited by glowing rings (image 5 / 6)
    const X = new THREE.Group(); X.position.set(x, .18, z); scene.add(X);
    for (const k of [-1, 1]) { const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12, y = t * 4.6; pts.push(new THREE.Vector3(k * (1.5 - t * 3) + k * Math.sin(t * PI) * .25, y, Math.sin(t * PI * 2) * .35 * k)); }
      const rb = ribbon(pts, .42, .14, false, 90); X.add(new THREE.Mesh(rb.geo, chrome)); for (const e of rb.edges) X.add(new THREE.Mesh(e, k > 0 ? led : ledV)); }
    const rings = [[1.9, 1.5, .5], [1.45, 2.9, -.35], [2.3, 3.9, .2]].map(([r2, y, tilt], i) => { const g2 = new THREE.Group(); g2.position.y = y; g2.rotation.x = tilt; X.add(g2);
      g2.add(new THREE.Mesh(new THREE.TorusGeometry(r2, .045, 8, 96).rotateX(PI / 2), chrome)); g2.add(new THREE.Mesh(new THREE.TorusGeometry(r2, .018, 6, 96).rotateX(PI / 2).translate(0, -.06, 0), i % 2 ? ledV : led)); return g2; });
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(.32, 3), M({ color: 0xffffff, emissive: 0xcfb8ff, emissiveIntensity: 1.1, roughness: .2 })); orb.position.y = 2.3; X.add(orb);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.6, .5, 48, 1, true), new THREE.MeshBasicMaterial({ color: 0xb9a2ff, transparent: true, opacity: .25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); core.position.y = .25; X.add(core);
    X.traverse((m) => { m.userData.dyn = true; });
    O.anim.push((t) => { X.rotation.y = t * .12; rings.forEach((rg, i) => { rg.rotation.y = t * (.4 + i * .2) * (i % 2 ? -1 : 1); }); orb.position.y = 2.3 + Math.sin(t * 1.3) * .1; core.material.opacity = .2 + Math.sin(t * 2) * .06; });
    // four curved gate screens around the hub
    const gates = [['閘門一', '身分驗證', '每個 AI 員工都有專屬金鑰'], ['閘門二', '權限分級', '三級自主決策 · 依部門金額門檻'], ['閘門三', '頻率與額度限制', 'KV + D1 即時計數'], ['閘門四', '稽核日誌', '異常自動降級 · 全程可追溯']];
    gates.forEach(([a, b, c], i) => {
      const ang = i / 4 * PI * 2 + PI / 4, gx = x + Math.sin(ang) * (r - .5), gz = z + Math.cos(ang) * (r - .5);
      const gt = T.tex(T.canvas(512, 300, (g, w, h) => { g.fillStyle = '#0a0b1a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#9fdcff'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = '#9fdcff'; g.font = '600 30px "Noto Sans TC"'; g.fillText(a, 30, 60); g.fillStyle = '#fff'; g.font = '700 52px "Noto Sans TC"'; g.fillText(b, 30, 140); g.fillStyle = '#d8bb82'; g.font = '500 26px "Noto Sans TC"'; g.fillText(c, 30, 210); g.fillStyle = '#5be39a'; g.fillText('● 運作正常', 30, 262); }));
      add(new THREE.PlaneGeometry(1.4, .82), new THREE.MeshBasicMaterial({ map: gt, transparent: true, opacity: .92, side: THREE.DoubleSide }), gx, 1.35, gz, { ry: ang, cast: false });
      add(RB(.05, 1, .05), chrome, gx, .5, gz);
    });
    // kill switch
    add(new THREE.CylinderGeometry(.22, .28, .95, 20), M({ color: 0x1a1a1a, metalness: .6, roughness: .3 }), x + r - .3, .48, z + 1.3);
    add(new THREE.CylinderGeometry(.12, .12, .08, 20), M({ color: 0xd2302c, emissive: 0x8a1010, emissiveIntensity: 1.2 }), x + r - .3, .99, z + 1.3, { cast: false });
    O.circles.push({ x, z, r: 1.85 }, { x: x + r - .3, z: z + 1.3, r: .35 });
    O.spots.hub = new THREE.Vector3(x, 0, z + r + .4); O.spots.kill = new THREE.Vector3(x + r - .3, 0, z + 1.3);
    const hp = new THREE.PointLight(0xc9b4ff, 7, 11, 2); hp.position.set(x, 3, z); scene.add(hp);
  }

  /* ---------- CEO suite (glass, walnut, art) ---------- */
  const glassM = new THREE.MeshPhysicalMaterial({ color: 0xd9ebe4, transparent: true, opacity: .14, roughness: .05, side: THREE.DoubleSide, depthWrite: false });
  function glassRoom(x0, x1, z0, z1, doorX) { // south wall with a door gap at doorX (width 1.6), west wall
    const hh = 3.2;
    const seg = (a, b, zz) => { if (b - a < .1) return; add(new THREE.PlaneGeometry(b - a, hh), glassM, (a + b) / 2, hh / 2, zz, { cast: false }); add(RB(b - a, .05, .05), goldM, (a + b) / 2, hh, zz, { cast: false }); box(a, b, zz - .06, zz + .06); };
    seg(x0, doorX - .8, z1); seg(doorX + .8, x1, z1);
    add(new THREE.PlaneGeometry(z1 - z0, hh), glassM, x0, hh / 2, (z0 + z1) / 2, { ry: PI / 2, cast: false }); add(RB(.05, .05, z1 - z0), goldM, x0, hh, (z0 + z1) / 2, { cast: false }); box(x0 - .06, x0 + .06, z0, z1);
    for (let k = x0; k <= x1 + .01; k += 2) add(RB(.05, hh, .05), goldM, k, hh / 2, z1, { cast: false });
  }
  glassRoom(13.5, 24, -17, -7.2, 16);
  add(RB(3.4, .1, 1.6), walnut, 19.5, .78, -12.5); add(RB(3.2, .72, .08), walnut, 19.5, .38, -13.2);
  add(RB(.08, .74, 1.5), walnut, 17.85, .37, -12.5); add(RB(.08, .74, 1.5), walnut, 21.15, .37, -12.5);
  add(RB(1.2, .7, .04), M({ color: 0x0d0d0d }), 19.5, 1.2, -13); add(new THREE.PlaneGeometry(1.15, .64), M({ color: 0x111, emissive: 0xffffff, emissiveMap: deptScreen({ name: '董事長室', en: 'CHAIRMAN', col: '#b08a48' }), emissiveIntensity: .85 }), 19.5, 1.2, -12.97, { cast: false });
  add(RB(.8, 1.15, .8), leather, 19.5, .58, -14.2); box(17.8, 21.2, -13.4, -11.6);
  for (let i = 0; i < 3; i++) { add(RB(.4, 4, 2.6), walnut, 23.7, 2, -15.5 + i * 2.7); for (let s = 0; s < 5; s++) add(RB(.3, .04, 2.4), goldM, 23.55, .5 + s * .8, -15.5 + i * 2.7, { cast: false }); }
  box(23.4, 24, -17, -8);
  const sofa = (x, z, ry, w = 2.6) => { const g = sofaGroup(velvet, w, goldM); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); };
  sofa(15.2, -10, PI / 2); O.spots.ceo = new THREE.Vector3(19.5, 0, -10.9);
  // painting
  const art = T.tex(T.canvas(512, 384, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#9a8fcf'); gr.addColorStop(.6, '#e8b9a8'); gr.addColorStop(1, '#3a3050'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2440'; g.beginPath(); g.moveTo(180, h); g.lineTo(256, 40); g.lineTo(332, h); g.fill(); g.strokeStyle = '#f6e2b0'; g.lineWidth = 3; g.beginPath(); g.ellipse(256, 150, 120, 26, -.2, 0, 7); g.stroke(); }));
  add(new THREE.PlaneGeometry(2.2, 1.6), M({ map: art, roughness: .8 }), 13.56, 2.4, -12, { ry: PI / 2, cast: false }); add(RB(.06, 1.76, 2.36), goldM, 13.53, 2.4, -12, { cast: false });

  /* ---------- meeting room ---------- */
  glassRoom(13.5, 24, -5, 4.2, 15.6);
  add(RB(5.6, .08, 1.7), walnut, 19.2, .76, -.4); add(RB(.2, .72, .9), goldM, 17.4, .36, -.4); add(RB(.2, .72, .9), goldM, 21, .36, -.4);
  O.meetSeats = []; const mc = [];
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const x = 17.2 + i * 1.35, z = -.4 + s * 1.2; mc.push(mtx(x, 0, z, s > 0 ? PI : 0)); O.meetSeats.push([x, z, s > 0 ? PI : 0]); }
  inst(chairG, leather, mc); box(16.4, 22, -1.3, .5);
  add(RB(.06, 1.8, 3.2), M({ color: 0x0b0b0b }), 23.9, 1.7, -.4);
  const mt = T.tex(T.canvas(1024, 576, (g, w, h) => { g.fillStyle = '#0b0d1e'; g.fillRect(0, 0, w, h); g.fillStyle = '#e4c98f'; g.font = '700 56px "Noto Sans TC"'; g.fillText('週會 · AI 部門協作', 50, 100); ['市場分析 → 營運決策：木質調需求上升', '營運決策 → 行銷 / 影音：雨中倫敦企劃', '投資：Covent Garden 新店評估 (待董事長核准)', '財務：本月預算執行 92%'].forEach((s, i) => { g.fillStyle = '#fff'; g.font = '500 36px "Noto Sans TC"'; g.fillText('• ' + s, 60, 200 + i * 80); }); }));
  add(new THREE.PlaneGeometry(3.1, 1.74), M({ map: mt, emissive: 0xffffff, emissiveMap: mt, emissiveIntensity: .75 }), 23.86, 1.7, -.4, { ry: -PI / 2, cast: false });
  O.spots.meeting = new THREE.Vector3(15.6, 0, 3);

  /* ---------- tea bar / lounge ---------- */
  add(RB(4.6, 1.05, .8), M({ color: 0x101018, roughness: .3 }), 9, .52, -3.6); add(RB(4.8, .05, 1), M({ color: 0xf1ede6, roughness: .15 }), 9, 1.07, -3.6); box(6.6, 11.4, -4.1, -3.1);
  add(RB(.6, .6, .5), M({ color: 0xb8b8b8, metalness: .9, roughness: .2 }), 8, 1.4, -3.7);
  sofa(9, 2.2, PI, 3); box(7.5, 10.5, 1.6, 2.7);
  add(new THREE.CylinderGeometry(.6, .6, .05, 32), M({ color: 0xe9e4da, roughness: .2 }), 9, .42, .6); add(new THREE.CylinderGeometry(.06, .16, .4, 10), goldM, 9, .2, .6); O.circles.push({ x: 9, z: .6, r: .7 });
  O.spots.tea = new THREE.Vector3(9, 0, -2.4);

  /* ---------- reception & logo wall ---------- */
  add(RB(4.6, 1.1, 1.1), M({ color: 0x101018, roughness: .3 }), 16, .55, 11); add(RB(4.8, .06, 1.3), goldM, 16, 1.13, 11); box(13.6, 18.4, 10.4, 11.6);
  add(RB(6, 3.6, .3), M({ color: 0x101018, roughness: .35 }), 16, 2.6, 8.1);
  const em = T.tex(T.emblemCanvas('#e2c68b'), { rep: [1, 1] });
  add(new THREE.PlaneGeometry(1.1, 1.36), M({ map: em, transparent: true, metalness: .8, roughness: .3, emissive: 0x6a5226, emissiveMap: em }), 13.9, 2.9, 8.27, { cast: false });
  const wm = T.tex(T.sign('AROMAKER', { sub: 'AI HEADQUARTERS', w: 1024, h: 256, bg: 'rgba(0,0,0,0)', border: false }), { rep: [1, 1] });
  add(new THREE.PlaneGeometry(4, 1), M({ map: wm, transparent: true, metalness: .7, roughness: .3, emissive: 0x6a5226, emissiveMap: wm }), 16.9, 2.9, 8.27, { cast: false });
  box(13, 19, 7.9, 8.3);
  sofa(21.5, 13.4, -PI / 2, 2.4); sofa(10.6, 13.6, PI / 2, 2.4); box(21, 22.2, 12, 14.8); box(10, 11.2, 12.2, 15);
  // grand floral arrangement
  add(new THREE.CylinderGeometry(.5, .35, .9, 20), M({ color: 0xf1ede6, roughness: .2 }), 12.4, .45, 9.2);
  for (let k = 0; k < 26; k++) { const a = k * 2.4, rr = .2 + (k % 5) * .1; add(new THREE.IcosahedronGeometry(.16 + (k % 3) * .04, 1), M({ color: [0xb98fd8, 0xe6d4f4, 0xffffff, 0xd7c0ec, 0x9a72bf][k % 5], roughness: .9 }), 12.4 + Math.cos(a) * rr, 1.1 + (k % 6) * .14, 9.2 + Math.sin(a) * rr, { cast: false }); }
  O.circles.push({ x: 12.4, z: 9.2, r: .6 });
  O.spots.reception = new THREE.Vector3(16, 0, 12.6);

  /* ---------- columns, plants, art ---------- */
  [[-12, -6.8], [0, -6.8], [12, -6.8], [-12, 5.8], [0, 5.8], [12, 5.8]].forEach(([x, z]) => O.circles.push({ x, z, r: .62 }));
  const leafM = M({ color: 0x3d6b3a, roughness: 1 }), potM = M({ color: 0xe8e1d3, roughness: .5 });

  /* ---------- London prints + Union Jack in reception ---------- */
  // (London prints / oil paintings retired: the AI studio murals replace them)
  // (London prints / oil paintings retired: the AI studio murals replace them)
  // (London prints / oil paintings retired: the AI studio murals replace them)
  /* ---------- luxury: Persian rugs, chandeliers, oil paintings ---------- */
  add(new THREE.PlaneGeometry(4.8, 3.4).rotateX(-PI / 2), M({ map: T.tex(rugCanvas()), roughness: .95 }), 18.6, .015, -12.3, { cast: false });
  add(new THREE.PlaneGeometry(5.6, 3.8).rotateX(-PI / 2), M({ map: T.tex(rugCanvas()), roughness: .95 }), 16, .015, 13.4, { cast: false });
  for (const [x, z, r] of [[19, -12, 1.3], [19.2, -.4, 1.6]]) { add(new THREE.TorusGeometry(r, .05, 8, 72).rotateX(PI / 2), led, x, 3.3, z, { cast: false }); add(new THREE.TorusGeometry(r * .72, .03, 8, 72).rotateX(PI / 2), ledV, x, 3.42, z, { cast: false }); }
  // (London prints / oil paintings retired: the AI studio murals replace them)
  /* ---------- humanoid service robots (image 5) ---------- */
  function robot(x, z, ry, s = 1) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; g.scale.setScalar(s); scene.add(g);
    const shell = new THREE.MeshPhysicalMaterial({ color: 0xf7f6f4, roughness: .22, clearcoat: 1, clearcoatRoughness: .05 }), joint = M({ color: 0x2a2a30, roughness: .4, metalness: .6 }), visor = new THREE.MeshPhysicalMaterial({ color: 0x0a0a14, roughness: .05, clearcoat: 1, metalness: .3 });
    const P = (geo, m, px, py, pz) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.castShadow = true; g.add(o); return o; };
    P(new THREE.CapsuleGeometry(.19, .4, 6, 16), shell, 0, 1.2, 0).scale.set(.95, 1, .72); P(new THREE.TorusGeometry(.16, .012, 6, 32).rotateX(PI / 2), led, 0, .98, 0);
    P(new THREE.SphereGeometry(.15, 16, 12), shell, 0, .82, 0).scale.set(1.3, .7, 1);
    const head = P(new THREE.SphereGeometry(.17, 20, 16), shell, 0, 1.72, 0); head.scale.set(.92, 1.08, 1);
    P(new THREE.SphereGeometry(.172, 20, 12, PI / 2 - .85, 1.7, PI * .36, PI * .22), visor, 0, 1.72, 0);
    P(new THREE.BoxGeometry(.1, .016, .01), led, 0, 1.73, .175);
    P(new THREE.CylinderGeometry(.05, .06, .1, 12), joint, 0, 1.53, 0);
    const arms = [-1, 1].map((k) => { const a = new THREE.Group(); a.position.set(k * .29, 1.42, 0); g.add(a);
      const u = new THREE.Mesh(new THREE.CapsuleGeometry(.055, .28, 4, 10), shell); u.position.y = -.2; a.add(u);
      const f = new THREE.Mesh(new THREE.CapsuleGeometry(.048, .26, 4, 10), shell); f.position.set(0, -.52, .04); f.rotation.x = -.25; a.add(f);
      const hnd = new THREE.Mesh(new THREE.SphereGeometry(.05, 10, 8), joint); hnd.position.set(0, -.72, .1); a.add(hnd); a.rotation.z = k * .08; return a; });
    for (const k of [-1, 1]) { P(new THREE.CapsuleGeometry(.075, .3, 4, 10), shell, k * .1, .52, 0); P(new THREE.CapsuleGeometry(.065, .28, 4, 10), shell, k * .1, .17, .02); P(new THREE.BoxGeometry(.12, .06, .22), joint, k * .1, .03, .05); }
    g.traverse((m) => { m.userData.dyn = true; });
    O.circles.push({ x, z, r: .4 });
    return { g, head, arms };
  }
  O.robots = [robot(3.6, 3.2, -PI * .15), robot(13, 12.4, PI * .7)];
  O.anim.push((t) => { O.robots.forEach((r, i) => { r.head.rotation.y = Math.sin(t * .6 + i * 2) * .5; r.arms[1].rotation.x = -.25 - Math.max(0, Math.sin(t * .9 + i)) * .9; r.g.position.y = Math.sin(t * 2 + i) * .01; }); });
  O.spots.robot = new THREE.Vector3(3.6, 0, 4.3);

  /* ---------- gift-box packing line with a robot arm (image 7), in the client-care wing ---------- */
  { const z0 = 15.3, xa = -3, xb = 5.2, len = xb - xa, cx = (xa + xb) / 2;
    add(RB(len, .1, .72), M({ color: 0x1c1c22, roughness: .55 }), cx, .86, z0);
    for (const k of [-1, 1]) { add(RB(len, .1, .05), chrome, cx, .93, z0 + k * .38); add(RB(len, .02, .02), led, cx, .99, z0 + k * .38, { cast: false }); }
    for (let x = xa + .4; x < xb; x += 1.6) add(RB(.6, .8, .5), white, x, .4, z0);
    box(xa, xb, z0 - .42, z0 + .42);
    const giftW = M({ color: 0xf6f3ee, roughness: .4 }), giftB = M({ color: 0x15151a, roughness: .35 }), bow = M({ color: 0xd8bb82, metalness: .9, roughness: .25 });
    const bx = new THREE.BoxGeometry(.36, .26, .36), rib = mergeAll([RB(.37, .265, .05), RB(.05, .265, .37), RB(.14, .06, .06).translate(0, .15, 0)]);
    const N = 9, gw = new THREE.InstancedMesh(bx, giftW, N), gb = new THREE.InstancedMesh(bx, giftB, N), gr = new THREE.InstancedMesh(rib, bow, N * 2);
    for (const im of [gw, gb, gr]) { im.castShadow = true; scene.add(im); }
    O.anim.push((t) => { for (let i = 0; i < N; i++) { const u = ((t * .35 + i * len / N) % len), x = xa + u; const m = mtx(x, 1.05, z0, 0); const hide = mtx(0, -9, 0);
      gw.setMatrixAt(i, i % 2 ? m : hide); gb.setMatrixAt(i, i % 2 ? hide : m); gr.setMatrixAt(i, m); gr.setMatrixAt(N + i, hide); }
      gw.instanceMatrix.needsUpdate = gb.instanceMatrix.needsUpdate = gr.instanceMatrix.needsUpdate = true; });
    // stacked boxes on a marble shelf against the wall
    const st = [], sb = []; for (let i = 0; i < 12; i++) { const m = mtx(-2.4 + (i % 6) * .45, 1.25 + Math.floor(i / 6) * .3, 16.55, (i % 3) * .1); (i % 3 ? st : sb).push(m); }
    add(RB(3, .06, .5), white, -1.3, 1.09, 16.55); add(RB(3, .02, .02), led, -1.3, 1.06, 16.3, { cast: false });
    inst(bx, giftW, st); inst(bx, giftB, sb); inst(rib, bow, st.concat(sb), { cast: false });
    // articulated arm
    const arm = new THREE.Group(); arm.position.set(xb + .6, 0, z0); scene.add(arm);
    const am = new THREE.MeshPhysicalMaterial({ color: 0xf3f1ee, roughness: .2, clearcoat: 1 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.32, .4, .5, 24), am); base.position.y = .25; arm.add(base);
    const yaw = new THREE.Group(); yaw.position.y = .5; arm.add(yaw);
    const sh = new THREE.Group(); sh.position.y = .2; yaw.add(sh); sh.add(new THREE.Mesh(new THREE.SphereGeometry(.2, 16, 12), M({ color: 0x2a2a30, metalness: .6, roughness: .3 })));
    const up = new THREE.Mesh(new THREE.CapsuleGeometry(.13, .9, 6, 14), am); up.position.y = .55; sh.add(up);
    const el = new THREE.Group(); el.position.y = 1.1; sh.add(el); el.add(new THREE.Mesh(new THREE.SphereGeometry(.14, 14, 10), M({ color: 0xd8bb82, metalness: .9, roughness: .25 })));
    const fo = new THREE.Mesh(new THREE.CapsuleGeometry(.1, .7, 6, 12), am); fo.position.y = .45; el.add(fo);
    const wr = new THREE.Group(); wr.position.y = .9; el.add(wr); for (const k of [-1, 1]) { const f = new THREE.Mesh(RB(.04, .2, .1), M({ color: 0x2a2a30 })); f.position.set(k * .08, .1, 0); wr.add(f); }
    arm.traverse((m) => { m.userData.dyn = true; m.castShadow = true; });
    O.anim.push((t) => { const c = (t * .5) % 1, s = Math.sin(c * PI * 2); yaw.rotation.y = PI / 2 + s * .8; sh.rotation.z = -.5 - Math.max(0, s) * .3; el.rotation.z = -1.3 + Math.cos(c * PI * 2) * .25; });
    O.circles.push({ x: xb + .6, z: z0, r: .55 });
    O.spots.logi = new THREE.Vector3(cx, 0, z0 - 1.3);
  }

  /* ---------- holographic couture fitting (image 4): rotating gown in the bespoke consultation room ---------- */
  { const hx = 15.4, hz = -3.5;
    add(new THREE.CylinderGeometry(.85, .95, .14, 48), chrome, hx, .07, hz); add(new THREE.TorusGeometry(.86, .025, 6, 64).rotateX(PI / 2), led, hx, .15, hz, { cast: false });
    const hm = new THREE.MeshBasicMaterial({ color: 0x8f7fd0, transparent: true, opacity: .14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const gown = new THREE.Mesh(gownGeo(1.15, 1.05, .09), hm); gown.position.set(hx, .16, hz); scene.add(gown);
    const wire = new THREE.Mesh(gownGeo(1.15, 1.05, .09, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: .07, blending: THREE.AdditiveBlending, depthWrite: false })); wire.position.copy(gown.position); scene.add(wire);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.8, .85, 2.2, 40, 1, true), new THREE.MeshBasicMaterial({ color: 0x6a58b0, transparent: true, opacity: .05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.set(hx, 1.25, hz); scene.add(beam);
    [gown, wire, beam].forEach((m) => { m.userData.dyn = true; });
    O.anim.push((t) => { gown.rotation.y = wire.rotation.y = t * .4; hm.opacity = .13 + Math.sin(t * 3) * .03; });
    O.circles.push({ x: hx, z: hz, r: 1 });
  }

  /* ---------- wisteria hanging from the ceiling halos + lilac / white flower urns (images 5–8) ---------- */
  { const wg = wisteriaGeo(5, { n: 8, R: .45, L: [.5, 1.1] }), wm = M({ vertexColors: true, roughness: .8 }), list = [];
    for (const [cx, cz, rx, rz, y] of O.halos) { const n = Math.round((rx + rz) * 1.6); for (let i = 0; i < n; i++) { const a = i / n * PI * 2; list.push(mtx(cx + Math.cos(a) * rx, y - .1 + Math.sin(a * 2) * .12, cz + Math.sin(a) * rz, a, .9 + (i % 3) * .15)); } }
    const im = inst(wg, wm, list, { cast: false });
    const urn = mergeAll([new THREE.CylinderGeometry(.28, .2, .5, 24).translate(0, .25, 0)]), bloom = wisteriaGeo(9, { n: 12, R: .26, L: [.3, .55], leaves: 6 }).rotateX(PI).translate(0, .75, 0);
    const spots = [[11.3, 10.6], [7.4, 4.6], [-4.4, 4.8], [4.6, -6.4], [-17.4, 5.2], [22.4, -5.6], [13.9, 4.6], [-23, -15.6], [-23, -7], [-23, 5.5], [23, 5.5], [6, 16.4], [-14.3, 16.4], [-12, -16.2], [0, -16.2], [12, -16.2], [6.2, 4.8], [-6, 4.8]]; const um = spots.map(([x, z]) => { O.circles.push({ x, z, r: .4 }); return mtx(x, 0, z); });
    inst(urn, M({ color: 0xd8bb82, metalness: .9, roughness: .22 }), um); inst(bloom, wm, um.map((m) => m.clone().multiply(new THREE.Matrix4().makeScale(1.3, 1.3, 1.3))), { cast: false });
  }

  /* ---------- refinement pass 2: multi-screen workstations, holo panels, tree columns, mezzanine ---------- */
  const uiTex = (seed) => T.tex(T.canvas(512, 288, (g, w, h) => { const r = rng(seed);
    const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#0b1030'); bg.addColorStop(1, '#1a1240'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(140,170,255,.12)'; g.lineWidth = 1; for (let x = 0; x < w; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = '#cfe0ff'; g.font = '600 15px sans-serif'; g.fillText(['AROMAKER · AI CORE', 'SCENT GENOME', 'CLIENT GRAPH', 'GLOBAL OPS'][seed % 4], 16, 24);
    // network sphere
    const cx = w * .3, cy = h * .58, R = 78, pts = []; for (let i = 0; i < 46; i++) { const a = r() * PI * 2, b = Math.acos(r() * 2 - 1); pts.push([cx + Math.cos(a) * Math.sin(b) * R, cy + Math.cos(b) * R * .9]); }
    g.strokeStyle = 'rgba(150,190,255,.35)'; for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) { const dx = pts[i][0] - pts[j][0], dy = pts[i][1] - pts[j][1]; if (dx * dx + dy * dy < 1100) { g.beginPath(); g.moveTo(...pts[i]); g.lineTo(...pts[j]); g.stroke(); } }
    for (const p of pts) { g.fillStyle = r() < .2 ? '#e4c98f' : '#a9c8ff'; g.beginPath(); g.arc(p[0], p[1], 2.2, 0, PI * 2); g.fill(); }
    g.strokeStyle = 'rgba(200,170,255,.6)'; g.lineWidth = 2; g.beginPath(); g.ellipse(cx, cy, R + 14, (R + 14) * .35, -.3, 0, PI * 2); g.stroke();
    // chart + bars
    g.strokeStyle = '#8fb4ff'; g.lineWidth = 2.5; g.beginPath(); for (let i = 0; i <= 20; i++) { const x = w * .6 + i * 9, y = h * .42 - Math.sin(i * .5 + seed) * 18 - i * 2.2 - r() * 8; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    for (let i = 0; i < 9; i++) { g.fillStyle = i % 3 ? 'rgba(160,140,255,.75)' : '#e4c98f'; const bh = 14 + r() * 50; g.fillRect(w * .6 + i * 20, h * .9 - bh, 12, bh); }
    g.strokeStyle = '#e4c98f'; g.lineWidth = 5; g.beginPath(); g.arc(w * .9, h * .2, 22, -PI / 2, -PI / 2 + PI * 2 * (.55 + r() * .4)); g.stroke();
  }));
  const UI = [0, 1, 2, 3].map(uiTex);
  { // flanking monitors on every workstation (images 5 / 6: three-screen AI desks)
    const sideB = [], sideS = [[], [], [], []], off = new THREE.Matrix4(), rot = new THREE.Matrix4();
    allScr.forEach((m, i) => { for (const k of [-1, 1]) { off.makeTranslation(k * .78, 0, .14); rot.makeRotationY(-k * .38); const sm2 = m.clone().multiply(off).multiply(rot).multiply(new THREE.Matrix4().makeScale(.78, .78, .78)); sideB.push(sm2); sideS[(i + (k > 0 ? 1 : 0)) % 4].push(sm2); } });
    inst(monG, M({ color: 0x151515, roughness: .3, metalness: .4 }), sideB, { cast: false });
    sideS.forEach((l, j) => inst(screenGeo, M({ color: 0x111111, emissive: 0xffffff, emissiveMap: UI[j], emissiveIntensity: .9 }), l, { cast: false }));
    // floating holographic panels over a few desks (additive, slowly breathing)
    const hm = UI.map((t) => new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const hg = new THREE.PlaneGeometry(1.25, .7); const v = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    allScr.forEach((m, i) => { if (i % 3) return; m.decompose(v, q, sc); const p = new THREE.Mesh(hg, hm[i % 4]); p.position.set(v.x, 1.95, v.z); p.quaternion.copy(q); p.rotateX(-.12); p.userData.dyn = true; scene.add(p); });
    O.anim.push((t) => { hm.forEach((m, j) => { m.opacity = .7 + Math.sin(t * 1.4 + j) * .12; }); });
  }
  { // sculpted "tree" columns: chrome shaft flaring into the ceiling, LED collars (image 6 / 8)
    const prof = []; for (let i = 0; i <= 16; i++) { const t = i / 16, y = .3 + t * (H - .3); const r = .3 + Math.pow(Math.max(0, (t - .62) / .38), 2.2) * 1.35; prof.push(new THREE.Vector2(r, y)); }
    const shaft = new THREE.LatheGeometry(prof, 40);
    const cols2 = [[-12, -6.8], [0, -6.8], [12, -6.8], [-12, 5.8], [0, 5.8], [12, 5.8]].map(([x, z]) => mtx(x, 0, z));
    inst(shaft, new THREE.MeshPhysicalMaterial({ color: 0xf7f4f0, roughness: .2, clearcoat: 1, clearcoatRoughness: .08 }), cols2, { cast: false });
    inst(new THREE.CylinderGeometry(.55, .62, .3, 40).translate(0, .15, 0), chrome, cols2);
    for (const y of [.32, 2.4]) inst(new THREE.TorusGeometry(y < 1 ? .56 : .32, .025, 6, 40).rotateX(PI / 2).translate(0, y, 0), led, cols2, { cast: false });
  }
  { // south mezzanine: wavy glass-railed balcony with boutique glow behind (images 5 / 6 / 8)
    const x0 = -24, x1 = 24, back = D / 2, wave = (x) => 15.45 + Math.sin(x * .42) * .32 + Math.sin(x * .17 + 1) * .2, n = 96;
    const sh = new THREE.Shape(); sh.moveTo(x0, back); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; sh.lineTo(x, wave(x)); } sh.lineTo(x1, back); sh.lineTo(x0, back);
    const slab = new THREE.ExtrudeGeometry(sh, { depth: .32, bevelEnabled: false, curveSegments: 1 }).rotateX(PI / 2).translate(0, 4.15, 0);
    add(slab, new THREE.MeshPhysicalMaterial({ color: 0xf6f2ec, roughness: .25, clearcoat: .8 }), 0, 0, 0, { cast: false });
    const fp = []; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; fp.push(new THREE.Vector3(x, 0, wave(x))); }
    const at = (y, dz = 0) => new THREE.CatmullRomCurve3(fp.map((p) => new THREE.Vector3(p.x, y, p.z + dz)));
    add(new THREE.TubeGeometry(at(3.86, -.02), 300, .03, 4), led, 0, 0, 0, { cast: false, recv: false });
    add(new THREE.TubeGeometry(at(4.0, .01), 300, .16, 6).scale(1, 1, 1), chrome, 0, 0, 0, { cast: false });
    add(new THREE.TubeGeometry(at(5.15, -.02), 300, .035, 6), goldM, 0, 0, 0, { cast: false });
    add(new THREE.TubeGeometry(at(5.08, -.02), 300, .012, 4), led, 0, 0, 0, { cast: false, recv: false });
    // glass balustrade
    const pos = []; for (let i = 0; i < n; i++) { const a = fp[i], b = fp[i + 1]; const za = a.z - .05, zb = b.z - .05; pos.push(a.x, 4.15, za, b.x, 4.15, zb, b.x, 5.12, zb, a.x, 4.15, za, b.x, 5.12, zb, a.x, 5.12, za); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.computeVertexNormals();
    add(gg, new THREE.MeshPhysicalMaterial({ color: 0xe9e4ff, transparent: true, opacity: .16, roughness: .05, side: THREE.DoubleSide, depthWrite: false }), 0, 0, 0, { cast: false, recv: false });
    // soffit downlights + wisteria planters on the rail
    const dlp = [], wp = []; for (let x = -22.5; x < 23; x += 1.5) dlp.push(mtx(x, 3.83, (wave(x) + back) / 2)); for (let x = -21; x < 22; x += 3.5) wp.push(mtx(x, 4.15, wave(x) + .35));
    inst(new THREE.CircleGeometry(.09, 16).rotateX(PI / 2), led, dlp, { cast: false });
    inst(RB(.9, .32, .3).translate(0, .16, 0), chrome, wp, { cast: false });
    inst(wisteriaGeo(13, { n: 9, R: .35, L: [.5, 1.2] }).translate(0, .3, -.18), M({ vertexColors: true, roughness: .8 }), wp, { cast: false });
    // warm boutique windows on the upper level, between the murals
    const shopT = T.tex(T.canvas(256, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#fff3dc'); gr.addColorStop(1, '#e8c890'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(120,90,60,.35)'; for (let i = 0; i < 6; i++) g.fillRect(20 + i * 38, 150 + (i % 2) * 10, 24, 80); g.fillStyle = 'rgba(200,160,220,.5)'; g.fillRect(0, 0, w, 18); }));
    const sm3 = M({ color: 0x000000, emissive: 0xffffff, emissiveMap: shopT, emissiveIntensity: .7 });
    for (const x of [-23, -14.3, -4.1, 5.8, 15.2, 22.2]) add(new THREE.PlaneGeometry(x > 15 && x < 16 ? 3.8 : 1.6, 1.9), sm3, x, 5.1, back - .08, { ry: PI, cast: false, recv: false });
  }
  /* ---------- lighting: downlights, brass sconces, soft area panels ---------- */
  { const dpts = []; for (let x = -L / 2 + 4; x < L / 2 - 1; x += 4) for (let z = -D / 2 + 4; z < D / 2 - 1; z += 4) dpts.push([x, z]); downlights(scene, dpts, H);
    for (let x = -21; x <= 21; x += 6) sconce(scene, x, 2.3, D / 2 - .02, PI, goldM);
    for (let z = -12; z <= 12; z += 6) { sconce(scene, -L / 2 + .02, 2.3, z, PI / 2, goldM); }
    rectLight(scene, 0xfff0dc, 1.4, 8, 3, -12, H - .05, -11); rectLight(scene, 0xfff0dc, 1.4, 8, 3, 6, H - .05, -11); rectLight(scene, 0xfff0dc, 1.3, 10, 3, -10, H - .05, 11.5); rectLight(scene, 0xfff0dc, 1.3, 8, 3, 15, H - .05, 0); }
  /* ---------- lighting ---------- */
  const pend = M({ color: 0xfff4dc, emissive: 0xffd59a, emissiveIntensity: 3 });
  { const ring = new THREE.TorusGeometry(1.1, .045, 8, 64).rotateX(PI / 2); for (const d of DEPTS) { const cx = (d.x0 + d.x1) / 2, cz = (d.z0 + d.z1) / 2; add(ring, led, cx, 4.9, cz, { cast: false }); for (const s2 of [-1, 1]) add(new THREE.CylinderGeometry(.006, .006, H - 4.9, 4), goldM, cx + s2 * 1.1, (H + 4.9) / 2, cz, { cast: false }); } }
  for (const [x, z] of [[-12, -10], [8, -10], [-8, 11], [17, 11]]) { const p = new THREE.PointLight(0xffd8a8, 9, 17, 2); p.position.set(x, 3.8, z); scene.add(p); }
  scene.add(new THREE.HemisphereLight(0xfdf8ff, 0x8a7a70, .5)); for (const [x, z] of [[-14, -14], [6, -14]]) { const p = new THREE.PointLight(0xb9a2ff, 4, 16, 2); p.position.set(x, 4.5, z); scene.add(p); }
  const dl = new THREE.DirectionalLight(0xffe6cc, 1.1); dl.position.set(6, 14, -20); dl.castShadow = true;
  dl.shadow.mapSize.set(2048, 2048); Object.assign(dl.shadow.camera, { left: -26, right: 26, top: 20, bottom: -20, near: 1, far: 60 }); dl.shadow.bias = -.0005; dl.shadow.normalBias = .03;
  scene.add(dl); O.sun = dl;

  /* ---------- lift lobby (south-east): the floor is reached by elevator from the 1F lobby ---------- */
  { const liftDoor = M({ color: 0xc9a465, metalness: 1, roughness: .28 }); O.lifts = [];
    for (const x of [17.2, 20.8]) {
      add(RB(2.3, 3.2, .3), M({ color: 0x0c0c12, roughness: .2, metalness: .6 }), x, 1.6, D / 2 - .16); for (const [w2, h2, xo, yo] of [[2.36, .03, 0, 3.21], [.03, 3.2, -1.17, 1.6], [.03, 3.2, 1.17, 1.6]]) add(RB(w2, h2, .03), led, x + xo, yo, D / 2 - .32, { cast: false });
      const dl = add(RB(.8, 2.6, .06), liftDoor, x - .4, 1.3, D / 2 - .34), dr = add(RB(.8, 2.6, .06), liftDoor, x + .4, 1.3, D / 2 - .34);
      dl.userData.dyn = dr.userData.dyn = true; O.lifts.push({ x, dl, dr, open: 0, target: 0 });
      const ind = T.tex(T.canvas(256, 64, (g, w, h) => { g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffb347'; g.font = '700 40px monospace'; g.textAlign = 'center'; g.fillText('▼ 8F', w / 2, 46); }));
      add(new THREE.PlaneGeometry(.9, .22), M({ map: ind, emissive: 0xffffff, emissiveMap: ind, emissiveIntensity: .9 }), x, 3.0, D / 2 - .32, { ry: PI, cast: false });
    }
    O.anim.push((t, dt) => { O.t = t; for (const l of O.lifts) { l.open += (l.target - l.open) * Math.min(1, (dt || .016) * 4); l.dl.position.x = l.x - .4 + l.open * .78; l.dr.position.x = l.x + .4 - l.open * .78; if (l.target && t > (l.until || 0)) l.target = 0; } });
    const ex = T.tex(T.sign('電梯 ELEVATORS · 往 1F 大廳', { w: 1024, h: 110, font: '700 52px "Noto Sans TC",sans-serif', bg: '#0b0b14' }), { rep: [1, 1] });
    add(new THREE.PlaneGeometry(4.2, .45), M({ map: ex, emissive: 0xffffff, emissiveMap: ex, emissiveIntensity: .8 }), 19, 3.6, D / 2 - .06, { ry: PI, cast: false });
  }
  /* ---------- wayfinding: hanging direction signs, floor plan, gold guide lines ---------- */
  { const sign = (txt, x, z, ry, w = 4.2) => { const tx = T.tex(T.canvas(1024, 150, (g, W2, H2) => { g.fillStyle = '#15131f'; g.fillRect(0, 0, W2, H2); g.strokeStyle = '#d8bb82'; g.lineWidth = 6; g.strokeRect(6, 6, W2 - 12, H2 - 12); g.fillStyle = '#f2dfb6'; g.font = '600 44px "Noto Sans TC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, W2 / 2, H2 / 2 + 2); }));
      const m = M({ map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: .55 });
      for (const r of [ry, ry + PI]) add(new THREE.PlaneGeometry(w, w * 150 / 1024), m, x + Math.sin(r) * .01, 3.7, z + Math.cos(r) * .01, { ry: r, cast: false });
      for (const s of [-1, 1]) add(new THREE.CylinderGeometry(.008, .008, H - 3.95, 4), goldM, x + Math.cos(ry) * s * w * .42, (H + 3.95) / 2, z - Math.sin(ry) * s * w * .42, { cast: false }); };
    sign('↑ 接待大廳 · 會議室 · 董事長室　　← 執行層 · AI 中樞', 16, 14.4, PI, 5.6);
    sign('← 行銷部 · 影音製作部 · 客服中心　　↑ AI 中樞 · 茶水吧', 9.5, 6.4, PI, 5.6);
    sign('← 財務部 · 香氛研發實驗室　　→ 會議室 · 董事長室', 0, 5.6, PI, 5.6);
    sign('← 市場分析部 · 營運決策部　　→ 投資部 · 董事長室', 0, -7.4, 0, 5.6);
    sign('↓ 電梯 · 1F 大廳　　← 策略幕僚層', 12, -6.8, 0, 4.6);
    // gold guide line along the main corridors
    const gl = M({ color: 0xd8bb82, emissive: 0x6a4a18, emissiveIntensity: .6, metalness: .8, roughness: .3 });
    for (const [x0, z0, x1, z1] of [[-23, 6.4, 18.5, 6.4], [-23, -7.1, 12.5, -7.1], [12.2, -7.1, 12.2, 6.4], [18.5, 6.4, 18.5, 14.6], [-4.4, -7.1, -4.4, 6.4]]) { const len = Math.hypot(x1 - x0, z1 - z0); add(new THREE.PlaneGeometry(x0 === x1 ? .07 : len, x0 === x1 ? len : .07).rotateX(-PI / 2), gl, (x0 + x1) / 2, .013, (z0 + z1) / 2, { cast: false }); }
    // floor plan board by the lifts
    const plan = T.tex(T.canvas(800, 600, (g, w, h) => { g.fillStyle = '#15131f'; g.fillRect(0, 0, w, h); g.fillStyle = '#e4c98f'; g.font = '600 34px "Noto Sans TC"'; g.fillText('8F · AI 總部樓層平面圖', 24, 46);
      const sx = (x) => 40 + (x + 24) / 48 * 720, sz = (z) => 80 + (z + 17) / 34 * 480;
      g.strokeStyle = '#d8bb82'; g.lineWidth = 3; g.strokeRect(sx(-24), sz(-17), 720, 480);
      g.font = '500 17px "Noto Sans TC"';
      for (const d of DEPTS) { g.fillStyle = d.col; g.globalAlpha = .75; g.fillRect(sx(d.x0), sz(d.z0), sx(d.x1) - sx(d.x0), sz(d.z1) - sz(d.z0)); g.globalAlpha = 1; g.fillStyle = '#fff'; g.fillText(d.name, sx(d.x0) + 6, sz(d.z0) + 22); }
      for (const [n, x0, z0, x1, z1, c] of [['董事長室', 13.5, -17, 24, -7.2, '#7a5a2a'], ['會議室', 13.5, -5, 24, 4.2, '#4a4a6a'], ['茶水吧', 6.5, -4, 11.5, 3, '#3d6b55'], ['接待大廳', 9, 7.6, 24, 17, '#2f5d8a']]) { g.fillStyle = c; g.globalAlpha = .6; g.fillRect(sx(x0), sz(z0), sx(x1) - sx(x0), sz(z1) - sz(z0)); g.globalAlpha = 1; g.fillStyle = '#fff'; g.fillText(n, sx(x0) + 6, sz(z0) + 22); }
      g.fillStyle = '#9fdcff'; g.beginPath(); g.arc(sx(0), sz(-.5), 26, 0, 7); g.fill(); g.fillStyle = '#15131f'; g.fillText('AI 中樞', sx(0) - 28, sz(-.5) + 6);
      g.fillStyle = '#ff5a4a'; g.beginPath(); g.arc(sx(19), sz(15), 10, 0, 7); g.fill(); g.fillStyle = '#ffd0c8'; g.font = '600 20px "Noto Sans TC"'; g.fillText('您在這裡', sx(19) - 40, sz(15) - 16); }));
    add(RB(1.9, 1.5, .08), M({ color: 0x0b0b0b, metalness: .5 }), 23.9, 1.7, 14.6, { ry: -PI / 2 });
    add(new THREE.PlaneGeometry(1.8, 1.35), M({ map: plan, emissive: 0xffffff, emissiveMap: plan, emissiveIntensity: .6 }), 23.85, 1.7, 14.6, { ry: -PI / 2, cast: false });
    O.spots.plan = new THREE.Vector3(22.8, 0, 14.6);
  }
  O.spots.exit = new THREE.Vector3(19, 0, D / 2 - 1.1);
  O.spawn = new THREE.Vector3(19, 0, D / 2 - 2.2);
  // walkable waypoints for wandering staff
  O.nav = [[-18, -7], [-6, -7], [6, -7], [-18, 5.8], [-3, 5.8], [3, 5.8], [9, 5.6], [-4.8, -.5], [4.8, -.5], [9, -2.3], [16, 6], [15.5, 3], [16, 12.8], [-11, 6.4], [-16.5, 0], [12, -1]].map(([x, z]) => new THREE.Vector2(x, z));
  O.bounds = (x, z) => [Math.max(-L / 2 + .45, Math.min(L / 2 - .45, x)), Math.max(-D / 2 + .45, Math.min(D / 2 - .45, z))];
  O.batch = mergeStatic(scene);
  O.L = L; O.D = D; O.H = H; O.name = 'AROMAKER AI 總部';
  return O;
}
