import * as T from 'three'
import { CELL, WIDTH, ROWS, X0, D0 } from './relief.js'
import { noiseMap } from './atmosphere.js'
import { mix } from './math.js'
import { cloth } from './pilot-fabric.js'
import { Skin } from './pilot-surface.js'

// The mirror traces the actual common relief. Only fragments on the visor
// pay for it. A logarithmic search covers snow at the pilot's feet and peaks
// kilometres away without capturing a second view of the scene.
const mirror=`
  varying vec3 lensPlace;
  varying vec2 lensUV;
  uniform sampler2D mirrorLand,mirrorGrain;
  uniform vec3 mirrorSun;
  uniform float mirrorSeason,mirrorAGL;

  float altitude(vec3 p){
    vec2 grid=(vec2(p.x,-p.z)-vec2(${X0}.,${D0}.))/${CELL}.;
    vec2 uv=(grid+.5)/vec2(${WIDTH}.,${ROWS}.);
    if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return -1800.;
    return textureLod(mirrorLand,uv,0.).r;
  }

  vec3 reflectedScene(vec3 ray){
    vec3 start=lensPlace;
    // Correct the local clearance where the flight mesh resolves a narrow
    // chute between samples of the distant relief.
    float bed=altitude(start);
    start.y=mix(start.y,bed+max(1.,mirrorAGL+.31),1.-smoothstep(6.,28.,mirrorAGL));
    float nearT=0.,farT=1.4;
    bool found=false;
    for(int i=0;i<25;i++){
      vec3 p=start+ray*farT;
      if(p.y<altitude(p)){found=true;break;}
      nearT=farT;
      farT*=1.433;
    }
    float head=max(dot(ray,mirrorSun),0.);
    float dusk=(mirrorSeason==1.||mirrorSeason==3.)?1.:0.;
    vec3 sky=mix(vec3(.85,.93,1.12),vec3(.016,.08,.27),smoothstep(-.08,.52,ray.y));
    sky+=vec3(1.3,.51,.12)*pow(head,9.);
    sky=mix(sky,vec3(.64,.34,.19),dusk*.61*(1.-smoothstep(.0,.47,ray.y)));
    sky+=vec3(1.6,1.23,.94)*pow(head,260.);
    if(!found)return sky;
    for(int i=0;i<4;i++){
      float t=(nearT+farT)*.5;
      vec3 p=start+ray*t;
      if(p.y<altitude(p))farT=t;
      else nearT=t;
    }
    vec3 p=start+ray*farT;
    vec3 side=vec3(${CELL}.,0.,0.);
    vec3 up=normalize(vec3(altitude(p-side)-altitude(p+side),2.*side.x,
                           altitude(p-side.zyx)-altitude(p+side.zyx)));
    float slope=max(dot(up,mirrorSun),0.);
    float sun=slope*REFLECTED_SUN;
    vec2 textureScale=vec2(.007,.039);
    float fine=textureLod(mirrorGrain,p.xz*.029,clamp(log2(farT*.07),0.,6.)).r;
    vec2 grain=textureLod(mirrorGrain,p.xz*textureScale,clamp(log2(farT*.015),0.,5.)).gb;
    float snow=smoothstep(1090.,1820.,p.y+(grain.g-.5)*235.);
    snow=max(snow,step(3.5,mirrorSeason));
    snow*=smoothstep(.42,.88,up.y+grain.r*.14);
    vec3 rock=mix(vec3(.022,.042,.048),vec3(.181,.179,.118),grain.r);
    vec3 ground=rock*(.3+1.2*sun);
    vec3 ice=mix(vec3(.073,.148,.29),vec3(.93,1.,1.),sun);
    ice*=.71+.28*grain.g+.26*fine;
    ice*=1.-.47*smoothstep(.67,.91,grain.r)*smoothstep(.15,.46,grain.g);
    ground=mix(ground,ice,snow);
    float mist=1.-exp(-farT*.00053);
    return mix(ground,vec3(.67,.79,1.),mist*(.83-.29*dusk));
  }
`

function coating(ridge){
  const source=ridge?.terrain
  const samples=new Uint16Array(source?.length??1)
  if(source)for(let i=0;i<samples.length;i++)samples[i]=T.DataUtils.toHalfFloat(source[i])
  const land=new T.DataTexture(samples,source?WIDTH:1,source?ROWS:1,T.RedFormat,T.HalfFloatType)
  land.magFilter=land.minFilter=T.LinearFilter
  land.needsUpdate=true
  const grain=noiseMap(128)
  const m=new T.MeshStandardMaterial({color:0x080c17,roughness:.19,metalness:.1})
  const clearance={value:4}
  m.userData.clearance=clearance
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{
      mirrorLand:{value:land},mirrorGrain:{value:grain},mirrorAGL:clearance,
      mirrorSun:ridge?.uniforms.sunVector??{value:new T.Vector3(.44,.81,-.39)},
      mirrorSeason:ridge?.uniforms.season??{value:0}
    })
    shader.vertexShader='varying vec3 lensPlace; varying vec2 lensUV;\n'+shader.vertexShader
      .replace('#include <project_vertex>',`
        #include <project_vertex>
        lensPlace=(modelMatrix*vec4(transformed,1.)).xyz;
        lensUV=uv;
      `)
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\n'+mirror.replace('REFLECTED_SUN',ridge?'ridgeLight(p)':'1.'))
      .replace('#include <opaque_fragment>',`
        vec3 view=normalize(vViewPosition);
        vec3 ray=inverseTransformDirection(reflect(-view,normal),viewMatrix);
        vec3 world=reflectedScene(ray);
        if(mirrorSeason==1.||mirrorSeason==3.)world*=vec3(.91,.71,.54);
        if(mirrorSeason==2.)world*=.67;
        float grazing=1.-clamp(dot(view,normal),0.,1.);
        float edge=pow(grazing,1.84);
        vec3 iridium=mix(vec3(.075,.265,.533),vec3(.89,.45,.22),edge);
        float height=lensUV.y;
        float rim=smoothstep(.0,.047,min(height,1.-height));
        float density=(.62+.38*smoothstep(.0,.22,height))*(1.-.69*smoothstep(.53,.99,height));
        outgoingLight=outgoingLight*.39+(world*iridium*density+edge*vec3(.072,.11,.13))*(.54+.46*rim);
        #include <opaque_fragment>
      `)
  }
  m.addEventListener('dispose',()=>{land.dispose();grain.dispose()})
  return m
}

// The shield and five sections of its seal use the same perimeter samples.
// The last section turns inward until buried in the hard shell, so the upper
// edge stays closed in steep views from over the shoulders.
const rx=.148,ry=.156,rz=.197,cy=.011,cz=-.006
function point(set,i,j,u,v,lip=0,raise=0,tuck=0){
  const corner=Math.pow(Math.abs(u),3.86)
  const a=u*(1.44+lip*.094)
  const lat=mix(.448-.215*corner+lip*.083,-.439+.276*corner-lip*.086,v)
  const c=Math.cos(lat)
  set(i,j,(rx+raise-.021*tuck)*c*Math.sin(a),cy+(ry+raise)*Math.sin(lat),
    cz-(rz+raise-.081*tuck)*c*Math.cos(a))
}

export function addVisor(shell,lite,ridge){
  const n=lite?12:52,rows=lite?6:22
  const glass=lite?shell:new Skin(coating(ridge))
  const set=glass.panel(n,rows,cloth.flat,'#121b29',true)
  for(let j=0;j<=rows;j++)for(let i=0;i<=n;i++)point(set,i,j,2*i/n-1,j/rows)
  if(lite)return
  shell.add(glass.seal())
  const {position,normal,uv}=glass.geometry.attributes
  const p=new T.Vector3()
  for(let i=0;i<position.count;i++){
    // The shield uses a continuous coating over its full height. Its
    // coordinates are independent of the smaller swatches on the suit.
    uv.setXY(i,(i%(n+1))/n,Math.floor(i/(n+1))/rows)
    p.fromBufferAttribute(position,i)
    p.set(p.x/(rx*rx),(p.y-cy)/(ry*ry),(p.z-cz)/(rz*rz)).normalize()
    normal.setXYZ(i,p.x,p.y,p.z)
  }
  const ring=[]
  for(let i=0;i<n;i++)ring.push([2*i/n-1,0])
  for(let j=0;j<rows;j++)ring.push([1,j/rows])
  for(let i=n;i>0;i--)ring.push([2*i/n-1,1])
  for(let j=rows;j>0;j--)ring.push([-1,j/rows])
  ring.push(ring[0])
  const profile=[
    [0,0,0],[.2,.002,0],[.64,.0037,0],[.79,.002,0],[1,0,0],[1.23,0,1]
  ]
  const colors=['#090f19','#222c37','#7e8688','#111925','#1c2431']
  for(let j=0;j<colors.length;j++){
    const set=shell.panel(ring.length-1,1,cloth.flat,colors[j])
    for(let i=0;i<ring.length;i++){
      const [u,v]=ring[i]
      point(set,i,0,u,v,...profile[j])
      point(set,i,1,u,v,...profile[j+1])
    }
  }
}
