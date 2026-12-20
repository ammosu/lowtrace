import { icon } from './marks.js'
import { text,localized,timeString,CAMERA } from './locale.js'
import { clamp } from './math.js'
import { canopyRate } from './canopy.js'

const cameras=['auto','chase','helmet','belly','pole','ground','tele','drone']
const speeds=[1,2,4,.25,.5]

export function player(tape,time=tape.start,choice='auto'){
  const clips=tape.reel()
  const duration=clips.reduce((sum,c)=>sum+c.to-c.from,0)
  const edited=clips.length>0&&duration+1<tape.end-tape.start
  let rate=1,cam='chase',anchor=null,mult=1,paused=false,frame,index=-1
  function seek(t){
    time=clamp(t,tape.start,tape.end)
    frame=tape.sample(time)
    const shot=tape.cut(time)
    cam=choice==='auto'?clips[index]?.cam||shot.cam:choice
    const interval=cam==='tele'?3:2.2
    const fixed=Math.floor((time-tape.start)/interval)
    anchor=choice==='auto'?shot.anchor:tape.sample(tape.start+interval*(fixed+.5))
    // The director uses the same shortened descent as a live flight.
    // Choosing a camera plays every physical second of the original track.
    rate=mult*(choice==='auto'?shot.rate*canopyRate(frame):1)
    if(time>=tape.end)paused=true
  }
  function jump(i) {
    index=i
    seek(clips[i].from)
  }
  function highlights(){
    if(!edited)return
    if(index===-1){
      jump(0)
      paused=false
    }else index=-1
  }
  function toggle(){
    if(time>=tape.end){
      if(index!==-1)jump(0)
      else seek(tape.start)
      paused=false
    }else paused=!paused
  }
  function camera(v){
    choice=v||cameras[(cameras.indexOf(choice)+1)%cameras.length]
    seek(time)
  }
  function speed(){
    mult=speeds[(speeds.indexOf(mult)+1)%speeds.length]
    seek(time)
  }
  function scrub(delta){
    if(index===-1)seek(time+delta)
    else jump(clamp(index+Math.sign(delta),0,clips.length-1))
  }
  function advance(dt){
    if(paused)return
    const next=time+dt*rate
    if(index!==-1&&next>=clips[index].to&&index+1<clips.length)jump(index+1)
    else seek(next)
  }
  seek(time)
  return {
    toggle,camera,highlights,scrub,speed,tape,advance,clips,edited,
    seek(t){index=-1;seek(t)},
    focus(i,offset=0){
      if(!clips[i])return
      index=i
      const {from,t,to}=clips[i]
      seek(clamp(t+offset,from,to))
    },
    get frame(){return frame},
    get shot(){return {cam,rate,anchor,path:tape,manual:choice!=='auto'}},
    get state(){return {time,choice,rate,paused,mult,cam,start:tape.start,end:tape.end,index}}
  }
}
const labels={
  exit:['Exit','起跳'],roll:['Roll','側滾'],pass:['Close pass','低空掠過'],closest:['Closest pass','最近距離'],
  pull:['Opening','開傘'],landing:['Touchdown','著地'],impact:['Contact','碰撞'],finish:['Finish','終點']
}
export function replayScreen(ctx) {
  const {settings:o,video}=ctx
  const {time,choice,start,end}=video.state
  const t=(en,zh)=>text(o.lang,en,zh),l=p=>localized(o.lang,p)
  return `<section class="view cinema">
    <header class="topbar">
      <div class="live"><i></i>${t('Replay','重播')}<strong id="take"></strong></div>
      <div class="tools">
        ${video.edited?`<button class="smallBtn" data-act="highlights" aria-pressed="false">${icon('wings')}${t('Highlights','精彩片段')}</button>`:''}
        <button class="smallBtn" data-act="back" aria-label="${t('Results','成績')}"><span>${t('Results','成績')}</span>${icon('close')}</button>
      </div>
    </header>
    <footer class="transport">
      <div id="moment"></div>
      <button class="smallBtn" data-default data-act="play" aria-label="${t('Play or pause','播放或暫停')}" id="play"></button>
      <span id="elapsed"></span>
      <div class="track">
        <input type="range" data-setting="scrub" aria-label="${t('Time','時間')}" value="${time}" step="0.01" min="${start}" max="${end}">
        ${video.edited?video.clips.map(c=>`<i style="left:${(c.t-start)/(end-start)*100}%" class="${c.kind}"></i>`).join(''):''}
      </div>
      <button class="smallBtn" data-act="rate" id="rate"></button>
      <select data-setting="director" aria-label="${t('Camera','視角')}">
        ${cameras.map(c=>`<option value="${c}" ${choice===c?'selected':''}>${l(CAMERA[c])}</option>`).join('')}
      </select>
    </footer>
  </section>`
}
export function bindReplay(ctx,screen){
  const play=screen.querySelector('#play')
  const take=screen.querySelector('#take')
  const elapsed=screen.querySelector('#elapsed')
  const selector=screen.querySelector('select')
  const scrub=screen.querySelector('input')
  const rate=screen.querySelector('#rate')
  const reel=screen.querySelector('[data-act="highlights"]')
  const note=screen.querySelector('#moment')
  const l=p=>localized(ctx.settings.lang,p)
  let playing,index
  return ()=>{
    const r=ctx.video.state
    if(playing===undefined||playing===r.paused){
      play.innerHTML=icon(r.paused?'play':'pause')
      playing=!r.paused
    }
    if(index!==r.index){
      index=r.index
      const clip=ctx.video.clips[index]
      reel?.setAttribute('aria-pressed',String(!!clip))
      const gap=clip?.kind==='closest'||clip?.kind==='pass'
      note.textContent=clip?(index+1)+' / '+ctx.video.clips.length+'    '+l(clip.title||labels[clip.kind])+
        (gap?'  ·  '+clip.value.toFixed(1)+' m':''):''
    }
    selector.value=r.choice
    scrub.value=r.time
    elapsed.textContent=timeString(r.time-r.start)
    rate.textContent=r.mult+'×'
    const actual=r.rate/r.mult
    take.textContent=l(CAMERA[r.cam])+(actual<.99?'  ·  '+r.rate.toFixed(2)+'×':actual>1.45?'  ·  '+Math.round(r.rate)+'×':'')
  }
}

export const cinemaStyle=`
.cinema{display:flex;flex-direction:column;justify-content:space-between;padding:max(3vh,var(--safe-t)) max(3.5vw,var(--safe-x)) max(3vh,var(--safe-b));background:linear-gradient(0deg,#03172ee0,transparent 19%),linear-gradient(180deg,#071e3d99,transparent 16%)}
.cinema.clean{background:none}.cinema.clean>*{visibility:hidden}
.cinema .live{font-weight:730;text-shadow:0 1px 5px #06152f}
.cinema .live strong{margin-left:1em;font-weight:550}
.cinema .tools [aria-pressed=true]{color:var(--ink);background:var(--sun)}
.transport{display:flex;align-items:center;gap:clamp(10px,1.4vw,30px);position:relative}
.transport .track{flex:1;min-width:0;position:relative;margin-inline:8px}
.transport .track i{position:absolute;top:calc(50% - 15px);width:5px;height:5px;transform:translateX(-50%) rotate(45deg);background:#e7f2ff;box-shadow:0 0 4px #01152d;pointer-events:none}
.transport .track i.closest{background:var(--sun);width:8px;height:8px;top:calc(50% - 17px)}
.transport input{display:block;margin:0 -8px;width:calc(100% + 16px);height:36px;accent-color:var(--sun);cursor:pointer}
.transport select{background:#092341d4;padding:9px;border-radius:5px}
.transport #elapsed{font-weight:700;min-width:4em}
.transport #moment{position:absolute;bottom:calc(100% + 1.1em);font-size:1.1em;white-space:pre;font-weight:750;text-shadow:0 1px 3px #001c38,0 2px 8px #031323}
@media(orientation:portrait){
  .transport{flex-wrap:wrap;gap:7px;justify-content:space-between}
  .cinema .topbar{align-items:flex-start;gap:5px}
  .cinema .live{display:block;padding-top:2px}
  .cinema .live strong{display:block;margin:2px 0 0;font-size:12px}
  .cinema .tools [data-act=back] span{display:none}
  .cinema{font-size:13px}
  .transport .track{order:-1;flex:none;width:calc(100% - 16px)}
  .cinema .smallBtn{min-height:38px}
}
@media(max-width:359px){
  .transport{gap:3px}.transport select{max-width:33%;padding:6px}
  .cinema .tools{gap:5px}.cinema .tools [aria-pressed] svg{display:none}
}
`

