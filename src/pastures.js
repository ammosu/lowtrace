import { random, sq, TAU, mix } from './math.js'
import { groundAt, LAND, riverX, waterWidth } from './terrain.js'
import { corridor } from './forms.js'

// Local +X is nose first. In the world d grows towards the valley, hence
// the sign change on local Z. The rendering and contact both use this frame.
export function onPasture(cow,[x,y,z]) {
  const {c,s,size}=cow
  return [cow.x+size*(x*c+z*s),cow.y+size*y,cow.d+size*(x*s-z*c)]
}

function ground(cow,x,z) {
  const [u,,v]=onPasture(cow,[x,0,z])
  return (groundAt(u,v)-cow.y)/cow.size
}

const between=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
const unit=(x,y,z)=>{
  const v=1/Math.hypot(x,y,z)
  return [x*v,y*v,z*v]
}
export function headPoint(cow,t,n,z) {
  const p=between(cow.poll,cow.nose,t)
  return p.map((v,i)=>v+n*cow.brow[i]+z*cow.sideAxis[i])
}

// Share the throat cross sections between the skin, the collar loop
// and the contact segments. The final field tilts each oval forward.
function throat(cow,turn) {
  const {alert,pitch,poll}=cow
  const rings=cow.throat=[]
  function oval(top,bottom,r,t,w) {
    const x=(top[0]+bottom[0])*.5
    const y=(top[1]+bottom[1])*.5+mix(pitch*x,0,t)
    rings.push([[x,y,mix(turn*.12,poll[2],t)],(top[1]-bottom[1])*.5,
      r,t<.41,w,(top[0]-bottom[0])*.5])
  }
  if(alert) {
    oval([.719,1.39],[.719,.725],.262,0,.13)
    oval([.801,1.401],[.814,.849],.22,.37,.39)
    oval([.915,1.422],[.944,1.012],.196,.62,.58)
    oval([1.058,poll[1]+.091],[1.074,poll[1]-.215],.131,1,.81)
  }else{
    oval([.738,1.328],[.677,.665],.27,0,.14)
    oval([.87,1.217],[.727,.639],.232,.24,.34)
    oval([.988,1.062],[.777,.593],.195,.47,.47)
    oval([1.085,.892],[.891,.526],.176,.71,.66)
    oval([1.186,poll[1]+.111],[.99,poll[1]-.134],.131,1,.83)
  }
  const a=rings.at(-3),b=rings.at(-2)
  cow.belt=[[.086,.005],[.119,.019],[.173,.014],[.791,.016],[.85,.02],[.879,.004]]
    .map(([t,r])=>[
      between(a[0],b[0],t),mix(a[1],b[1],t)+r,mix(a[2],b[2],t)+r,
      undefined,mix(a[4],b[4],t),mix(a[5],b[5],t)+r*(alert?-.17:.47)])
  const low=([p,h,,,,shear])=>[p[0]-shear,p[1]-h,p[2]]
  cow.hanger=between(low(cow.belt[2]),low(cow.belt[3]),.5)
}

// A cow stays in one small patch of grass. Give the hips and shoulders a
// little of the grade and seat each hoof independently on the ground.
function pose(cow,rng) {
  const {alert}=cow
  const slope=(ground(cow,.66,0)-ground(cow,-.66,0))/1.32
  cow.pitch=slope*.83
  const turn=(rng()-.5)*(alert?.59:.41)
  const poll=[alert?1.02:1.115,alert?1.375+1.07*cow.pitch:0,turn*.71]
  const nose=[poll[0]+(alert?.398:.259),0,turn*1.41]
  nose[1]=alert?poll[1]-.324:ground(cow,nose[0],nose[2])+.129
  if(!alert)poll[1]=nose[1]+.462
  cow.poll=poll
  cow.nose=nose
  throat(cow,turn)
  const [x,y,z]=cow.face=unit(nose[0]-poll[0],nose[1]-poll[1],nose[2]-poll[2])
  const [u,v]=cow.brow=unit(-y,x,0)
  const axis=cow.sideAxis=[-z*v,z*u,x*v-y*u]
  cow.ears=[-1,1].map(side=>{
    const base=headPoint(cow,.012,.014,side*.118)
    const tip=base.map((v,i)=>v+axis[i]*side*.233+[-.063,.021+.054*side,0][i])
    const root=headPoint(cow,.014,.097,side*.108)
    const mid=[root[0]+.031,root[1]+.076,root[2]+side*.078]
    const end=[mid[0]+.071,mid[1]+.063,mid[2]+side*.037]
    return {base,tip,side,root,mid,end}
  })
  cow.legs=[]
  const step=rng()<.5?1:-1
  for(const front of [false,true])for(const side of [-1,1]){
    const spread=side*(front?.197:.211)
    const x=front?.512:-.614
    const stride=(front?(alert?.063:.104):.051)*side*step+(rng()-.5)*.057
    const foot=x+stride+(front?.016:-.036)
    const base=ground(cow,foot,spread)
    const y=x*cow.pitch
    const thigh=[x,.987+y,spread*.77]
    const knee=[x+(front?-.031:.081)+stride*.32,.667+y,spread]
    const joint=[foot+(front?.006:-.088),.396+.5*(base+y),spread*1.05]
    const ankle=[foot-.031,.151+base,spread]
    const hoof=[foot,.042+base,spread]
    cow.legs.push({front,side,thigh,knee,joint,ankle,hoof})
  }
}

function colliders(cow,out) {
  function segment(a,b,r) {
    out.push({a:onPasture(cow,a),b:onPasture(cow,b),r:r*cow.size,kind:'herd'})
  }
  const {pitch,throat,nose,poll,hanger}=cow
  // Barrel, hips, brisket, neck and face. The short face capsules also
  // cover the few centimetres of motion as the animal chews.
  segment([-.583,1.04-.583*pitch,0],[.38,1.01+.38*pitch,0],.394)
  segment([-.655,.85-.655*pitch,0],[.5,.795+.5*pitch,0],.258)
  segment([.41,1.052+.41*pitch,0],throat[0][0],.296)
  segment([-.63,1.258-.63*pitch,0],[.48,1.255+.48*pitch,0],.183)
  // Support the high and low arcs of a neck that is both tapered and
  // wider dorsoventrally. A single large capsule would catch empty air.
  function edge([p,h,r,,,lean],side) {
    const t=side*(1-r/Math.hypot(h,lean))
    return [p[0]+lean*t,p[1]+h*t,p[2]]
  }
  for(let i=1;i<throat.length;i++)for(const side of [-1,1]){
    const a=throat[i-1],b=throat[i]
    segment(edge(a,side),edge(b,side),(a[2]+b[2])*.5)
  }
  segment(hanger,[hanger[0],hanger[1]-.178,hanger[2]],.064)
  const cheek=poll.map((v,k)=>.48*v+.52*nose[k])
  segment(poll,cheek,.186)
  segment(cheek,nose,.135)
  for(const {base,tip,root,end} of cow.ears) {
    segment(base,tip,.037)
    if(cow.size>.85)segment(root,end,.037)
  }
  // The flexible hair at the end of the swishing tail is cosmetic.
  segment([-.861,1.357-.86*pitch,0],[-.963,.984-.86*pitch,0],.037)
  for(const {thigh,knee,joint,ankle,hoof,front} of cow.legs) {
    segment(thigh,knee,front?.13:.168)
    segment(knee,joint,.078)
    segment(joint,ankle,.057)
    segment(ankle,hoof,.074)
  }
}

export function addHerd(world) {
  const rng=random(15347)
  const herd=world.herd=[],contacts=[]
  const trees=world.trees.filter(t=>t.d>6540 && Math.abs(t.x)<410)
  function clear(x,d) {
    // Keep the entire marked final clear between the flags. The closest
    // pair are on the far side of the ring, clear of the rollout too.
    if(corridor(x,d)<20 || d<LAND.d+19&&Math.abs(x)<47)return false
    if(Math.hypot(x-LAND.x,d-LAND.d)<31.5 || world.roadDistance(x,d)<4)return false
    if(Math.abs(x-riverX(d))<waterWidth(d)+12)return false
    if(world.houses.some(h=>sq(h.x-x)+sq(h.d-d)<sq(17)))return false
    if(world.cables.some(o=>sq(o.a[0]-x)+sq(o.a[2]-d)<sq(7)))return false
    if(world.farm.bales.some(b=>sq(b.x-x)+sq(b.d-d)<sq(5)))return false
    if(world.farm.fences.some(f=>f.some(([a,,b])=>sq(a-x)+sq(b-d)<sq(5))))return false
    if(trees.some(t=>sq(t.x-x)+sq(t.d-d)<sq(t.r+3)))return false
    if(herd.some(t=>sq(t.x-x)+sq(t.d-d)<sq(3.92)))return false
    return Math.hypot(groundAt(x+2,d)-groundAt(x-2,d),groundAt(x,d+2)-groundAt(x,d-2))<1.23
  }
  function place(group,x,d,angle,alert,size,coat) {
    if(!clear(x,d))return false
    const cow={x,d,y:groundAt(x,d),group,angle,size,alert,coat,seed:rng(),
      c:Math.cos(angle),s:Math.sin(angle)}
    pose(cow,rng)
    colliders(cow,contacts)
    herd.push(cow)
    return true
  }
  for(const [x,d,angle,alert,size,coat] of [
    [-25.8,20.2,.21,0,1.06,0],[-37.3,21.7,.49,1,.96,1],
    [-30,34.1,2.13,0,1.01,2],[-44.1,32.7,-.14,0,.98,3],
    [21.4,24.8,3.43,1,1.04,2],[23.1,35.6,2.81,0,.79,3],
    [37.3,30.7,.31,0,1.04,0],[27.1,53.5,3.62,0,1.08,1]
  ])place(0,x,LAND.d+d,angle,!!alert,size,coat)
  const patches=[
    [-64,7248,6,23],[91,7318,5,22],[-85,7116,6,21],
    [157,7115,6,22],[234,7312,8,31],[-180,7498,6,20],
    [-70,6741,5,23],[58,6739,6,24]
  ]
  patches.forEach(([x,d,count,r],k)=>{
    const yaw=rng()*TAU
    let n=0
    for(let trial=0;trial<44&&n<count;trial++) {
      const x0=x+r*(rng()+rng()-1),d0=d+r*(rng()+rng()-1)
      const a=yaw+(rng()-.5)*1.68+(rng()<.25?Math.PI:0)
      if(place(k+1,x0,d0,a,rng()<.27,.88+.21*rng(),Math.floor(4*rng())))n++
    }
  })
  return contacts
}
