import { clamp,mix,smooth } from './math.js'

// A shared, metre-scale canopy. This frame is relative to the pilot,
// before the line set banks and rotates into the direction of travel.
export function foilFrame(frame,q,t,steer,flare,fall=0) {
  const deploy=smooth(.57,1.23,q)
  const swing=Math.sin(fall*Math.PI)
  const slack=smooth(.083,.836,fall)
  const bloom=smooth(.814,1.605,q)*(1-.92*fall)
  const tilt=.77*(1-smooth(.71,1.68,q))+.028*Math.sin(2.6*t)+.072*flare+.305*swing
  frame.t=t
  frame.flare=flare
  frame.steer=steer
  frame.emerge=smooth(.56,.704,q)
  frame.crumple=.113+.887*smooth(.656,.979,q)
  frame.cast=.267*smooth(.577,.736,q)*smooth(1.076,.736,q)
  frame.fall=fall
  frame.swing=swing
  frame.slack=slack
  frame.bloom=bloom
  frame.elevation=Math.cos(tilt)
  frame.azimuth=Math.sin(tilt)
  frame.curl=.12*Math.sin(3.7*t)
  frame.span=(.093+4.27*Math.pow(bloom,1.18))*(1+.06*Math.sin(q*12)*(1-smooth(1.42,2.06,q)))+1.51*fall
  frame.chord=.108+2.67*Math.sqrt(bloom)+.62*fall+.16*(1-frame.crumple)
  frame.rise=mix(.45+deploy*5.91,-.87,fall)
  frame.drift=.21-.28*flare+2.04*fall+.49*swing
  return frame
}

// face is +1 above, −1 below and 0 for the contact surface midway
// between the skins. u and v each run from zero to one.
export function foilPoint(out,f,u,v,face) {
  const {t,span,chord,elevation,azimuth,rise,bloom,crumple,cast,
    flare,steer,drift,curl,fall,swing,slack}=f

  const side=u*2-1, mag=Math.abs(side)
  const brake=clamp(flare+steer*side*.89)*smooth(.65,1,v)
  const ribs=Math.pow(Math.abs(Math.sin(14*Math.PI*u)),.56)
  const camber=Math.sin(Math.PI*(v*.82+.18))
  const ripple=Math.sin(39*u+8*v+t*11)
  const r=bloom*(.165+.102*ribs)*Math.pow(Math.max(0,camber),.64)
  const crease=Math.sin(60*u+7*v)
  const wrinkle=(1-bloom)*(.144*crease+.158*ripple)*crumple*(1-slack)
  let x=span*side*(.986+.014*camber)-3.17*fall+cast
  let h=rise-bloom*1.37*mag*mag+.224*camber*bloom+r*face+wrinkle
    -.54*brake+.012*ripple-.13*curl*v-.96*side*swing
  let z=chord*((v-.57)*(1-.12*mag*mag)+.041*mag)-.17*brake+.46*fall*side
  if(slack){
    // The trailing corner settles first. The rest slips sideways and
    // gathers in deeper lobes where the falling fabric doubles back.
    const lobe=Math.sin(7.8*u+1.64*v+1.01*Math.cos(11*u-3*v))
    const furrow=34.5*u+2.45*Math.sin(9*u-4.2*v)+3.7*v+.94*slack
    const ridge=Math.sin(furrow)
    const pleat=Math.sin(67*u-8*v+3.8*lobe)
    x+=slack*(.115*lobe+.043*ridge-.124*v+.014*pleat)
    z+=slack*(.181*lobe+.12*Math.sin(10*u-2*v)+.048*pleat)
    h+=slack*((.108-.054*fall)*lobe+(.117-.041*fall)*ridge+.039*pleat+.054*Math.sin(16*v+9*u)
      +.082*camber-.092-.217*swing*v)
  }
  out.set(x,h*elevation-z*azimuth,h*azimuth+z*elevation+drift)
  return out
}
