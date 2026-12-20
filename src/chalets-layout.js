import { random, sq } from './math.js'
import { riverX, height, LAND } from './terrain.js'
import { makeChalet } from './forms.js'
import { roadGrid, roadNetwork } from './tracks.js'

// The meadows are open on the approach. A narrow village follows the bend
// of the river on the left, with smaller hamlets beyond the landing field.
// Each lot takes its bearing from the surveyed road, before drives or trees.
export function populateHamlets(world){
  const routes=roadNetwork([])
  const road=roadGrid(roadNetwork(world.houses))
  const r=random(918563)
  const patches=[
    [-284,7400,111,231,false],
    [-216,7878,91,156,false],
    [139,7946,84,172,false],
    [334,7635,163,96,true]
  ]
  for(const {pts} of routes)for(let i=1;i<pts.length-1;i++){
    const [cx,cd]=pts[i]
    const dx=pts[i+1][0]-pts[i-1][0],dd=pts[i+1][1]-pts[i-1][1]
    const across=Math.abs(dx)>Math.abs(dd)
    if(!patches.some(([x,d,w,l,side])=>across===side&&sq((cx-x)/w)+sq((cd-d)/l)<1))continue
    const bearing=Math.atan2(dx,dd)
    const c=Math.cos(bearing),s=Math.sin(bearing)
    for(const side of [-1,1]){
      if(r()<.3)continue
      const out=side*(14+r()*14),along=9*(r()-.5)
      const x=cx+out*c+along*s,d=cd-out*s+along*c
      if(Math.abs(x)<136&&Math.abs(d-LAND.d)<430)continue
      if(Math.abs(x-riverX(d))<48||road(x,d)<9)continue
      if(world.houses.some(b=>sq(x-b.x)+sq(d-b.d)<sq(24)))continue
      const y=height(x,d)
      const w=3.55+2.05*r(),h=4.16+2.74*r(),l=4.38+3.16*r()
      const angle=bearing+(r()-.5)*.34+(r()<.27?Math.PI/2:0)
      const xx=Math.cos(angle)*w,xd=-Math.sin(angle)*w
      const zx=Math.sin(angle)*l,zd=Math.cos(angle)*l
      let usable=true
      for(const a of [-1,1])for(const b of [-1,1]){
        if(Math.abs(height(x+a*xx+b*zx,d+a*xd+b*zd)-y)>1.95)usable=false
      }
      if(usable)makeChalet(world,x,y,d,w,h,l,angle,r())
    }
  }
}
