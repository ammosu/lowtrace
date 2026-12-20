import { clamp, mix, smooth, damp, sq, TAU, rad } from './math.js'

export const DT = 1/120
export const G = 9.81
export const OPEN_TIME = 2.4

// Coordinates are metres. Heading turns right from downhill. Positive angle is a dive.
// Pulling back requests a shallower path. The pilot trims the angle of attack to
// pursue it, subject to dynamic pressure, suit travel, lag and separation.
export function newPilot(y, suit=0) {
  return {
    t:0, phase:'ready', phaseTime:0, x:0,d:0,y,speed:0, angle:0,heading:0,
    bank:0,roll:0,rotating:0,back:false,pitch:0,steer:0,stall:0,flare:0,
    inflation:0,alpha:0,agl:1,suit,zone:0,near:100,pan:0,mult:1,shake:0
  }
}

export function launch(s) {
  s.phase = 'flight'
  s.phaseTime = s.t = 0
  s.speed = 6
  s.angle = -.12
}

export function trick(s, back=false, sign=1) {
  if (s.phase!=='flight' || s.rotating || s.inflation<.95 || s.speed<31) return false
  s.halfRoll=back
  s.rotating = sign * (back ? Math.PI : TAU)
  return true
}

export function targetAngle(pitch) {
  return .344 - pitch * (pitch<0 ? .59 : .30)
}

export function pitchFor(angle) {
  return clamp((.344-angle)/(angle>.344 ? .59 : .30),-1,1)
}

export function stepFlight(s, u, dt=DT) {
  s.t+=dt
  s.phaseTime+=dt
  const v = s.speed, bankLimit = (u.assist?56:71)*rad
  const agility = [1,.94,1.15][s.suit] || 1
  const area = [1,1.07,.92][s.suit] || 1
  const reserve = smooth(31,40,v)
  const deploying = smooth(.2,2.95,s.phaseTime)
  s.inflation = deploying*smooth(3,28,v)
  s.steer = damp(s.steer,clamp(u.steer||0,-1,1),12,dt)
  s.bank = damp(s.bank,s.steer*bankLimit*s.inflation,4.8*agility,dt)
  const pull = clamp(u.pitch || 0,-1,u.assist ? mix(-.12,1,reserve) : 1)
  s.pitch = damp(s.pitch,pull,8.8,dt)
  s.flare = damp(s.flare, u.flare && (!u.assist || v>34) ? 1 : 0,6,dt)
  if (s.rotating) {
    const delta = Math.sign(s.rotating)*Math.min(Math.abs(s.rotating),dt*4.5*agility)
    s.roll+=delta
    s.rotating-=delta
    if (!s.rotating) {
      s.back=Math.cos(s.roll)<0
      s.roll=s.back?Math.PI:0
      s.tricks=(s.tricks||0)+1
    }
  }
  const q = .0068*v*v*area
  const cosB = Math.cos(s.bank)
  const desired = targetAngle(s.pitch)-s.flare*.29
  const weight = G*Math.cos(s.angle)
  const correction = (s.angle - desired)*v*1.55
  // Raising the low shoulder tilts the lift vector. A hard turn also adds drag.
  const demand = (weight+correction)/(Math.max(.46,cosB)*q)
  const overPull = s.pitch>.58 || s.flare>.45
  const separate = smooth(36,28,v) * +overPull * smooth(4,5,s.phaseTime)
  s.stall = damp(s.stall,separate,separate>s.stall?3.5:1.55,dt)
  const cl = clamp(demand,.115,mix(.53,1.24,smooth(3.8,5.8,s.phaseTime)))
  s.alpha = damp(s.alpha,cl,9*agility,dt)
  const c = s.alpha
  const lift = q*c*s.inflation*(1-.68*s.stall)*(s.rotating?.71:(s.back?.955:1))
  const drag = q*(.087+.245*c*c+.00135*sq(Math.max(0,v-61))+.027*sq(s.bank)+.22*s.stall+
                    (s.back?.044:0)+(s.rotating?.09:0)+.07*s.flare)
  const rate = (weight - lift*cosB)/v
  const nextAngle=clamp(s.angle+dt*rate,-.64,1.492)
  const angle = (s.angle+nextAngle)*.5
  const headingRate = lift*Math.sin(s.bank)/(v*Math.max(.32, Math.cos(angle)))
  const heading = s.heading+headingRate*dt*.5
  // Trapezoidal distance and midpoint direction make the specific energy loss
  // exactly drag times distance (apart from floating point roundoff).
  const nextSpeed=Math.max(1,v+(G*Math.sin(angle)-drag)*dt)
  const ds = (v+nextSpeed)*.5*dt, travel=ds*Math.cos(angle)
  s.d+=travel*Math.cos(heading)
  s.x+=travel*Math.sin(heading)
  s.y-=ds*Math.sin(angle)
  s.heading+=headingRate*dt
  s.angle=nextAngle
  s.speed=nextSpeed
  s.drag=drag
  s.lift=lift
  s.shake*=Math.exp(-dt*4)
}
