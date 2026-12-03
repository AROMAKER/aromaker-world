/* AROMAKER AI company — autonomous operations loop.
   Strategy layer → AI hub → execution layer, every step through the four guardrail gates;
   large decisions queue for the chairman (the player can sign them at the CEO desk). */
const FLOWS = [
  ['mkt', 'ops', '倫敦木質調香氛搜尋量 +12%，趨勢簡報已送出', 'brief'],
  ['mkt', 'mar', '競品新品上市監測：3 款新品，已整理行銷對策', 'brief'],
  ['ops', 'mar', '「雨中的倫敦」企劃拆解為 6 項行銷任務', 'task'],
  ['ops', 'vid', '旗艦店新品短影音 ×3 已排入製作', 'task'],
  ['ops', 'cs', '本週會員沙龍預約話術更新', 'task'],
  ['mar', 'vid', '社群貼文文案定稿，交付影音配字幕', 'task'],
  ['vid', 'mar', 'Reels《雨中的倫敦》剪輯完成 · 完播率預估 64%', 'done'],
  ['cs', 'ops', '今日客服 1,5xx 則 · 3 則退款轉真人處理', 'done'],
  ['cs', 'fin', '退款申請 £45 · 權限分級：自主核准', 'auto'],
  ['fin', 'ops', '本月營收達成率更新 · 對帳完成', 'done'],
  ['lab', 'mar', 'No.07 Wisteria Lane 調香試樣完成，準備試香會', 'done'],
  ['mkt', 'lab', '顧客香氣測驗：紫藤 + 琥珀偏好上升', 'brief'],
  ['inv', 'ceo', 'Covent Garden 新店評估 · 超過門檻，送董事長簽核', 'approve'],
  ['mar', 'ceo', '季度廣告預算 £12,000 · 超過門檻，送董事長簽核', 'approve'],
  ['fin', 'mar', '廣告投放 £800 · 權限分級：部門主管核准', 'auto'],
  ['vid', 'cs', '新品介紹影片已上架官網與 LINE', 'done'],
];
export const NAMES = { mkt: '市場分析部', ops: '營運決策部', inv: '投資部', fin: '財務部', lab: '香氛研發實驗室', mar: '行銷部', vid: '影音製作部', cs: '客服中心', ceo: '董事長室' };
export class AIOps {
  constructor() { this.t = 0; this.next = 2; this.log = []; this.stats = { done: 1284, auto: 312, pending: [] , checks: 5136 }; this.listeners = []; }
  on(fn) { this.listeners.push(fn); }
  clock() { const d = new Date(); return d.toTimeString().slice(0, 8); }
  emit(e) { e.time = this.clock(); this.log.unshift(e); this.log.length = Math.min(this.log.length, 30); for (const f of this.listeners) f(e); }
  update(dt) {
    this.t += dt; if (this.t < this.next) return;
    this.next = this.t + 3.5 + Math.random() * 4.5;
    const [from, to, text, kind] = FLOWS[Math.floor(Math.random() * FLOWS.length)];
    if (kind === 'approve' && this.stats.pending.some(p => p.text === text)) return;
    this.stats.checks += 4;
    if (kind === 'approve') this.stats.pending.push({ from, text });
    else { this.stats.done++; if (kind === 'auto') this.stats.auto++; }
    this.emit({ from, to, text: text.replace('1,5xx', '1,5' + (10 + Math.floor(Math.random() * 89))), kind });
  }
  approveAll() { const n = this.stats.pending.length; for (const p of this.stats.pending) this.emit({ from: 'ceo', to: p.from, text: '董事長已核准：' + p.text.split(' · ')[0], kind: 'signed' }); this.stats.pending = []; this.stats.done += n; return n; }
}
