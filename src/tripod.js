import { Vector3 } from 'three'
import { groundAt,height,waterLevel,riverX,waterWidth } from './terrain.js'
import { riverSurface } from './river-surface.js'
import { objectDistance,probeObjects } from './contact.js'
import { clamp,mix,smooth } from './math.js'

function floor(x,d){
  const h=height(x,d)
  return d>4640&&Math.abs(x-riverX(d))<waterWidth(d)?Math.max(h,waterLevel(d)):h
}

function clearance(grid,x,y,d,max) {
  let distance=Math.min(max,y-floor(x,d))
  if(distance<.15)return distance
  const entries=grid.get(Math.floor(x/32)+Math.floor(d/32)*65536)
  if(entries)for(const item of entries)distance=Math.min(distance,objectDistance(item,x,y,d,distance))
  return distance
}

// Scout fixed positions across the line. The pole of a tree or the rim of
// a gully is enough to hide a pass. Test for both terrain and solid geometry.
export function fixedCamera(world) {
  const pos=new Vector3()
  let last=''
  function place(anchor,cam,path,manual=false){
    const id=manual+'/'+cam+'/'+anchor.t+'/'+anchor.x+'/'+anchor.d
    if(last===id)return pos
    last=id
    const long=cam==='tele'
    // Keep the manual ground shot on the lip until the first cut. A
    // tripod beside the pilot at the midpoint would be down the cliff.
    if(manual&&!long&&path?.start<.2&&anchor.t<2) {
      return pos.set(-3.5,groundAt(-3.5,1.47)+1.68,-1.47)
    }
    const touchdown=anchor.phase==='landed'||anchor.phase==='canopy'
    const along=anchor.heading,sign=Math.sin(anchor.t*.51)>0?1:-1
    const span=long?2.2:1.08
    const samples=[0,-.33,.29,-.88,.85]
    const pilots=samples.map(f=>{
      const dt=span*f
      if(path)return path.sample(anchor.t+dt)
      const h=anchor.speed*Math.cos(anchor.angle)*dt
      return {x:anchor.x+Math.sin(along)*h,d:anchor.d+Math.cos(along)*h,y:anchor.y-anchor.speed*Math.sin(anchor.angle)*dt}
    })
    let best=-1e5
    for(const r of long?[118,168,221]:touchdown?[5,8,13]:[2.45,4.3,6.8,10.1]){
      for(const side of [sign,-sign]){
        const travel=touchdown&&!long?r*.93:long?r*.13:0
        const x=anchor.x+side*r*Math.cos(along)+travel*Math.sin(along)
        const d=anchor.d-side*r*Math.sin(along)+travel*Math.cos(along)
        const ground=floor(x,d)
        const y=long?Math.max(ground+6,anchor.y+26+r*.15):ground+(touchdown?1.28:.67)
        const start=clearance(world.grid,x,y,d,1)
        let score=-r*.093+(long?0:clamp(1-Math.abs(anchor.y-y)/6)*2.3)+Math.min(.5,start)
        if(start<.23)score-=80
        if(long&&y-anchor.y>r)score-=4
        const n=long?46:13
        for(let j=0;j<pilots.length;j++){
          const p=pilots[j]
          let min=12
          for(let k=1;k<n;k++){
            const u=k/n
            const h=clearance(world.grid,mix(x,p.x,u),mix(y,p.y,u),mix(d,p.d,u),1)
            min=Math.min(h,min)
            if(min<=.02)break
          }
          if(min<.15)score-=j===0?70:j<3?13:4
          else score+=Math.min(min,.6)
        }
        if(score>best){best=score;pos.set(x,y,-d)}
      }
      if(best>0&&!long)break
    }
    if(manual&&long&&path)raiseLens(anchor,path,along,sign)
    return pos
  }
  // Manual telephoto shots can be requested in a slot or under a closed
  // canopy of trees. If the valley sightline fails, try successively higher
  // fixed positions. Sample more densely close to the flight path.
  function raiseLens(anchor,path,heading,sign) {
    const pilots=[0,-.36,.36,-.75,.75,-1.12,1.12,-1.46,1.46].map(t=>path.sample(anchor.t+t))
    function visible(x,y,d) {
      let score=0
      for(let i=0;i<pilots.length;i++) {
        const p=pilots[i]
        let clear=true
        const length=Math.hypot(p.x-x,p.y-y,p.d-d)
        let j=.72
        while(j<length) {
          const u=j/length
          const room=clearance(world.grid,mix(p.x,x,u),mix(p.y,y,u),mix(p.d,d,u),8)
          if(room<.18){clear=false;break}
          j+=Math.min(.69*room,4.5)
        }
        if(clear)score+=i?1:2
      }
      return score
    }
    let best=visible(pos.x,pos.y,-pos.z)
    for(const [offset,rise] of [[96,102],[52,138],[19,165]]) {
      for(const side of [sign,-sign]) {
        if(best===10)return
        const x=anchor.x+side*offset*Math.cos(heading)
        const d=anchor.d-side*offset*Math.sin(heading)
        const y=Math.max(anchor.y+rise,floor(x,d)+6)
        const score=visible(x,y,d)
        if(score>best) {
          best=score
          pos.set(x,y,-d)
        }
      }
    }
  }
  // Keep the camera in front of the first obstruction. This can retract
  // the boom without changing the direction of the shot.
  place.retract=(from,to)=>{
    const distance=from.distanceTo(to)
    if(distance<1)return 1
    const steps=Math.ceil(distance/.46)
    for(let i=2;i<=steps;i++){
      const f=i/steps
      const h=clearance(world.grid,mix(from.x,to.x,f),mix(from.y,to.y,f),-mix(from.z,to.z,f),.66)
      if(h<.5)return clamp((i-1.2)/steps,.12,1)
    }
    return 1
  }
  const probe={}
  // The low camera passes below the feet. Ease the arm back towards
  // the harness as a rock comes up along its swept path. The weights
  // depend only on the pose so rewinding a recording gives the same shot.
  place.squeeze=(eye,forward,body)=>{
    let amount=0
    for(let i=-5;i<=5;i++){
      const weight=1-Math.abs(i)/6
      if(weight<=amount)continue
      const t=.68*i
      probeObjects(world.grid,eye.x+forward.x*t,eye.y+forward.y*t,-eye.z-forward.z*t,probe)
      amount=Math.max(amount,weight*smooth(.69,-.18,probe.range))
    }
    let retreat=.36*amount
    // Very close to an irregular face, a second ridge can intersect
    // the shortened boom. Resolve that case starting at the harness.
    if(amount>.02){
      for(let j=3;j<=12;j++){
        const f=j/12
        if(f>1-retreat+.06)break
        const x=mix(body.x,eye.x,f),d=-mix(body.z,eye.z,f),y=mix(body.y,eye.y,f)
        probeObjects(world.grid,x,y,d,probe)
        if(probe.range<.21){
          retreat=Math.max(retreat,1-f+(.21-probe.range)*.6)
          break
        }
      }
    }
    return clamp(retreat,0,.73)
  }
  // A pilot can clear an arch while the trailing lens still intersects
  // its roof. Sample along the direction of travel on both sides of the
  // lens so it dips in advance and returns smoothly, even in reverse replay.
  place.dip=(eye,forward)=>{
    let dip=0
    for(let i=-5;i<=5;i++) {
      const weight=1-Math.abs(i)/6
      if(.85*weight<=dip)continue
      const step=.85*i
      const x=eye.x+forward.x*step
      const y=eye.y+forward.y*step
      const d=-eye.z-forward.z*step
      // Keep .28 m of headroom. A second probe at lens height distinguishes
      // a low ceiling from a rock already safely below the boom.
      probeObjects(world.grid,x,y-.74,d,probe)
      const low=probe.range
      if(low>=1.02)continue
      probeObjects(world.grid,x,y,d,probe)
      const roof=smooth(1.45,.37,probe.range)*smooth(-.39,.11,low-probe.range)
      dip=Math.max(dip,weight*roof*Math.min(.85,1.02-low))
    }
    if(dip===0)return 0
    const base=Math.max(groundAt(eye.x,-eye.z),riverSurface(eye.x,-eye.z))
    return clamp(eye.y-base-.32,0,dip)
  }
  return place
}
