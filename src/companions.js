import * as T from 'three'
import { createPilot } from './pilot.js'
import { noiseMap } from './atmosphere.js'
import { smooth } from './math.js'

// The continuous strand and its wider billows share one transparent draw.
// Texture coordinates are tied to the instant of emission, so fine curls
// drift with the air while the pilot carries on down the line.
const smokeVertex=`
  attribute vec4 tracer;
  attribute vec2 plume;
  varying vec2 crossSection;
  varying vec2 texturePoint;
  varying vec3 fog;
  uniform float seed;
  void main() {
    vec4 view=modelViewMatrix*vec4(position,1.);
    float age=plume.x;
    float size=plume.y;
    float release=tracer.z;
    vec2 st=tracer.xy;
    float puff=step(.0001,size);
    float dist=length(view.xyz);
    float visibility=smoothstep(2.38+abs(size),7.4+abs(size)*1.42,dist);
    visibility*=1.-smoothstep(165.,360.,dist);
    float focus=length(view.xy)/max(.001,-view.z);
    visibility*=mix(.38,1.,smoothstep(.047,.346,focus));
    visibility*=tracer.w*(1.-smoothstep(.167,.99,age));
    if(puff>.5){
      float turn=release*9.3+age*4.8*seed;
      vec2 curl=vec2(cos(turn),sin(turn));
      st=mat2(curl.x,curl.y,-curl.y,curl.x)*st;
      view.xy+=st*size;
    }
    crossSection=tracer.xy;
    texturePoint=vec2(seed*37.4+tracer.x*4.71,release*141.+age*7.+seed*94.);
    texturePoint+=puff*vec2(release*7.15,tracer.y*3.17);
    fog=vec3(age,puff,visibility);
    gl_Position=projectionMatrix*view;
  }
`
const smokeShader=`
  uniform vec3 pigment,lit;
  uniform sampler2D eddies;
  varying vec2 crossSection;
  varying vec2 texturePoint;
  varying vec3 fog;
  void main(){
    if(fog.z<.004)discard;
    vec4 bank=texture2D(eddies,(texturePoint*.147+fog.x*1.8)/128.);
    vec4 roll=texture2D(eddies,(texturePoint*.511+bank.xy*2.02)/128.);
    vec4 mist=texture2D(eddies,(texturePoint*1.479+roll.yz*2.19)/128.);
    vec4 dust=texture2D(eddies,(texturePoint*4.729+mist.zy*3.22)/128.);
    vec2 warp=(bank.gr-.5)*.57+(roll.ba-.5)*.41+(mist.yz-.5)*.24+(dust.xz-.5)*.14;
    vec2 st=crossSection;
    float cloud=length(st+warp*vec2(1.,fog.y));
    float body=1.-smoothstep(.019,.96,cloud);
    float soft=1.-smoothstep(.61,1.,length(st));
    float density=.33*bank.r+.37*roll.g+.21*mist.b+.09*dust.r;
    float alpha=soft*body*(.143+.86*smoothstep(.239,.733,density));
    alpha*=mix(.65,.58,fog.y)*fog.z*(1.-.39*fog.x);
    float scatter=clamp(.087+.29*warp.x+.343*(roll.r-.5)+.42*(mist.b-.5)+.35*(dust.b-.5)
        +.32*(1.-body)+.095*fog.y,0.,1.);
    vec3 color=mix(pigment,lit,scatter)*(.62+.52*density+.19*bank.b);
    gl_FragColor=vec4(color,alpha);
  }
`

const count=92,rate=34
function plume(side,scene,grain) {
  const mesh=new T.BufferGeometry()
  const attribute=n=>new T.BufferAttribute(new Float32Array(n*6*(count+1)),n).setUsage(T.DynamicDrawUsage)
  const xyz=attribute(3),attrs=attribute(4),shape=attribute(2)
  const faces=[]
  for(let i=1;i<=count;i++){
    const j=i*6
    faces.push(j-6,j,j-5,j-5,j,j+1,j+2,j+3,j+4,j+4,j+3,j+5)
  }
  mesh.setIndex(faces)
  mesh.setAttribute('position',xyz)
  mesh.setAttribute('tracer',attrs)
  mesh.setAttribute('plume',shape)
  const blue=side<0
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,
    uniforms:{
      pigment:{value:new T.Color(blue?0x2551d7:0xf04434)},
      lit:{value:new T.Color(blue?0x92cdff:0xffbc85).multiplyScalar(1.16)},
      eddies:{value:grain},seed:{value:side}
    },
    vertexShader:smokeVertex,fragmentShader:smokeShader
  })
  mat.forceSinglePass=true
  const wake=new T.Mesh(mesh,mat)
  mesh.boundingSphere=new T.Sphere(new T.Vector3(),205)
  wake.frustumCulled=false
  scene.add(wake)
  let compact=false
  wake.onBeforeRender=renderer=>{
    const target=renderer.getRenderTarget()
    compact=target&&Math.max(target.width,target.height)<=1000
  }

  const here=new T.Vector3(),view=new T.Vector3(),normal=new T.Vector3(),prior=new T.Vector3()
  const correction=new T.Vector3()
  let source
  const samples=[]
  function draw(time,tape,ankle,camera){
    wake.visible=time>4.5
    if(!wake.visible)return
    mesh.boundingSphere.center.copy(ankle)
    let used=0,visible=false
    prior.set(0,0,0)
    // Quantise the old parcels to a shared clock. Only the lead point
    // moves with the foot, giving the rolling edges a stable shape in replay.
    const epoch=Math.floor(time*rate)
    if(source!==tape){
      source=tape
      samples.length=0
    }
    for(let i=0;i<=count;i++){
      const tick=epoch+1-i
      const when=i===0?time:tick/rate
      if(when<4.5)break
      // Cache the fixed release positions after they leave the provisional
      // end of the recording. The timestamp also allows arbitrary seeks.
      const slot=tick%count
      let a=samples[slot]
      if(i<4||a?.t!==when){
        a=tape.sample(when)
        if(i>=4)samples[slot]=a
      }
      const on=a.phase==='flight'?smooth(4.5,6,when)*smooth(6930,6790,a.d):0
      const delay=time-when,age=delay*rate/count
      const ch=Math.cos(a.heading),sh=Math.sin(a.heading)
      const ca=Math.cos(a.angle),sa=Math.sin(a.angle)
      const cb=Math.cos(a.bank),sb=Math.sin(a.bank)
      const offset=side*.363,heel=.046-.867*(.053+.132*a.alpha)
      const x=cb*offset+sb*heel,y=cb*heel-sb*offset
      const aft=.867*ca-y*sa
      here.set(a.x+x*ch-aft*sh,a.y+y*ca+.867*sa,-a.d+x*sh+aft*ch)
      if(i===0)correction.copy(ankle).sub(here)
      if(i<=5)here.addScaledVector(correction,1.-smooth(0,.117,delay))

      const phase=when+side*17.13
      const vortex=phase*16.4+delay*1.97*side
      const swirl=delay*(.49+.32*age)
      here.x+=delay*(.24+age*.38)+swirl*(.72*Math.sin(phase*4.3)+.41*Math.sin(vortex))
      here.y+=delay*delay*.268+swirl*(.81*Math.cos(phase*4.94)+.59*Math.sin(1.16*vortex))
      here.z+=swirl*(.45*Math.cos(phase*6.73)-.19)
      const radius=.086+(1.25+.244*delay)*delay
      const width=radius*(1.16+.285*Math.sin(vortex)+.137*Math.cos(phase*23.79))
      normal.set(-sh*ca,sa,ch*ca).cross(view.copy(camera.position).sub(here)).normalize()
      if(normal.dot(prior)<0)normal.negate()
      prior.copy(normal)
      const j=i*6
      for(let k=0;k<2;k++){
        const r=k===0?-1:1
        xyz.setXYZ(j+k,here.x+width*normal.x*r,here.y+width*normal.y*r,here.z+width*normal.z*r)
        attrs.setXYZW(j+k,r,0,when,on)
        shape.setXY(j+k,age,-width)
      }

      // Slightly offset, turning pockets of smoke separate from the
      // continuous wake. Skip half of them at small render resolutions.
      const puff=!compact||tick%2===0
      const size=puff?radius*(1.26+.31*Math.cos(phase*47.1+age*6.8)):0
      const amp=smooth(.021,.206,delay)*on
      const px=here.x+.764*radius*Math.sin(phase*18.71+delay*3.)
      const py=here.y+.741*radius*Math.cos(phase*16.18-delay*2.3)
      const pz=here.z+.46*radius*Math.sin(phase*24.7+delay)
      for(let k=0;k<4;k++){
        xyz.setXYZ(j+2+k,px,py,pz)
        attrs.setXYZW(j+2+k,k%2?1:-1,k>1?1:-1,when,amp)
        shape.setXY(j+2+k,age,size)
      }
      used=i
      visible||=on>.001
    }
    xyz.needsUpdate=attrs.needsUpdate=shape.needsUpdate=true
    mesh.setDrawRange(0,used*12)
    wake.visible=visible&&used>1
  }
  function hide(){
    wake.visible=false
    source=null
    samples.length=0
  }
  return {draw,hide}
}

function pose(p,s,camera){
  const open=s.phase==='opening'?smooth(.1,1.65,s.phaseTime):+(s.phase==='landed'||s.phase==='canopy')
  p.root.position.set(s.x,s.y,-s.d)
  p.root.rotation.set(-s.angle*smooth(.1,1.2,s.t)*(1-open),-s.heading,-s.bank-s.roll,'YXZ')
  p.update(s,'chase',camera)
}

export function companions(scene,ridge){
  let wings,echo
  const ankle=new T.Vector3()
  function pilot(suit){
    const p=createPilot({ridge,suit,lite:true})
    scene.add(p.root)
    return p
  }
  function wingmen(){
    const grain=noiseMap(128)
    return [0,1].map(i=>({
      p:pilot(i+3),smoke:plume(i*2-1,scene,grain)
    }))
  }
  function shade(){
    const p=pilot(1)
    const mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,
      uniforms:{alpha:{value:.45}},
      vertexShader:`
        varying float rim;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          vec3 n=normalMatrix*normal;
          rim=abs(dot(p.xyz,n))*inversesqrt(max(1.e-8,dot(n,n)*dot(p.xyz,p.xyz)));
          gl_Position=projectionMatrix*p;
        }
      `,
      fragmentShader:`
        varying float rim;
        uniform float alpha;
        void main(){
          float edge=1.-smoothstep(.047,.243,rim);
          vec3 shade=mix(vec3(.002,.152,.36),vec3(.008,1.62,2.28),edge);
          float opacity=mix(.65,1.,edge)*(gl_FrontFacing?1.:.64);
          gl_FragColor=vec4(shade,alpha*opacity);
        }
      `
    })
    mat.forceSinglePass=true
    p.root.traverse(child=>{
      if(child.isMesh){
        child.material=mat
        child.castShadow=false
      }
    })
    // At a distance the prone suit can project to a single pixel of
    // height. A small, depth-tested glow keeps it legible on snow and
    // dark rock alike. Fade by angular size so telephoto shots stay clean.
    const glow=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
      depthWrite:false,transparent:true,
      uniforms:{alpha:{value:0}},
      vertexShader:`
        varying vec2 st;
        void main(){
          vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);
          st=position.xy*2.;
          p.xy+=st*vec2(.036,.024)*(-p.z/projectionMatrix[1][1]);
          gl_Position=projectionMatrix*p;
        }
      `,
      fragmentShader:`
        varying vec2 st;
        uniform float alpha;
        void main(){
          float r=length(st);
          float hot=1.-smoothstep(.08,.52,r);
          vec3 tint=mix(vec3(.002,.053,.26),vec3(.025,1.55,2.3),hot);
          gl_FragColor=vec4(tint,alpha*(1.-smoothstep(.32,.98,r)));
        }
      `
    }))
    glow.renderOrder=-1
    p.root.add(glow)
    return {p,mat,glow}
  }
  function update(s,camera,team,ghost){
    if(team){
      wings||=wingmen()
      const pair=team.at(s.t)
      for(let i=0;i<2;i++){
        const a=pair[i],w=wings[i],m=team.members[i]
        w.p.root.visible=Math.hypot(a.x-s.x,a.d-s.d,a.y-s.y)<630
        if(w.p.root.visible){
          pose(w.p,a,camera)
          if(a.phase==='flight'||a.phase==='opening'||(a.phase==='canopy'&&a.phaseTime<.35)){
            w.smoke.draw(a.t,m.tape,w.p.ankle(ankle,m.side),camera)
          }else w.smoke.hide()
        }else w.smoke.hide()
      }
    }else if(wings){
      for(const w of wings){w.p.root.visible=false;w.smoke.hide()}
    }
    if(ghost&&s.t<=ghost.end){
      echo||=shade()
      const frame=ghost.sample(s.t)
      const dist=Math.hypot(s.x-frame.x,s.y-frame.y,s.d-frame.d)
      // A replay camera can approach the ghost from any direction.
      // Dissolve it before it crosses the lens, as well as on overtakes.
      const eye=camera.position
      const range=Math.hypot(eye.x-frame.x,eye.y-frame.y,eye.z+frame.d)
      echo.mat.uniforms.alpha.value=.72*smooth(1.25,3.57,dist)*smooth(290,170,dist)*smooth(1.56,4.52,range)
      echo.p.root.visible=echo.mat.uniforms.alpha.value>.005&&frame.phase==='flight'
      echo.glow.material.uniforms.alpha.value=echo.mat.uniforms.alpha.value*smooth(28,63,range/camera.projectionMatrix.elements[5])
      echo.glow.visible=echo.glow.material.uniforms.alpha.value>.005
      if(echo.p.root.visible)pose(echo.p,frame,camera)
    }else if(echo)echo.p.root.visible=false
  }
  return {update}
}
