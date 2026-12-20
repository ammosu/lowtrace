import assert from 'node:assert/strict'
import { createRun,step } from '../src/sim.js'
import { follow } from '../src/autopilot.js'
import { canopyAim,canopyRate,stepCanopy } from '../src/canopy.js'
import { DT } from '../src/flight.js'

export function testApproach(check) {
  const start=createRun()
  while(start.phase!=='canopy'&&start.t<190&&start.phase!=='impact')step(start,follow(start))
  assert.equal(start.phase,'canopy')
  check('a high mountain pull reaches the field in under 40 seconds',()=>{
    // A shallow, straight glide onto the high moraine. Full forward trim
    // under the canopy tracks the falling terrain for more than 3 km.
    const s=createRun()
    while(s.d<4030&&s.t<140&&s.phase!=='impact')step(s,s.t>5.9?{pitch:.175}:follow(s))
    assert.equal(s.phase,'flight')
    assert.ok(s.agl>250)
    let clock=0
    for(let i=0;i<35000&&s.phase!=='impact'&&s.phase!=='landed';i++){
      const rate=canopyRate(s)
      if(s.agl<=10)assert.equal(rate,1)
      clock+=DT/rate
      step(s,{deploy:true,pitch:-1,flare:s.agl<=3.25})
    }
    assert.equal(s.phase,'landed')
    assert.ok(s.landing.miss<160&&s.score.landing>0)
    assert.ok(s.t-s.pullTime>180&&clock<40,'approach took '+clock+' seconds')
  })
  check('time compression keeps a held turn controllable and eases out before flare',()=>{
    const s=Object.assign(structuredClone(start),{d:6540,pullDistance:6480,y:460,agl:155})
    let peak=0
    for(let i=0;i<900;i++){
      const rate=canopyRate(s)
      const before=s.heading
      step(s,{steer:1/rate})
      peak=Math.max(peak,Math.abs(s.heading-before)*rate/DT)
    }
    assert.equal(s.phase,'canopy')
    assert.ok(peak>.8&&peak<1.2,'turn reached '+peak+' radians per second')
    assert.ok(canopyRate({...s,agl:10.1})<1.02)
    assert.equal(canopyRate({...s,agl:10}),1)
  })
  check('skipping follows the approach but cannot earn a landing bonus',()=>{
    const s=structuredClone(start)
    s.skipped=true
    for(let i=0;i<6000&&s.phase==='canopy';i++)step(s,follow(s))
    assert.equal(s.phase,'landed')
    assert.ok(s.landing.miss<12)
    assert.equal(s.landing.points,0)
    assert.equal(s.score.landing,0)
  })
  check('touchdown cue accounts for brake and residual turn after release',()=>{
    const misses=[]
    for(const pitch of [-1,-.4,0,.4,1]){
      for(const steer of [-.5,0,.5]){
        const s=structuredClone(start)
        while(s.t<start.t+3)step(s,{pitch})
        for(let i=0;i<30;i++)stepCanopy(s,{steer,pitch},DT)
        const point=canopyAim(s)
        while(s.phase==='canopy'&&s.t<200)step(s,{pitch,flare:s.agl<=3.25})
        assert.equal(s.phase,'landed')
        const error=Math.hypot(point.x-s.x,point.d-s.d)
        assert.ok(error<4,'forecast off by '+error)
        if(!steer)misses.push(s.d)
      }
    }
    for(let i=1;i<misses.length;i++)assert.ok(misses[i]<misses[i-1])
  })
  check('flare timing rewards a level final and consumes a single pull',()=>{
    const land=h=>{
      const s=structuredClone(start)
      while(s.phase==='canopy'&&s.t<200)step(s,{flare:s.agl<=h})
      assert.equal(s.phase,'landed')
      return s.landing
    }
    assert.ok(land(3.25).points>5800)
    assert.ok(land(4).points>land(5.5).points)
    assert.equal(land(2).grade,'rough')
    assert.equal(land(9).grade,'rough')
    assert.equal(land(0).grade,'rough')
  })
}
