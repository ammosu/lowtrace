import assert from 'node:assert/strict'
import { createRun,step } from '../src/sim.js'
import { follow } from '../src/autopilot.js'
import { teach,lesson } from '../src/school.js'

export function testSchool(world) {
  const inputs=[{pitch:1},{steer:-1},{pitch:-1},{pitch:1},{steer:1},{deploy:true},{deploy:true},{flare:true}]
  for(let suit=0;suit<3;suit++) {
    const options={touch:suit===1,pad:suit===2,lang:suit===1?'zh':'en'}
    let s=createRun(suit),a=lesson(),i=0,requests=0
    step(s,{launch:true},world)
    while(!['impact','landed'].includes(s.phase)&&i++<22000){
      let u=teach(a,s,{},options)
      if(u)assert.ok(!a.copy.steps.includes(a.prompt),'an action prompt must accept the first tap')
      if(!u){
        assert.equal(a.waiting,true)
        assert.equal(a.index,requests)
        assert.ok(a.prompt)
        assert.equal(teach(a,s,{},options),null)
        u=teach(a,s,inputs[requests++],options)
        assert.ok(u)
      }
      if(a.cut){
        s=createRun(suit)
        while(s.d<6540&&s.phase!=='impact')step(s,follow(s),world)
        a=lesson(6)
      }else step(s,u,world)
    }
    assert.equal(requests,8)
    assert.ok(s.score.raceTime>0)
    assert.equal(s.phase,'landed')
    assert.ok(s.landing.miss<6)
    assert.ok(s.landing.sink<3.5)
  }
}
