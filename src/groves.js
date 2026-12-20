import { height, riverX, waterWidth, lineX } from './terrain.js'
import { random, noise, smooth, sq } from './math.js'

// A stand starts as one species on a spur. Its ragged edge grades into
// mixed trees in the clearing. Distances in the score are along the line.
const groves=[
  [[4360,-1,17,113],[4580,1,11,127],[4770,-1,10,87],[4950,1,14,89],
    [5200,-1,11,157],[5420,1,13,113],[5660,-1,18,99],[5820,1,10,86],[6160,-1,16,79]],
  [[4320,1,10,143],[4490,-1,7,112],[4630,1,7,113],[4810,-1,6,97],[4920,1,8,116],
    [5160,-1,11,172],[5280,1,14,124],[5890,-1,9,151],[6060,1,7,117],[6260,1,12,73]],
  [[4250,-1,9,118],[4390,1,7,130],[4540,-1,5,124],[4680,1,5,96],[4830,-1,7,68],
    [5130,1,9,159],[5260,-1,6,97],[5410,1,10,73],[5580,-1,5,91],[5670,1,8,106],
    [5790,-1,6,86],[5920,1,9,80],[6180,1,7,92],[6310,-1,8,110]]
]

export function addGroves(world,spacing){
  const random01=random(3934811)
  const trees=world.trees
  const key=(x,d)=>Math.floor(x/4.5)+4096*Math.floor(d/4.5)
  function tree(x,d,h,r,type,limit) {
    const index=key(x,d)
    if(spacing.has(index))return
    const y=height(x,d)
    if(y>1305||Math.abs(height(x+3,d)-y)>3.1||Math.abs(height(x,d+3)-y)>3.65)return
    if(Math.abs(x-riverX(d))<r+waterWidth(d)+limit)return
    spacing.add(index)
    trees.push({x,y,d,r,h,type,seed:random01()})
  }
  for(let line=0;line<groves.length;line++){
    for(const [anchor,side,edge,length] of groves[line]){
      const warmth=.17+.68*random01()
      for(let k=0;k<396;k++) {
        const t=2*random01()-1,d=anchor+t*length
        const sx=16*t*t+sq(random01())*(49+length*.28)+4*noise(43,d*.022)
        const h=6.5+18.7*random01(),r=h*(.139+.051*random01())
        const x=lineX(line,d)+side*(edge+r+sx)
        if(Math.abs(x-lineX(0,d))<r+7.6||Math.abs(x-lineX(1,d))<r+5.3||
          Math.abs(x-lineX(2,d))<r+3.7)continue
        if(world.roadDistance(x,d)<r+1)continue
        if(d>6250&&world.houses.some(b=>sq(x-b.x)+sq(d-b.d)<182))continue
        const type=random01()<warmth+.34*noise(x*.021,d*.016)?'larch':'spruce'
        tree(x,d,h,r,type,4.2)
      }
    }
  }
  // Forest on the lower slopes beyond the hayfields. Leave high, exposed
  // faces bare and put denser stands in the lee of the folds.
  for(let i=0;i<61700;i++){
    const d=5460+5250*random01()
    const x=(random01()-.5)*5660
    if(d<9110&&Math.abs(x)<1480)continue
    const grain=noise(x*.003,d*.003)
    const patch=grain+.44*noise(x*.009,d*.011)+.31*noise(x*.027,d*.031)
    if(random01()>smooth(-.56,.25,patch))continue
    const h=9+20*random01()
    const type=random01()<.13+.19*grain?'larch':'spruce'
    tree(x,d,h,h*(.14+.057*random01()),type,6)
  }
  // The valley opens towards two forested spurs. Plant in long tongues
  // separated by hay cuts rather than evenly sprinkling the valley floor.
  const spurs=[
    [-1740,7160,288,550,.72],[-1350,7920,127,489,-.74],[-1604,8315,270,652,.12],
    [-904,8425,114,369,.74],[-1290,9500,313,713,.75],[-624,9600,198,442,-.58],
    [297,9734,243,663,.43],[703,9121,185,450,-1.17],[354,8581,68,227,.72],
    [1169,8137,172,427,.13],[1519,8760,349,743,-.72],[1831,9690,236,780,.42],
    [1770,7440,247,740,-.23],[793,7975,63,224,-.97],[1880,6704,257,409,-.8]
  ]
  for(const [cx,cd,a,b,angle] of spurs){
    const sn=Math.sin(angle),cs=Math.cos(angle)
    const count=Math.ceil(Math.PI*a*b/124)
    const houses=world.houses.filter(t=>sq(t.x-cx)+sq(t.d-cd)<sq(b*1.6+24))
    const warm=random01()*.42
    for(let k=0;k<count;k++){
      const size=Math.sqrt(random01()),theta=random01()*Math.PI*2
      const u=size*Math.cos(theta),v=size*Math.sin(theta)
      const x=cx+cs*u*a-sn*v*b,d=cd+sn*u*a+cs*v*b
      const brush=noise(.012*x,.014*d)+.38*noise(.038*x,.044*d)
      if(brush<.63*size-.93||world.roadDistance(x,d)<6.5)continue
      if(houses.some(t=>sq(t.x-x)+sq(t.d-d)<209))continue
      const type=random01()<warm+brush*.23?'larch':'spruce'
      const h=11+random01()*19.5
      tree(x,d,h,h*(.171+.06*random01()),type,8)
    }
  }
}
