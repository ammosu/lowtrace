import * as T from 'three'
import { clamp, mix, smooth,random } from './math.js'

// Radiances are fed to a floating-point camera buffer. Colour conversion
// and the shoulder of the response curve are applied once, at the lens.
export const skies=[
  {sun:[-.795,.825,.614],beam:0xffefd4,power:4.9,sky:0xa7c8ff,bounce:0x827c84,fill:.93,
    zenith:0x073579,horizon:0xa4d3f2,fog:0xa7c2dc,density:.000264,exposure:1.08},
  {sun:[-.46,.245,-.85],beam:0xffc38b,power:3.45,sky:0xafc7fc,bounce:0x927674,fill:.72,
    zenith:0x183476,horizon:0xffd2ad,fog:0xd8b6bc,density:.000318,exposure:1.18},
  {sun:[.55,.52,-.6],beam:0xe6efff,power:3.14,sky:0x91abc5,bounce:0x848895,fill:1.16,
    zenith:0x344465,horizon:0xc7d5df,fog:0x8ca0b0,density:.00046,exposure:1.07},
  {sun:[-.55,.46,.68],beam:0xffb56e,power:6.7,sky:0x97b8e9,bounce:0x8e6c70,fill:.84,
    zenith:0x174785,horizon:0xffcb93,fog:0xccaca3,density:.000332,exposure:1.24},
  {sun:[-.37,.71,.69],beam:0xfff6eb,power:4.28,sky:0x94c5ff,bounce:0x99a3bf,fill:1.14,
    zenith:0x042456,horizon:0xaadafd,fog:0xaec8df,density:.000275,exposure:1.09}
]

// All lit objects, including custom foliage, traverse the same column of air.
function installAir(){
  if(T.ShaderChunk.fog_pars_vertex.includes('airRay'))return
  T.ShaderChunk.fog_pars_vertex+=`
    #ifdef USE_FOG
      varying vec3 airRay;
    #endif
  `
  T.ShaderChunk.fog_vertex+=`
    #ifdef USE_FOG
      airRay = (vec4(mvPosition.xyz,0.)*viewMatrix).xyz;
    #endif
  `
  T.ShaderChunk.fog_pars_fragment+=`
    #ifdef USE_FOG
      varying vec3 airRay;
    #endif
  `
  T.ShaderChunk.fog_fragment=`
    #ifdef USE_FOG
      {
      float airAltitude = cameraPosition.y + airRay.y*.52;
      float airDist = max(0.,length(airRay)-14.);
      float haze = mix(.89,.235,smoothstep(90.,2510.,airAltitude));
      float horizon = clamp(airRay.y/max(airDist,1.),-.5,.5);
      // Moist air settles on the valley floor. The upper half of a peak
      // stands out against the sky even when its foot is deep in haze.
      float lift = smoothstep(180.,1480.,airAltitude)*smoothstep(.028,.34,horizon);
      float extinction = airDist*fogDensity*haze*(.78-.27*lift+.16*smoothstep(500.,5000.,airDist));
      vec3 tint = fogColor * mix(vec3(.92,.936,.969),vec3(.52,.77,1.11),smoothstep(250.,2560.,airAltitude));
      float thin=smoothstep(1150.,2610.,cameraPosition.y);
      float remote=smoothstep(600.,4600.,airDist);
      // Seen through very little moisture, the distant ridges are deep
      // blue silhouettes. Looking down through the inversion is paler.
      float highColumn=thin*mix(.51,1.,smoothstep(-.47,-.09,horizon));
      tint*=mix(vec3(1.),vec3(.27,.33,.46),highColumn);
      tint*=1.-.74*max(horizon,0.);
      // The foreground air is clearest looking across the valley.
      // Where a high buttress cuts off the sun, the first kilometre
      // is lit predominantly by blue skylight.
      float lower=(1.-smoothstep(920.,1920.,cameraPosition.y))*(1.-smoothstep(2900.,6100.,airDist));
      float shade=1.-smoothstep(.013,.31,dot(gl_FragColor.rgb,vec3(.226,.683,.091)));
      tint*=mix(vec3(1.),mix(vec3(.69,.8,.96),vec3(.209,.309,.503),shade),lower);
      extinction*=mix(1.,.68,lower);
      extinction*=mix(1.,.89,thin*remote);
      float outer=smoothstep(4200.,17600.,airDist);
      extinction*=1.+.6*thin*outer;
      tint*=mix(vec3(1.),vec3(.73,.97,1.06),outer*thin);
      vec3 amount=1.-exp(-extinction*vec3(.81,.96,1.12));
      gl_FragColor.rgb=mix(gl_FragColor.rgb,tint,amount);
      }
    #endif
  `
}

const domeVertex=`
  varying vec3 ray;
  void main(){
    ray=position;
    gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
    gl_Position.z=gl_Position.w;
  }
`
const domeFragment=`
  uniform vec3 zenith,horizon,sun,beam;
  uniform float opacity;
  uniform sampler2D grain;
  varying vec3 ray;
  float fbm(vec2 st) {
    vec2 u=st;
    vec2 n=texture2D(grain,u).rg;
    vec2 p=texture2D(grain,u*3.87).rg;
    return (n.r+n.g*.49+p.r*.23+p.g*.125)/1.845;
  }
  void main(){
    vec3 dir=normalize(ray);
    float h=max(0.,dir.y);
    float cosTheta=dot(dir,sun);
    float angular=length(dir-sun);
    float high=smoothstep(0.,3000.,cameraPosition.y);
    vec3 base=mix(zenith*vec3(1.15,1.33,1.47),zenith*vec3(.21,.27,.37),high);
    vec3 band=mix(horizon,vec3(.021,.142,.418),high*.85*(1.-opacity));
    vec3 color=mix(band,base,1.-exp(-h*(6.2+high*10.8)));
    color=mix(color,horizon,(.72-.53*high)*exp(-h*43.));
    // Wind-combed high cirrus, thinning towards the horizon.
    vec2 q=dir.xz/(.047+h)*vec2(.009,.021);
    q+=cameraPosition.xz*.000002+vec2(.41,.59);
    vec2 low=texture2D(grain,q*.28).ra;
    float field=fbm(q+(low-.5)*.008);
    float streak=fbm(q*vec2(2.9,5.1)+(field-.5)*.006);
    float cloud=field*.67+streak*.22+low.g*.11;
    float coverage=smoothstep(.56-.33*opacity,.79-.24*opacity,cloud);
    float smoke=coverage*smoothstep(.014,.26,h)*mix(.128*(1.-.69*high),.95,opacity);
    vec3 vapour=mix(vec3(.77,.84,.96),vec3(.054,.079,.13)*(.42+1.48*streak),opacity);
    color=mix(color,vapour,smoke);
    if(opacity>.0){
      float veil=smoothstep(-.052,.182,h+field*.054+low.r*.048-.059);
      vec3 rim=mix(vec3(.311,.405,.548),vec3(.809,.75,.69),pow(max(0.,cosTheta),7.));
      vec3 rain=vec3(.055,.088,.155)*(.39+.92*field);
      color=mix(rim,rain+vec3(.051,.083,.11)*cloud,veil);
    }
    float halo=.003/(.005+angular*angular)+.068*pow(max(cosTheta,0.),5.);
    color+=beam*halo*(1.-opacity*.8);
    color+=beam*(1.-smoothstep(.009,.014,angular))*10.*(1.-.95*opacity);
    gl_FragColor=vec4(color,1.);
  }
`

export function noiseMap(size=256) {
  const rng=random(694103)
  const data=new Uint8Array(size*size*4)
  for(let i=0;i<data.length;i++)data[i]=rng()*256
  const t=new T.DataTexture(data,size,size,T.RGBAFormat)
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.generateMipmaps=true
  t.minFilter=T.LinearMipmapLinearFilter
  t.magFilter=T.LinearFilter
  t.needsUpdate=true
  return t
}

export function createSky(scene,sun,ambient) {
  installAir()
  scene.background=null
  scene.fog=new T.FogExp2(0xa7c2dc,.000265)
  const direction=new T.Vector3()
  const uniforms={
    zenith:{value:new T.Color()},horizon:{value:new T.Color()},
    sun:{value:direction},beam:{value:sun.color},opacity:{value:0},
    grain:{value:noiseMap(192)}
  }
  const mesh=new T.Mesh(new T.SphereGeometry(100,32,16),
    new T.ShaderMaterial({uniforms,vertexShader:domeVertex,fragmentShader:domeFragment,
      side:T.BackSide,depthWrite:false,fog:false}))
  mesh.frustumCulled=false
  mesh.renderOrder=100
  scene.add(mesh)
  function set(index) {
    const preset=skies[index]
    const {zenith,horizon,beam,power,sky,bounce,fill,fog,density}=preset
    uniforms.zenith.value.set(zenith)
    uniforms.horizon.value.set(horizon)
    uniforms.opacity.value=index===2?1:0
    direction.fromArray(preset.sun).normalize()
    sun.color.set(beam)
    sun.intensity=power
    ambient.color.set(sky)
    ambient.groundColor.set(bounce)
    ambient.intensity=fill
    scene.fog.color.set(fog)
    scene.fog.density=density
  }
  set(0)
  return {set,direction}
}
