import { zoneAt } from './terrain.js'

function distribution(array){
  if(!array.length)return null
  const v=array.slice().sort((a,b)=>a-b)
  const q=t=>+v[Math.floor((v.length-1)*t)].toFixed(2)
  return {mean:+(v.reduce((a,b)=>a+b,0)/v.length).toFixed(2),p50:q(.5),p90:q(.9),p95:q(.95),p99:q(.99),max:q(1)}
}

export function createProbe(renderer) {
  const gl=renderer.getContext()
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
  let active=false,last=0,started=0,frames=[],query=null,pending=[],finish=null
  function start() {
    frames=[];last=0;finish=null;active=true
  }
  function begin() {
    if(!active)return
    started=performance.now()
    if(ext&&frames.length%17===0&&pending.length<6){
      query=gl.createQuery()
      gl.beginQuery(ext.TIME_ELAPSED_EXT,query)
    }
  }
  function end(s,stats) {
    if(!active)return
    if(query)gl.endQuery(ext.TIME_ELAPSED_EXT)
    const now=performance.now()
    const frame={zone:zoneAt(s.d),dt:now-last,draw:now-started,time:s.t,d:s.d,calls:stats.calls,triangles:stats.triangles}
    if(last)frames.push(frame)
    last=now
    if(query){pending.push([query,frame]);query=null}
    if(pending.length&&gl.getQueryParameter(pending[0][0],gl.QUERY_RESULT_AVAILABLE)){
      const [q,f]=pending.shift()
      if(!gl.getParameter(ext.GPU_DISJOINT_EXT))f.gpu=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6
      gl.deleteQuery(q)
    }
    if(s.phase==='landed'||s.phase==='impact')stop(s)
  }
  function stop(s){
    active=false
    finish={phase:s.phase,t:s.t,d:s.d,passed:s.score.passed,points:s.score.result}
    for(const [q] of pending)gl.deleteQuery(q)
    pending=[]
  }
  function summary() {
    const intervals=frames.map(f=>f.dt)
    const seconds=intervals.reduce((a,b)=>a+b,0)/1e3
    return {
      finish,frames:frames.length,seconds:+seconds.toFixed(3),fps:+(intervals.length/seconds).toFixed(2),
      width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,
      frameMs:distribution(intervals),submissionMs:distribution(frames.map(f=>f.draw)),gpuMs:distribution(frames.map(f=>f.gpu).filter(Number.isFinite)),
      above25:intervals.filter(dt=>dt>25).length,above50:intervals.filter(dt=>dt>50).length,
      calls:distribution(frames.map(f=>f.calls)),triangles:distribution(frames.map(f=>f.triangles)),
      zones:Array.from({length:7},(_,i)=>distribution(frames.filter(f=>f.zone===i).map(f=>f.dt))),
      zoneGpuMs:Array.from({length:7},(_,i)=>distribution(frames.filter(f=>f.zone===i&&Number.isFinite(f.gpu)).map(f=>f.gpu))),
      slowest:frames.slice().sort((a,b)=>b.dt-a.dt).slice(0,5).map(f=>({
        t:+f.time.toFixed(2),d:Math.round(f.d),interval:+f.dt.toFixed(2),draw:+f.draw.toFixed(2),triangles:f.triangles}))
    }
  }
  return {start,begin,end,stop,summary,done:()=>!!finish}
}
