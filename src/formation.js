import { createTape } from './tape.js'
import { createRun,step } from './sim.js'
import { follow } from './autopilot.js'
import { lines,routeHeight } from './lines.js'
import { lineX } from './terrain.js'
import { mix,smooth } from './math.js'

// Stagger the two escorts and close ranks before the slots. Both are flown
// with the normal stick and canopy inputs, including on the final approach.
function corridor(i,d,side) {
  let space=6.8+1.2*Math.sin(d*.004+side)
  const forest=smooth(4100,4380,d)
  space=mix(space,[4.9,3.7,2.55][i],forest)
  if(i===2)for(const f of lines[i].features){
    if(f.kind==='line')continue
    space=mix(space,3.1,smooth(216,54,Math.abs(f.d-d)))
  }
  space=mix(3.1,space,smooth(110,490,d))
  return mix(space,23,smooth(6580,6930,d))
}

export function escort(world,line,suit,side) {
  const path={
    x:(i,d)=>lineX(i,d)+side*corridor(i,d,side),
    y:(i,d)=>routeHeight(i,d)+1.24+.65*Math.sin(.0072*d+side),
    landingX:side*24
  }
  const s=createRun(suit,line)
  const tape=createTape()
  s.x=path.x(line,0)
  tape.push(s)
  function ensure(t) {
    while(s.t<t&&s.phase!=='impact'&&s.phase!=='landed'){
      step(s,follow(s,line,path),world)
      tape.push(s)
    }
  }
  function sample(t){
    // A lead on the left to follow, a right wing on the uphill shoulder.
    // Ease the separation by a few metres over each long turn.
    const lag=side<0?.284+.064*Math.sin(.163*t):-.224+.084*Math.sin(.229*t+.7)
    const time=t+lag*smooth(0,4,t)
    ensure(time+.035)
    return tape.sample(time)
  }
  return {sample,tape,side,state:s}
}

export function squad(world,line,suit){
  const members=[-1,1].map(side=>escort(world,line,suit,side))
  let pair=[],time
  function at(t){
    if(time!==t)pair=members.map(m=>m.sample(t))
    time=t
    return pair
  }
  function formation(s){
    if(s.phase!=='flight'||s.t<5)return 0
    let value=0
    for(const a of at(s.t)){
      if(a.phase!=='flight')continue
      const dx=s.x-a.x,dy=s.y-a.y,dd=s.d-a.d
      const distance=Math.hypot(dx,dy,dd)
      const aligned=smooth(.71,.98,Math.cos(a.heading-s.heading))
      value=Math.max(value,aligned*smooth(51,16,distance)*smooth(1.4,4,distance))
    }
    return value
  }
  return {members,at,formation}
}
