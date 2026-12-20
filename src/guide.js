import * as T from 'three'
import { smooth } from './math.js'
import { canopyAim } from './canopy.js'
import { groundAt } from './terrain.js'
import { lines,routePoint } from './lines.js'

// Three open strokes, readable over both sunlit snow and the dark slot.
// Leave the backs transparent so the pilot never flies through a billboard.
function fabric(bracket=0) {
  const sheet=document.createElement('canvas')
  sheet.width=192
  sheet.height=bracket?192:108
  const ink=sheet.getContext('2d')
  if(bracket>0){ink.translate(192,0);ink.scale(-1,1)}
  ink.lineJoin='round'
  ink.lineCap='round'
  ink.beginPath()
  if(bracket){
    ink.moveTo(18,166)
    ink.lineTo(18,20)
    ink.lineTo(130,20)
  }else{
    ink.moveTo(19,84)
    ink.lineTo(96,28)
    ink.lineTo(173,84)
  }
  for(const [tone,weight] of [['#07192eef',bracket?40:54],['#ff8412',bracket?21:29]]){
    ink.lineWidth=weight
    ink.strokeStyle=tone
    ink.stroke()
  }
  if(!bracket){
    ink.lineWidth=5
    ink.strokeStyle='#fff4c2'
    ink.translate(0,-7)
    ink.stroke()
  }
  const stamp=new T.CanvasTexture(sheet)
  stamp.colorSpace=T.SRGBColorSpace
  return stamp
}

export function createGuide(scene) {
  const group=new T.Group()
  scene.add(group)
  const plane=new T.PlaneGeometry()
  function marker(map){
    const mark=new T.Mesh(plane,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,fog:false}))
    group.add(mark)
    return mark
  }
  const amber=fabric()
  const shapes=Array.from({length:6},()=>marker(amber))
  const corners=[marker(fabric(-1)),marker(fabric(1))]
  // The landing cue has an open centre so the target remains visible
  // through it. Project the same estimate used for the steering callout.
  const disc=document.createElement('canvas')
  disc.width=disc.height=192
  const pen=disc.getContext('2d')
  pen.lineCap='round'
  pen.beginPath()
  pen.arc(96,96,30,0,Math.PI*2)
  pen.moveTo(17,96);pen.lineTo(66,96)
  pen.moveTo(126,96);pen.lineTo(175,96)
  pen.moveTo(96,66);pen.lineTo(96,45)
  for(const [tone,weight] of [['#041728d9',16],['#fff',8]]){
    pen.lineWidth=weight
    pen.strokeStyle=tone
    pen.stroke()
  }
  const indicator=new T.Sprite(new T.SpriteMaterial({
    map:new T.CanvasTexture(disc),depthWrite:false,depthTest:false,fog:false,transparent:true
  }))
  indicator.renderOrder=38
  scene.add(indicator)
  function update(s,line,show){
    indicator.visible=false
    if(show&&s.phase==='canopy'&&s.d>6750&&s.agl>8&&s.flareTime<0){
      const aim=canopyAim(s)
      if(aim.miss<212){
        const width=1.2+aim.reach*.095
        const h=groundAt(aim.x,aim.d)
        indicator.visible=true
        indicator.position.set(aim.x,h+.08,-aim.d)
        indicator.scale.setScalar(width)
        indicator.material.opacity=.93*smooth(8,20,s.agl)*smooth(212,160,aim.miss)
      }
    }
    group.visible=!!show&&s.phase==='flight'
    if(!group.visible)return
    // At the feature, draw two short corner strokes on the actual
    // scoring boundaries. Rock and foliage still occlude them.
    const f=lines[line].features[s.score.next]
    const range=f?.d-s.d
    for(let i=0;i<2;i++){
      const edge=corners[i]
      edge.visible=range>9&&range<335
      if(!edge.visible)continue
      const side=i?1:-1
      const x=routePoint(line,f.d).x+side*f.width
      const length=4.25+range*.031
      edge.scale.setScalar(length)
      edge.position.set(x-side*length*.406,groundAt(x,f.d)+f.ceiling-length*.396,-f.d)
      edge.material.opacity=.93*smooth(9,46,range)*smooth(335,162,range)
    }
    for(let i=0;i<shapes.length;i++){
      const mark=shapes[i],d=(Math.floor(s.d/47)+1+i)*47
      const ahead=d-s.d
      mark.visible=d>=235&&d<=6950
      if(!mark.visible)continue
      const p=routePoint(line,d)
      const next=routePoint(line,d+4)
      mark.position.set(p.x,p.y,-p.d)
      mark.rotation.set(-.37,-Math.atan((next.x-p.x)/4),0,'YXZ')
      const width=2.75+.034*ahead
      mark.scale.set(width,width*.5625,1)
      mark.material.opacity=.84*smooth(23,64,ahead)*smooth(255,125,ahead)
    }
  }
  return {update}
}
