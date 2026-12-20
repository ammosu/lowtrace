import * as T from 'three'
import { random, clamp } from './math.js'
import { groundAt } from './terrain.js'
import { chaletAtlas, wide, margin, BLANK, FRONT, HAY, AIR, GLASS, SLATE, TILE,
  ZINC, SHAKE, GABLE, STONE, LOGS, WHITE, SOOT, LIGHT, BOARD } from './chalets-atlas.js'
import { chimneySmoke } from './chalets-smoke.js'

const white=0xffffff
const tint=new T.Color()

// Local +Z points out of the wall currently being worked on. The body, gable
// triangles and roof planes have the exact dimensions of the contact prisms.
class Batch {
  constructor(){
    this.p=[]
    this.uv=[]
    this.c=[]
    this.indices=[]
  }
  frame(house,face=0){
    this.origin=house
    const a=house.angle-face*Math.PI/2
    this.cs=Math.cos(a)
    this.sn=Math.sin(a)
  }
  ground(x,z){
    const h=this.origin
    return groundAt(h.x+x*this.cs-z*this.sn,h.d-x*this.sn-z*this.cs)-h.y
  }
  corner([x,y,z],tile,u,v){
    const h=this.origin
    this.p.push(h.x+x*this.cs-z*this.sn,h.y+y,-h.d+x*this.sn+z*this.cs)
    this.c.push(tint.r,tint.g,tint.b)
    const k=wide(tile)?2:1
    this.uv.push((tile%8+k*(margin+u*(1-margin*2)))/8,
      (Math.floor(tile/8)+margin+v*(1-margin*2))/8)
  }
  quad(a,b,c,d,color,tile=WHITE,u0=0,v0=0,u1=1,v1=1){
    const i=this.p.length/3
    tint.set(color)
    if(tile===WHITE)u0=v0=u1=v1=.5
    this.corner(a,tile,u0,v1)
    this.corner(b,tile,u1,v1)
    this.corner(c,tile,d?u1:.5,v0)
    this.indices.push(i,i+1,i+2)
    if(d){
      this.corner(d,tile,u0,v0)
      this.indices.push(i,i+2,i+3)
    }
  }
  panel(a,b,y,h,z,color,tile,u0,v0,u1,v1){
    this.quad([a,y,z],[b,y,z],[b,h,z],[a,h,z],color,tile,u0,v0,u1,v1)
  }
  block(a,b,y,h,back,front,color,tile=WHITE,buried=false){
    this.panel(a,b,y,h,front,color,tile)
    if(!buried)this.panel(b,a,y,h,back,color,tile)
    this.quad([b,y,front],[b,y,back],[b,h,back],[b,h,front],color,tile)
    this.quad([a,y,back],[a,y,front],[a,h,front],[a,h,back],color,tile)
    this.quad([a,h,front],[b,h,front],[b,h,back],[a,h,back],color)
    this.quad([a,y,back],[b,y,back],[b,y,front],[a,y,front],color)
  }
  geometry(){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    geo.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    return geo
  }
}

function baysAcross(house,face){
  return face%2?Math.round(house.l*.74):house.w>5.24?5:3
}

// Put the porch where the drive reaches the building. On uneven ground,
// favour the bay where the threshold can sit one step above the meadow.
function entrance(house,roadDistance){
  const {angle,x:cx,d,y,w,l}=house
  let pick,best=Infinity
  for(let face=0;face<4;face++){
    const dir=angle-face*Math.PI/2
    const c=Math.cos(dir),s=Math.sin(dir)
    const n=baysAcross(house,face)
    const span=face%2?l:w,z=(face%2?w:l)+.46
    for(let bay=0;bay<n;bay++){
      const x=span*((2*bay+1)/n-1)
      const px=cx+c*x-s*z,pd=d-s*x-c*z
      const drive=roadDistance?Math.min(8,roadDistance(px,pd)):8
      const base=drive+.31*(face%2)+.26*Math.abs(x)
      if(base>best)continue
      const grade=groundAt(px,pd)-y
      const cost=base+1.68*Math.abs(grade)+Math.max(0,grade-.57)*3
      if(cost<best){
        best=cost
        pick={face,bay,floor:clamp(grade+.18,-.62,.73)}
      }
    }
  }
  return pick
}

function design(house,roadDistance){
  const {w,h,l,seed}=house
  const r=random(seed*0x7fffffff)
  const pick=a=>a[Math.floor(r()*a.length)]
  const barn=r()<.19
  const base=barn?pick([3,5]):pick([0,0,1,1,2,3])
  const loft=barn?5:pick([base,2,2,3,4,4])
  const wood=pick([0x5d3826,0x3e251d,0x704729,0x4d3127])
  const trim=pick([0x99643d,0x916140,0x613d29,0x794b32])
  const roof=barn?pick([SHAKE,ZINC,SLATE]):pick([SLATE,SLATE,SLATE,TILE,TILE,SHAKE,ZINC])
  const roofColor=pick([0xf8edeb,0xedede7,0xb5b7b9,0xd3c8b6,0xffffff])
  const wallColor=pick([0xfbf8f4,0xffebd2,0xffffff,0xe6e4db,0xe8d5b4])
  const porch=entrance(house,roadDistance)
  const floor=porch.floor
  const high=!barn&&h-floor>4.82
  const beam=high?(floor+h)*.5:Math.min(h-.22,floor+(barn?3.66:3.12))
  const walls=[]
  for(let face=0;face<4;face++){
    const end=face%2===0,span=end?w:l,z=end?l:w
    const front=face===porch.face
    const width=baysAcross(house,face)
    const gallery=high&&(front?r()<.83:end?r()<.37:r()<.17)
    const bays=[]
    for(let i=0;i<width;i++){
      const a=span*(2*i/width-1),b=span*(2*(i+1)/width-1)
      const door=front&&i===porch.bay
      const lower=door?(barn?HAY:FRONT):
        barn?pick([BLANK,BLANK,BLANK,3,AIR]):pick([BLANK,1,1,2,3])
      const upper=gallery&&i===Math.floor(width/2)?GLASS:pick([1,1,2,3,3])
      bays.push({a,b,lower,upper})
    }
    walls.push({face,span,z,gallery,bays})
  }
  const chimney=barn?null:{
    x:w*(.12+.36*r())*(r()>.5?1:-1),
    z:l*(.25+.48*r())*(r()>.5?1:-1),
    color:pick([0xf9f3de,0x976850,0xc4afa1])
  }
  const skylights=!barn&&r()<.46
  const gableColor=pick([0xa59687,wallColor,0xffeadb,0xb5aba2,0xe2d6bc])
  const mullions=r()<.63
  const rails=r()<.48
  const blossoms=pick([0xc94428,0xf5d494,0xea8159,0x9f1a31])
  return {house,barn,base,loft,wood,trim,roof,roofColor,wallColor,floor,beam,
    high,walls,chimney,skylights,gableColor,mullions,rails,blossoms}
}

function shell(m,s){
  const {house,base,loft,wallColor,beam,floor,high,wood,walls,roof,roofColor,chimney}=s
  const {w,h,l}=house
  const W=w+.88,L=l+.85,H=h+2.6
  for(const {face,span,z,gallery,bays} of walls){
    m.frame(house,face)
    m.panel(-span,span,-4,floor,z,0xc6bdb1,STONE)
    for(const {a,b,lower,upper} of bays){
      m.panel(a,b,floor,beam,z,wallColor,base*8+lower)
      if(high)m.panel(a,b,beam,h,z,wallColor,loft*8+upper)
    }
    if(!high)m.panel(-span,span,beam,h,z,0xcfb398,BOARD)
    if(gallery){
      m.block(-span,span,beam-.16,beam,z,z+.94,wood,WHITE,true)
      m.block(-span,span,beam+.86,beam+.955,z+.81,z+.94,wood)
      m.block(-span,span,beam+.09,beam+.18,z+.82,z+.923,s.trim)
      m.panel(-span,span,beam+.198,beam+.837,z+.848,wood)
      for(const side of [-1,1]){
        const x=side*(span-.084)
        m.block(x-.068,x+.068,beam,beam+.86,z+.81,z+.94,wood)
        m.block(x-.064,x+.064,beam+.86,beam+.95,z,z+.81,wood,WHITE,true)
      }
    }
    if(face%2===0){
      m.quad([-W,h,L],[W,h,L],[0,H,L],null,s.gableColor,GABLE)
      m.quad([W,h,L],[W,h,-L],[0,H,-L],[0,H,L],roofColor,roof)
      m.panel(-W,W,h-.14,h,L,wood)
      roofDetails(m,s,face)
    }else m.panel(-L,L,h-.14,h,W,wood)
  }
  m.frame(house)
  m.quad([-W,h,-L],[W,h,-L],[W,h,L],[-W,h,L],0x301d14)
  m.block(-.095,.095,H-.07,H+.08,-L-.05,L+.05,s.roof===TILE?0x8e4d36:0x544c48)
  if(chimney){
    const {x,z,color}=chimney
    const top=H-2.6*Math.abs(x)/W+.88
    m.block(x-.31,x+.31,top-1.16,top,z-.37,z+.37,color,SOOT)
    m.block(x-.4,x+.4,top,top+.1,z-.46,z+.46,0x4e413a)
    m.block(x-.215,x+.215,top+.07,top+.115,z-.29,z+.29,0x201a18)
  }
}

function trimHouse(m,s){
  const {house,wood,walls,beam,floor,high}=s
  const {h}=house
  const r=random(house.seed*0x6ffffff)
  for(const wall of walls){
    const {face,span,z,bays,gallery}=wall
    m.frame(house,face)
    if(!gallery)m.block(-span-.05,span+.05,beam-.08,beam+.09,z,z+.11,wood,WHITE,true)
    else balcony(m,s,wall,r)
    for(const side of [-1,1]){
      const x=side*(span-.08)
      m.block(x-.102,x+.102,floor,h,z,z+.08,wood,WHITE,true)
    }
    let logs=false
    for(const {a,b,lower,upper} of bays){
      if(!logs&&lower===BLANK&&r()<.66){
        stack(m,s,a,b,z,r)
        logs=true
      }
      dressBay(m,s,a,b,z,floor,beam,lower,s.base,r)
      if(high)dressBay(m,s,a,b,z,beam,h,upper,s.loft,r)
    }
    if(!(face%2))gable(m,s)
    else gutter(m,s)
  }
}

function dressBay(m,s,a,b,z,y,h,kind,row,r){
  if(kind===BLANK||kind===AIR)return
  const {wood,trim}=s
  const door=kind===FRONT||kind===HAY||kind===GLASS
  const w=b-a,H=h-y
  const span=kind===HAY?.45:.237
  const mid=(a+b)*.5
  const bottom=door?y:y+H*.35,top=h-H*(kind===HAY?.12:.153)
  const left=mid-w*span,right=mid+w*span
  m.block(left,right,bottom-.05,bottom+.025,z,z+.18,trim,WHITE,true)
  m.block(left,right,top-.04,top+.045,z,z+.135,wood,WHITE,true)
  if(door)for(const x of [left,right]){
    m.block(x-.046,x+.046,bottom,top,z,z+.12,wood,WHITE,true)
  }
  if(kind===FRONT||kind===HAY){
    m.block(left-.21,right+.21,y-1.5,y-.025,z,z+.47,0x8a8173,WHITE,true)
    m.block(left-.23,right+.23,y-1.5,y-.21,z+.47,z+.78,0x6a665d,WHITE,true)
  }else if(kind!==GLASS&&r()<.13){
    planter(m,s,mid,bottom-.1,z+.18,w*.34,r)
  }
  if(kind===1||kind===2)for(const u of [26,183]){
    const x0=a+w*u/256,x1=a+w*(u+47)/256
    const y0=y+H*94/256,y1=y+H*211/256
    m.panel(x0,x1,y0,y1,z+.076,s.wallColor,row*8+kind,u/256,45/256,(u+47)/256,162/256)
    m.quad([x0,y1,z+.076],[x1,y1,z+.076],[x1,y1,z],[x0,y1,z],wood)
    m.quad([x1,y0,z+.076],[x1,y0,z],[x1,y1,z],[x1,y1,z+.076],wood)
    m.quad([x0,y0,z],[x0,y0,z+.076],[x0,y1,z+.076],[x0,y1,z],wood)
  }
}

// Baluster spacing and brackets follow the dimensions of each gallery.
function balcony(m,s,wall,r){
  const {beam:y,wood,trim}=s
  const {span:w,z,bays}=wall
  const slats=Math.floor(2*w/(s.rails?.18:.225))
  m.block(-w,w,y+.939,y+.986,z+.788,z+.96,trim)
  for(let i=1;i<slats;i++){
    const x=w*(2*i/slats-1)
    const half=s.rails?.055:.074
    m.block(x-half,x+half,y+.14,y+.865,z+.835,z+.918,trim)
  }
  for(const sign of [-1,1]){
    const x=sign*(w-.084)
    for(let j=1;j<=3;j++){
      const d=z+j*.2
      m.block(x-.047,x+.047,y,y+.86,d-.056,d+.056,trim)
    }
  }
  for(let i=0;i<=bays.length;i++){
    const x=(w-.26)*(2*i/bays.length-1)
    // Sawn diagonal console to the underside of the deck.
    const a=x-.076,b=x+.076
    m.quad([a,y-.92,z],[b,y-.92,z],[b,y-.16,z+.79],[a,y-.16,z+.79],wood)
    m.quad([b,y-.92,z],[b,y-.73,z],[b,y-.16,z+.61],[b,y-.16,z+.79],trim)
    m.quad([a,y-.73,z],[a,y-.92,z],[a,y-.16,z+.79],[a,y-.16,z+.61],trim)
    m.block(a,b,y-.29,y-.16,z,z+.904,wood,WHITE,true)
    if(i<bays.length&&r()<.64)planter(m,s,(bays[i].a+bays[i].b)*.5,y+.85,z+.987,1.24,r)
  }
}

function planter(m,s,x,y,z,w,r){
  const left=x-w/2
  m.block(left,left+w,y-.091,y+.073,z-.201,z,0x8c4328)
  m.block(left-.024,left+w+.024,y+.067,y+.11,z-.21,z+.021,0xa96443)
  for(let i=0;i<16;i++){
    const u=left+w*(i+.5)/16
    const b=y+.09+r()*.035,h=b+.095+r()*.13
    const d=z-r()*.15
    const green=r()>.5?0x6b8a37:0x526630
    m.quad([u-.077,b,d],[u+.066,b,d],[u+.13,h,d-.04],[u-.125,h-.05,d-.075],green)
    if(r()>.24)m.quad([u-.05,h-.067,d],[u+.073,h-.084,d],[u+.046,h+.009,d-.051],
      [u-.039,h+.01,d-.047],s.blossoms)
  }
}

function stack(m,s,a,b,z,r){
  const x0=a+.18,x1=b-.18
  const left=m.ground(x0,z+.47),right=m.ground(x1,z+.47)
  const bottom=Math.min(left,right)-.17,y=Math.max(left,right)+1.04+r()*.52
  if(Math.abs(left-right)>.61||y>s.beam-.23)return
  m.block(x0,x1,bottom,y,z,z+.51,0x482b1b,WHITE,true)
  m.panel(x0,x1,bottom,y,z+.542,0xe2d3c1,LOGS)
  for(const x of [x0,x1]){
    m.block(x-.052,x+.052,bottom,y,z,z+.58,s.wood,WHITE,true)
  }
  m.block(x0-.14,x1+.14,y,y+.075,z,z+.674,s.trim,WHITE,true)
}

function gable(m,s){
  const {house,wood,trim,mullions}=s
  const {w,h,l}=house
  const W=w+.88,L=l+.85,H=h+2.6
  m.block(-W,W,h-.19,h+.01,L-.188,L+.037,wood)
  for(const side of [-1,1]){
    const a=side<0?-W:0,b=side<0?0:W
    const y1=a===0?H:h,y2=b===0?H:h
    m.quad([a,y1-.18,L+.07],[b,y2-.18,L+.07],[b,y2+.026,L+.07],[a,y1+.026,L+.07],wood)
    m.quad([a,y1+.026,L+.07],[b,y2+.026,L+.07],[b,y2+.026,L-.075],[a,y1+.026,L-.075],trim)
    if(mullions)for(const p of [.17,.62]){
      const x=side*W*p
      m.block(x-.083,x+.083,h,H-p*2.6-.12,L,L+.063,trim,WHITE,true)
    }
  }
  for(let i=-2;i<=2;i++){
    const x=w*i*.42
    m.block(x-.108,x+.108,h-.26,h,l,L+.089,wood,WHITE,true)
  }
  if(mullions)m.block(-.78,.78,h+.663,h+.75,L,L+.16,wood,WHITE,true)
}

// Skylights face away from the flue. These details hold a few pixels from
// surprisingly far off, so they stay in the permanent batch for replay shots.
function roofDetails(m,s,face){
  const {house,wood}=s
  const {w,h,l}=house
  const W=w+.88,L=l+.85,H=h+2.6
  const y=x=>H-x*2.6/W
  function raised(a,b,z0,z1,lift,tile,color){
    const A=y(a),B=y(b)
    m.quad([b,B+lift,z1],[b,B+lift,z0],[a,A+lift,z0],[a,A+lift,z1],color,tile)
    m.quad([a,A,z1],[b,B,z1],[b,B+lift,z1],[a,A+lift,z1],wood)
    m.quad([b,B,z0],[a,A,z0],[a,A+lift,z0],[b,B+lift,z0],wood)
    m.quad([b,B,z1],[b,B,z0],[b,B+lift,z0],[b,B+lift,z1],wood)
    m.quad([a,A,z0],[a,A,z1],[a,A+lift,z1],[a,A+lift,z0],wood)
  }
  if(s.skylights&&(s.chimney.x<0)===(face===0)){
    for(const sign of [-1,1]){
      const z=sign*l*.413
      raised(W*.28,W*.28+1.58,z-.71,z+.71,.123,LIGHT,white)
    }
  }
  if(s.rails)raised(W-.86,W-.79,-L+.36,L-.36,.116,WHITE,0x493932)
}

function gutter(m,s){
  const {h,w,l}=s.house
  const d=w+.88
  const metal=0x554f48
  m.block(-l-.88,l+.88,h-.089,h+.014,d,d+.083,metal)
  for(const sign of [-1,1]){
    const x=sign*(l-.186)
    m.block(x-.06,x+.06,h-.194,h-.08,w,d+.072,metal,WHITE,true)
    m.block(x-.056,x+.056,s.floor-.46,h-.15,w+.076,w+.172,metal)
    for(const y of [s.beam,s.floor+.35])m.block(x-.069,x+.069,y-.04,y+.04,w,w+.188,0x8b7762,WHITE,true)
  }
}

function material(ridge){
  const mat=new T.MeshLambertMaterial({map:chaletAtlas(),vertexColors:true})
  mat.shadowSide=T.DoubleSide
  mat.onBeforeCompile=shader=>{
    shader.uniforms.season=ridge?.uniforms.season??{value:0}
    shader.fragmentShader='uniform float season;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        if (season>3.5 && vMapUv.y>.75 && vMapUv.y<.875) {
          float edge=smoothstep(.75,.774,vMapUv.y);
          float crust=.68+.22*edge+.15*diffuseColor.g;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.83,.905,.985),crust);
        } else if (season>3.5 && vMapUv.y>.875 && vMapUv.x>.5 && vMapUv.x<.625) {
          float ledge=smoothstep(.81,.98,(vec4(normal,0.)*viewMatrix).y);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.806,.84),ledge);
        }
        // The reflective panes and lit bays come from the same atlas layout.
        // Only their contribution fades; the painted frames survive at distance.
        if (vMapUv.y<.75) {
          vec2 bay=vMapUv*8.;
          float kind=floor(bay.x);
          vec2 xy=fract(bay);
          bool glass=(kind>=1. && kind<=4.) || kind==7.;
          if (glass && xy.x>.34 && xy.x<.66 && xy.y>.225 && xy.y<.58) {
            float mask=1.-smoothstep(70.,164.,length(vViewPosition));
            float crossBar=abs(xy.x-.5)<.011 || abs(xy.y-.373)<.009 ? .075 : 1.;
            float grazing=1.-max(0.,dot(normalize(vViewPosition),normal));
            vec3 glow=vec3(.065,.096,.16)*grazing*grazing;
            if ((kind==2. || kind==7.) && season>0.) {
              float bulb=1.-smoothstep(.01,.33,length((xy-vec2(.469,.363))*vec2(1.38,1.)));
              glow+=vec3(.39,.156,.037)*(.1+.7*bulb+diffuseColor.r*.25)*(season==4. ? .38 : 1.);
            }
            totalEmissiveRadiance+=glow*mask*crossBar;
          }
        }
      `)
  }
  ridge?.apply(mat)
  mat.customProgramCacheKey=()=>'settlement'
  return mat
}

// Deterministic geometry can be checked against the contact grid in Node
// without constructing the painted atlas or a renderer.
export function makeChaletShell(world){
  const all=new Batch()
  const designs=world.houses.map(h=>design(h,world.roadDistance))
  for(const s of designs)shell(all,s)
  return {designs,geometry:all.geometry()}
}

export function createChalets(scene,world,ridge){
  const mat=material(ridge)
  function add(geometry){
    const m=new T.Mesh(geometry,mat)
    m.castShadow=m.receiveShadow=true
    m.matrixAutoUpdate=false
    scene.add(m)
    return m
  }
  const {designs,geometry}=makeChaletShell(world)
  const village=add(geometry)
  const smoke=chimneySmoke(scene,designs)
  function update(state,quality=2,light=ridge?.uniforms.season.value??0,view=null){
    smoke.update(state,quality,light)
    const radius=quality===2?260:quality===1?175:90
    let next=null,distance=(radius+64)**2
    for(const s of designs){
      const h=s.house
      let d2=(state.x-h.x)**2+(state.d-h.d)**2+(state.y-h.y)**2
      if(view)d2=Math.min(d2,(view.x-h.x)**2+(view.z+h.d)**2+(view.y-h.y)**2)
      if(s.detail)s.detail.visible=d2<radius*radius
      else if(d2<distance){next=s;distance=d2}
    }
    // Even a cut straight into a hamlet only builds one set of fine trim
    // per frame. Normal flight starts streaming it 64 m before it appears.
    if(next){
      const m=new Batch()
      trimHouse(m,next)
      next.detail=add(m.geometry())
      next.detail.visible=distance<radius*radius
    }
  }
  function dispose(){
    smoke.dispose()
    for(const s of designs)if(s.detail){
      scene.remove(s.detail)
      s.detail.geometry.dispose()
    }
    scene.remove(village)
    village.geometry.dispose()
    mat.map.dispose()
    mat.dispose()
  }
  return {update,dispose}
}
