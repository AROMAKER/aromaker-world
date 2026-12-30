// Share the browser's simulation without importing UI, storage or network functions.
import { readFileSync, writeFileSync } from 'node:fs'
const html=readFileSync('docs/tribe.html','utf8')
function part(a,b){
 const i=html.indexOf(a), j=html.indexOf(b,i+1)
 if(i<0||j<0)throw Error('Missing engine boundary '+a)
 return html.slice(i,j)
}
const code=[
 'const '+part('roles={','\n'),
 part('function person','let s='),
 'export function seed(){'+part('let s=','const cloud=')+'return s}',
 'export function engine(s){const journal=[];const p=s.p;const adult=a=>a.age>=18;',
 part('function log(','async function talk').replace('s.events.unshift(e)','journal.push(e);s.events.unshift(e)'),
 'const stages='+part("['需求整理'",',line='),
 part('function tick()', 'function advance(').replace(/if\(window.parent[^;]+;/,''),
 'return {tick,journal,log,initLife}}',
 readFileSync('genesis/runtime.mjs','utf8')
].join('\n')
if(/window\.|document\./.test(code)) throw Error('DOM dependency')
writeFileSync('/tmp/genesis-worker.mjs',code)
