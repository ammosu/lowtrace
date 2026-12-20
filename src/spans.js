import {groundAt,lineX} from './terrain.js'
import {mix,random,TAU} from './math.js'

const cedar=0x815838,iron=0x393b3d,zinc=0x908e81,ash=0xab865e
const chalk=0xfff7d5,vermilion=0xff4514
const sides=[-1,1]

function cross(a,b) {
  return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
}
function unit(a,length=1) {
  const scale=length/Math.hypot(...a)
  return a.map(x=>x*scale)
}

// u is the horizontal x displacement along the span. v is the offset
// normal to it, in metres. Positive v faces down the valley.
function span(world,line,d,h,skew,r,x=lineX(line,d)) {
  const y=groundAt(x,d)+h,L=Math.hypot(1,skew)
  const rng=random(75197+d)
  const at=(u,v=0,dy=0)=>[x+u+v*skew/L,y+dy,d-u*skew+v/L]
  const bed=(u,v=0)=>{
    const [a,,b]=at(u,v)
    return groundAt(a,b)-y
  }
  function wire(a,b,r) {
    world.cables.push({a,b,r})
  }
  function solid(kind,v,indices,paint,seed) {
    world.forms.push({kind,v:new Float32Array(v),indices,seed,paint})
  }
  // Each face has its own four corners so the timber keeps a square
  // silhouette under raking light. These are also the contact triangles.
  function beam(a,b,w,h,paint,kind=line===1?'timber':'cable',seed=rng()) {
    const axis=unit(b.map((x,i)=>x-a[i]))
    const W=unit(cross(axis,Math.abs(axis[1])>.95?[1,0,-skew]:[0,1,0]),w*.5)
    const H=unit(cross(W,axis),h*.5)
    const pts=[]
    for(const p of [a,b])for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]])
      pts.push([p[0]+i*W[0]+j*H[0],p[1]+i*W[1]+j*H[1],-p[2]-i*W[2]-j*H[2]])
    const v=[],indices=[]
    function face(a,b,c,d) {
      const k=v.length/3
      v.push(...pts[a],...pts[b],...pts[c],...pts[d])
      indices.push(k,k+1,k+2,k,k+2,k+3)
    }
    face(3,2,1,0)
    face(4,5,6,7)
    for(let i=0;i<4;i++) {
      const j=(i+1)%4
      face(i,j,j+4,i+4)
    }
    solid(kind,v,indices,paint,seed)
  }
  function clear(t) {
    if(Math.abs(t.d-d)>r*Math.abs(skew)+29||Math.abs(t.x-x)>r+23)return true
    const u=(t.x-x-skew*(t.d-d))/(L*L),v=(t.d-d+skew*(t.x-x))/L
    if(Math.abs(u)>r+16||Math.abs(v)>t.r+(Math.abs(u)>r-6?5:2.2))return true
    return Math.abs(u)<r-6&&t.y+t.h<y-.8
  }
  return {at,bed,beam,wire,solid,clear,L,r,rng}
}

function footbridge({at,bed,beam,wire,r,rng,solid}) {
  const floor=u=>(5.45-.9*u/74)*(u/74)**2
  const deck=(u,v,h=0)=>at(u,v,floor(u)+h)
  const main=u=>1.85+6.6*(u/r)**2
  const bays=40,span=2*r/bays
  // Planks are laid across the pair of bearer ropes. Running the long
  // edge up the slope removes the sawtooth steps near the banks.
  const planks=bays*10
  for(let i=0;i<planks;i++){
    const pitch=2*r/planks
    const a=i*pitch-r+.008,b=a+pitch-.016
    beam(deck(a,0,.145),deck(b,0,.145),2.54+rng()*.07,.148,
      rng()<.16?0x8c745e:ash,'plank')
  }
  for(let i=0;i<=bays;i++){
    const u=i*span-r,b=u+span
    beam(deck(u,-1.54,-.019),deck(u,1.54,-.019),.225,.19,cedar)
    for(const side of sides) {
      const v=1.38*side
      wire(deck(u,v,-.04),deck(u,v,main(u)),.049)
      if(i===bays)continue
      wire(deck(u,v,main(u)),deck(b,v,main(b)),.101)
      wire(deck(u,.91*side,-.007),deck(b,.91*side,-.007),.079)
      for(const h of [.73,1.43])wire(deck(u,v,h),deck(b,v,h),h<1?.026:.052)
      wire(deck(u,v,i%2?.19:1.43),deck(b,v,i%2?1.43:.19),.026)
      const mid=(u+b)*.5
      beam(deck(mid,v,.16),deck(mid,v,1.48),.071,.071,cedar)
      beam(deck(u,side*1.31,.177),deck(b,side*1.31,.177),.14,.23,0x66513c)
    }
  }
  // The two portals stand on rock shelves at different elevations.
  // Guy ropes return to a pair of anchor blocks above each bank.
  function pier(u,v,a,b,w,l) {
    const count=Math.ceil((b-a)/.73)
    beam(at(u,v,a),at(u,v,b),w-.07,l-.07,0x403e35)
    for(let i=0;i<count;i++) {
      const lo=mix(a,b,i/count),hi=mix(a,b,(i+1)/count)
      const flare=.27*(1-(i+1)/count)+rng()*.042
      beam(at(u,v,lo+.016),at(u,v,hi-.016),w+flare,l+flare,0x78726a)
    }
  }
  for(const end of sides) {
    const u=end*r,e=u+end*5.5
    const bank=bed(e)
    const ramp=(t,v,h)=>at(mix(u,e,t),v,mix(floor(u),bank,t)+h)
    for(let i=0;i<16;i++) {
      beam(ramp(i/16,0,.145),ramp((i+.96)/16,0,.145),2.63,.15,ash,'plank')
    }
    for(const side of sides) {
      const v=1.52*side
      const low=Math.min(bed(u,v)-1.46,floor(u)-1.8)
      pier(u,v,low,floor(u)-.24,1.84,2.76)
      beam(deck(u,v,-.52),deck(u,v,.15),2.14,3.12,0x818078)
      const ledge=Math.min(bed(e,side)-.75,bank-1.2)
      pier(e,side,ledge,bank+.06,1.04,1.2)
      beam(ramp(0,side,-.13),ramp(1,side,-.13),.29,.43,cedar)
      for(const t of [.5,1])beam(ramp(t,1.26*side,.09),ramp(t,1.26*side,1.52),.131,.131,cedar)
      for(const h of [.79,1.43])beam(ramp(0,1.32*side,h),ramp(1,1.26*side,h),.115,.126,cedar)
      beam(deck(u,v,.12),deck(u,v,8.63),.48,.49,cedar)
      beam(deck(u,v,.14),deck(u,v,.83),.62,.61,iron)
      for(const h of [3.35,6.13,8.07])
        beam(deck(u,v,h),deck(u,v,h+.25),.56,.57,iron)
      for(let i=0;i<4;i++)
        beam(deck(u,v,6.57+i*.34),deck(u,v,6.91+i*.34),.5,.51,i%2?chalk:vermilion)
      beam(deck(u,v,5.31),deck(u,0,6.46),.24,.24,cedar)
      beam(deck(u-span*end,side*1.42,.026),deck(u,v,3.91),.19,.19,cedar)
      const ax=u+end*13,az=side*2.8,ay=bed(ax,az)
      beam(at(ax,az,ay-1.3),at(ax,az,ay+.91),1.18,1.3,0x676357)
      wire(deck(u,side*1.38,main(u)),at(ax,az,ay+.7),.095)
    }
    for(const h of [6.49,8.43])
      beam(deck(u,-2.04,h),deck(u,2.04,h),.51,.43,cedar)
  }
  // Reflective boards on both sides of the railing bracket the opening.
  function chevron(u,v,end,side) {
    const outline=[[.31,-.42],[.036,-.42],[-.34,0],[.036,.42],[.31,.42],[-.069,0]]
    const points=[],indices=[]
    for(const offset of [.049,.073])for(const [du,dh] of outline) {
      const [x,y,d]=deck(u+end*du,v+offset*side,.86+dh)
      points.push(x,y,-d)
    }
    const cap=[0,1,5,1,2,5,5,2,3,5,3,4]
    indices.push(...cap,...[...cap].reverse().map(i=>i+6))
    for(let i=0;i<6;i++){
      const j=(i+1)%6
      indices.push(i,i+6,j+6,i,j+6,j)
    }
    solid('plank',points,indices,chalk,1.85)
  }
  for(const side of sides)for(const end of sides) {
    const u=end*span*3.5,v=1.435*side
    beam(deck(u-1.72,v,.862),deck(u+1.72,v,.862),.105,1.186,vermilion,'plank',1.45)
    for(const h of [.286,1.45])beam(deck(u-1.72,v,h),deck(u+1.72,v,h),.136,.078,iron,'plank')
    for(const offset of [-1.57,1.57])for(const h of [.42,1.32])
      beam(deck(u+offset,v,h),deck(u+offset,v+side*.078,h),.082,.082,zinc,'plank')
    for(const shift of [-.83,0,.83])chevron(u+shift,v,end,side)
  }
}

function highWire({at,bed,beam,wire,L,r,solid}) {
  const sag=u=>3.34*(u/r)**2
  const rope=(u,v)=>at(u,v,sag(u)+(v>0?.81:0))
  const count=32
  for(const v of [-.92,.92])for(let i=0;i<count;i++){
    const a=2*r*i/count-r,b=2*r*(i+1)/count-r
    wire(rope(a,v),rope(b,v),v<0?.081:.068)
  }
  // Alternating daymarks sit on the cables. Even the spherical caps
  // use the shared face representation, including their equatorial band.
  function marker(u,v,radius) {
    const [x,y,d]=rope(u,v)
    const N=14
    const lat=[-1.45,-1.12,-.77,-.48,-.17,.17,.48,.77,1.12,1.45]
    for(const [start,end,paint] of [[0,4,vermilion],[4,5,chalk],[5,9,vermilion]]) {
      const points=[],indices=[]
      for(let j=start;j<=end;j++){
        const R=Math.cos(lat[j])*radius,H=Math.sin(lat[j])*radius
        for(let i=0;i<N;i++){
          const angle=TAU*i/N
          points.push(x+R*Math.cos(angle),y+H,-d-R*Math.sin(angle))
          const a=(j-start)*N+i,b=(j-start)*N+(i+1)%N
          if(j!==end)indices.push(a,b,b+N,a,b+N,a+N)
        }
      }
      const k=(end-start)*N
      for(let i=1;i<N-1;i++) {
        if(!start)indices.push(0,i+1,i)
        if(end===9)indices.push(k,k+i,k+i+1)
      }
      solid('cable',points,indices,paint,1.76)
    }
    for(const side of sides)beam(rope(u+side*radius*.83,v),rope(u+side*radius*1.43,v),.19,.19,iron)
  }
  marker(0,.92,.67)
  for(const side of sides) {
    marker(side*r*.5,.92,.59)
    for(const a of [.25,.75]) {
      const u=side*r*a
      for(let j=-2;j<=2;j++)
        beam(rope(u+(j-.5)*.52,-.92),rope(u+(j+.5)*.52,-.92),.255,.255,
          j%2?chalk:vermilion,'cable',1.8)
    }
  }
  // Flanged sheaves connect each wire to its backstay. The return tangent
  // leaves the rim on the bank side, so it clears the spindle and cheeks.
  function pulley(u,v,top,end) {
    const h=sag(u)+(v>0?.81:0)-.39
    function wheel(v,r,w,paint) {
      const n=14,points=[],indices=[]
      for(const side of sides)for(let j=0;j<n;j++) {
        const a=TAU*j/n
        const [x,y,d]=at(u+r*Math.cos(a)/L,v+side*w/2,h+r*Math.sin(a))
        points.push(x,y,-d)
      }
      for(let i=0;i<n;i++) {
        const j=(i+1)%n
        indices.push(i,i+n,j+n,i,j+n,j)
      }
      for(let i=1;i<n-1;i++)indices.push(0,i,i+1,n,n+i+1,n+i)
      solid('cable',points,indices,paint,1)
    }
    wheel(v,.34,.4,iron)
    for(const side of sides) {
      wheel(v+side*.21,.475,.078,vermilion)
      const z=v+side*.36
      for(const dir of sides)beam(at(u+.44*dir,z,top+.21),at(u,z,h),.175,.195,zinc)
    }
    wheel(v,.125,.96,iron)
    wheel(v,.084,1.02,zinc)
    const ax=u+end*11,az=Math.sign(v)*3.16,ay=bed(ax,az)
    const rise=ay+.59-h,run=L*11
    const angle=Math.atan2(rise,run)+Math.acos(.39/Math.hypot(rise,run))
    const tangent=at(u+.39*end*Math.cos(angle)/L,v,h+.39*Math.sin(angle))
    wire(tangent,at(ax,az,ay+.59),.089)
    beam(at(ax,az,ay-1),at(ax,az,ay+.8),.95,1.23,0x504b42)
  }
  // Timber trestles taper toward the two crossheads. Every leg extends
  // into the actual hillside and the tackle is stayed from behind.
  for(const end of sides) {
    const u=end*r
    const top=sag(u)-1.24
    const roots=sides.flatMap(i=>sides.map(j=>bed(u+i*2.1,j*2.85)))
    const root=(i,j)=>roots[(i>0?2:0)+(j>0?1:0)]+.38
    const base=Math.max(...roots)+.58
    const levels=Math.ceil((top-base)/4.6)
    // Cut the braces to the actual tapered legs, including the uneven
    // section between the foundations and the first horizontal member.
    const shaft=(t,i,j)=>{
      const y=mix(base,top,t)
      const f=(y-root(i,j))/(top-root(i,j))
      return at(u+i*mix(2.1,.52,f),j*mix(2.85,1.36,f),y)
    }
    for(const i of sides)for(const j of sides) {
      const low=root(i,j)-.38
      const foot=at(u+i*2.1,j*2.85,low+.38)
      beam(at(u+i*2.1,j*2.85,low-.84),at(u+i*2.1,j*2.85,low+.58),1.04,1.04,0x66635b)
      beam(foot,shaft(1,i,j),.376,.376,0x795039)
      if(base-low>1.95)beam(foot,shaft(0,-i,j),.154,.154,iron)
      for(let k=0;k<levels;k++){
        const t=k/levels,b=(k+1)/levels
        if(i<0)beam(shaft(t,i,j),shaft(t,-i,j),.16,.218,iron)
        if(j<0)beam(shaft(t,i,j),shaft(t,i,-j),.16,.218,iron)
        beam(shaft(t,i,j),shaft(b,-i,j),.154,.154,0x806d50)
        beam(shaft(t,i,j),shaft(b,i,-j),.154,.154,0x806d50)
      }
    }
    for(const i of sides) {
      beam(at(u+i*.52,-2.2,top),at(u+i*.52,2.2,top),.57,.59,iron)
      beam(at(u-.88,i*1.36,top),at(u+.88,i*1.36,top),.36,.45,iron)
      pulley(u,i*.92,top,end)
    }
  }
}

export function makeSpans(world) {
  const bridge=span(world,1,6170,23,.68,70)
  const cable=span(world,2,5410,17.19,-.09,34)
  footbridge(bridge)
  highWire(cable)
  world.clearSpans=()=>{
    world.trees=world.trees.filter(t=>bridge.clear(t)&&cable.clear(t))
  }
}

// A roofed timber road bridge over the deep cut below the landing meadow.
// Both village lanes finish on the deck. Underneath, two curved laminated
// beams spring from stone abutments and leave the waterway unobstructed.
export function millBridge(world,x,d,skew){
  const radius=32
  const {at,beam,L,rng}=span(world,1,d,-.46-groundAt(x,d),skew,radius,x)
  const site=(u,v,z=0)=>at(u,v,.0305*u+.54*(1-u*u/1024)+z)
  const horizontal=(a,b,w,h,color)=>beam(a,b,w,h,color,'timber')
  const tile=0xa34027,bark=0x553423
  const support=u=>-.74-6.6*(u/26)**2
  for(const side of sides){
    const u=side*27
    const root=site(u,0,-8.47)
    horizontal(root,site(u,0,-.44),6.58,4.75,0x6c675b)
    horizontal(site(u,-3.46,-.7),site(u,3.46,-.7),5.24,.59,0xb4ad99)
    for(let j=0;j<6;j++){
      const z=-1.79-j*.86
      horizontal(site(u,-3.32,z),site(u,3.32,z),4.95,.79,j%2?0x958c7e:0x877d6d)
    }
    const v=2.48*side
    for(let i=0;i<16;i++){
      const a=-26+i*3.25,b=a+3.25
      horizontal(site(a,v,support(a)),site(b,v,support(b)),.52,.78,0x795338)
      if(Math.abs(a)>6)horizontal(site(a,v,support(a)),site(a,v,-.45),.29,.32,cedar)
    }
    for(let i=0;i<16;i++){
      const a=-32+i*4,b=a+4
      horizontal(site(a,v,-.42),site(b,v,-.42),.45,.58,bark)
      horizontal(site(a,v,.53),site(b,v,.53),.18,1.03,cedar)
      horizontal(site(a,v,1.06),site(b,v,1.06),.23,.14,ash)
      horizontal(site(a,v,4.05),site(b,v,4.05),.47,.48,cedar)
      horizontal(site(a,v,i<8?.25:4.03),site(b,v,i<8?4.03:.25),.27,.36,0xb08a62)
      if(i%2===0)horizontal(site(a,v,4.35),site(b,v,4.35),.36,.21,bark)
    }
    for(let i=0;i<17;i++){
      const a=i*4-32
      horizontal(site(a,v,-.32),site(a,v,4.32),.37,.45,bark)
      horizontal(site(a,0,5.63),site(a,3.15*side,4.02),.31,.34,ash)
    }
    for(let i=0;i<66;i++){
      const u=i-32.5
      horizontal(site(u,0,5.84),site(u,3.3*side,4.21),L+.01,.19,rng()<.57?tile:0x913b23)
    }
  }
  for(let i=0;i<16;i++){
    const a=i*4-32
    horizontal(site(a,0,-.17),site(a+4,0,-.17),5.32,.37,0xb38b62)
    horizontal(site(a,0,5.94),site(a+4,0,5.94),.2,.22,tile)
  }
  for(let i=-32;i<=32;i+=4){
    horizontal(site(i,-3.1,-.5),site(i,3.1,-.5),.48,.38,cedar)
    horizontal(site(i,-2.6,4.06),site(i,2.6,4.06),.39,.36,ash)
  }
}

