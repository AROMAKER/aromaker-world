import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import api,{seed,engine,GenesisClock} from '/tmp/genesis-worker.mjs'
const d=new DatabaseSync(':memory:')
d.exec(readFileSync('genesis/schema.sql','utf8'))
const env={DB:{prepare(sql){return {bind(...args){const s=d.prepare(sql);return {run:()=>({meta:s.run(...args)}),first:()=>s.get(...args),all:()=>({results:s.all(...args)})}}}}}}
let clock=Date.now()
const timer=new GenesisClock({storage:{get:()=>true,setAlarm:()=>{},put:()=>{}}},env); Date.now=()=>clock; const tick=()=>timer.alarm()
const call=(token,body,path='/world')=>api.fetch(new Request('https://private.internal'+path,{method:body?'POST':'GET',headers:{Origin:'https://aromaker-world.pages.dev',...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Length':String(JSON.stringify(body).length)}:{})},body:JSON.stringify(body)}),env)
await tick(); await tick()
assert.equal((await (await call()).json()).state.day,1)
const state=seed()
assert.equal((await call('b'.repeat(64))).status,403)
assert.equal((await call('',{state})).status,403)
assert.equal((await call('',undefined,'/admin')).status,404)
for(let n=0;n<60;n++){clock+=12*3600000;await tick()}
const snap=await (await call()).json()
assert.equal(snap.state.day,721)
assert.equal((await (await call('',undefined,'/history')).json()).length,10)
assert.equal((await (await call('',undefined,'/history?before=5')).json()).length,3)
console.log('PASS',snap.state.day,snap.state.p.length)
