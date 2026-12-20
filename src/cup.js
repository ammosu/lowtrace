import { follow } from './autopilot.js'
import { trick } from './flight.js'
import { lines } from './lines.js'
import { clamp,mix,random,smooth,TAU } from './math.js'
import { createRun,step } from './sim.js'
import { BOUNDS } from './terrain.js'

// Extra metres held in reserve from the dome through the last meadow.
// Each rider favours a different surface. A negative move distance means
// a half roll, paired with a second one to return to the belly.
const entries=[
  {name:'Nivra Tev',suit:2,reserve:[2.4,1.6,1.1,1.2,.6,1.4,.6],
    reaction:5,wander:.7,moves:[],pull:5,brakes:.08,flare:3.22},
  {name:'Kes Voro',suit:0,reserve:[.6,2.9,3.8,4.4,2.9,3.6,1.6],
    reaction:8,wander:1.5,moves:[-741,-914,2320,4180],pull:8,brakes:.22,flare:3.46},
  {name:'Jori Pell',suit:1,reserve:[3,2.5,3.8,4.8,5.4,5.4,3.5],
    reaction:10,wander:2.1,moves:[],pull:2,brakes:.39,flare:3.52},
  {name:'Ollo Kye',suit:2,reserve:[9,11,8.5,7.5,5.6,8.5,12.8],
    reaction:13,wander:2.8,moves:[780,1560,3260,4980],pull:14,brakes:-.16,flare:4.08},
  {name:'Auri Venn',suit:1,reserve:[11,18,19,14,20,15,18],
    reaction:16,wander:3.5,moves:[],pull:18,brakes:.53,flare:4.28}
]

function competitor(plan,line,seed,index) {
  const rng=random(Math.imul(seed+13,0x9e3779b1)^Math.imul(index+13,0x17ad3491)^line)
  const jitter=()=>rng()*2-1
  const s=createRun(plan.suit,line)
  const view={phase:'flight'}
  const phase=rng()*TAU
  // Some heats favor the more aggressive rival. Move their chosen
  // clearances, never their score. Both must fly the resulting profile.
  const heat=Math.max(0,Math.sin(seed*2.3999632+line*2.03))
  const extra=heat*(index===0?.55:index===1?-1.35:0)
  const reserve=plan.reserve.map(r=>Math.max(.35,r*(1+.14*jitter())+.48*jitter()+extra))
  const roofs=lines[line].features.filter(f=>['arch','bridge','cable'].includes(f.kind))
  const pull=BOUNDS.at(-1)+plan.pull*(1+.17*jitter())
  const flare=plan.flare+.11*jitter()
  const rider={name:plan.name,s,banks:[0],pull:null,final:null}
  let move=0,wait=0,command

  function steer() {
    if (s.phase==='canopy') {
      const u=follow(s,line)
      u.pitch=plan.brakes
      u.steer=clamp(u.steer+plan.wander*.015*Math.sin(s.phaseTime*.9+phase),-1,1)
      u.flare=s.agl<flare
      return u
    }
    if (s.phase!=='flight' || s.t<6.5) return follow(s,line)
    const {d,zone}=s
    if (d>=pull) return {deploy:true}
    if (d>=BOUNDS.at(-1)) return {}
    if (move<plan.moves.length && d>=Math.abs(plan.moves[move])) {
      trick(s,plan.moves[move]<0,move%2 ? -1 : 1)
      move++
    }
    // The controller sees a displaced target through its positional error.
    // Only ordinary pitch and bank inputs reach the actual simulation.
    if (wait>0) {
      wait--
      return command
    }
    wait=plan.reaction-1
    let rise=reserve[zone]
    if (zone>0) rise=mix(reserve[zone-1],rise,smooth(0,240,d-BOUNDS[zone-1]))
    let lateral=plan.wander*Math.sin(d*.0061+phase)*smooth(6900,6490,d)
    for (const f of roofs) {
      const dx=d-f.d
      const lineUp=smooth(-460,-220,dx)*smooth(260,10,dx)
      rise=mix(rise,Math.min(rise,2.7),lineUp)
      lateral*=1-.85*lineUp
    }
    Object.assign(view,{t:s.t,x:s.x-lateral,y:s.y-rise,d,speed:s.speed,heading:s.heading,angle:s.angle})
    command=follow(view,line)
    command.pitch+=.013*plan.wander*jitter()
    command.steer+=.022*plan.wander*jitter()
    return command
  }

  rider.tick=world=>{
    step(s,steer(),world)
    const c=s.score
    if (rider.banks.length<=c.sector) rider.banks.push(Math.round(c.banked))
    if (rider.pull==null && s.phase==='opening') rider.pull=Math.round(c.total)
    if (s.phase==='landed'||s.phase==='impact') rider.final=c.result
  }
  return rider
}

export function createCup(world,line,seed=1) {
  const pilots=entries.map((plan,i)=>competitor(plan,line,seed,i))
  let done=false
  function next() {
    if (done) return true
    done=true
    for (const pilot of pilots) {
      // The stream's banks contain many more contact surfaces per metre.
      // Shorter slices here keep a heavy batch out of one animation frame.
      const d=pilot.s.d
      const stream=d>4720 && d<6530
      const slot=line===2 && d>2410 && d<3310
      const ticks=stream && line===1 ? 14 : slot || (stream && line===2) ? 31 : 72
      for (let tick=0;tick<ticks && pilot.final==null;tick++) pilot.tick(world)
      if (pilot.final==null) done=false
    }
    return done
  }
  function board(s) {
    const c=s.score
    const final=s.phase==='landed'||s.phase==='impact'
    const open=s.phase==='opening'||s.phase==='canopy'
    const points=Math.round((final ? c.result : open ? c.total : c.banked)??c.banked??0)
    const standings=[{player:true,name:'You',points,out:final&&!c.qualified}]
    for (const pilot of pilots) {
      const earned=final ? pilot.final : open ? pilot.pull : pilot.banks[c.sector??0]
      standings.push({player:false,name:pilot.name,points:earned??pilot.banks.at(-1),out:final&&pilot.final!=null&&!pilot.s.score.qualified})
    }
    standings.sort((a,b)=>a.out-b.out||b.points-a.points)
    standings.forEach((row,index)=>row.rank=index+1)
    return standings
  }
  return {next,board}
}
