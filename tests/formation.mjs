import assert from 'node:assert/strict'
import { squad } from '../src/formation.js'
import { raceGhost,paceClock } from '../src/races.js'
import { createRun,step } from '../src/sim.js'
import { lines } from '../src/lines.js'
import { follow } from '../src/autopilot.js'

export function testFormation(world){
  const clock=paceClock(0)
  const first=lines[0].features[0].d
  const encoded=[[0,0,0,0],[10,0,0,first*100],[16,0,0,(first-100)*100],[19,0,0,(first+50)*100]]
  clock.load(encoded,[18])
  assert.equal(clock.at(first),18)
  assert.ok(clock.at(first-.2)<10)
  assert.ok(Math.abs(clock.at(first+25.5)-26.51)<.001)
  assert.equal(clock.at(first+51),null)
  for(let i=0;i<3;i++){
    const team=squad(world,i,0)
    const ghost=raceGhost(null,world,i)
    const s=createRun(0,i)
    let count=0,eligible=0
    while(s.phase!=='impact'&&s.phase!=='landed'){
      if((count++%4)===0)s.formation=team.formation(s)
      if(s.formation>.25)eligible++
      step(s,follow(s,i),world)
    }
    assert.ok(eligible>11000)
    assert.ok(s.score.formation>4000)
    assert.ok(s.score.formation<s.score.base*.181)
    assert.equal(team.formation({...s,phase:'flight',t:15}),0)
    team.at(200)
    for(const {state:m} of team.members){
      assert.equal(m.phase,'landed')
      assert.ok(Math.abs(m.x)>15)
      assert.equal(m.score.passed,lines[i].features.length)
    }
    for(const t of [9,30,51,70,102,115]){
      const f=ghost.sample(t)
      assert.ok(Math.abs(ghost.pace(f.d)-t)<.01,'pace clock '+i+' at '+t)
    }
    assert.equal(ghost.sample(200).phase,'opening')
    assert.ok(ghost.pace(6950)>120)
  }
}
