import * as T from 'three'
import {random,clamp,noise} from './math.js'

// Round off the corners where the cutter has to swing around. The same
// ground plan positions both the hay rolls and their rows of cut straw.
function mow(c,{pts,x,d,angle,pitch,pad,seed,crop,strength,hay},rng) {
  const tint=(r,g=0,b=strength,a=1)=>'rgba('+Math.round(clamp(r,0,255))+','+g+','+Math.round(b)+','+a+')'
  const plot=new Path2D()
  const last=pts.at(-1)
  plot.moveTo((last[0]+pts[0][0])/2,(last[1]+pts[0][1])/2)
  let min=0,max=0,len=0
  const cos=Math.cos(angle),sin=Math.sin(angle)
  for(let i=0;i<pts.length;i++) {
    const [u,v]=pts[i],[a,b]=pts[(i+1)%pts.length]
    plot.quadraticCurveTo(u,v,(u+a)/2,(v+b)/2)
    const across=(u-x)*cos+(v-d)*sin
    min=Math.min(min,across)
    max=Math.max(max,across)
    len=Math.max(len,Math.abs((v-d)*cos-(u-x)*sin))
  }
  c.save()
  c.clip(plot)
  c.save()
  c.translate(x,d)
  c.rotate(angle)
  len+=20
  c.fillStyle=tint(crop)
  c.fillRect(min-5,-len,max-min+10,2*len)
  // Each return pass lays the blades the other way. Smaller variations
  // follow the same gentle bends, including the wheel marks.
  const bend=pad?4.2:4+seed*7
  function swath(k,width,color) {
    c.beginPath()
    c.moveTo(k,-len)
    c.bezierCurveTo(k+bend,-len*.49,k-bend*1.6,len*.38,k+bend*.8,len)
    c.lineWidth=width
    c.strokeStyle=color
    c.stroke()
  }
  const contrast=pad?13:hay?16:5+12*seed
  const interval=2+Math.floor(rng()*4)
  for(let i=Math.floor(min/pitch)-1;i<=Math.ceil(max/pitch)+1;i++) {
    const k=i*pitch+(rng()-.5)*.72
    const r=crop+(i%2?1:-1)*(contrast+13*(rng()-.5))
    swath(k,pitch+.32,tint(r))
    swath(k+pitch*.38,.75,tint(r+(hay?72:32),0,strength,.61))
    if(hay)swath(k+pitch*.23,.53,tint(r-83,0,strength,.58))
    if(i%interval===0&&!pad)for(const offset of [-.86,.86])
      swath(k+offset,.52,tint(hay?r-112:r+91,hay?0:71,strength,.66))
  }
  c.restore()
  const margin=pad?2:1.7+3*rng()
  for(const [width,tone] of [
    [margin+17,tint(crop+3,0,strength,.57)],
    [margin+11,tint(crop+29,0,strength,.46)],
    [margin+4,tint(crop-18,0,strength,.66)],
    [margin,tint(5,0,202,.7)]]) {
    c.strokeStyle=tone
    c.lineWidth=width
    c.stroke(plot)
  }
  c.restore()
}

function margins(c,world) {
  // The cutter turns before the house wall. Leave irregular patches
  // of longer grass and a scuffed apron round each foundation.
  for(const h of world.houses) {
    c.save()
    c.translate(h.x,h.d)
    c.rotate(-h.angle)
    for(const [margin,tint] of [[8,'rgba(24,0,194,.3)'],[4,'rgba(8,0,230,.61)'],[1.9,'rgba(55,98,142,.75)']]) {
      c.fillStyle=tint
      const w=h.w+margin,l=h.l+margin
      c.beginPath()
      c.roundRect(-w,-l,w*2,l*2,margin*.81)
      c.fill()
    }
    c.restore()
  }
  // A few thin places and damp streaks spread across the plot lines.
  const mask=document.createElement('canvas')
  mask.width=mask.height=352
  const ctx=mask.getContext('2d'),pixels=ctx.createImageData(352,352)
  for(let j=0,k=0;j<352;j++)for(let i=0;i<352;i++,k+=4) {
    const n=noise(i*.324,j*.255)+.5*noise(i*.67,j*.81)
    pixels.data[k]=n>0?165:0
    pixels.data[k+2]=n>0?206:238
    pixels.data[k+3]=Math.abs(n)*45
  }
  ctx.putImageData(pixels,0,0)
  c.drawImage(mask,-1536,6250,3072,3072)
  // Two flattened wheel tracks from the lane around the wind sock.
  for(const side of [-.84,.84]) {
    c.beginPath()
    c.moveTo(74,7320+side)
    c.bezierCurveTo(54,7321+side,31+side,7364,59+side,7410)
    c.quadraticCurveTo(86+side,7440,87+side,7467)
    c.lineWidth=.81
    c.strokeStyle='rgba(131,116,207,.68)'
    c.stroke()
  }
}

function cartTracks(c,roads) {
  const paths=roads.map(({pts,width})=>{
    const lane=new Path2D(),route=[]
    for(let i=0;i<pts.length;i++) {
      const [x,d]=pts[i],[a,b]=pts[i-1]||pts[i],[u,v]=pts[i+1]||pts[i]
      const len=Math.hypot(u-a,v-b)||1
      route.push([x,d,(v-b)/len,(a-u)/len])
      lane.lineTo(x,d)
    }
    return {width,lane,route}
  })
  for(const [edge,tint] of [[4.3,'rgba(9,0,217,.57)'],[1.4,'rgb(67,52,91)'],[0,'rgb(72,169,32)'],
    [-.72,'rgb(44,126,155)']]) {
    c.strokeStyle=tint
    for(const {lane,width} of paths) {
      c.lineWidth=width+edge
      c.stroke(lane)
    }
  }
  for(const {lane,width} of paths) {
    c.strokeStyle=width<3?'rgba(29,55,180,.68)':'rgba(52,91,85,.52)'
    c.lineWidth=.8
    c.stroke(lane)
  }
  // The alpha channel falls from 1 to .2 across each lane, retaining the
  // signed lateral offset after linear filtering. Resolve the finer wheel
  // grooves per pixel on the ground. At junctions the ruts peter out.
  c.save()
  c.globalCompositeOperation='destination-out'
  const layers=12
  for(let k=0;k<layers;k++) {
    const offset=4*(k+.5)/layers
    c.beginPath()
    for(const {route} of paths) {
      let first=true
      for(const [x,d,nx,nd] of route) {
        if(first)c.moveTo(x+nx*offset,d+nd*offset)
        else c.lineTo(x+nx*offset,d+nd*offset)
        first=false
      }
    }
    c.lineWidth=8-offset*2
    c.strokeStyle='rgba(0,0,0,'+.8/(layers-.8*k)+')'
    c.stroke()
  }
  c.restore()
}

// Red selects the crop, green controls worn gravel and blue sets how
// much of the natural meadow shows through. Coordinates are in metres.
export function fieldMap(world) {
  const canvas=document.createElement('canvas')
  const size=2048,scale=size/3072
  canvas.width=canvas.height=size
  const c=canvas.getContext('2d')
  const rng=random(7685)
  c.fillStyle='#000'
  c.fillRect(0,0,size,size)
  c.scale(scale,scale)
  c.translate(1536,-6250)
  c.lineCap=c.lineJoin='round'
  for(const field of world.farm?.fields||[])mow(c,field,rng)
  margins(c,world)
  // Untended green tufts gather at the base of the rails. At a distance
  // they read as boundaries between the paddocks and the roads.
  for(const run of world.farm?.fences||[]) {
    c.beginPath()
    for(const [x,,d] of run)c.lineTo(x,d)
    c.lineWidth=1.82
    c.strokeStyle='rgba(0,0,239,.81)'
    c.stroke()
  }
  cartTracks(c,world.roads)
  const map=new T.CanvasTexture(canvas)
  map.flipY=false
  map.anisotropy=4
  return map
}
