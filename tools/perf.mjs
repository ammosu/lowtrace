// npm run perf -- --dist --line=0   (takes a full flight in real time)
import fs from 'node:fs'
import { args,render } from './host.mjs'
const line=Number(args.line||0),quality=Number(args.quality??2)
const from=Number(args.from||0)
const light=Number(args.light||0),cam=args.cam||'chase'
const size=(args.size||'1920x1080').split('x').map(Number)
if(size.length!==2||size.some(n=>!Number.isInteger(n)||n<1))throw Error('Use --size=1920x1080')
const steps=[
  {waitFor:'window.game?.ready'},{wait:1600},
  {eval:'game.debug.startProbe('+from+')'}
]
for(let i=Number(args.duration||Math.max(2,175-from));i>0;i-=5)steps.push({wait:Math.min(i,5)*1000})
if(!args.duration)steps.push({eval:'game.debug.probeDone()'})
steps.push({eval:'({...game.debug.probe(),startup:game.debug.boot})'})
const result=await render({
  url:(args.dist?'/dist':'')+`/index.html?view=flight&line=${line}&autopilot=1&freeze=1&quality=${quality}&cam=${encodeURIComponent(cam)}&light=${light}&t=${from}&wingmen=${args.wingmen?1:0}&test=1`,
  size,timeoutMs:265000,steps
})
const report=result.steps.at(-1).result
if(!report.frames)throw Error('No frames recorded')
Object.assign(report,{line,quality,light,cam,wingmen:!!args.wingmen,from})
console.log(JSON.stringify(report,null,2))
fs.mkdirSync('out',{recursive:true})
fs.writeFileSync(`out/${args.name||'performance'}-${line}.json`,JSON.stringify(report,null,2)+'\n')
if(!args.duration&&report.finish?.phase!=='landed')process.exitCode=1
