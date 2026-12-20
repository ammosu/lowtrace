import * as T from 'three'
import { smooth } from './math.js'
import { fixedCamera } from './tripod.js'
import { frameCamera } from './camera.js'
import { createDrift } from './drift.js'
import { companions } from './companions.js'
import { createGuide } from './guide.js'
import { createPilot } from './pilot.js'
import { createScenery } from './scenery.js'
import { createHerd } from './herd.js'
import { createLandscape } from './landscape.js'
import { createForest } from './forest.js'
import { createProbe } from './probe.js'
import { createLens } from './lens.js'
import { createGeology } from './geology.js'
import { createIllumination } from './illumination.js'
import { createSky,skies } from './atmosphere.js'
import { createWater } from './water.js'
import { createUndergrowth } from './undergrowth.js'

export function createView(world,settings,mark=()=>{},prepared) {
  const renderer=new T.WebGLRenderer({antialias:false,alpha:false,powerPreference:'high-performance'})
  const canvas=renderer.domElement
  canvas.id='mountain'
  document.body.prepend(canvas)
  const scene=new T.Scene()
  const tripod=fixedCamera(world)
  const camera=new T.PerspectiveCamera(76,1,.04,34000)
  const sun=new T.DirectionalLight()
  const ambient=new T.HemisphereLight()
  scene.add(camera,sun,sun.target,ambient)
  const lens=createLens(renderer)
  const probe=createProbe(renderer)
  const guide=createGuide(scene)
  const sky=createSky(scene,sun,ambient)
  mark('beforeRidge')
  const ridge=createIllumination(world,renderer,prepared?.maps)
  mark('beforeGeology')
  const geology=createGeology(ridge,world,prepared?.tiles)
  mark('beforeCompany')
  const company=companions(scene,ridge)
  const drift=createDrift(scene,ridge,world.trees)
  mark('beforeForest')
  const forest=createForest(scene,world.trees,ridge)
  mark('beforeWater')
  const water=createWater(scene,ridge,geology,world.forms)
  const undergrowth=createUndergrowth(scene,ridge,(x,d)=>world.roadDistance(x,d)>0?1:0)
  mark('beforeVillage')
  const village=createScenery(scene,world,ridge,geology)
  const herd=createHerd(scene,world,ridge)
  mark('scenery')
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-78,right:78,top:78,bottom:-78,near:1,far:575})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias=-.000042
  sun.shadow.normalBias=.043
  const sunlight=sky.direction
  let pilot,landscape
  let light=-1,quality=-1,suit=-1

  function resize(){
    // Phones hold the screen close: give touch devices more pixels on Light.
    const touch=matchMedia('(pointer:coarse)').matches
    const density=Math.min(touch?2:1.5,devicePixelRatio)
    const limit=(touch?[1470,1800,2460]:[970,1470,2460])[quality]||1920
    const ratio=Math.min(density,limit/Math.max(innerWidth,innerHeight))
    renderer.setPixelRatio(ratio)
    renderer.setSize(innerWidth,innerHeight)
    lens.resize(quality)
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
  }

  function applySettings(look=settings){
    const refresh=light!==look.light||quality!==settings.quality
    if(light!==look.light) {
      sky.set(light=look.light)
      ridge.set(sunlight,light)
    }
    if(refresh)ridge.cast.set(sunlight,settings.quality)
    if(suit!==look.suit) {
      pilot?.dispose()
      pilot=createPilot({ridge,suit:suit=look.suit})
      scene.add(pilot.root)
    }
    if(quality!==settings.quality) {
      quality=settings.quality
      landscape?.dispose()
      landscape=createLandscape(scene,quality,geology,ridge.sample)
      if(sun.shadow.map) {
        sun.shadow.map.dispose()
        sun.shadow.map=null
      }
      sun.shadow.mapSize.setScalar([768,1280,2048][quality])
      resize()
    }
  }
  applySettings()
  addEventListener('resize',resize)
  function draw(s,cam,showGuide=false,shot,team,ghost,look=settings) {
    applySettings(look)
    // Keep the three individual slider positions when steady view is off.
    if(look.steady)look={...look,distortion:0,shake:0,cameraRoll:0}
    ridge.uniforms.squall.value.y=s.t+(s.rest||0)
    probe.begin()
    // Preserve the physical bank change on contact. Let the visible rig and
    // helmet take a fraction of a second to follow the sudden impulse.
    if(s.brushBank&&s.t-s.lastBrush<.15)s={...s,bank:s.bank+s.brushBank*smooth(.15,0,s.t-s.lastBrush)}
    frameCamera(camera,pilot,s,cam,look,tripod,shot)
    company.update(s,camera,team,ghost)
    guide.update(s,s.score?.line,showGuide)
    sun.target.position.copy(pilot.root.position)
    sun.position.copy(sun.target.position).addScaledVector(sunlight,272)
    landscape.update(s.x,s.d)
    if(!window.__frames)mark('terrain')
    village.update(s,quality,light,camera.position,camera,canvas.height)
    herd.update(s,quality,light,camera.position)
    water.update(s)
    forest.update(s,quality,light,camera.position,camera)
    undergrowth.update(s,quality,light)
    drift.update(s,quality,light,camera)
    if(!window.__frames)mark('plants')
    lens.render(scene,camera,s,look,sunlight,cam)
    probe.end(s,lens.stats())
  }
  function daylight(sun,beam=skies[0].power){
    Object.assign(skies[0],{sun,power:beam})
    light=-1
  }
  return {draw,canvas,scene,camera,probe,renderer,ridge,daylight,stats:lens.stats}
}
