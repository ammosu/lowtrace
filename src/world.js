import { mix,sq,random,smooth,noise } from './math.js'
import { height,riverX,lineX,LAND } from './terrain.js'
import { makeForms,makeChalet,corridor } from './forms.js'
import { roadNetwork,roadGrid } from './tracks.js'
import { addKit } from './landing-layout.js'
import { populateHamlets } from './chalets-layout.js'
import { creekWalls } from './ravine.js'
import { riverBanks } from './banks.js'
import { addGroves } from './groves.js'
import { exitCliff } from './exit.js'
import { makeIndex } from './contact.js'
import { layOutFarms } from './farm-layout.js'
import { addHerd } from './pastures.js'

export function createWorld() {
  const world={trees:[],forms:[],cables:[],houses:[]}
  makeForms(world)
  exitCliff(world)
  settlement(world)
  populateHamlets(world)
  world.roads=roadNetwork(world.houses)
  world.roadDistance=roadGrid(world.roads)
  forest(world)
  world.clearSpans?.()
  riverBanks(world)
  creekWalls(world)
  addKit(world)
  layOutFarms(world)
  // The animals use the same rounded contact segments as cables.
  // Keep them separate from the wires drawn by the scenery batch.
  const cattle=addHerd(world)
  world.grid=makeIndex({...world,cables:world.cables.concat(cattle)})
  return world
}

function settlement(world) {
  const rng=random(7799)
  for(const [x,d,angle] of [[-82,7147,.53],[81,7203,-.32],[122,7264,-.41],[76,7470,.49],[-95,7523,.12]]){
    makeChalet(world,x,height(x,d),d,4.2,5.8,6.3,angle,rng())
  }
  for(let i=0;i<220;i++){
    const d=6360+2800*rng(),x=(rng()-.5)*2530
    if(Math.abs(x)<136&&Math.abs(d-LAND.d)<430)continue
    if(Math.abs(x-riverX(d))<46||corridor(x,d)<28)continue
    if(world.houses.some(b=>sq(b.x-x)+sq(b.d-d)<986))continue
    const y=height(x,d)
    if(Math.abs(height(x+8,d)-y)>2.8||Math.abs(height(x,d-8)-y)>3.4)continue
    if([-1,1].some(sx=>[-1,1].some(sd=>Math.abs(height(x+7*sx,d+9*sd)-y)>2.5)))continue
    makeChalet(world,x,y,d,3.6+rng()*2.6,4+rng()*3,5+rng()*4,rng()*2.9,rng())
  }
}

function forest(world) {
  const rng=random(217355)
  const spacing=new Set()
  // Tighter clumps follow the ravine. Larger irregular gaps break the treeline
  // and leave clear patches around the farms below.
  for(let k=0;k<128000;k++){
    const near=k%3===0
    const d=near?3960+rng()*2640:3890+rng()*4980
    const x=near?lineX(k%7%3,d)+(rng()-.5)*285:(rng()-.5)*3080
    const key=Math.floor(x/4.5)+4096*Math.floor(d/4.5)
    if(spacing.has(key))continue
    const meadow=smooth(5950,7020,d)
    const pattern=noise(x*.005,d*.006)+.38*noise(x*.017,d*.017)
    const odds=smooth(-.78+.79*meadow,.14+.62*meadow,pattern)
    if(rng()>odds)continue
    const y=height(x,d)
    if(y>1330||rng()>smooth(1330,1050,y))continue
    const seed=rng()
    const type=meadow>.7&&seed>.53?'oak':seed+.27*noise(x*.007,d*.007)>.57?'larch':'spruce'
    const h=(7+16*rng())*(type==='oak'?.67:1)
    const r=h*(type==='oak'?.28+.1*rng():.155+.072*rng())
    if(Math.abs(x-lineX(0,d))<r+28+7*Math.sin(d*.015))continue
    if(Math.abs(x-lineX(1,d))<r+12+4*Math.cos(d*.024))continue
    if(Math.abs(x-lineX(2,d))<r+10+3*Math.sin(d*.035))continue
    if(d>4720 && Math.abs(x-riverX(d))<r+5+19*meadow)continue
    if(Math.abs(x)<127&&Math.abs(d-LAND.d)<342)continue
    if(world.roadDistance(x,d)<r+1)continue
    if(d>6300&&world.houses.some(b=>sq(b.x-x)+sq(b.d-d)<186))continue
    if(Math.abs(height(x+3,d)-y)>4.5||Math.abs(height(x,d+3)-y)>4.5)continue
    world.trees.push({x,y,d,h,r,type,seed:rng()})
    spacing.add(key)
  }
  addGroves(world,spacing)
  // A few deliberately offset copses turn open stretches into a slalom.
  // Leave an escape side on the introductory line.
  const groups=[
    [4410,4650,4772,5130,5480,5750,6040,6320],
    [4210,4430,4530,4590,4760,5005,5230,5940,6100,6390],
    [4310,4415,4560,4630,4670,4720,4870,5140,5360,5470,5690,6270,6370,6460]
  ]
  groups.forEach((distances,i)=>{
    distances.forEach((centre,index)=>{
      const side=(index+i)%2===0?1:-1
      const type=index%3?'spruce':'larch'
      const closest=[7.4,5.2,3.6][i]
      for(let k=0;k<(i?38:53);k++){
        const d=centre+((rng()+rng())-1)*62
        const h=7+rng()*14,r=h*(.16+.044*rng())
        const offset=closest+sq(rng())*23+Math.abs(d-centre)*.19
        const x=lineX(i,d)+side*(offset+r)
        const key=Math.floor(x/4.5)+4096*Math.floor(d/4.5)
        if(spacing.has(key)||corridor(x,d)<r+closest-.01)continue
        if(i!==0&&Math.abs(x-lineX(0,d))<r+17)continue
        if(d>4900&&Math.abs(x-riverX(d))<r+4)continue
        const y=height(x,d)
        if(Math.abs(height(x+3,d)-y)>3||Math.abs(height(x,d+3)-y)>4.1)continue
        spacing.add(key)
        world.trees.push({x,y,d,r,h,type:k%4===0?'larch':type,seed:rng()})
      }
    })
  })
}
