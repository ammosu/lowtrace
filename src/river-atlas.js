import * as T from 'three'
import { X0,D0,CELL,WIDTH,ROWS } from './relief.js'
import { height,riverX,waterWidth,waterLevel } from './terrain.js'
import { clamp,smooth,TAU } from './math.js'

// A low-resolution survey of the bed, a skyline and a field of wakes. All
// three are fixed to the land so foam and ripples can travel through them.
function sheet(bytes,width,rows,format=T.RedFormat) {
  const tex=new T.DataTexture(bytes,width,rows,format)
  tex.minFilter=tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}

function depthSurvey(){
  const width=17,rows=2496
  const pixels=new Uint8Array(width*rows)
  for(let j=0;j<rows;j++){
    const d=4640+2*j,y=waterLevel(d),r=waterWidth(d)+.33,x=riverX(d)
    // Eight intervals suffice across the narrower reaches of the creek.
    const stride=r<3.5?2:1
    for(let i=0;i<width;i+=stride){
      const a=x+r*(2*i/(width-1)-1)
      const k=i+j*width
      pixels[k]=255*clamp((y-height(a,d))*.25)
      if(stride===2&&i)pixels[k-1]=(pixels[k]+pixels[k-2])*.5
    }
  }
  return sheet(pixels,width,rows)
}

// Measure the elevation angle of the banks and the distant mountains in
// every direction from the stream. Use the same relief as the sun shadows.
function horizons(relief) {
  const width=64,rows=256
  const data=new Uint8Array(width*rows*4)
  const bearings=Array.from({length:width},(_,i)=>{
    const angle=(i+.5)*TAU/width
    return [Math.sin(angle)/CELL,Math.cos(angle)/CELL]
  })
  for(let j=0;j<rows;j++){
    const d=4640+j*20,x=riverX(d),y=waterLevel(d)
    const u=(x-X0)/CELL,v=(d-D0)/CELL
    for(let i=0;i<width;i++){
      const [dx,dd]=bearings[i]
      let highest=-.57735,near=-.57735,altitude=y,distance=0
      for(let r=14;r<3300;r*=1.196){
        const col=Math.round(u+r*dx),row=Math.round(v+r*dd)
        if(col<0||row<0||col>=WIDTH||row>=ROWS)break
        const z=relief[col+row*WIDTH],dh=z-y
        const slope=dh/r
        if(slope>highest){highest=slope;altitude=z;distance=r}
        if(r<168)near=highest
      }
      const k=4*(i+j*width)
      data[k]=127.5*(1+near/Math.sqrt(1+near*near))
      data[k+1]=127.5*(1+highest/Math.sqrt(1+highest*highest))
      data[k+2]=255*clamp(altitude/2600)
      data[k+3]=255*clamp(distance/3000)
    }
  }
  const map=sheet(data,width,rows,T.RGBAFormat)
  map.wrapS=T.RepeatWrapping
  return map
}

// Draw the bow wave and two diverging trails from each partially submerged
// boulder. Distances across the channel are normalized so the trailing arms
// follow the bends and squeeze together in narrow reaches.
function boulderWake(forms) {
  const w=64,h=4096,origin=4780
  const data=new Uint8Array(w*h)
  for(const o of forms){
    if(o.kind!=='rock'||o.d1<origin||o.d0>origin+h*.5)continue
    const d=(o.d0+o.d1)*.5,y=waterLevel(d)
    const r=(o.x1-o.x0)*.5
    const offset=(o.x1+o.x0)*.5-riverX(d)
    const channel=.33+waterWidth(d)
    if(o.y0>y+r*.48||o.y1<y-.21||Math.abs(offset)>channel+r+.36)continue
    const size=Math.min(1.5,r)
    const centre=offset/channel
    const length=3.6+5*size
    const opacity=smooth(-.21,.29,o.y1-y)*smooth(channel+r+.36,channel,Math.abs(offset))
    const start=Math.max(0,Math.floor(2*(d-origin-size)))
    const end=Math.min(h,Math.ceil(2*(d-origin+length)))
    for(let j=start;j<end;j++){
      const span=j*.5+origin-d
      const v=Math.max(0,span/length)
      const half=waterWidth(j*.5+origin)+.33
      const radius=size*.69+Math.max(0,span)*.193
      const spread=.255+size*.46+v*.41
      const reach=Math.max(radius+spread,size+.38)/half
      const lo=Math.max(0,Math.floor((1+centre-reach)*.5*(w-1)))
      const hi=Math.min(w-1,Math.ceil((1+centre+reach)*.5*(w-1)))
      for(let i=lo;i<=hi;i++){
        const dx=Math.abs((2*i/(w-1)-1-centre)*half)
        const tail=smooth(spread,0,Math.abs(dx-radius))
        const head=span>size+.38?0:smooth(size+.38,0,Math.sqrt(dx*dx+span*span))
        const mist=Math.max(head,tail*(1-v)*smooth(-size,.06,span))
        data[i+j*w]=Math.max(data[i+j*w],255*opacity*mist)
      }
    }
  }
  return sheet(data,w,h)
}

export function riverAtlas(relief,forms){
  return {
    bedDepth:{value:depthSurvey()},
    skyline:{value:horizons(relief)},
    wakes:{value:boulderWake(forms)}
  }
}
