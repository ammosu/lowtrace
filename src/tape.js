import { clamp, mix, smooth, wrap } from './math.js'
import { DT, newPilot } from './flight.js'
import { zoneAt } from './terrain.js'
import { lines } from './lines.js'

const phases = ['ready','flight','opening','canopy','landed','impact']
const zero = newPilot(0)
const varying = ['speed','angle','heading','bank','roll','pitch','steer','stall','alpha',
  'flare','brakes','inflation','agl','near','pan','mult','shake','sink','forward','formation','drag','lift']
const fixed = ['t','x','y','d','phase','suit','zone','back','tricks','cause','lastBrush','brushBank',
  'rest','pullHeight','pullTime','pullDistance','startSink','startForward','rotating','flareTime']
const epsilon = 1e-8

// Keep the last tick on both sides of a discontinuity. A flare, an impact
// and the first frame of the canopy must not bleed into the preceding shot.
function boundary(a,b) {
  return a.phase!==(b.phase??zero.phase) || a.zone!==(b.zone??zero.zone) || a.lastBrush!==b.lastBrush ||
    !!a.rotating!==!!b.rotating || !!a.back!==!!b.back || (a.flareTime>=0)!==(b.flareTime>=0)
}

function bends(a,s,b,limit) {
  const u=(s.t-a.t)/(b.t-a.t)
  return Math.abs(s.agl-mix(a.agl,b.agl,u))>limit || Math.abs(s.near-mix(a.near,b.near,u))>limit
}

function write(row,s,previous) {
  for (const key of fixed) row[key]=s[key]??zero[key]
  for (const key of varying) row[key]=s[key]??zero[key]??0
  row.phaseTime=s.phaseTime??s.t
  row.landing=s.landing && {...s.landing}
  if (previous) {
    // The simulation returns roll to 0 or pi after every trick. Preserve
    // the accumulated rotation so reverse seeks and left rolls also work.
    for (const key of ['roll','heading']) {
      const delta=row[key]-previous[key]
      if (Math.abs(delta)>Math.PI) row[key]=previous[key]+wrap(delta)
    }
  }
}

function copy(s) {
  return {...s,landing:s.landing && {...s.landing}}
}

function preceding(frames,t) {
  let lo=0, hi=frames.length
  while (lo+1<hi) {
    const m=(lo+hi)>>>1
    if (frames[m].t<=t+epsilon) lo=m
    else hi=m
  }
  return lo
}

// Cubic Hermite with the endpoint velocities as tangents. Fall back to
// the chord if an endpoint was snapped, for example on touching down.
function position(a,b,va,vb,u,span) {
  const distance=b-a
  const p=span*va-distance, q=span*vb-distance
  const bend=Math.abs(p+q)<.012+.1*Math.abs(distance) ? u*(1-u)*mix(p,-q,u) : 0
  return mix(a,b,u)+bend
}

function sample(frames,t) {
  if (!frames.length) return null
  if (!(t>frames[0].t)) return copy(frames[0])
  const i=preceding(frames,t), a=frames[i], b=frames[i+1]
  const s=copy(a)
  if (!b || t<=a.t+epsilon) return s
  const span=b.t-a.t, u=(t-a.t)/span
  const va=a.speed*Math.cos(a.angle), vb=b.speed*Math.cos(b.angle)
  s.t=t
  s.x=position(a.x,b.x,va*Math.sin(a.heading),vb*Math.sin(b.heading),u,span)
  s.d=position(a.d,b.d,va*Math.cos(a.heading),vb*Math.cos(b.heading),u,span)
  s.y=position(a.y,b.y,-a.speed*Math.sin(a.angle),-b.speed*Math.sin(b.angle),u,span)
  for (const key of varying) s[key]=mix(a[key],b[key],u)
  // Interpolate up to the bank just before the contact impulse.
  if(b.lastBrush!==a.lastBrush&&b.brushBank)s.bank+=u*b.brushBank
  s.phaseTime=a.phase===b.phase ? mix(a.phaseTime,b.phaseTime,u) : a.phaseTime+t-a.t
  if (a.flareTime>=0 && b.flareTime>=0) s.flareTime=mix(a.flareTime,b.flareTime,u)
  if (a.rotating) s.rotating=mix(a.rotating,b.rotating||0,u)
  return s
}

// A time trial needs only a flying figure, not the full replay mix. Keep
// one pose per tenth of a second, plus both sides of every state change.
// Each row is [seconds, x, y, d, speed, heading, angle, bank, roll, pose, status].
// Positions and speed are in centimetres. Angles are in 1/10000 radian.
function encode(frames) {
  const rows=[]
  let last=0
  const control=x=>Math.round(clamp(x,-1,1)*63)+63
  const round=x=>Math.round(x)||0
  for (let i=0;i<frames.length;i++) {
    const s=frames[i]
    if (i && i+1<frames.length && s.phase!=='opening' && s.t-frames[last].t<.1-epsilon &&
        !boundary(frames[i-1],s) && !boundary(s,frames[i+1]) && !bends(frames[last],s,frames[i+1],.12)) continue
    last=i
    const pose=control(s.pitch) | (control(s.steer)<<7) | (Math.round(clamp(s.alpha/1.5)*127)<<14) |
      (Math.round(clamp(s.stall)*31)<<21) | (Math.round(clamp(s.flare)*31)<<26) | (+s.back<<31)
    // The low 11 bits hold phase, suit and inflation. Use ordinary
    // arithmetic above them so the clock survives beyond 32 bits.
    const age=Math.round(s.phaseTime/DT)
    const height=Math.round(clamp(s.agl*100,0,99999))
    const status=((age*100000+height)*64+Math.round(clamp(s.inflation)*63))*32+
      s.suit*8+phases.indexOf(s.phase)
    const t=i===0 || i===frames.length-1 || boundary(frames[i-1],s) ? s.t : Math.round(s.t*1e6)/1e6
    rows.push([t,round(s.x*100),round(s.y*100),round(s.d*100),round(s.speed*100),
      round(s.heading*1e4),round(s.angle*1e4),round(s.bank*1e4),round(s.roll*1e4),pose,status])
  }
  return rows
}

export function decodeGhost(rows) {
  if (!Array.isArray(rows) || rows.length<2) return null
  const frames=[]
  let last=-Infinity
  for (const row of rows) {
    if (!Array.isArray(row) || row.length!==11 || !Number.isFinite(row[0])) return null
    for (let i=1;i<11;i++) if (!Number.isSafeInteger(row[i])) return null
    const [t,x,y,d,v,yaw,angle,bank,roll,pose,status]=row
    const phase=phases[status%8], suit=(status>>3)&3
    if (t<=last || status<0 || !phase || suit>2 || pose!==(pose|0)) return null
    last=t
    const depth=Math.floor(status/2048)
    const s=newPilot(y/100,suit)
    Object.assign(s,{t,x:x/100,d:d/100,speed:v/100,heading:yaw/1e4,angle:angle/1e4,
      bank:bank/1e4,roll:roll/1e4,pitch:((pose&127)-63)/63,steer:((pose>>7&127)-63)/63,
      alpha:(pose>>14&127)*1.5/127,stall:(pose>>21&31)/31,flare:(pose>>26&31)/31,
      back:pose<0,inflation:(status>>5&63)/63,agl:(depth%100000)/100,phase,
      phaseTime:Math.floor(depth/100000)*DT,zone:zoneAt(d/100)})
    s.forward=s.speed*Math.cos(s.angle)
    s.sink=s.speed*Math.sin(s.angle)
    s.formation=s.lift=s.drag=0
    frames.push(s)
  }
  return {start:frames[0].t,end:last,sample:t=>sample(frames,t)}
}

const clearance = s => Math.min(s.agl,s.near)

// Find the low points of the flight and the middle of rolls. Prefer
// distinct approaches over half a dozen minima on the same stretch of ice.
function highlights(frames,until) {
  const candidates=[]
  let closest
  for (let i=1;i<frames.length;i++) {
    const s=frames[i], before=frames[i-1]
    if (s.t>=until) break
    if (s.phase!=='flight' || s.speed<20 || s.t<frames[0].t+.35) continue
    const gap=clearance(s)
    if (s.rotating && !before.rotating) {
      let j=i
      while (frames[j+1]?.rotating) j++
      const focus=frames[(i+j)>>>1]
      candidates.push({focus,weight:4.4,trick:true})
    }
    if (gap>=9) continue
    if (!closest || gap<clearance(closest)) closest=s
    if (gap>clearance(before) || (frames[i+1] && gap>=clearance(frames[i+1]))) continue
    const left=frames[preceding(frames,s.t-.85)], right=frames[preceding(frames,s.t+.85)]
    const relief=clamp((Math.min(clearance(left),clearance(right))-gap)/12)
    const weight=3*smooth(9,.2,gap)+relief+(s.near<s.agl ? 1 : 0)+.25*clamp(s.speed/70)
    candidates.push({focus:s,weight})
  }
  if (closest) candidates.push({focus:closest,weight:10,nearest:true})
  const chosen=[]
  for (const shot of candidates.sort((a,b)=>b.weight-a.weight)) {
    if (!chosen.some(p=>Math.abs(p.focus.t-shot.focus.t)<(shot.trick ? 5.4 : 8.6))) chosen.push(shot)
  }
  return chosen.sort((a,b)=>a.focus.t-b.focus.t)
}

// Build the edit once from the whole run. A fixed camera always receives
// exactly the same anchor throughout its shot, even when scrubbing backwards.
function edit(frames,card) {
  const start=frames[0].t, end=frames.at(-1).t
  const opening=frames.find(s=>s.phase==='opening')?.t
  const canopy=frames.find(s=>s.phase==='canopy')?.t
  const until=opening??canopy??end
  const cuts=[]
  let cursor=start, choice=0, passes=0
  function add(to,cam,anchor,slow=1,width=.58) {
    if (to<=cursor) return
    cuts.push({t:cursor,cam,anchor,slow,width})
    cursor=to
  }
  function fill(to,cameras,pace,next) {
    if (to-cursor<.8 && cuts.length) {
      cursor=to
      return
    }
    const count=Math.max(1,Math.round((to-cursor)/pace))
    const span=(to-cursor)/count
    for (let j=0;j<count && to>cursor;j++) {
      const finish=j+1===count ? to : cursor+span
      const anchor=sample(frames,(cursor+finish)*.5)
      let cam
      do {
        cam=cameras[choice++%cameras.length]
      } while (cam===cuts.at(-1)?.cam || (j===count-1 && cam===next) ||
        (cam==='belly' && anchor.agl<1.6) ||
        (cam==='tele' && (anchor.d>4130&&anchor.d<6550 || anchor.d>2310&&anchor.d<3590)))
      add(finish,cam,anchor)
    }
  }
  const flying=['chase','pole','helmet','drone','belly','tele','helmet','chase','pole','drone']
  const moments=highlights(frames,until)
  for (const {focus,nearest,trick} of moments) {
    const gap=clearance(focus)
    let cam='drone'
    if (!trick) {
      cam=(nearest || passes%3===0) && focus.agl<15 ? 'ground' :
        focus.near<focus.agl || passes%2===1 ? 'helmet' : 'pole'
      passes++
    }
    const fixed=cam==='ground'
    const entry=Math.max(cursor,focus.t-(fixed ? 1.48 : 1.92))
    const exit=Math.min(until,focus.t+(fixed ? 1.21 : 1.73))
    fill(entry,flying,4.37,cam)
    const rate=trick ? .49 : mix(.77,.28,smooth(9,.25,gap))
    add(exit,cam,focus,rate,fixed ? .48 : .66)
  }
  fill(until,flying,4.37,opening!=null ? 'drone' : null)
  if (opening!=null) {
    const finish=canopy??end
    add(finish,'drone',sample(frames,Math.min(finish,opening+1.2)),.57,.52)
  }
  if (canopy!=null) {
    choice=0
    const touchdown=frames.find(s=>s.phase==='landed')
    const approach=touchdown ? Math.max(cursor,touchdown.t-2.33) : end
    // Leave the camera on the pilot during an accelerated high descent.
    if(approach-cursor>40)add(approach-6,'chase',sample(frames,canopy+2))
    fill(approach,['chase','tele','helmet','drone','pole'],4.95)
    if (touchdown) add(end,'ground',touchdown,.65,.57)
  }
  if (!cuts.length) cuts.push({t:start,cam:'chase',anchor:frames[0],slow:1,width:1})
  const director=t=>{
    const shot=cuts[preceding(cuts,t)]
    const distance=Math.abs(t-shot.anchor.t)
    const rate=mix(shot.slow,1,smooth(.085,shot.width,distance))
    return {cam:shot.cam,anchor:copy(shot.anchor),rate}
  }

  // The short edit shares the same slow motion and anchor points. Keep one
  // pass per part of the mountain so the icefall cannot crowd out the gorge.
  const selected=new Map()
  for(const m of moments){
    const zone=m.trick?'trick':m.focus.zone
    if(!selected.has(zone)||selected.get(zone).weight<m.weight)selected.set(zone,m)
  }
  const reel=[]
  function keep(t,left,right,kind,value=0){
    const from=Math.max(t-left,start),to=Math.min(t+right,end)
    if(to>from)reel.push({from,to,t,kind,value})
  }
  const gates=[]
  for(const mark of card?.marks||[]){
    if(!mark.hit||mark.t<start||mark.t>until)continue
    const gate=lines[card.line]?.features[mark.index]
    if(!gate)continue
    gates.push({gate,t:mark.t})
    // Preserve a successful tunnel or bridge, even if the snow pass in
    // that zone was closer. These clips are best seen looking forward.
    if(['arch','bridge','cable'].includes(gate.kind)){
      const focus=sample(frames,mark.t)
      const i=focus.zone,prior=selected.get(i)
      const key=prior?.nearest&&Math.abs(prior.focus.t-mark.t)>4?mark:i
      if(key===i&&prior?.nearest)continue
      selected.set(key,{focus,gate})
    }
  }
  if(start<1&&until>3)keep(start+1.6,1.6,1.55,'exit')
  for(const m of selected.values()){
    const s=m.focus
    keep(s.t,1.32,1.17,m.trick?'roll':m.nearest?'closest':'pass',Math.max(0,clearance(s)))
    const clip=reel.at(-1)
    const gate=m.gate||gates.find(g=>Math.abs(g.t-s.t)<1.75)?.gate
    if(clip.kind==='pass'&&gate)clip.title=[gate.name,gate.zh]
    if(m.gate)clip.cam=gate.kind==='cable'?'chase':'helmet'
  }
  if(opening!=null)keep(Math.min(end,opening+1.23),1.9,1.72,'pull')
  const touchdown=frames.find(s=>s.phase==='landed')
  if(touchdown)keep(touchdown.t,2.32,Math.max(0,end-touchdown.t),'landing')
  else keep(end,3.2,0,frames.at(-1).phase==='impact'?'impact':'finish')
  reel.sort((a,b)=>a.t-b.t)
  const closest=reel.findIndex(c=>c.kind==='closest')
  if(closest>0&&reel[closest-1].kind==='pass'&&director(reel[closest-1].t).cam==='ground')reel[closest-1].cam='pole'
  let last
  for(const clip of reel){
    let cam=clip.cam||director(clip.t).cam
    if(cam===last&&clip.kind==='pass')cam=clip.cam=cam==='helmet'?'chase':'pole'
    last=cam
  }
  for(let i=1;i<reel.length;i++){
    const a=reel[i-1],b=reel[i]
    if(a.to>b.from)a.to=b.from=(a.t+b.t)*.5
  }
  director.reel=reel.filter(x=>x.to>x.from)
  return director
}

export function createTape() {
  const frames=[]
  let keep=false, director=null, card=null
  function push(s) {
    if (!Number.isFinite(s.t)) return
    card=s.score
    let last=frames.at(-1)
    if (last && s.t<last.t-epsilon) {
      frames.length=0
      last=null
    }
    const event=!!last && boundary(last,s)
    const duplicate=last && s.t<=last.t+epsilon
    // A crevasse lip or a wire may pass in less than 1/30 s. Preserve
    // an extra point when interpolation would smooth out that near miss.
    if (last && !keep && !event && !duplicate) {
      keep=bends(frames.at(-2),last,s,.08)
    }
    const replace=last && (duplicate || (!keep && !event))
    // Only the tail is provisional. Updating it every tick guarantees an
    // exact endpoint when a replay ends between two keyframes.
    if (!replace) frames.push({})
    const previous=frames.at(-2)
    write(frames.at(-1),s,previous)
    // Alternate four and five ticks, leaving room for the extra detail.
    keep=!previous || event || (duplicate && keep) || s.t-previous.t>=(4+frames.length%2)*DT-epsilon
    director=null
  }
  return {
    push,
    get start(){return frames[0]?.t??0},
    get end(){return frames.at(-1)?.t??0},
    get length(){return frames.length},
    sample:t=>sample(frames,t),
    encode:()=>encode(frames),
    reel(){
      if(!frames.length)return []
      director ||= edit(frames,card)
      return director.reel.map(x=>({...x}))
    },
    cut(t) {
      if (!frames.length) return {cam:'chase',rate:1,anchor:null}
      director ||= edit(frames,card)
      return director(clamp(t,frames[0].t,frames.at(-1).t))
    }
  }
}
