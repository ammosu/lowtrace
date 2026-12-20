import * as T from 'three'
import { random } from './math.js'
import { skies } from './atmosphere.js'

// A periodic volume of independent lattice values. The texture unit performs
// the trilinear interpolation. The first octave changes on a kilometre scale,
// the last one erodes a few metres from the edges of the vapour.
function lattice(){
  const size=64
  const bytes=new Uint8Array(size**3*2)
  const rand=random(909713)
  for(let i=0;i<bytes.length;i++)bytes[i]=rand()*256
  const tex=new T.Data3DTexture(bytes,size,size,size)
  tex.format=T.RGFormat
  tex.minFilter=tex.magFilter=T.LinearFilter
  tex.wrapR=tex.wrapT=tex.wrapS=T.RepeatWrapping
  tex.needsUpdate=true
  return tex
}

const fragment=`
  varying vec2 coord;
  uniform sampler2D surfaceDepth;
  uniform highp sampler3D cells;
  uniform mat4 inverseLens;
  uniform mat3 eye;
  uniform vec3 observer;
  uniform vec2 planes;
  uniform vec3 keyVector,keyColor,hazeColor;
  uniform float elapsed,storm,sampleCount;
  uniform vec2 pixel;
  float jitter(vec2 p){
    return fract(52.982*fract(dot(p,vec2(.06711,.00584))));
  }

  vec3 shape(vec3 p){
    // Curl the base of the layer. The broad hole above the main gully lets
    // a player see the sunlit face from below. Winds shear the higher edge.
    vec3 q=p+vec3(-3.41,0.,1.96)*elapsed;
    q.x-=.31*(p.y-1900.);
    vec3 z=q*vec3(.000016,.000047,.000016);
    vec2 large=texture(cells,z+vec3(.07,.13,.81)).rg;
    float flank=smoothstep(630.,1780.,abs(p.x)+210.*large.g);
    float opening=1.-smoothstep(2550.,4740.,-p.z);
    float area=max(flank*.78,opening*.42);
    float cap=1760.+(large.r-.45)*307.+large.g*190.;
    float layer=1.-abs(p.y-cap)/(171.+226.*large.g+94.*storm);
    float zone=layer-.28;
    float horizontal=large.r+.37*large.g+area*.39-.968+.178*storm;
    float extent=min(horizontal,zone);
    float crossSlope=length(vec3(p.x*.00086,(p.y-1921.)*.011,(p.z+2184.-p.x*.06)*.0046));
    float veil=1.-smoothstep(.22,1.14,crossSlope);
    float fringe=smoothstep(240.,1220.,abs(p.x)+221.*large.g);
    float ridge=1.-smoothstep(2300.,6700.,-p.z);
    float bank=(fringe*ridge+.57*flank)*smoothstep(0.,.78,ridge+.25*storm);
    // Compact banks hang in the two hanging valleys off the summit. Their
    // upper surfaces break the skyline at unequal heights.
    vec3 a=(q-vec3(-1270.,2230.,-1510.))*vec3(.00108,.0051,.00071);
    vec3 b=(q-vec3(1350.,2190.,-1970.))*vec3(.00116,.0063,.00083);
    // A thicker, lit crown lifts off the far side of the bowl.
    vec3 c=(q-vec3(-2290.,2360.,-2870.))*vec3(.00067,.00238,.00074);
    vec3 d=(q-vec3(2210.,2340.,-2660.))*vec3(.00072,.0028,.000704);
    float split=min(length(a),length(b));
    float tail=min(length(c),length(d));
    float capShape=.78-min(split,tail)+.61*(large.g-.47)+.52*(large.r-.5);
    extent=max(extent,capShape);
    bank=max(bank,smoothstep(-.49,-.04,capShape));
    if(storm>.0){
      // A descending ceiling rolls over the divide and collects above
      // the lower basin. The gap under it stays open through the slot.
      float fall=smoothstep(530.,7950.,-p.z-.28*p.x);
      float centre=4140.-2090.*fall;
      float front=centre+(large.g-.5)*712.+(large.r-.53)*631.;
      float shelf=.687-abs(p.y-front)/(811.+337.*large.r);
      float shape=min(shelf,.167+large.g*.91-large.r*.59);
      float lower=1.-smoothstep(centre+380.,centre+513.,p.y);
      extent=max(extent,shape);
      bank=max(bank,smoothstep(-.51,-.06,shape)*lower);
    }
    return vec3(extent,veil,clamp(bank,0.,1.));
  }
  float density(vec3 p,vec3 mask){
    vec3 q=p+vec3(-3.41,0.,1.96)*elapsed;
    vec2 medium=texture(cells,q*vec3(.000069,.000144,.000069)).rg;
    q+=62.*(medium.r-.5);
    vec2 small=texture(cells,q*.000238).rg;
    vec2 edges=texture(cells,q*.00091).rg;
    float flecks=texture(cells,q*.00251).g-.5;
    float detail=dot(medium-.5,vec2(.59,.29))+dot(small-.5,vec2(.286,.174))
       +dot(edges-.5,vec2(.114,.062))+flecks*.052;
    float core=smoothstep(.021,.42,mask.x+detail*.91)*mask.z;
    float wisp=mask.y*smoothstep(.01,.66,.20+detail*1.7);
    return clamp(core+wisp*.47,0.,1.);
  }

  void main(){
    // Ray and scene depth before the lens pass, in world metres.
    vec4 axis=inverseLens*vec4(coord,0.,1.);
    vec3 viewRay=eye*(axis.xyz/-axis.z);
    vec3 dir=normalize(viewRay);
    float near=planes.x,far=planes.y;
    vec2 uv=coord*.5+.5;
    float depth=texture2D(surfaceDepth,uv).r;
    float ceiling=near*far/(far-depth*(far-near))*length(viewRay);
    float inv=1./(abs(dir.y)<.0001?.0001:dir.y);
    vec2 clip=(vec2(1430.-storm*1420.,2950.+storm*2050.)-observer.y)*inv;
    float start=max(2.,min(clip.x,clip.y));
    float end=min(min(max(clip.x,clip.y),8800.),ceiling);
    gl_FragColor=vec4(0.);
    if(end-start<1.||start>7600.)return;
    float sun=clamp(dot(dir,keyVector)*.5+.5,0.,1.);
    float forward=pow(sun,10.);
    float scatter=.026+forward*.51;
    float offset=jitter(gl_FragCoord.xy);
    if(sampleCount<24.){
      vec2 grid=floor(gl_FragCoord.xy);
      float rank=.5*mod(grid.x+grid.y,2.)+.25*mod(grid.x,2.);
      offset=rank+.25*jitter(floor(grid*.5));
    }
    vec3 fog=vec3(0.);
    float opacity=0.;
    float count=min(sampleCount,7.+(end-start)*.057);
    float last=start;
    for(int i=0;i<52;i++){
      if(float(i)>=count||opacity>.988)break;
      float u=min((float(i)+1.)/count,1.);
      float z=mix(u,u*u,(1.-smoothstep(500.,2400.,start))*.63);
      float next=mix(start,end,z);
      float dt=next-last;
      float shift=sampleCount<24.?fract(offset+float(i)*.381966):offset;
      float travel=mix(last,next,.09+.82*shift);
      last=next;
      vec3 p=observer+dir*travel;
      // A trail of rain lies below the higher banks. It softens a
      // distant spur without turning the whole field into uniform fog.
      if(storm>.5&&travel>192.&&p.y<1530.){
        vec2 sheet=p.xz+vec2(.54,-.17)*p.y-vec2(6.,-3.)*elapsed;
        float drop=texture(cells,vec3(sheet*.000023,.721)).r;
        float cell=texture(cells,vec3(sheet*.000057,.36)).g;
        float streaks=texture(cells,vec3(sheet*.00042,.47)).r;
        float streak=smoothstep(.45,.81,.77*drop+.36*cell+.079*streaks);
        float curtain=streak*smoothstep(192.,690.,travel)*(1.-smoothstep(915.,1530.,p.y));
        float wash=(1.-opacity)*(1.-exp(-curtain*.00072*dt));
        fog+=wash*vec3(.128,.177,.26);
        opacity+=wash;
      }
      vec3 mask=shape(p);
      if(mask.y+mask.z<.001||mask.x<-.53&&mask.y<.01)continue;
      float amount=density(p,mask);
      if(amount<.005)continue;
      float shade=sampleCount<24.?amount:density(p+keyVector*42.,shape(p+keyVector*42.));
      vec3 high=p+keyVector*143.;
      float shadow=density(high,shape(high));
      float path=shade*1.8+shadow*1.42+amount*.34;
      float depth=1.-smoothstep(1610.,2530.,p.y);
      float direct=exp(-path);
      vec3 powder=vec3(.192,.245,.314)*(.89-.41*depth);
      vec3 color=powder+keyColor*(.068+.937*direct+scatter*(.26+.85*direct));
      if(storm>.0){
        float base=4140.-2090.*smoothstep(530.,7950.,-p.z-.28*p.x);
        float ceiling=smoothstep(base-910.,base-480.,p.y);
        vec3 lead=vec3(.018,.032,.064)*(.59+.33*amount);
        lead+=vec3(.58,.73,.94)*direct*direct*(.111+.43*forward);
        float fill=.87*(1.-.6*amount)*smoothstep(base-730.,base+580.,p.y);
        color=mix(color*.42,lead+fill*.082,ceiling);
      }
      color=mix(color,hazeColor*(.7-.401*storm),1.-exp(-.000108*travel));
      float attenuation=1.-exp(-amount*dt*(.012+.006*storm));
      attenuation*=1.-smoothstep(4800.,8700.,travel);
      // A thin pocket can soften the panorama without hiding a nearby rib.
      attenuation*=smoothstep(9.,64.,travel);
      float contribution=(1.-opacity)*attenuation;
      fog+=color*contribution;
      opacity+=contribution;
    }
    gl_FragColor=vec4(fog,opacity);
  }
`

export function createClouds(hdr,vertex,depth){
  const target=new T.WebGLRenderTarget(1,1,{type:hdr?T.HalfFloatType:T.UnsignedByteType,depthBuffer:false})
  const u={
    observer:{value:new T.Vector3()},eye:{value:new T.Matrix3()},planes:{value:new T.Vector2()},
    inverseLens:{value:new T.Matrix4()},cells:{value:lattice()},surfaceDepth:{value:depth},elapsed:{value:0},
    keyVector:{value:new T.Vector3()},keyColor:{value:new T.Color()},hazeColor:{value:new T.Color()},
    storm:{value:0},pixel:{value:new T.Vector2()},sampleCount:{value:36}
  }
  const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
    uniforms:u,depthWrite:false,depthTest:false})
  function resize(width,height,quality) {
    const divisor=[4.4,3.28,2.25][quality]
    target.setSize(Math.ceil(width/divisor),Math.ceil(height/divisor))
    u.pixel.value.set(1/target.width,1/target.height)
    u.sampleCount.value=[21,32,52][quality]
  }
  function update(camera,dir,time,light){
    u.observer.value.copy(camera.position)
    u.eye.value.setFromMatrix4(camera.matrixWorld)
    u.inverseLens.value.copy(camera.projectionMatrixInverse)
    u.planes.value.set(camera.near,camera.far)
    u.elapsed.value=time
    u.keyVector.value.copy(dir)
    u.keyColor.value.set(skies[light].beam)
    u.hazeColor.value.set(skies[light].fog)
    u.storm.value=+(light===2)
  }
  return {material,resize,update,target,pixel:u.pixel}
}
