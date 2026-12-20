import * as T from 'three'
import { clamp,smooth } from './math.js'
import { contactShade, createOcclusion } from './occlusion.js'
import { createClouds } from './clouds.js'
import { skies } from './atmosphere.js'

const vertex=`
  varying vec2 coord;
  void main(){
    coord=uv*2.-1.;
    gl_Position=vec4(position.xy,0.,1.);
  }
`
const fragment=`
  varying vec2 coord;
  uniform sampler2D picture;
  uniform sampler2D cloudPicture;
  uniform vec2 cloudPixel;
  uniform sampler2D surfaceDepth;
  uniform vec2 clipPlane;
  uniform float mist;
  uniform vec3 rain;
  uniform vec2 optic;
  uniform vec4 flow;
  uniform vec2 sunPos;
  uniform vec3 toneTint;
  uniform float aspect,blur,exposure,star,closePass,fringe;
  uniform int quality;

  ${contactShade}
  vec4 vapour(vec2 uv,float depth){
    // Reconstruct the half-size volume while excluding taps across
    // a mountain silhouette. At low quality use hardware filtering.
    vec4 mid=textureLod(cloudPicture,uv,0.);
    if(depth<32.)return mid;
    if(quality==0){
      // Half-texel diagonals cancel both alternations of the 2×2
      // volume pattern at any subpixel phase on the sparse preset.
      vec2 a=cloudPixel*vec2(.5,.5);
      vec2 b=cloudPixel*vec2(-.5,.5);
      return .25*(textureLod(cloudPicture,uv+a,0.)+textureLod(cloudPicture,uv-a,0.)+
        textureLod(cloudPicture,uv+b,0.)+textureLod(cloudPicture,uv-b,0.));
    }
    vec2 grid=uv/cloudPixel-.5;
    vec4 sum=vec4(0.);
    float mass=0.;
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
      vec2 site=floor(grid+.5)+vec2(float(i),float(j));
      vec2 delta=grid-site;
      vec2 tap=(site+.5)*cloudPixel;
      float z=textureLod(surfaceDepth,tap,0.).r;
      float s=clipPlane.x*clipPlane.y/(clipPlane.y-z*(clipPlane.y-clipPlane.x));
      float h=abs(s-depth)/max(74.,depth*.22);
      float weight=exp2(-1.04*dot(delta,delta))/(1.+h*h);
      sum+=weight*textureLod(cloudPicture,tap,0.);
      mass+=weight;
    }
    return mass<.01?mid:sum/mass;
  }
  vec3 aperture(vec2 p,float r){
    // Eight narrow rays with offset diffraction, plus a faint ring.
    vec2 q=abs(p);
    float a=min(q.x,q.y);
    float b=abs(q.x-q.y)*.7071;
    float streak=(.65*exp(-a*280.)+.42*exp(-b*190.))*exp(-r*8.3);
    float wash=.006/(.02+r*r);
    return vec3(1.,.965,.89)*(streak+wash);
  }
  float ghost(vec2 xy,float pos,float size,float rim) {
    float dist=length((xy+sunPos*pos)*vec2(aspect,1.))/size;
    return (1.-smoothstep(.86,1.,dist))*(1.-rim*(1.-smoothstep(.45,1.,dist)));
  }
  // Water on the glass refracts the scenery. A bead grows, holds,
  // then runs with the airflow. Keep the sight line clear.
  vec4 bead(vec2 p,vec2 screen) {
    vec2 tile=mat2(.934,.358,-.358,.934)*p*4.74+vec2(7.27,9.3);
    vec2 index=floor(tile);
    vec3 hash=fract(vec3(index.xyx)*vec3(.221,.192,.195));
    hash+=dot(hash,hash.yzx+19.19);
    vec3 noise=fract((hash.xxy+hash.yzz)*hash.zyx);
    float phase=fract(rain.x*(.32+.21*noise.g)+noise.r*1.92);
    float flow=smoothstep(.55,1.,phase);
    float along=mix(-1.,noise.g>.42?1.:-1.,rain.z);
    vec2 run=vec2(.054+(noise.g-.5)*.068,along*(.128+.061*rain.z))*flow;
    vec2 centre=fract(noise.yz*vec2(41.4,18.9)+noise.xy*5.12);
    vec2 q=mat2(.934,-.358,.358,.934)*(fract(tile)-.5-(centre-.5)*vec2(.54,.44)-run);
    q.y/=1.+.47*flow;
    float rad=(.019+.082*noise.r*noise.r)*(.67+.49*smoothstep(.07,.83,phase));
    vec2 u=q/rad;
    u.x+=.072*u.y*u.y;
    float d=dot(u,u);
    float age=smoothstep(.01,.094,phase)*(1.-smoothstep(.74,1.,phase));
    float edge=smoothstep(.48,.92,length(screen));
    float amount=age*edge*rain.y*(1.-smoothstep(.68,1.25,d))*smoothstep(.39,.79,noise.b);
    float light=1.-smoothstep(.006,.26,dot(u+vec2(.26,-.55),u+vec2(.26,-.55)));
    vec2 offset=-q*vec2(1./aspect,1.)*amount*.24;
    return vec4(offset,amount*light*.206,amount*(.13+.32*d));
  }
  float film(float x) {
    // A shallow toe, linear mids and a highlight shoulder.
    return x*(1.65*x+.30)/(x*(1.56*x+.50)+.14);
  }
  void main(){
    vec2 raw=coord;
    vec2 radial=raw*vec2(aspect,1.);
    float r2=dot(radial,radial)/(1.+aspect*aspect);
    vec2 xy=raw*(optic.x+optic.y*r2);
    vec4 water=vec4(0.);
    if(rain.y>.001)water=bead(radial,raw);
    vec2 uv=clamp(.5+.5*xy+water.xy,0.,1.);
    vec3 color=texture2D(picture,uv).rgb;
    float z=texture2D(surfaceDepth,uv).r;
    float linearDepth=clipPlane.x*clipPlane.y/(clipPlane.y-z*(clipPlane.y-clipPlane.x));
    if(quality>0) {
      // Lens movement vanishes at the direction of travel. Keep the
      // foreground pilot sharp and roll off at the edges of the frame.
      float surround=smoothstep(.12,1.,length(raw));
      float open=smoothstep(flow.w,flow.w+1.14,linearDepth);
      vec2 drag=(flow.xy+xy*flow.z)*(surround*open/max(linearDepth,.37));
      drag*=min(1.,.019/(.00001+length(drag*vec2(aspect,1.))));
      vec2 stroke=drag+xy*(blur*.28*r2*r2+.00071*r2);
      vec3 p0=texture2D(picture,uv-stroke*.47).rgb;
      vec3 p1=texture2D(picture,uv-stroke*.234).rgb;
      vec3 p2=texture2D(picture,uv+stroke*.234).rgb;
      vec3 p3=texture2D(picture,uv+stroke*.47).rgb;
      vec3 average=p0+p1+p2+p3;
      if(quality>1&&dot(stroke,stroke)>.000008){
        average+=texture2D(picture,uv-stroke*.35).rgb+texture2D(picture,uv-stroke*.117).rgb;
        average+=texture2D(picture,uv+stroke*.117).rgb+texture2D(picture,uv+stroke*.35).rgb;
        color=(average+color*2.25)/10.25;
      }else color=(average+color*1.86)/5.86;
      color+=vec3(p3.r-p0.r,0.,p0.b-p3.b)*.062*fringe;
    }
    if(contactPower>.001&&linearDepth<760.)color*=darken(uv,linearDepth);
    if(mist>.001){
      vec4 cloud=vapour(uv,linearDepth);
      cloud*=mist*smoothstep(12.,52.,linearDepth);
      color=color*(1.-cloud.a)+cloud.rgb;
    }
    if(star>.01) {
      vec2 delta=(xy-sunPos)*vec2(aspect,1.);
      float d=length(delta);
      float hot=texture2D(picture,clamp(.5+.5*sunPos,0.,1.)).r;
      float visible=smoothstep(.84,2.6,hot)*(1.-texture2D(cloudPicture,clamp(.5+.5*sunPos,0.,1.)).a*mist);
      vec3 ghosts=ghost(xy,.42,.113,.91)*vec3(.061,.073,.045)
        +ghost(xy,.53,.061,.49)*vec3(.041,.037,.11)
        +ghost(xy,1.2,.174,.93)*vec3(.085,.021,.048);
      color+=visible*star*(aperture(delta,d)+ghosts);
    }
    color=color*(1.-water.w)+vec3(.77,.89,1.)*water.z;
    color*=toneTint*exposure*(1.-.27*r2*r2);
    color=max(color-.004,0.);
    color=vec3(film(color.r),film(color.g),film(color.b));
    color=mix(vec3(dot(color,vec3(.2126,.7152,.0722))),color,1.065);
    color+=vec3(.012,.004,.001)*smoothstep(.5,1.,color.r);
    color+=vec3(.004,.008,.014)*(1.-smoothstep(0.,.43,color.b));
    float band=pow(max(abs(raw.x),abs(raw.y)),9.);
    color+=closePass*band*vec3(.054,.021,.002);
    gl_FragColor=vec4(max(vec3(0.),color),1.);
    #include <colorspace_fragment>
    // Stable one-code-value dither keeps the blue gradient from banding.
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    gl_FragColor.rgb+=(grain-.5)*.0036;
  }
`

export function createLens(renderer) {
  const hdr=renderer.extensions.has('EXT_color_buffer_float')
  const target=new T.WebGLRenderTarget(1,1,{type:hdr?T.HalfFloatType:T.UnsignedByteType,depthBuffer:true})
  target.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType)
  const occlusion=createOcclusion(vertex,target.depthTexture)
  const clouds=createClouds(hdr,vertex,target.depthTexture)
  const scene=new T.Scene(),flat=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const uniforms={
    shade:{value:occlusion.target.texture},shadePixel:{value:occlusion.pixel},contactPower:{value:0},
    picture:{value:target.texture},cloudPicture:{value:clouds.target.texture},cloudPixel:clouds.pixel,
    surfaceDepth:{value:target.depthTexture},clipPlane:{value:new T.Vector2()},mist:{value:1},aspect:{value:1},optic:{value:new T.Vector2()},
    flow:{value:new T.Vector4()},rain:{value:new T.Vector3()},fringe:{value:1},blur:{value:0},quality:{value:2},exposure:{value:1},
    sunPos:{value:new T.Vector2()},star:{value:0},toneTint:{value:new T.Vector3(1,1,1)},closePass:{value:0}
  }
  const mat=new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:fragment,
    depthWrite:false,depthTest:false})
  const screen=new T.Mesh(new T.PlaneGeometry(2,2),mat)
  screen.frustumCulled=false
  scene.add(screen)
  const sun=new T.Vector3(),focus=new T.Vector2(),direction=new T.Vector3()
  let stats={}
  renderer.info.autoReset=false
  function resize(quality) {
    renderer.getDrawingBufferSize(focus)
    target.samples=quality===2||quality===0&&matchMedia('(pointer:coarse)').matches?2:0
    target.setSize(focus.x,focus.y)
    clouds.resize(focus.x,focus.y,quality)
    occlusion.resize(focus.x,focus.y)
  }
  function render(world,camera,s,settings,dir,cam) {
    const {distortion,quality,light}=settings
    const u=uniforms
    u.quality.value=quality
    u.optic.value.set(1-.34*distortion,.34*distortion)
    u.aspect.value=camera.aspect
    const wet=light===2?smooth(2370,1400,s.y)*Math.min(1,settings.shake*2.5):0
    u.rain.value.set(s.t,wet,smooth(14,57,s.speed))
    u.blur.value=.022*smooth(17,69,s.speed)*(.25+.75*smooth(31,2,s.agl))*settings.shake
    u.exposure.value=skies[light].exposure
    u.closePass.value=smooth(9,1,s.agl)*smooth(25,55,s.speed)
    u.fringe.value=distortion*1.3
    renderer.info.reset()
    renderer.setRenderTarget(target)
    renderer.render(world,camera)
    u.clipPlane.value.set(camera.near,camera.far)
    // Relative motion of a stationary point, projected in the lens shader
    // using its depth. Unlike frame differencing, this is also correct on
    // individual paused replay frames and straight after a camera cut.
    const mounted=cam==='helmet'||cam==='chase'||cam==='pole'||cam==='belly'||cam==='hero'
    const shutter=mounted&&s.phase==='flight'?settings.shake*.00591:0
    const v=Math.cos(s.angle)
    direction.set(v*Math.sin(s.heading),-Math.sin(s.angle),-v*Math.cos(s.heading))
      .transformDirection(camera.matrixWorldInverse).multiplyScalar(s.speed*shutter*.5)
    const p=camera.projectionMatrix.elements
    u.flow.value.set(-p[0]*direction.x,-p[5]*direction.y,-direction.z,
      cam==='helmet'?.78:cam==='chase'?3.2:cam==='pole'||cam==='hero'?2.39:2.75)
    u.contactPower.value=hdr&&quality===2?(settings.occlusion??1):0
    if(u.contactPower.value>.001) {
      screen.material=occlusion.material
      occlusion.update(camera)
      renderer.setRenderTarget(occlusion.target)
      renderer.render(scene,flat)
      screen.material=mat
    }
    u.mist.value=settings.clouds??1
    if(u.mist.value>.001){
      screen.material=clouds.material
      clouds.update(camera,dir,s.t,light)
      renderer.setRenderTarget(clouds.target)
      renderer.render(scene,flat)
      screen.material=mat
    }
    sun.copy(dir).applyMatrix3(new T.Matrix3().setFromMatrix4(camera.matrixWorldInverse))
    const k=-1/Math.min(-.01,sun.z)
    const px=sun.x*k*camera.projectionMatrix.elements[0]-camera.projectionMatrix.elements[8]
    const py=sun.y*k*camera.projectionMatrix.elements[5]-camera.projectionMatrix.elements[9]
    u.star.value=sun.z<0&&light!==2?smooth(1,.91,Math.max(Math.abs(px),Math.abs(py))):0
    u.sunPos.value.set(px,py)
    renderer.setRenderTarget(null)
    renderer.render(scene,flat)
    stats={...renderer.info.render}
  }
  return {resize,render,stats:()=>stats}
}
