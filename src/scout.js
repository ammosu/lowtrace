import { createRun,step } from './sim.js'
import { follow } from './autopilot.js'
import { createTape } from './tape.js'
import { lines,routePoint } from './lines.js'
import { LAND,groundAt } from './terrain.js'

// While a late gate is simulating, show a section through the approach.
// The solid area is the same half-metre surface the pilot will encounter.
function section(canvas,g,line,station) {
  const w=canvas.width=420,h=canvas.height=232
  g.fillStyle='#123655'
  g.fillRect(0,0,w,h)
  const ground=[],path=[]
  for(let k=0;k<=84;k++){
    const p=routePoint(line,station+(k-56)*3)
    ground.push(groundAt(p.x,p.d))
    path.push(station===LAND.d?Math.max(.84,(station-p.d)*.263):p.y)
  }
  const base=Math.min(...ground),scale=h*.71/Math.max(54,Math.max(...ground,...path)-base)
  const y=v=>h*.84-scale*(v-base)
  const trace=heights=>{
    g.beginPath()
    heights.forEach((v,i)=>g.lineTo(i*5,y(v)))
  }
  trace(ground)
  g.lineTo(w,h);g.lineTo(0,h)
  g.fillStyle='#608ba1'
  g.fill()
  trace(path)
  g.lineWidth=4;g.strokeStyle='#ffcc45';g.stroke()
  g.beginPath();g.arc(280,y(path[56]),9,0,Math.PI*2)
  g.fillStyle='#ffcc45';g.fill()
}

// Film approaches on demand. Keep the most recent line and run a few
// milliseconds per menu frame so a tap on a distant gate stays responsive.
// The selected suit, light and route match the actual free-flight start.
export function createScout(world) {
  let key,s,tape,count
  function approach(canvas,ctx) {
    if(!canvas)return null
    const {line,feature,settings}=ctx
    const k=line+'-'+settings.suit
    if(key!==k){
      s=createRun(settings.suit,line)
      tape=createTape()
      tape.push(s)
      count=0
      key=k
    }
    const landing=feature===lines[line].features.length
    const g=canvas.getContext('2d',{alpha:false})
    const when=()=>landing?s.score.time:s.score.marks[feature]?.t
    let elapsed=0
    const lead=landing?2.05:3.75,duration=landing?7.8:5.4
    function prepare() {
      const until=performance.now()+5
      while(!(when()+duration-lead+.12<s.t)&&s.phase!=='landed'&&s.phase!=='impact'){
        step(s,follow(s,line),world)
        if(++count%4===0)tape.push(s)
        if(count%80===0&&performance.now()>until)return false
      }
      return !!when()
    }
    function frame(dt,still) {
      if(!prepare()){
        if(!canvas.dataset.live){
          section(canvas,g,line,landing?LAND.d:lines[line].features[feature].d)
          canvas.dataset.live='0'
        }
        return null
      }
      const local=still?lead-.88:elapsed%duration
      const pose=tape.sample(when()-lead+local)
      if(!still)elapsed+=dt
      return pose
    }
    function paint(source){
      const w=canvas.clientWidth,h=canvas.clientHeight
      if(!w||!h)return
      if(canvas.width!==w*2||canvas.height!==h*2){canvas.width=w*2;canvas.height=h*2}
      const {width:sw,height:sh}=source
      const ratio=Math.min(sw/w,sh/h)
      if(canvas.dataset.live!=='1')canvas.dataset.live='1'
      g.drawImage(source,(sw-w*ratio)*.5,(sh-h*ratio)*.5,w*ratio,h*ratio,0,0,w*2,h*2)
    }
    return {frame,paint}
  }
  return approach
}
