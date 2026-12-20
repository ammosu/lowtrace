import { foilPoint,foilFrame } from './parafoil.js'
import { smooth } from './math.js'
import { groundAt } from './terrain.js'

// The contact sheet follows the inflated cells. Keep the empty space
// between the risers open. A cable below this sheet may clear both the
// fabric and the harness. The pilot and feet are checked separately.
const shape={}
const p={set(x,y,z){this.x=x;this.y=y;this.z=z}}

export function spread(s) {
  const opening=s.phase==='opening'
  if(s.phase!=='canopy'&&!(opening&&s.phaseTime>.66))return null
  const q=opening?s.phaseTime:3
  const tilt=opening?s.angle*(1-smooth(.1,1.65,q)):0
  const bank=s.roll+s.bank*(opening?1:smooth(1.9,11,s.agl))
  foilFrame(shape,q,s.t,s.steer,s.flare)
  shape.ca=Math.cos(tilt);shape.sa=Math.sin(tilt)
  shape.cb=Math.cos(bank);shape.sb=Math.sin(bank)
  shape.ch=Math.cos(s.heading);shape.sh=Math.sin(s.heading)
  shape.pilot=s
  return shape
}

// Convert the skin centre to world coordinates with the same roll,
// pitch and heading as the body. No drawing objects enter the simulation.
function point(f,u,v) {
  foilPoint(p,f,u,v,0)
  const cross=p.x*f.cb+p.y*f.sb
  const high=p.y*f.cb-p.x*f.sb
  const along=p.z*f.ca-high*f.sa
  p.x=f.pilot.x+cross*f.ch-along*f.sh
  p.y=f.pilot.y+high*f.ca+p.z*f.sa
  p.d=f.pilot.d-cross*f.sh-along*f.ch
  return p
}

export function catchesObject(f,o,distance) {
  // First reject anything outside a sphere around the middle of the
  // wing. Only nearby obstacles need the finer span and chord samples.
  const centre=point(f,.5,.46)
  const radius=f.span*1.18+.62
  if(distance(o,centre.x,centre.y,centre.d,radius+.01)>radius)return false
  const count=Math.ceil(f.span*5.6), depth=Math.ceil(f.chord*2.8)
  for(let i=0;i<=count;i++){
    const u=i/count
    const mid=point(f,u,.5)
    const reach=f.chord*.66+.57
    if(distance(o,mid.x,mid.y,mid.d,reach+.01)>reach)continue
    for(let j=0;j<=depth;j++){
      const a=point(f,u,j/depth)
      if(distance(o,a.x,a.y,a.d,.36)<.32)return true
    }
  }
  return false
}

export function snagsSlope(f) {
  if(f.pilot.agl>19)return false
  const count=Math.ceil(f.span*1.15)
  for(let i=0;i<=count;i++){
    for(let j=0;j<=2;j++){
      const a=point(f,i/count,j*.5)
      if(a.y<groundAt(a.x,a.d)+.19)return true
    }
  }
  return false
}

