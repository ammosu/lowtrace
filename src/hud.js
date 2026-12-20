import { text,localized,named,number,timeString,MODES,ZONES,causes } from './locale.js'
import { lineX,LAND,PULL } from './terrain.js'
import { TIME_PENALTY } from './score.js'
import { lines } from './lines.js'
import { canopyRate,canopyAim } from './canopy.js'
import { icon } from './marks.js'
import { clamp,wrap } from './math.js'

export function hud(ctx) {
  const {s,profile,settings,mode,line,touch,view}=ctx
  const lang=settings.lang,t=(en,zh)=>text(lang,en,zh),l=pair=>localized(lang,pair)
  const ready=view==='ready',pad=ctx.pad
  const key=pad?'A':t('Space','空白鍵')
  const dive=settings.invert?'S':'W',pull=settings.invert?'W':'S'
  const drag=settings.invert?t('Drag to fly. Up pulls up.','拖曳操控，向上拉起。'):t('Drag to fly. Down pulls up.','拖曳操控，向下拉起。')
  const steer=pad?t('Left stick  ·  Pitch and bank     Y  ·  Camera','左搖桿  ·  俯仰與傾斜　Y  ·  視角'):
    dive+t('  dive    ·    ','  俯衝　')+pull+t('  pull up    ·    A / D  bank    ·    C  camera','  拉起　A / D  傾斜　C  視角')
  const button=(name,mark,label,extra='')=>`<button class="smallBtn" data-act="${name}" aria-label="${label}" ${extra}>${icon(mark)}</button>`
  if(view==='impact')return `<div class="cut"></div>`
  const route=lines[line]
  const mark=named(lang,route)
  const course=mode==='school'
  const tools=`<div class="tools">
    ${button('camera','camera',t('Camera','視角'))}
    ${button('pause','pause',t('Pause','暫停'))}
  </div>`
  if(ready)return `<section class="view hud ready">
    <header class="hudTop"><div class="next"><small>${l(MODES[mode])}</small>${mark}</div>${tools}</header>
    <div class="launch">
      <h2>${t('Velune summit','維倫峰頂')} <span>2,910 m</span></h2>
      <button class="primary" data-act="primary">${t('Step off','躍下山峰')}${touch?icon('next'):'<kbd>'+key+'</kbd>'}</button>
      <p>${touch?drag:steer}</p>
    </div>
  </section>`
  const open=`<button class="smallBtn open" data-act="deploy">${icon('chute')}${t('Open','開傘')}${touch?'':'<kbd>'+key+'</kbd>'}</button>`
  const flare=`<button class="smallBtn flare" data-hold>${t('Flare','拉平')}${touch?'':'<kbd>'+(pad?'B':'Shift')+'</kbd>'}</button>`
  return `<section class="view hud ${touch?'touch':''} ${course?'coaching':''}">
    <header class="hudTop">
      <div class="next"><small id="region"></small><div><b id="landmark"></b> <span id="range"></span></div><div id="passes" hidden></div><span id="limit" hidden></span></div>
      <div class="tally ${mode==='time'?'race':''}"><small id="formation"></small><div id="total"></div><div class="boost"><b id="mult"></b><i><span id="fill"></span></i></div></div>
      ${tools}
    </header>
    <div class="cue" id="cue" hidden></div>
    <div class="instruments">
      <div class="speed"><strong id="speed"></strong><small>km/h</small></div>
      <div class="agl"><strong id="height"></strong><small>${t('m AGL','公尺 離地')}</small></div>
      <div class="glide"><strong id="glide"></strong><small id="glideTag">${t('Glide','滑翔比')}</small></div>
    </div>
    <div class="learn" id="learn" hidden><small id="stepLabel"></small><div id="teaching"></div>
      <button data-act="primary" class="primary" id="transfer">${t('Landing drill','降落練習')}${touch?icon('next'):'<kbd>'+key+'</kbd>'}</button>
    </div>
    <div class="hint" id="hint" hidden></div>
    ${touch?`<div class="joystick"><i class="knob"></i></div>
      <div class="acro"><button class="smallBtn" data-act="roll">${t('Roll','側滾')}</button><button class="smallBtn" data-act="backfly">${t('Back','仰飛')}</button></div>`:''}
    <div class="hudActions">${open}${flare}
      ${profile.landings&&!course?`<button class="smallBtn skip" data-act="skip">${t('Skip · 0 pts','略過 · 0 分')}${touch?'':'<kbd>'+(pad?'↑':'K')+'</kbd>'}</button>`:''}
    </div>
  </section>`
}

const put=(el,value)=>{ if(el&&el.textContent!==value)el.textContent=value }
function message(el,content) {
  el.hidden=!content
  if(content)put(el,content)
}

const hazards={
  ground:['Pull up','拉起'],tree:['Trees ahead','前方有樹木'],
  herd:['Cattle ahead','前方有牛群'],bale:['Hay bales ahead','前方有乾草捆'],
  rock:['Rock ahead','前方有岩壁'],ice:['Ice ahead','前方有冰柱'],
  cable:['Cable ahead','前方有纜繩'],timber:['Bridge ahead','前方有吊橋'],
  plank:['Bridge ahead','前方有吊橋'],roof:['Roof ahead','前方有屋頂'],
  plaster:['Chalet ahead','前方有小屋'],fence:['Fence ahead','前方有圍欄']
}

export function bindHUD(ctx,screen) {
  const dom=Object.fromEntries([...screen.querySelectorAll('[id]')].map(el=>[el.id,el]))
  const root=screen.querySelector('.hud')
  let stamps=-1
  const lang=ctx.settings.lang,t=(en,zh)=>text(lang,en,zh),l=pair=>localized(lang,pair)
  return s=>{
    const speed=Math.round(3.6*s.speed)+''
    if(dom.airspeed){
      put(dom.airspeed,speed)
      put(dom.altitude,s.agl.toFixed(1))
    }
    if(!dom.speed)return
    const {line,mode,settings}=ctx,c=s.score
    const air=s.phase==='flight',canopy=s.phase==='canopy'
    const goal=lines[line].features[c.next]
    const h=Math.max(0,s.agl)
    const close=h<6&&air&&s.t>6
    const pull=s.d>=6620&&air
    const showPull=pull&&h>35&&s.d>=PULL
    const onFinal=canopy&&s.d>6750&&h>12&&s.flareTime<0
    const aim=onFinal&&settings.guide?canopyAim(s):null
    const showFlare=canopy&&h<13&&s.flareTime<0
    const race=mode==='time'
    const range=!air?Math.hypot(s.x-LAND.x,s.d-LAND.d):Math.max(0,(goal?.d||PULL)-s.d)
    const delta=canopy?wrap(Math.atan2(LAND.x-s.x,LAND.d-s.d)-s.heading):
      wrap(Math.atan2(lineX(line,s.d+122)-s.x,122)-s.heading)
    const tolerance=canopy?Math.max(.039,Math.min(.21,4.2/(range+.1))):line===2&&air&&s.d>4230?.1:.19
    const sign=delta>tolerance?'  →':delta< -tolerance?'  ←':''
    const low=canopy&&h<4.8&&s.flareTime<0
    const pointing=canopy||(settings.guide&&air)
    root.classList.toggle('near',close)
    root.classList.toggle('flying',air)
    root.classList.toggle('sailing',canopy)
    root.classList.toggle('deployCue',showPull)
    root.classList.toggle('flareCue',showFlare)
    put(dom.region,ctx.auto?t('Demonstration','示範飛行'):l(ZONES[s.zone])+(goal&&air?'  /  '+(c.next+1).toString().padStart(2,'0'):''))
    put(dom.landmark,s.phase==='opening'?t('Opening','開傘中'):!air?t('Landing field','降落草地'):goal?named(lang,goal):t('Pull line','開傘線'))
    put(dom.range,number(range)+' m'+(pointing?sign:''))
    message(dom.limit,goal&&air&&settings.guide&&range<380?
      t('Below ','低於 ')+goal.ceiling+t(' m',' 公尺'):'')
    // A pale stroke is the next pass. Only completed gates have colour.
    if(dom.passes&&stamps!==c.next){
      stamps=c.next
      dom.passes.hidden=!air||!settings.guide||mode==='school'||mode==='free'
      if(!dom.passes.hidden){
        dom.passes.innerHTML=lines[line].features.map((_,i)=>{
          const cls=i>stamps?'':i===stamps?'nextPass':c.marks[i]?.hit?'passed':'missed'
          return '<i class="'+cls+'"></i>'
        }).join('')
        dom.passes.setAttribute('aria-label',t('Features passed','已通過地標')+' '+c.passed+' / '+lines[line].features.length)
      }
    }
    put(dom.speed,speed)
    put(dom.height,h<20?h.toFixed(1):number(h))
    put(dom.glide,canopy?(s.sink||0).toFixed(1):s.angle>.1?(1/Math.tan(s.angle)).toFixed(1):'—')
    put(dom.glideTag,canopy?t('m/s sink','公尺/秒 下降'):t('Glide','滑翔比'))
    const lost=c.marks.length-c.passed
    const chase=ctx.ghost
    const badge=ctx.rank?'#'+ctx.rank+' / 6':s.formation>.12?t('Formation','編隊'):''
    const added=lost*TIME_PENALTY
    const target=chase?.personal?chase.time:0
    const ref=target?t('Best','最佳')+' '+timeString(target):t('Pace','領飛')
    const elapsed=(c.time??s.t)+added
    const other=race&&s.t>5&&(air||c.time)?chase?.pace(c.time?PULL:c.furthest):null
    let comparison=ref
    if(other!=null){
      const lead=other-elapsed
      const prefix=Math.abs(lead)<.015?t('Level','並駕齊驅'):lead>0?t('Ahead','領先'):t('Behind','落後')
      comparison=prefix+(Math.abs(lead)<.015?'':'  '+Math.abs(lead).toFixed(2)+' s')
      // A stored best can outlive its ghost if the tape could not be saved.
      if(!target&&ctx.profile.times[line])comparison=ref+' · '+comparison
      dom.formation.classList.toggle('ahead',lead>=.015)
      dom.formation.classList.toggle('behind',lead<=-.015)
    }
    put(dom.formation,race?comparison:badge)
    put(dom.total,race?(!air&&!c.time?'—':timeString(elapsed)):number(c.total))
    put(dom.mult,'×'+s.mult.toFixed(1))
    dom.fill.style.transform='scaleX('+clamp((s.mult-1)/(s.coached?2:4))+')'
    const risk=air&&!ctx.auto&&settings.assist&&s.obstacle?.kind
    const warning=risk?l(hazards[risk]||['Obstacle ahead','前方有障礙物']):''
    const note=ctx.note?.until>s.t?ctx.note.text:''
    const instant=low?t('Flare now','立刻拉平'):s.stall>.23?t('Stall  ·  dive','失速  ·  俯衝'):
      showPull&&c.time!==undefined?t('Open now','立即開傘'):warning
    root.classList.toggle('urgent',!!instant)
    message(dom.cue,instant||note)
    let hint=''
    if(air&&!ctx.auto&&ctx.profile.flights<3&&settings.assist&&!c.started&&!instant){
      if(s.t<5.9)hint=t('Let the suit fill. Look down the line.','讓翼裝充氣，留意前方航線。')
      if(s.t>6.4&&s.t<11.4&&settings.guide)hint=ctx.pad||ctx.touch?
        t('Steer gently toward the amber marks','輕推搖桿，跟隨橘色箭頭'):
        t('Tap A or D to follow the amber marks','輕按 A 或 D，跟隨橘色箭頭')
      if(s.t>17&&s.t<22.1&&h>12)hint=ctx.touch||ctx.pad?
        (settings.invert?t('Down to dive  ·  Up to pull out','下推俯衝　上推拉起'):t('Up to dive  ·  Down to pull out','上推俯衝　下拉拉起')):
        (settings.invert?'S':'W')+t(' to dive  ·  ',' 俯衝　')+(settings.invert?'W':'S')+t(' to pull out',' 拉起')
    }
    if(air&&s.d>6470&&!instant)hint=h>35&&s.d<PULL?
      t('Cross the pull line before opening','通過開傘線後再開傘'):t('Save height for opening','保留開傘高度')
    if(canopy&&s.phaseTime<5)hint=t('Steer toward the orange ring','飛向橘色圓環')
    if(aim&&s.phaseTime>3.8&&s.phaseTime<8.8&&aim.miss<194)hint=t('White marker shows your landing spot','白色標記是預估落點')
    if(aim&&s.phaseTime>=8.8){
      const pad=ctx.pad||ctx.touch
      const brakeKey=pad?settings.invert?'↑':'↓':settings.invert?'W':'S'
      const runKey=pad?settings.invert?'↓':'↑':settings.invert?'S':'W'
      if(Math.abs(aim.across)>Math.max(7,aim.reach*.08)||aim.ahead<0)hint=t('Turn toward the ring','轉向橘色圓環')+(delta>0?'  →':'  ←')
      else if(aim.neutral>8)hint=brakeKey+t('  ·  Brake to land sooner','  ·  煞車縮短滑翔距離')
      else if(aim.neutral< -8)hint=runKey+t('  ·  Glide farther','  ·  延長滑翔距離')
      else if(Math.abs(aim.neutral)<8&&Math.abs(s.brakes)>.42)hint=t('Return to neutral','回到中立位置')
    }
    if(canopy&&canopyRate(s)>1.5)hint=t('Fast descent','快速下降')+'  ×'+Math.round(canopyRate(s))
    if(showFlare&&!low)hint=Math.abs(s.bank)>.17?t('Level out before flaring','先回正再拉平'):t('Flare at 4 m','離地 4 公尺時拉平')
    if(canopy&&s.flareTime>=0&&s.flareTime<2.5&&s.agl>12)hint=t('Early flare  ·  prepare for a rough landing','過早拉平  ·  準備迎接顛簸降落')
    message(dom.hint,hint)
    if(ctx.lesson&&!ctx.auto){
      const a=ctx.lesson
      dom.cue.hidden=dom.hint.hidden=true
      dom.learn.hidden=!a.prompt||s.phase==='landed'
      root.classList.toggle('waiting',a.waiting)
      root.classList.toggle('transfer',a.active==='transfer')
      put(dom.stepLabel,l(MODES.school)+'  '+Math.min(8,a.index+1)+' / 8')
      put(dom.teaching,a.prompt)
    }else dom.learn.hidden=true
  }
}

export const flightStyle=`
#screen>.hud{pointer-events:none;--pad:max(var(--safe-x),clamp(16px,3.2vw,75px));--v:max(var(--safe-b),clamp(16px,4.4vh,65px));--top:max(var(--safe-t),clamp(16px,4.4vh,65px));padding:var(--top) var(--pad) var(--v);text-shadow:0 1px 6px #05182f94;background:linear-gradient(#04172e5c,transparent 19%),linear-gradient(0deg,#03162f59,transparent 23%)}
.hud button,.hud .joystick{pointer-events:auto;touch-action:none}
.hudTop,.instruments,.boost,.hudActions,.acro{display:flex;align-items:center;gap:clamp(12px,2.3vw,42px)}
.hudTop{align-items:flex-start}
.hudTop,.instruments{text-shadow:0 1px 3px #03172ce0,0 2px 8px #04193291}
.hudTop:before{content:"";position:absolute;inset:0 0 auto;z-index:-1;height:calc(var(--v)*3 + 4em);background:radial-gradient(ellipse 39% 100% at 0 0,#041a31a6,transparent),radial-gradient(ellipse 39% 100% at 100% 0,#041a317a,transparent)}
.hudTop .tools button{background:#09234166}
.next{flex:1;font-weight:750;font-size:clamp(16px,1.47vw,27px);letter-spacing:-.023em;line-height:1.32}
.next small{display:block;font-weight:750;font-size:.64em;letter-spacing:.13em;text-transform:uppercase;margin-bottom:.18em}
.next span{margin-left:.26em;font-size:.8em;font-weight:600;white-space:nowrap}
#passes:not([hidden]){display:flex;gap:3px;margin-top:.34em}
#passes i{width:.73em;height:.18em;min-height:3px;transform:skew(-17deg);background:#ffffff5e;box-shadow:0 1px 3px #0129}
#passes .passed{background:var(--sun)}
#passes .missed{background:#ff765b}
#passes .nextPass{background:white}
.hud:not(.flying) #passes:not([hidden]){display:none}
#limit:not([hidden]){display:inline-block;margin:.25em 0 0;font-size:.72em;letter-spacing:0;color:#fff0b2}
.tally{display:flex;align-items:center;gap:.74em;font-size:clamp(22px,2.13vw,41px);font-weight:780;line-height:1.1;letter-spacing:-.032em;text-align:right}
#formation{font-size:.54em;font-weight:650;color:var(--ice)}
#formation:empty{display:none}
#formation.ahead{color:#96ffdf}#formation.behind{color:#ffe3a4}
.boost{flex-direction:column;align-items:flex-end;gap:.2em;color:var(--sun);font-size:.78em}
.boost i{display:block;background:#ffffff65;width:2.56em;height:4px;transform:skewX(-22deg);box-shadow:0 1px 5px #0002}
.boost span{display:block;height:100%;background:var(--sun);transform-origin:0 0}
.hud:not(.flying) .boost,.race .boost{display:none}
.tally.race{flex-direction:column-reverse;gap:.18em;align-items:flex-end;font-variant-numeric:tabular-nums}
.instruments{position:absolute;bottom:var(--v);left:var(--pad);line-height:1;font-size:clamp(26px,2.86vw,52px)}
.instruments>div{display:flex;align-items:flex-start;flex-direction:column;gap:.18em}
.instruments strong{letter-spacing:-.043em;font-weight:790}
.instruments small{font-size:clamp(12px,1.02vw,20px);font-weight:650}
.instruments .glide{opacity:.87;font-size:.83em}
.near .agl{color:#ffdb6f}
.hudActions{position:absolute;right:var(--pad);bottom:var(--v);gap:.75em;align-items:flex-end}
.hudActions button{display:none;padding:.6em .91em;min-height:44px}
.deployCue .open,.flareCue .flare,.sailing .skip,.touch.flying .flare,.touch.flying .open,.touch.sailing .flare{display:inline-flex}
.deployCue .open,.flareCue .flare{background:var(--sun);color:var(--ink)}
:where(.cue,.hint,.learn,.launch){position:absolute;left:50%;transform:translateX(-50%);text-align:center}
.cue,.hint,.learn{font-weight:730;line-height:1.3;padding:.46em .86em;font-size:clamp(14px,1.26vw,25px);border-radius:4px;background:#061f39ad}
.cue{top:16%;color:#fff3ce}
.urgent .cue{background:#b4271df2;color:white;box-shadow:0 2px 12px #290c002b}
.urgent .cue:before{display:inline-block;content:"!";font-weight:900;color:#ae2a21;background:white;clip-path:polygon(50% 0,100% 100%,0 100%);padding-top:.14em;width:1.35em;line-height:1.08;margin-right:.54em;font-size:.86em}
.learn{top:17%;max-width:min(62vw,570px);background:#06203adb;padding:.9em 1.38em;font-size:clamp(15px,1.32vw,21px)}
.learn small{display:block;color:var(--ice);margin-bottom:.46em;font-size:.7em;letter-spacing:.1em;text-transform:uppercase}
.waiting .learn{border-bottom:3px solid var(--sun)}
.waiting .learn small{color:var(--sun)}.learn button{display:none;margin:1em auto .5em}
.transfer .learn button{display:flex}
.coaching .acro{display:none}
.hint{bottom:6%}
.joystick{position:absolute;bottom:var(--v);left:var(--pad);width:clamp(104px,25vmin,172px);aspect-ratio:1;border:1px solid #fff9;background:#0820394d;border-radius:50%;display:grid;place-items:center}
.joystick .knob{width:33%;height:33%;border-radius:50%;background:#fffd;box-shadow:0 0 8px #0820394d}
.joystick:before,.joystick:after{content:"";position:absolute;left:10%;width:80%;height:1px;background:#fff7}
.joystick:after{transform:rotate(90deg)}
.acro{display:none;position:absolute;bottom:calc(var(--v) + 59px);right:var(--pad);gap:.55em}
.acro button{font-size:.79em}
.flying:not(.coaching) .acro{display:flex}
.instruments{isolation:isolate}
.instruments:before{content:"";position:absolute;inset:-110% -38% -130% -65%;z-index:-1;background:radial-gradient(ellipse,#00132a86,transparent 70%)}
.instruments .agl{min-width:1.83em}
.touch .instruments:before{inset:-65% -36% -67% -45%}
.touch .instruments{bottom:calc(var(--v) + clamp(104px,25vmin,172px) + 13px);font-size:19px;gap:14px}
.touch .instruments small{font-size:11px}
.touch .hudActions{gap:8px}
.touch .hudActions button{padding:.66em;min-height:50px}
.hud.ready{background:linear-gradient(0deg,#02142ee6,transparent 48%),linear-gradient(180deg,#07234570,transparent 16%)!important}
.launch{bottom:8vh;width:100%;display:flex;align-items:center;flex-direction:column;gap:2.4vh}
.launch h2{font-size:clamp(21px,2.27vw,40px);letter-spacing:-.04em}
.launch h2 span{font-size:.7em;margin-left:.5em;opacity:.9;font-weight:600}
.launch .primary{min-width:clamp(210px,18vw,345px)}
.launch p{font-weight:620;white-space:pre-wrap}
.cut{position:absolute;inset:0;background:#071d38;animation:cut .67s both}
@keyframes cut{0%{background:#eaf4ff}45%{background:#071d38}100%{background:#031528}}
@media(max-width:840px){
  .hudTop{gap:14px}.hudTop .tools{gap:6px}.hudTop .tools button{min-height:37px;min-width:37px;padding:0}
  .tally{font-size:19px}.next{font-size:15px}.instruments{font-size:25px}
  .hudActions button{font-size:13px}.hint{font-size:13px;bottom:11%}
}
@media(orientation:portrait){
  .hudTop .tools{position:absolute;top:calc(var(--top) + 53px);right:var(--pad)}
  .next small{font-size:11px}.next span{display:block;margin:1px 0}.next #limit{margin:0 auto}
  .next #limit[hidden]{display:none}
  .instruments .glide{display:none}.tally{gap:.5em}
  .hudActions{flex-direction:column}.hudActions kbd{display:none}
  .touch .hudActions{flex-direction:row}.hint{bottom:calc(var(--v) + 190px)}
  .cue,.hint,.learn{width:max-content;max-width:72vw;font-size:14px}
  .learn{top:27%}.launch p{font-size:13px}.launch{gap:3vh}
}
@media(max-height:535px) and (orientation:landscape) {
  .next{font-size:14px}.tally{font-size:18px}
  .touch .instruments .glide{display:none}.touch .instruments{gap:10px;font-size:17px}
  .touch .instruments small{font-size:10px}
  .hudTop .tools button{min-height:32px;min-width:34px}
  .cue,.hint,.learn{font-size:12px;max-width:47vw}
  .hint{bottom:4vh}.cue{top:9vh}.learn{top:20vh}
  .launch p{font-size:12px}.launch .primary{min-height:42px}
}
`
