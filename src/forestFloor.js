import * as T from 'three'
import { groundAt, height, riverX, waterWidth } from './terrain.js'
import { clamp, hash, noise, random, smooth } from './math.js'

// A small, static estimate of crown cover. Unlike the projected shadows
// it stays put throughout the day, so a plant isn't tied to the sun angle.
const canopy = new WeakMap()
const w = 960, h = 1620, start = 3200, scale = .25

export function canopyCover(scene, trees) {
  const map = new Uint8Array(w*h)
  const tint = new Uint8Array(w*h)
  for (const t of trees) {
    const x = t.x*scale+w*.5, d = (t.d-start)*scale
    const r = Math.max(1.51,t.r*scale*2.8)
    const hue = t.type==='spruce' ? 0 : t.type==='larch' ? 170 : 255
    const lo = Math.max(0,Math.ceil(x-r)), hi = Math.min(w-1,Math.floor(x+r))
    for (let j=Math.max(0,Math.ceil(d-r));j<=Math.min(h-1,d+r);++j) {
      for (let i=lo;i<=hi;++i) {
        const weight = 1-((i-x)**2+(j-d)**2)/(r*r)
        const k=i+j*w
        if (255*weight > map[k]) {
          map[k]=255*weight
          tint[k]=hue
        }
      }
    }
  }
  canopy.set(scene,{map,tint})
}

export function woodland(scene) {
  const floor = canopy.get(scene)
  if (!floor) return () => 0
  return (x,d,leaf=false) => {
    const map=leaf ? floor.tint : floor.map
    const u=x*scale+w*.5,v=(d-start)*scale
    const i=Math.floor(u),j=Math.floor(v)
    if (i<0 || i>=w-1 || j<0 || j>=h-1) return 0
    const k=j*w+i, f=u-i, g=v-j
    return ((1-g)*(map[k]*(1-f)+map[k+1]*f)+g*(map[k+w]*(1-f)+map[k+w+1]*f))/255
  }
}

// Thin, broken hay stems for the middle distance. R records brightness
// and A coverage. The same clump works for a tuft of ripe seed or a rush.
export function seedMask() {
  const w=256,h=112,texels=new Uint8Array(w*h*4)
  const rng=random(90437)
  function dot(x,y,r,tone) {
    for(let j=Math.max(0,Math.ceil(y-r-.5));j<Math.min(h,y+r+.5);++j) {
      for(let i=Math.max(0,Math.ceil(x-r-.5));i<Math.min(w,x+r+.5);++i) {
        const alpha=clamp(r+.5-Math.sqrt((x-i)**2+(y-j)**2))
        const k=(i+j*w)*4
        if(255*alpha<texels[k+3]*.91)continue
        texels[k]=255*tone*alpha
        texels[k+3]=255*alpha
      }
    }
  }
  for (let i=0;i<37;++i) {
    const x=35+183*rng()
    const size=(.52+.48*rng())*(1-.77*Math.abs((x-w*.5)/w*2)**2)
    for(let j=0;j<17;++j) {
      const b=x+rng()*9-4
      const stalk=rng()<.068
      const lean=(rng()-.43)*(stalk?21:55)
      const length=size*(stalk?79+29*rng():33+48*rng())
      const light=.24+rng()*.59, radius=.49+rng()*.76
      for(let k=0;k<=length*1.28;++k) {
        const t=k/(length*1.28)
        const r=stalk?(t>.8?1.15:.45):radius*(1.-t*.91)
        dot(b+t*t*lean,t*length,r,stalk&&t>.8?.84:light*(.55+.45*t))
      }
    }
  }
  const texture=new T.DataTexture(texels,w,h)
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true
  texture.needsUpdate=true
  return texture
}

// The long grass continues beyond the individual blades as overlapping
// sheaves. Their feet use a separate cache on 2 m terrain vertices.
const cell=2, side=160
const slot=(i,j)=>((i%side+side)%side)+((j%side+side)%side)*side
export const sheafRange=3.94
const radius = horizon => Math.ceil((horizon+7)/cell)
export const sheafCapacity = maxRange => Math.ceil(Math.PI*(radius(maxRange*sheafRange)+1)**2)
export function seedBed(wood,clear) {
  const samples=new Float32Array(side*side)
  const keys=new Int32Array(side*side).fill(-1)
  function sample(i,j) {
    const k=slot(i,j),key=i+j*65536
    if(keys[k]!==key) {
      keys[k]=key
      samples[k]=height(i*cell,j*cell)
    }
    return samples[k]
  }
  const stride=12
  const plots=new Float32Array(side*side*stride)
  const sites=new Int32Array(side*side).fill(-1)
  function plot(i,j) {
    const k=slot(i,j),key=i+j*65536,p=k*stride
    if(sites[k]===key)return p
    sites[k]=key
    plots[p+8]=0
    const x=i*cell,d=j*cell,y=sample(i,j)
    if(y>1430||d>7100)return p
    const seed=.5+.5*hash(i+941,j+317)
    const dx=sample(i+1,j)-y,dd=sample(i,j+1)-y
    const steep=(dx*dx+dd*dd)/(cell*cell)
    if(steep>1.25)return p
    const field=noise(x*.055,d*.06),patch=noise(x*.103-11,d*.162)
    const cover=wood(x,d)
    const m=smooth(1430,1020,y+field*80)*smooth(1.25,.3,steep)*smooth(7100,6600,d)
    const amount=m*(.42+.58*smooth(-.4,.47,patch+.31*field+.81*cover))
    if(amount<.14||hash(i+133,j-121)>.14+.93*(amount-.42))return p
    const u=x+seed*cell,v=d+((seed*81.4)%1)*cell
    if(d>4638 && Math.abs(u-riverX(v))<waterWidth(v)+1.6)return p
    if(clear&&!clear(u,v))return p
    // At a scarp the 2 m triangle can pass well above an intervening hollow.
    // Reject those sites and split the remaining root error between rings.
    const f=seed,g=(seed*81.4)%1,both=sample(i+1,j+1)-y
    const ground=f+g<1 ? dx*f+dd*g : both*(f+g-1)+dx*(1-g)+dd*(1-f)
    const delta=groundAt(u,v)-y-ground
    if(Math.abs(delta)>.114||Math.abs(both-dx-dd)>.41)return p
    const dry=clamp(.45+.19*smooth(715,1190,y)+field*.49-.37*patch+.19*cover)
    plots[p]=x
    plots[p+1]=y+.5*delta-.007
    plots[p+2]=-d
    plots[p+3]=seed
    plots[p+4]=dx
    plots[p+5]=dd
    plots[p+6]=both
    plots[p+7]=field
    plots[p+8]=amount
    plots[p+9]=cover
    plots[p+10]=patch
    plots[p+11]=dry
    return p
  }
  let x0=Infinity,d0=Infinity,range=0
  return function update(s,r,storage) {
    const horizon=r*sheafRange
    if(s.y>1690||s.d>7310||s.agl>horizon+92) {
      storage.count=0
      x0=Infinity
      return
    }
    if (r===range && (x0-s.x)**2+(d0-s.d)**2<16)return
    x0=s.x
    d0=s.d
    range=r
    const a=Math.floor(x0/cell),b=Math.floor(d0/cell)
    const fill = Math.min(smooth(1690,1510,s.y),smooth(horizon+92,horizon+34,s.agl),smooth(7310,7229,s.d))
    const n=Math.ceil(radius(horizon)*fill)
    const out=storage.data.array
    let count=0
    for(let j=-n;j<=n;++j) {
      const h=Math.floor(Math.sqrt(n*n-j*j))
      for(let i=-h;i<=h;++i) {
        const p=plot(a+i,b+j)
        if(plots[p+8]<=0)continue
        for(let k=0;k<stride;++k)out[count*stride+k]=plots[p+k]
        count++
      }
    }
    storage.count=count
    storage.data.clearUpdateRanges()
    if(count) {
      storage.data.addUpdateRange(0,count*stride)
      storage.data.needsUpdate=true
    }
  }
}
