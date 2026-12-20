// npm run contact -- --dist
import { args,render,sheet } from './host.mjs'

const views=[
  ['exit',0,0],['inflation',0,3.2,'pole'],['snow',0,14],['glacier',0,34,'helmet'],
  ['seracs',1,31.1],['vault',2,46.57,'helmet'],['stone-eye',2,65.66],['scree',1,77.92],
  ['goldleaf',0,93.2],['creek',1,109.5,'helmet'],['bridge',1,122.3],['hay',0,121.5,'belly'],
  ['river',0,131.2],['deployment',0,132.22,'pole'],['canopy',0,142],['flare',0,157.94],
  ['dawn',0,29,'chase',1],['storm',1,18,'pole',2],['evening',0,104,'helmet',3],['winter',2,101,'chase',4]
]
const steps=[{waitFor:'window.game?.ready'}],tiles=[]
for(let [name,line,t,cam='chase',light=0] of views){
  const src='out/shots/'+name+'.png'
  steps.push({eval:`game.debug.line(${line}); game.debug.cam('${cam}'); game.debug.light(${light}); game.debug.seek(${t})`},
    {wait:130},{shot:src})
  tiles.push({src,name})
}
await render({url:(args.dist?'/dist':'')+'/index.html?test=1&view=flight&freeze=1&hud=0&quality=2',size:[1280,720],steps})
await sheet(tiles,'out/shots/contact.png')


// Keep the live screens separate so the clean set stays useful for art
// comparison. The results and log in this isolated profile are previews.
const panels=[
  ['title',"d.view('title')"],['planner',"d.view('map')"],
  ['approach',"d.action('feature',1);d.action('feature',1);d.action('feature',1)"],
  ['kit',"d.action('suit')"],['weather',"d.action('back');d.action('light');d.action('inspect',3)"],
  ['options',"d.view('settings')"],['ready',"d.view('ready')"],
  ['air',"d.line(2);d.seek(45.1)"],['field',"d.line(0);d.view('canopy',152.5)"],
  ['score',"d.view('results')"],['passes',"d.action('details')"],
  ['replay',"d.view('replay',109)"]
]
const ui=[{waitFor:'window.game?.ready&&window.__frames>=6'},{eval:'window.d=game.debug;0'}]
const grid=[]
for(const [name,show] of panels){
  const src='out/shots/'+name+'.png'
  ui.push({eval:show+';0'},{wait:210},{shot:src})
  grid.push({src,name})
}
await render({url:(args.dist?'/dist':'')+'/index.html?test=1&view=title&freeze=1&quality=2',size:[1280,720],steps:ui})
await sheet(grid,'out/shots/interface.png',3,528,297,23)

