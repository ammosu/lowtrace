import { mix,smooth,clamp,damp,sq,wrap } from './math.js'
import { OPEN_TIME } from './flight.js'
import { LAND } from './terrain.js'

export function deploy(s) {
  s.phase='opening'
  s.phaseTime=0
  s.pullHeight=s.agl
  s.pullDistance=s.d
  s.pullTime=s.t
  s.sink=s.speed*Math.sin(s.angle)
  s.forward=s.speed*Math.cos(s.angle)
  s.startSink=s.sink
  s.startForward=s.forward
  s.rotating=0
  s.pullRoll=s.roll=wrap(s.roll)
  s.back=false
  s.flareTime=-1
  s.flareArmed=false
  s.brakes=0
}

export function stepCanopy(s,u,dt) {
  s.t+=dt
  s.phaseTime+=dt
  if(s.phase==='opening') {
    const t=s.phaseTime
    const shock=smooth(.92,1.61,t)
    s.shake=Math.exp(-sq((t-1.25)*5))
    // Unwind a back deployment before line stretch without snapping the horizon.
    s.roll=(s.pullRoll||0)*smooth(.72,0,t)
    s.bank=damp(s.bank,0,3,dt)
    s.steer=damp(s.steer,0,5,dt)
    if(!u.flare)s.flareArmed=true
    s.stall=0
    s.flare=0
    s.inflation=1-smooth(.27,1.4,t)
    s.forward=mix(s.startForward,11.4,shock)
    s.sink=mix(s.startSink+5*t,5.8,smooth(1,1.69,t))
    if(t>=OPEN_TIME) {
      s.phase='canopy'
      s.phaseTime=0
    }
  } else {
    s.shake=0
    s.steer=damp(s.steer,clamp(u.steer||0,-1,1),5,dt)
    if(!u.flare)s.flareArmed=true
    if(u.flare && s.flareArmed && s.flareTime<0)s.flareTime=0
    if(s.flareTime>=0)s.flareTime+=dt
    s.flare=smooth(0,.53,s.flareTime)*smooth(2.15,1.08,s.flareTime)
    s.bank=damp(s.bank,s.steer*.48,5,dt)
    s.heading+=1.75*s.bank*dt
    const brakes=s.brakes=damp(s.brakes,clamp(u.pitch||0,-1,1),5.5,dt)
    s.sink=5.8+sq(s.steer)*1.5-brakes*.48-s.flare*4.83
    s.forward=11.4-brakes*2.25-s.flare*7.8
  }
  s.angle=Math.atan2(s.sink,s.forward)
  s.speed=Math.hypot(s.sink,s.forward)
  s.y-=s.sink*dt
  s.x+=Math.sin(s.heading)*s.forward*dt
  s.d+=Math.cos(s.heading)*s.forward*dt
}

export function classifyLanding(s) {
  const miss=Math.hypot(LAND.x-s.x,LAND.d-s.d)
  const softness=clamp((6.2-s.sink)/5.2)
  const accuracy=clamp(1-miss/90)
  const grade=s.sink>6.8?'hard':s.sink>3.5?'rough':miss<=12?'bullseye':'soft'
  const points=grade==='hard'||miss>160||s.skipped?0:Math.round(2000*softness+4000*accuracy*(.25+.75*softness))
  return {miss,sink:s.sink,softness,accuracy,grade,points}
}

// Compress only uneventful high approaches. Each intervening fixed step
// still tests contact. The flare and short final always run in real time.
export function canopyRate(s) {
  if(s.phase!=='canopy'||s.agl<=10)return 1
  // Mountain pulls can glide above a falling slope for several minutes.
  // Speed up clear stretches, easing back as the field comes into range.
  const early=smooth(6770,6170,s.pullDistance)
  const high=smooth(850,2200,s.y)
  const long=smooth(20,90,s.phaseTime)
  const cruise=4.3+5*high+11*long*smooth(7160,6440,s.d)
  const clear=smooth(10,mix(37-14*long,17,high),s.agl)
  const surplus=Math.max(0,s.y-146)*smooth(6280,6840,s.d)
  const fast=early*cruise*clear+Math.min(23,surplus*.122)*smooth(10,24,s.agl)
  const length=smooth(20,35,s.phaseTime)*mix(smooth(72,116,s.agl),smooth(10,36,s.agl),early)
  // The stick is divided by the time scale before the two turn filters.
  // Limit its growth during opening so a held turn cannot snap sideways.
  const limit=Math.exp(clamp((s.phaseTime-.46)*.6,0,Math.log(28)))
  return Math.min(limit,1+Math.max(fast,3.65*length))
}


// Estimate the touchdown after levelling the wing, holding the current
// brakes and flaring at 3.25 m. The integral of the two steering filters
// includes the residual turn after the stick comes back to centre.
export function canopyAim(s){
  const trim=s.brakes||0
  const height=Math.max(0,s.y-1.06-.15*s.steer*s.steer)
  const time=height/(5.8-.48*trim)
  const yaw=s.heading+.35*(s.bank+.48*s.steer)*clamp(1-.34/Math.max(.01,time))
  const sin=Math.sin(yaw),cos=Math.cos(yaw)
  const reach=time*(11.4-2.25*trim)+1.12
  const offset=LAND.x-s.x,remain=LAND.d-s.d
  const ahead=cos*remain+sin*offset
  const across=cos*offset-sin*remain
  const long=reach-ahead
  const neutral=height*11.4/5.8+1.12-ahead
  const miss=Math.hypot(long,across)
  return {x:s.x+sin*reach,d:s.d+cos*reach,reach,ahead,across,long,neutral,miss}
}
