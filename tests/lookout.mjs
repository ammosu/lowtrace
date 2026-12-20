import assert from 'node:assert/strict'
import { createRun,step } from '../src/sim.js'
import { assist } from '../src/assist.js'
import { follow } from '../src/autopilot.js'
import { lookout } from '../src/lookout.js'
import { contact } from '../src/contact.js'
import { groundAt } from '../src/terrain.js'
import { riverStrip,riverSurface } from '../src/river-surface.js'

export function testLookout(check,world){
  check('water edges and gravel bars match the visible strip',()=>{
    const p=riverStrip()
    let dry=0,wet=0
    for(let i=0;i<p.length-6;i+=6*51){
      const d=-p[i+2]+.15,y=.7*p[i+1]+.3*p[i+7]
      const a=.7*p[i]+.3*p[i+6],b=.7*p[i+3]+.3*p[i+9]
      assert.equal(riverSurface(a-.01,d),-Infinity)
      assert.equal(riverSurface(b+.01,d),-Infinity)
      for(const x of [a+.01,(a+b)/2,b-.01]){
        const floor=groundAt(x,d)
        assert.ok(Math.abs(riverSurface(x,d)-y)<.0001)
        const body={x,d,y:Math.max(floor,y)+.2,phase:'canopy'}
        if(floor>y+.02){dry++;assert.equal(contact(body),'ground')}
        if(floor<y-.02){wet++;assert.equal(contact(body),'water')}
      }
    }
    assert.ok(wet>80&&dry>10)
  })
  check('look ahead through a bank, clear the warning after correction',()=>{
    const cruise=createRun()
    while(cruise.t<24)step(cruise,follow(cruise),world)
    for(const correct of [true,false]){
      const s=structuredClone(cruise)
      let first=0,count=0
      while(s.phase==='flight'&&s.t<26.35){
        const u=correct&&s.t>=24.90?{steer:-1,pitch:.55}:{steer:1}
        const cmd=assist(s,u,1)
        if(lookout(s,cmd,world.grid)){
          assert.equal(s.obstacle.kind,'ice')
          if(!count)first=s.t
          count++
        }
        step(s,cmd,world)
      }
      assert.equal(count,1)
      if(correct){
        assert.equal(s.phase,'flight')
        assert.equal(s.obstacle,null)
      }else{
        assert.equal(s.cause,'ice')
        assert.ok(s.t-first>1.2)
      }
    }
    const manual=assist(cruise,{steer:1},0)
    assert.equal(lookout(cruise,manual,world.grid),false)
    assert.equal(cruise.obstacle,null)
  })
}
