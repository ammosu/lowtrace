import { smooth,clamp,mix } from './math.js'
import { height } from './terrain.js'
import { follow } from './autopilot.js'

// The keys are digital. Reserve fine control for brief taps and reach full
// travel on a held key. The suit is more sensitive to diving than pulling.
export function manualPitch(key,direction,t){
  if(!direction){key.sign=0;return 0}
  if(direction!==key.sign){key.since=t;key.sign=direction}
  return direction*mix(direction<0?.42:.56,1,smooth(0,.15,t-key.since))
}

// Predict the clearance at two points on the current velocity vector.
// The safety cue is independent of the route. It works in free flight too.
export function predict(s) {
  const vx=s.speed*Math.cos(s.angle)*Math.sin(s.heading)
  const vd=s.speed*Math.cos(s.angle)*Math.cos(s.heading)
  const vy=s.speed*Math.sin(s.angle)
  const clearance=t=>s.y-vy*t-height(s.x+vx*t,s.d+vd*t)
  const h=clearance(.58)
  const h2=clearance(1.14)
  return Math.min(h,h2)
}

export function assist(s,u,level,line=0) {
  s.coached=level===2&&line>=0
  if(!level||s.phase!=='flight')return u
  let gap=s.t>5?predict(s):100
  if(s.t>6) {
    const reach=1.7*s.speed
    const dx=reach*Math.cos(s.angle)*Math.sin(s.heading)
    const dd=reach*Math.cos(s.angle)*Math.cos(s.heading)
    const future=s.y-reach*Math.sin(s.angle)-height(s.x+dx,s.d+dd)
    gap=Math.min(gap,future+3)
  }
  // A shallow positive prediction can still put the low wing in the
  // snow as a turn tightens. Hold the recovery through the bottom.
  const near=smooth(3.6,2.1,s.agl)*smooth(2.2,1.1,gap)
  let pitch=u.pitch||0,steer=u.steer||0
  // Bank and pitch commands remain physical. The soft floor only requests
  // extra lift, and can't rescue a steep or sustained dive.
  const guided=s.coached
  if(guided&&s.d<6920) {
    const trim=follow(s,line)
    const margin=clamp((11-s.agl)*.052,0,.39)
    pitch=mix((trim.pitch||0)+margin,pitch,.44+.18*Math.abs(pitch))
    steer=mix(clamp((trim.steer||0)*71/56,-1,1),steer,.41+.18*Math.abs(steer))
  }
  const danger=smooth(3,-2,gap)
  // Ease out of a pull gradually if the next shoulder still fills the glide path.
  const reserve=smooth(4.5,1,s.agl)*smooth(2.1,-.25,gap)
  if(pitch>=0)pitch=Math.max(pitch,s.pitch*Math.max(reserve*.94,near*.95))
  const protection=(guided?.98:.82)*(1-.52*Math.max(0,-pitch))
  pitch=mix(pitch,Math.max(pitch,clamp((3-gap)*.093+.095)),danger*protection)
  return {...u,pitch:pitch*smooth(6.3,8.2,s.t),steer:steer*smooth(3.6,6.4,s.t),assist:true}
}
