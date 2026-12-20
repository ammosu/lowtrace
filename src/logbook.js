import { height,lineX,PULL } from './terrain.js'
import { lines } from './lines.js'
import { MEDALS,requiredFeatures } from './score.js'
import { text,named,localized,number,timeString,MODES,MEDAL } from './locale.js'
import { icon } from './marks.js'

// A long section through the chosen line. The three paler profiles
// are slices of the surrounding relief, with a shared vertical scale.
function section(i,log){
  const point=(d,offset=0)=>{
    const x=lineX(i,d)
    return [(8+414*d/PULL).toFixed(2),(151-.045*height(x+offset,d)).toFixed(2)]
  }
  const trace=(offset,paint)=>{
    let path=''
    for(let j=0;j<=256;j++)path+=(j?'L':'M')+point(j*PULL/256,offset)
    return `<path d="${path}V157H8Z" fill="${paint}"/>`
  }
  const dots=lines[i].features.map((f,j)=>{
    const [x,y]=point(f.d)
    const row=log[j]
    const fill=row.hits?'#ffcb44':row.attempts?'#fb7764':'#0a2239'
    return `<circle cx="${x}" cy="${y}" r="4.6" fill="${fill}" stroke="#d1efff" stroke-width="1.5"/>`
  }).join('')
  return `<svg class="section" aria-hidden="true" viewBox="0 0 430 160">
    <path stroke="#97d5ef36" stroke-dasharray="2 4" d="M8 16H422M8 61H422M8 106H422"/>
    ${trace(820,'#739cb45c')}${trace(-630,'#41617c')}${trace(310,'#305572')}
    <g stroke="#98ebff" stroke-width="1.5">${trace(0,'#163854')}</g>
    ${dots}
  </svg>`
}

export function logbook(ctx) {
  const {profile:p,settings:o,logLine:i}=ctx,lang=o.lang
  const t=(en,zh)=>text(lang,en,zh),l=pair=>localized(lang,pair),n=v=>named(lang,v)
  const route=lines[i],log=p.log[i],complete=log.filter(g=>g.hits).length
  const total=p.log.flat().filter(g=>g.hits).length
  const medal=p.medals[i]
  const info=(label,value)=>`<div><span>${label}</span><strong>${value}</strong></div>`
  const stat=(label,value)=>`<span>${label} <b>${value}</b></span>`
  const high=requiredFeatures(i,true)
  const advice=t('Land within 160 m. Pass '+requiredFeatures(i)+' features for a medal or '+high+' for gold.',
    '落在目標 160 公尺內並通過 '+requiredFeatures(i)+' 個地標可獲牌，金牌需 '+high+' 個。')
  return `<section class="view page book">
    <header class="topbar">
      <button class="backBtn" data-act="back" aria-label="${t('Back','返回')}">${icon('back')}</button>
      <h2>${t('Flight log','飛行紀錄')}</h2>
      <div class="lifetime">
        ${stat(t('Flights','飛行次數'),number(p.flights))}
        ${stat(t('Distance','飛行距離'),(p.distance/1000).toFixed(1)+' km')}
        ${stat(t('In field','場內降落'),number(p.landings))}
        ${stat(t('Features','通過地標'),total+' / '+p.log.flat().length)}
      </div>
    </header>
    <nav class="tabs">${lines.map((r,j)=>`<button data-act="logLine" data-arg="${j}" class="${i===j?'active':''}">${n(r)}</button>`).join('')}</nav>
    <div class="ledger">
      <div class="marks">
        <div class="recordHead">
          <div><small>${t('Best score','最高分')}</small><strong>${p.best[i]?number(p.best[i]):'—'}</strong></div>
          ${medal?`<span class="bestMedal">${icon('medal')}${l(MEDAL[medal])}</span>`:''}
        </div>
        <div class="bests">
          ${info(l(MODES.time),p.times[i]?timeString(p.times[i]):'—')}
          ${info(l(MODES.cup),p.cup[i]?'#'+p.cup[i]:'—')}
          ${info(t('Features passed','通過地標'),complete+' / '+log.length)}
        </div>
        ${section(i,log)}
        <div class="goals">${MEDALS[i].map((score,j)=>`<div class="${j<medal?'earned':''}">${icon('medal')}<span>${l(MEDAL[j+1])}</span><strong>${number(score)}</strong></div>`).join('')}</div>
        <p>${advice}</p>
      </div>
      <div class="crossings">
        <div class="logRow head">
          <span>${t('Feature','地標')}</span><span>${t('Ceiling','限高')}</span>
          <span>${t('Passes','通過次數')}</span><span>${t('Lowest','最低高度')}</span><span>${t('Fastest','最快速度')}</span>
        </div>
        ${route.features.map((f,j)=>{
          const row=log[j]
          return `<button class="logRow ${row.hits?'clean':row.attempts?'missed':''}" data-act="study" data-arg="${j}">
            <span><b>${(j+1).toString().padStart(2,'0')}</b>${n(f)}</span>
            <span>${f.ceiling} m</span>
            <span>${row.attempts?row.hits+' / '+row.attempts:'—'}</span>
            <span>${row.low?row.low.toFixed(1)+' m':'—'}</span>
            <span>${row.speed?number(row.speed)+' km/h':'—'}</span>
            ${icon('right')}
          </button>`
        }).join('')}
        <p>${t('Select a feature to practise it in Free flight. Clean passes count toward your records here.',
          '點選地標，切換至自由飛行練習。成功通過就會記錄高度與速度。')}</p>
      </div>
    </div>
  </section>`
}

export const logStyle=`
.book .topbar{flex-wrap:wrap;row-gap:.65em}
.lifetime{display:flex;gap:2.3vw;font-size:clamp(12px,1.1vw,18px);color:var(--soft)}
.lifetime span{display:flex;gap:.55em;align-items:baseline}.lifetime b{color:white;font-size:1.2em}
.ledger{display:grid;grid-template-columns:34% 1fr;align-items:start;gap:5vw;margin-block:auto;padding-block:2vh 3.5vh;font-size:clamp(13px,1.12vw,20px)}
.marks,.crossings{display:flex;flex-direction:column;align-items:stretch;min-width:0}
.ledger p{font-size:.94em;color:var(--soft);margin-top:1.2em;line-height:1.5}
.recordHead{display:flex;align-items:center;gap:1.3em}
.recordHead strong{display:block;font-size:4.6em;line-height:1.1;letter-spacing:-.053em;font-weight:820}
.recordHead small{font-weight:700;color:var(--soft);font-size:.95em}
.bestMedal{display:flex;align-items:center;color:var(--sun);font-weight:750;gap:.48em;align-self:flex-end;margin-bottom:.6em;font-size:1.27em}
.bestMedal .icon{font-size:1.26em}
.bests,.goals{display:flex;justify-content:space-between}
.bests{margin-block:1.3em .48em}
.bests>div{display:grid;gap:.22em}
.bests span,.goals span{color:var(--soft);font-size:.93em}
.bests strong{font-size:1.33em}
.section{width:100%;max-height:21vh;margin-block:1em}
.goals{margin-top:.7em}
.goals>div{display:grid;grid-template-columns:auto 1fr;align-items:center;column-gap:.4em}
.goals .icon{grid-row:span 2;font-size:1.35em;opacity:.61}
.goals .earned .icon{color:var(--sun);opacity:1}
.goals strong{font-size:1.18em}
.logRow{display:grid;grid-template-columns:1.8fr 1fr 1fr 1fr 1.25fr 1.2em;text-align:right;gap:.5em;border-bottom:1px solid var(--line);min-height:clamp(40px,5.9vh,72px);width:100%;font-weight:620}
.logRow.head{align-items:center;min-height:2.5em;color:var(--soft);font-weight:630}
.logRow.head>span{font-size:.9em}
.logRow span:first-child{display:flex;align-items:center;text-align:left;gap:.85em;font-weight:730}
.logRow b{color:var(--soft);font-weight:520;font-size:.84em}
.clean b{color:var(--sun)}.missed b{color:#ff9380}
.logRow .icon{color:var(--soft);width:1em;justify-self:end}
button.logRow:hover{background:#fff1}
@media(max-width:1000px) and (orientation:landscape){
  .ledger{font-size:12px;gap:3vw}
  .recordHead strong{font-size:3.2em}
  .goals .icon{display:none}
  .goals>div{display:block}.goals strong{display:block}
  .lifetime span{display:block}.lifetime b{display:block}
  .bests{gap:9px}.bests strong{font-size:1.11em}
}
@media(orientation:portrait),(max-width:700px){
  .ledger{display:flex;align-items:stretch;flex-direction:column;gap:21px;font-size:clamp(11px,3.12vw,16px);padding-top:0}
  .book .topbar .lifetime{width:100%;justify-content:space-between;font-size:clamp(10px,2.9vw,14px)}
  .lifetime b{display:block}.lifetime span{display:block}
  .marks{position:relative}.recordHead{font-size:.77em;gap:.82em}
  .section{position:absolute;right:0;top:.42em;width:42%}
  .bests{margin-top:1em}.logRow{gap:.18em;min-height:40px;grid-template-columns:2.1fr .81fr 1fr 1fr 1.22fr 1em}
  .logRow span:first-child{gap:.44em}
  .goals .icon{font-size:1.12em}
  .logRow.head{min-height:1.9em}
  .book .tabs{gap:10px;justify-content:space-between}
  .book .tabs button{font-size:clamp(11px,3.2vw,18px)}
}
@media(max-height:550px) and (orientation:landscape){
  .logRow{min-height:34px}
  .section{margin-block:0}
}
`
