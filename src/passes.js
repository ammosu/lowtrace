import { TIME_PENALTY, raceSplits } from './score.js'
import { text,named,timeString,number } from './locale.js'
import { lines } from './lines.js'
import { icon } from './marks.js'

// Use the ghost that was on the course. A personal best may already have
// replaced it in storage by the time the results screen is displayed.
export function passes(ctx){
  const {mode,s,line,settings:o,ghost}=ctx
  const t=(en,zh)=>text(o.lang,en,zh),n=v=>named(o.lang,v)
  const course=lines[line],card=s.score,race=mode==='time'
  const splits=raceSplits(card)
  const ref=ghost?.personal?t('your previous best','先前最佳紀錄'):t('the pace pilot','領飛員')
  const more=t('Practice','練習')
  const heading=race?t('Split times','分段成績'):t('Feature passes','地標成績')
  const name=t('Feature','地標'),speed=t('Speed','速度'),height=t('Height','離地高度')
  const fourth=race?t('Elapsed','累計時間'):t('Bonus','加分')
  const result=race?t('Gap','差距'):t('Offset','橫向偏移')
  const fine=race?t('Gap to ','與')+ref+t('. Misses add ','的時間差。每錯過一個地標加 ')+TIME_PENALTY+t(' s each.',' 秒。'):
    t('Longest chain','最長連擊')+'  '+card.bestChain+'   ·   '+
      t('Each linked pass adds 20% to the feature bonus, up to double.','連續通過地標，每次加分提高 20%，最高兩倍。')
  const rows=card.marks.map((m,i)=>{
    const gate=course.features[m.index]
    const prior=ghost?.splits?.[m.index]??ghost?.pace(gate.d)
    const diff=splits[i]-prior
    const gap=prior==null?'—':(Math.abs(diff)<.005?'':diff<0?'−':'+')+Math.abs(diff).toFixed(2)+' s'
    const verb=m.offset>gate.width?t('Wide','偏離'):t('High','太高')
    const cause=m.hit?'':verb+(race?' +'+TIME_PENALTY+' s':'')
    const feature=n(gate)
    return `<div class="splitRow ${m.hit?'':'missed'}">
      <button data-act="watch" data-arg="${i}" aria-label="${t('Replay','重播')} ${feature}" class="splitName">
        ${icon('play')}<span>${String(m.index+1).padStart(2,'0')}</span>${feature}
      </button>
      <div class="crossInfo"><small>${cause}</small></div>
      <div><small>${speed}</small>${number(m.kmh)} km/h</div>
      <div class="${m.agl>gate.ceiling?'failed':''}"><small>${height}</small>${m.agl.toFixed(1)} m</div>
      <div><small>${fourth}</small>${race?timeString(splits[i]):m.hit?'+'+number(m.value):'—'}</div>
      <div class="${race?diff<-.005?'gain':diff>.005?'loss':'':m.offset>gate.width?'failed':''}"><small>${result}</small>${race?gap:m.offset.toFixed(1)+' m'}</div>
      <button class="train" data-act="drill" data-arg="${m.index}" aria-label="${more} ${feature}">${icon('restart')}${more}</button>
    </div>`
  }).join('')
  return `<section class="view page splits">
    <header class="topbar">
      <button class="backBtn" data-act="details" data-default aria-label="${t('Results','成績')}">${icon('back')}</button>
      <h2>${heading}</h2><b>${n(course)}</b>
    </header>
    <p>${fine}</p>
    <div class="splitGrid">
      <div class="splitRow splitHead"><span>${name}</span><span></span><span>${speed}</span><span>${height}</span><span>${fourth}</span><span>${result}</span><span></span></div>
      ${rows}
    </div>
    <p class="explain">${t('Select a feature to watch it. Practice starts a free flight just before that feature.','點選地標可重播。選擇「練習」會從該地標前方開始自由飛行。')}</p>
  </section>`
}

export const passStyle=`
.splits p{color:var(--soft);margin:1em 0 1.55em}
.splits .topbar b{color:var(--sun)}
.splitGrid{overflow:auto;flex:auto;scrollbar-color:#c2e8ff5e transparent}
.splitRow{display:grid;grid-template-columns:2fr .8fr 1fr .8fr 1fr .83fr 1.12fr;align-items:center;text-align:right;gap:1.7%;border-bottom:1px solid var(--line);font-size:clamp(14px,1.26vw,23px);min-height:clamp(43px,6.3vh,84px);font-weight:610}
.splitRow>*{white-space:nowrap}
.splitGrid button{font-size:inherit;gap:.52em}
.splitGrid button:focus-visible,.pad .splitGrid button:focus{outline-offset:-2px}
.splitRow button:first-child,.splitHead span:first-child{justify-content:flex-start;text-align:left}
.splitRow .train{justify-self:end;color:var(--soft);font-weight:570;font-size:.9em;gap:.42em}
.splitRow .train:hover{color:var(--sun)}
.splitRow .icon{width:1em;height:1em}
.splitRow .splitName span{color:var(--soft);font-size:.8em;font-weight:580}
.splitName .icon{color:var(--sun)}
.splitRow .crossInfo{text-align:left}
.splitRow .gain{color:#86f1ca}
.splitRow .loss{color:#ffcc7d}
.splitRow .failed,.splitRow .crossInfo{color:#ff927d}
.splitHead{position:sticky;top:0;background:#0d2946;color:var(--soft);height:2.6em;min-height:0;z-index:1}
.splitRow div:not(.crossInfo) small{display:none}
.splits .explain{margin:1.1em 0 0;font-size:.91em}
@media(min-width:761px) and (max-width:980px){.splitRow{font-size:13px;gap:1%}}
@media(max-width:760px){
  .splitHead{display:none}
  .splitRow{grid-template-columns:repeat(4,1fr);padding:4px 0 12px;font-size:clamp(12px,3vw,15px);gap:0;text-align:left}
  .splitName{grid-column:1/4;grid-row:1;font-size:1.15em!important;justify-self:start}
  .splitRow .train{grid-column:4;grid-row:1;font-size:1em}
  .splitRow .crossInfo{grid-row:1;grid-column:3;justify-self:center}
  .splitRow div:not(.crossInfo) small{display:block;font-size:.87em;color:var(--soft);font-weight:500}
  .splitRow>div:nth-last-child(2){text-align:right}
  .splits p,.splits .explain{font-size:12px;margin:.8em 0}
  .splits .topbar b{font-size:13px}
}
@media(max-width:400px){
  .splitRow .crossInfo{grid-column:4;justify-self:end;transform:translateY(9px)}
  .splitRow.missed .train{transform:translateY(-7px);min-height:30px}
  .splits .topbar{flex-wrap:wrap}.splits .topbar b{margin-left:auto}
}
@media(max-height:420px){
  .splits p{font-size:12px;margin:.65em 0}.splits .explain{display:none}
}
`

