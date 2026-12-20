import { height,riverX,waterWidth,LAND } from './terrain.js'
import { random,noise,sq } from './math.js'
import { roadGrid } from './tracks.js'
import { millBridge } from './spans.js'

export function riverBanks(world){
  const rng=random(51817)
  const d0=7642,x0=riverX(d0),skew=.24
  const start=i=>[x0+i,d0-skew*i]
  const lanes=[
    {width:4.8,pts:[[-470,7664],[-444,7658],start(-42),start(-31)]},
    {width:4.8,pts:[start(31),start(48),[-314,7627]]}
  ]
  world.roads.push(...lanes)
  world.roadDistance=roadGrid(world.roads)
  millBridge(world,x0,d0,skew)
  const nearLane=roadGrid(lanes)
  const deck=(x,d,r)=>Math.abs(d-d0+(x-x0)*skew)<r+4.1&&Math.abs(x-x0)<r+34
  world.trees=world.trees.filter(t=>t.d<7600||t.d>7700||t.x<-490||t.x>-290||
    !deck(t.x,t.d,t.r)&&nearLane(t.x,t.d)>t.r+.5)

  const cells=new Set()
  const key=(x,d)=>Math.floor(x/4.1)+Math.floor(d/4.1)*2048
  for(const t of world.trees)if(t.d>6930)cells.add(key(t.x,t.d))
  function plant(x,d,h,type='oak'){
    const k=key(x,d)
    if(cells.has(k)||Math.abs(x)<147&&Math.abs(d-LAND.d)<462)return
    const r=h*(type==='oak'?.29+.105*rng():.17+.055*rng())
    if(world.roadDistance(x,d)<r+.5||deck(x,d,r))return
    if(Math.abs(x-riverX(d))<waterWidth(d)+r+2)return
    if(world.houses.some(b=>sq(x-b.x)+sq(d-b.d)<sq(10.5+r)))return
    const y=height(x,d)
    if(Math.abs(height(x+2,d)-y)>2.1||Math.abs(height(x,d+2)-y)>2.1)return
    cells.add(k)
    world.trees.push({x,y,d,h,r,type,seed:rng()})
  }

  // Clumps along the eroded outer bends, low scrub by the water and
  // taller crowns in the wider band of deeper soil on the upper banks.
  for(const side of [-1,1]){
    for(let d=7040;d<9190;d+=1.85){
      const growth=noise(d*.017,26+side)+.36*noise(d*.048,11+side)
      if(growth<-.43||rng()>.69+.34*growth)continue
      const breadth=16+growth*15
      const h=5+rng()*8
      const x=riverX(d)+side*(waterWidth(d)+5.3+rng()*breadth)
      plant(x,d,h,rng()<.11?'spruce':'oak')
      if(rng()<.34)plant(x+side*(7+rng()*6),d+3,8+8*rng(),rng()<.4?'larch':'oak')
    }
  }

  // Short lines of windbreaks and isolated shade trees near the outbuildings.
  for(const h of world.houses){
    if(h.d<7070)continue
    const angle=h.angle+Math.PI*Math.floor(rng()*2)
    const dx=Math.cos(angle),dd=-Math.sin(angle),size=5+rng()*5
    const count=1+Math.floor(rng()*5)
    for(let j=0;j<count;j++){
      const along=(j-count/2)*7,across=15+rng()*3
      plant(h.x+across*dx-along*dd,h.d+across*dd+along*dx,size+4*rng(),rng()<.14?'spruce':'oak')
    }
  }
  // Windswept deciduous stands break up the straight edges of the pastures.
  for(const [x,d,w,h] of [[-499,7350,112,56],[546,7290,79,98],[-175,7790,70,123],
    [206,7770,115,57],[612,8050,97,166],[-564,7950,161,77],[-5,8310,161,65],
    [320,8390,49,88],[720,8500,82,180],[-691,8320,140,158]]){
    const warm=rng()
    for(let j=0;j<w*h/44;j++){
      const a=2*rng()-1,b=2*rng()-1
      if(a*a+b*b+.49*noise(x*.024+a*3,d*.028+b*3)>.76)continue
      const size=6+10*rng()+2*warm
      plant(x+a*w,d+b*h,size,rng()<.67?'oak':rng()<warm?'larch':'spruce')
    }
  }
}

