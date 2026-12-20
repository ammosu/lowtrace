import { pathToFileURL } from 'node:url'
import { createWorld } from '../src/world.js'
import { createRun,step } from '../src/sim.js'
import { follow } from '../src/autopilot.js'
import { assist,predict,manualPitch } from '../src/assist.js'
import { stepFlight,newPilot,launch,DT } from '../src/flight.js'
import { height,lineX,LAND } from '../src/terrain.js'
import { lines } from '../src/lines.js'
import { random,wrap,clamp,rad } from '../src/math.js'

const round=x=>Number(x.toFixed(2))
function cruise(v=56){
  const s=newPilot(0)
  launch(s)
  for(let i=0;i<60/DT;i++)stepFlight(s,{})
  s.speed=v
  s.y=s.x=s.d=0
  s.alpha=9.81*Math.cos(s.angle)/(.0068*v*v)
  return s
}

// Apply a finite input from trim and return to neutral. This includes lag
// in the suit and in the trajectory after the key has been released.
export function pulse(ms,pitch,steer=0,v=56,assisted=true){
  const a=cruise(v),ref=cruise(v)
  let maxBank=0,maxAngle=0
  for(let i=0;i<3/DT;i++){
    const on=i*DT*1000<ms
    stepFlight(a,{steer:on?steer:0,pitch:on?pitch:0,assist:assisted})
    stepFlight(ref,{})
    maxBank=Math.max(maxBank,Math.abs(a.bank)/rad)
    maxAngle=Math.max(maxAngle,Math.abs(a.angle-ref.angle)/rad)
  }
  return {ms,start:v,pitch,steer,height:round(a.y-ref.y),dv:round(a.speed-ref.speed),
    maxAngle:round(maxAngle),bank:round(maxBank),turn:round(a.heading/rad),side:round(a.x)}
}

export function turns(v,assist=false){
  const s=cruise(v)
  for(let i=0;i<2.5/DT;i++)stepFlight(s,{steer:1,assist})
  return {start:v,assist,heading:round(s.heading/rad),loss:round(-s.y),
    speedLoss:round(v-s.speed),arcRadius:round((s.x*s.x+s.d*s.d)/(2*s.x))}
}

export function diveTime(v,h,assistLevel){
  const s=cruise(v)
  Object.assign(s,{d:305,x:lineX(0,305),agl:h,t:12})
  s.y=height(s.x,s.d)+h
  for(let i=0;i<720;i++){
    stepFlight(s,assist(s,{pitch:-1},assistLevel))
    s.agl=s.y-height(s.x,s.d)
    if(s.agl<.32)return round((i+1)*DT)
  }
  return '>6'
}

// A keyboard flyer reacting to the visible guide every 260–370 ms. Targets
// a bearing one to three seconds down-course and corrects for apparent closure.
// Each reaction consists of a finite press, followed by centre, with a delay.
export function keyPilot(seed,level=1){
  const rng=random(seed)
  const look=1.76+.63*rng(),reaction=.21+rng()*.105
  let next=6.8,current={}
  const queued=[],pitchKey={}
  const safety=8+6*rng()
  function input(s,line){
    if(s.phase==='ready')return {launch:true}
    if(s.phase==='canopy'){
      const offset=wrap(Math.atan2(-s.x,LAND.d-s.d)-s.heading)
      return {steer:Math.abs(offset)>.12?Math.sign(offset):0,flare:s.agl<4}
    }
    if(s.d>=6950)return {deploy:true}
    if(s.t>=next){
      const ahead=Math.max(60,look*s.speed*Math.cos(s.angle))
      const x=lineX(line,s.d+ahead)
      const bearing=Math.atan2(x-s.x,ahead)
      const error=wrap(bearing-s.heading)+(rng()-.5)*.05
      const gap=predict(s)+(rng()-.5)*4
      const pressed=gap<2?1:gap<safety-5?.51:gap>safety+20?-1:gap>safety+9?-.58:0
      const turn=Math.abs(error)<.045?0:Math.sign(error)*clamp(Math.abs(error)*4.2,.38,1)
      queued.push({at:s.t+reaction,p:Math.sign(pressed),r:Math.sign(turn),pTime:.21*Math.abs(pressed),rTime:.31*Math.abs(turn)})
      next=s.t+.26+.11*rng()
    }
    if(queued[0]?.at<=s.t)current=queued.shift()
    const u=current
    const time=s.t-u.at
    const key=time<u.pTime?u.p:0
    return assist(s,{steer:time<u.rTime?u.r:0,pitch:level?key:manualPitch(pitchKey,key,s.t)},level,line)
  }
  return input
}
export function sampleKeys(world,line,count=12,level=1){
  const durations=[],gates=[],scores=[],causes={}
  let finishes=0,steady=0
  for(let k=0;k<count;k++){
    const s=createRun(0,line),controller=keyPilot(11+817*k,level)
    while(s.t<360&&s.phase!=='impact'&&s.phase!=='landed'){
      step(s,controller(s,line),world)
      if(s.t>10&&s.phase==='flight'&&s.agl<10)steady+=DT
    }
    finishes+=s.phase==='landed'
    durations.push(round(s.t))
    gates.push(s.score.passed)
    scores.push(s.score.result||0)
    if(s.phase==='impact')causes[s.cause]=(causes[s.cause]||0)+1
  }
  const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)]
  return {line,level,finished:finishes+'/'+count,time:median(durations),hits:median(gates),
    pts:median(scores),meanUnder10:round(steady/count),impacts:causes}
}

export function envelope(world,line){
  const s=createRun(0,line)
  let dist=0,drop=0
  const chart=[]
  const f=lines[line].features
  while(s.phase!=='impact'&&s.phase!=='landed'&&s.t<300){
    const old=s.score.next,prevD=s.d,prevX=s.x,prevY=s.y
    step(s,follow(s,line),world)
    if(s.t>6.4&&s.phase==='flight'){dist+=Math.hypot(s.d-prevD,s.x-prevX);drop+=prevY-s.y}
    if(s.score.next!==old){
      chart.push({feature:f[old].name,t:round(s.t),agl:round(s.agl),speed:round(s.speed*3.6),
        trimToGate:round(dist/drop),timeToNext:0})
      if(old)chart[old-1].timeToNext=round(s.t-chart[old-1].t)
      dist=drop=0
    }
  }
  return chart
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const world=createWorld()
  const modes=process.argv[2]
  if(!modes||modes==='flight'){
    console.table([.08,.2,.5,1].flatMap(t=>[-1,1].map(p=>pulse(t*1000,p)).concat(pulse(t*1000,0,1))))
    console.table([38,50,64].flatMap(v=>[turns(v,true),turns(v,false)]))
    console.table([3,5,10,20].map(h=>({h,dive:diveTime(56,h,0),assisted:diveTime(56,h,1)})))
    for(let i=0;i<3;i++)console.table(envelope(world,i))
  }
  if(!modes||modes==='keys'){
    for(let level of [0,1,2])console.log(sampleKeys(world,0,12,level))
  }
}
