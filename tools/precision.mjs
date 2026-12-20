// node tools/precision.mjs [seeds per style, default 9]
// Compare raw and live Manual keyboard pitch. Paired pilots get identical
// timing and aim noise, then react independently to their own trajectories.
import { manualPitch } from '../src/assist.js'
import { follow } from '../src/autopilot.js'
import { DT,pitchFor } from '../src/flight.js'
import { lines,routePoint } from '../src/lines.js'
import { clamp,mix,random,wrap } from '../src/math.js'
import { createRun,step } from '../src/sim.js'
import { PULL } from '../src/terrain.js'
import { createWorld } from '../src/world.js'
import { keyPilot } from './handling.mjs'

const world=createWorld()
const count=Number(process.argv[2]??9)
if(!Number.isSafeInteger(count)||count<1)throw Error('Expected a positive number of seeds')
const styles=['near','guide','late','fixed','carry','ground']
const last=Math.floor(PULL/47)*47

// Sight along the segment between two amber markers. No terrain prediction
// or course derivatives. The last marker is followed by a short coast.
function guideKeys(seed,line,style){
  const r=random(seed),noise=random(seed)
  let period=.21+r()*.108,delay=.17+r()*.09,tap=.068+r()*.044
  let height=2+r()*2.5,look=85+r()*35,jitter=.85+r()*.36
  if(style==='near'){
    height=1+r();look=71+r()*20;tap=.073+r()*.016;jitter=.86;period=.21+r()*.04
  }
  if(style==='late'){
    height=4.5+r();look=113+r()*21;tap=.092+r()*.032;jitter=1.16;period=.3+r()*.06;delay=.22+r()*.07
  }
  if(style==='fixed')tap=.07+r()*.04
  const vary=span=>jitter*(noise()-.5)*span
  const queue=[],carry=[0,0]
  let next=6.62,held={at:0}
  function press(axis,value,dt){
    if(style==='carry'){
      // Practised taps accumulate the short corrections between decisions.
      carry[axis]+=value*dt
      const sign=Math.sign(carry[axis]),amount=Math.abs(carry[axis])
      const duration=amount<tap*.6?0:Math.min(dt,tap*Math.round(amount/tap))
      carry[axis]-=sign*duration
      return [sign,duration]
    }
    const amount=Math.abs(value)
    if(!axis&&amount<.068)return [0,0]
    const duration=style==='fixed'&&!axis?tap*(amount>.29?1.9:1):Math.min(dt,Math.max(tap,amount*dt))
    return [Math.sign(value),duration]
  }
  return s=>{
    if(s.d>last-23)return {}
    if(s.t>=next){
      const dt=period*(1+vary(.3)),at=s.t+delay*(1+vary(.3))
      next=s.t+dt
      const d=clamp(s.d+look,235,last),left=Math.min(last-47,Math.floor(d/47)*47)
      const a=routePoint(line,left),b=routePoint(line,left+47),f=(d-left)/47
      const dx=mix(a.x,b.x,f)-s.x,dy=s.y-mix(a.y,b.y,f)-height,dd=d-s.d
      const heading=s.heading+.3*9.81*Math.tan(s.bank)/s.speed
      const error=wrap(Math.atan2(dx,dd)-heading)+vary(.034)
      const yaw=Math.abs(error)<.026?0:clamp(5.5*error,-1,1)
      const angle=Math.atan2(dy,Math.hypot(dd,dx))+vary(.019)
      const pitch=clamp(pitchFor(angle+(angle-s.angle)*.2),-.82,.84)
      const [p,pt]=press(0,pitch,dt),[x,xt]=press(1,yaw,dt)
      queue.push({at,p,pt,x,xt})
    }
    if(queue[0]?.at<=s.t)held=queue.shift()
    const age=s.t-held.at
    return {pitch:age<held.pt?held.p:0,steer:age<held.xt?held.x:0}
  }
}

function fly(line,style,seed,live){
  // Include a coarse ground-clearance pilot to expose regressions on pulls.
  const pilot=style==='ground'?keyPilot(seed,0):guideKeys(seed,line,style)
  const s=createRun(0,line),key={},low=[0,0,0]
  let steps=0
  while(s.t<360&&s.phase!=='impact'&&s.phase!=='landed'){
    let u={}
    if(s.phase==='ready')u.launch=true
    if(s.phase==='flight'){
      if(s.d>=PULL)u.deploy=true
      else{
        u=pilot(s,line)
        // keyPilot already shapes its taps. Recover the physical key first.
        const direction=Math.sign(u.pitch||0)
        u.pitch=live?manualPitch(key,direction,s.t):direction
      }
    }
    if(s.phase==='canopy'){s.skipped=true;u=follow(s,line)}
    step(s,u,world)
    if(s.phase==='flight'){
      steps++
      for(let i=0;i<3;i++)if(s.agl<5*2**i)low[i]++
    }
  }
  return {steps,low,pull:s.score.time!=null,field:s.phase==='landed'&&s.landing.miss<=160,hits:s.score.passed}
}

const sum=(rows,f)=>rows.reduce((a,b)=>a+f(b),0)
console.log('Manual, starter suit,',count,'seeds per style. Each style shows field finishes.')
console.log('Times, hits and shares below height thresholds cover successful flights from launch to pull.')
for(const [line,{name}] of lines.entries()){
  for(const live of [false,true]){
    const runs=styles.map(style=>Array.from({length:count},(_,i)=>fly(line,style,94111+2133*i,live)))
    const all=runs.flat(),done=all.filter(r=>r.field),steps=sum(done,r=>r.steps)
    const mean=f=>done.length?(sum(done,f)/done.length).toFixed(1):'–'
    const low=[0,1,2].map(i=>steps?(100*sum(done,r=>r.low[i])/steps).toFixed(1):'–')
    const detail=runs.map((group,i)=>styles[i]+' '+sum(group,r=>+r.field)).join('  ')
    console.log(name,live?'live':'raw ',all.length,'starts,',sum(all,r=>+r.pull),'pulls,',done.length,'field,',
      mean(r=>r.steps*DT)+' s,',mean(r=>r.hits),'hits,',low.join('/')+'% below 5/10/20 m |',detail)
  }
}
