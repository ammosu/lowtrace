import { BOUNDS,lineX } from './terrain.js'
import { lines } from './lines.js'
import { clamp, smooth } from './math.js'

export const MEDALS = [[9000,22000,43000],[11500,27500,51000],[13000,32000,57000]]
export function requiredFeatures(line,gold=false) {
  return Math.ceil(lines[line].features.length*(gold?.8:.5))
}
export function medal(line,total) {
  return MEDALS[line].filter(threshold=>total>=threshold).length
}

export const TIME_PENALTY=8

export function raceSplits(card) {
  let missed=0
  return card.marks.map(m=>{
    if(!m.hit)missed++
    return m.t+TIME_PENALTY*missed
  })
}

export function scorecard(line=0) {
  return {
    line,furthest:0,total:0,banked:0,sector:0,zonePoints:[],samples:Array(71).fill(0),
    base:0,speed:0,formation:0,style:0,features:0,penalty:0,landing:0,
    passed:0,next:0,chain:0,bestChain:0,marks:[],tricks:0,lastTrick:-140,tricked:false,bonus:0,
    peakSpeed:0,lowest:Infinity,close:0,brushes:0,nearMisses:0,nearAt:-35
  }
}

// Rate per new metre. Multiplier growth follows the same proximity scale,
// and is computed against forward progress so a circle cannot build it.
export function proximity(h) {
  return 1/(1+(Math.max(0,h)/7)**1.42)
}
export function rate(h,mult=1) {
  return (.11+2.62*proximity(h))*mult
}

function earn(c,category,points) {
  c[category]+=points
  c.total+=points
  if(category!=='landing')c.samples[Math.min(70,Math.floor(c.furthest/100))]+=points
}

export function tally(s,contact,dt) {
  const c=s.score
  const delta=Math.max(0,Math.min(s.d,BOUNDS.at(-1))-c.furthest)
  if(contact==='brush'){
    c.brushes++
    earn(c,'penalty',-Math.min(c.total-c.banked,780*s.mult))
    c.chain=0
    s.mult=1
  }
  if(delta===0||s.t<3||s.phase!=='flight'){
    c.furthest=Math.max(c.furthest,s.d)
    c.tricks=s.tricks||0
    c.bonus=0
    s.mult=Math.max(1,s.mult-dt*.31)
    return
  }
  c.furthest=s.d
  c.peakSpeed=Math.max(c.peakSpeed,s.speed*3.6)
  if(s.t>=7)c.lowest=Math.min(c.lowest,s.agl)
  if(s.agl<5)c.close+=delta
  const zone=smooth(22,3,s.agl)
  s.mult=clamp(s.mult+delta*(zone*.0074-(1-zone)*.0058),1,s.coached?3:5)
  const gained=delta*rate(s.agl,s.mult)
  earn(c,'base',gained)
  earn(c,'speed',gained*smooth(42,69,s.speed)*.24)
  if(s.formation>0)earn(c,'formation',gained*s.formation*.18)
  if(s.back)earn(c,'style',gained*.32)
  if(s.near<2.8&&s.d>c.nearAt+45) {
    c.nearAt=s.d
    c.nearMisses++
    earn(c,'style',85*s.mult)
  }
  if(c.tricks!==(s.tricks||0)) {
    c.tricks=s.tricks||0
    c.bonus=0
    if(s.d>=c.lastTrick+105){
      c.lastTrick=s.d
      // The first rotation after each clean feature earns full value.
      // Keep the separate per-metre bonus while holding back flight.
      c.bonus=Math.round((s.halfRoll?135:270)*s.mult*(c.tricked?.2:1))
      c.tricked=true
      earn(c,'style',c.bonus)
    }
  }
  const f=lines[c.line]?.features[c.next]
  if(f&&s.d>=f.d) {
    const gap=f.kind!=='line'
    const offset=Math.abs(s.x-lineX(c.line,s.d))
    const hit=offset<=f.width&&s.agl<=f.ceiling
    c.chain=hit?c.chain+1:0
    c.bestChain=Math.max(c.bestChain,c.chain)
    const value=hit?Math.round((gap?1280:610)*(1+Math.min(5,c.chain-1)*.2)):0
    if(hit){earn(c,'features',value);c.passed++;c.tricked=false}
    c.marks.push({index:c.next,hit,value,t:s.t,agl:s.agl,offset,kmh:s.speed*3.6})
    c.next++
  }
  if(s.d>=BOUNDS[c.sector]){
    c.zonePoints.push(atRisk(c))
    c.banked=c.total
    c.sector++
    if(c.sector===BOUNDS.length)c.time=s.t
  }
}

// Differences of displayed totals preserve the last whole point when a
// bank and its remaining fraction would otherwise round in opposite ways.
export const atRisk=c=>Math.round(c.total)-Math.round(c.banked)

// Apportion the last few points to the rows with the largest fractions.
// This affects the receipt only. The model still earns fractional points.
export function roundedRows(rows) {
  const entries=rows.map(([name,value])=>[name,Math.floor(value)])
  const fractions=rows.map(([,v],i)=>({i,f:v-entries[i][1]})).sort((a,b)=>b.f-a.f)
  const extra=Math.round(fractions.reduce((sum,r)=>sum+r.f,0))
  for(let j=0;j<extra;j++)entries[fractions[j].i][1]++
  return entries
}

export function settle(s) {
  const c=s.score
  if(s.phase==='landed'){
    earn(c,'landing',s.landing.points)
    c.banked=c.total
  }
  c.result=Math.round(c.banked)
  c.dropped=atRisk(c)
  const inField=s.phase==='landed'&&s.landing.miss<=160
  c.onRoute=c.passed>=requiredFeatures(c.line)
  c.qualified=inField&&c.onRoute
  const ceiling=c.passed>=requiredFeatures(c.line,true)?3:2
  c.medal=c.qualified?Math.min(ceiling,medal(c.line,c.result)):0
  if(c.time&&inField){
    c.raceTime=c.time+TIME_PENALTY*(lines[c.line].features.length-c.passed)
  }
}
