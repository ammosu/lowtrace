import { BufferAttribute,BufferGeometry,DynamicDrawUsage,Euler,Mesh,MeshBasicMaterial,Quaternion,Vector3 } from 'three'
import { clamp,mix,smooth } from './math.js'
import { groundAt,height,STEP } from './terrain.js'

const flat=()=>0
const radius=Math.ceil(10/STEP),cols=2*radius+1
const up=new Vector3(0,1,0),normal=new Vector3(),probe=new Vector3()
const angles=new Euler(),tilt=new Quaternion()
const sole=[[-.032,-.186],[.032,-.186],[0,-.191],[-.055,-.056],[.055,-.056],
  [0,-.056],[-.032,.069],[.032,.069]]

// Local axes are right and aft, relative to the touchdown fix. Once the
// canopy is down thousands of cloth vertices share the same few triangles.
// Cache just the terrain corners, keeping the same diagonal as groundAt.
export function footing(rig) {
  const shade=rig&&contactShade(rig)
  let grid,x,d,heading,cos,sin,base,i0,j0,run,duration,steps
  function corner(i,j) {
    const k=i-i0+cols*(j-j0)
    if(Number.isNaN(grid[k]))grid[k]=height(i*STEP,j*STEP)-base
    return grid[k]
  }
  function floor(right,aft) {
    const a=(x+cos*right-sin*aft)/STEP,b=(d-sin*right-cos*aft)/STEP
    const i=Math.floor(a),j=Math.floor(b),u=a-i,v=b-j
    return u+v<1?
      (1-u-v)*corner(i,j)+u*corner(i+1,j)+v*corner(i,j+1):
      (u+v-1)*corner(i+1,j+1)+(1-u)*corner(i,j+1)+(1-v)*corner(i+1,j)
  }
  function surface(p) {
    if(!Number.isFinite(p.x+p.d+p.heading))return flat
    if(x!==p.x||d!==p.d||heading!==p.heading) {
      x=p.x
      d=p.d
      heading=p.heading
      cos=Math.cos(heading)
      sin=Math.sin(heading)
      i0=Math.floor(x/STEP)-radius
      j0=Math.floor(d/STEP)-radius
      base=groundAt(x,d)
      if(!grid)grid=new Float64Array(cols*cols)
      grid.fill(NaN)
    }
    return floor
  }
  // On steep ground brake with two short steps instead of sprinting off
  // the edge. The camera asks for the same displacement before posing.
  function rollout(p) {
    if(p.phase!=='landed')return 0
    const at=surface(p)
    const desired=clamp((p.forward||4)*.56,1.31,2.59)
    run=desired
    for(let j=1;j<=18;j++){
      const mark=j*desired/18
      const rise=at(0,-mark),cross=at(.14,-mark)-at(-.14,-mark)
      if(Math.abs(rise)>.234||Math.abs(cross)>.154) {
        run=Math.max(.18,mark-desired/18)
        break
      }
    }
    steps=run===desired?7:Math.min(7,2+Math.round(2*run))
    duration=.15+.25*(steps-1)
    return run*(1-(1-clamp((p.phaseTime??0)/duration))**2)
  }
  const shoes=[-1,1].map(side=>({side,ankle:new Vector3(),rotation:new Quaternion()}))
  function prepare(p,g) {
    const landed=p.phase==='landed'
    g.rollout=rollout(p)
    g.runLength=landed?run:0
    g.duration=landed?duration:1.65
    g.steps=landed?steps:0
    g.conform=landed?1:p.phase==='canopy'?smooth(2.45,1,p.agl??20):0
    g.floor=g.conform?surface(p):flat
    if(g.conform&&!landed) {
      // Do not make the legs reach for a cliff face on approach.
      const rim=Math.max(Math.abs(g.floor(-.2,-.29)),Math.abs(g.floor(.2,-.29)),
        Math.abs(g.floor(-.2,.22)),Math.abs(g.floor(.2,.22)))
      g.conform*=smooth(.56,.34,rim)
    }
    g.altitude=p.agl??1
    g.shoes=shoes
  }
  function support(g,body) {
    if(!g.touchdown) {
      if(shade)shade.visible=false
      return
    }
    // Lower the hips only as far as necessary for the downhill foot to
    // stay planted. The legs are solved back in the leaning body's frame.
    let y=body.position.y+g.floor(0,body.position.z)
    for(const shoe of shoes) {
      plant(g,shoe)
      probe.set(.091*shoe.side,.011,.084).applyQuaternion(body.quaternion)
      const x=probe.x+body.position.x-shoe.ankle.x,z=probe.z+body.position.z-shoe.ankle.z
      y=Math.min(y,shoe.ankle.y-probe.y+Math.sqrt(Math.max(0,.831**2-x*x-z*z)))
    }
    body.position.y=y
    if(shade)shade.update(g)
  }
  return {rollout,prepare,support}
}

// Each mark holds still between recoveries. Reconstruct it from elapsed
// time so that reverse replay seeks cannot introduce foot sliding.
function plant(g,shoe) {
  const {side,ankle,rotation}=shoe
  const {land,runLength,duration,floor,conform}=g
  let mark=.112*side,lift=0,tip=0
  for(let i=side<0?0:1;i<g.steps;i+=2){
    const end=.167+.25*i,start=Math.max(0,end-.25)
    if(land<=start)break
    const u=clamp((land-start)/(end-start))
    const time=clamp((end+.116)/duration)
    const next=runLength*(2-time)*time+.062*side*smooth(.64,1,time)
    mark=mix(mark,next,smooth(0,1,u))
    const arc=Math.sin(Math.PI*u)
    const weight=(1-.61*smooth(1,6,i))*clamp(runLength/1.22,.46,1)
    lift=.147*arc*(.46+.54*arc)*weight
    tip=-.421*arc*Math.cos(Math.PI*u)*weight
  }
  const x=.114*side,z=-mark
  angles.set(Math.PI*.5,-side*.099,0,'YXZ')
  rotation.setFromEuler(angles)
  let height=.109
  if(conform) {
    normal.set((floor(x-.06,z-.05)-floor(x+.06,z-.05))/.12*conform,1,
      (floor(x,z-.181)-floor(x,z+.069))/.25*conform).normalize()
    tilt.setFromUnitVectors(up,normal)
    rotation.premultiply(tilt)
    // The heel and toe can rest on different terrain triangles. Account
    // for the toe flick on a bank, where the boot already has a tilt.
    if(tip)rotation.multiply(tilt.setFromAxisAngle(probe.set(1,0,0),tip*normal.y))
    height=-Infinity
    for(const [u,v] of sole) {
      probe.set(u,v,.109).applyQuaternion(rotation)
      height=Math.max(height,conform*floor(x+probe.x,z+probe.z)-probe.y)
    }
  }
  ankle.set(x,height+lift-1,z)
  shoe.lift=lift
}

// Close to the boots, the bias of the slope shadow leaves a strip of
// light under the sole. Add soft occlusion only while the shoe bears weight.
function contactShade(rig) {
  const geo=new BufferGeometry(),indices=[]
  const points=new BufferAttribute(new Float32Array(2*81*3),3).setUsage(DynamicDrawUsage)
  const colours=new BufferAttribute(new Float32Array(2*81*4),4).setUsage(DynamicDrawUsage)
  for(let n=0;n<162;n++) {
    if(n%9===8||n%81>=72)continue
    indices.push(n,n+9,n+1,n+1,n+9,n+10)
  }
  geo.setIndex(indices)
  geo.setAttribute('position',points)
  geo.setAttribute('color',colours)
  const shade=new Mesh(geo,new MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetUnits:-2}))
  shade.frustumCulled=false
  shade.update=g=>{
    shade.visible=g.altitude<1.32&&g.conform>.5
    if(!shade.visible)return
    let n=0
    for(const {ankle,lift} of g.shoes) {
      const gap=lift+Math.max(0,g.altitude-1)
      const opacity=.58*smooth(.32,0,gap)*Math.exp(-8*gap)
      for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++){
        const x=ankle.x+i*(.057+.04*gap),z=ankle.z-.055+j*(.084+.04*gap)
        points.setXYZ(n,x,g.floor(x,z)-g.altitude+.002,z)
        colours.setXYZW(n++,.004,.007,.018,opacity*Math.exp(-.26*(i*i+j*j)))
      }
    }
    points.needsUpdate=colours.needsUpdate=true
  }
  rig.add(shade)
  return shade
}
