import { pathToFileURL } from 'node:url'
import { random,clamp,wrap } from '../src/math.js'
import { lineX } from '../src/terrain.js'
import { assist,predict } from '../src/assist.js'
import { createWorld } from '../src/world.js'
import { measure } from './fly.mjs'

// Delayed, quantised reactions to the guide and to the closing ground.
export function beginner(seed,level=1) {
  const rng=random(seed)
  let next=6.3,prev={},intent={}
  const anticipation=1.85+.92*rng(),target=9+6*rng()
  return (s,line)=>{
    if(s.phase==='ready')return {launch:true}
    if(s.phase==='canopy')return {flare:s.agl<3.8}
    if(s.d>=6950)return {deploy:true}
    if(s.t>next) {
      prev=intent
      next=s.t+.23+.21*rng()
      const ahead=Math.max(55,s.speed*anticipation)
      const goal=Math.atan2(lineX(line,s.d+ahead)-s.x,ahead)
      const error=wrap(goal-s.heading)+.034*(rng()-.5)
      const h=predict(s)+3*(rng()-.5)
      const steer=Math.abs(error)<.05?0:Math.sign(error)*(Math.abs(error)<.23?.5:1)
      const pitch=h<3?.75:h<target-5?.32:h>target+19?-.42:h>target+8?-.22:0
      intent={steer,pitch}
    }
    return assist(s,prev,level,line)
  }
}

export function report(world,level=1,count=12) {
  let times=[],gates=0,finishes=0
  for(let k=0;k<count;k++){
    const {s,gates:g}=measure(world,0,{controller:beginner(581+k*7113,level)})
    gates+=g.filter(f=>f.hit).length
    finishes+=+(s.phase==='landed')
    times.push(Math.floor(s.t))
  }
  times.sort((a,b)=>a-b)
  return {level,times,median:times[Math.floor(times.length/2)],gates,finishes}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const world=createWorld()
  for(const level of [0,1,2])console.log(report(world,level))
}
