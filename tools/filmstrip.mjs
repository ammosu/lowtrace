// npm run filmstrip -- --line=1 --cam=helmet --start=0 --end=165 --dist
import { args,render,sheet } from './host.mjs'

const line=Number(args.line||0),cam=args.cam||'chase'
if(!['chase','pole','helmet','belly'].includes(cam)||![0,1,2].includes(line))throw Error('Unknown line or camera')
const end=Number(args.end||[158.7,165,167.4][line])
const start=Math.round(Number(args.start||0)*2)
const quality=Number(args.quality??2),light=Number(args.light||0)
const size=(args.size||'480x270').split('x').map(Number)
if(size.length!==2||size.some(n=>!Number.isInteger(n)||n<1))throw Error('Use --size=WIDTHxHEIGHT')
const path=(args.dist?'/dist':'')+`/index.html?test=1&view=flight&autopilot=1&freeze=1&hud=0&quality=${quality}&light=${light}&cam=${cam}&line=${line}&wingmen=${args.wingmen?1:0}`
const columns=size[0]<size[1]?4:6
const width=columns===4?230:320,height=Math.round(width*size[1]/size[0])
const folder=args.preview?'.work/filmstrip':'out/filmstrip'
const suffix=quality===2?'':'_q'+quality
for(let batch=start;batch/2<=end;batch+=108) {
  const steps=[{waitFor:'window.game?.ready&&window.__frames>=16'}]
  const tiles=[]
  for(let i=batch;i<batch+108&&i/2<=end;i++){
    const src='.work/strip/'+line+'-'+cam+'-'+i+'.png'
    // Advance 60 physical ticks between frames. Start each batch directly
    // at the appropriate second, then keep the live state for the strip.
    if(i!==batch)steps.push({eval:'game.debug.advance(.5);window.taken=window.__frames+2'},{waitFor:'window.__frames>=window.taken'})
    steps.push({shot:src})
    tiles.push({src,name:(i/2).toFixed(1)+' s'})
  }
  steps.push({eval:'[game.debug.state().t,game.debug.state().phase,game.debug.state().score.passed]'})
  const r=await render({url:path+'&t='+batch/2,size,timeoutMs:150000,steps})
  const [time,phase,count]=r.steps.at(-1).result
  if(phase==='impact'||Math.abs(time-(batch+tiles.length-1)/2)>.02)throw Error('Divergence at '+time)
  console.log(`${time.toFixed(2)} s · ${phase} · ${count} features`)
  const per=columns*(columns===4?3:6)
  for(let i=0;i<tiles.length;i+=per){
    const date=String((batch+i)/2).padStart(3,'0')
    await sheet(tiles.slice(i,i+per),`${folder}/${line}_${cam}${suffix}_${date}.png`,columns,width,height)
  }
}

