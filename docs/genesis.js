(()=>{
// GENESIS: the existing London scene owns the 3D actors. No company API calls here.
function openGenesis() {
  document.exitPointerLock?.();
  const dialog = document.createElement('dialog');
  dialog.style.cssText = 'margin:auto;width:94vw;height:90dvh;border:0;padding:0;border-radius:18px;background:#f6f3eb';
  dialog.innerHTML = '<button style="position:absolute;right:8px;top:6px;background:#234d43;color:white;border-radius:15px;padding:6px 12px">返回倫敦 ×</button><iframe title="創世部落" style="width:100%;height:calc(100% - 42px);margin-top:42px;border:0" src="./tribe.html"></iframe>';
  document.body.appendChild(dialog);
  const frame = dialog.querySelector('iframe');
  const receive = e => {
    if (e.source !== frame.contentWindow || e.origin !== location.origin || e.data?.type !== 'genesis-wedding') return;
    const pair = e.data.couple;
    if (Array.isArray(pair) && pair.length === 2 && pair.every(v => typeof v === 'string' && v.length <= 20)) {
      receptions.push(pair);
    }
  };
  window.addEventListener('message', receive);
  dialog.querySelector('button').onclick = () => dialog.close();
  dialog.onclose = () => {
    window.removeEventListener('message',receive);
    dialog.remove();
    if (receptions.length) button.textContent='8F 茶水間 · 婚宴';
  };
  dialog.showModal();
}
const receptions = [], guests = [];
let receptionTime = 0;
const button = document.createElement('button');
button.id='genesis';
button.textContent='GENESIS · 部落';
button.style.cssText='position:fixed;z-index:65;right:12px;top:29%;padding:9px 13px;border-radius:24px;font:13px system-ui;background:#183e35;color:#ffe4aa;border:1px solid #cfae75;cursor:pointer;pointer-events:auto';
button.onclick=openGenesis;
document.body.appendChild(button);
let last = performance.now();
setInterval(()=>{
  const game=window.__game, now=performance.now(), dt=Math.min(.2,(now-last)/1000);
  last=now;
  const ready=game?.dbg().inGame && !document.querySelector('dialog[open]');
  button.style.display=ready?'block':'none';
  if(!ready || game.cur!=='office' || !game.OF?.spots?.tea || !game.crowds?.office) return;
  const tea=game.OF.spots.tea;
  if(receptionTime<=0 && receptions.length){
    const pair=receptions.shift();
    button.textContent=pair.join(' ♡ ')+' · 婚宴';
    if(!guests.length) guests.push(game.crowds.office.add('v1'),game.crowds.office.add('v2'));
    receptionTime=15;
  }
  if(receptionTime<=0)return;
  receptionTime-=dt;
  guests.forEach((c,i)=>{
    const dir=i?1:-1;
    const distance=Math.max(.62,receptionTime-13);
    c.visible=receptionTime>0;
    c.pos.set(tea.x+dir*distance,0,tea.z+1);
    c.face=-dir*Math.PI/2;
    c.speed=distance>.62?1:0;
  });
  if(receptionTime<=0)button.textContent='GENESIS · 部落';
},60);
})();
