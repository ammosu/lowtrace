import { PULL } from './terrain.js'
import { follow } from './autopilot.js'
import { mix,clamp } from './math.js'
import { text } from './locale.js'

// Slow the simulation while awaiting a brief, specific input. The student
// performs each move, then the instructor trims the suit between exercises.
// The landing drill uses a separate recorded approach, with no race credit.
const tasks=[
  {at:8.4,axis:'pitch',sign:1,duration:.42},
  {at:16.2,axis:'steer',sign:-1,duration:.45},
  {at:20.4,axis:'pitch',sign:-1,duration:.36},
  {at:23.4,axis:'pitch',sign:1,duration:.52},
  {at:29.0,axis:'steer',sign:1,duration:.45},
  {at:34,axis:'transfer'},
  {at:0,axis:'deploy'},
  {at:0,axis:'flare'}
]

export function lesson(state=0){
  return {index:state,hit:-60,last:'',prompt:'',waiting:false,active:'',rate:1,cut:false}
}

function line(touch,pad,invert,lang,guide){
  const t=(en,zh)=>text(lang,en,zh)
  const up=t('up','上'),down=t('down','下')
  const stick=touch?t('Drag ','滑動搖桿向'):t('Stick ','搖桿向')
  const direct=(a,b)=>pad||touch?stick+b:a
  const pull=direct(invert?'W':'S',invert?up:down)
  const dive=direct(invert?'S':'W',invert?down:up)
  const left=direct('A',t('left','左')),right=direct('D',t('right','右'))
  const space=pad?'A':t('Space','空白鍵')
  const open=touch?t('Open','開傘'):space
  const flare=touch?t('Flare','拉平'):pad?'B':'Shift'
  return {t,space,open,flare,steps:[
    pull+t('  ·  Pull up briefly to flatten your glide','  ·  輕拉一下，減緩下降速度'),
    left+(guide?t('  ·  Bank left toward the guide','  ·  向左傾斜，跟隨引導'):t('  ·  Bank left over the snow','  ·  在雪地上方向左傾斜')),
    dive+t('  ·  Dip into the hollow to gain speed','  ·  俯衝進入凹地，增加速度'),
    pull+t('  ·  Pull up before the rise','  ·  在上坡前提早拉起'),
    right+t('  ·  Bank right over the ice','  ·  在冰面上向右傾斜'),
    t('Glacier complete. Practice the landing next.','冰川練習完成，接著練習降落。'),
    open+t('  ·  Deploy the canopy now','  ·  現在開傘'),
    flare+t('  ·  Flare for a soft landing','  ·  拉平減速，輕輕落地')
  ]}
}

export function teach(a,s,u,device) {
  const {touch,pad,lang,invert,guide=true}=device
  const key=[touch,pad,lang,invert,guide].join('-')
  if(a.labels!==key){
    a.copy=line(touch,pad,invert,lang,guide)
    a.labels=key
  }
  const {t,steps}=a.copy
  const task=tasks[a.index],now=s.t
  a.waiting=false
  a.rate=1
  const lead=p=>{a.prompt=p}
  if(s.phase==='flight'){
    if(a.index<6){
      if(now<3.2)lead(t('Keep still. Feel the suit fill with air.','先保持穩定，讓翼裝充氣。'))
      else if(now<7.5)lead(t('Height buys speed. Watch the numbers below.','高度能換取速度，留意下方數字。'))
      else if(now<15.7)lead(t('Stay close to build your multiplier. Touching ends the run.','越貼地，倍率越高。碰到地面就結束。'))
      else if(now<19)lead(t('Release the controls. Let the turn settle.','放開操控，讓機身回穩。'))
      else if(now<27)lead(t('Look ahead for the next rise.','看向遠方，預判下一個上坡。'))
      else lead(guide?t('Follow the amber marks. You can fly off the line.','跟著橘色標記，也能自由探索。'):t('Aim through the gap between the ice towers.','對準冰塔之間的空隙。'))
    }else lead(t('The landing drill starts above the meadow. Wait for the pull line.','從草地上空開始降落練習，等候開傘提示。'))
  }else if(s.phase==='opening')lead(t('Opening takes height. Give the canopy room.','開傘會損失高度，記得預留空間。'))
  else if(s.phase==='canopy'){
    if(s.agl>52)lead(t('Steer left and right to aim for the orange ring.','左右轉向，對準橘色圓環。'))
    else if(a.index===7)lead(t('Wait until 4 m. Flaring early wastes the lift.','等到離地 4 公尺再拉平，太早會耗盡升力。'))
    else lead(t('Feet forward. Hold the landing.','雙腳朝前，準備著地。'))
  }

  let base=follow(s,0)
  if(task){
    const flight=s.phase==='flight'
    const ready=task.axis==='deploy'?flight&&s.d>=PULL:task.axis==='flare'?s.phase==='canopy'&&s.agl<=3.6:now>=task.at
    const prepare=task.axis==='deploy'?s.d>PULL-40:task.axis==='flare'?s.phase==='canopy'&&s.agl<6.2:now>task.at-.38
    if(prepare&&now-a.hit>1.2){
      a.rate=.28
      if(task.axis==='deploy'&&!ready)lead(t('Wait for the pull line','等候開傘線')+'  ·  '+Math.ceil(PULL-s.d)+' m')
    }
    if(ready){
      const advance=task.axis==='deploy'||task.axis==='transfer'?u.deploy:task.axis==='flare'?u.flare:u[task.axis]*task.sign>.24
      if(!advance){
        a.active=task.axis
        a.waiting=true
        lead(steps[a.index])
        return null
      }
      if(task.axis==='transfer')a.cut=true
      if(task.axis==='deploy')base={deploy:true}
      if(task.axis==='flare')base.flare=true
      a.lastMove=task
      a.index++
      a.hit=now
      a.active=''
      a.rate=1
    }
  }
  if(now-a.hit<1.35&&!a.cut){
    if(a.index<6)lead(t('Good. Release and watch the path.','很好，放開操控並觀察航跡。'))
    if(now-a.hit<a.lastMove.duration){
      const {axis,sign}=a.lastMove
      base[axis]=mix(base[axis]||0,sign,.5)
    }
  }
  if(s.phase==='canopy'){
    base.steer=clamp(base.steer*.91+(u.steer||0)*.48,-1,1)
    base.flare=a.index>=8
  }
  return base
}
