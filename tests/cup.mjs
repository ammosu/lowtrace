import assert from 'node:assert/strict'
import { createCup } from '../src/cup.js'
import { follow } from '../src/autopilot.js'
import { makeIndex } from '../src/contact.js'
import { createRun,step } from '../src/sim.js'
import { BOUNDS,EXIT } from '../src/terrain.js'
import { createWorld } from '../src/world.js'

function standings(cup,s) {
  const rows=cup.board(s)
  assert.equal(rows.length,6)
  assert.equal(rows.filter(row=>row.player).length,1)
  assert.equal(new Set(rows.map(row=>row.name)).size,6)
  rows.forEach((row,i)=>{
    assert.equal(row.rank,i+1)
    assert.ok(Number.isInteger(row.points) && row.points>=0)
    if (i) assert.ok(row.points<=rows[i-1].points)
  })
  return rows
}

function compute(world,line,seed) {
  const cup=createCup(world,line,seed)
  const ready=createRun(0,line)
  assert.ok(standings(cup,ready).every(row=>row.points===0))
  assert.equal(cup.next(),false)
  let calls=1
  while(!cup.next()) assert.ok(++calls<900,'Competition failed to finish')
  assert.equal(cup.next(),true)
  assert.ok(standings(cup,ready).every(row=>row.points===0))
  return cup
}

export function testCup(world=createWorld()) {
  for(let line=0;line<3;line++) {
    const cup=compute(world,line,1)
    const s=createRun(0,line)
    const banks=new Map()
    let lastSector=0, pull
    for(let i=0;i<32000 && s.phase!=='landed' && s.phase!=='impact';i++) {
      step(s,follow(s,line),world)
      if (s.score.sector!==lastSector) {
        lastSector=s.score.sector
        for (const row of standings(cup,s)) {
          if (row.player) assert.equal(row.points,Math.round(s.score.banked))
          else {
            assert.ok(row.points>(banks.get(row.name)??0),'Rival missed a bank')
            banks.set(row.name,row.points)
          }
        }
      }
      if (s.phase==='opening' && !pull) {
        pull=standings(cup,s)
        for (const row of pull) {
          if (row.player) assert.equal(row.points,Math.round(s.score.total))
          else assert.ok(row.points>=banks.get(row.name))
        }
      }
      if (s.phase==='canopy' && s.phaseTime===0) assert.deepEqual(standings(cup,s),pull)
    }
    assert.equal(lastSector,BOUNDS.length)
    assert.equal(s.phase,'landed')
    const result=standings(cup,s)
    assert.equal(result[0].player,true,'A clean reference flight should win')
    assert.equal(result[0].points,s.score.result)
    assert.ok(result[1].points>result[0].points*.7)
    assert.ok(result[1].points-result[5].points>18000)
    for (const row of result) {
      const bonus=row.points-pull.find(x=>x.name===row.name).points
      assert.ok(bonus>0 && bonus<=6000,'Invalid landing bonus')
    }
    const crash={phase:'impact',score:{result:7321}}
    const early=standings(cup,crash)
    assert.equal(early.find(row=>row.player).points,7321)
    assert.deepEqual(early.filter(r=>!r.player).map(r=>r.points),result.slice(1).map(r=>r.points))
    if (line===0) {
      assert.deepEqual(standings(compute(world,line,1),s),result)
      assert.notDeepEqual(standings(compute(world,line,2),s),result)
      result[1].points=0
      assert.ok(cup.board(s)[1].points>0)
    }
  }

  // A blocked exit must stop all five flights. The scores come from
  // collision-aware runs and cannot survive a change to the world.
  const trees=[{type:'spruce',x:0,d:0,y:EXIT,r:4,h:20}]
  const blocked=createCup({grid:makeIndex({trees,forms:[],cables:[]})},0)
  assert.equal(blocked.next(),true)
  assert.ok(standings(blocked,{phase:'impact',score:{result:0}}).every(r=>r.points===0))
}
