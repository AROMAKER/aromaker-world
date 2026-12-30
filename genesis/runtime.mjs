const HOUR=3600, now=()=>Math.floor(Date.now()/1000)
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
  const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
  const db=env.DB,url=new URL(request.url)
  if(request.method!=='GET'||url.hostname!=='private.internal'||request.headers.has('Authorization'))return reply({},403)
  const id='london'
  if(request.method==='GET'&&url.pathname==='/history'){
   const before=Number(url.searchParams.get('before')||2147483647)
   const {results}=await db.prepare('SELECT revision,day,entries FROM memories WHERE id=? AND revision<? ORDER BY revision DESC LIMIT 10').bind(id,before).all()
   return reply(results)
  }
  if(url.pathname!=='/world')return reply({},404)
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
