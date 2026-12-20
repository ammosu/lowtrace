import { foilFrame,foilPoint } from './parafoil.js'
import * as T from 'three'
import { smooth,mix,TAU } from './math.js'
import { Skin,strap,v3 } from './pilot-surface.js'
import { cloth } from './pilot-fabric.js'

// A flat ledge can end a metre behind the pilot. Keep the fabric within
// reach of its lines instead of stretching it down the entire cliff face.
function restingSurface(floor,p) {
  const {x,z}=p,r2=x*x+z*z
  const h=floor(x,z)
  if(r2+h*h<=64)return h
  let lo=0,hi=1
  for(let i=0;i<7;i++) {
    const k=(lo+hi)*.5,y=floor(x*k,z*k)
    if(r2*k*k+y*y>64)hi=k
    else lo=k
  }
  p.x*=lo
  p.z*=lo
  return floor(p.x,p.z)
}

// Seven cells, each split in two. All suspension attachments use the same
// surface function as the visible wing, including the deflected brake edges.
function parafoil(mesh,lite) {
  const nx=lite?14:70, nz=lite?5:16
  const top=mesh.panel(nx,nz,cloth.chute)
  const base=mesh.panel(nx,nz,cloth.under,0xffffff,true)
  const mouth=mesh.panel(nx,1,cloth.mouth)
  const left=mesh.panel(1,nz,cloth.chute)
  const right=mesh.panel(1,nz,cloth.chute)
  const a=v3(),b=v3(),container=v3()
  const shape={}
  let floor
  function point(out,u,v,face=-1) {
    const {fall,emerge,slack}=shape
    foilPoint(out,shape,u,v,face)
    if(emerge<1)out.lerp(container,1-emerge)
    // Let the unpressurised fabric settle against the same triangles as
    // the feet. The wing is still carrying load when it starts to tip.
    if(fall) {
      const ground=restingSurface(floor,out)
      out.y=Math.max(ground+(face>0?-.959:-.974),out.y+slack*ground)
    }
    return out
  }
  function update(g,body) {
    const {q,land}=g
    floor=g.floor
    const t=g.t-Math.max(0,land-2.2)
    const steer=g.steer*(1-smooth(.32,1.61,land))
    const flare=g.flare*(1-smooth(.36,1.51,land))
    foilFrame(shape,q,t,steer,flare,smooth(.047,2.05,land))
    container.set(.035,.172,.027).applyQuaternion(body.quaternion).add(body.position)
    for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++) {
      point(a,i/nx,j/nz,1)
      point(b,i/nx,j/nz,-1)
      top(i,j,a.x,a.y,a.z)
      base(i,j,b.x,b.y,b.z)
      if(j===0) {
        mouth(i,0,a.x,a.y,a.z)
        mouth(i,1,b.x,b.y,b.z)
      }
      if(i===0||i===nx) {
        const close=i===0?left:right
        close(0,j,a.x,a.y,a.z)
        close(1,j,b.x,b.y,b.z)
      }
    }
  }
  return {point,update}
}

function riser(mesh) {
  const set=mesh.panel(2,9,cloth.web)
  return (a,b,side,fore,drop) => {
    for(let i=0;i<=9;i++){
      const u=i/9
      const bend=drop*Math.sin(Math.PI*u)
      const twist=.23*fore+bend*(2.33*u+fore*.44+side*1.34)
      const x=mix(a.x,b.x,u)+side*bend*.079
      const y=mix(a.y,b.y,u)-bend*(.156+.064*fore)
      const z=mix(a.z,b.z,u)+bend*(.041*fore-.073)
      const dx=.017*Math.cos(twist),dz=.017*Math.sin(twist)
      set(0,i,x-dx,y,z-dz)
      set(1,i,x,y,z+.002)
      set(2,i,x+dx,y,z+dz)
    }
  }
}

function cords(floor) {
  const geo=new T.BufferGeometry()
  const positions=new Float32Array(6*168),tint=new Float32Array(6*168)
  const colours=[0xfff6df,0x2c3038,0xfab951].map(c=>new T.Color(c))
  const pos=new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',pos)
  geo.setAttribute('color',new T.BufferAttribute(tint,3).setUsage(T.DynamicDrawUsage))
  geo.boundingSphere=new T.Sphere(v3(),10)
  const lines=new T.LineSegments(geo,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.68}))
  let index=0
  function connect(a,b,k=0) {
    a.toArray(positions,index)
    b.toArray(positions,index+3)
    colours[k].toArray(tint,index)
    colours[k].toArray(tint,index+3)
    index+=6
  }
  const c=v3(),d=v3()
  function drape(a,b,drop,k=0) {
    if(!drop)return connect(a,b,k)
    // Once unloaded the suspension lines sag, then drag along the ground.
    const bow=drop*(.151+.133*a.distanceTo(b))
    c.copy(a)
    for(let i=1;i<4;i++){
      const u=i/4
      d.lerpVectors(a,b,u)
      d.x+=.053*drop*Math.sin(4.6*u+a.x)
      d.y=Math.max(restingSurface(floor,d)-.97,d.y-4*u*(1-u)*bow)
      connect(c,d,k)
      c.copy(d)
    }
    connect(c,b,k)
  }
  function refresh() {
    pos.needsUpdate=geo.attributes.color.needsUpdate=true
    geo.setDrawRange(0,index/3)
    index=0
  }
  return {lines,connect,drape,refresh}
}

export function pilotChute(fabric,f,lite=false) {
  const cap=new Skin(fabric)
  const n=lite?16:48
  const section=[[-.139,.274],[-.121,.30],[-.093,.312],[-.036,.325],[.036,.311],
    [.109,.273],[.167,.202],[.192,.134],[.219,.043],[.211,.026]]
  const silk=cap.panel(n,section.length-1,cloth.cap)
  const skirt=[]
  for(let i=0;i<=n;i++){
    const theta=i*TAU/n,x=Math.sin(theta),y=Math.cos(theta)
    const puff=Math.abs(Math.sin(theta*4))
    section.forEach(([z,r],j)=>{
      const bulge=.026*puff*Math.sin(Math.PI*(j+.5)/section.length)
      silk(i,j,x*(r+bulge),y*(r+bulge),z+bulge)
    })
    if(i<n&&i%(n/8)===0)skirt.push(v3(x*.274,y*.274,-.139))
  }
  cap.bead(0,0,.204,.035,.035,.02,f.ink)
  cap.bead(0,0,.223,.041,.041,.029,f.signal)
  return {cap:cap.seal(),skirt}
}

export function canopy(f,lite) {
  const root=new T.Group()
  const fabric=f.material.clone()
  const mesh=new Skin(fabric)
  const foil=parafoil(mesh,lite)
  let floor
  const {lines,connect,drape,refresh}=cords((x,z)=>floor(x,z))
  const webbing=Array.from({length:4},()=>riser(mesh))
  const handles=[strap(mesh,.009,f.signal,cloth.flat),strap(mesh,.009,f.signal,cloth.flat)]
  const slider=mesh.panel(6,3,cloth.cap)
  const {cap,skirt}=pilotChute(fabric,f,lite)
  const tape=new Skin(fabric)
  const hem=tape.panel(1,6,cloth.flat,f.signal)
  root.add(mesh.seal(10),cap,lines,tape.seal(10))
  const start=v3(),end=v3(),knot=v3(),a=v3(),b=v3(),top=v3(),hand=v3(),line=v3()
  const sliderCorners=[v3(),v3(),v3(),v3()],slack=v3()
  const grip=v3(),pack=v3(),normal=v3(0,0,1)
  function update(g,body,wings,helmetView) {
    const {q,land}=g
    floor=g.floor
    const t=g.t-Math.max(0,land-2.2)
    const drop=smooth(.47,1.83,land)
    const settled=smooth(.69,1,drop)
    lines.material.opacity=.68-.42*drop
    const on=q>.56
    mesh.visible=on
    if(on) {
      foil.update(g,body)
      const extended=smooth(.65,1.04,q)
      const slide=smooth(.87,1.75,q)
      const grab=smooth(1.18,1.554,q)
      for(let handIndex=0;handIndex<2;handIndex++){
        const side=handIndex*2-1
        const limb=side<0?wings.left:wings.right
        hand.copy(limb.grip).applyQuaternion(body.quaternion).add(body.position)
        for(let edge=0;edge<2;edge++){
          const index=handIndex*2+edge
          const fore=edge*2-1
          start.set(.126*side,.018+.053*fore,-.525).applyQuaternion(body.quaternion).add(body.position)
          end.set(.288*side,1.216,fore*.096-.067+body.position.z)
          if(drop) {
            slack.set(.32*side-.11,-.087,.36+fore*.07+body.position.z)
            slack.y+=floor(slack.x,slack.z)
            end.lerp(slack,drop)
          }
          end.lerp(start,1-extended)
          // The helmet lens has its own risers aligned with the near gloves.
          webbing[index](helmetView?end:start,end,side,fore,helmetView?0:drop)
          foil.point(top,handIndex ? .774 : .226,edge ? .81 : .136)
          knot.lerpVectors(end,top,mix(.81,.074,slide))
          if(drop) {
            const ground=floor(knot.x,knot.z)-.969
            knot.y=mix(Math.max(ground,knot.y-.79*drop),ground,settled)
          }
          sliderCorners[index].copy(knot)
          drape(end,knot,drop,1)
          for(let k=0;k<4;k++) {
            const u=.5+side*(.5-k/7)
            foil.point(a,u,edge ? .736 : .117)
            foil.point(b,u,edge ? .87 : .29)
            line.lerpVectors(knot,a,.75)
            if(drop)line.y=Math.max(floor(line.x,line.z)-.98,line.y-.23*drop)
            drape(knot,line,drop)
            connect(line,a)
            connect(line,b)
          }
          if(edge) {
            b.lerpVectors(end,hand,grab)
            start.lerpVectors(b,knot,.15)
            handles[handIndex](helmetView?start:b,start)
            if(!helmetView)drape(start,knot,drop,2)
            foil.point(line,.5+side*.38,.986)
            line.lerp(knot,.29)
            drape(knot,line,drop,2)
            for(let k=0;k<=3;k++){
              foil.point(a,.5+side*(.5-k/14),.993)
              connect(line,a)
            }
          }
        }
      }
      for(let j=0;j<=3;j++) {
        a.lerpVectors(sliderCorners[0],sliderCorners[1],j/3)
        b.lerpVectors(sliderCorners[2],sliderCorners[3],j/3)
        for(let i=0;i<=6;i++){
          line.lerpVectors(a,b,i/6)
          const sag=Math.sin(Math.PI*i/6)
          line.y+=sag*(.037+.009*Math.sin(4*t+i)-.11*drop)
          if(drop) {
            // The slider loses its upward bow and gathers along the lines.
            const fold=Math.sin(i*2.13+.77*j)
            line.z+=sag*drop*.046*fold
            line.y=Math.max(floor(line.x,line.z)-.969+.014*fold,line.y)
          }
          slider(i,j,line.x,line.y,line.z)
        }
      }
      mesh.refresh()
    }
    // Track the fist until it opens. Air catches the pilot chute and
    // takes the slack out of the bridle before pulling the main free.
    cap.visible=q>.226
    tape.visible=q>.256&&q<1.46
    if(cap.visible) {
      grip.copy(wings.right.grip).applyQuaternion(body.quaternion).add(body.position)
      pack.set(.122,.175,.177).applyQuaternion(body.quaternion).add(body.position)
      const fling=smooth(.361,.734,q),arc=4*fling*(1-fling)
      const fill=smooth(.323,.551,q),trail=smooth(.692,1.024,q)
      const collapse=smooth(.864,1.389,q)
      const size=(.126+.874*fill)*(1-.63*collapse)*(1-.22*drop)
      cap.scale.set(size,size*(1-.38*drop),size*(1+.39*arc-.53*drop))
      cap.position.set(1.07+.14*Math.sin(t*7),3.23,2.47)
      cap.position.lerp(grip,1-fling)
      cap.position.x+=.592*arc
      cap.position.y+=.209*arc+.052*(1-fling)
      cap.position.z-=.188*arc
      if(on) {
        foil.point(a,.5,.52,1)
        const rise=smooth(1.278,.844,q)
        const snatch=smooth(.834,1.045,q)*smooth(1.469,1.045,q)
        b.copy(a).add(line.set(.23*Math.sin(4*t)+.274*rise,.28+1.14*rise-.49*snatch,1.97-.582*rise-.72*snatch))
        if(drop) {
          b.z-=drop
          const ground=restingSurface(floor,b)-.913
          b.y=Math.max(ground,mix(b.y,ground,settled))
        }
        cap.position.lerp(b,trail)
        cap.position.y+=.547*smooth(.643,.822,q)*smooth(.956,.822,q)
        pack.lerp(a,smooth(.56,.691,q))
      }
      const distance=top.subVectors(cap.position,pack).length()
      top.multiplyScalar(1/(distance||1))
      cap.quaternion.setFromUnitVectors(normal,top)
      cap.rotateZ(t*1.68)
      if(settled) {
        // Rest the rim on the slope regardless of how the bridle twisted.
        const verts=cap.geometry.attributes.position
        let gap=Infinity
        for(let i=0;i<verts.count;i+=3) {
          line.fromBufferAttribute(verts,i).multiply(cap.scale).applyQuaternion(cap.quaternion).add(cap.position)
          gap=Math.min(gap,line.y+1-floor(line.x,line.z))
        }
        cap.position.y+=(.008-gap)*settled
      }
      knot.copy(cap.position).addScaledVector(top,-Math.min(distance*.82,size*.344))
      for(const edge of skirt){
        line.copy(edge).multiply(cap.scale).applyQuaternion(cap.quaternion).add(cap.position)
        connect(line,knot,1)
      }
      a.copy(pack)
      const loose=.072*smooth(.22,.314,q)*smooth(.545,.318,q)+.16*drop
      const width=.011*smooth(.256,.336,q)*smooth(1.46,.936,q)
      for(let i=0;i<=6;i++){
        const u=i/6
        b.lerpVectors(pack,knot,u)
        b.y-=loose*Math.sin(Math.PI*u)
        b.z+=loose*Math.sin(2*Math.PI*u)
        if(drop)b.y=Math.max(floor(b.x,b.z)-.977,b.y)
        if(i)connect(a,b,1)
        if(tape.visible){
          const dx=width*Math.cos(3.5*u+6*q),dy=width*Math.sin(3.5*u+6*q)
          hem(0,i,b.x-dx,b.y-dy,b.z)
          hem(1,i,b.x+dx,b.y+dy,b.z)
        }
        a.copy(b)
      }
      if(tape.visible)tape.refresh()
    }
    refresh()
  }
  return {root,update}
}
