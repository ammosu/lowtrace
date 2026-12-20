// Probe the physical position of every attached camera along each line.
// This only uses matrix math. There is no graphics context in this test.
import { PerspectiveCamera, Object3D, Vector3, Quaternion } from 'three'
import { createRun,step } from '../src/sim.js'
import { createWorld } from '../src/world.js'
import { follow,lowTrack } from '../src/autopilot.js'
import { trick } from '../src/flight.js'
import { objectDistance } from '../src/contact.js'
import { groundAt,waterWidth,riverX,waterLevel } from '../src/terrain.js'
import { lines } from '../src/lines.js'
import { createTape } from '../src/tape.js'
import { frameCamera, CAMS } from '../src/camera.js'
import { fixedCamera } from '../src/tripod.js'

const world=createWorld()
const pilot={root:new Object3D(),update(){},rollout(){return 0}}
const tripod=fixedCamera(world)
const camera=new PerspectiveCamera(75,16/9,.04,34000)
const body=new Vector3(),check=new Vector3()
function test(p,margin=.06) {
  const {x,y,z}=p,d=-z
  if(y-groundAt(x,d)<margin)return 'ground'
  if(d>4640&&Math.abs(x-riverX(d))<waterWidth(d)&&y-waterLevel(d)<margin)return 'water'
  const cell=world.grid.get(Math.floor(x/32)+Math.floor(d/32)*65536)
  if(!cell)return
  for(const o of cell)if(objectDistance(o,x,y,d,margin)<margin)return o.kind||o.type||'cable'
}

// Optional --low=2.78 moves the flight target down. This is meant to
// challenge the lens right up to an impact, and can crash the pilot.
const offset=Number(process.argv.find(s=>s.startsWith('--low='))?.slice(6))||0
const track=lowTrack(offset)
const hz=offset?60:30
for(let i=0;i<3;i++){
  const tape=createTape(),s=createRun(0,i)
  while(s.t<250&&s.phase!=='landed'&&s.phase!=='impact'){
    if(!process.argv.includes('--normal')&&s.t>=18&&s.t<18.01&&!s.rotating)trick(s)
    step(s,follow(s,i,track),world)
    tape.push(s)
  }
  console.log(lines[i].name,s.phase,s.t.toFixed(2))
  for(const cam of offset?CAMS:process.argv.includes('--replay')?['drone','auto']:[...CAMS,'hero','drone','auto']){
    let n=0,clipped=0,hidden=0,outside=0,fast=0,peak=0,last
    const events=[]
    for(let k=1;k<tape.end*hz;k++){
      const t=k/hz
      const a=tape.sample(t)
      const shot=cam==='auto'?{...tape.cut(t),path:tape}:null
      const c=shot?.cam??cam
      frameCamera(camera,pilot,a,c,{cameraRoll:.74,shake:.48},tripod,shot)
      camera.updateMatrixWorld()
      const contact=test(camera.position)
      if(contact){clipped++;if(!events.length||!events.at(-1).endsWith('s'+(t|0)))events.push(c+':'+contact+' s'+(t|0))}
      body.set(a.x,a.y,-a.d)
      if(c!=='helmet'&&(offset||c!=='belly')){
        check.copy(body).project(camera)
        if(c!=='belly'&&(Math.max(Math.abs(check.x),Math.abs(check.y))>1||check.z>1))outside++
        const span=Math.ceil(body.distanceTo(camera.position)/(offset?.15:c==='tele'?2:.74))
        for(let j=1;j<span;j++){
          check.copy(camera.position).lerp(body,j/span)
          const blocked=test(check)
          if(blocked){
            hidden++
            if(!events.length||!events.at(-1).endsWith('s'+(t|0)))events.push(c+':behind '+blocked+' s'+(t|0))
            break
          }
        }
      }
      if(last){
        const delta=last.angleTo(camera.quaternion)*180/Math.PI
        if(delta>13){fast++;if(offset)events.push('turn '+t.toFixed(3))}
        peak=Math.max(peak,delta)
      }else last=new Quaternion()
      last.copy(camera.quaternion)
      n++
    }
    console.log(cam,{n,clipped,hidden,outside,fast,peak:+peak.toFixed(1),events:events.join(', ')})
  }
}
