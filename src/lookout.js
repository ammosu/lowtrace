import { probeObjects } from './contact.js'
import { stepFlight } from './flight.js'
import { clamp } from './math.js'
import { height } from './terrain.js'
import { riverSurface } from './river-surface.js'

// Project the held controls through the suit model. Let the pilot finish
// the turn and pass under overhangs without trying to steer for them.
export function hazard(s,cmd,grid){
  const projected={...s}
  const target={}
  const c=Math.cos(s.heading),a=Math.sin(s.heading)
  for(let t=0;t<1.52;){
    probeObjects(grid,projected.x,projected.y,projected.d,target)
    if(target.range<1.02){
      const off=c*(projected.x-s.x)-a*(projected.d-s.d)
      return {kind:target.kind,in:t,pan:clamp(off*.14,-.85,.85)}
    }
    if(t<1.09&&t>.12){
      const floor=Math.max(height(projected.x,projected.d),riverSurface(projected.x,projected.d))
      const reach=.69*Math.abs(Math.sin(projected.bank+projected.roll))
      if(projected.y-floor<.39+reach)return {kind:'ground',in:t,pan:0}
    }
    const dt=Math.min(.05,Math.max(.004,(target.range-.8)/projected.speed))
    stepFlight(projected,cmd,dt)
    t+=dt
  }
  return null
}

// At most one chirp per four seconds. Two consecutive forecasts filter
// out flickering warnings during brief changes in control pressure.
export function lookout(s,cmd,grid){
  if(!cmd.assist||s.phase!=='flight'||s.t<5||cmd.deploy){
    s.obstacle=null
    s.sighting=null
    return false
  }
  if(s.t<s.nextScan)return false
  s.nextScan=s.t+.083
  const risk=hazard(s,cmd,grid)
  if(risk&&(risk.kind===s.sighting||risk.in<.7)){
    s.obstacle=risk
    s.obstacleUntil=s.t+.23
  }else if(!risk&&s.t>s.obstacleUntil)s.obstacle=null
  s.sighting=risk?.kind
  if(risk&&s.obstacle&&s.t-(s.alertAt??-4)>4){
    s.alertAt=s.t
    return true
  }
  return false
}
