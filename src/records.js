import { clamp } from './math.js'
import { lines } from './lines.js'

const KEY='lowtrace.profile.1'
const defaults={
  lang:'en',quality:2,sound:.77,music:.27,cam:'chase',assist:1,guide:true,wingmen:false,
  invert:false,sensitivity:1,distortion:.52,cameraRoll:.74,shake:.48,mouse:true,steady:false,
  suit:0,light:0,line:0,mode:'score',touch:false
}
export function freshProfile() {
  return {
    settings:{...defaults}, flights:0,landings:0,best:[0,0,0],times:[0,0,0],
    medals:[0,0,0],cup:[0,0,0],school:false, distance:0,features:0,record:0,
    log:lines.map(route=>route.features.map(()=>({attempts:0,hits:0,low:0,speed:0})))
  }
}

export function readProfile(storage) {
  const p=freshProfile()
  try {
    const data=JSON.parse(storage.getItem(KEY))
    for(const key in p){
      if(key==='log'){
        p.log.forEach((line,i)=>line.forEach((row,j)=>{
          const mark=data.log?.[i]?.[j]
          if(!Number.isSafeInteger(mark?.attempts)||mark.attempts<=0)return
          row.attempts=mark.attempts
          if(!Number.isSafeInteger(mark.hits)||mark.hits<=0||mark.hits>row.attempts)return
          row.hits=mark.hits
          if(Number.isFinite(mark.low)&&mark.low>0&&mark.low<=lines[i].features[j].ceiling)row.low=mark.low
          if(Number.isFinite(mark.speed)&&mark.speed>0&&mark.speed<600)row.speed=mark.speed
        }))
        continue
      }
      if(Array.isArray(p[key])){
        for(let i=0;i<3;i++){
          const value=data[key]?.[i]
          if(!Number.isFinite(value)||value<0)continue
          if(key==='medals'&&(!Number.isInteger(value)||value>3))continue
          if(key==='cup'&&(!Number.isInteger(value)||value>6))continue
          p[key][i]=value
        }
      }else if(typeof p[key]==='number'&&Number.isFinite(data[key]))p[key]=Math.max(0,data[key])
    }
    p.school=data.school===true
    for(const [k,v] of Object.entries(defaults)){
      const value=data.settings?.[k]
      if(typeof value===typeof v&&(typeof v!=='number'||Number.isFinite(value)))p.settings[k]=value
    }
    validate(p.settings)
  } catch { /* Private or empty storage still permits a full session. */ }
  return p
}
export function validate(s){
  if(s){
    for(const [key,choices] of Object.entries({
      lang:['en','zh'],cam:['chase','helmet','pole','belly'],mode:['school','free','score','time','cup']
    }))if(!choices.includes(s[key]))s[key]=defaults[key]
    for(const name of ['quality','assist','suit','line','light'])s[name]=clamp(Math.round(s[name]),0,name==='light'?4:2)
    for(const name of ['sound','music','distortion','cameraRoll','shake'])s[name]=clamp(s[name])
    s.sensitivity=clamp(s.sensitivity,.35,2)
  }
  return s
}
// Settings belong to this tab, but a second open tab must never cost
// the pilot a better time, a podium, a medal or an unlock.
export function syncProgress(storage,p) {
  const other=readProfile(storage)
  for(const k of ['flights','landings','distance','features','record'])p[k]=Math.max(other[k],p[k])
  p.school||=other.school
  for(let i=0;i<3;i++){
    p.log[i].forEach((row,j)=>{
      const b=other.log[i][j]
      for(const k of ['attempts','hits','speed'])row[k]=Math.max(row[k],b[k])
      if(b.low&&(!row.low||b.low<row.low))row.low=b.low
    })
    for(const k of ['best','medals'])p[k][i]=Math.max(p[k][i],other[k][i])
    for(const k of ['times','cup']){
      const v=other[k][i]
      if(v&&(!p[k][i]||v<p[k][i]))p[k][i]=v
    }
  }
}
export function saveProfile(storage,p) {
  syncProgress(storage,p)
  try { storage.setItem(KEY,JSON.stringify(p));return true } catch {return false}
}

// Each reward has one legible milestone. Starting options are always available.
export function rewards(p) {
  const medals=p.medals.reduce((a,b)=>a+b,0)
  return {
    light:[true,p.features>=3,p.distance>=20000,p.landings>0,medals>=4],
    suit:[true,p.school||p.features>=8,medals>=2]
  }
}

export function record(p,s,mode,rank=0) {
  const line=s.score.line
  const value=s.score.result||0
  const race=s.score.raceTime
  p.flights++
  p.features+=s.score.passed
  p.distance+=Math.floor(s.score.furthest-(s.score.started||0))
  const landed=s.phase==='landed'&&s.landing?.miss<=160
  if(landed)p.landings++
  p.record=Math.max(p.record,s.score.peakSpeed)
  // Banked points survive a crash. Until a pilot finishes, compare
  // the number of features passed to the number actually reached.
  const card=s.score
  for(const m of card.marks){
    const row=p.log[line][m.index]
    row.attempts++
    if(!m.hit)continue
    row.hits++
    if(!row.low||m.agl<row.low)row.low=m.agl
    row.speed=Math.max(row.speed,m.kmh||0)
  }
  const onLine=card.onRoute||(s.phase==='impact'&&card.passed>0&&card.passed*2>=card.next)
  const best=onLine&&value>p.best[line]&&['score','cup'].includes(mode)
  if(best)p.best[line]=value
  const fastest=!!race&&mode==='time'&&(!p.times[line]||race<p.times[line])
  if(fastest)p.times[line]=race
  const place=mode==='cup'&&rank>0&&landed&&card.qualified&&(!p.cup[line]||rank<p.cup[line])
  if(place)p.cup[line]=rank
  if(mode==='score'||mode==='cup')p.medals[line]=Math.max(p.medals[line],s.score.medal||0)
  return {best,fastest,place}
}

function discardGhost(storage,line) {
  try { storage.removeItem(KEY+'.ghost.'+line) } catch {}
}

export function saveGhost(storage,line,frames,time,splits) {
  const data=time?{frames,time,splits}:frames
  try { storage.setItem(KEY+'.ghost.'+line,JSON.stringify(data));return true }
  catch {
    discardGhost(storage,line)
    return false
  }
}
export function saveRace(storage,p,line,race) {
  // Reserve room for the small profile first. A long flight can fill the
  // rest of the quota. The exact tape still works for the current session.
  let saved=saveProfile(storage,p)
  if(!saved){
    discardGhost(storage,line)
    saved=saveProfile(storage,p)
  }
  const {frames,time,splits}=race
  return saved&&p.times[line]===time&&saveGhost(storage,line,frames,time,splits)
}
export function readRace(storage,line,expected) {
  try {
    const data=JSON.parse(storage.getItem(KEY+'.ghost.'+line))
    const race=Array.isArray(data)?{frames:data}:data
    if(expected!=null&&race.time!==expected)return null
    const rows=race.frames
    if(!Array.isArray(rows)||rows.length<2||!rows.every(row=>Array.isArray(row)&&row.length===11&&row.every(Number.isFinite)))return null
    if(!Array.isArray(race.splits)||!race.splits.every(Number.isFinite))race.splits=[]
    return race
  }catch { return null }
}
export function readGhost(storage,line) {
  return readRace(storage,line)?.frames??null
}
