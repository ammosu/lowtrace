import { manualPitch } from '../src/assist.js'
import { timeString } from '../src/locale.js'
import { testSchool } from './school.mjs'
import { testFormation } from './formation.mjs'
import { testCup } from './cup.mjs'
import { testApproach } from './landing.mjs'
import { testLookout } from './lookout.mjs'
import { testTape } from './tape.mjs'
import assert from 'node:assert/strict'
import { follow } from '../src/autopilot.js'
import { createRun,step } from '../src/sim.js'
import { DT,G,newPilot,launch,stepFlight,trick } from '../src/flight.js'
import { groundAt,height,STEP,LAND,riverX,waterLevel } from '../src/terrain.js'
import { CELL,X0,D0,WIDTH,ROWS } from '../src/relief.js'
import { lines,routePoint } from '../src/lines.js'
import { measure,checkEntries } from '../tools/fly.mjs'
import { sampleKeys } from '../tools/handling.mjs'
import { report } from '../tools/beginner.mjs'
import { createWorld } from '../src/world.js'
import { random } from '../src/math.js'
import { classifyLanding,canopyRate } from '../src/canopy.js'
import { record,readProfile,saveProfile,freshProfile,readGhost,saveGhost,saveRace,readRace } from '../src/records.js'
import { contact,objectDistance,probeObjects,makeIndex } from '../src/contact.js'
import { rate,tally,settle,raceSplits,roundedRows,atRisk } from '../src/score.js'

let passed=0
function check(label,test) {
  test()
  passed++
  console.log('OK',label)
}
const rng=random(212)
const world=createWorld()
testLookout(check,world)
testApproach(check)
check('an early opening against a steep rock slope cannot count as a landing',()=>{
  const s=createRun()
  while(s.t<49)step(s,follow(s,0),world)
  while(s.t<60&&s.phase!=='impact')step(s,{deploy:true,pitch:1,steer:1},world)
  assert.equal(s.phase,'impact')
  assert.equal(s.cause,'slope')
  assert.equal(s.landing,undefined)
})
check('covered span has a solid deck, rafters and an open river channel',()=>{
  const q={}
  for(const y of [.10,4,6]){
    probeObjects(world.grid,riverX(7642),y,7642,q)
    assert.ok(q.range<.05&&q.kind==='timber')
  }
  for(let d=7600;d<=7690;d+=.5){
    probeObjects(world.grid,riverX(d),waterLevel(d)+5,d,q)
    assert.ok(q.range>4)
  }
})
check('grazing herd has contact but leaves room for the landing and rollout',()=>{
  const q={}
  assert.ok(world.herd.length>0)
  for(const {x,y,d,size} of world.herd){
    assert.ok(Math.hypot(x-LAND.x,d-LAND.d)>31)
    probeObjects(world.grid,x,y+size,d,q)
    assert.equal(q.kind,'herd')
    assert.ok(q.range<.01)
    probeObjects(world.grid,x,y+3*size,d,q)
    assert.ok(q.range>1)
  }
})
check('guide clears terrain, arches, cables and trees at half-metre intervals',()=>{
  const probe={}
  for(const [i,route] of lines.entries()){
    for(let d=235;d<=6950;d+=.5){
      const {x,y}=routePoint(i,d)
      probeObjects(world.grid,x,y,d,probe)
      assert.ok(probe.range>1.5&&y-groundAt(x,d)>2.7,route.name+' at '+d)
    }
    for(const {d,ceiling,name} of route.features){
      const {x,y}=routePoint(i,d)
      assert.ok(y-groundAt(x,d)<=ceiling,name)
    }
  }
})
check('logbook merges successful passes, rejects missed records and reads old saves',()=>{
  const p=freshProfile(),s=createRun(0,2)
  const db=new Map()
  const storage={getItem:key=>db.get(key),setItem:(key,v)=>db.set(key,v)}
  s.score.marks=[{index:3,hit:true,agl:8,kmh:201},{index:4,hit:false,agl:1,kmh:251}]
  record(p,s,'free')
  saveProfile(storage,p)
  const copy=readProfile(storage)
  assert.deepEqual(copy,p)
  assert.equal(copy.log[2][4].attempts,1)
  assert.equal(copy.log[2][4].low,0)
  assert.equal(copy.log[2][4].speed,0)
  s.score.marks=[{index:3,hit:true,agl:5,kmh:198}]
  record(copy,s,'free')
  saveProfile(storage,copy)
  saveProfile(storage,p)
  assert.deepEqual(readProfile(storage).log[2][3],{attempts:2,hits:2,low:5,speed:201})
  assert.equal(readProfile({getItem:()=>JSON.stringify({school:true,features:8})}).log[2][3].low,0)
  assert.equal(readProfile({getItem:()=>JSON.stringify({log:[[{hits:8,attempts:1,low:-7}]]})}).log[0][0].hits,0)
})
check('finite continuous terrain across cells and zones',()=>{
  for(let i=0;i<6000;i++) {
    const x=rng()*4100-2050,d=rng()*10000-500
    const a=height(x,d)
    assert.ok(Number.isFinite(a))
    assert.ok(Math.abs(height(x+.0001,d+.0001)-a)<.1,`seam near ${x},${d}`)
    const cellX=Math.floor(x/STEP)*STEP,cellD=Math.floor(d/STEP)*STEP
    assert.equal(height(cellX,cellD),groundAt(cellX,cellD))
    const diagonal=groundAt(cellX+STEP*.5,cellD+STEP*.5)
    assert.ok(Math.abs(diagonal-(height(cellX+STEP,cellD)+height(cellX,cellD+STEP))/2)<.00001)
  }
})
check('the coarsest tree base interpolation fits inside the height map',()=>{
  const cell=256
  for(const {x,d} of world.trees){
    assert.ok(Math.floor(x/cell)*cell>=X0&&Math.ceil(x/cell)*cell<X0+CELL*WIDTH)
    assert.ok(Math.floor(d/cell)*cell>=D0&&Math.ceil(d/cell)*cell<D0+CELL*ROWS)
  }
})
check('split times include previous misses and keep the last recorded mark',()=>{
  const marks=[{t:15,hit:true},{t:27,hit:false},{t:39,hit:true},{t:58,hit:false}]
  assert.deepEqual(raceSplits({marks}),[15,35,47,74])
  assert.equal(marks[3].t,58)
})
check('rendered rock, ice, buildings and cables share their contact surfaces',()=>{
  for(const o of world.forms) {
    const [a,b,c]=o.indices.map(k=>3*k)
    const p=[0,1,2].map(i=>(o.v[a+i]+o.v[b+i]+o.v[c+i])/3)
    assert.ok(objectDistance(o,p[0],p[1],-p[2])<.001)
  }
  for(const o of world.forms.filter((o,i)=>o.groups&&i%9===0)){
    const simple={...o,groups:null}
    for(let t of [.08,.31,.65,.92]) {
      const args=[o.x0+(o.x1-o.x0)*t,o.y1-1.75,o.d0+(o.d1-o.d0)*(1-t)]
      assert.equal(objectDistance(o,...args),objectDistance(simple,...args))
    }
  }
  for(const o of world.cables)assert.ok(objectDistance(o,...o.a)<0)
  for(let o of world.trees.slice(0,500))assert.ok(objectDistance(o,o.x,o.y+o.h*.56,o.d)<0)
})
check('gravity and drag account for every joule of specific energy',()=>{
  for(let suit=0;suit<3;suit++) {
    const s=newPilot(2911,suit)
    launch(s)
    const energy=()=>s.speed**2/2+s.y*G
    let u={}
    for(let k=0;k<28000;k++){
      if(!(k%203))u={steer:rng()*2-1,pitch:rng()*2-1,flare:rng()>.88}
      if(!(k%1598))trick(s,rng()<.5)
      const e=energy(),v=s.speed
      stepFlight(s,u)
      assert.ok(energy()<=e+1e-7)
      assert.ok(Math.abs(energy()-e+s.drag*(v+s.speed)*.5*DT)<1e-6)
    }
  }
})
check('overpull produces buffet and diving restores attached flow',()=>{
  const s=newPilot(2911)
  launch(s)
  for(let i=0;i<1200;i++)stepFlight(s,{})
  let max=0
  for(let i=0;i<960;i++){stepFlight(s,{pitch:1,flare:true});max=Math.max(max,s.stall)}
  assert.ok(max>.48,'no stall '+max)
  for(let i=0;i<780;i++)stepFlight(s,{pitch:-1})
  assert.ok(s.stall<.01&&s.speed>45)
})
check('manual pitch taps, held keys, reversals and releases',()=>{
  const key={}
  assert.equal(manualPitch(key,1,12),.56)
  assert.ok(manualPitch(key,1,12.1)>.8)
  assert.equal(manualPitch(key,1,12.16),1)
  assert.equal(manualPitch(key,-1,12.24),-.42)
  assert.equal(manualPitch(key,-1,12.41),-1)
  assert.equal(manualPitch(key,0,13),0)
  assert.equal(manualPitch(key,-1,13.2),-.42)
})
check('glancing wing can brush snow, while the body cannot',()=>{
  const s={...newPilot(0),t:14,x:0,d:510,inflation:1,phase:'flight',bank:.63,speed:50}
  s.y=groundAt(s.x,s.d)+.67
  assert.equal(contact(s,null,DT),'brush')
  assert.ok(Math.abs(s.bank+s.brushBank-.63)<1e-9)
  s.y-=.48
  assert.equal(contact(s,null,DT),'ground')
})
check('the deployed wing catches a cable or tree above a clear harness',()=>{
  const s={...createRun(),phase:'canopy',y:100,x:0,d:7320,t:0,phaseTime:4,angle:.4,steer:0,flare:0}
  const wire=(height,x0=-10,x1=10)=>makeIndex({trees:[],forms:[],cables:[{
    a:[x0,height,7320],b:[x1,height,7320],r:.047
  }]})
  assert.equal(contact(s,wire(106.55)),'cable')
  assert.equal(contact(s,wire(105.2,4,4.3)),'cable')
  assert.equal(contact(s,wire(107.48)),'')
  assert.equal(contact(s,wire(103)),'')
  const woods=makeIndex({cables:[],forms:[],trees:[{x:4,d:7320,h:109,y:0,r:4,type:'spruce'}]})
  assert.equal(contact(s,woods),'tree')
  assert.equal(contact({...s,heading:Math.PI/2},woods),'')
  assert.equal(contact({...s,phase:'opening',phaseTime:.3},wire(106.55)),'')
  const opening={...s,phase:'opening',phaseTime:1.92,pullTime:130,pullHeight:70,startForward:42,startSink:9}
  step(opening,{},{grid:wire(106.55)})
  assert.equal(opening.phase,'impact')
  assert.equal(opening.cause,'cable')
})
check('bank, at-risk points and category receipts agree to the last point',()=>{
  for(let i=0;i<731;i++){
    const parts=[['base',i*2.55],['speed',i*.35],['features',610],['brush',-i*.78]]
    const total=parts.reduce((n,[,v])=>n+v,0),banked=total*.372
    const drop=atRisk({total,banked})
    const shown=roundedRows([...parts,['unbanked',-drop]])
    assert.equal(Math.round(banked)+drop,Math.round(total))
    assert.equal(shown.reduce((sum,[,n])=>sum+n,0),Math.round(banked))
    for(let j=0;j<parts.length;j++)assert.ok(Math.abs(shown[j][1]-parts[j][1])<1)
  }
})
check('proximity is monotone and each metre can pay only once',()=>{
  for(let h=0;h<140;h+=.5)assert.ok(rate(h)>rate(h+.5))
  const fly=(agl,v)=>{
    const s=Object.assign(createRun(),{t:10,phase:'flight',agl,speed:v})
    for(let d=1;d<1330;d++){s.d=d;tally(s,'',DT)}
    return s
  }
  const low=fly(3,57)
  assert.ok(low.score.total>fly(15,57).score.total)
  assert.ok(low.score.total>fly(3,44).score.total)
  const value=low.score.total
  for(let d=0;d<1330;d++){low.d=d;low.tricks=d;tally(low,'',DT)}
  assert.equal(low.score.total,value)
  low.phase='impact'
  settle(low)
  assert.ok(low.score.result>0&&low.score.result<value)
})
check('landing accuracy, flare timing and low pulls',()=>{
  const land=(x,sink)=>classifyLanding({x,d:LAND.d,sink})
  assert.equal(land(1,1.2).grade,'bullseye')
  assert.equal(land(68,1.7).grade,'soft')
  assert.equal(land(17,5.4).grade,'rough')
  assert.equal(land(6,7.4).grade,'hard')
  assert.ok(land(6,2).points>land(18,2).points)
  const s=createRun()
  while(s.t<14)step(s,{launch:true})
  step(s,{deploy:true})
  assert.equal(s.phase,'impact')
  assert.equal(s.cause,'low')
})
check('time compression keeps high pulls short, with a real-time flare',()=>{
  for(const [start,lift] of [[3,0],[130.84,0],[131,210],[131,750]]){
    const s=createRun()
    let clock=0
    while(!['impact','landed'].includes(s.phase)&&s.t<600){
      const u=follow(s)
      u.deploy=s.phase==='flight'&&s.t>=start
      if(u.deploy){s.agl+=lift;s.y+=lift}
      if(s.phase==='opening'||s.phase==='canopy'){
        clock+=DT/canopyRate(s)
        if(s.agl<=10)assert.equal(canopyRate(s),1)
      }
      step(s,u)
    }
    assert.equal(s.phase,'landed')
    assert.ok(clock<40&&clock>12)
    if(start===3)assert.equal(s.score.landing,0)
  }
})
check('save data and ghost round-trip and tolerate inaccessible storage',()=>{
  const p=freshProfile(),data=new Map()
  const store={getItem:key=>data.get(key),setItem:(key,v)=>data.set(key,v)}
  p.settings.lang='zh'
  p.best[1]=12004
  assert.ok(saveProfile(store,p))
  assert.deepEqual(readProfile(store),p)
  assert.deepEqual(readProfile(null),freshProfile())
  const ghost=[Array(11).fill(2),Array(11).fill(4)]
  saveGhost(store,0,ghost)
  assert.deepEqual(readGhost(store,0),ghost)
})
check('recover corrupt medal data, discard stale ghost and carry seconds',()=>{
  const data={school:'false',medals:[1,.5,4],cup:[4,7,1.5]}
  const p=readProfile({getItem:()=>JSON.stringify(data)})
  assert.equal(p.school,false)
  assert.deepEqual(p.medals,[1,0,0])
  assert.deepEqual(p.cup,[4,0,0])
  const rows=[Array(11).fill(1),Array(11).fill(2)]
  let old=JSON.stringify(rows)
  const store={setItem(){throw Error('quota')},getItem:()=>old,removeItem(){old=null}}
  assert.equal(saveGhost(store,1,rows),false)
  assert.equal(readGhost(store,1),null)
  assert.equal(timeString(59.99999999999),'1:00.00')
  assert.equal(timeString(119.991),'1:59.99')
})
check('a full store and a second tab preserve the faster result',()=>{
  let limit=1e6
  const db=new Map()
  const storage={
    setItem(k,v){
      let len=v.length
      for(const [key,saved] of db)if(key!==k)len+=saved.length
      if(len>limit)throw Error('quota')
      db.set(k,v)
    },
    getItem:k=>db.get(k)??null,
    removeItem:k=>db.delete(k)
  }
  const p=freshProfile(),old=freshProfile()
  const frames=[Array(11).fill(3),Array(11).fill(4)]
  p.times[1]=153
  const race={frames,time:153,splits:[12,33,47]}
  assert.ok(saveRace(storage,p,1,race))
  assert.deepEqual(readRace(storage,1,153),race)
  assert.equal(readRace(storage,1,154),null)
  limit=[...db.values()].join('').length
  p.times[1]=152.999
  p.cup[1]=2
  p.medals[1]=3
  p.school=true
  assert.equal(saveRace(storage,p,1,{...race,time:p.times[1]}),false)
  assert.equal(readRace(storage,1),null)
  assert.equal(readProfile(storage).times[1],152.999)
  old.settings.cam='helmet'
  old.cup[1]=3
  old.times[1]=165
  saveProfile(storage,old)
  assert.deepEqual(readProfile(storage),{...p,settings:old.settings})
})
check('line awards require features, tricks renew and coaching has a ceiling',()=>{
  const s=createRun(0,2),p=freshProfile()
  s.landing={miss:2,points:0}
  s.phase='landed'
  s.score.total=67000
  settle(s)
  record(p,s,'cup',1)
  assert.equal(s.score.medal,0)
  assert.equal(p.best[2],0)
  assert.equal(p.cup[2],0)
  s.score.passed=7
  settle(s)
  assert.equal(s.score.medal,2)
  s.score.passed=8
  settle(s)
  assert.equal(s.score.medal,3)
  const r=Object.assign(createRun(),{t:15,phase:'flight',agl:3,speed:56,coached:true,tricks:0})
  const bonus=[]
  for(let d=1;d<900;d++){
    r.d=d
    if(d===180||d===340||d===512||d===663){
      r.halfRoll=d===663
      r.tricks++
    }
    tally(r,'',DT)
    if(bonus.length<r.tricks)bonus.push(Math.round(r.score.bonus/r.mult))
  }
  assert.deepEqual(bonus,[270,54,270,27])
  assert.equal(r.mult,3)
})
check('competition records require a landing in the field',()=>{
  const p=freshProfile(),s=createRun()
  s.phase='landed'
  s.score.passed=8
  s.landing={miss:210,points:0}
  settle(s)
  record(p,s,'cup',1)
  assert.equal(p.cup[0],0)
  assert.equal(p.landings,0)
  s.landing.miss=50
  settle(s)
  record(p,s,'cup',2)
  assert.equal(p.cup[0],2)
  assert.equal(p.landings,1)
})
for(let i=0;i<3;i++){
  const {s,entries,gates,share}=measure(world,i)
  check(lines[i].name+' full route, every feature, opening and flare',()=>{
    assert.equal(s.phase,'landed')
    assert.equal(s.landing.grade,'bullseye')
    assert.ok(s.t-s.pullTime<40)
    assert.equal(s.score.passed,lines[i].features.length)
    assert.ok(gates.every(g=>g.hit))
    assert.ok(share[0]>.20)
  })
  check(lines[i].name+' entry window at 3 speeds × 4 heights',()=>{
    const {errors,passes}=checkEntries(world,i,entries)
    assert.deepEqual(errors,[])
    assert.equal(passes,12*lines[i].features.length)
  })
  check(lines[i].name+' noisy controls, all suits',()=>{
    for(let suit=0;suit<3;suit++){
      const run=measure(world,i,{suit,seed:77*suit+5,jitter:.09})
      assert.equal(run.s.phase,'landed')
      assert.equal(run.s.score.passed,lines[i].features.length)
    }
  })
}
check('assisted coarse controls survive the initial icefall',()=>{
  const result=report(world,1,8)
  assert.ok(result.median>50)
  assert.ok(result.gates>=8*3)
})
check('discrete delayed keyboard control reaches the landing field',()=>{
  const result=sampleKeys(world,0,8,1)
  assert.ok(result.time>120)
  assert.ok(result.hits>=6)
  assert.ok(result.meanUnder10>20)
})
check('recording, ghost compression and director',testTape)
check('Velune Open simulation and standings',()=>testCup(world))
check('formation, escorts and first pace ghost',()=>testFormation(world))
check('eight interactive school checkpoints in all suits',()=>testSchool(world))
console.log(passed+' checks passed')

