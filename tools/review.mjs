// Generate an offline index beside the captures. The pictures remain
// ordinary files. No file-origin fetch, server, or runtime install required.
import fs from 'node:fs'
import { lines } from '../src/lines.js'
import { wordmark,badge } from '../src/marks.js'
import { createWorld } from '../src/world.js'
import { measure } from './fly.mjs'

const chapters=fs.readFileSync('JOURNAL.md','utf8').split(/^## /m).slice(1).map(entry=>{
  const [head,...body]=entry.trim().split('\n')
  const [time,title]=head.split(' · ')
  return {time,title,body:body.join('\n').trim()}
})
const photos=[]
const match=/\b\d{4}_[a-zA-Z0-9_-]+\.png/g
chapters.forEach((chapter,i)=>{
  chapter.start=photos.length
  for(const file of chapter.body.match(match)||[]){
    if(!fs.existsSync('out/timeline/'+file))throw Error('Missing '+file)
    if(!photos.some(p=>p.file===file))photos.push({file,i})
  }
  chapter.count=photos.length-chapter.start
})
const remaining=fs.readdirSync('out/timeline').filter(file=>file.endsWith('.png')&&!photos.some(p=>p.file===file))
if(remaining.length)throw Error('Unindexed pictures '+remaining.join(', '))
const world=createWorld()
const flights=lines.map(({name,features},i)=>{
  const {s,gates}=measure(world,i)
  const cam=['chase','helmet','pole'][i]
  const count=Math.floor(s.t*2+1e-6)+1
  const prefix='filmstrip/'+i+'_'+cam+'_'
  for(let n=0;n<count;n+=36){
    const file=prefix+String(n/2).padStart(3,'0')+'.png'
    if(!fs.existsSync('out/'+file))throw Error('Run the full filmstrip for '+name)
  }
  return {name,cam,prefix,count,score:s.score.result,
    marks:[{name:'Summit',time:0,info:'Exit'},...gates.map((g,j)=>({
      name:g.name,time:g.time,info:features[j].d.toLocaleString('en')+' m',height:g.agl.toFixed(1)
    })),{name:'Opening',time:s.pullTime,info:'Canopy'},{name:'Field',time:s.t,info:'Landing'}]}
})

const safe=content=>JSON.stringify(content).replaceAll('<','\\u003c')
const page=String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>Lowtrace · Flight archive</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,sans-serif;background:#06172b;color:#f5faff;--gold:#ffcc45;--blue:#95e5fa;--edge:#b6d3f131;font-variant-numeric:tabular-nums}
header,nav,section,footer,.title,.controls,.mark,.route,.counter{display:flex;align-items:center;gap:16px}
header{padding:24px 4vw 0;justify-content:space-between}
header svg{width:155px;display:block}header a{font-weight:700;color:var(--gold)}
nav{border-bottom:1px solid var(--edge);margin:15px 4vw 0;gap:28px;overflow:auto}
nav button{padding:11px 0;border-bottom:3px solid transparent;white-space:nowrap;color:#b7cee1}
nav button[aria-pressed=true]{border-color:var(--gold);color:white}
button,select,a,input{font:inherit;cursor:pointer}button{color:inherit;background:none;font-weight:650;border:none}
a{text-decoration:none;color:var(--blue)}button:hover,a:hover{color:var(--gold)}
button:focus-visible,select:focus-visible,input:focus-visible,a:focus-visible{outline:2px solid var(--blue);outline-offset:-2px}
main{display:grid;grid-template-columns:minmax(0,1fr) minmax(310px,27vw);align-items:start;gap:3.3vw;padding:3vh 4vw 2vh}
.stage{position:relative;background:#020912;overflow:hidden;height:min(64vh,39vw);display:grid;place-items:center}
.stage img,.stage canvas{position:absolute;width:100%;height:100%;object-fit:contain}canvas{max-width:960px}
[hidden]{display:none!important}
.title{justify-content:space-between;margin:10px 0}.title h2{font-size:clamp(15px,1.34vw,22px);margin:0}
.title a{font-size:14px;white-space:nowrap}
.counter{display:flex;gap:12px;font:600 14px/1.3 ui-monospace,monospace;color:var(--blue)}
.controls{gap:7px}.controls button{height:42px;padding:0 13px;background:#174061;border-radius:2px;min-width:44px}
.controls #play{color:#06172b;background:var(--gold);min-width:86px}.controls input{min-width:50px;flex:1;accent-color:var(--gold)}
.controls select{padding:5px 7px;background:#132e4c;color:white;border:0;border-radius:2px}
aside{max-height:calc(100vh - 164px);overflow:auto;padding-right:1vw;scrollbar-color:#28506d transparent;min-width:0}
aside select{width:100%;color:white;background:#102b47;border:1px solid #59819b;border-radius:3px;padding:9px;font-size:14px}
h1{font-size:clamp(23px,2.1vw,39px);line-height:1.08;letter-spacing:-.034em;margin:.35em 0 .65em}
p{color:#d4e4f2;margin:0 0 1em}code{font-size:.92em;color:white;overflow-wrap:anywhere}
article{font-size:clamp(14px,1.02vw,18px)}article button{display:inline;color:var(--blue);padding:0;font:inherit;border-bottom:1px dotted;overflow-wrap:anywhere}
article button.active{color:var(--gold)}
.label{font-size:12px;text-transform:uppercase;letter-spacing:.12em;font-weight:750;color:var(--gold);margin:1.4em 0 .8em}
.mark{width:100%;justify-content:space-between;border-top:1px solid var(--edge);padding:10px 2px;text-align:left;gap:8px;font-size:15px}
.mark strong{flex:1}.mark time{font:14px ui-monospace,monospace;color:var(--blue)}.mark small{font-weight:500;color:#c7d6e5}.mark.active,.mark.active time{color:var(--gold)}
footer{margin:0 4vw;padding:13px 0 24px;border-top:1px solid var(--edge);font-size:13px;color:#aac3d8}
footer svg{width:25px}footer a{margin-left:auto}
@media(max-width:840px){
  main{grid-template-columns:1fr;gap:14px;padding-top:16px}.stage{height:min(53vh,65vw)}aside{max-height:none}
  nav{gap:21px;font-size:14px;margin-top:9px}header{padding-top:16px}header svg{width:120px}
  .controls button{min-width:35px;padding:0 10px}.controls #play{min-width:60px}
  footer{font-size:12px}.title{flex-wrap:wrap;gap:6px}.counter{font-size:12px}
  .stage.tall{height:min(53vh,106vw)}
}
@media(max-width:480px){
  nav{gap:0;justify-content:space-between;font-size:clamp(11px,3.15vw,14px)}
  .title{font-size:14px;gap:8px}.title a{font-size:13px}
}
</style>
</head><body>
<header>${wordmark}<a href="../dist/index.html">Play Lowtrace ↗</a></header>
<nav aria-label="Collection"><button>Development</button>${flights.map(f=>'<button>'+f.name+'</button>').join('')}</nav>
<main><div>
<div class="stage"><img id="photo" alt=""><canvas id="frame" width="318" height="178" hidden></canvas></div>
<div class="title"><h2 id="heading"></h2><span class="counter" id="counter"></span><a id="full" target="_blank" rel="noopener">Full size ↗</a></div>
<div class="controls">
<button id="prev" aria-label="Previous frame">←</button>
<button id="play">Play</button>
<button id="next" aria-label="Next frame">→</button>
<input type="range" id="slider" min="0" value="0" aria-label="Frame">
<select id="speed" aria-label="Playback speed"><option>1×</option><option>2×</option><option>4×</option></select>
</div></div>
<aside><select id="picker" aria-label="Journal entry"></select><div class="label" id="label"></div>
<h1 id="chapter"></h1><article id="notes"></article></aside></main>
<footer>${badge}<span>20 December 2026 · Flight archive</span><a href="shots/contact.png">Contact sheet ↗</a></footer>
<script>
const chapters=${safe(chapters)},photos=${safe(photos)},flights=${safe(flights)}

const find=id=>document.getElementById(id)
const tabs=Array.from(document.querySelectorAll('nav button'))
const photo=find('photo'), screenImage=find('frame'), context=screenImage.getContext('2d')
const picker=find('picker'), notes=find('notes'), slider=find('slider'), play=find('play')
const link=find('full'), heading=find('heading'), counter=find('counter')
const text=(el,str)=>el.append(document.createTextNode(str))
const clock=seconds=>Math.floor(seconds/60)+':'+(seconds%60).toFixed(1).padStart(4,'0')
let sheet=null,request=0
let timer=0,index=0,route=null,active=-1,last='',chapter=-1,ready=false
const positions=[0,0,0,0]
chapters.forEach(c=>picker.add(new Option(c.time+'  '+c.title)))
function pause(){
 clearInterval(timer); timer=0;play.textContent='Play'
}
function note(n){
 chapter=n
 const ch=chapters[n]
 picker.selectedIndex=n
 find('label').textContent=ch.time+'   ·   Journal entry '+(n+1)+' of '+chapters.length
 find('chapter').textContent=ch.title
 notes.replaceChildren()
 for(const para of ch.body.split(/\n\n+/)){
   const p=document.createElement('p')
   para.split(String.fromCharCode(96)).forEach((word,i)=>{
      if(i%2===0){text(p,word);return}
      const file=word.split('/').pop()
      const target=photos.findIndex(v=>v.file===file)
      const el=document.createElement(target<0?'code':'button')
      if(target>=0){
        el.dataset.index=target
        el.onclick=()=>jump(target)
        el.textContent=file.slice(5,-4).replaceAll('_',' ')
      }else el.textContent=word
      p.append(el)
   })
   notes.append(p)
 }
 document.querySelector('aside').scrollTop=0
}
function gateList(){
 find('label').textContent=route.cam+'   ·   Half-second samples'
 find('chapter').textContent=route.name
 notes.replaceChildren()
 const p=document.createElement('p')
 p.textContent=route.score.toLocaleString('en')+' points. Select a mark to see the approach. Heights show clearance at the crossing.'
 notes.append(p)
 for(const mark of route.marks){
   const b=document.createElement('button')
   b.className='mark'
   const t=document.createElement('time'),s=document.createElement('strong'),info=document.createElement('small')
   t.textContent=clock(Math.round(mark.time*10)/10)
   s.textContent=mark.name;info.textContent=mark.height?mark.height+' m':mark.info
   b.append(t,s,info)
   b.onclick=()=>jump(Math.max(0,Math.round(mark.time*2)-3))
   notes.append(b)
 }
 document.querySelector('aside').scrollTop=0
}
function crop(){
 if(!route||!ready)return
 const i=index%36
 context.drawImage(sheet,(i%6)*320+1,Math.floor(i/6)*180+1,318,178,0,0,318,178)
}

function draw(n){
 index=Math.max(0,Math.min(+slider.max,n))
 slider.value=index
 positions[active]=index
 if(route){
   const src=route.prefix+String(Math.floor(index/36)*18).padStart(3,'0')+'.png'
   if(src!==last){
     ready=false
     last=src
     const page=new Image()
     page.onload=()=>{if(page===sheet){ready=true;crop()}}
     sheet=page
     page.src=src
   }
   crop()
   link.href=src;link.textContent='Open sheet ↗'
   const focus=route.marks.find(m=>m.time>=index*.5)||route.marks.at(-1)
   Array.from(notes.querySelectorAll('button')).forEach((el,k)=>el.classList.toggle('active',route.marks[k]===focus))
   heading.textContent=focus.name
   counter.textContent=clock(index*.5)+' / '+clock(+slider.max*.5)
 }else{
   const item=photos[index]
   if(chapter!==item.i)note(item.i)
   link.href='timeline/'+item.file
   // During a quick scrub a selection can change several times in one
   // paint. Load only the most recent selection and keep the old one
   // on screen until the next image is ready.
   cancelAnimationFrame(request)
   request=requestAnimationFrame(()=>{
     if(route||photos[index]!==item)return
     const next=new Image()
     next.onload=()=>{
       if(route||photos[index]!==item)return
       photo.parentNode.classList.toggle('tall',next.naturalHeight>next.naturalWidth)
       photo.src=next.src
     }
     next.src=link.href
   })
   link.textContent='Full size ↗'
   const name=item.file.slice(5,-4).replaceAll('_',' ')
   heading.textContent=photo.alt=name.charAt(0).toUpperCase()+name.slice(1)
   counter.textContent=(index+1)+' / '+photos.length
   notes.querySelectorAll('button').forEach(el=>el.classList.toggle('active',+el.dataset.index===index))
 }
 if(index>=+slider.max)pause()
}
function jump(n){pause();draw(n)}
function tab(n){
 pause();active=n;chapter=-1
 route=flights[n-1]
 tabs.forEach((b,i)=>b.setAttribute('aria-pressed',i===n))
 photo.hidden=picker.hidden=!!route;screenImage.hidden=!route
 slider.max=(route?route.count:photos.length)-1
 if(route){photo.parentNode.classList.remove('tall');gateList()}
 draw(positions[n])
}
function run(){
 if(index>=+slider.max)draw(0)
 play.textContent='Pause'
 timer=setInterval(()=>{
   if(route?!ready:!photo.complete)return
   draw(index+1)
 },(route?500:2400)/parseInt(find('speed').value))
}
tabs.forEach((b,i)=>b.onclick=()=>tab(i))
find('prev').onclick=()=>jump(index-1)
find('next').onclick=()=>jump(index+1)
play.onclick=()=>timer?pause():run()
slider.oninput=()=>jump(+slider.value)
find('speed').onchange=()=>{if(timer){pause();run()}}
picker.onchange=()=>{
 const n=picker.selectedIndex,c=chapters[n]
 if(c.count)jump(c.start)
 else {jump(Math.max(0,c.start-1));note(n)}
}
document.addEventListener('keydown',e=>{
 if(e.target.matches('input,select')||e.altKey||e.metaKey||e.ctrlKey)return
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   e.preventDefault();jump(index+(e.key==='ArrowLeft'?-1:1))
 }
 if(e.code==='Space'&&!e.target.matches('button')){e.preventDefault();play.click()}
})
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
tab(0)
</script></body></html>`
fs.writeFileSync('out/review.html',page)
console.log(chapters.length,'entries,',photos.length,'photos and',flights.reduce((n,f)=>f.count+n,0),'filmstrip samples.')

