import { hash, random, mix, clamp, smooth } from './math.js'

// A seamless noise tile. Every octave wraps independently. Two different
// frequency bands and broken cell edges can be sampled with one fetch.
function periodic(x,y,n,seed) {
  x*=n;y*=n
  const i=Math.floor(x),j=Math.floor(y)
  const u=x-i,v=y-j,w=u*u*(3-2*u),t=v*v*(3-2*v)
  const a=(i&(n-1))+seed,b=((i+1)&(n-1))+seed
  const c=j&(n-1),d=(j+1)&(n-1)
  return mix(mix(hash(a,c),hash(b,c),w),mix(hash(a,d),hash(b,d),w),t)
}

function tile(size,data) {
  return {size,data}
}

export function patterns(){
  const veins=createVeins()
  return {veins,gravel:createGravel(),turf:createTurf(),slopes:createSlopes(veins),shale:createShale()}
}

function cells(x,y,n){
  const i=Math.floor(x*n),j=Math.floor(y*n)
  let first=99,second=99,dx=0,dy=0,cell=0
  for(let v=j-1;v<=j+1;v++)for(let u=i-1;u<=i+1;u++){
    const p=u&(n-1),q=v&(n-1)
    const a=x*n-u-.5-hash(p+37,q)*.48
    const b=y*n-v-.5-hash(p+1837,q)*.48
    const f=a*a+b*b
    if(f<first){
      second=first
      first=f
      dx=a;dy=b;cell=hash(p,q+817)
    }else if(f<second)second=f
  }
  const edge=Math.sqrt(second)-Math.sqrt(first)
  const bevel=smooth(.008,.135,edge)
  const facets=(1-clamp((dx*.49+dy*.17)+.5))*.4
  return [edge,clamp((.36+facets+cell*.235)*(.44+.56*bevel))]
}

export function createVeins(size=512) {
  const bytes=new Uint8Array(size*size*4)
  const rng=random(27283)
  let k=0
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=i/size,y=j/size
    const a=periodic(x,y,4,772)*.49+periodic(x,y,8,88)*.31+periodic(x,y,16,77)*.20
    const b=periodic(x,y,32,373)*.5+periodic(x,y,64,175)*.32+periodic(x,y,128,47)*.18
    const c=periodic(x,y,256,3)
    const [edge,chip]=cells(x+.038*a+.006*b,y+.027*a+.002*c,16)
    bytes[k++]=255*clamp(.5+.66*a+.24*b+.08*c)
    bytes[k++]=255*clamp(.5+.62*b+.23*c+.16*(rng()-.5))
    bytes[k++]=255*clamp(edge*1.72)
    bytes[k++]=255*clamp(chip+b*.18+.06*c)
  }
  return tile(size,bytes)
}

export function createGravel(size=512) {
  const bytes=new Uint8Array(size*size*4)
  const rng=random(429)
  let k=0
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=i/size,y=j/size
    const a=periodic(x,y,64,775),b=periodic(x,y,256,127)
    const [edge,chip]=cells(x+.006*a,y+.003*b,32)
    const [shard,small]=cells(x+.001*a,y,64)
    const fill=smooth(.22,.05,edge)
    bytes[k++]=255*clamp(chip*(1-fill)+(small*.73)*fill+a*.15+b*.16)
    bytes[k++]=255*clamp(.5+.3*b+.62*(rng()-.5))
    bytes[k++]=255*clamp(.5+a*.41+b*.16+.39*(shard-.25))
    bytes[k++]=255*rng()
  }
  return tile(size,bytes)
}

// Combed mats beneath the 3D tussocks. Lay down bent leaves from root
// to tip, then encode two slopes so a pixel can be smaller than a blade.
// Differencing the high-frequency height in screen space produces 2×2
// square highlights on the nearest hillside.
export function createTurf(){
  const n=512,mask=n-1,bytes=new Uint8ClampedArray(n*n*4)
  const rng=random(15364)
  for(let i=0;i<bytes.length;i+=4){
    bytes[i]=44+rng()*53
    bytes[i+1]=rng()*128
  }
  const index=(x,y)=>4*((x&mask)+n*(y&mask))
  for(let clump=0;clump<7320;clump++){
    const x=rng()*n,y=rng()*n
    const flow=.74+.78*Math.sin(.049*x+.25)*Math.sin(.037*y)+.82*Math.cos(.074*y-.02455*x)
    const parched=rng()**2
    for(let leaf=0;leaf<6;leaf++){
      const a=flow+2.31*(rng()-.5)
      const len=5+20*rng()
      const dx=Math.cos(a),dy=Math.sin(a)
      const bend=(rng()-.5)*.83
      const tint=19+parched*142+87*rng()
      const light=81+121*rng()+54*parched
      const u=x+10*rng(),v=y+10*rng()
      for(let i=0;i<len;i++){
        const t=i/len
        const ax=Math.floor(u+dx*i-dy*i*bend*t)
        const ay=Math.floor(v+dy*i+dx*i*bend*t)
        const k=index(ax,ay)
        const shade=light*(.47+.62*t)
        bytes[k]=shade;bytes[k+1]=tint
        if(t<.78){
          const side=index(ax+(dy>.57?1:0),ay+(dy>.57?0:1))
          bytes[side]=shade*.76
          bytes[side+1]=tint*.89
        }
      }
    }
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=index(x,y)
    bytes[i+2]=128+.71*(bytes[index(x-1,y)]-bytes[index(x+1,y)])
    bytes[i+3]=128+.71*(bytes[index(x,y-1)]-bytes[index(x,y+1)])
  }
  return tile(n,new Uint8Array(bytes.buffer))
}


// Tangent slopes for stone (RG) and packed snow (BA). Differentiate the
// material itself, at a fixed scale, before building the mip pyramid.
// The same sharp edge can then cross the lens at any angle or distance.
export function createSlopes(veins){
  const {data,size:n}=veins
  const result=new Uint8ClampedArray(data.length)
  const rock=new Float32Array(n*n),snow=new Float32Array(n*n)
  for(let i=0;i<rock.length;i++) {
    const k=4*i,facet=data[k+3],edge=data[k+2]
    rock[i]=data[k]*.72+facet*.77+data[k+1]*.13+Math.min(50,edge)*.51
    snow[i]=data[k]*.92+data[k+1]*.19+facet*.24
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x0=(i+n-1)%n+j*n,x1=(i+1)%n+j*n
    const y0=i+((j+n-1)%n)*n,y1=i+((j+1)%n)*n
    const k=4*(i+j*n)
    result[k]=128+1.32*(rock[x0]-rock[x1])
    result[k+1]=128+1.32*(rock[y0]-rock[y1])
    result[k+2]=128+2.47*(snow[x0]-snow[x1])
    result[k+3]=128+2.47*(snow[y0]-snow[y1])
  }
  return tile(n,new Uint8Array(result.buffer))
}


// Fallen shale. Deposit broken pieces of several sizes into the same
// periodic height tile. Every shard has its own cleavage, tint and slope.
// RG holds the luminance and mineral colour, BA the two surface slopes.
export function createShale() {
  const n=512, mask=n-1, rng=random(88983)
  const z=new Float32Array(n*n), bytes=new Uint8ClampedArray(n*n*4)
  const at=(x,y)=>(x&mask)+(y&mask)*n
  for(let i=0;i<z.length;i++){
    z[i]=rng()*.63
    bytes[i*4]=71+76*rng()
    bytes[i*4+1]=91+74*rng()
  }
  // The long sides of an individual plate need not be parallel.
  for(let j=0;j<14620;j++){
    const x=n*rng(), y=n*rng(), a=rng()*Math.PI*2
    const long=1.45+12*Math.pow(rng(),4), wide=long*(.29+.61*rng())
    const m=Math.ceil(long*1.2)
    const c=Math.cos(a),s=Math.sin(a)
    const r=.44+rng()*.48, l=.56+rng()*.53,cut=.19+rng()*.67
    const dz=long*(.15+.29*rng())
    const incline=.65*(rng()-.5), cross=.98*(rng()-.5)
    const kind=rng(), light=72+137*rng()+31*kind
    for(let v=-m;v<=m;v++)for(let u=-m;u<=m;u++){
      const i=Math.floor(x)+u, b=Math.floor(y)+v
      const h=((i-x)*c+(b-y)*s)/long
      const k=((b-y)*c-(i-x)*s)/wide
      const edge=Math.min(l+h,r-h,1.-k+.21*h,.79+k+.08*h,
        1.05-h*cut-k*.75,.91+h*.71+k*.59,1.08-h*.69+k*cut)
      if(edge<=0)continue
      const face=Math.min(1.12+h*incline+k*cross,.6+3.1*edge,edge*5.4)
      const height=dz*face
      const id=at(i,b)
      if(height<=z[id])continue
      z[id]=height
      bytes[id*4]=light*(.81+.26*face)
      bytes[id*4+1]=255*kind
    }
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=at(x,y), height=z[i]
    const dx=z[at(x-1,y)]-z[at(x+1,y)]
    const dy=z[at(x,y-1)]-z[at(x,y+1)]
    const scale=116/Math.hypot(1.9,dx,dy)
    let occlusion=0
    for(let j=2;j<=6;j+=4){
      const rim=Math.max(z[at(x-j,y)],z[at(x+j,y)],z[at(x,y-j)],z[at(x,y+j)])
      occlusion+=clamp((rim-height)/j)
    }
    bytes[4*i]*=1.-.31*occlusion
    bytes[4*i+2]=128+scale*dx
    bytes[4*i+3]=128+scale*dy
  }
  return tile(n,new Uint8Array(bytes.buffer))
}

