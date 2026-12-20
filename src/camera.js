import { Euler, Vector3 } from 'three'
import { mix,smooth,clamp } from './math.js'
import { groundAt } from './terrain.js'
import { riverSurface } from './river-surface.js'

export const CAMS=['chase','helmet','belly','pole']
const position=new Vector3(), forward=new Vector3(), up=new Vector3()
const boom=new Vector3(), sideAxis=new Vector3(), target=new Vector3()
const euler=new Euler(0,0,0,'YXZ')
const sample=new Vector3()

function surface(p) {
  return Math.max(groundAt(p.x,-p.z),riverSurface(p.x,-p.z))
}

// Draw the lens back toward the subject if a steep face cuts the boom.
// Riding straight up the face would send the camera over the crest.
function aboveGround(eye,anchor,room) {
  if(eye.y>=surface(eye)+room)return
  let lo=0,hi=1
  for(let i=0;i<6;i++) {
    const u=.5*(lo+hi)
    sample.lerpVectors(anchor,eye,u)
    if(sample.y>=surface(sample)+room)lo=u
    else hi=u
  }
  eye.lerp(anchor,1-Math.max(.12,lo))
  eye.y=Math.max(eye.y,surface(eye)+room)
}

export function frameCamera(camera,pilot,s,cam,settings,tripod,shot) {
  const air=s.phase==='ready'?0:smooth(.1,1.2,s.t)
  position.set(s.x,s.y,-s.d)
  const yaw=-s.heading
  const onRisers=s.phase==='canopy'||s.phase==='landed'||!!s.landing
  const elapsed=s.phase==='opening'?s.phaseTime:s.phase==='impact'&&s.pullTime>0?s.t-s.pullTime:0
  const open=onRisers?1:smooth(.1,1.65,elapsed)
  const angle=s.angle*air*(1-open)
  const bank=s.bank+s.roll
  euler.set(-angle,yaw,-bank,'YXZ')
  pilot.root.position.copy(position)
  pilot.root.rotation.copy(euler)
  if(s.rest&&s.t<.26){
    const sway=.014*Math.sin(1.56*s.rest)*smooth(.26,0,s.t)
    pilot.root.rotateZ(sway)
    pilot.root.position.x-=sway
  }
  forward.set(0,0,-1).applyEuler(euler)
  up.set(0,1,0).applyEuler(euler)
  // Keep the pilot's root on the exact landing fix. His first running
  // steps are local to the rig, so the camera tracks them separately.
  const steps=pilot.rollout(s)
  position.addScaledVector(forward,steps)
  const prone=air*(1-open)
  const dip=tripod?.dip&&s.t>4&&prone>0&&s.near<8?prone*smooth(8,6,s.near):0
  const viewBank=s.bank*(s.phase==='landed'||s.landing?0:open===1?smooth(1.9,11,s.agl):1)
  const rollFactor=settings.cameraRoll
  const stableUp=amount=>{
    euler.set(-angle,yaw,-viewBank*rollFactor*amount,'YXZ')
    boom.set(0,1,0).applyEuler(euler)
    sideAxis.copy(forward).cross(boom)
    return boom
  }
  let fov=mix(81,86+6*smooth(31,68,s.speed),prone)
  camera.position.copy(position)
  if(cam==='ground'||cam==='tele'){
    const a=shot?.anchor||s
    camera.position.copy(tripod(a,cam,shot?.path,shot?.manual))
    // A locked-off flyby keeps the approach and exit in frame by panning.
    const distance=camera.position.distanceTo(position)
    const eye=position.clone().addScaledVector(forward,.18)
    eye.y+=open*mix(2,.04,s.phase==='landed'?smooth(0,1.24,s.phaseTime):0)
    camera.lookAt(eye)
    const height=cam==='tele'?mix(9.4,17.4,open):mix(4.8,11.6,open)
    fov=cam==='tele'?clamp(2*Math.atan(height/(2*distance))*180/Math.PI,1.5,14):
      clamp(2*Math.atan(height/(2*distance))*180/Math.PI,31,95)
  }else if(cam==='drone'){
    const a=shot?.anchor||s
    // In a continuous orbit the camera can cross the tail. An edited
    // insert starts out to one side, then sweeps through the closest pass.
    const side=Math.sin(a.t*1.57)>0?1:-1
    const manual=!shot||shot.manual
    const orbit=manual?1.48*Math.sin(s.t*.264)-s.heading:side*1.25+(s.t-a.t)*.27-a.heading
    const woods=smooth(4070,4270,s.d)*smooth(6650,6420,s.d)
    const r=mix(9-4.68*woods,16,open)
    camera.position.x+=r*Math.sin(orbit)
    camera.position.z+=r*Math.cos(orbit)
    camera.position.y+=mix(4.6-1.96*woods,7,open)
    target.copy(position).addScaledVector(forward,.36)
    target.y+=open*3.46
    const fraction=tripod.retract(target,camera.position)
    camera.position.lerp(target,1-fraction)
    camera.lookAt(target)
    const coverage=mix(5.8-2.25*woods,13.6,open)
    fov=clamp(2*Math.atan(.5*coverage/camera.position.distanceTo(target))*180/Math.PI,18,102)
  }else if(cam==='rig'){
    const side=sideAxis.copy(forward).cross(up)
    const orbit=-.48-.38*Math.sin(.37*s.rest)
    const r=2.99
    camera.position.addScaledVector(forward,r*Math.sin(orbit)).addScaledVector(up,r*Math.cos(orbit)).addScaledVector(side,.52+.47*Math.sin(s.rest*.27))
    camera.up.copy(forward).multiplyScalar(Math.cos(orbit)).addScaledVector(up,-Math.sin(orbit))
    camera.lookAt(position)
    camera.rotateZ(.38)
    fov=camera.aspect<=1?77:54
  }else if(cam==='outlook'){
    camera.rotation.set(-.245,.22+.13*Math.cos(.18*s.rest),0,'YXZ')
    camera.position.y+=.8*Math.sin(s.rest*.31)
    camera.position.z-=8
    fov=camera.aspect<=1?82:65
  }else if(cam==='hero'){
    const flank=.55+.27*Math.sin(s.t*.38)
    const side=sideAxis.copy(forward).cross(up)
    fov=camera.aspect<=1?95:72
    camera.position.addScaledVector(forward,1.57).addScaledVector(up,.84).addScaledVector(side,flank)
    camera.up.copy(up).lerp(new Vector3(0,1,0),.8)
    camera.lookAt(position.clone().addScaledVector(up,.19).addScaledVector(forward,.16))
    camera.rotateZ(-.19)
  }else if(cam==='helmet'){
    fov=101
    camera.position.addScaledVector(forward,mix(.10,.87,prone)).addScaledVector(up,mix(.75,.16,prone))
    // If the eyes reach a wall while the torso is still metres clear,
    // leave room for the corners of the wide lens as well as its centre.
    if(s.agl<12)aboveGround(camera.position,position,.16+.92*smooth(1.1,3,s.agl))
    // A fractional multiple of a full roll snaps when 2π wraps to zero.
    // With stabilization on, the head follows the bank and damps the spin.
    const spin=rollFactor>.54?s.roll:rollFactor*.64*Math.sin(s.roll)
    camera.rotation.set(-angle+mix(mix(-.33,-.14,open),.03,prone),yaw,-viewBank*rollFactor-spin,'YXZ')
  }else if(cam==='pole'){
    fov=mix(87,91,prone)+2.5*open
    stableUp(.43)
    // A pivot on the front of the boom. Its mild lateral swing exposes
    // the high shoulder and the ground receding beneath the far wing.
    const swing=Math.sin(s.t*.242)+.3*Math.sin(s.t*.45)
    const crop=smooth(1.24,.67,camera.aspect)
    const sweep=prone*(.56*swing-.33*s.bank)*(1-.59*crop)
    const orbit=prone*(.5+.5*Math.sin(s.t*.237-2))
    const reach=1.64-.23*orbit+.09*Math.abs(swing)+.54*crop
    camera.position.addScaledVector(forward,mix(2.035,reach,prone)).addScaledVector(boom,mix(.68,.83+.22*orbit,prone))
      .addScaledVector(sideAxis,sweep)
    camera.up.copy(boom)
    target.copy(position).addScaledVector(sideAxis,sweep*.11+.24*prone*(1-crop))
      .addScaledVector(boom,.22+.139*prone+.29*open-.31*open*(s.phase==='landed'?1:smooth(6.,1.1,s.agl)))
    if(dip)camera.position.y-=tripod.dip(camera.position,forward)*dip
    aboveGround(camera.position,target,.2)
    camera.lookAt(target)
  }else if(cam==='belly'){
    fov=97
    stableUp(.72)
    const wide=smooth(.54,1.43,camera.aspect)
    // Hang under the left arm. The off-axis view separates the boot,
    // ribs and glove in silhouette. Narrow or steady views look closer
    // to straight ahead so the turn remains in frame.
    const pivot=settings.steady?.43:.93+.26*Math.cos(.31*s.t)+.22*s.bank
    const arc=pivot*prone*(.24+.76*wide)
    camera.position.addScaledVector(boom,-.89-.19*prone).addScaledVector(forward,-1.55-.42*open+.59*prone)
      .addScaledVector(sideAxis,-arc)
    const mount=target.copy(camera.position)
    let floor=surface(camera.position)+.237
    // A metre of rock can arrive in a single frame. Raise the camera over
    // several frames on either side of it, including when rewinding.
    if(prone>.9&&s.t>5&&s.agl<16){
      let rise=0
      for(let j=-14;j<=14;j++){
        if(!j)continue
        const dt=.54*j
        sample.copy(camera.position).addScaledVector(forward,dt)
        rise=Math.max(rise,Math.min(1.28,surface(sample)+.237-sample.y)-.151*Math.abs(dt))
      }
      floor=Math.max(floor,camera.position.y+rise*smooth(16,10,s.agl))
    }
    camera.position.y=Math.max(camera.position.y,floor)
    if(dip&&tripod.squeeze)camera.position.lerp(position,dip*tripod.squeeze(camera.position,forward,position))
    // The lens and chest can both be above an ice lip with the middle
    // of the shot still inside it. Clear that ridge on very low passes.
    if(prone>.5&&s.agl<2.8){
      for(let j=1;j<6;j++){
        const f=j/6
        sample.lerpVectors(position,camera.position,f)
        const missing=surface(sample)+.146-sample.y
        if(missing>0)camera.position.y+=Math.min(.35,missing/f)*smooth(2.8,1.9,s.agl)
      }
    }
    // Translate the framing with the boom. Pointing back at a fixed
    // spot causes a sharp nod when skimming the far side of a cornice.
    sample.subVectors(camera.position,mount)
    camera.up.copy(boom)
    camera.lookAt(target.copy(position).addScaledVector(sample,.86*prone).addScaledVector(forward,.73+.14*prone).addScaledVector(boom,-.864+(.171+.198*wide)*prone+.467*open)
      .addScaledVector(sideAxis,-.28*arc))
  }else{
    const depth=Math.max(2.48,2.77+.13*s.flare-.92*Math.sin(angle))
    camera.position.addScaledVector(forward,-mix(mix(2.48,depth,air),10.8,open))
    camera.position.y+=mix(.82,.99,air)+1.81*open
    camera.position.y=Math.max(camera.position.y,surface(camera.position)+.35)
    camera.rotation.set(-mix(mix(.134,angle+.032+.028*s.flare,air),.057,open),yaw,-viewBank*.36*settings.cameraRoll,'YXZ')
    if(cam==='chase'&&dip)camera.position.y-=tripod.dip(camera.position,forward)*dip
    if(cam==='chase'&&s.t<5) {
      // Ease off the left shoulder during the step. As the line goes
      // vertical, rise over the back to keep the filling wing in view.
      const side=-.716*smooth(.985,.019,s.t)
      const above=.77*smooth(.55,1.42,s.t)*smooth(5,3.07,s.t)
      camera.position.addScaledVector(up,above)
      camera.position.y-=.94*above
      camera.position.x+=Math.cos(yaw)*side
      camera.position.z-=Math.sin(yaw)*side
      if(s.t<1.18){
        const gap=Math.hypot(camera.position.x-s.x,camera.position.z+s.d)
        const tilt=Math.atan2(camera.position.y-s.y,gap)-mix(.112,.221,smooth(.22,.935,s.t))
        camera.rotation.x=mix(-tilt,camera.rotation.x,smooth(.72,1.18,s.t))
        camera.rotation.y+=Math.asin(side/gap)
      }
    }
  }
  camera.up.set(0,1,0)
  const detached=cam==='ground'||cam==='tele'||cam==='drone'
  if(detached&&camera.aspect<1)fov=Math.min(113,2*Math.atan(Math.tan(fov*Math.PI/360)/camera.aspect)*180/Math.PI)
  if(!detached&&camera.aspect<.95)fov=Math.min(115,Math.max(fov,2*Math.atan((.63+.1*open)/camera.aspect)*180/Math.PI))
  if(settings.shake>0&&!detached&&cam!=='hero'){
    // Small independent angular motions. The speed vibration stays below
    // a pixel in chase view. A brush or opening shock has a short kick.
    const t=s.t
    const pulse=settings.shake*(cam==='helmet'?1:cam==='chase'?.54:.83)
    const hit=s.shake||0
    const buffet=pulse*(.0019*prone*smooth(30,72,s.speed)+.048*s.stall+.085*hit)
    camera.rotateX(buffet*(.66*Math.sin(t*56.2)+.34*Math.sin(t*75.83))-.12*pulse*hit)
    camera.rotateY(buffet*(.36*Math.sin(t*42.6)+.22*Math.sin(t*69.73)))
    camera.rotateZ(buffet*rollFactor*(.33*Math.sin(t*37)+.21*Math.cos(t*64)))
  }
  // Leave the same vertical room for boots and risers at the most
  // curved end of the lens slider, including ultrawide aspect ratios.
  if((cam==='chase'||cam==='pole')&&settings.distortion>.52){
    const a=camera.aspect**2,crop=.34*a/(1+a)
    const scale=(1-crop*.52)/(1-crop*settings.distortion)
    fov=360/Math.PI*Math.atan(Math.tan(fov*Math.PI/360)*scale)
  }
  camera.fov=fov
  camera.updateProjectionMatrix()
  if(cam==='chase'&&s.t<.86){
    const room=.23+.136*smooth(.74,1.29,camera.aspect)+.059*smooth(1.81,2.12,camera.aspect)
    camera.projectionMatrix.elements[9]=-room*smooth(.86,.07,s.t)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }
  if(cam==='rig'||cam==='outlook'){
    camera.projectionMatrix.elements[8]=camera.aspect<=1?0:cam==='outlook'?-.25:-.385
    camera.projectionMatrix.elements[9]=camera.aspect<=1?-.525:.0
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }
  if(cam==='hero'){
    camera.projectionMatrix.elements[8]=camera.aspect<=1?-.105*smooth(.77,.59,camera.aspect):-.321
    camera.projectionMatrix.elements[9]=camera.aspect<=1?-.31:.0
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }
  pilot.update(s,cam,camera,settings.shake)
}
