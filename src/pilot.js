import * as T from 'three'
import { clamp,mix,smooth } from './math.js'
import { OPEN_TIME } from './flight.js'
import { fabrics } from './pilot-fabric.js'
import { harness,helmet } from './pilot-kit.js'
import { wings } from './pilot-wings.js'
import { canopy } from './pilot-canopy.js'
import { helmetView } from './pilot-helmet-view.js'
import { footing } from './pilot-ground.js'

// The pose only depends on this state, so it works identically when seeking
// through a replay, flying live, or drawing another pilot on the same line.
function pose(s,g) {
  const t=s.t||0,age=s.phaseTime??t
  const {phase}=s
  const ready=phase==='ready'
  const land=phase==='landed'?age:0
  const q=phase==='opening'?age:phase==='canopy'||phase==='landed'?3:0
  const start=ready?0:smooth(0,1.26,t)
  const brace=1-smooth(.045,.39,t)
  // During the wait, take a breath and glance down the line. Carry the
  // pose into the first step so a launch mid-glance never snaps to centre.
  const rest=s.rest||0, idle=rest?smooth(.52,0,t):0
  const check=rest%10.9
  const look=idle*smooth(.48,1.91,check)*smooth(4.23,2.59,check)
  const inhale=idle*(.82*Math.sin(1.65*rest)+.18*Math.sin(3.3*rest))
  const push=smooth(0,.176,t)*smooth(.58,.176,t)
  const upright=1-start+start*smooth(.78,1.62,q)
  const gather=smooth(.744,1.55,q)
  const fold=gather*(1-smooth(.22,1.49,land))
  const touchdown=phase==='landed'?1:phase==='canopy'?smooth(11,1.9,s.agl??20):0
  const tuck=fold*(1-touchdown)
  const roll=s.roll??(s.back?Math.PI:0)
  const back=(.5-.5*Math.cos(roll))*start*(1-upright)
  const twist=Math.sin(roll)*(1-upright)
  const speed=clamp((s.speed||0)/67)
  const dive=clamp(-(s.pitch||0))*(1-upright)
  const stall=s.stall||0
  const flare=clamp((s.flare||0)+.19*Math.max(0,s.pitch||0)*(1-upright)+.74*smooth(.01,.32,land)*fold)
  const release=smooth(.194,1.018,land)
  const steer=(s.steer||0)*(1-release)
  const turn=clamp((s.bank||0)*.63*(1-release)+steer*.37,-1,1)
  const beat=Math.sin(t*39)+.41*Math.sin(t*57)
  const pressure=(s.inflation??start)*(1-.47*stall)*(1-smooth(.33,1.37,q))
  const filling=smooth(.24,.822,t)*smooth(2.95,1.576,t)
  const stretch=(ready?0:smooth(.29,1.71,t))*(1-smooth(.66,1.44,q))
  const reach=smooth(0,.215,q)*smooth(.47,.272,q)
  const throwing=smooth(.255,.47,q)*smooth(.786,.47,q)
  const swing=smooth(1.048,1.427,q)*smooth(1.793,1.427,q)
    -.43*smooth(1.427,1.819,q)*smooth(2.36,1.819,q)
  const track=pressure*stretch*smooth(.212,.014,q)
  const breath=Math.sin(t*1.9)+.26*Math.sin(t*4.13)
  const shift=track*(.63*Math.sin(t*1.36)+.37*Math.cos(t*3.2))
  const shockLoad=smooth(1.18,6.2,s.sink||0)
  const contact=smooth(0,.119,land)*smooth(.48,.119,land)
  const running=smooth(g.duration+.07,.04,land)*(land?clamp(g.runLength/1.22,.36,1):1)
  const run=land>0?Math.sin((land-.042)*4*Math.PI)*running*smooth(0,.142,land):0
  const settle=smooth(1.18,2.29,land)
  Object.assign(g,{
    t,q,land,fold,turn,beat,pressure,stretch,flare,steer,dive,stall,reach,brace,tuck,back,twist,
    gather,track,breath,shift,contact,settle,shockLoad,
    running,touchdown,push,swing,filling,drape:smooth(.846,.03,t),
    inhale,peek:.043*look,dip:.066*look,
    throwing,run,upright,flow:t*31,flutter:.002+.006*speed+.032*stall+.012*(1-pressure)*speed+.018*filling
  })
}

export function createPilot({suit=0,lite=false,ridge}={}) {
  const root=new T.Group(),body=new T.Group()
  const f=fabrics(suit,lite)
  const head=helmet(f,lite,ridge),pack=harness(f,lite)
  body.add(pack.mesh,head)
  const airframe=wings(body,f,lite)
  const rig=canopy(f,lite)
  const ground=footing(lite?null:rig.root)
  root.add(body,rig.root)
  const g={inverse:new T.Quaternion()}
  const depth=new T.Vector3(0,0,1)
  const surfaces=new Set()
  body.traverse(m=>{if(m.material)surfaces.add(m.material)})
  function light(group) {
    if(!ridge)return
    const lit=new Set()
    group.traverse(({material})=>{
      if(!material?.isMeshStandardMaterial||lit.has(material))return
      lit.add(material)
      ridge.apply(material)
      // The reflective visor has a fragment extension of its own.
      if(material===head.children[0]?.material)material.customProgramCacheKey=()=>'visor-light'
    })
  }
  light(root)
  let view=null,hidden=false
  function update(s,cam,camera,shake=1) {
    // Preserve line stretch, bank and posture on the final replay frame
    // even though a hard impact resets the simulation's phase clock.
    if(s.phase==='impact'&&(s.pullTime>0||s.landing)) {
      const time=s.landing?OPEN_TIME:Math.max(0,s.t-s.pullTime)
      s={...s,phase:time<OPEN_TIME?'opening':'canopy',phaseTime:time<OPEN_TIME?time:time-OPEN_TIME}
    }
    ground.prepare(s,g)
    pose(s,g)
    const {q,t,land,turn,stall,beat,flare,upright,dive,run,brace,back,twist,push,reach,throwing,swing,
      breath,track,shift,contact,settle,shockLoad}=g
    const shock=Math.exp(-((q-1.28)**2)*42)
    const trim=.053+.132*(s.alpha??.62)+.149*flare-.033*dive+.026*stall*beat
    const pull=reach+.67*throwing
    // Settle into the harness under canopy. The forward roll on touchdown
    // absorbs sink speed, followed by a weight transfer over the lead foot.
    const lean=.068-.113*g.tuck+.058*Math.abs(run)+(.117+.154*shockLoad)*contact
      +.114*g.running*smooth(.132,.317,land)-.022*settle
    let pitch=mix(trim*(1-2*back),Math.PI*.5-lean,upright)+.116*shock+.278*swing+.124*pull
    pitch+=.008*track*breath
    if(t<1.28){
      // Chest leads the rotation, then the velocity frame catches up.
      // Easing both together here would make the whole fall pivot at once.
      const lead=smooth(0,.48,t)*smooth(1.22,.48,t)
      pitch=mix(1.175,trim,smooth(-.047,1.28,t))-.408*lead+.011*g.inhale
    }
    body.rotation.set(pitch,-.043*turn+.062*brace-.105*push+.038*twist-.058*reach+.042*throwing
      +.084*run+.256*settle+.012*shift,
      -.039*turn+.027*beat*stall+.044*brace-.071*push+.115*reach-.063*throwing+.009*shift,'YXZ')
    const bounce=.5+.5*Math.cos((land-.167)*8*Math.PI)
    body.position.x=-.031*run-.025*settle
    body.position.y=-.019*Math.abs(run)-(.078+.085*shockLoad)*contact
      -(.029+.056*smooth(1.51,2.59,g.runLength))*bounce*smooth(0,.102,land)*g.running
    if(t<.41){
      const crouch=smooth(.0,.074,t)*smooth(.2,.074,t)
      body.position.y+=.005*g.inhale-.135*smooth(.242,.047,t)-.046*crouch+.055*smooth(.095,.21,t)*smooth(.41,.21,t)
    }
    body.position.z=-g.rollout
    ground.support(g,body)
    g.launchTilt=pitch-(s.angle||0)*smooth(.1,1.2,t)
    g.bodyX=body.position.x
    g.bodyY=body.position.y
    // Keep the planted shoes level even if the canopy still carries bank.
    if(g.touchdown)g.inverse.copy(body.quaternion).invert()
    const glance=.027*Math.sin(t*1.5)+.014*Math.sin(t*3)
      +.576*smooth(1.07,1.87,land)-.22*smooth(2.17,2.75,land)
    const yaw=-.28*turn+glance-.092*brace+.077*push-.13*twist-.195*pull-.03*shift+g.peek
    head.rotation.set(
      mix(.112-.117*dive+.316*back-.008*breath,t<1.26?-1.535:-1.737+.131*contact+.069*settle,upright)
        +.033*beat*stall+.328*push-.092*pull-.194*swing-g.dip,
      yaw*(1-upright),-.052*turn-yaw*upright,'ZXY')
    head.position.set(.016*turn+.005*shift,mix(.131+.037*dive-.204*back,-.018,upright),-.737)
    if(!lite)head.children[0].material.userData.clearance.value=s.agl??4
    pack.update?.(q)
    airframe.update(g)
    const first=cam==='helmet'&&!!camera&&!lite
    rig.root.visible=q>0
    if(rig.root.visible) rig.update(g,body,airframe,first)
    // Apply the same levelling to the canopy after building its lines in
    // the shoulders' frame, so a late turn cannot bury a wing on touchdown.
    const level=(s.bank||0)*g.touchdown
    rig.root.rotation.z=level
    if(level){
      body.rotateOnWorldAxis(depth,level)
      body.position.applyAxisAngle(depth,level)
    }
    if(first!==hidden) {
      hidden=first
      // Depth-only shadow draws use the same animated figure in every view.
      surfaces.forEach(m=>{m.colorWrite=m.depthWrite=!first})
    }
    if(first) {
      if(g.peek){
        const follow=smooth(0,.48,shake)
        camera.rotation.y+=g.peek*follow
        camera.rotation.x-=g.dip*follow
      }
      if(!view) {
        view=helmetView(f)
        light(view.root)
        view.root.children.forEach(m=>{m.material.colorWrite=m.material.depthWrite=true})
      }
      view.update(g,camera)
    }
    if(view)view.root.visible=first
  }
  // Resolve a smoke source immediately after posing, before the renderer's
  // scene traversal. Reuse the caller's vector when building a trail.
  function ankle(out,side=1) {
    body.updateWorldMatrix(true,false)
    return out.copy((side<0?airframe.left:airframe.right).ankle).applyMatrix4(body.matrixWorld)
  }
  function dispose() {
    const materials=new Set()
    for(const group of [root,view?.root]) {
      if(!group)continue
      group.removeFromParent()
      group.traverse(m=>{
        m.geometry?.dispose()
        if(m.material) materials.add(m.material)
      })
    }
    materials.forEach(m=>{if(m!==f.material&&m!==f.shell)m.dispose()})
    f.dispose()
  }
  update({phase:'ready'})
  return {root,update,ankle,rollout:ground.rollout,dispose}
}
