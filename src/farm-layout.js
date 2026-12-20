import {clamp,mix,random,sq,TAU} from './math.js'
import {height,groundAt,riverX,waterWidth} from './terrain.js'

// Use the actual surveyed curves as field boundaries. The four principal
// lanes run down the valley and the shorter ones link neighbouring hamlets.
function roadCurve(road,axis) {
  const pts=road.pts
  return x=>{
    let i=1
    while(i+1<pts.length&&pts[i][axis]<x)i++
    const a=pts[i-1],b=pts[i]
    return mix(a[1-axis],b[1-axis],clamp((x-a[axis])/(b[axis]-a[axis])))
  }
}

function fieldsBetween(roads) {
  const fields=[],rng=random(47071)
  const lane=i=>roadCurve(roads[i],1),cross=i=>roadCurve(roads[i],0)
  const [bank,west,gate,east,high]=[0,1,2,3,4].map(lane)
  function patch(left,right,top,bottom,cols,rows,landing=false,outer=false) {
    // Pick the cross lane position at each end and interpolate the side
    // lanes at that distance. Iterate to follow even the tighter bends.
    function point(u,v) {
      let d=mix(top(0),bottom(0),v)
      for(let k=0;k<3;k++) {
        const x=mix(left(d),right(d),u)
        d=mix(top(x),bottom(x),v)
      }
      return [mix(left(d),right(d),u),d]
    }
    let row=[]
    for(let j=0;j<=rows;j++) {
      const prev=row
      row=[]
      for(let i=0;i<=cols;i++) {
        const u=(i+(i&&i<cols?(rng()-.5)*.48:0))/cols
        const v=(j+(j&&j<rows?(rng()-.5)*.4:0))/rows
        row.push([landing&&i===1&&j<2?.55:u,landing&&j===1?.535:v])
        if(!j||!i)continue
        const pad=landing&&i===cols&&j===1
        const corners=[prev[i-1],prev[i],row[i],row[i-1]]
        const [x,d]=point(...[0,1].map(k=>corners.reduce((s,c)=>s+c[k]*.25,0)))
        const [ax,ad]=point(...corners[0]),[bx,bd]=point(...corners[1])
        const [cx,cd]=point(...corners[3])
        const w=Math.hypot(bx-ax,bd-ad),h=Math.hypot(cx-ax,cd-ad)
        const steep=Math.hypot(height(x+12,d)-height(x-12,d),height(x,d+12)-height(x,d-12))/24
        if(Math.min(w,h)<36||steep>(d<6820?.53:.295)||outer&&rng()<.34)continue
        const pts=[]
        for(let side=0;side<4;side++) {
          const a=corners[side],b=corners[(side+1)%4]
          for(let k=0;k<9;k++)pts.push(point(mix(a[0],b[0],k/9),mix(a[1],b[1],k/9)))
        }
        const seed=rng()
        const hay=rng()>.59
        const crop=pad?16:hay?144+72*seed:landing?48+96*seed:6+149*seed**1.6
        // Mow roughly parallel to the long side, allowing for a headland.
        const angle=pad?-.136:(w>h*1.16?Math.atan2(bd-ad,bx-ax)+Math.PI/2:
          Math.atan2(ax-cx,cd-ad))+(rng()-.5)*.315
        fields.push({pts,x,d,angle,crop,pad,seed,hay:hay&&!pad,pitch:pad?5.3:3.6+rng()*3.2,
          strength:pad?255:outer?145+68*rng():219+36*rng()})
      }
    }
  }
  const [a,b,c,e]=[5,7,9,11].map(cross)
  patch(bank,gate,a,b,2,2,true)
  patch(gate,east,a,b,4,3)
  patch(bank,gate,b,c,3,3)
  patch(gate,east,b,c,3,3)
  patch(bank,gate,c,e,3,2)
  patch(gate,east,c,e,3,3)
  patch(high,west,cross(6),cross(8),2,1)
  patch(high,west,cross(8),cross(10),2,2)
  patch(high,west,cross(10),()=>7860,1,1)
  // Smaller pastures fringe the flood plain and the shoulder of the drop.
  const outer=(...p)=>patch(...p,false,true)
  outer(d=>riverX(d)+29,bank,()=>7140,()=>8380,1,9)
  outer(west,d=>riverX(d)-32,()=>7140,()=>8380,1,8)
  outer(east,d=>932+62*Math.sin(d*.008),()=>7110,()=>8520,2,9)
  outer(()=>-894,high,()=>7125,()=>7850,2,5)
  outer(()=>-1050,west,()=>7860,()=>8830,4,6)
  outer(bank,east,()=>8410,()=>9070,5,4)
  outer(d=>riverX(d)+32,d=>318+41*Math.cos(d*.011),()=>6300,()=>6790,3,3)
  return fields
}

function inside(pts,x,d) {
  let hit=false
  for(let i=0,j=pts.length-1;i<pts.length;j=i++) {
    const [a,b]=pts[i],[c,e]=pts[j]
    if((b>d)!==(e>d)&&x<mix(a,c,(d-b)/(e-b)))hit=!hit
  }
  return hit
}

// One set of triangles for contact and drawing. The four quarters of the
// atlas carry wound straw, cut ends, split timber and post caps.
function form(world,kind,seed) {
  const v=[],uv=[],indices=[]
  return {
    point(x,y,d,a,b,tile) {
      uv.push((tile%2+.016+.968*a)*.5,(Math.floor(tile/2)+.016+.968*b)*.5)
      v.push(x,y,-d)
      return v.length/3-1
    },
    face(a,b,c,f) {
      indices.push(a,b,c)
      if(f!==undefined)indices.push(a,c,f)
    },
    finish() {
      world.forms.push({kind,seed,v:new Float32Array(v),indices,uv:new Float32Array(uv),farm:true})
    }
  }
}

function roll(world,{x,d,angle,r,len,seed}) {
  const m=form(world,'bale',seed)
  const c=Math.cos(angle),s=Math.sin(angle)
  const slope=groundAt(x+c*len/2,d+s*len/2)-groundAt(x-c*len/2,d-s*len/2)
  const h=groundAt(x,d)+.92*r
  const count=14
  function ring(t,rad,end=false) {
    const mid=end?m.point(x+c*t*len,h+slope*t,d+s*t*len,.5,.5,1):0
    for(let i=0;i<=count;i++) {
      const q=i/count*TAU,dx=Math.cos(q),dy=Math.sin(q)
      const radius=r*rad*(1+.018*Math.sin(seed*8+q*5))
      const k=m.point(x+c*t*len-s*radius*dx,h+slope*t+radius*dy,d+s*t*len+c*radius*dx,
        end?.5+.5*dx:t+.5,end?.5+.5*dy:i/count,end?1:0)
      if(!i)continue
      if(end)t<0?m.face(mid,k,k-1):m.face(mid,k-1,k)
      else if(t>-.5)m.face(k-count-2,k-count-1,k,k-1)
    }
  }
  ring(-.5,.9)
  ring(-.41,1)
  ring(.41,1)
  ring(.5,.9)
  ring(-.5,.9,true)
  ring(.5,.9,true)
  m.finish()
}

function railing(world,run,rng) {
  const m=form(world,'fence',rng())
  // Build each rail on the grade between its posts.
  function beam(a,b,lo,hi,w,yaw,post) {
    const sx=Math.sin(yaw)*w,sd=-Math.cos(yaw)*w
    const vs=[]
    for(const [x,y,d] of [a,b])for(const level of [lo,hi])for(const side of [-1,1])
      vs.push([x+side*sx,y+level,d+side*sd])
    function face(a,b,c,d,cap=false) {
      const tile=(post?!cap:cap)?2:3
      const k=m.point(...vs[a],0,0,tile)
      m.point(...vs[b],1,0,tile)
      m.point(...vs[c],1,1,tile)
      m.point(...vs[d],0,1,tile)
      m.face(k,k+1,k+2,k+3)
    }
    if(post) {
      face(0,2,6,4);face(5,7,3,1)
      face(1,3,2,0);face(4,6,7,5)
      face(0,4,5,1,true);face(3,7,6,2,true)
    }else{
      face(4,0,2,6,true);face(1,5,7,3,true)
      face(0,4,5,1,true);face(3,7,6,2,true)
      face(1,3,2,0);face(4,6,7,5)
    }
  }
  let yaw=0
  for(let i=0;i<run.length;i++) {
    const [x,y,d]=run[i]
    if(i+1<run.length)yaw=Math.atan2(run[i+1][2]-d,run[i+1][0]-x)
    const dx=.087*Math.cos(yaw),dd=.087*Math.sin(yaw)
    beam([x-dx,y,d-dd],[x+dx,y,d+dd],-.2,1.04+rng()*.135,.083,yaw,true)
    if(!i)continue
    const a=run[i-1],angle=Math.atan2(d-a[2],x-a[0])
    for(const level of [.36,.84])beam(a,run[i],level,level+.115,.056,angle,false)
  }
  m.finish()
}

export function layOutFarms(world) {
  const rng=random(541578)
  const fields=fieldsBetween(world.roads),bales=[],fences=[]
  world.farm={fields,bales,fences}
  // A few thousand tree crowns overhang the lower tracks. Record each
  // clearance circle only in the cells it touches.
  const trees=new Map()
  for(const t of world.trees) {
    const r=t.r+3
    if(t.d+r<7125||t.d-r>8400)continue
    for(let j=Math.floor((t.d-r)/48);j<=Math.floor((t.d+r)/48);j++)
      for(let i=Math.floor((t.x-r)/48);i<=Math.floor((t.x+r)/48);i++) {
        const k=j*256+i
        if(!trees.has(k))trees.set(k,[])
        trees.get(k).push(t)
      }
  }
  function clear(x,d,road) {
    // The clear strip runs for the entire length of the approach. It also
    // leaves plenty of space on the far side for an overshooting canopy.
    if(Math.abs(x)<178||d<7125||d>8400||Math.abs(x-riverX(d))<waterWidth(d)+13)return false
    if(world.roadDistance(x,d)<road)return false
    if(Math.hypot(height(x+2,d)-height(x-2,d),height(x,d+2)-height(x,d-2))>.54)return false
    if(world.houses.some(h=>sq(x-h.x)+sq(d-h.d)<sq(17)))return false
    const near=trees.get(Math.floor(d/48)*256+Math.floor(x/48))
    if(near?.some(t=>sq(x-t.x)+sq(d-t.d)<sq(t.r+3)))return false
    return !bales.some(b=>sq(x-b.x)+sq(d-b.d)<sq(6))
  }
  for(const field of fields) {
    if(!field.hay||field.d<7100||field.d>8300||field.strength<182)continue
    const {angle,pts,pitch}=field
    const c=Math.cos(angle),s=Math.sin(angle)
    const offset=rng()
    for(let i=-4;i<=4;i++) {
      const u=(i*4+offset)*pitch
      const gap=35+16*rng()
      for(let v=-125+rng()*gap;v<=135;v+=gap) {
        const x=field.x+c*u-s*v,d=field.d+s*u+c*v
        if(!inside(pts,x,d)||rng()<.32||!clear(x,d,6.5))continue
        const bale={x,d,angle:angle+(rng()-.5)*.63,r:.7+.16*rng(),len:1.4+.42*rng(),seed:rng()}
        bales.push(bale)
        roll(world,bale)
      }
    }
  }
  for(const {pts,width} of world.roads.slice(0,13)) {
    let skip=18+rng()*75,side=0,left=0,run=[]
    function finish() {
      if(run.length>=5) {
        fences.push(run)
        railing(world,run,rng)
      }
      run=[]
      left=0
      skip=53+155*rng()
    }
    for(let j=1;j<pts.length;j++) {
      const [a,b]=pts[j-1],[c,e]=pts[j]
      const len=Math.hypot(c-a,e-b)
      while(skip<=len) {
        if(!left) {
          left=5+Math.floor(rng()*12)
          side=(rng()>.5?1:-1)*(width*.5+2.45+rng())
        }
        const x=a+((c-a)*skip+(e-b)*side)/len
        const d=b+((e-b)*skip-(c-a)*side)/len
        const prev=run.at(-1)
        if(!clear(x,d,1.85)||prev&&!clear((x+prev[0])/2,(d+prev[2])/2,1.85)) {
          finish()
          break
        }
        run.push([x,groundAt(x,d),d])
        skip+=3.35
        if(!--left) {
          finish()
          break
        }
      }
      skip-=len
    }
    finish()
  }
}
