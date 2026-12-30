const HOUR=3600, now=()=>Math.floor(Date.now()/1000)
const origins=['https://world.aromaker.com','https://aromaker-world.pages.dev']
function valid(data){
 const num=n=>Number.isSafeInteger(n)&&n>=0&&n<1e8
 const str=x=>typeof x==='string'&&x.length<2500
 const events=xs=>Array.isArray(xs)&&xs.every(e=>Array.isArray(e)&&num(e[0])&&str(e[1]))
 if(!data||!num(data.day)||!num(data.treasury)||!events(data.events)||!events(data.votes)||!Array.isArray(data.p)||data.p.length<1||data.p.length>40)return false
 const p=data.p,ref=n=>num(n)&&n<p.length
 if(!Array.isArray(data.jobs)||!data.jobs.every(j=>str(j.title)&&num(j.step)&&j.step<=3&&Array.isArray(j.team)&&j.team.length===3&&j.team.every(ref)))return false
 return p.every((a,i)=>str(a.name)&&str(a.goal)&&[a.age,a.mood,a.skill,a.coins,a.trait,a.bond].every(num)
 &&a.trait<4&&typeof a.wish==='number'&&(Object.hasOwn(roles,a.role)&&typeof a.role==='string'||a.role===null&&a.age<18)
 &&Array.isArray(a.parents)&&a.parents.length<=2&&a.parents.every(n=>ref(n)&&n<i)
 &&(a.partner===null||ref(a.partner)&&a.partner!==i&&p[a.partner].partner===i&&a.age>=18)
 &&(!a.married||num(a.married))&&(!a.child||ref(a.child))&&events(a.mem)
 &&(!a.friends||Object.values(a.friends).every(num))
 &&Array.isArray(a.chat)&&a.chat.every(c=>Array.isArray(c)&&str(c[0])&&str(c[1])))
}
async function identity(token){
 if(!/^Bearer [0-9a-f]{64}$/.test(token))return null
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}
async function advanceCloud(db,time){
 const initial=seed();engine(initial)
 await db.prepare("INSERT OR IGNORE INTO villages(id,state,due,updated,journal) VALUES ('london',?,?,?,'[]')").bind(JSON.stringify(initial),time,time).run()
 const {results}=await db.prepare("SELECT id,state,due,revision FROM villages WHERE due<=? ORDER BY due LIMIT 6").bind(time).all()
 for(const row of results){
  const s=JSON.parse(row.state),e=engine(s)
  let due=row.due
  for(let n=0;n<12&&due<=time;n++,due+=HOUR)e.tick()
  if(!e.journal.length)e.log('居民完成今天的工作與學習。')
  await db.prepare('UPDATE villages SET state=?,revision=revision+1,due=?,updated=?,last_cron=?,journal=? WHERE id=? AND revision=?')
   .bind(JSON.stringify(s),due,time,time,JSON.stringify(e.journal),row.id,row.revision).run()
 }
}
export default {
 async queue(batch,env){
  const clock=env.CLOCK.get(env.CLOCK.idFromName('london'))
  const result=await clock.fetch('https://timer.internal/start')
  if(!result.ok)throw Error('Cannot set alarm')
 },
 async fetch(request,env){
  const origin=request.headers.get('Origin')
  const headers={'Cache-Control':'no-store','Vary':'Origin'}
  const reply=(body,status=200)=>Response.json(body,{status,headers})
  if(origin&&!origins.includes(origin))return reply({},403)
  if(origin)headers['Access-Control-Allow-Origin']=origin
  if(request.method==='OPTIONS')return new Response(null,{headers:{...headers,'Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Max-Age':'3600'}})
  const db=env.DB,url=new URL(request.url)
  const token=request.headers.get('Authorization')
  const id=token?await identity(token):'london'
  if(!id)return reply({},401)
  if(request.method==='GET'&&url.pathname==='/history'){
   const before=Number(url.searchParams.get('before')||2147483647)
   const {results}=await db.prepare('SELECT revision,day,entries FROM memories WHERE id=? AND revision<? ORDER BY revision DESC LIMIT 10').bind(id,before).all()
   return reply(results)
  }
  if(url.pathname!=='/world')return reply({},404)
  if(request.method==='POST'){
   if(id==='london'||!origin)return reply({},403)
   const size=Number(request.headers.get('Content-Length'))
   if(!size||size>196608)return reply({},413)
   let body
   try{body=await request.json();if(!valid(body.state))return reply({},400)}catch{return reply({},400)}
   const {revision,state}=body,t=now()
   const data=JSON.stringify(state)
   if(!revision){
    const inserted=await db.prepare("INSERT OR IGNORE INTO villages(id,state,due,updated,journal) SELECT ?,?,?,?,'[]' WHERE (SELECT count(*) FROM villages)<21").bind(id,data,t+HOUR,t).run()
    if(!inserted.meta.changes)return reply({},409)
   }else{
    if(!Number.isSafeInteger(revision))return reply({},400)
    const result=await db.prepare("UPDATE villages SET state=?,revision=revision+1,updated=?,journal=? WHERE id=? AND revision=? AND updated<=?").bind(data,t,JSON.stringify(state.events.slice(0,1)),id,revision,t-2).run()
    if(!result.meta.changes)return reply({},409)
   }
  }else if(request.method!=='GET')return reply({},405)
  const r=await db.prepare('SELECT state,revision,due,updated,last_cron FROM villages WHERE id=?').bind(id).first()
  return r?reply({...r,state:JSON.parse(r.state)}):reply({},404)
 }
}

export class GenesisClock {
 constructor(ctx,env){this.ctx=ctx;this.env=env}
 async fetch(){
  if(!await this.ctx.storage.getAlarm())await this.ctx.storage.setAlarm(Date.now()+2000)
  return new Response('scheduled')
 }
 async alarm(){
  // Schedule before processing so that even a failed batch can recover.
  const first=!await this.ctx.storage.get('started')
  await this.ctx.storage.setAlarm(Date.now()+(first?60000:300000))
  const time=now()
  await advanceCloud(this.env.DB,time)
  await this.env.DB.prepare("INSERT INTO heartbeat(id,ran,runs) VALUES(1,?,1) ON CONFLICT(id) DO UPDATE SET ran=excluded.ran,runs=runs+1").bind(time).run()
  await this.ctx.storage.put('started',true)
 }
}
