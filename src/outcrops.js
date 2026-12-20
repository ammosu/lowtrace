import { height } from './terrain.js'
import { random, mix, clamp, TAU, noise } from './math.js'

// A broken buttress. The same polygon is carried through several bands of
// strata, with a different displacement on each face and at each fracture.
// The last ring follows the *local* floor, even on a very steep slope.
export function pillar(kind,x,y,d,w,h,l,seed,lean=0,angle=0,detail=1) {
  const rng=random(seed*0x7fffffff)
  const ice=kind==='ice'
  const sides=detail>1?17:detail?11:7
  const v=[],indices=[]
  const cc=Math.cos(angle),ss=Math.sin(angle)
  const tilt=(rng()-.5)*.38
  const phase=rng()*TAU,twist=(rng()-.5)*.29
  const head=.18+.55*rng()
  const tiltX=.46*(rng()-.45),tiltZ=ice?.34*rng():.41*(rng()-.37)
  const chisel=ice?.6:.78
  const cross=[]
  for(let i=0;i<sides;i++) {
    const a=(i+.55*rng())*TAU/sides+phase
    const r=.74+.34*rng()
    const square=t=>r*Math.sign(t)*Math.abs(t)**chisel
    const u=square(Math.cos(a)),z=square(Math.sin(a))
    const crown=(rng()-.5)*.19+tiltX*u-tiltZ*z
    cross.push({u,z,crown})
  }
  const stratum=.23+.35*rng()
  const peak=ice?.65+.32*rng():head
  const steps=detail?[
    [-.16,1.16],[.09,1.1],[stratum-.051,.91],[stratum+.023,1.03],
    [.74,.86],[.91,peak+.12],[1,peak*.85],[1.06,peak*.44]
  ]:[[-.14,1.2],[.08,1.05],[.56,.92],[.87,peak+.24],[1,peak*.87]]
  for(let j=0;j<steps.length;j++) {
    const [t,r]=steps[j]
    const st=Math.sin(t*twist),ct=Math.cos(t*twist)
    const offset=(rng()-.5)*.167
    for(let i=0;i<sides;i++){
      const a=cross[i]
      const k=j*sides+i,b=j*sides+(i+1)%sides
      const scale=r*(.922+rng()*.157+offset)
      const u=w*(a.u*ct-a.z*st)*scale+lean*t
      const z=l*(a.u*st+a.z*ct)*scale+tilt*l*t
      const xx=x+cc*u+ss*z,dd=d-ss*u+cc*z
      let yy=y+h*(t+.072*(rng()-.5)+a.crown*clamp(t*1.5))
      if(j===0)yy=Math.min(yy,height(xx,dd)-.59*w)
      v.push(xx,yy,-dd)
      if(j>0){
        if(rng()<.62)indices.push(k-sides,b-sides,k,b-sides,b,k)
        else indices.push(k-sides,b-sides,b,k-sides,b,k)
      }
    }
  }
  const last=(steps.length-1)*sides
  for(let i=1;i<sides-1;i++)indices.push(0,i+1,i,last,last+i,last+i+1)
  return {kind,v:new Float32Array(v),indices,seed}
}

// The inner lip follows a broken elliptical arch. The roof thickens
// toward the banks and its edge slopes downhill with the bed.
export function vault(kind,x,y,d,gap,clearance,length,angle,seed) {
  const v=[],indices=[],cc=Math.cos(angle),ss=Math.sin(angle)
  const segments=36,sides=20,ice=kind==='ice'
  const rng=random(seed*0x7fffffff)
  const slope=ice?.32:.21
  for(let i=0;i<=segments;i++) {
    const t=i*2/segments-1
    const u=t*gap*1.78
    const warp=noise(t*2.1+34,d*.011)
    const a=u/(gap*1.175)
    const sag=clearance*(1-Math.sqrt(Math.max(0,1-a*a)))
    const sill=clearance+1.1-sag-(Math.abs(a)>1?(Math.abs(a)-1)*12:0)+.59*warp
    const crest=clearance+(ice?12:15)+a*(ice?-4:5)+warp*5+noise(31,t*7)*2.9
    const r=(crest-sill)*.5
    const deep=(.49+.23*warp+.17*Math.abs(a))*length
    for(let j=0;j<sides;j++){
      const phi=TAU*(j+.31*(rng()-.5))/sides
      const radial=noise(t*6,7+Math.sin(phi)*1.57+Math.cos(phi)*2.9)*.19+.07*(rng()-.5)
      const zq=Math.sin(phi),yq=Math.cos(phi)
      const z=deep*(1+radial)*Math.sign(zq)*Math.abs(zq)**.83+u*.17+warp*3.2
      const xx=u+(rng()-.5)*1.26+z*.23
      const yy=sill+r+r*(1+radial)*Math.sign(yq)*Math.abs(yq)**.74-z*slope
      v.push(x+cc*xx+ss*z,y+yy,-d+ss*xx-cc*z)
      const k=i*sides+j,b=i*sides+(j+1)%sides
      if(i>0)indices.push(k-sides,k,b-sides,k,b,b-sides)
    }
  }
  const last=segments*sides
  for(let i=1;i<sides-1;i++)indices.push(0,i,i+1,last,last+i+1,last+i)
  return {kind,v:new Float32Array(v),indices,seed}
}

// Loose slabs share the fracture direction of their parent. Retaining a
// separate seed here keeps changes to detail independent of route layout.
export function splinters(forms,kind,x,y,d,w,h,l,seed,lean,angle,amount,free) {
  const rng=random(seed*0x5affc771)
  const cc=Math.cos(angle),ss=Math.sin(angle)
  for(let i=0;i<amount;i++){
    const a=TAU*(i+.75*rng())/amount
    const r=.77+1.21*rng()
    const u=w*Math.cos(a)*r,v=l*Math.sin(a)*r
    const xx=x+cc*u+ss*v,dd=d-ss*u+cc*v
    const ww=w*(.18+.47*rng()),ll=l*(.22+.51*rng())
    if(!free(xx,dd,Math.max(ww,ll)))continue
    const bed=height(xx,dd)
    const hi=h*mix(.72,.15,clamp(r-1))*(.52+.77*rng())
    const base=bed-.24*hi
    forms.push(pillar(kind,xx,base,dd,ww,hi,ll,rng(),lean*.46+ww*(rng()-.5)*.72,
      angle+.24*(rng()-.5),hi>14?1:0))
  }
}

// Long eroded ribs parallel to flow. The upturned lip curls back over its
// foot, leaving an actual undercut. Subdivide the cross section more finely
// on the fractures where ice has calved away from the face.
export function rib(kind,path,d,span,side,gap,width,tall,seed,slant=0) {
  const half=span*.5
  const along=Math.ceil(span/2.6)
  const rng=random(seed*0x45d9f3b)
  const v=[],indices=[]
  const ice=kind==='ice'
  const steps=ice?[
    [.12,-.57],[.06,.09],[.02,.31],[.04,.47],[0,.54],
    [-.035,.72],[.02,.86],[.055,.93],[.19,1],[.35,1.01],
    [.56,.96],[.83,.74],[1,.26],[.88,-.52]
  ]:[
    [.23,-.85],[.12,.14],[.19,.19],[.126,.24],[.1,.41],[.12,.5],[.01,.56],
    [.02,.73],[.065,.75],[.084,.91],[.42,1],[.64,.82],[.98,.56],[.90,-.5]
  ]
  const n=steps.length
  for(let i=0;i<=along;i++) {
    const t=i*2/along-1
    const u=d+t*half
    const s=1-t*t
    const face=noise(seed*151,u*.031)
    const erode=noise(u*.062,seed*11.6)
    const slip=noise(u*.156,seed*81.7)
    const x=path(u)
    const near=gap+Math.abs(t+slant)*8+face*3+erode*2.6+slip
    const w=width*(.48+.51*s+.26*face)
    const inner=height(x+side*near,u),outer=height(x+side*(near+w*.78),u)
    const curb=height(x,u)
    const bed=Math.max(inner,curb-8)
    const peak=mix(bed-3,Math.max(bed,curb)+tall*(.83+.29*face+.18*erode+.13*slip),s)
    const floor=Math.min(inner,curb,outer)-width*.6
    for(let j=0;j<n;j++){
      const [off,h]=steps[j]
      const chunk=noise(u*.222,h*1.9+.031*d)
      const q=off+.05*chunk+.026*(rng()-.5)
      const pos=x+side*(near+w*q)
      const tt=h+.045*chunk+(rng()-.5)*.069
      let y=mix(bed,peak,tt)
      if(h<0)y=Math.min(floor,height(pos,u)-w*.74)
      if(j===1)y=Math.min(y,inner+1.3)
      v.push(pos,y,-u+slant*w*off+(rng()-.5)*1.26)
      const k=i*n+j,b=i*n+(j+1)%n
      if(i>0){
        if(side<0)indices.push(k-n,k,b-n,k,b,b-n)
        else indices.push(k-n,b-n,k,b-n,b,k)
      }
    }
  }
  const last=along*n
  for(let i=1;i<n-1;i++)indices.push(0,i+1,i,last,last+i,last+i+1)
  return {kind,v:new Float32Array(v),indices,seed}
}

