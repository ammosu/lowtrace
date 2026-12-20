// The production build embeds a standalone copy of the height and texture
// generators. In development their regular module imports work directly.
const program=''
export function preflight() {
  if(!globalThis.Worker)return null
  let ready
  const started=new Promise(resolve=>{ready=resolve})
  const done=new Promise(resolve=>{
    let worker,url,timer
    function finish(data){
      clearTimeout(timer)
      worker?.terminate()
      if(url)URL.revokeObjectURL(url)
      ready()
      resolve(data)
    }
    try{
      if(program)url=URL.createObjectURL(new Blob([program],{type:'text/javascript'}))
      worker=new Worker(program?url:new URL('./atlas-worker.js',import.meta.url),{type:'module'})
      worker.onmessage=event=>event.data==='ready'?ready():finish(event.data)
      worker.onerror=event=>{event.preventDefault();finish(null)}
      worker.onmessageerror=()=>finish(null)
      timer=setTimeout(()=>finish(null),10000)
    }catch {finish(null)}
  })
  return {started,done}
}

