import { height } from './terrain.js'
import { random,noise,smooth } from './math.js'
import { pillar } from './outcrops.js'

// A cross-section through the snow shelf, from its buried edge out
// over the drop. Every section starts and ends inside the actual cliff.
function cornice(x,w,thickness,seed){
  const rng=random((seed*0x7fffffff)|0),v=[],indices=[]
  const cross=[[-4,-.67],[-2,-.12],[1,.005],[3,-.02],[3.5,-.12],
    [3.25,-.39],[2.6,-.41],[2.73,-.52],[1.4,-.82],[.1,-1],[-4,-1]]
  const size=cross.length,count=Math.ceil(w*1.53)+4
  for(let j=0;j<=count;j++){
    const u=j/count,b=x+w*(2*u-1)
    const level=height(b,-24)
    let d=-21
    while(d<62&&height(b,d)>level-4)d+=.45
    const top=height(b,d-1.65)
    const depth=thickness*(.66+.28*noise(b*.29,105)+.31*Math.sin(u*Math.PI))
    const out=(.92+.57*noise(b*.174,32))*smooth(0,.23,Math.min(u,1-u))
    for(let k=0;k<size;k++){
      const [reach,h]=cross[k],a=j*size+k,c=j*size+(k+1)%size
      v.push(b+.27*(rng()-.5),top+depth*(h+.043*(rng()-.52)),-d-reach*out-.54*(rng()-.5))
      if(j)indices.push(a-size,c-size,c,a-size,c,a)
    }
  }
  const last=count*size
  for(let k=1;k<size-1;k++)indices.push(0,k+1,k,last,last+k,last+k+1)
  return {kind:'ice',v:new Float32Array(v),indices,seed}
}

// Follow the lip on both sides of the exit. A column of ice forms above
// each drop and a jointed stone face stands in shadow underneath it.
export function exitCliff(world){
  const rng=random(27519)
  for(const sign of [-1,1]){
    for(let r=13;r<345;){
      const scale=smooth(5,148,r)
      const x=r*sign,w=Math.min((r-5.9)*.36,5.8+rng()*(7.1+scale*12))
      const top=height(x,-23)
      let d=-19
      function drop(level){
        while(d<74&&height(x,d)>top-level)d+=.75
        return d
      }
      drop(5)
      const rag=1-Math.abs(noise(.058*x,17.5))
      const crown=6+rag*16+rng()*5
      const knee=drop(crown*.89)
      const shelf=drop(66+31*rng())
      const root=drop(155)
      const lean=sign*(rng()-.65)*w*.62
      const add=(kind,y,d,w,h,l,lean=0)=>{
        const o=pillar(kind,x,y,d,w,h,l,rng(),lean,.24*(rng()-.5),2)
        for(let k=0;k<o.v.length;k+=3){
          o.v[k]=sign*Math.max(4.8,sign*o.v[k])
          o.v[k+1]=Math.min(o.v[k+1],top-1.8-.22*Math.abs(o.v[k]-x))
        }
        world.forms.push(o)
      }
      const depth=30+(25+scale*38)*rng()
      if(knee<66&&rag>.17)world.forms.push(cornice(x,w*.91,crown,rng()))
      add('rock',top-depth-56-rng()*24,shelf-4,w*1.6,depth,3+rng()*6,lean)
      if(rng()>.41)add('rock',top-174,root-4,w*1.4,30+30*rng(),5+9*rng(),lean)
      r+=w*(1.07+rng()*.96)
    }
  }
}
