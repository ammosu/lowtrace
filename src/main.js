import { createRun,step } from './sim.js'
import { lesson,teach } from './school.js'
import { follow,lowTrack } from './autopilot.js'
import { canopyRate } from './canopy.js'
import { assist } from './assist.js'
import { lookout } from './lookout.js'
import { trick,DT } from './flight.js'
import { CAMS } from './camera.js'
import { preflight } from './preflight.js'
import { createWorld } from './world.js'
import { createView } from './view.js'
import { createAudio } from './audio.js'
import { createControls } from './controls.js'
import { createScout } from './scout.js'
import { createChart } from './chart.js'
import { menu } from './menu.js'
import { logStyle } from './logbook.js'
import { skin } from './skin.js'
import { hud,bindHUD,flightStyle } from './hud.js'
import { player,replayScreen,bindReplay,cinemaStyle } from './replay.js'
import { squad } from './formation.js'
import { field,raceGhost } from './races.js'
import { createTape } from './tape.js'
import { results,resultsStyle } from './results.js'
import { lines } from './lines.js'
import { BOUNDS,groundAt } from './terrain.js'
import { text,named,localized,number,timeString,MODES,CAMERA } from './locale.js'
import { scorecard,settle,raceSplits,TIME_PENALTY } from './score.js'
import { saveProfile,readProfile,rewards,record,saveRace,syncProgress,validate } from './records.js'
import { clamp } from './math.js'

const args=new URLSearchParams(location.search)
const style=document.createElement('style')
style.textContent=skin+flightStyle+resultsStyle+cinemaStyle+logStyle
document.head.append(style)
const screen=document.getElementById('screen')
let storage,newUser=true
try {
  if(!args.has('test')){
    storage=localStorage
    newUser=!storage.getItem('lowtrace.profile.1')
  }
}catch {}
const profile=readProfile(storage),o=profile.settings
if(newUser){
  if(matchMedia('(pointer:coarse)').matches)o.quality=0
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)o.steady=true
}
const save=()=>saveProfile(storage,profile)
const t=(en,zh)=>text(o.lang,en,zh)
const l=pair=>localized(o.lang,pair)
const n=value=>named(o.lang,value)
for(const key of Object.keys(o)){
  if(!args.has(key))continue
  const value=args.get(key)
  if(typeof o[key]==='boolean')o[key]=value==='1'
  if(typeof o[key]==='number'&&Number.isFinite(+value))o[key]=+value
}
if(args.has('lang'))o.lang=args.get('lang').startsWith('zh')?'zh':'en'
validate(o)
if(args.has('cam')&&(Object.hasOwn(CAMERA,args.get('cam'))||args.get('cam')==='hero'))o.cam=args.get('cam')
if(args.has('mode')&&Object.hasOwn(MODES,args.get('mode')))o.mode=args.get('mode')
const boot={}
const mark=name=>boot[name]=Math.round(performance.now())
mark('modules')
const incoming=args.has('sync')?null:preflight()
if(incoming){await incoming.started;mark('working')}
const world=createWorld()
mark('world')
const prepared=incoming&&await incoming.done
mark(prepared?'parallel':'serial')
const stage=createView(world,o,mark,prepared)
mark('view')
const chart=createChart(stage.ridge.terrain)
const scout=createScout(world)
let loop
const audio=createAudio({sounds:prepared?.sounds})
if(prepared)delete prepared.sounds
const ctx={
  profile,settings:o,s:null,view:'',mode:o.mode,line:o.line,feature:-1,auto:false,
  hidden:args.get('hud')==='0',frozen:args.get('freeze')==='1',unranked:false,
  note:null,logLine:o.line,checkpoint:-1,outcome:{},replayable:false
}
const controls=createControls(ctx,screen,stage.canvas,audio,action)
const stack=[]
let display=()=>{},previous,acc=0,deploy=false,mutedSound=.77
const playing=()=>ctx.view==='ready'||ctx.view==='flight'
const ended=s=>s.phase==='impact'||s.phase==='landed'

function refresh() {
  ctx.pad=controls.pad()
  ctx.touch=controls.touch()&&!ctx.pad
  screen.classList.toggle('pad',ctx.pad)
  document.documentElement.lang=o.lang==='zh'?'zh-Hant':'en'
  const {view,line,feature,s}=ctx
  chart.clear()
  loop=null
  const show=!(ctx.hidden&&(playing()||view==='impact'||view==='replay'))
  if(view==='replay'){
    screen.innerHTML=show?replayScreen(ctx):''
    display=show?bindReplay(ctx,screen):()=>{}
    display()
    return
  }
  screen.innerHTML=show?(playing()||view==='impact'?hud(ctx):view==='results'?results(ctx):menu(ctx)):''
  const canvas=screen.querySelector('#chart')
  if(canvas){
    loop=scout(screen.querySelector('#approach'),ctx)
    const select=index=>{ctx.feature=index;refresh()}
    const jump=ctx.replayable?(time,tape)=>action('replay',{at:time-1.55,tape}):null
    chart.paint(canvas,line,o.lang,view==='results'?
      {samples:s.score.samples,end:s,tape:ctx.tape,first:ctx.first,jump}:{feature,select})
  }
  display=bindHUD(ctx,screen)
  display(s)
}

function go(view,push=false) {
  controls.clear()
  deploy=false
  if(push)stack.push(ctx.view)
  ctx.view=view
  if(view==='suit'||view==='light'){
    ctx.inspect=o[view]
    const pose=ctx.pose=atTime(0,view==='suit'?17.2:93.35)
    pose.rest=0
    pose.y+=view==='suit'?83:63
    pose.agl+=view==='suit'?83:63
  }else ctx.pose=null
  acc=0
  refresh()
}

function note(value,duration=1.65,noise='radio'){
  ctx.note={text:value,until:ctx.s.t+duration}
  if(noise)audio.effect(noise)
}
function atTime(line,time,until=Infinity,tape,team,track) {
  const s=createRun(o.suit,line)
  tape?.push(s)
  while(s.t<time&&s.d<until&&!ended(s)){
    if(team)s.formation=team.formation(s)
    step(s,follow(s,line,track),world)
    tape?.push(s)
  }
  return s
}

const sessionGhost=[]
const seed=args.has('seed')?Number(args.get('seed'))|0:null
let escorts,last
function crew(){
  syncProgress(storage,profile)
  const key=ctx.line+'-'+o.suit
  if(o.wingmen&&last!==key){
    escorts=squad(world,ctx.line,o.suit)
    last=key
  }
  ctx.team=o.wingmen?escorts:null
  ctx.ghost=ctx.mode==='time'?raceGhost(storage,world,ctx.line,sessionGhost[ctx.line],profile.times[ctx.line]):null
  ctx.cup=ctx.mode==='cup'?field(world,ctx.line,seed??profile.flights+1):null
  ctx.board=null
  ctx.rank=0
}
function start(feature=-1,launch=false) {
  const {line,mode}=ctx
  crew()
  const practice=mode==='free'&&feature>=0
  ctx.auto=false
  ctx.lesson=mode==='school'?lesson():null
  ctx.frozen=ctx.unranked=false
  ctx.note=null
  ctx.checkpoint=practice?feature:-1
  ctx.outcome={}
  ctx.details=false
  ctx.board=null
  ctx.tape=createTape()
  ctx.video=null
  ctx.first=null
  ctx.replayable=false
  stack.length=0
  if(practice){
    const gate=lines[line].features[feature]
    const s=ctx.s=atTime(line,220,gate?gate.d-215:6540)
    const card=s.score=scorecard(line)
    card.furthest=s.d
    card.started=s.d
    card.sector=BOUNDS.filter(x=>x<=s.d).length
    card.next=feature
    s.mult=1
    const name=gate?n(gate):t('Final approach','降落進場')
    note(l(MODES.free)+'  ·  '+name,1.85,'')
  }else{
    ctx.s=createRun(o.suit,line)
    if(launch)step(ctx.s,{launch:true},world)
  }
  ctx.tape.push(ctx.s)
  go(launch||practice?'flight':'ready')
}

// A feature retry from an ended event is separate from the ranked run.
// Keep its mode so that Restart from summit can return to the event.
function leavePractice(){
  if(ctx.resumeMode)ctx.mode=ctx.resumeMode
  ctx.resumeMode=null
}
function demo(){
  leavePractice()
  stack.length=0
  ctx.unranked=true
  ctx.note=null
  ctx.lesson=null
  ctx.s=atTime(1,33.33)
  go('title')
}
function choose(){
  leavePractice()
  stack.length=0
  if(ctx.mode==='school')ctx.mode=o.mode==='school'?'score':o.mode
  ctx.feature=-1
  ctx.auto=false
  go('map')
}
function finish(s){
  ctx.replayable=!!(ctx.tape?.length>2)
  if(ctx.cup?.complete){ctx.board=ctx.cup.board(s);ctx.rank=ctx.cup.rank(s)}
  if(!ctx.unranked){
    syncProgress(storage,profile)
    const before=rewards(profile)
    const training=ctx.mode==='school'
    const outcome=training?{}:record(profile,s,ctx.mode,ctx.rank)
    if(training&&s.phase==='landed'&&ctx.lesson?.index===8){
      // Training includes two real sections and a cut between them.
      // Keep the instructor's passes out of the individual feature log.
      profile.school=true
      profile.flights++
      profile.distance+=Math.floor(s.score.furthest-(s.score.omitted||0))
      if(s.landing.miss<=160)profile.landings++
    }
    if(outcome.fastest&&ctx.replayable){
      const race=sessionGhost[ctx.line]={frames:ctx.tape.encode(),time:s.score.raceTime,splits:raceSplits(s.score)}
      outcome.ghostSaved=saveRace(storage,profile,ctx.line,race)
    }else save()
    const after=rewards(profile)
    outcome.rewards=[]
    for(const key of ['suit','light'])after[key].forEach((b,i)=>{if(b&&!before[key][i])outcome.rewards.push([key,i])})
    ctx.outcome=outcome
  }
  if(s.phase==='impact')go('impact')
}
function skip(){
  const s=ctx.s
  if(s.phase!=='canopy'||!profile.landings||ctx.lesson)return
  s.skipped=true
  while(!ended(s)&&s.t<730){step(s,follow(s,ctx.line),world);ctx.tape?.push(s)}
  finish(s)
  go('results')
}

function action(name,arg) {
  if(interrupted)return
  const {view,s,line,mode}=ctx
  const live=view==='flight'
  // Do not let a delayed pause or flare button discard a finished tape.
  if(view==='impact'&&(name==='pause'||name==='back')){go('results');return}
  if(view==='results'&&ctx.replayable&&mode!=='school'&&s.score.marks.length){
    if(name==='details'||name==='log'||(ctx.details&&name==='back')){
      ctx.details=!ctx.details
      refresh()
      return
    }
    if(name==='watch'&&ctx.details){
      const m=s.score.marks[+arg]
      if(m)action('replay',m.t-1.9)
      return
    }
    if(name==='drill'&&ctx.details&&s.score.marks.some(m=>m.index===+arg)){
      if(mode!=='free')ctx.resumeMode=mode
      ctx.mode='free'
      start(+arg,true)
      return
    }
  }
  if(name==='replay'&&(view==='results'||view==='impact')&&ctx.replayable){
    const tape=arg?.tape||ctx.tape
    ctx.video=player(tape,Number.isFinite(arg)?arg:(arg?.at??tape.start))
    ctx.frozen=false
    go('replay')
    return
  }
  if(view==='replay'&&name!=='mute'){
    if(name==='play'||name==='pause'||name==='primary')ctx.video.toggle()
    if(name==='back'){ctx.video=null;go('results')}
    if(name==='rate')ctx.video.speed()
    if(name==='scrub')ctx.video.scrub(arg)
    if(name==='highlights')ctx.video.highlights()
    if(name==='camera')ctx.video.camera(arg)
    return
  }
  if(name==='primary'){
    if(view==='ready'){
      ctx.tape?.push(s) // replace the initial pose with the actual step-off
      step(s,{launch:true},world)
      go('flight')
    }else if(live)deploy=true
    else if(view==='impact')action('retry')
    return
  }
  if(name==='mute'){
    if(o.sound>0){mutedSound=o.sound;o.sound=0}else o.sound=mutedSound
    save()
    refresh()
    return
  }
  if(name==='language'){o.lang=o.lang==='en'?'zh':'en';save();refresh();return}
  if(name==='back'||name==='resume'||name==='pause'){
    if(playing()){go('pause',true);return}
    if(stack.length){go(stack.pop());return}
    if(view==='results'){choose();return}
    if(view!=='title'){demo();return}
  }
  if(name==='log'&&(view==='map'||view==='title')){
    syncProgress(storage,profile)
    ctx.logLine=line
    go('log',true)
    return
  }
  if(view==='log'&&name==='logLine'){
    ctx.logLine=Number(arg)
    refresh()
    return
  }
  if(view==='log'&&name==='study'){
    stack.length=0
    ctx.mode='free'
    ctx.line=ctx.logLine
    ctx.feature=Number(arg)
    go('map')
    return
  }
  if(name==='settings'||name==='controls'||name==='light'||name==='suit'){go(name,true);return}
  if(name==='map'){choose();return}
  if(name==='title'){demo();return}
  if(name==='school'){ctx.mode='school';ctx.line=0;start();return}
  if(name==='mode'){o.mode=ctx.mode=arg;save();refresh();return}
  if(name==='line'){o.line=ctx.line=+arg;ctx.feature=-1;save();refresh();return}
  if(name==='feature'){
    const count=lines[line].features.length+2
    ctx.feature=(ctx.feature+1+Number(arg)+count)%count-1
    refresh()
    return
  }
  if(name==='enlarge'){
    const el=screen.querySelector('.scout')
    if(el)el.setAttribute('aria-expanded',String(el.classList.toggle('big')))
    return
  }
  if(name==='wingmen'){o.wingmen=!o.wingmen;save();refresh();return}
  if(name==='inspect'&&(view==='suit'||view==='light')){
    if(+arg===ctx.inspect&&rewards(profile)[view][+arg]){action('equip',arg);return}
    const focused=ctx.pad||document.activeElement?.matches(':focus-visible')
    ctx.inspect=+arg;refresh()
    if(focused)screen.querySelectorAll('.choice')[+arg]?.focus()
    return
  }
  if(name==='equip'){
    if((view==='light'||view==='suit')&&rewards(profile)[view][arg]){
      o[view]=+arg;save();action('back')
    }
    return
  }
  if(name==='start'){start(ctx.feature);return}
  if(['results','ready','flight','impact','pause'].includes(view)){
    if(name==='retry'){leavePractice();start(-1,true);return}
    if(name==='featureRetry'&&mode!=='school'){
      if(mode!=='free'){
        if(!['impact','results'].includes(view)||ctx.checkpoint<0||s.phase!=='impact')return
        ctx.resumeMode=mode
        ctx.mode='free'
      }
      start(ctx.checkpoint,true)
      return
    }
  }
  if(!playing())return
  if(name==='deploy'){deploy=true;return}
  if(name==='camera'){
    o.cam=CAMS[(CAMS.indexOf(o.cam)+1)%CAMS.length]
    save()
    note(l(CAMERA[o.cam]),1,'')
  }
  if(name==='guide'){o.guide=!o.guide;save();note(o.guide?t('Guide on','開啟引導'):t('Guide off','關閉引導'))}
  if(name==='auto'&&!ctx.lesson&&!ended(s)){
    ctx.auto=!ctx.auto;ctx.unranked=true;ctx.frozen=false
    if(!ctx.auto)note(t('Practice until restart','重新起飛前皆為練習飛行'),2.9)
  }
  if(name==='skip'&&live)skip()
  if(!ctx.lesson&&(name==='roll'||name==='backfly')&&trick(s,name==='backfly',s.steer<0?-1:1))audio.effect('roll',s.steer)
}

screen.addEventListener('click',e=>{
  if(e.target.matches('.cinema')){e.target.classList.toggle('clean');return}
  const button=e.target.closest('button[data-act]')
  if(!button||button.disabled)return
  audio.effect('click')
  action(button.dataset.act,button.dataset.arg)
})
screen.addEventListener('input',e=>{
  const el=e.target,key=el.dataset.setting
  if(key==='scrub'){ctx.video.seek(+el.value);return}
  if(key==='director'){ctx.video.camera(el.value);return}
  if(!(key in o))return
  o[key]=el.type==='checkbox'?el.checked:typeof o[key]==='number'?+el.value:el.value
  save()
  if(el.type==='range')el.previousElementSibling.textContent=Math.round(o[key]*100)+'%'
  if(key==='lang'||key==='steady'||key==='assist'){
    const focus=document.activeElement===el
    const panel=el.closest('.panel')
    const y=panel?.scrollTop
    refresh()
    const next=screen.querySelector('[data-setting="'+key+'"]')
    if(focus)next?.focus({preventScroll:true})
    if(panel&&next)next.closest('.panel').scrollTop=y
  }
})
addEventListener('resize',()=>{if(!ctx.pad&&ctx.touch!==controls.touch())refresh()})

function nextDrill(){
  // Keep a fresh tape so replay never jumps across the omitted middle.
  const card=ctx.s.score
  const s=ctx.s=atTime(0,220,6540)
  s.score=card
  card.next=lines[0].features.length
  card.omitted=s.d-card.furthest
  card.furthest=s.d
  s.mult=1
  card.sector=BOUNDS.length-1
  ctx.first=ctx.tape
  ctx.tape=createTape()
  ctx.tape.push(s)
  ctx.lesson=lesson(6)
  ctx.note=null
  go('flight')
}
function tick(input){
  const {s,line,mode}=ctx
  if(ctx.view==='title'){
    if(s.d>=6780||ended(s))ctx.s=atTime(1,29.8)
    else step(s,follow(s,1),world)
    return
  }
  if(ctx.view==='impact'||s.phase==='landed'){
    s.phaseTime+=DT
    if(s.phase==='landed'){s.t+=DT;ctx.tape?.push(s)}
    if(s.phaseTime>(s.phase==='landed'?2.7:.69))go('results')
    return
  }
  if(ctx.view!=='flight'||ended(s))return
  const u=input?{...input}:controls.sample()
  if(deploy){u.deploy=true;deploy=false}
  const c=s.score
  const brushes=c.brushes,next=c.next,sector=c.sector,near=c.nearMisses,tricks=c.tricks
  let cmd
  if(ctx.lesson&&!ctx.auto){
    const before=ctx.lesson.index
    cmd=teach(ctx.lesson,s,u,{touch:ctx.touch,pad:controls.pad(),lang:o.lang,invert:o.invert,guide:o.guide})
    if(ctx.lesson.cut){nextDrill();return}
    if(!cmd){acc=0;return}
    if(ctx.lesson.index>before)audio.effect('gate')
  }else cmd=ctx.auto?follow(s,line):assist(s,u,o.assist,line)
  if(!ctx.auto&&s.phase==='canopy'&&cmd.steer)cmd.steer/=canopyRate(s)
  if(ctx.team)s.formation=ctx.team.formation(s)
  if(!ctx.lesson&&!ctx.auto&&lookout(s,cmd,world.grid))audio.effect('obstacle',s.obstacle.pan)
  s.winter=o.light===4
  step(s,cmd,world)
  ctx.tape?.push(s)
  if(ended(s)){finish(s);return}
  const features=lines[line].features
  if(features[next]&&s.d>features[next].d-195)ctx.checkpoint=next
  else if(s.d>=6560)ctx.checkpoint=features.length
  if(ctx.lesson)return
  if(c.sector>sector){
    ctx.rank=ctx.cup?.rank(s)||0
    if(mode!=='time')note(t('Banked  ','入帳  ')+number(c.banked)+(ctx.rank?'    #'+ctx.rank:''))
  }
  if(c.nearMisses>near)note(t('Near miss','擦身而過'),.82,'')
  if(c.tricks>tricks){
    const move=s.halfRoll?(s.back?t('Back flight','仰飛'):t('Face down','俯飛')):t('Roll','側滾')
    note(move+(c.bonus?'  +'+number(c.bonus):''),1.1,'gate')
  }
  if(c.next!==next){
    const m=c.marks.at(-1)
    const f=features[next]
    const miss=m.offset>f.width?t('  ·  Wide','  ·  偏離航線'):t('  ·  Too high','  ·  太高')
    const chain=m.hit&&c.chain>1?'   ·   '+c.chain+t(' linked',' 連擊'):''
    let detail=m.hit?'  +'+number(m.value)+chain:miss
    if(mode==='time'){
      const split=raceSplits(c)[next],prior=ctx.ghost?.splits?.[next]??ctx.ghost?.pace(f.d)
      const clock=prior?(split<prior?'−':'+')+Math.abs(split-prior).toFixed(2)+' s':timeString(split)
      detail=m.hit?'   '+clock:miss+'  +'+TIME_PENALTY+' s'
    }
    note(n(features[next])+detail,mode==='time'?2.3:1.7,m.hit?'gate':'radio')
  }
  if(c.brushes>brushes)note(t('Brush  ·  chain lost','擦碰  ·  連擊中斷'),1.7,'brush')
}

// A backgrounded page can lose its drawing context without losing the
// document. Stop the simulation and keep the existing run and recording.
let interrupted=null
stage.canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault()
  if(interrupted)return
  if(playing()&&!ended(ctx.s))go('pause',true)
  controls.clear()
  audio.suspend()
  interrupted=document.createElement('aside')
  interrupted.className='view veil'
  interrupted.setAttribute('role','status')
  interrupted.textContent=t('Graphics interrupted. Waiting for the display to recover…','畫面中斷，正在等候顯示功能恢復…')
  document.body.append(interrupted)
})
stage.canvas.addEventListener('webglcontextrestored',()=>{
  interrupted?.remove()
  interrupted=null
  previous=0
  controls.clear()
})
function frame(now){
  if(interrupted)return
  const dt=previous?clamp((now-previous)/1000,0,.1):0
  previous=now
  controls.poll()
  if(controls.pad()!==ctx.pad){
    screen.classList.toggle('pad',controls.pad())
    if(playing()||ctx.view==='map')refresh()
    else ctx.pad=controls.pad()
  }
  if(ctx.cup&&!ctx.cup.complete&&(playing()||ctx.view==='results'||ctx.view==='impact')){
    if(ctx.cup.advance()&&ended(ctx.s)){
      ctx.board=ctx.cup.board(ctx.s)
      if(ctx.view==='results')refresh()
    }
  }
  const running=!ctx.frozen&&['title','flight','impact'].includes(ctx.view)
  if(running){
    acc+=dt*(ctx.lesson?.rate||1)
    let quantum=DT/canopyRate(ctx.s)
    while(acc>=quantum){
      acc-=quantum
      tick()
      quantum=DT/canopyRate(ctx.s)
    }
  }
  const {view,video}=ctx
  const replay=view==='replay'
  if(replay&&!ctx.frozen)video.advance(dt)
  const s=replay?video.frame:ctx.s
  const cam=replay?video.shot.cam:view==='title'?'hero':o.cam
  if(view==='ready'&&!ctx.frozen)s.rest=(s.rest||0)+dt
  const active=running||view==='ready'||(replay&&!video.state.paused&&!ctx.frozen)
  const group=playing()||replay||view==='pause'
  const preview=loop?.frame(dt,ctx.frozen||matchMedia('(prefers-reduced-motion:reduce)').matches)
  if(ctx.pose){
    const pose=ctx.pose
    if(!ctx.frozen&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
      pose.rest+=dt
      pose.t+=dt
    }
    const look={...o,shake:0,distortion:.23}
    if(view==='suit')look.suit=ctx.inspect
    else look.light=ctx.inspect
    stage.draw(pose,view==='suit'?'rig':'outlook',false,null,null,null,look)
  }else if(preview){
    stage.draw(preview,'chase')
    loop.paint(stage.canvas)
  }else stage.draw(s,cam,view==='flight'&&o.guide&&!ctx.hidden,replay?video.shot:null,group&&ctx.team,group&&ctx.ghost)
  const volume=view==='title'?.38:1
  audio.update(s,{sound:o.sound*volume,music:o.sound?o.music:0,paused:!active,light:o.light,cam,
    camera:stage.camera,herd:world.herd,cameraRoll:o.steady?0:o.cameraRoll,view,mode:ctx.mode,unranked:ctx.unranked,replayRate:replay?video.shot.rate:1},dt)
  display(s)
  if(!window.__frames){
    mark('draw')
    const loading=document.getElementById('ascent')
    if(args.get('view')!=='loading'){
      loading.style.opacity=0
      setTimeout(()=>loading.remove(),230)
    }
  }
  window.__frames=(window.__frames||0)+1
}

// Advance a test controller in exact simulation ticks. Supports repeatable
// touch, school, crash and landing captures without relying on frame cadence.
function advance(seconds,input={}) {
  ctx.frozen=true
  ctx.unranked=true
  for(let i=0;i<seconds/DT&&['flight','impact'].includes(ctx.view);i++){
    const before=ctx.s.t
    tick(input)
    if(ctx.lesson?.waiting&&ctx.s.t===before)break
  }
  return {view:ctx.view,t:ctx.s.t,phase:ctx.s.phase,step:ctx.lesson?.index,waiting:ctx.lesson?.waiting}
}

function seek(time,lowerBy=0) {
  crew()
  ctx.lesson=null
  ctx.tape=null;ctx.replayable=false
  ctx.s=atTime(ctx.line,time,Infinity,null,ctx.team,lowTrack(lowerBy))
  if(ctx.cup&&time>0){while(!ctx.cup.advance()){}ctx.rank=ctx.cup.rank(ctx.s)}
  ctx.unranked=true
  ctx.note=null
  go(time>0||ctx.auto?'flight':'ready')
}

function preview(view,time){
  ctx.note=null
  ctx.first=null
  ctx.unranked=true
  crew()
  ctx.auto=args.get('autopilot')==='1'
  if(view==='school'){ctx.mode='school';ctx.line=0;start();ctx.frozen=args.get('freeze')==='1';return}
  if(view==='title'){demo();if(time)ctx.s=atTime(1,time);return}
  if(view==='flight'||view==='ready'||view==='start'){seek(time||0);return}
  ctx.details=view==='details'
  if(ctx.details)view='results'
  const highlights=view==='highlights'
  if(highlights)view='replay'
  if(view==='results'||view==='replay'){
    ctx.tape=createTape()
    ctx.s=atTime(ctx.line,240,Infinity,ctx.tape,ctx.team)
    if(ctx.s.phase==='landed'){
      while(ctx.s.phaseTime<2.7){
        ctx.s.phaseTime+=DT
        ctx.s.t+=DT
        ctx.tape.push(ctx.s)
      }
    }
    ctx.replayable=true
    if(ctx.cup){while(!ctx.cup.advance()){}ctx.board=ctx.cup.board(ctx.s)}
    if(view==='replay'){
      ctx.video=player(ctx.tape,time||0,args.get('cam')||'auto')
      if(args.has('clip'))ctx.video.focus(+args.get('clip'),+args.get('offset'))
      else if(highlights)ctx.video.highlights()
    }
    go(view)
    return
  }
  if(view==='canopy'||view==='landing'){
    ctx.s=atTime(ctx.line,time||({canopy:144,landing:157})[view]+[0,6.3,8.6][ctx.line])
    go(view==='results'?'results':'flight')
    return
  }
  if(['stall','brush','impact'].includes(view)){
    const s=ctx.s=atTime(ctx.line,time||14.2)
    if(view==='impact'){s.phase='impact';s.cause='ground';s.phaseTime=0;settle(s);go('impact');return}
    if(view==='stall'){s.stall=.8;s.speed=28;s.pitch=1}
    if(view==='brush'){s.y+=.63-s.agl;s.agl=.63;s.bank=.42;s.shake=1;s.lastBrush=s.t-.06;note(t('Brush  ·  chain lost','擦碰  ·  連擊中斷'))}
    go('flight')
    return
  }
  ctx.s=atTime(ctx.line,time||36)
  if(view==='pause')stack.push('flight')
  if(view==='suit'||view==='light')stack.push('map')
  if(view==='map'&&args.has('feature'))ctx.feature=clamp(Number(args.get('feature'))|0,-1,lines[ctx.line].features.length)
  go(view)
}
const initial=args.get('view')||(['t','cam','autopilot','hud','line'].some(k=>args.has(k))?'flight':'title')
preview(initial==='loading'?'title':initial,+args.get('t'))
mark('preview')
stage.renderer.setAnimationLoop(frame)
window.game={ready:true,debug:{
  startProbe(time=0){
    ctx.auto=true
    seek(time)
    ctx.tape=createTape()
    ctx.tape.push(ctx.s)
    audio.unlock()
    ctx.frozen=false
    stage.probe.start()
  },
  advance,boot,
  probeDone:stage.probe.done,probe:stage.probe.summary,
  seek,view:preview,action,line:i=>{ctx.line=i},auto:b=>{if(b)ctx.unranked=true;ctx.auto=b},freeze:b=>ctx.frozen=b,
  cam:c=>o.cam=c,light:i=>o.light=i,state:()=>({...ctx.view==='replay'?ctx.video.frame:ctx.s}),
  clip:(i,offset)=>{if(i===undefined)return ctx.video.clips;ctx.video.focus(i,offset);return ctx.video.state},
  replay:(time,c)=>{if(c)ctx.video.camera(c);ctx.video.seek(time);return ctx.video.state},
  mode:()=>({view:ctx.view,mode:ctx.mode,line:ctx.line,auto:ctx.auto,feature:ctx.feature,checkpoint:ctx.checkpoint}),
  lesson:()=>ctx.lesson,rank:()=>ctx.cup?.board(ctx.s),daylight:stage.daylight,stats:stage.stats,audio:()=>audio.stats(),settings:o,profile
}}

// Deterministic human-input harness. Only available with storage disabled.
// It goes through the same live controls, score settlement and UI as RAF.
if(args.has('test')){
  window.game.debug.pose=(x,y,d,heading=0,angle=.23)=>{
    if(![x,y,d,heading,angle].every(Number.isFinite))return
    ctx.frozen=ctx.unranked=true
    Object.assign(ctx.s,{x,y,d,heading,angle,agl:y-groundAt(x,d),roll:0,bank:0,steer:0,pitch:0})
    return ctx.s.agl
  }
  window.game.debug.ticks=count=>{
    ctx.frozen=true
    for(let i=0;i<count&&['flight','impact'].includes(ctx.view);i++){
      if(!(i%2)&&ctx.cup&&!ctx.cup.complete)ctx.cup.advance()
      tick()
      if(ctx.lesson?.waiting)break
    }
  }
  window.game.debug.ghost=t=>ctx.ghost?{
    personal:ctx.ghost.personal,time:ctx.ghost.time,splits:ctx.ghost.splits,frame:ctx.ghost.sample(t)
  }:null
}

