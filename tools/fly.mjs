// Shared headless flight probes. Import with Node or run directly for the report.
import { pathToFileURL } from 'node:url'
import { createWorld } from '../src/world.js'
import { createRun,step } from '../src/sim.js'
import { follow } from '../src/autopilot.js'
import { DT } from '../src/flight.js'
import { lines,routeHeight } from '../src/lines.js'
import { lineX } from '../src/terrain.js'
import { random,clamp,wrap } from '../src/math.js'

export function measure(world,line,{suit=0,jitter=0,seed=42,controller}={}) {
  const rng=random(seed)
  const s=createRun(suit,line)
  const gates=[],entries=[],below=[0,0,0]
  let elapsed=0,min=Infinity,max=0,turn=0,kph=0,margin=Infinity
  let i=0,next=0,drift=0,bias=0
  for(let k=0;k<120*375;k++){
    if(s.t>=next) {
      next=s.t+.18
      drift=(rng()-.5)*2*jitter
      bias=(rng()-.5)*jitter
    }
    const u=controller?controller(s,line):follow(s,line)
    if(s.phase==='flight') {
      u.steer=(u.steer||0)+drift
      u.pitch=(u.pitch||0)+bias
    }
    step(s,u,world)
    if(['landed','impact'].includes(s.phase))break
    if(s.phase!=='flight')continue
    const f=lines[line].features[i]
    if(f){
      if(s.d>=f.d-145&&!entries[i])entries.push({...s,score:structuredClone(s.score)})
      if(s.d>=f.d){
        const dx=s.x-lineX(line,s.d)
        const hit=Math.abs(dx)<=f.width&&s.agl<=f.ceiling
        gates.push({name:f.name,time:s.t,agl:s.agl,dx,hit})
        i++
      }
    }
    if(s.d<200||s.d>=6830)continue
    min=Math.min(min,s.agl)
    max=Math.max(max,s.agl)
    turn=Math.max(turn,Math.abs(s.bank))
    kph=Math.max(kph,s.speed*3.6)
    margin=Math.min(margin,s.speed-33)
    elapsed++
    for(let j=0;j<3;j++)if(s.agl<5*2**j)below[j]++
  }
  return {line,s,gates,entries,min,max,turn,kph,margin,share:below.map(a=>a/elapsed)}
}

export function checkEntries(world,line,entries){
  const errors=[]
  const rng=random(201)
  let passes=0
  for(let [i,entry] of entries.entries()) {
    const f=lines[line].features[i]
    for(let speed of [-7,0,6])for(let dy of [-2,2,6,10]) {
      const s=structuredClone(entry)
      s.y+=dy
      s.speed+=speed
      s.x+=rng()*3-1.5
      const start=s.t
      let dx=Infinity,agl=Infinity
      while(s.phase==='flight'&&s.d<f.d+105&&s.t-start<10){
        const u=follow(s,line)
        u.steer+=.05*(rng()-.5)
        u.pitch+=.04*(rng()-.5)
        step(s,u,world)
        if(s.d>=f.d&&dx===Infinity){dx=s.x-lineX(line,s.d);agl=s.agl}
      }
      if(s.phase==='flight'&&Math.abs(dx)<=f.width&&agl<=f.ceiling)passes++
      else errors.push([i,f.name,speed,dy,s.cause||'miss',Math.round(s.d-f.d),+s.agl.toFixed(1)])
    }
  }
  return {passes,errors}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const world=createWorld()
  for(let i=0;i<3;i++) {
    const {s,min,max,margin,turn,share,kph,gates,entries}=measure(world,i)
    const fmt=x=>x.toFixed(1)
    console.log(lines[i].name, s.phase,fmt(s.t),'s',s.score.result,'pts',fmt(min),'-',fmt(max),'m',
      share.map(x=>fmt(x*100)).join(' / '),'% under 5 / 10 / 20 m, peak',fmt(kph),'km/h, max bank',fmt(turn*180/Math.PI),'deg, minimum airspeed margin over 33 m/s',fmt(margin))
    console.log(gates.map(g=>g.name+' '+fmt(g.time)+'s '+fmt(g.agl)+'m'+(g.hit?'':' MISS')).join('  '))
    const {passes,errors}=checkEntries(world,i,entries)
    console.log(passes,'entries OK', errors)
    for(let j=0;j<3;j++){
      const noisy=measure(world,i,{suit:j,seed:77*j+5,jitter:.09})
      console.log('Noisy suit',j,noisy.s.phase,fmt(noisy.s.d)+'m',noisy.s.cause||'',noisy.gates.filter(g=>g.hit).length,'gates')
    }
  }
}
