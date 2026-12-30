// Read-only server rendering on /tribe. No credentials, browser headers,
// or arbitrary request paths are forwarded to the private service.
export async function onRequestGet({request,env,next}) {
 const page=await next()
 if(!env.LIVING_WORLD || !page.ok || !page.headers.get('Content-Type')?.includes('text/html'))return page
 const url=new URL(request.url)
 if(url.searchParams.has('local'))return page
 try{
  const before=Number(url.searchParams.get('before'))
  const load=async path=>{
   const res=await env.LIVING_WORLD.fetch('https://private.internal/'+path,{signal:AbortSignal.timeout(3000)})
   if(!res.ok)throw Error('offline')
   return res.json()
  }
  const data=await load('world')
  if(!data.state?.p?.length)return page
  const list=await load('history'+(Number.isSafeInteger(before)&&before>0?'?before='+before:''))
  const history=list.flatMap(r=>JSON.parse(r.entries).reverse())
  const snapshot=JSON.stringify({...data,history,older:list.length===10?list.at(-1).revision:0}).replaceAll('<','\\u003c')
  const response=new HTMLRewriter().on('#snapshot',{element(el){el.setInnerContent(snapshot,{html:true})}}).transform(page)
  response.headers.set('Cache-Control','private, no-store')
  response.headers.delete('ETag')
  return response
 }catch{return page}
}
