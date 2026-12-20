// Optional end-to-end playthrough in a single render-host tab.
//   node tools/career.mjs
//   node tools/career.mjs --dist --shots
//   node tools/career.mjs --dist --touch --size=390x844 --lang=zh --shots
// Both input paths use ?test=1, which disconnects persistent storage. The
// clock advances only by sampling the live controls in ordinary game ticks.
// No pilot, score, profile, recording or unlock is injected into the page.
// Optional --shots captures milestones under .work. Use --quality=0, 1
// or 2, --lang=zh for Traditional Chinese, and --size=WIDTHxHEIGHT.
import {args,render} from './host.mjs'
import {lineX,PULL} from '../src/terrain.js'

// Run in the browser. The only steering aid supplied by the test is a
// coarse strip of bearings down the same line the player sees on the map.
function install(routes,pull,touch) {
  const d=window.game.debug
  const state=d.state, mode=d.mode, p=d.profile
  function expect(ok,reason) {
    if(ok)return
    const {phase,t,x,d:distance,agl,cause}=state()
    throw Error(reason+' '+JSON.stringify({...mode(),phase,t,x,distance,agl,cause}))
  }
  expect(new URLSearchParams(location.search).get('test')==='1'&&d.ticks&&d.ghost,
    'The isolated test clock is missing. Rebuild before testing the distribution.')
  expect(mode().view==='title'&&!p.flights&&!p.landings&&!p.school,'Expected a fresh profile')

  function view(name) {
    expect(mode().view===name,'Expected '+name)
    expect(!/undefined|NaN|Infinity/.test(document.querySelector('#screen').innerText),'Invalid screen value')
  }
  function find(selector) {
    const el=document.querySelector(selector)
    expect(el&&el.getClientRects().length&&!el.disabled,'Missing control '+selector)
    return el
  }
  // Touch points are computed from the live control rectangles. Test
  // visibility with normal hit testing before dispatching a contact.
  function contact(el,down,x=0,y=0) {
    const box=el.getBoundingClientRect()
    const clientX=box.x+box.width*(.5+.42*x), clientY=box.y+box.height*(.5+.42*y)
    const target=document.elementFromPoint(clientX,clientY)
    if(down)expect(el.contains(target),'Covered control '+(el.dataset.act||el.className))
    const surface=target||document.body
    surface.dispatchEvent(new PointerEvent(down?'pointerdown':'pointerup',{
      clientX,clientY,pointerType:'touch',pointerId:7,bubbles:true,cancelable:true,buttons:+down
    }))
  }
  function click(action,arg) {
    const el=find('button[data-act="'+action+'"]'+(arg==null?'':'[data-arg="'+arg+'"]'))
    if(touch) {
      el.scrollIntoView({block:'nearest'})
      contact(el,true)
      contact(el,false)
    }
    el.click()
  }
  function input(name,value) {
    const el=find('[data-setting="'+name+'"]')
    el.value=value
    el.dispatchEvent(new Event('input',{bubbles:true}))
  }
  function inspect(index,unlocked=true) {
    click('inspect',index)
    const equip=document.querySelector('[data-act="equip"]')
    expect(unlocked?equip&&+equip.dataset.arg===index:!equip,'Incorrect unlock '+mode().view+' '+index)
  }
  function ready(course,line) {
    view('ready')
    expect(mode().mode===course&&mode().line===line&&!mode().auto,'Wrong flight selection')
    d.freeze(true)
  }
  function prompt(index) {
    d.ticks(7200)
    const l=d.lesson()
    expect(l?.waiting&&l.index===index&&l.prompt,'Missing school task '+index)
  }

  function control(code,down) {
    if(touch) {
      const axes={KeyA:[-1,0],KeyD:[1,0],KeyS:[0,1],ArrowDown:[0,1],KeyW:[0,-1],ShiftLeft:[0,0]}
      const selector=code==='ShiftLeft'?'.flare':'.joystick'
      contact(down?find(selector):document.body,down,...axes[code])
    }else{
      document.body.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true,cancelable:true}))
    }
  }
  function hold(code,ticks) {
    if(code==='Space')click(d.lesson().active==='transfer'?'primary':'deploy')
    else control(code,true)
    d.ticks(ticks)
    if(code!=='Space')control(code,false)
  }

  // Between host key events, change the held key or touch position every
  // fifth of a second as necessary to stay near the bearing.
  function glide(stop=pull) {
    const route=routes[mode().line]
    let held=''
    function steer(code) {
      if(code===held)return
      if(held)control(held,false)
      if(code)control(code,true)
      held=code
    }
    let s=state()
    while(s.phase==='flight'&&s.d<stop&&s.t<210) {
      const q=(s.d+80)/20, i=Math.floor(q)
      const aim=route[i]*(i+1-q)+route[i+1]*(q-i)
      const error=Math.atan2(aim-s.x,80)-s.heading
      steer(Math.abs(error)<.08?'':error<0?'KeyA':'KeyD')
      d.ticks(stop===pull&&stop-s.d<18?1:24)
      const next=state()
      expect(next.t>s.t,'Steering made no progress')
      s=next
    }
    steer('')
    expect(s.phase==='flight'&&s.d>=stop,'Could not reach '+stop)
    if(stop===pull)expect(s.score.time&&s.agl>35,'Pull line not cleared')
    return s
  }
  function opened() {
    d.ticks(148)
    expect(state().phase==='opening'&&state().pullDistance>=pull,'Opening shock')
    d.ticks(170)
    expect(state().phase==='canopy'&&state().flareTime<0,'Canopy did not open')
  }
  function finalApproach() {
    let s=state()
    while(s.phase==='canopy'&&s.agl>3.6&&s.phaseTime<90) {
      d.ticks(s.agl>10?24:1)
      const next=state()
      expect(next.t>s.t,'Approach made no progress')
      s=next
    }
    expect(s.phase==='canopy'&&s.agl>3.3&&s.agl<=3.6,'Flare window')
  }
  // The displayed rows, including any loss, must add to the headline.
  function receipt() {
    const s=state(), course=mode().mode
    const headline=find('.metric').firstChild.textContent
    const values=[...document.querySelectorAll('.receipt>.pair strong')].map(el=>el.textContent)
    const points=value=>Number(value.replaceAll(',',''))
    if(course==='time'){
      const [minutes,seconds]=headline.split(':').map(Number)
      expect(Math.abs(minutes*60+seconds-s.score.raceTime)<.006,'Time shown does not match race')
      expect(parseFloat(values[1])===Math.round(s.score.raceTime-s.score.time),'Time penalty shown')
    }else{
      if(course==='school')values.shift() // training step count
      const sum=values.reduce((n,v)=>n+points(v),0)
      expect(points(headline)===s.score.result&&sum===s.score.result,
        'Points breakdown does not match score')
    }
  }
  function result(course) {
    view('results')
    const s=state()
    expect(mode().mode===course&&s.phase==='landed'&&s.landing.miss<=160,'Expected field landing')
    if(!s.skipped)expect(s.landing.points>0&&s.landing.sink<3.5,'Flare not credited')
    receipt()
    return s.score
  }
  function standings() {
    const board=d.rank()
    expect(board.length===6&&new Set(board.map(e=>e.name)).size===6,'Missing rivals')
    for(const [i,e] of board.entries()){
      const prev=board[i-1]
      expect(e.rank===i+1&&(!prev||(!prev.out&&e.out)||prev.out===e.out&&prev.points>=e.points),
        'Standings are out of order')
    }
    return board.find(row=>row.player)
  }
  function match(a,b,metres) {
    return a.phase===b.phase&&Math.hypot(a.x-b.x,a.y-b.y,a.d-b.d)<metres
  }
  function records(){
    return JSON.stringify([p.best,p.medals,p.times,p.cup])
  }
  function mapRecord(line,record) {
    view('map')
    const row=find('.route[data-arg="'+line+'"]')
    expect(row.textContent.trim().endsWith(record),'Map is missing record '+record)
  }
  function mapReplay(x,y,min,max) {
    view('results')
    const chart=find('#chart')
    chart.scrollIntoView({block:'nearest'})
    const box=chart.getBoundingClientRect()
    const clientX=box.x+box.width*x,clientY=box.y+box.height*y
    expect(document.elementFromPoint(clientX,clientY)===chart,'Map is covered')
    chart.dispatchEvent(new MouseEvent('click',{clientX,clientY,bubbles:true}))
    view('replay')
    expect(state().d>min&&state().d<max,'Incorrect result map seek')
  }
  window.career={d,p,state,mode,expect,view,find,click,input,inspect,ready,prompt,hold,glide,opened,finalApproach,
    result,receipt,standings,match,records,mapRecord,mapReplay}
}

const touch=!!args.touch,lang=args.lang==='zh'?'zh':'en'
const dimensions=args.size||(touch?'390x844':'1152x648')
const quality=Number(args.quality??(touch?0:2))
if(!/^\d+x\d+$/.test(dimensions)||![0,1,2].includes(quality))throw Error('Use --size=WIDTHxHEIGHT and --quality=0, 1 or 2')
const size=dimensions.split('x').map(Number)
const routes=[0,1,2].map(line=>Array.from({length:360},(_,i)=>Math.round(lineX(line,i*20)*100)/100))
const steps=[
  {waitFor:'window.game?.ready&&window.__frames>=2'},
  {eval:'('+install+')('+JSON.stringify(routes)+','+PULL+','+touch+')'}
]
const page=fn=>steps.push({eval:'('+fn+')(window.career)'})
const call=(name,...values)=>steps.push({eval:'window.career.'+name+'(...'+JSON.stringify(values)+')'})
const click=(...args)=>call('click',...args)
const action=(press,name,arg)=>touch?click(name,arg):steps.push({press})
const hold=(code,ticks)=>touch?call('hold',code,ticks):
  steps.push({keyDown:code},{eval:'window.game.debug.ticks('+ticks+')'},{keyUp:code})
const paint=label=>{
  page(c=>{c.frame=window.__frames+2})
  steps.push({waitFor:'window.__frames>=window.career.frame'})
  if(label&&args.shots)steps.push({shot:'.work/career-'+dimensions+'-'+lang+'-q'+quality+'-'+label+'.png'})
}
const photo=label=>{if(args.shots)paint(label)}
const launch=(course,line)=>{
  action('Space','start')
  call('ready',course,line)
  action('Space','primary')
}
const open=()=>{
  page(c=>{c.glide()})
  action('Space','deploy')
  call('opened')
  if(touch)paint()
}
const flare=()=>{
  call('finalApproach')
  hold('ShiftLeft',540)
}

// Exercise the options UI and all eight interactive lessons.
click('settings')
call('input','assist',2)
action('Escape','back')
click('school')
call('ready','school',0)
action('Space','primary')
for(const [i,code] of ['KeyS','KeyA','KeyW','KeyS','KeyD','Space','Space','ShiftLeft'].entries()){
  call('prompt',i)
  if(touch&&i>=5)paint(['transfer','pull','flare'][i-5])
  hold(code,1)
}
page(c=>{
  c.d.ticks(600)
  c.result('school')
  c.expect(c.p.school&&c.p.landings===1&&c.p.flights===1&&c.p.distance>1500&&c.p.distance<3000&&!c.p.features&&c.d.lesson().index===8,'School progression')
  c.expect(c.d.settings.assist===2,'Control option did not persist')
  return 'School passed, landing and training suit unlocked'
})
paint('school')
// School has two disjoint clips. Both ends of the map must select the
// corresponding recording, without scrubbing across the omitted middle.
call('mapReplay',.16,.24,150,1600)
action('KeyP','play')
page(c=>{c.expect(+c.find('[data-setting="scrub"]').max<70,'School glacier tape')})
photo('school-glacier')
action('Escape','back')
call('mapReplay',.895,.76,6970,7400)
action('KeyP','play')
page(c=>{c.expect(+c.find('[data-setting="scrub"]').min>95,'School landing tape')})
photo('school-landing')
action('Escape','back')
action('Space','map')
click('suit')
call('inspect',1)
call('inspect',2,false)
action('Escape','back')
click('light')
call('inspect',3)
call('inspect',4,false)
action('Escape','back')

// Earn a medal with the escorts, including a roll, opening, brake and flare.
click('wingmen')
launch('score',0)
page(c=>{
  const s=c.glide(430)
  c.expect(c.d.settings.wingmen&&s.score.formation>0,'No formation points')
})
photo('formation')
page(c=>{c.glide(2045)})
paint('chain')
page(c=>{
  c.expect(document.querySelectorAll('#passes .passed').length===3,'Live pass count')
  c.expect(c.state().score.chain===3&&c.find('#cue').textContent.includes('3'),'Missing linked pass')
})
action('KeyP','pause')
page(c=>{
  c.view('pause')
  const card=c.state().score
  const sum=[...document.querySelectorAll('.snapshot b')].slice(0,2).map(n=>Number(n.textContent.replaceAll(',','')))
  c.expect(sum[0]===Math.round(card.banked)&&sum[0]+sum[1]===Math.round(card.total),'Paused risk breakdown')
})
photo('risk')
action('KeyP','resume')
page(c=>{c.glide(6670)})
action('KeyQ','roll')
open()
hold('ArrowDown',84)
page(c=>{c.expect(c.state().brakes>.8,'Brakes did not respond')})
flare()
page(c=>{
  const card=c.result('score')
  c.expect(card.passed===8&&card.tricks===1&&card.medal>=2,'Missing gates, trick or medal')
  c.expect(c.p.best[0]===card.result&&c.p.medals[0]===card.medal&&c.p.flights===2,'Score record mismatch')
  c.find('.prize')
  c.points=c.find('.metric').firstChild.textContent
  return 'Score '+card.result+' points, '+Math.round(card.formation)+' formation, '+card.passed+' gates, medal '+card.medal
})
// A hidden practice shortcut must not discard the replay of a landed run.
page(c=>{
  c.d.action('featureRetry')
  c.view('results')
  c.expect(c.mode().mode==='score','Practice shortcut discarded a landed run')
})
paint('score')
// Click the middle of the heat map and verify it opens the middle of the flight.
call('mapReplay',.5,.5,2300,4800)
action('Escape','back')
action('Escape','map')
page(c=>{c.mapRecord(0,c.points)})
click('wingmen')
action('ArrowRight','mode','time')
action('ArrowDown','line',1)

// Store the first timed run. Compare the same instant in the replay and
// in the compact personal ghost after restarting from the results screen.
launch('time',1)
page(c=>{
  c.mark=c.glide(2720)
  const pace=c.d.ghost(c.mark.t)
  c.expect(!pace.personal&&pace.frame.phase==='flight','Missing pace flyer')
})
open()
action('KeyK','skip')
page(c=>{
  const card=c.result('time')
  c.expect(c.state().skipped&&!card.landing&&card.passed===10,'Skipped approach')
  c.expect(card.time===card.raceTime&&card.raceTime===c.p.times[1]&&!c.p.best[1],'Timed record mismatch')
  c.splits=card.marks.map(m=>m.t)
  c.beforeReplay=c.records()
  c.time=c.find('.metric').textContent
  return 'Time trial '+card.raceTime.toFixed(2)+' s, landing skipped'
})
paint('time')
action('KeyV','replay')
action('KeyP','play')
page(c=>{
  c.view('replay')
  c.input('scrub',c.mark.t)
  c.input('director','ground')
  c.click('rate')
})
paint('replay')
page(c=>{
  c.expect(c.match(c.mark,c.state(),.65)&&c.find('#rate').textContent==='2×','Replay pose or speed')
  c.expect(c.find('[data-setting="director"]').value==='ground','Camera selection')
})
if(touch)page(c=>{c.input('scrub',c.mark.t+4)})
else steps.push({press:'ArrowRight'})
page(c=>{c.expect(Math.abs(c.state().t-c.mark.t-4)<.02,'Replay seek')})
action('Escape','back')
action('KeyR','retry')
page(c=>{
  c.d.freeze(true)
  c.view('flight')
  const ghost=c.d.ghost(c.mark.t)
  c.expect(ghost.personal&&ghost.time===c.p.times[1]&&c.match(c.mark,ghost.frame,.04),'Personal ghost pose')
  c.expect(JSON.stringify(ghost.splits)===JSON.stringify(c.splits),'Personal splits')
  c.expect(c.records()===c.beforeReplay&&c.p.flights===3,'Replay altered records')
  c.glide(245)
  return 'Replay, retry and stored ghost match the flown line'
})
// Pull up over the first timing gate. Check the missed checkpoint adds
// the correct penalty and a slower finish leaves the original ghost intact.
hold('KeyS',840)
page(c=>{
  const s=c.glide(600)
  c.expect(!s.score.marks[0].hit&&c.d.ghost(s.t).frame.d>s.d+25,'Personal ghost should be ahead')
})
paint('ghost')
open()
action('KeyK','skip')
page(c=>{
  const card=c.result('time')
  c.expect(card.passed===9&&Math.abs(card.time+8-card.raceTime)<.001,'Missed feature penalty')
  c.expect(card.raceTime>c.p.times[1]&&c.records()===c.beforeReplay,'Slower time replaced the record')
  return 'Missed gate added 8 s, personal best held at '+c.time
})
photo('penalty')
action('KeyL','details')
page(c=>{
  c.view('results')
  const first=c.find('.splitRow.missed')
  c.expect(first.querySelector('.crossInfo').textContent.includes('+8 s'),'Missing split penalty')
  const diff=c.state().score.marks[0].t+8-c.splits[0]
  c.expect(first.querySelector('.loss')?.lastChild.textContent==='+'+diff.toFixed(2)+' s','Lost time in the comparison')
  c.expect(document.querySelectorAll('.splitName').length===10,'Incomplete splits')
})
paint('splits')
click('watch',4)
page(c=>{
  c.view('replay')
  c.expect(Math.abs(c.state().d-3680)<160,'Incorrect selected replay')
  c.d.freeze(true)
})
action('KeyH','highlights')
page(c=>{c.expect(c.d.clip().some(m=>m.kind==='closest'),'Missing close approach')})
paint('highlights')
action('Escape','back')
click('drill',4)
page(c=>{
  c.d.freeze(true)
  c.view('flight')
  c.expect(c.mode().checkpoint===4&&c.mode().mode==='free','Selected feature not practised')
  c.expect(c.records()===c.beforeReplay,'Practice changed a ranked result')
  return 'Penalty splits, highlight edit and replay to practice'
})
if(touch)click('pause')
action('KeyR','retry')
page(c=>{
  c.d.freeze(true)
  const ghost=c.d.ghost(c.mark.t)
  c.expect(ghost.personal&&c.match(c.mark,ghost.frame,.04),'Slower run replaced personal ghost')
  c.glide(945)
})
// After a ranked crash, F enters free practice at the previous feature.
// Complete the run and use R to re-enter the original timed event.
action('Space','deploy')
page(c=>{
  c.d.ticks(120)
  c.view('results')
  c.expect(c.mode().mode==='time'&&c.state().cause==='low'&&c.mode().checkpoint===0,'Timed crash')
  c.find('[data-act="featureRetry"]')
  c.expect(c.records()===c.beforeReplay,'Timed impact affected records')
})
photo('timed-impact')
action('KeyF','featureRetry')
page(c=>{
  c.d.freeze(true)
  c.view('flight')
  const m=c.mode(),s=c.state()
  c.expect(m.mode==='free'&&m.line===1&&m.checkpoint===0&&s.d>290&&s.d<350,'Timed feature retry')
  c.expect(!c.d.ghost(s.t)&&!s.score.banked&&s.score.furthest-s.score.started<35,'Practice retained race state')
})
open()
action('KeyK','skip')
page(c=>{
  const card=c.result('free')
  c.expect(card.raceTime&&card.qualified&&c.records()===c.beforeReplay,'Practice altered timed or score records')
  c.find('[data-act="retry"]')
})
photo('timed-practice')
action('KeyR','retry')
page(c=>{
  c.d.freeze(true)
  c.view('flight')
  const m=c.mode()
  c.expect(m.mode==='time'&&m.line===1&&m.checkpoint===-1&&c.state().d<20,'Ranked mode not restored')
  c.expect(c.d.ghost(c.mark.t).personal&&c.records()===c.beforeReplay,'Original ghost or records lost')
  return 'Timed crash, free retry, full practice landing and ranked restart'
})
action('KeyP','pause')
click('map')
page(c=>{c.mapRecord(1,c.time)})
action('ArrowRight','mode','cup')
action('ArrowDown','line',2)

// The field advances through its real fixed-step batches alongside us.
launch('cup',2)
page(c=>{
  const s=c.glide(3200),row=c.standings()
  c.expect(row.points===Math.round(s.score.banked)&&row.points>0,'Live banked standings')
})
open()
flare()
page(c=>{
  const card=c.result('cup'),row=c.standings()
  c.expect(card.qualified&&!row.out&&row.points===card.result&&row.rank===c.p.cup[2],'Final standings')
  c.expect(document.querySelectorAll('.ranking .pair').length===6,'Standings panel')
  c.expect(c.p.distance>=20000&&c.p.medals[2]>=2&&c.p.flights===7,'Career progression')
  c.beforePractice=c.records()
  return 'Competition #'+row.rank+' of 6, '+card.result+' points'
})
paint('cup')

// Fail a low opening after banking a section. Retry that feature, then
// start directly on the final approach and confirm the records are intact.
action('Escape','map')
page(c=>{c.mapRecord(2,'#'+c.p.cup[2])})
action('ArrowRight','mode','free')
action('BracketRight','feature',1)
page(c=>{
  c.expect(c.mode().mode==='free'&&c.mode().feature===0,'Free-flight section')
  c.click('enlarge')
  c.find('.scout[aria-expanded="true"]')
})
photo('scout')
page(c=>{
  c.click('start')
  c.d.freeze(true)
  c.entry=c.state().d
  const s=c.glide(945)
  c.expect(s.score.banked>0&&s.agl<32,'Expected low flight past the first bank')
  c.bank=Math.round(s.score.banked)
})
action('Space','deploy')
page(c=>{
  c.d.ticks(1)
  c.view('impact')
  const {score,cause}=c.state()
  c.expect(cause==='low'&&score.result===c.bank&&score.dropped>0,'Banked impact settlement')
  c.d.action('pause')
  c.view('results')
  c.receipt()
  c.expect(c.records()===c.beforePractice,'Impact changed course records')
  return 'Low pull kept '+c.bank+' banked points and dropped '+score.dropped
})
photo('impact')
action('KeyF','featureRetry')
page(c=>{
  c.d.freeze(true)
  c.expect(c.mode().checkpoint===0&&Math.abs(c.state().d-c.entry)<35,'Feature retry')
})
action('KeyP','pause')
click('map')
action('BracketLeft','feature',-1)
page(c=>{
  c.expect(c.mode().feature===10,'Final approach not selectable')
  c.click('start')
  c.d.freeze(true)
  c.expect(c.state().d>6500&&c.state().score.total===0,'Final approach start')
})
open()
action('KeyK','skip')
page(c=>{
  c.result('free')
  c.expect(c.records()===c.beforePractice,'Practice changed course records')
  return 'Feature retry and final-approach practice preserved ranked records'
})
action('Escape','map')
for(const [name,index] of [['suit',2],['light',4]]){
  click(name)
  for(let i=1;i<=index;i++)call('inspect',i)
  click('equip',index)
}
page(c=>{
  c.view('map')
  c.expect(c.d.settings.suit===2&&c.d.settings.light===4,'New equipment unavailable')
  return 'Final suit and winter equipped, '+c.p.landings+' field landings'
})
paint('map')
action('KeyL','log')
page(c=>{
  c.view('log')
  const rows=document.querySelectorAll('.logRow.clean')
  c.expect(rows.length===10,'Missing competition crossings')
  c.expect(c.p.log[2].every(m=>m.low>0&&m.speed>0&&m.attempts>=m.hits),'Feature telemetry')
})
paint('log')
click('logLine',1)
click('study',7)
page(c=>{
  c.view('map')
  const m=c.mode()
  c.expect(m.mode==='free'&&m.line===1&&m.feature===7,'Study the selected feature')
  c.expect(c.records()===c.beforePractice,'Studying a line changed a ranked result')
  return 'Logbook entries and direct practice selection'
})
steps.push({waitFor:"document.querySelector('#approach')?.dataset.live==='1'"})
paint('study')

const url=(args.dist?'/dist':'')+'/index.html?test=1&sound=0&seed=1&quality='+quality+'&lang='+lang+'&touch='+Number(touch)
const answer=await render({url,size,timeoutMs:48000,steps})
for(const step of answer.steps)if(step.result)console.log('OK',step.result)
