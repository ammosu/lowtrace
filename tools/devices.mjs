// Exercise the browser listeners and the menu, including simultaneous
// touch contacts and a virtual standard pad on the render host.
import { args,render } from './host.mjs'

const url=(args.dist?'/dist':'')+'/index.html?test=1'
const steps=[{waitFor:'window.game?.ready'},{wait:400}]
const run=code=>steps.push({eval:code})
const check=(name,test)=>run(`(()=>{if(!(${test}))throw Error('${name}');return '${name}'})()`)
const shot=name=>steps.push({shot:'.work/device-'+name+'.png'})
const next=(n=3)=>{
  run('window.until=window.__frames+'+n+';null')
  steps.push({waitFor:'window.__frames>=window.until'})
}
const button=id=>{
  run(`pad.buttons[${id}].pressed=true;null`);next(1)
  run(`pad.buttons[${id}].pressed=false;null`);next(1)
}
run(`window.d=game.debug
window.pad={axes:[0,0],buttons:Array.from({length:17},()=>({pressed:false}))}
navigator.getGamepads=()=>[pad,null,null,null]
null`)
button(0)
button(15);button(13);button(5);button(2)
check('Route, mode, feature, escorts',"d.mode().view==='map'&&d.mode().line===1&&d.mode().mode==='time'&&d.mode().feature===0&&d.settings.wingmen")
shot('map')
button(6);check('Suit menu',"d.mode().view==='suit'")
button(1);button(7);check('Light menu',"d.mode().view==='light'")
button(1);button(3);check('Settings menu',"d.mode().view==='settings'")
button(13);button(13);button(15)
check('Controller language selector',"d.settings.lang==='zh'")
shot('options')
button(15);button(1);button(2);button(14);button(12);button(0)
check('Summit pad prompt',"d.mode().view==='ready'&&document.querySelector('.launch kbd').textContent==='A'")
shot('ready')
button(0)
check('Jump',"d.state().phase==='flight'")
run("d.seek(15);d.freeze(false);pad.axes=[.56,.36];null")
next(12)
check('Analogue bank and pull','d.state().steer>.2&&d.state().steer<.65&&d.state().pitch>.03')
run('pad.axes=[0,0];null')
button(2)
check('Pad roll','!!d.state().rotating')
button(3);check('Camera',"d.settings.cam==='helmet'")
button(9);check('Pause',"d.mode().view==='pause'")
button(9);button(8);check('Instant retry',"d.mode().view==='flight'&&d.state().t<.9")
run('navigator.getGamepads=()=>[]; d.cam("chase");d.seek(14);null')
next()
steps.push({mouseMove:[610,372]},{mouseDown:true},{mouseMove:[530,421]})
next(12)
check('Mouse drag','d.state().steer<-.37&&d.state().pitch>.1')
steps.push({mouseUp:true},{press:'KeyP'},{press:'Escape'},{press:'KeyC'})
check('Keyboard camera',"d.settings.cam==='helmet'&&d.mode().view==='flight'")
steps.push({press:'KeyR'})
check('Restart via keyboard',"d.mode().view==='flight'&&d.state().t<.92")

async function verify(size,steps,touch=false){
  const result=await render({url:url+(touch?'&touch=1':''),size,steps})
  for(const s of result.steps)if(s.result)console.log('OK',s.result)
}
await verify([1280,720],steps)
for(const [w,h] of [[390,844],[844,390]]){
  steps.length=0
  steps.push({waitFor:'window.game?.ready'},{wait:350})
  run(`window.d=game.debug;d.seek(14);d.freeze(false)
  window.tap=(name,id,kind,x=0,y=0)=>{
    const el=document.querySelector(name)
    const r=el.getBoundingClientRect()
    el.dispatchEvent(new PointerEvent('pointer'+kind,{bubbles:true,pointerType:'touch',
      pointerId:id,clientX:r.x+r.width*(.5+x),clientY:r.y+r.height*(.5+y)}))
  }
  tap('.joystick',1,'down',.24,.21)
  tap('.flare',2,'down');null`)
  next(12)
  check('Touch stick and flare '+w,'d.state().steer>.28&&d.state().pitch>.11&&d.state().flare>.3')
  shot('touch-'+w)
  run("tap('.flare',2,'up');tap('.joystick',1,'cancel');null")
  next(19)
  check('Touch cancel '+w,'Math.abs(d.state().steer)<.05&&d.state().flare<.18')
  await verify([w,h],steps,true)
}
