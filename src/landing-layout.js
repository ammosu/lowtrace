import { LAND,groundAt } from './terrain.js'

// The shafts share the segment test used by suspension cables. Soft cloth
// trails downwind in +x, leaving at least 32 m clear on either side.
export function addKit(world) {
  function pole(x,offset,height,style) {
    const d=LAND.d+offset,y=groundAt(x,d)
    world.cables.push({
      kind:'flag',style,a:[x,y,d],b:[x,y+height,d],r:style==='sock'?.079:.052
    })
  }
  for(const side of [-1,1]){
    pole(side*44,-127,4.97,'dark')
    pole(side*40,-51,4.73,'gold')
    pole(side*36,-12,4.52,'dark')
  }
  pole(34,23,7.42,'sock')
  const x=-2.38,d=.38,y=groundAt(x,d)
  world.cables.push({kind:'flag',style:'exit',a:[x,y,d],b:[x,y+1.28,d],r:.021})
}
