import { logbook } from './logbook.js'
import { wordmark,badge,icon } from './marks.js'
import { requiredFeatures,MEDALS,TIME_PENALTY,atRisk } from './score.js'
import { lines } from './lines.js'
import { rewards } from './records.js'
import { text,named,localized,MODES,OBJECTIVE,DIFFICULTY,CHARACTER,LIGHTS,SUITS,SUIT_INFO,CAMERA,ASSISTS,QUALITY,MEDAL,number,timeString } from './locale.js'

const swatches=['#ff4c37','#48d6c7','#ffca42']
const skies=['#80c7ef','#ffaa81','#748499','#ee9b44','#e5f7ff']
export const routeColors=['#84edfb','#a9e092','#ff7c5b']

export function menu(ctx) {
  const {settings:o,profile:p,view,mode,line,feature}=ctx
  const lang=o.lang,t=(en,zh)=>text(lang,en,zh),l=pair=>localized(lang,pair),n=v=>named(lang,v)
  const course=lines[line]
  const close=`<button class="smallBtn" data-act="back" aria-label="${t('Close','關閉')}">${icon('close')}</button>`
  const tools=`<div class="tools">
    <button data-act="language">${icon('globe')}${t('繁體中文','English')}</button>
    <button data-act="mute" aria-label="${t('Sound','音效')}">${icon(o.sound?'sound':'mute')}</button>
  </div>`
  const top=heading=>`<header class="topbar"><button class="backBtn" data-act="back" aria-label="${t('Back','返回')}">${icon('back')}</button>
    <h2>${heading}</h2>
    <div class="tools"><button data-act="log" aria-label="${t('Flight log','飛行紀錄')}">${icon('log')}<span>${t('Flight log','飛行紀錄')}</span></button>
      <button data-act="settings" aria-label="${t('Settings','設定')}">${icon('settings')}</button></div>
  </header>`
  const primary=(action,label)=>`<button class="primary" data-default data-act="${action}">${label}${icon('next')}</button>`
  const link=(act,mark,label)=>`<button class="action" data-act="${act}">${icon(mark)}${label}</button>`
  const dialog=(heading,content)=>`<section class="view veil"><div class="panel" role="dialog" aria-label="${heading}">
    <header class="topbar"><h2>${heading}</h2>${close}</header>${content}
  </div></section>`
  if(view==='title')return `
    <section class="view title">
      <header class="topbar"><div class="event">${badge}${l(MODES.cup)}</div>${tools}</header>
      <div class="start">
        <div style="width:100%"><h1>${wordmark}</h1>
        <p>${t('The closer you fly, the more you score.','越貼近地面，得分越高。')}</p></div>
        ${primary('map',t('Fly a line','選擇航線'))}
        <div class="links">${link('school','school',l(MODES.school))}${link('settings','settings',t('Settings','設定'))}</div>
      </div>
      <footer class="titleFoot">
        <span class="live"><i></i>${t('Wingsuit terrain flying','翼裝貼地飛行')}</span>
        <div class="readings"><b id="airspeed">—</b> km/h<span></span><b id="altitude">—</b> m</div>
      </footer>
    </section>`
  if(view==='log')return logbook(ctx)
  if(view==='map') {
    const count=course.features.length
    const need=requiredFeatures(line)
    const gold=requiredFeatures(line,true)
    const goal=mode==='score'?t('Pass '+need+' of '+count+' for medals, '+gold+' for gold.','通過 '+need+' 個地標可獲牌，金牌需 '+gold+' 個。'):
      mode==='cup'?t('Pass at least '+need+' of '+count+' features.','至少通過 '+need+' 個地標。'):''
    const f=course.features[feature]
    const pad=label=>ctx.pad?'<kbd>'+label+'</kbd>':''
    const landing=feature===count
    const selected=feature<0?t('Summit exit','峰頂起跳點'):landing?t('Final approach','降落進場'):n(f)
    const gate=f?t('Score within ','計分範圍 ±')+(lang==='zh'?'':'±')+f.width+t(' m, below ',' 公尺，高度低於 ')+f.ceiling+t(' m',' 公尺'):
      t('Open after the pull line, then flare at 4 m.','通過開傘線後開傘，離地 4 公尺時拉平。')
    const start=mode==='free'?t('Start just before this section.','從此路段前方開始練習。'):t('Switch to Free flight to start here.','切換至自由飛行可從這裡練習。')
    const focus=feature>=0
    const next=t(mode==='free'&&focus?'Fly from here':'To the summit',mode==='free'&&focus?'從這裡起飛':'前往峰頂')
    return `<section class="view page">
      ${top(t('Choose a line','選擇航線'))}
      <nav class="tabs">${['score','time','cup','free'].map(key=>`
        <button data-act="mode" data-arg="${key}" class="${mode===key?'active':''}">${l(MODES[key])}</button>`).join('')}
      </nav>
      <div class="planBody">
        <div class="routeList">
          ${lines.map((v,i)=>{
            const label=mode==='time'?(p.times[i]?timeString(p.times[i]):'—'):
              mode==='cup'?(p.cup[i]?'#'+p.cup[i]:'—'):mode==='free'?v.features.length+t(' features',' 個地標'):
              (p.best[i]?number(p.best[i]):'—')
            return `<button class="route ${i===line?'active':''}" style="--route:${routeColors[i]}" data-act="line" data-arg="${i}">
              <b>${n(v)}${i===line?icon('check'):''}</b>
              <small><span>${l(DIFFICULTY[i])}</span><span>${p.medals[i]&&mode==='score'?l(MEDAL[p.medals[i]])+' · ':''}${label}</span></small>
            </button>`
          }).join('')}
          <p class="brief"><strong>${focus?gate:l(CHARACTER[line])}</strong>${focus?start:l(OBJECTIVE[mode])+' '+goal}</p>
        </div>
        <div class="chart">
          <canvas id="chart" aria-label="${t('Relief map','地形圖')}"></canvas>
          <div class="chartBar"><span>${t('7.3 km to landing','全程 7.3 公里')}</span><span>↓ ${t('2,910 m descent','落差 2,910 公尺')}</span></div>
          ${focus?`<button class="scout" data-act="enlarge" aria-label="${t('Preview approach','預覽進場')}" aria-expanded="false">
            <canvas id="approach"></canvas>
            <span>${t('Approach','進場')} ↗</span>
          </button>`:''}
          <div class="gatePicker">
            <button class="smallBtn" data-act="feature" data-arg="-1" aria-label="${t('Previous feature','上一個地標')}">${icon('left')}</button>
            <span class="gateName">${pad('LB')}<em>${landing?'↓':(feature+1)+' / '+count}</em> ${selected}${pad('RB')}</span>
            <button class="smallBtn" data-act="feature" data-arg="1" aria-label="${t('Next feature','下一個地標')}">${icon('right')}</button>
          </div>
        </div>
      </div>
      <div class="planFoot">
        <div class="equipment">
          <button data-act="suit">${pad('LT')}<i style="background:${swatches[o.suit]}"></i>${l(SUITS[o.suit])}</button>
          <button data-act="light">${pad('RT')}${icon('sun')}${l(LIGHTS[o.light])}</button>
          <button class="${o.wingmen?'active':''}" data-act="wingmen">${pad('X')}${icon('wings')}${t('Wingmen','僚機')}${o.wingmen?' ✓':''}</button>
        </div>
        ${primary('start',next)}
      </div>
    </section>`
  }
  if(view==='suit'||view==='light') {
    const suit=view==='suit'
    const available=rewards(p)[view]
    const options=suit?SUITS:LIGHTS
    const current=ctx.inspect,medals=p.medals.reduce((a,b)=>a+b,0)
    const conditions=suit?['',
      t('Finish school or pass 8 features','完成飛行學校或通過 8 個地標')+'  ·  '+p.features+' / 8',
      t('Earn silver or two bronze medals','獲得一面銀牌或兩面銅牌')+'  ·  '+medals+' / 2']:
      ['',t('Pass 3 features','通過 3 個地標')+'  ·  '+p.features+' / 3',
       t('Fly 20 km','飛行 20 公里')+'  ·  '+(p.distance/1000).toFixed(1)+' km',
       t('Land once inside the field','在指定區域降落一次'),
       t('Earn 4 medal points','累積 4 點獎牌積分')+'  ·  '+medals+' / 4']
    const notes=suit?SUIT_INFO:[
      ['High sun and long sightlines','陽光明亮，視野遼闊'],['Soft light over the ice','晨光映照著冰層'],
      ['Cloud and low visibility','雲層低垂，能見度低'],['Long shadows in the forest','林間樹影拉長'],['Snow to the valley floor','白雪覆蓋整座山谷']]
    const details=!suit&&current===4&&!available[current]?t('Bronze 1  ·  Silver 2  ·  Gold 3','銅牌 1 點　銀牌 2 點　金牌 3 點'):l(notes[current])
    return `<section class="view wardrobe">
      <header class="topbar"><button class="backBtn" data-act="back" aria-label="${t('Back','返回')}">${icon('back')}</button>
        <h2>${suit?t('Choose a suit','選擇翼裝'):t('Light and season','光線與季節')}</h2>
      </header>
      <div class="rack">
        <div class="selectList">
          ${options.map((entry,i)=>{
            const info=available[i]?(suit?l(SUIT_INFO[i]):''):conditions[i]
            return `<button data-act="inspect" data-arg="${i}" class="choice ${current===i?'active':''}" aria-pressed="${current===i}">
              <i style="background:${(suit?swatches:skies)[i]}"></i>
              <span>${l(entry)}${info?`<small>${info}</small>`:''}</span>
              ${!available[i]?icon('lock'):o[view]===i?icon('check'):''}
            </button>`
          }).join('')}
        </div>
        <div class="chooseKit">
          ${available[current]?`<button class="primary" data-default data-act="equip" data-arg="${current}">${o[view]===current?t('Back to the map','返回地圖'):t('Equip','套用')+'  '+l(options[current])}${icon('next')}</button>`:
          `<button class="primary" data-default data-act="back">${t('Back to the map','返回地圖')}${icon('back')}</button>`}
        </div>
      </div>
      <div class="kitName"><strong>${l(options[current])}</strong><span>${details}</span></div>
    </section>`
  }
  if(view==='settings'){
    const row=(label,html)=>`<label class="row"><span>${label}</span>${html}</label>`
    const slider=(key,label,max=1,min=0)=>{
      const fixed=o.steady&&['cameraRoll','distortion','shake'].includes(key)
      const value=fixed?0:o[key]
      return row(label,`<span class="adjust"><span aria-hidden="true">${Math.round(value*100)}%</span>
        <input type="range" data-setting="${key}" min="${min}" max="${max}" step=".01" value="${value}" ${fixed?'disabled':''}></span>`)
    }
    const check=(key,label)=>row(label,`<input type="checkbox" data-setting="${key}" ${o[key]?'checked':''}>`)
    const select=(key,label,items)=>row(label,`<select data-setting="${key}">${Object.entries(items).map(([id,value])=>
      `<option value="${id}" ${String(o[key])===id?'selected':''}>${l(value)}</option>`).join('')}</select>`)
    return dialog(t('Settings','設定'),`<div class="options">
      <section><h3>${t('Display & camera','顯示與視角')}</h3>
        ${select('lang',t('Language','語言'),{en:['English','English'],zh:['繁體中文','繁體中文']})}
        ${select('quality',t('Graphics','畫質'),QUALITY)}
        ${select('cam',t('Camera','視角'),Object.fromEntries(Object.entries(CAMERA).slice(0,4)))}
        ${check('steady',t('Steady view','穩定視角'))}
        ${slider('distortion',t('Lens curvature','鏡頭變形'))}
        ${slider('cameraRoll',t('Camera roll','視角傾斜'))}
        ${slider('shake',t('Shake and blur','震動與動態模糊'))}
      </section>
      <section><h3>${t('Controls & sound','操控與聲音')}</h3>
        ${select('assist',t('Control assist','操控輔助'),ASSISTS)}
        <p class="assistHelp">${[
          t('Full bank up to 71°. You control stall recovery.','最大傾角 71°，需自行改出失速。'),
          t('Limits bank to 56° and helps you pull out of a dive.','最大傾角 56°，協助你從俯衝中拉起。'),
          t('Helps steer along the line. You still need to turn and flare.','協助沿著航線飛行，轉彎和拉平仍需自己掌控。')
        ][o.assist]}</p>
        ${check('guide',t('Route guide','航線引導'))}
        ${check('invert',t('Invert pitch','反轉俯仰'))}
        ${check('mouse',t('Mouse steering','滑鼠操控'))}
        ${check('touch',t('Show touch controls','顯示觸控按鍵'))}
        ${slider('sensitivity',t('Sensitivity','靈敏度'),2,.35)}
        ${slider('sound',t('Sound','音量'))}${slider('music',t('Music','音樂'))}
      </section>
    </div><div class="optionFoot">${link('controls','wings',t('Controls','操作方式'))}${primary('back',t('Done','完成'))}</div>`)
  }
  if(view==='controls')return dialog(t('Controls','操作方式'),`
    <p>${o.invert?t('S dives. W pulls up. ','S 俯衝，W 拉起。'):t('W dives. S pulls up. ','W 俯衝，S 拉起。')}${t('Bank with A and D or use the arrow keys. Drag to steer with a mouse or use the touch stick.','A 和 D 左右傾斜。也可以用方向鍵、拖曳滑鼠或觸控搖桿。')}</p>
    <p>${t('Space to jump or open the canopy. Hold Shift to flare. Q rolls, B turns onto your back.','按空白鍵起跳或開傘。按住 Shift 拉平減速。Q 側滾，B 翻身仰飛。')}</p>
    <p>${t('Open beyond the pull line. ','通過開傘線後開傘。')}${o.guide?t('Aim the white marker at the ring. ','讓白色落點對準圓環。'):t('Steer toward the ring. ','朝圓環前進。')}${o.invert?t('Push forward to brake. Pull back for range. ','向前推以煞車，向後拉延長滑翔距離。'):t('Pull back to brake. Push forward for range. ','向後拉以煞車，向前推延長滑翔距離。')}${t('Flare at 4 m.','離地 4 公尺時拉平。')}</p>
    <p>${t('C changes camera. G toggles the guide. P pauses. R restarts. F retries a feature in Free flight or after a crash.','C 切換視角，G 切換引導，P 暫停，R 重新起飛。自由飛行中或撞擊後按 F 重試地標。')}</p>
    <p>${t('Gamepad uses the left stick, A to jump or deploy, B to flare, X to roll and Y to change camera.','手把左搖桿操控，A 起跳或開傘，B 拉平，X 側滾，Y 切換視角。')}</p>
    <p>${t('Open the flight log on the map with L or press the right stick. Select a feature there to practise it.','在地圖按 L 或按下右搖桿開啟飛行紀錄，選擇地標進行練習。')}</p>
    <p>${t('In replay, press H or the right stick for highlights. Tap the footage to hide or show the controls.','重播時按 H 或按下右搖桿觀看精彩片段，點一下畫面即可顯示或隱藏控制列。')}</p>
    <p>${t('On the map use the D-pad for lines and modes. The bumpers select features, triggers open suit and light options, X toggles wingmen and Y opens settings.','在地圖上用方向鍵切換航線與模式，LB、RB 選地標，LT、RT 選翼裝與光線，X 切換僚機，Y 開啟設定。')}</p>
    ${primary('back',t('Done','完成'))}`)
  if(view==='pause')return dialog(t('Paused','已暫停'),`
    ${pauseStats(ctx,t,l)}
    ${primary('resume',t('Resume','繼續飛行'))}
    ${link('retry','restart',t('Restart from summit','從峰頂重飛')+(ctx.resumeMode?' · '+l(MODES[ctx.resumeMode]):''))}
    ${mode==='free'&&ctx.checkpoint>=0?link('featureRetry','map',ctx.checkpoint===course.features.length?t('Retry landing','重試降落'):t('Retry last feature','重試上一個地標')):''}
    ${link('controls','wings',t('Controls','操作方式'))}
    ${link('settings','settings',t('Settings','設定'))}
    ${link('map','map',t('Choose a line','選擇航線'))}
    ${link('title','back',t('Title screen','主畫面'))}`)
  return ''
}

function pauseStats(ctx,t,l) {
  const {s,mode,line,lesson}=ctx
  if(!s?.score||s.phase==='ready')return ''
  const c=s.score
  if(lesson)return `<p>${l(MODES.school)} · ${lesson.index} / 8</p>`
  const stat=(label,value)=>`<div><small>${label}</small><b>${value}</b></div>`
  const count=lines[line].features.length
  const progress=stat(t('Features','地標'),c.passed+' / '+count)
  let bars,goal=''
  if(mode==='time'){
    const penalty=(c.next-c.passed)*TIME_PENALTY
    bars=stat(t('Time','時間'),timeString(c.time??s.t))+stat(t('Penalty','加時'),'+'+penalty+' s')
  }else{
    bars=stat(t('Banked','已入帳'),number(c.banked))+
      stat(t('At risk','尚未入帳'),number(atRisk(c)))
    if((mode==='score'||mode==='cup')&&!ctx.unranked){
      const left=s.phase==='flight'?count-c.next:0
      const need=requiredFeatures(line), gold=requiredFeatures(line,true)
      const total=Math.round(c.total)
      const mark=MEDALS[line].findIndex((v,i)=>total<v||c.passed<(i===2?gold:need))
      if(c.passed+left<need)goal=t('Too few passes for a medal. Land to keep the points.','通過地標不足，無法獲牌。完成降落即可保留得分。')
      else if(mark<0)goal=t('Land in the field for gold.','降落在場內即可獲得金牌。')
      else if(mark===2&&c.passed+left<gold)goal=t('Land in the field for silver.','降落在場內即可獲得銀牌。')
      else{
        const score=number(MEDALS[line][mark]),gates=mark===2?gold:need
        goal=l(MEDAL[mark+1])+'  ·  '+score+t(' points, ',' 分，')+gates+
          t(' passes and a field landing',' 個地標並降落在場內')
      }
    }
  }
  return `<div class="snapshot">
    <header>${text(ctx.settings.lang,lines[line].name,lines[line].zh)}  ·  ${l(MODES[mode])}</header>
    <div>${bars}${progress}</div>
    ${goal?`<p>${goal}</p>`:''}
  </div>`
}

