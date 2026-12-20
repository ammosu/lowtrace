import { EXIT, zoneAt, groundAt } from './terrain.js'
import { scorecard,tally,settle } from './score.js'
import { contact } from './contact.js'
import { launch, newPilot, stepFlight, DT } from './flight.js'
import { deploy,stepCanopy,classifyLanding } from './canopy.js'

export function createRun(suit=0,line=0) {
  const s=newPilot(EXIT+1,suit)
  s.score=scorecard(line)
  return s
}

// A valid footfall needs a patch of ground wide enough to stand on.
// Measure the grade across a metre of the actual collision triangles.
function footing(x,d) {
  const across=groundAt(x+.5,d)-groundAt(x-.5,d)
  const along=groundAt(x,d+.5)-groundAt(x,d-.5)
  return Math.hypot(across,along)<.95
}

export function step(s,u,world=null,dt=DT) {
  if(s.phase==='ready') {
    if(!u.launch) return
    launch(s)
  }
  if(s.phase==='flight'&&u.deploy&&s.t>=3)deploy(s)
  if(s.phase==='flight')stepFlight(s,u,dt)
  else if(s.phase==='opening'||s.phase==='canopy')stepCanopy(s,u,dt)
  else return
  const hit=contact(s,world?.grid,dt)
  s.zone=zoneAt(s.d)
  if(s.phase==='flight'&&(!hit||hit==='brush'))tally(s,hit,dt)
  const footfall=s.phase==='canopy'&&s.agl<=1&&(!hit||hit==='ground')
  if(footfall&&footing(s.x,s.d)) {
    s.y+=1-s.agl
    s.agl=1
    s.landing=classifyLanding(s)
    s.phase=s.landing.grade==='hard'?'impact':'landed'
    s.phaseTime=0
  }else if(footfall||(hit&&hit!=='brush')||(s.phase==='opening'&&s.pullHeight<32)){
    s.cause=s.phase==='opening'&&(!hit||hit==='ground'||hit==='water')?'low':footfall?'slope':hit
    s.phase='impact'
    s.phaseTime=0
  }
  if(s.phase==='impact'||s.phase==='landed')settle(s)
}
