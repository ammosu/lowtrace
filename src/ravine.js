import { lineX,height,riverX,waterWidth,waterLevel } from './terrain.js'
import { random,noise,smooth,sq } from './math.js'
import { pillar,rib } from './outcrops.js'

// The creek cuts across beds of harder stone on alternate banks.
// On the intervening shelves there is room for low stands of scrub.
// Distances are along the route, with a signed side and an uphill lip.
const ledges=[
  [4966,-1,64,11,10,.25],[5090,1,82,9,8,-.31],
  [5221,-1,113,11,13,.23],[5312,1,76,8,14,.14],
  [5418,-1,98,9,17,-.16],[5497,1,86,11,14,-.11],
  [5601,-1,119,8,22,.23],[5654,1,96,7,18,.14],
  [5725,-1,72,8,17,-.12],[5807,1,91,10,14,.17],
  [5904,-1,100,10,11,-.19],[5991,-1,55,13,8,.29]
]

export function creekWalls(world) {
  const path=d=>lineX(1,d)
  const rng=random(613259)
  const ribs=[]
  function add(form,side) {
    // A common clearance for all members of the formation. Compress
    // the sharpest projecting lips, keeping the seam under each ledge.
    for(let i=0;i<form.v.length;i+=3){
      const d=-form.v[i+2], x=path(d)
      const space=side*(form.v[i]-x)
      const edge=7.54+1.15*noise(d*.073,side)
      const inset=space-edge
      if(inset<2)form.v[i]=x+side*(edge+2*Math.exp(inset*.5-1))
    }
    world.forms.push(form)
  }
  for(const [d,side,len,gap,high,tilt] of ledges){
    const thick=9+6*rng()
    add(rib('rock',path,d,len,side,gap,thick,high,rng(),tilt),side)
    ribs.push({d,side,len})
    const slope=Math.atan((path(d+5)-path(d-5))*.1)
    for(let j=0;j<18;j++){
      const along=rng()-.5
      const dd=d+along*(len+29)
      const x=path(dd)+side*(gap+sq(rng())*11)
      const w=1.14+sq(rng())*4.28, l=w*(.82+rng()*1.3)
      const tall=(.4+1.26*rng())*w+high*.25
      const bed=height(x,dd)-.26*tall
      add(pillar('rock',x,bed,dd,w,tall,l,rng(),-side*.32*w,slope+.29*(rng()-.5),1),side)
    }
  }

  const occupied=new Set()
  for(const side of [-1,1])for(let j=0;j<1880;j++){
    const d=4760+rng()*1320
    const cover=noise(d*.028,side*59)+.31*noise(d*.081,side)
    if(cover<-.12||rng()>.57+.61*cover)continue
    const rib=ribs.some(b=>b.side===side&&Math.abs(b.d-d)<b.len*.46)
    const offset=rib?16+rng()*9:7.75+13*sq(rng())
    const x=path(d)+side*offset
    const key=Math.floor(x/1.94)+4096*Math.floor(d/1.94)
    if(occupied.has(key))continue
    const y=height(x,d)
    const steep=Math.abs(height(x+side,d)-y)
    if(steep>1.48||Math.abs(height(x,d+1)-y)>1.3)continue
    const type=rng()>.78?rng()>.39?'spruce':'larch':'oak'
    const factor=smooth(1.4,.43,steep)
    const h=(type==='oak'?1.47+3.5*rng():3.21+7.1*rng())*(.68+.32*factor)
    const r=h*(type==='oak'?.36+rng()*.24:.18+.05*rng())
    if(offset<6.8+r||Math.abs(x-riverX(d))<waterWidth(d)+r+1)continue
    occupied.add(key)
    world.trees.push({x,y,d,h,r,type,seed:rng()})
  }

  // Cable-thin side streams wash a few fans of fractured stone down
  // into the current. The small crowns bunch on the sheltered edge.
  for(const side of [-1,1])for(let centre=4830;centre<5990;centre+=9+28*rng()){
    const wide=waterWidth(centre)+rng()*1.5
    const shear=(rng()-.5)*.81
    for(let j=0;j<9;j++){
      const spread=(rng()+rng()-1)*7.5
      const d=centre+spread
      const x=riverX(d)+side*(wide+spread*shear+1.82*(rng()-.5))
      const width=.21+1.12*sq(rng())
      const bed=waterLevel(d)
      const floor=height(x,d)
      if(floor>bed+2.43||Math.abs(x-path(d))<1.65+width)continue
      const foot=Math.min(floor-.25,bed-.31)
      const rise=Math.min(bed+1.72,Math.max(bed,floor)+width*(.19+.61*rng()))-foot
      world.forms.push(pillar('rock',x,foot,d,width,rise,width*1.39,rng(),-.19*side,shear,0))
    }
    if(rng()>.76)continue
    const patch=centre+5+6*rng()
    for(let j=0;j<11;j++){
      const d=patch+(rng()+rng()-1)*14
      const h=1.1+rng()*2.85
      const r=h*(.43+.23*rng())
      const x=path(d)+side*(5.1+r+4.1*sq(rng()))
      const y=height(x,d)
      const k=Math.floor(x/1.94)+4096*Math.floor(d/1.94)
      if(occupied.has(k)||Math.abs(x-riverX(d))<waterWidth(d)+r+.4)continue
      occupied.add(k)
      world.trees.push({x,y,d,h,r,type:'oak',seed:rng()})
    }
  }
}

