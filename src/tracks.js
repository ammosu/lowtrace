import { height,riverX } from './terrain.js'
import { clamp,sq } from './math.js'

// The roads follow the broad benches on either bank. Shared survey points
// give each junction a common centre. Above the pasture, switchbacks keep
// the cart tracks on the gentler faces of the lateral ridges.
function survey() {
  const roads=[]
  // Hermite tangents are weighted by the adjacent chord lengths.
  // Include the exact survey points even on short spans.
  function lane(width,step,points) {
    const pts=[points[0]]
    for(let i=1;i<points.length;i++){
      const a=points[i-2]||points[i-1], b=points[i-1], c=points[i], e=points[i+1]||c
      const span=Math.hypot(c[0]-b[0],c[1]-b[1])
      const count=Math.ceil(span/step)
      const up=span/(span+Math.hypot(b[0]-a[0],b[1]-a[1]))
      const down=span/(span+Math.hypot(c[0]-e[0],c[1]-e[1]))
      for(let j=1;j<count;j++){
        const t=j/count,u=1-t
        const point=[]
        for(let k=0;k<2;k++){
          point[k]=b[k]+(c[k]-b[k])*t*t*(1+2*u)
            +((c[k]-a[k])*up*u-(e[k]-b[k])*down*t)*t*u
        }
        pts.push(point)
      }
      pts.push(c)
    }
    roads.push({width,pts})
  }

  const eastBank=[-216,7153],village=[-314,7627],lowerBend=[-190,8000],bend=[-232,8372]
  const fork=[-449,7902],westBank=[-490,7151],terrace=[-528,7300],hollow=[-470,7664],westBend=[-437,8076]
  const gate=[53,7175],farm=[104,7640],cross=[145,8086],barn=[240,8420]
  const grove=[548,7147],orchard=[617,7633],pens=[645,8062],orchardEnd=[482,8440]
  const westEnd=[-788,7141],westJunction=[-705,7346],ridge=[-697,7465],crest=[-697,7638]

  // Longitudinal roads and the cross lanes that serve the four hamlets.
  lane(5.5,18,[eastBank,[-245,7224],[-251,7284],[-299,7340],[-331,7411],[-345,7493],
    [-340,7552],village,[-248,7751],[-209,7824],[-185,7912],lowerBend,[-224,8106],[-245,8232],bend])
  lane(6.1,12,[westBank,[-523,7227],terrace,[-506,7432],[-472,7523],hollow,[-442,7790],
    fork,westBend,[-411,8208],[-428,8322],[-449,8403]])
  lane(5.7,20,[gate,[64,7296],[99,7404],[99,7504],farm,[104,7741],[128,7842],
    [134,7975],cross,[197,8172],[239,8266],barn])
  lane(5.1,15,[grove,[586,7282],[592,7517],orchard,[660,7766],[657,7900],pens,
    [575,8170],[501,8334],orchardEnd])
  lane(4.7,15,[westEnd,[-728,7248],westJunction,ridge,[-719,7570],crest,[-646,7758],[-531,7860],fork])
  lane(4.3,15,[eastBank,[-97,7172],gate,[162,7231],[267,7254],[414,7203],grove])
  lane(3.7,15,[westEnd,[-672,7124],[-579,7143],westBank])
  lane(3.6,18,[village,[-197,7658],[-53,7668],farm,[250,7635],[336,7647],[419,7686],[506,7728],orchard])
  lane(3.7,11,[westJunction,[-652,7313],[-596,7298],terrace])
  lane(3.6,12,[lowerBend,[-75,8049],[39,8087],cross,[280,8083],[439,8054],[551,8068],pens])
  lane(3.7,12,[crest,[-644,7643],[-598,7672],[-548,7697],hollow])

  // Narrow branches reaching the outlying farms.
  const pass=[-925,8344],slope=[-983,8493],spur=[-939,8676],southSpur=[-931,8790],lower=[-80,8412]
  lane(3.4,12,[bend,lower,[63,8397],[129,8389],barn,[288,8471],[324,8495],
    [404,8499],[441,8480],orchardEnd])
  lane(3.3,9,[pens,[708,8101],[734,8118],[753,8145],[784,8195],[790,8202]])
  lane(3.4,7,[ridge,[-737,7488],[-815,7581],[-839,7632],[-844,7797],[-770,7999],[-743,8233],[-791,8376],
    [-806,8426],[-816,8427],[-824,8403],[-870,8346],pass,[-961,8239],[-1069,8135],
    [-1094,8107],[-1137,8115],[-1180,8093],[-1184,8101],[-1168,8139],[-1161,8185],[-1171,8207]])
  lane(3.1,6,[pass,[-977,8376],[-999,8412],slope,[-944,8543],spur,[-926,8705],
    [-918,8728],[-925,8774],southSpur,[-981,8822],[-1001,8813],[-1011,8816]])
  lane(2.9,6,[spur,[-949,8699],[-1020,8725],[-1037,8723],[-1058,8710],[-1068,8708],[-1078,8696],
    [-1114,8722],[-1125,8711],[-1133,8703],[-1169,8708],[-1160,8743],[-1158,8751]])
  lane(2.9,6,[southSpur,[-935,8812],[-932,8835],[-945,8851],[-948,8872],[-916,8893],[-910,8908],
    [-880,8919],[-890,8959],[-912,8986],[-899,9020],[-889,9016]])
  lane(3.1,8,[lower,[-93,8459],[-111,8511],[-108,8535],[-105,8566],[-106,8603],[-104,8625],
    [-100,8637],[-114,8689],[-111,8719],[-96,8768],[-102,8777],[-159,8809],[-166,8817]])
  lane(3.2,7,[orchardEnd,[492,8478],[516,8532],[519,8541],[531,8576],[526,8623],[467,8612],
    [420,8633],[385,8648],[381,8658],[418,8680],[423,8706],[407,8767],[406,8791],
    [400,8800],[394,8847],[375,8875],[369,8886],[355,8894],[322,8864],[298,8870],
    [307,8912],[327,8911],[333,8939],[329,8952]])
  lane(2.8,5,[slope,[-986,8518],[-979,8528],[-971,8565]])

  // When a lane continues as a narrower road, ease the shared corner.
  // A quadratic spans two samples of each leg around the survey point.
  for(const corner of [eastBank,grove,westEnd,westBank,bend]){
    const legs=[]
    for(const {pts} of roads){
      if(pts[0]===corner)legs.push([pts,0,1])
      if(pts.at(-1)===corner)legs.push([pts,pts.length-1,-1])
    }
    const [[a,i,u],[b,j,v]]=legs
    const from=a[i+2*u],to=b[j+2*v]
    for(let n=-1;n<=1;n++){
      const t=(n+2)*.25,w=1-t
      const point=from.map((p,k)=>p*w*w+2*w*t*corner[k]+to[k]*t*t)
      if(n<=0)a[i-n*u]=point
      if(n>=0)b[j+n*v]=point
    }
  }
  return roads
}

export function roadNetwork(houses=[]) {
  const roads=survey()
  if(!houses.length)return roads
  const publicRoads=roads.length
  const lots=houses.map(({x,d,y=height(x,d),w=4.5,l=5,angle=0})=>
    ({x,d,y,w,l,c:Math.cos(angle),s:Math.sin(angle)}))
  const mouths=[]

  // Project onto the actual centreline. Several neighbouring projections
  // compete for each drive, with a penalty for abrupt changes of grade.
  for(const h of lots){
    const {x,d}=h
    const side=x>riverX(d)
    let closest=280
    const choices=[]
    for(let k=0;k<publicRoads;k++){
      const p=roads[k].pts
      if((p[0][0]>riverX(p[0][1]))!==side)continue
      for(let j=1;j<p.length;j++){
        const a=p[j-1],b=p[j]
        const u=b[0]-a[0],v=b[1]-a[1],ll=u*u+v*v
        const t=clamp(((x-a[0])*u+(d-a[1])*v)/ll)
        const tx=a[0]+u*t,td=a[1]+v*t
        const r=sq(tx-x)+sq(td-d)
        if(r>sq(closest+51))continue
        const dist=Math.sqrt(r)
        if(dist<closest)closest=dist
        choices.push({tx,td,u,v,dist,k})
      }
    }
    if(closest>=280)continue
    choices.sort((a,b)=>a.dist-b.dist)
    const others=lots.filter(o=>o!==h&&Math.abs(o.x-x)<closest+72&&Math.abs(o.d-d)<closest+72)
    let winner,best=Infinity
    const seen=[]
    for(const candidate of choices){
      let {tx,td,u,v,dist,k}=candidate
      if(dist>closest+47 || dist>best+Math.max(h.w,h.l)+1.55 || seen.length>12)break
      // Opposing gates share one turn-off.
      const other=mouths.find(m=>m.k===k&&sq(m.tx-tx)+sq(m.td-td)<49)
      if(other){tx=other.tx;td=other.td}
      if(seen.some(([a,b])=>sq(tx-a)+sq(td-b)<22))continue
      seen.push([tx,td])
      const dx=tx-x,dd=td-d
      // Begin just outside the wall facing this lane. Aim the last few
      // metres of the cubic across the lane to make a clean T junction.
      const localX=h.c*dx-h.s*dd,localD=h.s*dx+h.c*dd
      const end=Math.abs(localD)>=Math.abs(localX)
      const sign=Math.sign(end?localD:localX)
      const nx=sign*(end?h.s:h.c),nd=sign*(end?h.c:-h.s)
      const half=end?h.l:h.w
      const sx=x+(half+1.55)*nx,sd=d+(half+1.55)*nd
      const length=Math.hypot(tx-sx,td-sd)
      if(length<.5)continue
      const tangent=Math.sqrt(u*u+v*v)
      const normal=Math.sign(v*dx-u*dd)/tangent
      const approachX=v*normal,approachD=-u*normal
      const count=Math.ceil(length/5)
      const handle=Math.min(12,length*.23)
      const pts=[[sx,sd]]
      let prev=height(sx,sd),lastSlope
      let score=length+Math.abs(prev-h.y)*3
      for(let j=1;j<=count;j++){
        const t=j/count,r=1-t
        const fx=sx*(1+2*t)*r*r+tx*(1+2*r)*t*t+3*t*r*handle*(nx*r-approachX*t)
        const fd=sd*(1+2*t)*r*r+td*(1+2*r)*t*t+3*t*r*handle*(nd*r-approachD*t)
        const [px,pd]=pts.at(-1)
        const span=Math.hypot(fx-px,fd-pd)
        const y=height(fx,fd)
        const grade=(y-prev)/span
        const slope=Math.abs(grade)
        if(j>1)score+=28*sq(grade-lastSlope)
        lastSlope=grade
        score+=span*(6*sq(slope)+170*sq(Math.max(0,slope-.12))+2100*sq(Math.max(0,slope-.20)))
        for(const o of others){
          const a=fx-o.x,b=fd-o.d
          if(Math.abs(a*o.c-b*o.s)<o.w+4&&Math.abs(a*o.s+b*o.c)<o.l+4)score+=1e4
        }
        prev=y
        pts.push([fx,fd])
        if(score>best)break
      }
      if(score<best){
        winner={pts,tx,td,k}
        best=score
      }
    }
    if(winner){
      mouths.push(winner)
      roads.push({width:2.7,pts:winner.pts})
    }
  }
  return roads
}

export function roadGrid(roads) {
  const buckets=new Map(),size=48
  for(const {width,pts} of roads)for(let i=1;i<pts.length;i++){
    const [x,d]=pts[i-1],[u,v]=pts[i]
    const dx=u-x,dd=v-d
    const piece={x,d,dx,dd,len:sq(dx)+sq(dd)||1,w:width*.5}
    for(let row=Math.floor((Math.min(d,v)-12)/size);row<=Math.floor((Math.max(d,v)+12)/size);row++)
      for(let col=Math.floor((Math.min(x,u)-12)/size);col<=Math.floor((Math.max(x,u)+12)/size);col++){
        const id=row*2048+col
        if(!buckets.has(id))buckets.set(id,[])
        buckets.get(id).push(piece)
      }
  }
  return function roadDistance(x,d) {
    if(d<6300)return 999
    const bucket=buckets.get(Math.floor(d/size)*2048+Math.floor(x/size))
    let dist=999
    if(bucket)for(const s of bucket){
      const a=x-s.x,b=d-s.d
      const t=clamp((a*s.dx+b*s.dd)/s.len)
      dist=Math.min(dist,Math.sqrt(sq(a-t*s.dx)+sq(b-t*s.dd))-s.w)
    }
    return dist
  }
}
