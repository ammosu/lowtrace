import * as T from 'three'
import { mix,clamp,smooth } from './math.js'
import { Skin,align,sleeve,strap,v3 } from './pilot-surface.js'
import { cloth } from './pilot-fabric.js'
import { glove } from './pilot-kit.js'
import { pilotChute } from './pilot-canopy.js'

const riserStops=[0,.145,.15,.162,.174,.179,.212,1]

// A wide lens normally shows the sides of the suit behind the focal plane.
// Project just these edges into the extreme corners for a perspective lens.
// The actual full-body mesh remains in the shadow pass.
function arm(s,root,skin,f,mat) {
  const hand=glove(f,s,mat)
  root.add(hand)
  const elbow=v3(),forearm=v3(),wrist=v3(),fist=v3(),target=v3(),toggle=v3()
  const upper=sleeve(skin,cloth.sleeve,[[0,.087],[.41,.086],[1,.074],[1.38,.071],
    [1.62,.062],[1.77,.062],[1.84,.054],[1.91,.042],[1.98,.029]],24)
  const wing=skin.panel(30,12,s>0?cloth.right:cloth.left,0xffffff,s<0)
  const welt=skin.panel(8,12,cloth.flat,f.ink)
  const piping=skin.panel(1,12,cloth.flat,f.signal)
  const riser=skin.panel(2,7,cloth.web,'#e7e5e3')
  const brake=strap(skin,.0026,f.signal,cloth.flat)
  const stay=skin.panel(1,3,cloth.flat,'#bcc2c3')
  const tab=skin.panel(1,1,cloth.flat,f.main)
  const handle=skin.panel(1,7,cloth.flat,f.signal)
  const pouch=s>0?pilotChute(mat,f).cap:null
  const cord=s>0?strap(skin,.0028,f.ink,cloth.flat):null
  if(pouch)root.add(pouch)
  return (g,halfWidth,halfHeight,k)=>{
    const {fold,steer,flare,turn,stretch,reach,throwing,flow,stall,beat,dive}=g
    const load=clamp(steer*s*.64+flare)
    const drop=(1-stretch)*(1-fold)+(s>0?reach:0)
    const resting=smooth(.34,1.49,g.land)
    const hold=s<0?smooth(.997,1.62,g.land):0
    const pull=smooth(1.365,1.948,g.land)
    const flutter=stall*.033*beat*s+.007*Math.sin(flow*.52+.58*s)-s*g.push*.078
    const correction=(.011*s*g.shift+.005*g.track*g.breath-.051*s*g.run)*k
    const lateral=mix(halfWidth*.347-.021*turn*s*k,halfWidth*(.247+.018*load),fold)+.14*resting*k
    const height=mix(-halfHeight*(.277+.061*s*turn+.129*drop+.036*flare+.021*dive)
      +flutter+(s>0?.164*throwing:0),halfHeight*(.034-.219*load),fold)
      +correction-.083*g.contact-.113*resting
    const wx=mix(lateral,halfWidth*(.238-.036*pull),hold)
    const wy=mix(height,halfHeight*(-.183-.11*pull)+.007*g.breath,hold)
    const wz=mix(mix(-.38+.056*drop,-.303,fold),-.368,hold)
    wrist.set(s*wx,wy,wz)
    elbow.set(s*(wx+.11*k),-.33*halfHeight,-.046)
    forearm.lerpVectors(wrist,elbow,.5)
    forearm.y+=.012-fold*.037
    fist.set(s*(wx-.037*k),wy+(.026+.096*fold+.072*hold)*k+.36*correction,wz-.096+.058*fold+.043*hold)
    upper(elbow,forearm,wrist,k)
    align(hand,wrist,fist)
    hand.rotateZ(-s*(.108+.92*fold+.67*hold+.13*turn*s+.12*g.twist)+2.5*correction)
    hand.scale.setScalar(k)
    if(pouch){
      // Only the gathered fabric and the first part of the cast are in
      // front of the helmet. Mirror the physical chute at the lens edge.
      pouch.visible=g.q>.277&&g.q<.625
      if(pouch.visible){
        const cast=smooth(.386,.605,g.q)
        const arc=4*cast*(1-cast)
        const size=k*(.113+.176*cast)*smooth(.277,.341,g.q)
        pouch.scale.setScalar(size)
        pouch.position.set(.038,.002,.15).multiplyScalar(k).applyQuaternion(hand.quaternion).add(wrist)
        pouch.position.x+=(.248*cast-.047*arc)*k
        pouch.position.y+=(.224*cast+.125*arc)*k
        pouch.position.z+=.261*cast-.027*arc
        pouch.rotation.set(-.425-.81*cast,.73+.46*cast,11*g.q)
        target.copy(wrist)
        target.x+=.264*k
        target.y-=.282*k
        cord(pouch.position,target)
      }else cord(wrist,wrist)
    }
    const open=smooth(.26,.01,g.gather)
    for(let j=0;j<=12;j++) {
      const v=j/12
      for(let i=0;i<=30;i++) {
        const u=i/30, ripple=Math.sin(18*u-25*v+flow)
        const r=Math.abs(Math.sin(5*Math.PI*u))
        const x=mix(s*elbow.x,wx,u)-halfWidth*(.151+.029*(1-u))*v*open
        const y=mix(elbow.y,wy,u)+open*(-.017-.054*v-.194*v*v*v+.012*r+.002*ripple)
        const z=mix(elbow.z,wz,u)+.029*v*open
        wing(i,j,s*x,y,z)
        if(i===30) {
          for(let l=0;l<=8;l++) {
            const arc=l*Math.PI*.25
            welt(l,j,s*x,y+.0056*Math.cos(arc),z+.0056*Math.sin(arc))
          }
          piping(0,j,s*x,y+.0045,z+.004)
          piping(1,j,s*x,y+.0016,z+.0059)
        }
      }
    }
    // The lines fall out to the sides as the canopy unloads. Keep only
    // the left brake in the shot when the pilot gathers it in again.
    const slack=smooth(.26,.968,g.land)
    target.set(s*halfWidth*(.217+.342*slack),.48-.717*slack,-.282+.129*slack)
    toggle.set(-.033*s,-.019,.092).multiplyScalar(k).applyQuaternion(hand.quaternion).add(wrist)
    toggle.lerp(target,smooth(.611,.357,fold)*(1-hold))
    const span=k*smooth(.311,.474,fold)
    // A keeper and a short tab mark the end of each webbing riser.
    // As the pilot pulls a brake, the fabric twists around the grip.
    for(let i=0;i<=7;i++){
      const u=riserStops[i]
      const x=mix(toggle.x,target.x,u)+.012*s*span*Math.sin(Math.PI*u)
      const y=mix(toggle.y,target.y,u),z=mix(toggle.z,target.z,u)
      const dx=span*(.0105-.0032*load)
      const twist=span*s*(.002+.006*load-.005*u)
      riser(0,i,x-dx,y,z-twist)
      riser(1,i,x,y,z+.0023*span)
      riser(2,i,x+dx,y,z+twist)
      if(i>=2&&i<=5){
        const r=dx*(i===2||i===5?1.17:1.32)
        const lip=span*(i===2||i===5?.0032:.0049)
        stay(0,i-2,x-r,y,z-twist+lip)
        stay(1,i-2,x+r,y,z+twist+lip)
      }
      if(i===5||i===6){
        tab(0,i-5,x-.78*dx,y,z-.78*twist+.0029)
        tab(1,i-5,x+.78*dx,y,z+.78*twist+.0029)
      }
    }
    target.x-=s*.053*span
    toggle.x-=s*.026*span
    brake(fold>.357||hold>0?toggle:target,target)
    for(let i=0;i<=7;i++){
      const theta=i*Math.PI/7
      const x=toggle.x+s*.013*span
      for(let j=0;j<2;j++){
        const r=(.0135+.0041*j)*span
        handle(j,i,x-s*r*Math.cos(theta),toggle.y-1.32*r*Math.sin(theta),toggle.z)
      }
    }
  }
}

export function helmetView(f) {
  const root=new T.Group()
  const material=f.material.clone()
  const skin=new Skin(material)
  const left=arm(-1,root,skin,f,material),right=arm(1,root,skin,f,material)
  root.add(skin.seal(2))
  root.children.forEach(m=>m.castShadow=false)
  function update(g,camera) {
    if(root.parent!==camera)camera.add(root)
    const h=Math.tan(camera.fov*Math.PI/360),w=h*camera.aspect
    const scale=clamp(Math.sqrt(camera.aspect/1.78),.62,1.13)
    left(g,w,h,scale)
    right(g,w,h,scale)
    skin.refresh()
  }
  return {root,update}
}
