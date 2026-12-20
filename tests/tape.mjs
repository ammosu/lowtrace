import assert from 'node:assert/strict'
import { createTape,decodeGhost } from '../src/tape.js'
import { player } from '../src/replay.js'
import { newPilot,stepFlight,trick,DT } from '../src/flight.js'
import { createRun,step } from '../src/sim.js'
import { follow } from '../src/autopilot.js'
import { saveGhost,readGhost } from '../src/records.js'

function close(a,b,tolerance=1e-7) {
  assert.ok(Math.abs(a-b)<tolerance, `${a} and ${b} differ by ${Math.abs(a-b)}`)
}

export function testTape() {
  const tape=createTape()
  assert.equal(tape.sample(0),null)
  assert.deepEqual(tape.encode(),[])
  const s=Object.assign(newPilot(800,2),{
    phase:'flight',speed:50,heading:0,angle:0,alpha:.56,inflation:1,near:100
  })
  // A free-flight retry starts partway down the line. The object supplied
  // each tick is mutable, as are the independent results of each seek.
  const start=64.5
  for (let i=0;i<=120*40+1;i++) {
    s.t=start+i*DT
    s.phaseTime=s.t
    s.d=(s.t-start)*s.speed
    s.agl=22
    s.near=Math.min(18,.36+Math.abs(s.t-start-16)*50)
    if (s.near<9) s.agl=6
    tape.push(s)
  }
  assert.equal(tape.start,start)
  assert.equal(tape.end,s.t)
  assert.ok(tape.length>=1000 && tape.length<=1240)
  const tail=tape.sample(Infinity)
  assert.equal(tail.d,s.d)
  tail.d=s.d=-10
  close(tape.sample(start+1.123).d,56.15)
  close(tape.sample(start-1).d,0)
  assert.ok(tape.sample(tape.end).d>2000)
  const pass=start+16
  const shot=tape.cut(pass)
  assert.equal(shot.cam,'ground')
  assert.ok(shot.rate<.36 && tape.cut(pass+.7).rate===1)
  close(shot.anchor.t,pass)
  assert.deepEqual(tape.cut(pass-1).anchor,tape.cut(pass+.9).anchor)
  shot.anchor.x=400
  close(tape.cut(pass).anchor.x,0)

  // One full negative rotation then two half turns. The live simulation
  // normalises its angle at the end of each. The tape must stay continuous.
  const rolls=createTape()
  const p=Object.assign(newPilot(2400),{phase:'flight',phaseTime:8,t:8,speed:56,
    alpha:.55,angle:.36,agl:58,inflation:1})
  rolls.push(p)
  for (const back of [false,true,true]) {
    assert.ok(trick(p,back,-1))
    for(let i=0;i<240;i++) {
      stepFlight(p,{})
      rolls.push(p)
    }
  }
  for (const playback of [rolls,decodeGhost(rolls.encode())]) {
    let previous=0
    for(let i=0;i<720;i++) {
      const q=playback.sample(8+i*DT)
      assert.ok(q.roll<=previous+.0002 && previous-q.roll<.042,'roll discontinuity')
      previous=q.roll
    }
    close(previous,-4*Math.PI,.0002)
    assert.equal(playback.sample(11.5).back,true)
  }

  // Record a complete descent, preserving the exact frame of each change
  // of flight mode and the opening shock between physics ticks.
  const run=createRun(0,1), full=createTape(), points=[]
  full.push(run)
  for (let i=0;i<260/DT && run.phase!=='landed' && run.phase!=='impact';i++) {
    const phase=run.phase
    step(run,follow(run,1))
    full.push(run)
    if (!(i%37) || phase!==run.phase) points.push({...run})
  }
  assert.equal(run.phase,'landed')
  assert.ok(full.length<32*run.t)
  const data=new Map()
  const store={getItem:key=>data.get(key),setItem:(key,v)=>data.set(key,v)}
  const rows=full.encode()
  assert.ok(rows.every(row=>row.length===11 && row.every(Number.isFinite)))
  assert.ok(JSON.stringify(rows).length<1400*run.t)
  assert.ok(saveGhost(store,1,rows))
  const saved=readGhost(store,1)
  assert.deepEqual(saved,rows)
  const ghost=decodeGhost(saved)
  assert.equal(ghost.start,full.start)
  assert.equal(ghost.end,full.end)
  assert.equal(decodeGhost(null),null)
  assert.equal(decodeGhost([saved[2],saved[1]]),null)
  assert.equal(decodeGhost([saved[0],[]]),null)
  assert.equal(decodeGhost([saved[0],Array(11).fill(NaN)]),null)
  for (const playback of [full,ghost]) {
    for (const raw of points) {
      const q=playback.sample(raw.t)
      assert.equal(q.phase,raw.phase)
      close(q.phaseTime,raw.phaseTime,.0001)
      assert.ok(Math.hypot(q.x-raw.x,q.y-raw.y,q.d-raw.d)<.04)
      assert.ok(Number.isFinite(q.speed+q.bank+q.alpha+q.heading+q.inflation+q.flare))
    }
  }
  const last=full.sample(run.t)
  last.landing.miss=12345
  assert.equal(full.sample(run.t).landing.miss,run.landing.miss)
  // A condensed edit must include the closest pass and the line's signature
  // crossing. Manual seeking returns to the uncut recording.
  const review=player(full)
  assert.ok(review.edited)
  assert.equal(review.clips[0].kind,'exit')
  assert.ok(review.clips.some(c=>c.kind==='closest'))
  assert.ok(review.clips.some(c=>c.title?.[0]==='Woven Span'))
  assert.equal(review.clips.at(-1).kind,'landing')
  assert.ok(review.clips.every((c,i,a)=>c.from<=c.t&&c.to>=c.t&&(!i||c.from>=a[i-1].to)))
  review.highlights()
  review.scrub(4)
  close(review.state.time,review.clips[1].from)
  let playback=0
  while(!review.state.paused&&playback<60*50){
    review.advance(1/60)
    playback++
  }
  assert.ok(playback<60*42&&playback>60*10)
  assert.equal(review.frame.phase,'landed')
  review.toggle()
  close(review.state.time,full.start)
  review.seek(16)
  assert.equal(review.state.index,-1)
  const cameras=new Set()
  for(let t=0;t<full.end;t+=.17) {
    const cut=full.cut(t)
    assert.ok(cut.rate>0 && cut.rate<=1)
    assert.ok(cut.anchor.t>=full.start && cut.anchor.t<=full.end)
    cameras.add(cut.cam)
  }
  assert.deepEqual(cameras,new Set(['chase','pole','helmet','belly','drone','tele','ground']))
  const deploy=full.cut(run.pullTime+1.21)
  assert.equal(deploy.anchor.phase,'opening')
  assert.ok(deploy.rate<.7)
  assert.equal(full.cut(full.end).anchor.phase,'landed')
}
