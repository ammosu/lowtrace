import { manualPitch } from './assist.js'
import { clamp } from './math.js'

const keys={
  Space:'primary',Enter:'primary',Escape:'back',KeyP:'pause',KeyR:'retry',
  KeyE:'deploy',KeyB:'backfly',KeyQ:'roll',KeyC:'camera',KeyG:'guide',
  KeyH:'highlights',KeyL:'log',KeyF:'featureRetry', KeyV:'replay',KeyM:'mute',KeyU:'auto',KeyK:'skip'
}
const curve=v=>v*(.69+.31*Math.abs(v))
const axis=v=>curve(Math.sign(v)*clamp((Math.abs(v)-.11)/.89))
const arrows=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
export function createControls(ctx,screen,canvas,audio,action) {
  const held=new Set(),pitchKey={sign:0}
  const stick={id:null,steer:0,pitch:0,x:0,y:0}
  let flare=null,gamepad=null,buttons=[],padActive=false,padAvailable=true,direction=-1,repeatAt=0
  const playing=()=>ctx.view==='flight'||ctx.view==='ready'
  const touch=()=>ctx.settings.touch||matchMedia('(pointer:coarse)').matches
  function clear(){
    held.clear()
    pitchKey.sign=0
    flare=null
    stick.id=null
    stick.steer=stick.pitch=0
    screen.querySelector('.knob')?.style.removeProperty('transform')
  }
  function adjust(el,delta){
    if(el.matches('select')){
      el.selectedIndex=(el.selectedIndex+el.length+delta)%el.length
    }else if(el.type==='range'){
      if(el.dataset.setting==='scrub'){action('scrub',delta*4);return}
      el.valueAsNumber+=delta*(el.dataset.setting==='sensitivity'?.1:.05)
    }else if(el.type==='checkbox'){
      el.checked=!el.checked
    }else return
    const key=el.dataset.setting
    el.dispatchEvent(new Event('input',{bubbles:true}))
    if(!el.isConnected)screen.querySelector('[data-setting="'+key+'"]')?.focus()
  }
  function navigate(code,pad=false) {
    const controls=[...screen.querySelectorAll('button:not(:disabled),input:not(:disabled),select')].filter(el=>el.offsetHeight)
    let index=controls.indexOf(document.activeElement)
    if(ctx.view==='map'&&(code==='ArrowLeft'||code==='ArrowRight')){
      const modes=['score','time','cup','free']
      action('mode',modes[(modes.indexOf(ctx.mode)+(code==='ArrowLeft'?3:1))%4])
    }else if(ctx.view==='map'){
      action('line',(ctx.line+(code==='ArrowUp'?2:1))%3)
    }else{
      const delta=code==='ArrowUp'||code==='ArrowLeft'?-1:1
      if(pad&&index>=0&&controls[index].matches('input,select')&&(code==='ArrowLeft'||code==='ArrowRight')){
        adjust(controls[index],delta)
        return
      }
      if(index<0)index=delta>0?-1:0
      controls[(index+delta+controls.length)%controls.length]?.focus()
    }
  }
  function activate(pad=false) {
    const target=document.activeElement
    if(pad&&screen.contains(target)&&target?.matches('input,select')){
      if(target.dataset.setting==='scrub')action('play')
      else adjust(target,1)
    }
    else if(target?.matches('button')&&screen.contains(target)&&!playing())target.click()
    else if(!playing()&&screen.querySelector('[data-default]'))screen.querySelector('[data-default]').click()
    else action('primary')
  }
  addEventListener('keydown',event=>{
    audio.unlock()
    padActive=false
    const code=event.code
    if(event.altKey||event.ctrlKey||event.metaKey)return
    if(ctx.view==='replay'&&code==='KeyH'){if(!event.repeat)action('highlights');return}
    if(ctx.view==='replay'&&!event.target.matches?.('select')&&(code==='ArrowLeft'||code==='ArrowRight')){
      event.preventDefault()
      action('scrub',code==='ArrowLeft'?-4:4)
      return
    }
    if(event.target.matches?.('input,select')&&code!=='Escape')return
    if(ctx.view==='map'&&['BracketLeft','BracketRight'].includes(code)){
      event.preventDefault()
      action('feature',code==='BracketLeft'?-1:1)
      return
    }
    if(code.startsWith('Arrow')&&!playing()){
      event.preventDefault()
      navigate(code)
      return
    }
    if(keys[code]||code.startsWith('Arrow'))event.preventDefault()
    if(event.repeat)return
    held.add(code)
    if(keys[code]==='primary')activate()
    else if(keys[code])action(keys[code])
  })
  addEventListener('keyup',event=>held.delete(event.code))
  addEventListener('pointerdown',()=>{padActive=false;audio.unlock()},{capture:true})
  function updateStick(e){
    if(e.pointerId!==stick.id)return
    const r=stick.radius
    const x=(e.clientX-stick.x)/r,y=(e.clientY-stick.y)/r
    stick.steer=curve(clamp(x,-1,1))
    stick.pitch=curve(clamp(y,-1,1))
    const knob=screen.querySelector('.knob')
    const scale=Math.max(1,Math.hypot(x,y))
    if(knob)knob.style.transform=`translate(${x*r/scale}px,${y*r/scale}px)`
  }
  addEventListener('pointerdown',e=>{
    if(!playing())return
    if(e.target.closest('[data-hold]')){
      e.preventDefault()
      flare=e.pointerId
      return
    }
    if(e.target.closest('button')||stick.id!==null)return
    const pad=e.target.closest('.joystick')
    if(!pad&&e.pointerType==='mouse'&&!ctx.settings.mouse)return
    if(!pad&&e.target!==canvas)return
    e.preventDefault()
    if(e.isTrusted)e.target.setPointerCapture?.(e.pointerId)
    const rect=pad?.getBoundingClientRect()
    Object.assign(stick,{id:e.pointerId,x:rect?rect.x+rect.width/2:e.clientX,y:rect?rect.y+rect.height/2:e.clientY,
      radius:rect?rect.width*.38:Math.min(123,innerHeight*.16)})
    updateStick(e)
  })
  addEventListener('pointermove',updateStick)
  function lift(e){
    if(e.pointerId===flare)flare=null
    if(e.pointerId===stick.id){
      stick.id=null;stick.pitch=stick.steer=0
      screen.querySelector('.knob')?.style.removeProperty('transform')
    }
  }
  addEventListener('pointerup',lift)
  addEventListener('pointercancel',lift)
  addEventListener('blur',()=>{
    clear()
    if(ctx.view==='flight'&&!ctx.auto)action('pause')
  })
  function poll(){
    if(!padAvailable)return
    try {gamepad=navigator.getGamepads?.()?.find(Boolean)||null}
    catch {padAvailable=false;gamepad=null}
    if(!gamepad){buttons=[];padActive=false;direction=-1;return}
    const prev=buttons
    buttons=gamepad.buttons.map(b=>b.pressed)
    const just=i=>buttons[i]&&!prev[i]
    const x=gamepad.axes[0]||0,y=gamepad.axes[1]||0
    if(buttons.some((_,i)=>just(i))||Math.max(Math.abs(x),Math.abs(y))>.27){
      if(!padActive)audio.unlock()
      padActive=true
    }
    const now=performance.now()
    let dir=arrows.findIndex((_,i)=>buttons[i+12])
    if(dir===-1&&Math.max(Math.abs(x),Math.abs(y))>.59)dir=Math.abs(x)>Math.abs(y)?(x<0?2:3):(y<0?0:1)
    const move=dir!==-1&&(dir!==direction||now>repeatAt)
    if(move)repeatAt=now+(dir===direction?143:394)
    direction=dir
    if(just(9)){action(playing()?'pause':'back');return}
    if(just(0)){activate(true);return}
    if(!playing()){
      if(just(1)){action('back');return}
      if(ctx.view==='map'){
        if(just(11))action('log')
        if(just(2))action('wingmen')
        if(just(3))action('settings')
        if(just(4)||just(5))action('feature',just(4)?-1:1)
        if(just(6)||just(7))action(just(6)?'suit':'light')
      }else if(ctx.view==='replay'){
        if(just(11))action('highlights')
        if(just(2))action('rate')
        if(just(3))action('camera')
        if(just(4)||just(5))action('scrub',just(4)?-4:4)
      }else if(ctx.view==='results'||ctx.view==='impact'){
        if(just(11))action('details')
        if(just(3))action('replay')
        if(just(2))action('featureRetry')
        if(just(8))action('retry')
      }
      if(move)navigate(arrows[dir],true)
      return
    }
    if(just(2))action('roll')
    if(just(3))action('camera')
    if(just(4))action('backfly')
    if(just(5))action('guide')
    if(just(8))action('retry')
    if(just(12))action('skip')
    if(just(13))action('featureRetry')
  }
  const down=(a,b)=>+(held.has(a)||held.has(b))
  function sample(){
    const o=ctx.settings
    const steer=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')||stick.steer||axis(gamepad?.axes[0]||0)
    const sign=o.invert?-1:1
    const key=sign*(down('KeyS','ArrowDown')-down('KeyW','ArrowUp'))
    const demand=!o.assist&&!ctx.lesson&&ctx.s.phase==='flight'?manualPitch(pitchKey,key,ctx.s.t):key
    const pitch=demand||sign*(stick.pitch||axis(gamepad?.axes[1]||0))
    return {steer:clamp(steer*o.sensitivity,-1,1),pitch:clamp(pitch*o.sensitivity,-1,1),
      flare:!!(down('ShiftLeft','ShiftRight')||flare!==null||buttons[1])}
  }
  return {clear,poll,sample,touch,pad:()=>padActive}
}
