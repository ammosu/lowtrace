import { clamp, sq } from './math.js'
import { groundAt } from './terrain.js'
import { spread,catchesObject,snagsSlope } from './foil-contact.js'
import { riverSurface } from './river-surface.js'

const SIZE=32
const BLOCK=18*3
let scanID=0

// The long ribs and arches are authored in connected strips. Consecutive
// faces can be culled together, without approximating the contact surface.
function groupBounds({v,indices:f}) {
  if(f.length<BLOCK*6)return null
  const groups=new Float32Array(6*Math.ceil(f.length/BLOCK))
  for(let k=0,b=0;k<f.length;k+=BLOCK,b+=6){
    let x0=Infinity,y0=Infinity,d0=Infinity,x1=-Infinity,y1=-Infinity,d1=-Infinity
    const end=Math.min(k+BLOCK,f.length)
    for(let i=k;i<end;i++){
      const a=f[i]*3
      x0=Math.min(x0,v[a]);x1=Math.max(x1,v[a])
      y0=Math.min(y0,v[a+1]);y1=Math.max(y1,v[a+1])
      d0=Math.min(d0,-v[a+2]);d1=Math.max(d1,-v[a+2])
    }
    groups.set([x0,y0,d0,x1,y1,d1],b)
  }
  return groups
}
const key=(i,j)=>i+j*65536
export function makeIndex({trees,forms,cables}) {
  const grid=new Map()
  function insert(item,x0,d0,x1,d1) {
    item.scanned=0
    for(let j=Math.floor(d0/SIZE);j<=Math.floor(d1/SIZE);j++)
      for(let i=Math.floor(x0/SIZE);i<=Math.floor(x1/SIZE);i++){
        const id=key(i,j)
        if(!grid.has(id))grid.set(id,[])
        grid.get(id).push(item)
      }
  }
  for(const t of trees)insert(t,t.x-t.r,t.d-t.r,t.x+t.r,t.d+t.r)
  for(const c of cables) {
    const [x,,d]=c.a,[xx,,dd]=c.b
    insert(c,Math.min(x,xx)-c.r,Math.min(d,dd)-c.r,Math.max(x,xx)+c.r,Math.max(d,dd)+c.r)
  }
  for(const form of forms) {
    const v=form.v
    let x0=Infinity,y0=Infinity,d0=Infinity,x1=-Infinity,y1=-Infinity,d1=-Infinity
    for(let i=0;i<v.length;i+=3) {
      x0=Math.min(x0,v[i]);x1=Math.max(x1,v[i])
      y0=Math.min(y0,v[i+1]);y1=Math.max(y1,v[i+1])
      d0=Math.min(d0,-v[i+2]);d1=Math.max(d1,-v[i+2])
    }
    Object.assign(form,{x0,y0,d0,x1,y1,d1,groups:groupBounds(form)})
    insert(form,x0,d0,x1,d1)
  }
  return grid
}

function edgeSq(x,y,z,ax,ay,az,bx,by,bz) {
  x-=ax;y-=ay;z-=az
  const u=bx-ax,v=by-ay,w=bz-az
  const t=clamp((x*u+y*v+z*w)/(u*u+v*v+w*w || 1))
  return sq(x-t*u)+sq(y-t*v)+sq(z-t*w)
}

export function faceDistanceSq(x,y,z,v,a,b,c) {
  const ax=v[a],ay=v[a+1],az=v[a+2]
  const bx=v[b],by=v[b+1],bz=v[b+2]
  const cx=v[c],cy=v[c+1],cz=v[c+2]
  const ux=bx-ax,uy=by-ay,uz=bz-az
  const vx=cx-ax,vy=cy-ay,vz=cz-az
  const px=x-ax,py=y-ay,pz=z-az
  const uu=ux*ux+uy*uy+uz*uz,uv=ux*vx+uy*vy+uz*vz,vv=vx*vx+vy*vy+vz*vz
  const pu=px*ux+py*uy+pz*uz,pv=px*vx+py*vy+pz*vz
  const det=uu*vv-uv*uv
  const s=vv*pu-uv*pv,t=uu*pv-uv*pu
  if(s>=0&&t>=0&&s+t<=det&&det>0)return Math.max(0,px*px+py*py+pz*pz-(s*pu+t*pv)/det)
  return Math.min(edgeSq(x,y,z,ax,ay,az,bx,by,bz),
    edgeSq(x,y,z,bx,by,bz,cx,cy,cz),
    edgeSq(x,y,z,cx,cy,cz,ax,ay,az))
}

export function objectDistance(o,x,y,d,max=24) {
  if(o.v) {
    if(x<o.x0-max||x>o.x1+max||d<o.d0-max||d>o.d1+max||y<o.y0-max||y>o.y1+max)return max
    let best=max*max
    const f=o.indices,g=o.groups
    const span=g?BLOCK:f.length
    for(let i=0,b=0;i<f.length;i+=span,b+=6){
      if(g){
        const dx=Math.max(0,g[b]-x,x-g[b+3])
        const dy=Math.max(0,g[b+1]-y,y-g[b+4])
        const dd=Math.max(0,g[b+2]-d,d-g[b+5])
        if(dx*dx+dy*dy+dd*dd>=best)continue
      }
      const end=Math.min(i+span,f.length)
      for(let k=i;k<end;k+=3) {
        const ds=faceDistanceSq(x,y,-d,o.v,f[k]*3,f[k+1]*3,f[k+2]*3)
        if(ds<best)best=ds
      }
    }
    return Math.sqrt(best)
  }
  if(o.a)return Math.sqrt(edgeSq(x,y,d,...o.a,...o.b))-o.r
  const radial=Math.sqrt(sq(x-o.x)+sq(d-o.d))
  const u=(y-o.y)/o.h
  const crown=o.type==='oak'?.33:o.type==='larch'?.17:.10
  const cone=o.type==='larch'?Math.min(.77,.94*Math.sqrt(Math.max(0,1-u))):Math.min(.78,.95*Math.max(0,1-u)**.67)
  const radius=o.r*(o.type==='oak'?Math.sqrt(Math.max(0,1-sq((u-.665)/.335))):cone)
  return Math.min(Math.max(radial-.19,y-o.y-o.h*.84),
    Math.max(radial-radius, (crown-u)*o.h,(u-1)*o.h))
}

function obstacles(s,grid,dx,dy,dd,hx,hy,hd,fx,fy,fd) {
  const {x,y,d}=s
  const range=18
  const foil=spread(s)
  if(foil&&snagsSlope(foil))return 'ground'
  const scan=++scanID
  let best=range
  for(let j=Math.floor((d-range)/SIZE);j<=Math.floor((d+range)/SIZE);j++)
    for(let i=Math.floor((x-range)/SIZE);i<=Math.floor((x+range)/SIZE);i++) {
      const entries=grid.get(key(i,j))
      if(!entries)continue
      for(const o of entries) {
        if(o.scanned===scan)continue
        o.scanned=scan
        const ds=objectDistance(o,x,y,d,Math.max(best,foil?8.72:2))
        if(ds<best) {
          best=ds
          const cx=o.v?(o.x0+o.x1)*.5:o.a?o.a[0]:o.x
          const cd=o.v?(o.d0+o.d1)*.5:o.a?o.a[2]:o.d
          s.pan=clamp(((cx-x)*Math.cos(s.heading)-(cd-d)*Math.sin(s.heading))*.2,-1,1)
        }
        const name=o.kind||(o.a?'cable':'tree')
        if(foil&&ds<8.7&&catchesObject(foil,o,objectDistance))return name
        if(ds>1.65)continue
        if(ds<.37||objectDistance(o,x+dx,y+dy,d+dd,.31)<.3||
          objectDistance(o,x-dx,y-dy,d-dd,.31)<.3)return name
        if(s.phase==='flight'&&s.t>2){
          // The head leads the sternum and the boots trail well behind.
          if(objectDistance(o,x+hx,y+hy,d+hd,.24)<.22||
            objectDistance(o,x-fx+dx*.44,y-fy+dy*.44,d-fd+dd*.44,.2)<.18||
            objectDistance(o,x-fx-dx*.44,y-fy-dy*.44,d-fd-dd*.44,.2)<.18)return name
        }else if(s.phase==='canopy'&&(
          objectDistance(o,x,y-.78,d,.24)<.22||objectDistance(o,x,y+.64,d,.24)<.22))return name
      }
    }
  s.near=best
  return ''
}

// Use the deposition envelopes from the material. A steep face sheds
// snow and won't grow grass, even in the middle of a soft zone.
function yieldingSurface(x,y,d,winter) {
  if(!winter&&y>1190&&y<1740)return false
  const dx=groundAt(x+.5,d)-groundAt(x-.5,d)
  const dd=groundAt(x,d+.5)-groundAt(x,d-.5)
  return dx*dx+dd*dd<(winter||y>1740?1.08:.68)
}

export function contact(s,grid) {
  const {x,y,d}=s
  const ground=groundAt(x,d)
  const water=riverSurface(x,d)
  s.agl=y-Math.max(ground,water)
  if(water>ground&&s.agl<=(s.phase==='canopy'?1:.32))return 'water'
  if(s.agl<=.32)return 'ground'
  const flying=s.phase==='flight'
  const roll=s.bank+s.roll
  const reach=flying?.77*s.inflation:.26
  const cr=Math.cos(roll),sr=Math.sin(roll),ca=Math.cos(s.angle),sa=Math.sin(s.angle)
  const ch=Math.cos(s.heading),sh=Math.sin(s.heading)
  const dx=reach*(cr*ch-sr*sa*sh),dd=reach*(-cr*sh-sr*sa*ch),tipY=-sr*reach*ca
  const fx=.78*ca*sh,fd=.78*ca*ch,fy=-.78*sa
  // The helmet rides above the sternum in body space. On the back
  // it reaches the surface first, even before the centre probe.
  const hx=fx+.14*(sr*ch+sa*sh*cr),hd=fd+.14*(-sr*sh+sa*ch*cr),hy=fy+.14*cr*ca
  if(grid) {
    const hit=obstacles(s,grid,dx,tipY,dd,hx,hy,hd,fx,fy,fd)
    if(hit)return hit
  }
  if(flying&&s.agl<2.85&&s.t>1) {
    const a=groundAt(x+dx,d+dd),b=groundAt(x-dx,d-dd)
    const w1=riverSurface(x+dx,d+dd),w2=riverSurface(x-dx,d-dd)
    if((w1>a&&y+tipY-w1<=.09)||(w2>b&&y-tipY-w2<=.09))return 'water'
    const tip=Math.min(y+tipY-a,y-tipY-b)
    if(tip<.04)return 'ground'
    if(y+hy-groundAt(x+hx,d+hd)<.2||
      y-fy+.44*tipY-groundAt(x-fx+.44*dx,d-fd+.44*dd)<.16||
      y-fy-.44*tipY-groundAt(x-fx-.44*dx,d-fd-.44*dd)<.16)return 'ground'
    const headWater=riverSurface(x+hx,d+hd)
    if(y+hy-headWater<.2)return 'water'
    if(tip<.36) {
      const right=y+tipY-a<=y-tipY-b
      const side=right?1:-1
      if(!yieldingSurface(x+side*dx,right?a:b,d+side*dd,s.winter))return 'ground'
      if(s.t-(s.lastBrush??-2)>1.15) {
        s.lastBrush=s.t
        s.shake=1
        s.brushBank=.39*s.bank
        s.bank*=.61
        s.speed*=.967
        return 'brush'
      }
    }
  }
  return ''
}

// Query the same triangles and crown profiles along a predicted flight.
// The distance lets the caller take long steps through clear air.
export function probeObjects(grid,x,y,d,probe) {
  const radius=4.1,scan=++scanID
  probe.range=radius
  probe.kind=''
  for(let j=Math.floor((d-radius)/SIZE);j<=Math.floor((d+radius)/SIZE);j++)
    for(let i=Math.floor((x-radius)/SIZE);i<=Math.floor((x+radius)/SIZE);i++) {
      const entries=grid.get(key(i,j))
      if(!entries)continue
      for(const o of entries){
        if(o.scanned===scan)continue
        o.scanned=scan
        if(o.h&&y>o.y+o.h+probe.range)continue
        const ds=objectDistance(o,x,y,d,probe.range)
        if(ds<probe.range){
          probe.range=ds
          probe.kind=o.kind||(o.a?'cable':'tree')
        }
      }
    }
}
