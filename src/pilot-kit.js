import * as T from 'three'
import { TAU,mix,smooth } from './math.js'
import { cloth } from './pilot-fabric.js'
import { Skin } from './pilot-surface.js'
import { addVisor } from './pilot-visor.js'

const metal='#c6ccc9',sole='#0b1017'

// Span the shoulder in a continuous padded band. Sample the same sections
// as the torso rather than letting a flat ribbon cut in and out of the suit.
function pad(m,s,body){
  const set=m.panel(8,24,cloth.web,'#f9eeed',s>0)
  for(let i=0;i<=8;i++){
    const u=i/8,x=.092+.074*u
    const depth=-.004+.013*Math.pow(Math.sin(Math.PI*u),.34)
    let k=1
    while(body[k][3]<x)k++
    const a=body[k-1],b=body[k]
    const limit=mix(a[2],b[2],(x-a[3])/(b[3]-a[3]))
    for(let j=0;j<=24;j++){
      const theta=j*Math.PI/24
      const z=mix(-.448,limit,Math.sin(theta))
      let t=1
      while(body[t][2]<z)t++
      const lo=body[t-1],hi=body[t],v=(z-lo[2])/(hi[2]-lo[2])
      const rx=mix(lo[3],hi[3],v)
      const dy=mix(lo[4],hi[4],v)*Math.sqrt(Math.max(0,1-x*x/(rx*rx)))
      const y=mix(lo[1],hi[1],v)+(j<12?dy:-dy)
      set(i,j,s*x,y+depth*Math.cos(theta),z-depth*Math.sin(theta))
    }
  }
}

function cover(m,s,pack,f) {
  // Follow the superelliptic section, including the turn onto the side.
  const power=2/.43
  function band(width,raise,tile,color,n){
    const set=m.panel(n,pack.length-3,tile,color,s<0)
    for(let j=1;j<pack.length-1;j++){
      const [,y,z,w,h]=pack[j]
      for(let i=0;i<=n;i++){
        const u=i/n
        const edge=Math.pow(Math.max(0,Math.sin(Math.PI*u)),.43)
        const t=.761+width*(2*u-1)
        const height=h*Math.pow(1-Math.pow(t,power),1/power)
        const offset=j===1||j===pack.length-2?-.004:raise+edge*.008
        set(i,j-1,w*t*s,y+height+offset,z)
      }
    }
  }
  band(.166,-.002,cloth.web,'#ffe8d7',8)
  band(.014,.002,cloth.flat,f.main,2)
}

// Everything rigid against the chest goes into one mesh. Dimensions are in
// metres about the pilot's centre of mass, with the container facing +Y.
export function harness(f,lite) {
  const m=new Skin(f.material), n=lite?8:32
  const body=[
    [0,.06,-.675,.083,.081],[0,.035,-.591,.147,.097],
    [0,.022,-.536,.214,.112],[0,.01,-.454,.241,.128],
    [0,-.006,-.351,.205,.134],[0,-.022,-.219,.172,.108],
    [0,-.018,-.102,.157,.109],[0,.001,.003,.164,.127],
    [0,.009,.121,.18,.126],[0,.008,.194,.155,.079],[0,.012,.228,0,0]
  ]
  m.loft(body,n,cloth.torso)
  const containerStart=m.vertices.length
  const pack=[
    [0,.134,-.51,.01,.01],[0,.133,-.494,.151,.061],
    [0,.161,-.433,.175,.082],[0,.169,-.344,.18,.083],
    [0,.156,-.23,.172,.105],[0,.154,-.13,.162,.125],
    [0,.164,-.019,.158,.119],[0,.161,.069,.157,.1],
    [0,.165,.133,.151,.07],[0,.152,.159,.134,.045],
    [0,.15,.162,.01,.01]
  ]
  m.loft(pack,lite?n:40,cloth.pack,0xffffff,.43)
  if(lite) return {mesh:m.seal()}
  // Two piped riser covers and their latches.
  for(const s of [-1,1]) {
    cover(m,s,pack,f)
    m.bead(.119*s,.281,-.06,.029,.009,.009,metal)
    m.bead(.121*s,.281,-.06,.017,.011,.007,f.ink)
    m.bead(.156*s,.182,.036,.019,.042,.07,f.charcoal,12)
    m.bead(.171*s,.182,.036,.006,.017,.036,f.ink,12)
    m.bead(.174*s,.182,.036,.005,.007,.023,f.signal)
  }
  m.bead(0,.184,.17,.138,.036,.032,f.ink,14)
  const handleStart=m.vertices.length
  m.bead(.118,.19,.182,.047,.026,.027,f.signal,12)
  m.bead(.149,.19,.188,.016,.032,.032,f.main,12)
  const handleEnd=m.vertices.length
  const covers=[-1,1].map(s=>{
    const flap=m.panel(8,5,cloth.web,0xffffff,s<0)
    const edge=m.panel(1,5,cloth.flat,f.main,s<0)
    return (lift,loose)=>{
      for(let j=0;j<=5;j++){
        const t=j/5,tip=Math.sin(Math.PI*t)
        const turn=lift*(1.56+.175*t)+loose*.49
        const depth=.126-.072*(1-tip)
        const base=.161-.053*loose
        const z=-.123+.259*t
        for(let i=0;i<=8;i++){
          const w=i/8
          const x=.123-Math.cos(turn)*depth*w
          const y=base+w*depth*Math.sin(turn)+lift*.017*tip*Math.sin(w*Math.PI)
          flap(i,j,s*x,y,z)
          if(i>6)edge(i-7,j,s*(x+.001*Math.sin(turn)),y+.001*Math.cos(turn),z)
        }
      }
    }
  })
  covers.forEach(make=>make(0,0))
  m.loft([[0,.047,-.702,.084,.092],[0,.056,-.658,.107,.11],
    [0,.052,-.639,.113,.107],[0,.046,-.593,.112,.103]],24,cloth.flat,f.ink)
  m.loft([[0,.051,-.642,.111,.106],[0,.051,-.637,.115,.109],
    [0,.049,-.628,.113,.107]],24,cloth.flat,f.charcoal)
  for(const s of [-1,1]) {
    pad(m,s,body)
    m.strip([
      [.129*s,-.103,-.457,.035],
      [.105*s,-.126,-.371,.028],[.123*s,-.118,-.29,.027],
      [.143*s,-.086,-.222,.026],[.147*s,-.065,-.102,.022]
    ],'#efdecd')
    for(const z of [-.457,-.441])m.bead(.118*s,-.111,z,.033,.007,.005,metal)
    m.bead(.142*s,-.091,-.226,.026,.032,.045,s>0?f.signal:f.main)
  }
  m.strip([[-.124,-.122,-.369,0,0,.016],[-.074,-.137,-.369,0,0,.016],
    [0,-.143,-.369,0,0,.016],[.074,-.137,-.369,0,0,.016],[.124,-.122,-.369,0,0,.016]])
  m.bead(-.046,-.143,-.369,.007,.008,.022,metal)
  m.bead(-.024,-.143,-.369,.005,.008,.022,metal)
  m.bead(-.035,-.143,-.35,.016,.005,.004,metal)
  m.bead(-.035,-.143,-.388,.016,.005,.004,metal)
  m.seal()
  // As the extraction chute leaves, the pin is pulled and the pack relaxes
  // against the back. Draw the empty sleeve and retract the pull handle.
  const full=m.vertices.slice(0,handleEnd),empty=full.slice()
  for(let i=containerStart;i<handleStart;i+=3) {
    const y=empty[i+1],z=empty[i+2]
    empty[i+1]=y-(.105+.011*Math.sin(37*z))*smooth(.068,.261,y)
  }
  for(let i=handleStart;i<handleEnd;i+=3) {
    empty[i]=.099
    empty[i+1]=.131
    empty[i+2]=.096
  }
  let last=0,handle=0,raised=0
  function update(age) {
    const draw=smooth(.198,.273,age)
    const amount=smooth(.514,.846,age)
    const lift=smooth(.489,.668,age)*(1-.64*smooth(.677,1.168,age))
    if(amount===last&&draw===handle&&lift===raised)return
    last=amount
    handle=draw
    raised=lift
    for(let i=containerStart;i<handleStart;i++)m.vertices[i]=mix(full[i],empty[i],amount)
    for(let i=handleStart;i<handleEnd;i++)m.vertices[i]=mix(full[i],empty[i],draw)
    covers.forEach(make=>make(lift,amount))
    m.refresh()
  }
  return {mesh:m,update}
}

export function helmet(f,lite,ridge) {
  const m=new Skin(f.shell)
  const n=lite?12:56,rows=n>>1
  const set=m.panel(n,rows,cloth.shell,0xffffff,true)
  for(let j=0;j<=rows;j++){
    const lat=(.5-j/rows)*Math.PI
    const y=Math.sin(lat),r=Math.cos(lat)
    for(let i=0;i<=n;i++){
      const a=TAU*(i/n-.5),front=Math.max(0,Math.cos(a))
      // The lower front extends into a chin bar.
      const jaw=.067*front*front*Math.max(0,-y)
      set(i,j,.14*r*Math.sin(a),.154*y,-r*Math.cos(a)*.158-jaw)
    }
  }
  addVisor(m,lite,ridge)
  if(!lite){
    for(const s of [-1,1]){
      m.bead(s*.137,.013,-.014,.007,.029,.027,sole,12)
      m.bead(s*.142,.013,-.014,.006,.019,.018,metal,10)
      m.bead(s*.147,.013,-.014,.004,.006,.007,sole)
      m.bead(s*.081,.119,.008,.009,.009,.048,f.ink,10)
    }
    m.bead(0,-.084,-.162,.049,.013,.013,sole,14)
    for(let i=-1;i<=1;i++)m.bead(0,-.084+i*.005,-.173,.035,.0014,.0016,f.charcoal)
    m.bead(0,-.033,.151,.066,.019,.007,sole,12)
    m.bead(0,-.031,.158,.021,.006,.003,f.signal)
  }
  m.seal()
  // Match normal directions at the rear UV seam and the crown.
  const {position,normal}=m.geometry.attributes
  const vertex=new T.Vector3()
  for(let i=0;i<(n+1)*(rows+1);i++) {
    vertex.fromBufferAttribute(position,i)
    if(vertex.y<0&&vertex.z<0)continue
    vertex.set(vertex.x/(.14**2),vertex.y/(.154**2),vertex.z/(.158**2)).normalize()
    normal.setXYZ(i,vertex.x,vertex.y,vertex.z)
  }
  return m
}

// Fingers wrap underneath the gripper. The thumb sits on its inboard face.
export function glove(f,side,material=f.material) {
  const m=new Skin(material)
  const detail=material!==f.material
  const n=detail?16:8
  m.loft([
    [0,0,-.014,.035,.029],[0,0,-.01,.051,.041],[0,0,.013,.053,.045],
    [0,.002,.031,.046,.038],[0,.003,.059,.053,.036],[0,.002,.086,.054,.033],
    [0,-.002,.098,.042,.024],[0,-.005,.107,.002,.001]
  ],detail?24:12,cloth.glove,0xffffff,.68)
  for(let j=0;j<4;j++){
    const x=(j-1.5)*.024
    const outer=j===1.5-1.5*side
    const z=.111-.006*Math.abs(j-1.5)-.009*outer+.002*j*side
    m.loft([
      [x,.007,z-.028,.011,.012],[x,.011,z-.012,.013,.019],
      [x,.009,z+.001,.013,.02],[x,.006,z+.011,.012,.018],
      [x,.001,z+.024,.011,.013],[x,-.006,z+.028,.007,.008]
    ],n,cloth.fingers,0xffffff,.76)
    m.bead(x,-.018,z+.014,.013,.024,.016,f.ink,n)
    m.bead(x,-.037,z,.013,.014,.023,sole,n)
    // Overlap the protective shell with the curling fingertip. A short
    // fluorescent tab indicates the outside edge of the grip.
    const h=.033-.004*Math.abs(j-1.5)
    m.loft([
      [x,h-.002,z-.029,.006,.004],[x,h,z-.021,.01,.009],
      [x,h-.003,z-.007,.011,.008],[x,h-.006,z+.003,.01,.006],
      [x,h-.011,z+.009,.006,.004]
    ],detail?12:8,cloth.fingers,0xd1d4dc,.57)
    m.loft([
      [x,h+.007,z-.024,.006,.001],
      [x,h+.008,z-.021,.008,.002],
      [x,h+.006,z-.016,.007,.002],
      [x,h+.004,z-.014,.006,.001]
    ],8,cloth.flat,outer?f.signal:'#616d78',.54)
    if(detail){
      for(const y of [-.005,.001,.007]){
        m.bead(x,y,z+.026,.009,.002,.0035,sole,8)
      }
      m.bead(x,h+.0005,z+.001,.009,.002,.0024,sole,8)
    }
  }
  m.loft([
    [.038*side,-.006,.024,.009,.013],[.045*side,-.003,.041,.016,.019],
    [.048*side,-.005,.056,.019,.021],[.05*side,-.014,.07,.018,.019],
    [.047*side,-.023,.081,.016,.018],[.041*side,-.034,.093,.014,.014],
    [.038*side,-.036,.101,.008,.008]
  ],n,cloth.fingers,0xe3e7e8,.81)
  m.bead(.042*side,-.038,.092,.015,.012,.018,f.charcoal,n)
  m.loft([
    [.055*side,.006,.038,.003,.004],[.061*side,.003,.047,.007,.007],
    [.063*side,-.003,.057,.006,.008],[.063*side,-.012,.069,.006,.007],
    [.061*side,-.02,.077,.004,.004]
  ],detail?12:8,cloth.flat,f.main,.68)
  m.loft([
    [0,0,-.024,.048,.041],[0,0,-.02,.054,.044],
    [0,0,-.006,.054,.045],[0,0,-.001,.05,.044]
  ],detail?24:12,cloth.cuff,0xffffff,.61)
  if(detail) {
    m.bead(.028*side,.042,-.012,.015,.005,.011,sole,12)
    m.bead(.027*side,.046,-.013,.008,.002,.004,metal,10)
    m.bead(.027*side,.048,-.013,.004,.001,.0021,f.ink,10)
    m.bead(0,-.019,.092,.071,.014,.014,f.charcoal,16)
    m.bead(-side*.062,-.019,.092,.008,.017,.017,metal,12)
    m.bead(-side*.069,-.019,.092,.004,.012,.012,f.ink,12)
  }
  return m.seal()
}

export function boot(f) {
  const m=new Skin(f.material)
  // Reinforced bootie, heel cup, two-piece midsole and the grippy tread.
  m.loft([
    [0,0,-.052,.042,.046],[0,0,-.026,.069,.066],
    [0,-.012,.008,.065,.078],[0,-.039,.042,.061,.124],
    [0,-.055,.057,.06,.132],[0,-.057,.063,.059,.136]
  ],28,cloth.boot,0xffffff,.68)
  m.loft([
    [0,-.057,.056,.06,.136],[0,-.057,.064,.064,.138],
    [0,-.057,.077,.064,.139],[0,-.057,.084,.063,.138]
  ],20,cloth.flat,f.trim,.66)
  m.loft([
    [0,-.057,.074,.065,.141],[0,-.057,.082,.066,.142],
    [0,-.057,.1,.064,.14],[0,-.057,.104,.06,.137],
    [0,-.057,.1045,0,0]
  ],20,cloth.flat,sole,.68)
  const tread=m.panel(8,40,cloth.rubber)
  for(let j=0;j<=40;j++){
    const v=j/40
    const end=(2*v-1)**4
    for(let i=0;i<=8;i++) {
      const u=i/8
      const channel=j%4===0?.0024:i===4?.0017:0
      tread(i,j,(u-.5)*(.113-.048*end),.071-.257*v-.005*Math.sin(u*Math.PI),
        .109-.0012*(2*u-1)**2-channel)
    }
  }
  m.bead(0,.055,.027,.055,.024,.052,f.ink,14)
  m.bead(0,.076,.039,.032,.006,.021,f.main,10)
  m.bead(0,.081,.036,.021,.003,.006,f.pale)
  for(const s of [-1,1]){
    m.strip([[.066*s,-.024,-.025,0,0,.007],[.066*s,.011,.013,0,0,.01],
      [.058*s,.046,.043,0,0,.011],[.039*s,.064,.045,0,0,.01]],'#e4e6eb')
    m.bead(.066*s,.009,.009,.0037,.006,.007,metal,8)
    m.bead(.069*s,.009,.009,.0018,.003,.004,sole,8)
  }
  return m.seal()
}
