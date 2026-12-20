import { groundAt, height, lineX, waterWidth, riverX } from './terrain.js'
import { random, TAU, sq } from './math.js'
import { pillar, vault, splinters, rib } from './outcrops.js'
import { makeSpans } from './spans.js'

// Faces are shared by the contact grid and the rock, ice and building meshes.
// Positions in the vertex buffers follow the rendering convention (x,y,-d).
function surface(kind,v,indices,seed) {
  return {kind,v:new Float32Array(v),indices,seed}
}

function crag(kind,x,y,d,w,h,l,seed,lean=0,angle=0) {
  const rng=random(seed*0x7fffffff)
  const ice=kind==='ice'
  const sides=ice?7:9
  const v=[],indices=[]
  const layers=[-.26,.06,.44,.86,1]
  const phase=rng()*TAU,twist=(rng()-.5)*.45
  const cc=Math.cos(angle),ss=Math.sin(angle)
  const tilt=(rng()-.5)*.17
  for(let j=0;j<layers.length;j++){
    const t=layers[j]
    const scale=[1.23,1.1,.94,.86,.52][j]
    for(let i=0;i<sides;i++){
      const a=TAU*(i+.04*rng())/sides+phase+twist*t
      const r=scale*(.88+.19*rng())
      const u=w*r*Math.cos(a)+lean*t
      const z=l*r*Math.sin(a)+tilt*l*t
      const yOff=t+(rng()-.5)*.104+.076*Math.cos(a)
      const xx=x+cc*u+ss*z,dd=d-ss*u+cc*z
      v.push(xx,j?y+h*yOff:Math.min(y+h*yOff,height(xx,dd)-.41*w),-dd)
      const k=i+j*sides,b=j*sides+(i+1)%sides
      if(j>0)indices.push(k-sides,b-sides,k,b-sides,b,k)
    }
  }
  const last=(layers.length-1)*sides
  for(let i=1;i<sides-1;i++)indices.push(0,i+1,i,last,last+i,last+i+1)
  return surface(kind,v,indices,seed)
}

function prism(kind,x,y,d,w,h,l,angle,seed,roof=false) {
  const c=Math.cos(angle),s=Math.sin(angle)
  const vertices=roof?[[-w,0],[w,0],[0,h]]:[[-w,0],[w,0],[w,h],[-w,h]]
  const v=[],indices=[]
  const n=vertices.length
  for(const z of [-l,l]){
    for(const [u,b] of vertices)v.push(x+u*c+z*s,y+b,-d+u*s-z*c)
  }
  for(let k=1;k<n-1;k++)indices.push(0,k,k+1,n,n+k+1,n+k)
  for(let k=0;k<n;k++){
    const b=(k+1)%n
    indices.push(k,n+k,b,b,n+k,n+b)
  }
  return surface(kind,v,indices,seed)
}

export function corridor(x,d) {
  return Math.min(Math.abs(x-lineX(0,d)),Math.abs(x-lineX(1,d)),Math.abs(x-lineX(2,d)))
}

export function makeForms(world) {
  const {forms}=world
  const rng=random(421712)
  const pair=(i,d,gap,w,h,l,kind='rock',arch=0)=>{
    const x=lineX(i,d)
    const y=groundAt(x,d)
    const turn=Math.atan((lineX(i,d+3)-lineX(i,d-3))/6)
    for(let side of [-1,1]){
      const offset=side*(gap+w)
      const bx=x+offset*Math.cos(turn),bd=d-offset*Math.sin(turn)
      const base=Math.min(groundAt(bx,bd),y)-7
      const tall=y-base+h*(1+.28*rng())
      const lean=-side*w*.32,seed=rng()
      forms.push(pillar(kind,bx,base,bd,w,tall,l,seed,lean,turn,2))
      splinters(forms,kind,bx,base,bd,w,tall,l,seed,lean,turn,17,
        (xx,dd,r)=>corridor(xx,dd)>gap*.65+1.35*r)
      if(arch) {
        const u=side*(gap*.98+w*.43)
        forms.push(pillar(kind,x+u*Math.cos(turn),y-7,d-u*Math.sin(turn),
          w*.65,arch+14,l*.67,rng(),-side*w*.29,turn,1))
      }
    }
    if(arch)forms.push(vault(kind,x,y,d,gap,arch,l,turn,rng()))
  }
  pair(1,1220,25,14,26,19,'ice')
  pair(1,3680,23,15,30,18)
  pair(1,5640,15,11,30,19)
  pair(2,1260,19,14,32,19,'ice')
  pair(2,2030,18,16,28,15,'ice',16)
  pair(2,2730,13,14,60,31)
  pair(2,3040,17,17,43,24,'rock',18)
  pair(2,6080,15,13,48,28)

  // Alternating exposed bedding and hanging lips of ice, with open
  // shoulders between them. Gaps are measured out from the local route.
  const ribs=[
    [0,555,114,1,27,28,11,.38,.46],
    [0,738,87,-1,22,24,9,.83,-.41],
    [0,1005,131,1,15,28,13,.62,-.35],
    [0,1135,78,1,19,23,10,.13,.21],
    [0,1330,142,-1,14,19,16,.31,.1],
    [0,1620,134,-1,18,24,10,.75,-.44],
    [0,1840,106,1,14,28,17,.91,.23],
    [0,1952,89,1,18,29,12,.61,-.35],
    [0,2138,113,-1,17,19,23,.49,.25],
    [1,1025,115,-1,12,29,15,.61,.3],
    [1,1380,133,1,11,17,13,.47,-.15],
    [1,1550,77,-1,13,24,20,.59,.14],
    [1,1775,140,-1,14,23,18,.81,.35],
    [1,2080,96,1,16,29,22,.19,.09],
    [2,900,142,1,13,24,17,.74,.29],
    [2,1460,105,-1,14,24,18,.29,-.23],
    [2,1640,170,1,12,22,21,.51,.22],
    [2,1790,91,-1,12,26,13,.22,.14],
    [2,2190,123,1,14,25,24,.86,-.29],
    [0,2440,144,-1,33,38,41,.19,.33],
    [0,2780,132,1,28,33,36,.73,-.43],
    [0,2930,161,1,26,42,43,.11,.12],
    [0,3130,93,-1,27,39,21,.54,-.3],
    [0,3470,186,-1,25,28,26,.48,-.34],
    [1,2405,160,1,18,42,49,.34,.15],
    [1,2700,135,-1,17,23,38,.39,-.28],
    [1,2925,188,1,16,38,57,.17,.24],
    [1,3300,143,-1,16,30,43,.21,-.16],
    [1,3480,188,1,14,28,31,.42,.17],
    [2,2465,154,1,14,28,43,.49,-.26],
    [2,2810,102,-1,11,23,38,.88,.17],
    [2,2915,117,1,11,26,39,.73,.22],
    [2,3170,93,-1,13,24,47,.64,-.26],
    [2,3410,132,1,17,24,29,.47,-.39]
  ]
  for(const [i,d,...spec] of ribs){
    const kind=d<800||d>2120?'rock':'ice'
    forms.push(rib(kind,u=>lineX(i,u),d,...spec))
  }
  // Teetering rock fins and fractured seracs flank the close passes.
  for(let i=0;i<3;i++)for(let k=0;k<122;k++){
    const d=765+3150*rng()
    const side=rng()>.5?1:-1
    const kind=d<2330?'ice':'rock'
    const tall=kind==='rock'&&d<3400
    const w=3+(tall?23:10)*rng()
    const x=lineX(i,d)+side*((i===0?36:i===1?20:15)+w*1.56+sq(rng())*142)
    if(corridor(x,d)<w*1.53+15)continue
    const l=w*(.6+1.34*rng()),h=w*(tall?1.6+2*rng():.72+rng()*1.37)
    const bed=height(x,d)-h*.23,seed=rng(),lean=w*(rng()-.5)
    const angle=(kind==='ice'?.77:.19)+(seed-.5)*.89
    forms.push(pillar(kind,x,bed,d,w,h,l,seed,lean,angle,1))
    splinters(forms,kind,x,bed,d,w,h,l,seed,lean,angle,7,(xx,dd,r)=>corridor(xx,dd)>(i===0?28:13)+1.65*r)
  }
  for(let k=0;k<1670;k++){
    const d=2870+1720*rng(),w=.54+sq(rng())*5.9
    const x=lineX(k%3,d)+(rng()-.5)*540
    if(corridor(x,d)<w*1.6+(k%3===0?23:12))continue
    forms.push(crag('rock',x,height(x,d),d,w,w*(.62+.84*rng()),w*1.19,rng()))
  }
  // Fallen scree collects in successive fans. Use collidable, broken
  // fragments down to about a hand span. The smaller chips are ground cover.
  const scatter=random(709471)
  for(let line=0;line<3;line++)for(let k=0;k<57;k++){
    const d=2480+1840*scatter()
    const side=scatter()<.5?-1:1
    const offset=6+sq(scatter())*44
    const fall=1.35+scatter()*4.8
    const count=8+Math.floor(14*scatter())
    for(let j=0;j<count;j++){
      const spread=(scatter()+scatter()-1)*19
      const dd=d+spread+scatter()*8
      const x=lineX(line,dd)+side*(offset+spread*.27+scatter()*17-9)
      const edge=corridor(x,dd)
      if(edge<3.4)continue
      const tip=j===0?fall:.18+sq(scatter())*.34*fall
      const w=Math.min(tip,(edge-3.2)*.45)
      const h=w*(.43+.63*scatter())
      const seed=scatter()
      const y=height(x,dd)
      if(Math.abs(height(x+w,dd)-y)>1.4*w)continue
      forms.push(crag('rock',x,y-h*.2,dd,w,h,w*(.81+.62*scatter()),seed,0,.43*seed))
    }
  }
  for(let i=0;i<740;i++){
    const d=4810+rng()*2110
    const w=.34+sq(rng())*2.11
    const x=riverX(d)+(rng()>.5?1:-1)*(waterWidth(d)+rng()*8+w*.56)
    if(corridor(x,d)<w+3.1)continue
    forms.push(crag('rock',x,height(x,d)-w*.12,d,w,w*(.55+.73*rng()),w*1.12,rng()))
  }
  for(let i=0;i<1150;i++){
    const d=4870+rng()*1570
    const w=.26+sq(rng())*.69
    const x=riverX(d)+(rng()>.5?1:-1)*(waterWidth(d)+(rng()-.36)*1.81)
    const base=height(x,d)
    forms.push(crag('rock',x,base-.18,d,w,w*(.41+.42*rng()),w*1.26,rng()))
  }
  makeSpans(world)
}

export function makeChalet(world,x,y,d,w,h,l,angle,seed){
  const walls=prism('plaster',x,y-4,d,w,h+4,l,angle,seed)
  const roof=prism('roof',x,y+h,d,w+.88,2.6,l+.85,angle,seed,true)
  world.forms.push(walls,roof)
  world.houses.push({x,y,d,w,h,l,angle,seed})
}
