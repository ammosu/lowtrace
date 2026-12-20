import { createTape,decodeGhost } from './tape.js'
import { readRace } from './records.js'
import { createRun,step } from './sim.js'
import { follow } from './autopilot.js'
import { createCup } from './cup.js'
import { lineX,PULL } from './terrain.js'
import { lines } from './lines.js'
import { TIME_PENALTY } from './score.js'
import { clamp,mix,smooth } from './math.js'

// Store the first crossing of each downhill metre. A loop or a reversal
// cannot overwrite a split. The visual ghost follows its original clock,
// while comparison at equal progress includes each completed gate penalty.
export function paceClock(line) {
  const ticks=new Float32Array(PULL+1)
  const gates=lines[line].features
  const penalty=[0]
  let d0=0,t0=0,next=1
  function push(d,t){
    for(;next<=d&&next<=PULL;next++)ticks[next]=mix(t0,t,(next-d0)/(d-d0))
    d0=d
    t0=t
  }
  function load(frames,splits=[]){
    for(const row of frames){
      push(row[3]*.01,row[0])
      if(next>PULL)break
    }
    // Splits are scored on a fixed tick. The recorded track is quantised,
    // so recover penalties as whole multiples rather than tiny time offsets.
    for(const [i,g] of gates.entries()){
      const cost=splits[i]-ticks[g.d]
      penalty.push(Number.isFinite(cost)?
        clamp(Math.round(cost/TIME_PENALTY)*TIME_PENALTY,penalty[i],penalty[i]+TIME_PENALTY):penalty[i])
    }
  }
  function at(d){
    d=clamp(d,0,PULL)
    if(Math.ceil(d)>=next)return null
    let i=0
    while(i<gates.length&&gates[i].d<=d)i++
    return mix(ticks[Math.floor(d)],ticks[Math.ceil(d)],d%1)+(penalty[i]||0)
  }
  return {push,load,at}
}

// On the first run the target is the open demonstration pace. Once the
// player sets a time it is replaced by their exact local run.
export function raceGhost(storage,world,line,latest,expected) {
  const race=latest&&latest.time===expected?latest:readRace(storage,line,expected)
  const record=decodeGhost(race?.frames)
  const clock=paceClock(line)
  if(record){
    clock.load(race.frames,race.splits)
    return {...record,personal:true,time:race.time,splits:race.splits,
      pace:d=>d>=PULL&&race.time?race.time:clock.at(d)}
  }
  const s=createRun(0,line),tape=createTape()
  const escort={x:(i,d)=>lineX(i,d)-2.65*smooth(200,420,d)*smooth(6840,6490,d)}
  const active=()=>s.phase==='ready'||s.phase==='flight'
  tape.push(s)
  return {
    end:180,personal:false,
    pace(d){
      while(s.d<Math.min(d+1,PULL)&&active())stepAndStore()
      return clock.at(d)
    },
    sample(t){
      const target=t+.27*smooth(0,4,t)
      while(s.t<target+.05&&active())stepAndStore()
      return tape.sample(target)
    }
  }
  function stepAndStore(){
    step(s,follow(s,line,escort),world)
    clock.push(s.d,s.t-.27*smooth(0,4,s.t))
    tape.push(s)
  }
}

// Rivals advance in short fixed-step batches alongside the live flight.
// Their position in the standings is evaluated at the same bank as yours.
export function field(world,line,seed){
  const cup=createCup(world,line,seed)
  let done=false
  function advance(){
    if(!done)done=cup.next()
    return done
  }
  function rank(s){
    const row=cup.board(s).find(entry=>entry.player)
    return row.out?0:row.rank
  }
  return {advance,rank,board:cup.board,get complete(){return done}}
}

