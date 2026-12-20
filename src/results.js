import { text,number,named,localized,timeString,causes,MODES,MEDAL,SUITS,LIGHTS } from './locale.js'
import { lines } from './lines.js'
import { MEDALS,requiredFeatures,TIME_PENALTY,roundedRows } from './score.js'
import { icon } from './marks.js'
import { passes,passStyle } from './passes.js'

// Give a specific correction using the last control state, not a random tip.
function correction(s,t){
  if(s.cause==='slope')return t('Choose a flatter patch for touchdown.','選擇平坦的區域降落。')
  if(s.cause==='low')return t('Save more height before you open.','開傘前多保留一些高度。')
  if(s.landing)return t('Level the canopy. Flare at 4 m.','回正傘翼，在離地 4 公尺時拉平。')
  if(s.pullTime>0)return t('Steer clear of obstacles on final.','最後進場時，轉向避開障礙物。')
  if(s.t<6)return t('Let the wings fill before steering.','等翼裝充氣再轉向。')
  if(s.rotating||s.back)return t('Start your roll higher above the slope.','離地再高一些才開始側滾。')
  if(s.stall>.18)return t('Ease off the pull and regain speed.','鬆開拉桿，恢復速度。')
  if(s.cause==='tree')return t('Line up with the gap before the trees.','進入林間前先對準空隙。')
  if(Math.abs(s.bank)>.46)return t('Bank earlier. Level the wings before the pass.','提早轉彎，在通過窄處前回正。')
  if(s.cause==='ground'||s.cause==='water')return t('Ease out of the dive sooner.','提早結束俯衝，緩緩拉起。')
  return t('Look through the gap and turn sooner.','盯著空隙的出口，提早轉彎。')
}

const grades={
  bullseye:['On target','正中目標'],soft:['Soft landing','平穩降落'],rough:['Rough landing','顛簸降落'],hard:['Hard landing','重落地']
}
export function results(ctx) {
  if(ctx.details)return passes(ctx)
  const {s,line,mode,settings:o,outcome={},profile:p,board}=ctx
  const c=s.score,lang=o.lang,t=(en,zh)=>text(lang,en,zh),l=pair=>localized(lang,pair)
  const won=s.phase==='landed',race=mode==='time',school=mode==='school'
  const grade=s.landing?.grade
  const heading=s.skipped&&won?t('Landing skipped','已略過降落'):mode==='school'&&won?t('School complete','訓練完成'):grade?l(grades[grade]):l(causes[s.cause]||causes.ground)
  const label=ctx.unranked?t('Practice','練習'):l(MODES[mode])
  const record=p.best[line]
  const metric=race?(c.raceTime?timeString(c.raceTime):'—'):number(c.result)
  const pb=outcome.best||outcome.fastest
  const action=(act,label,symbol)=>`<button class="action" data-act="${act}">${icon(symbol)}${label}</button>`
  const row=(tag,value,style='')=>`<div class="pair ${style}"><span>${tag}</span><strong>${value}</strong></div>`
  const medals=!ctx.unranked&&['score','cup'].includes(mode)
  const need=requiredFeatures(line),gold=requiredFeatures(line,true)
  const reason=race&&won&&!c.time?t('Cross the pull line before opening','通過開傘線後再開傘'):
    race&&won&&!c.raceTime?t('Land within 160 m of the ring','落在圓環 160 公尺內'):
    medals&&won?(s.landing.miss>160?t('Outside the 160 m field','降落在目標 160 公尺外'):
    !c.onRoute?t('Pass '+need+' features to qualify','通過 '+need+' 個地標才列入排名'):
    c.medal===2&&c.passed<gold?t('Pass '+gold+' features for gold','金牌需要通過 '+gold+' 個地標'):''):''
  const award=medals&&c.medal?`<span class="prize">${icon('medal')}${l(MEDAL[c.medal])}</span>`:''
  const categories=roundedRows([
    [t('Proximity','貼地'),c.base],[t('Speed','速度'),c.speed],
    [t('Features','地標')+'  ·  '+c.passed+' / '+lines[line].features.length,c.features],
    [t('Style & near misses','特技與擦身而過'),c.style],
    [t('Formation','編隊'),c.formation],
    [t('Landing','降落'),c.landing],[t('Brushes','擦碰'),c.penalty],[t('Unbanked','未入帳'),-c.dropped]
  ])
  const bonus=outcome.rewards?.map(([kind,i])=>l((kind==='suit'?SUITS:LIGHTS)[i])).join(' · ')
  const summary=outcome.place?t('Best finish','最佳排名')+'   #'+ctx.rank:
    outcome.ghostSaved===false?t('Storage full or unavailable. Ghost kept this session.','儲存空間已滿或無法使用，幻影僅在本次遊戲中保留。'):
    s.skipped?t('Canopy skipped  ·  0 landing points','已略過傘降  ·  降落 0 分'):
    s.landing?l(grades[grade])+'  ·  '+s.landing.miss.toFixed(1)+' m  ·  '+s.landing.sink.toFixed(1)+' m/s':
    t('Banked through','得分結算至')+' '+c.zonePoints.length+' / 7'
  const canReview=!school&&ctx.replayable&&c.marks.length>0
  const reviewLabel=race?t('Split times','分段成績'):t('Feature passes','地標成績')
  const key=school?t('Glacier and landing drills','冰川與降落練習'):mode==='cup'?(board?.length?t('Standings','排名'):t('Rivals still flying…','對手飛行中…')):t('Points along the line','航線得分')
  const section=c.furthest-(c.started||0)-(c.omitted||0)
  const distance=t('Line distance','航線距離')+'  '+number(section)+' m'
  const practice=!school&&mode!=='free'&&ctx.checkpoint>=0&&!won
  const fromGate=mode==='free'&&ctx.checkpoint>=0
  const retryText=fromGate?ctx.checkpoint===lines[line].features.length?t('Retry landing','重試降落'):t('Retry feature','重試地標'):t('Fly again','再飛一次')
  const restart=mode==='school'&&won?'map':mode==='free'?'featureRetry':'retry'
  return `<section class="view page summary">
    <header class="topbar">
      <button class="backBtn" data-act="map" aria-label="${t('Change line','更改航線')}">${icon('back')}</button>
      <h2>${heading}</h2>
      <span><b>${named(lang,lines[line])}</b> · <b>${label}</b></span>
    </header>
    <div class="report">
      <div class="receipt">
        <div class="metric">${metric}${award}</div>
        <div class="personal">${reason||(pb?won?t('Personal best','個人最佳紀錄'):t('Best banked score','已入帳最高分'):
          race?(!c.raceTime?t('Missed finish','未完賽'):p.times[line]?t('Best','最佳')+'  '+timeString(p.times[line]):t('Practice time','練習時間')):
          medals?[record?t('Best','最佳')+'  '+number(record):'',c.medal<3?l(MEDAL[c.medal+1])+'  '+number(MEDALS[line][c.medal]):''].filter(Boolean).join('   ·   '):distance)}</div>
        ${school?row(t('Training steps','訓練步驟'),(ctx.lesson?.index||0)+' / 8')+
          row(t('Features passed','通過地標')+'  ·  '+c.passed,number(c.features))+
          row(t('Proximity & speed','貼地與速度'),number(c.result-c.features-c.landing+c.dropped))+
          row(t('Landing','降落'),number(c.landing))+
          (c.dropped?row(t('Unbanked','未入帳'),number(-c.dropped),'loss'):''):
          race?row(t('Time to pull line','到達開傘線'),c.time?timeString(c.time):'—')+
          row(t('Missed features','錯過地標'),'+'+(c.marks.length-c.passed)*TIME_PENALTY+' s')+
          row(t('Features','地標'),c.passed+' / '+lines[line].features.length)+
          row(s.skipped?t('Landing','降落'):t('Points','得分'),s.skipped?'0':number(c.result)):
          categories.filter(([,v],i)=>i<3||v||(i===5&&s.skipped)).map(([n,v])=>row(n,number(v),v<0?'loss':'')).join('')}
        <div class="extra">
          ${row(t('Peak speed','最高速度'),number(c.peakSpeed)+' km/h')}
          ${row(t('Distance below 5 m','離地 5 公尺內距離'),number(c.close)+' m')}
        </div>
      </div>
      <div class="review">
        <h3>${key}${canReview?`<button data-act="details">${icon('log')}${reviewLabel}${icon('right')}</button>`:''}</h3>
        ${board?.length?`<div class="ranking">${board.map((entry,i)=>row((entry.out?t('Out','未列名'):i+1)+'　'+(entry.player?t('You','你'):entry.name),number(entry.points),entry.player?'mine':'')).join('')}</div>`:''}
        <div class="chart"><canvas id="chart" aria-label="${t('Score map','得分分布圖')}"></canvas>
          ${ctx.replayable?`<div class="mapReplay">${icon('play')}${t('Tap the map to replay','點選地圖重播')}</div>`:''}
          <div class="legend">${t('Few','低')}<span></span>${t('Most points','高分')}</div>
        </div>
        <p class="caption">${bonus?((outcome.place||outcome.ghostSaved===false)?summary+'　':'')+t('Unlocked','已解鎖')+'  ·  '+bonus:summary}${!won?'<span class="lessonTip">'+correction(s,t)+'</span>':''}</p>
      </div>
    </div>
    <div class="planFoot">
      <div class="links">
        ${mode==='school'&&won?action('school',t('Repeat lesson','再次練習'),'school'):action('map',t('Change line','更改航線'),'map')}
        ${ctx.replayable?action('replay',school&&ctx.first?t('Replay landing','重播降落'):t('Replay','重播'),'replay'):''}
        ${practice?action('featureRetry',t('Practice','練習')+(ctx.touch?'':' <kbd>'+(ctx.pad?'X':'F')+'</kbd>'),'restart'):''}
        ${ctx.resumeMode?action('retry',l(MODES[ctx.resumeMode]),'restart'):''}
      </div>
      <button class="primary" data-default data-act="${restart}">${mode==='school'&&won?t('Choose a line','選擇航線'):retryText}${icon('restart')}</button>
    </div>
  </section>`
}
export const resultsStyle=passStyle+`
.summary .topbar>span{font-weight:640;color:var(--soft);text-align:right;text-wrap:balance}
.summary .topbar b{font-weight:inherit;white-space:nowrap}
.lessonTip{display:block;margin-top:.28em;color:var(--soft);font-weight:550}
.report{display:grid;grid-template-columns:39% 1fr;gap:6vw;flex:1;margin:3.7vh 0 0;min-height:360px}
.receipt{align-self:center}.metric{display:flex;align-items:center;gap:.45em;font-size:clamp(44px,5.4vw,104px);letter-spacing:-.049em;line-height:1.09;font-weight:830}
.prize{font-size:.3em;display:flex;gap:.4em;align-items:center;letter-spacing:0;color:var(--sun)}
.personal,.caption{color:var(--sun);font-weight:670}.personal{margin:8px 0 2vh;white-space:pre-wrap}
.pair{display:flex;align-items:baseline;justify-content:space-between;color:var(--soft);padding:.27em 0;gap:1em;font-size:clamp(13px,1.16vw,20px)}
.pair strong{color:white}.loss strong{color:#ff8a7c}.mine,.mine strong{color:var(--sun)}
.extra{margin-top:1em;border-top:1px solid var(--line);padding-top:.65em}
.review{display:flex;flex-direction:column;gap:1.5vh;min-height:0}
.review .chart{flex:1;min-height:132px}
.review h3{display:flex;gap:1em;justify-content:space-between;align-items:baseline}
.review h3{align-items:center}
.review h3 button{font-size:.78em;min-height:38px;margin:-8px 0;gap:.44em;color:var(--ice)}
.review h3 button:hover{color:var(--sun)}
.review h3 button .icon{width:1.12em}
.mapReplay{position:absolute;bottom:0;right:0;display:flex;align-items:center;gap:.38em;background:#041b30b8;font-size:clamp(10px,1vw,16px);padding:.62em .95em;pointer-events:none}
.mapReplay .icon{width:.92em}
@media(max-width:720px){.review h3 button{font-size:.84em}.review h3 button .icon:first-child{display:none}.mapReplay{padding:.62em .5em}.legend{font-size:10px!important}}
.review .chart canvas{cursor:auto}
.legend{position:absolute;pointer-events:none;bottom:0;left:0;display:flex;gap:.6em;align-items:center;padding:.62em .95em;background:#041b30a3;font-size:13px;font-weight:650}
.legend span{display:block;width:6vw;height:.5em;background:linear-gradient(90deg,#6bebff,#f5e91e,#ff7747)}
.summary .links{display:flex;gap:3vw}
@media(orientation:portrait){
  .report{display:flex;flex-direction:column;gap:1.7vh;min-height:auto;margin-top:2vh}
  .receipt{width:100%}.metric{font-size:42px}.personal{font-size:13px;margin:5px 0 1.5vh}
  .summary .topbar>span{font-size:12px;max-width:37%}
  .review{flex:1;gap:.7vh}.review h3{font-size:15px}
  .review .chart{height:24vh;min-height:143px;flex:auto;order:0}
  .review .legend{font-size:10px}.review .caption{font-size:13px}
  .pair{padding:.13em 0}.extra{margin-top:5px;padding-top:5px}
  .summary .links{justify-content:space-around;font-size:13px}
  .summary .links button{gap:5px}.summary .links kbd{display:none}
  .summary .planFoot{gap:6px}
}
@media(max-height:550px) and (orientation:landscape){
  .summary .topbar>span,.personal,.caption{font-size:12px}
  .report{min-height:228px;margin-top:6px;flex:1 0 auto}.review .chart{contain:size;min-height:120px}.pair{font-size:11px;padding:.1em 0}
  .metric{font-size:32px}.personal,.extra{margin:5px 0}.extra{padding-top:.25em}
  .summary .links{font-size:13px}.summary .links button{gap:.4em}.review h3{font-size:13px}
}
`
