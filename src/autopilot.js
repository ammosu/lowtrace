import { clamp,smooth,wrap,rad } from './math.js'
import { pitchFor } from './flight.js'
import { lineX,LAND,PULL } from './terrain.js'
import { routeHeight } from './lines.js'

// Track the route with preview to account for suit and bank lag.
// Like a player, this controller only commands normalised stick inputs.
export function follow(s,i=0,track) {
  if(s.phase==='ready')return {launch:true}
  if(s.phase==='canopy')return flyCanopy(s,track?.landingX)
  if(s.phase!=='flight')return {}
  if(s.d>=PULL)return {deploy:true}
  const d=s.d, v=s.speed
  if(s.t<6.5)return {pitch:0,steer:0}
  const ahead=v*Math.cos(s.angle)
  const along=ahead*Math.cos(s.heading)
  const X=track?.x||lineX,Y=track?.y||routeHeight
  const x=X(i,d)
  const a=X(i,d-5), b=X(i,d+5)
  const preview=d+along*.31
  const bend=(X(i,preview+15)-2*X(i,preview)+X(i,preview-15))/225
  const dx=(b-a)*.1
  const offset=x-s.x
  const angle=wrap(Math.atan(dx)-s.heading)
  const side=bend*along*along/Math.sqrt(1+dx*dx)+offset*.68+angle*ahead*1.35
  const y=Y(i,d)
  const pathSlope=(Y(i,d-4)-Y(i,d+4))*.125
  const rise=Y(i,d+10)+Y(i,d-10)-2*y
  const hp=Math.atan(pathSlope*Math.cos(s.heading))
  const command=hp+clamp((s.y-y)*.82/v,-.29,.38)-rise*.008*along*Math.cos(s.heading)*Math.cos(hp)**2
  const steer=clamp(Math.atan2(side,Math.max(5,9.81*Math.cos(s.angle)+rise*.01*along*along))/(71*rad),-1,1)
  return {steer,pitch:pitchFor(command)}
}

function flyCanopy(s,x=LAND.x) {
  const target=Math.atan2(x-s.x,LAND.d-s.d)
  return {steer:clamp(wrap(target-s.heading)*1.4,-1,1),flare:s.agl<3.25}
}

// Lower the target for reproducible clearance tests. This deliberately
// leaves the launch and the final approach alone.
export function lowTrack(offset) {
  return offset?{y:(i,d)=>routeHeight(i,d)-offset*smooth(195,370,d)*smooth(6840,6600,d)}:null
}
