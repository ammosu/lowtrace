import * as T from 'three'
import { waterWidth,waterLevel,riverX } from './terrain.js'
import { riverStrip,start as first,end as last } from './river-surface.js'
import { clamp,random } from './math.js'
import { skies } from './atmosphere.js'
import { riverAtlas } from './river-atlas.js'

const declarations=`
  varying vec4 stream;
  uniform float waterTime;
  uniform sampler2D veins,gravel,skyline,bedDepth,wakes;
  uniform vec3 sunVector,skyTop,skyBand;

  // Break the reflected skyline with the same normals that catch the sun.
  vec3 environment(vec3 ray,float d,float sunlit,float rough){
    vec2 uv=vec2(atan(ray.x,-ray.z)*.15915494,(d-4640.+10.)/5120.);
    vec4 horizon=texture2D(skyline,uv);
    vec2 ridges=2.*horizon.rg-1.;
    float edge=.019+.06*rough;
    vec3 sky=mix(skyBand,skyTop,1.-exp(-4.65*max(0.,ray.y)));
    vec3 rock=mix(vec3(.065,.091,.107),vec3(.34,.40,.46),smoothstep(.49,.94,horizon.b));
    rock=mix(rock,skyBand,horizon.a*.62);
    vec3 hill=mix(vec3(.014,.029,.031),vec3(.043,.059,.027),smoothstep(6940.,7600.,d));
    vec3 land=mix(hill,rock,smoothstep(ridges.x-edge,ridges.x+edge,ray.y));
    vec3 tint=mix(land,sky,smoothstep(ridges.y-edge,ridges.y+edge,ray.y));
    return tint*mix(.5,1.,sunlit);
  }
`

const waves=`
  float d=stream.z;
  float q=stream.x/stream.y;
  float bank=abs(q);
  float dist=length(vViewPosition);
  float slope=(vec4(normal,0.)*viewMatrix).z;
  float rapids=smoothstep(.025,.53,-slope);
  float falls=smoothstep(.51,.84,-slope);
  float fine=1.-smoothstep(20.,132.,dist);
  vec2 channel=vec2(stream.x,d);
  vec2 fixedUV=vec2(.5+.5*q*(16./17.),(d-4639.)/4992.);
  float depth=4.*texture2D(bedDepth,fixedUV).r;
  float wake=texture2D(wakes,vec2(.5+.5*q*(63./64.),(d-4779.75)/2048.)).r;
  wake*=1.-smoothstep(6821.,6827.,d);
  vec4 shelf=texture2D(veins,channel*vec2(.026,.009));
  vec4 bed=texture2D(veins,channel*vec2(.120,.051)+shelf.rg*.052);
  float shoal=1.-smoothstep(.08,1.8,depth+.43*(bed.r-.5));
  float shore=smoothstep(.71,.988,bank);

  // Spread the travel coordinate more in pools, less over falls. The two
  // drifting scales shear apart as they travel through stationary eddies.
  vec2 flow=vec2(stream.x,stream.w-2.48*waterTime);
  vec2 bend=(shelf.rg-.5)+.37*(bed.rg-.5);
  vec4 roll=texture2D(veins,flow*vec2(.071,.046)+bend*vec2(.055,.12));
  vec4 chop=texture2D(veins,(flow+vec2(.41,waterTime*.185))*vec2(.169,.268)
    +.15*bend+.083*roll.rg);
  vec4 fineChop=texture2D(veins,(flow-vec2(.21,waterTime*.273))*vec2(.47,.68)
    +.093*chop.rg+.24*bend);
  vec2 crest=roll.rg-.5+(chop.gr-.5)*.75+fine*.63*(fineChop.rg-.5);
  float rough=clamp(.13+.73*rapids+.66*wake+.31*shoal+.21*bed.r,0.,1.);
  vec2 ripple=crest*(.105+.41*rough);
  vec3 N=normalize((vec4(normal,0.)*viewMatrix).xyz+vec3(ripple.x,0.,ripple.y));
  normal=normalize(mat3(viewMatrix)*N);
  vec3 V=normalize((vec4(vViewPosition,0.)*viewMatrix).xyz);
  vec3 sky=reflect(-V,N);

  // Pebbles remain fixed to the bed. Refraction displaces them only as
  // far as the water is deep. Pale gravel gives way to cold green pools.
  vec2 offset=ripple*min(depth,.83);
  vec4 pebble=texture2D(gravel,vLitPlace.xz*.195+offset*.091);
  float sand=clamp(.45+(pebble.r-.45)*2.1+(pebble.g-.5)*.38+bed.a-.48,0.,1.);
  vec3 bottom=mix(vec3(.046,.042,.029),vec3(.32,.269,.169),sand);
  vec3 deep=mix(vec3(.009,.019,.024),vec3(.024,.067,.069),shelf.r);
  vec3 waterTint=mix(deep,vec3(.055,.145,.123),.15+.37*shoal+.32*bed.r);
  vec3 through=mix(waterTint,bottom,exp(-1.95*depth));
  through*=.75+.43*bed.g+.16*chop.r;

  // Standing white water clings to ledges, banks and submerged rocks.
  // Narrow moving seams, flecks and little trails stream off the crests.
  float breakUp=(roll.r-.5)*.23+(chop.r-.5)*.44+(fineChop.r-.5)*.34
    +(chop.g-.5)*.18+(fineChop.g-.5)*.12;
  float comb=1.-smoothstep(.035,.23,chop.b+fineChop.b*.19);
  float white=.119+.038*shore+.365*wake+.054*shoal
    +rapids*(.185+.46*bed.r+.17*bed.g)+.168*falls;
  float bubble=smoothstep(.56,.753,white+breakUp+.12*comb);
  float lace=smoothstep(.37,.72,white+breakUp)*comb;
  float flecks=smoothstep(.53,.72,.32*roll.r+.43*fineChop.r+.25*chop.g);
  float rim=shoal*smoothstep(.33,.85,bed.a+.21*breakUp);
  float foam=clamp(bubble*.75+lace*.29+wake*.33+falls*.16+rim*(.04+.36*flecks),0.,1.);
  float wash=clamp(.81*shelf.r+.28*roll.r-.055,0.,1.);
  foam*=1.-.53*smoothstep(48.,295.,dist)*(1.-wash);
  foam+=.09*rapids*wash*(1.-foam);
  vec3 froth=vec3(.65,.734,.748)*(.67+.41*fineChop.g+.23*chop.r);
  diffuseColor.rgb=mix(through,froth,foam);
  totalEmissiveRadiance+=vec3(.078,.101,.117)*foam;
`

const reflection=`
  vec3 beam=reflectedLight.directDiffuse/max(diffuseColor.rgb,vec3(.012));
  float sunlit=clamp(dot(beam,vec3(.37)),0.,1.);
  float fresnel=.057+.81*pow(1.-clamp(dot(V,N),0.,1.),4.);
  vec3 env=environment(sky,d,sunlit,rough);
  float incidence=max(dot(sky,sunVector),0.);
  float highlight=2.6*pow(incidence,399.)+.17*pow(incidence,68.);
  outgoingLight=mix(outgoingLight,env,fresnel*(1.-foam)*.84);
  outgoingLight+=highlight*(1.-foam*.79)*beam;
`

// Water meets the exact same half-metre cross sections used by contact.
// Integrate travel time down the course once. This lets current accelerate
// through a constriction without stretching its texture further every frame.
function riverGeometry(){
  const rows=(last-first)*2+1
  const points=riverStrip()
  const normals=new Float32Array(rows*6)
  const flow=new Float32Array(rows*8)
  const indices=new Uint16Array((rows-1)*6)
  let travel=0,previous=waterLevel(first-.5),y=waterLevel(first)
  for(let j=0;j<rows;j++){
    const d=first+j*.5,r=.5*(points[j*6+3]-points[j*6])
    const next=waterLevel(d+.5),slope=previous-next
    const speed=1.71+5.34*clamp(slope*1.45)+1.12*clamp((4-r)*.38)
    const up=1/Math.sqrt(1+slope*slope)
    travel+=1.24/speed
    normals.set([0,up,-slope*up,0,up,-slope*up],6*j)
    flow.set([-r,r,d,travel,r,r,d,travel],8*j)
    const k=j*2
    if(j)indices.set([k-2,k-1,k,k,k-1,k+1],6*(j-1))
    previous=y
    y=next
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(points,3))
  geo.setAttribute('normal',new T.BufferAttribute(normals,3))
  geo.setAttribute('current',new T.BufferAttribute(flow,4))
  geo.setIndex(new T.BufferAttribute(indices,1))
  return geo
}

export function createWater(scene,ridge,geology,forms=[]) {
  const time={value:0}
  const skyTop={value:new T.Color()},skyBand={value:new T.Color()}
  const atlas=riverAtlas(ridge.terrain,forms)
  const material=new T.MeshLambertMaterial({side:T.DoubleSide})
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,geology.textures,atlas,{waterTime:time,skyTop,skyBand})
    shader.vertexShader='attribute vec4 current; varying vec4 stream;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        stream=current;
        // Preserve the channel on distant, coarser terrain meshes.
        float metres=distance(cameraPosition,position);
        float spillway=smoothstep(6480.,6800.,current.z)*(1.-smoothstep(7000.,7080.,current.z));
        transformed.y+=smoothstep(90.,1040.,metres)*(1.7+2.45*spillway);
      `)
    shader.fragmentShader=shader.fragmentShader
      .replace('void main() {',declarations+'\nvoid main() {')
      .replace('#include <normal_fragment_maps>',waves)
      .replace('#include <opaque_fragment>',reflection+'\n#include <opaque_fragment>')
  }
  ridge.apply(material)
  material.customProgramCacheKey=()=>'river'
  const mesh=new T.Mesh(riverGeometry(),material)
  mesh.renderOrder=13
  mesh.receiveShadow=true
  scene.add(mesh)
  spray(scene,ridge,geology.textures.veins,time,forms)
  let season=-1
  return {update(s){
    time.value=s.t
    if(season!==ridge.uniforms.season.value){
      season=ridge.uniforms.season.value
      const sky=skies[season]
      skyTop.value.set(sky.zenith)
      skyBand.value.set(sky.horizon)
    }
  }}
}

// Spray lifts above each plunge pool. Most of the drift crosses the
// channel, only a little follows the current. The sheets disperse in air.
function spray(scene,ridge,veins,time,forms) {
  const rng=random(51104)
  const position=[],corners=[],drift=[],index=[]
  function quad(x,y,d,radius,dx,speed){
    const seed=rng(),first=position.length/3
    for(const u of [-1,1])for(const v of [-1,1]){
      position.push(x,y,-d)
      corners.push(u,v)
      drift.push(radius,dx,speed,seed)
    }
    index.push(first,first+2,first+1,first+1,first+2,first+3)
  }
  for(const [site,size,count] of [[6866,5.2,14],[6885,3.1,6],[6945,6.4,15],[6974,3.5,7],[7039,4.4,9],[7059,4.7,8]]){
    for(let n=0;n<count;n++){
      const d=site+(rng()-.5)*size*2.5
      const x=riverX(d)+(rng()-.5)*waterWidth(d)*1.6
      const y=waterLevel(d)+.3
      const radius=(.6+.66*rng())*size
      const speed=.255+.31*rng()
      const dx=(rng()-.25)*radius*1.5
      quad(x,y,d,radius,dx,speed)
    }
  }
  // Pin small flights of ballistic droplets to upstream faces in the slot.
  for(const o of forms){
    if(o.kind!=='rock'||o.d0<4800||o.d1>6500)continue
    const d=(o.d0+o.d1)*.5,x=(o.x0+o.x1)*.5
    const y=waterLevel(d),half=(o.x1-o.x0)*.5
    if(o.y0>y+.12||o.y1<y+.03||Math.abs(x-riverX(d))>waterWidth(d)+half*.47)continue
    for(let i=0;i<3;i++){
      const start=d-half*(.43+.44*rng())
      const side=Math.sign(riverX(start)-x)
      const px=x+side*half*(rng()*.64+.35)
      quad(px,waterLevel(start)+.02,start,.011+rng()*.019,(rng()-.37)*.86*side,1.68+.54*rng())
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3))
  geometry.setAttribute('corner',new T.Float32BufferAttribute(corners,2))
  geometry.setAttribute('drift',new T.Float32BufferAttribute(drift,4))
  geometry.setIndex(index)
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,fog:true,
    uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),...ridge.uniforms,veins,waterTime:time},
    vertexShader:ridge.glsl+`
      #include <fog_pars_vertex>
      attribute vec2 corner;
      attribute vec4 drift;
      uniform float waterTime;
      varying vec4 hazeData;
      varying vec3 sprayColor;
      void main(){
        float age=fract(waterTime*drift.z+drift.w);
        bool droplet=drift.z>1.;
        float size=drift.x*(.68+age*1.36);
        vec3 centre=position+vec3(drift.y*age,drift.x*age*(1.7-age),-.78*drift.x*age);
        if(droplet){
          float t=age/drift.z;
          centre=position+vec3(age*drift.y,1.72*t-4.9*t*t,-1.42*t);
          size=drift.x;
        }
        float lit=ridgeLight(centre);
        sprayColor=mix(vec3(.204,.294,.397),vec3(.633,.716,.774),lit);
        vec4 mvPosition=viewMatrix*vec4(centre,1.);
        float span=length(mvPosition.xyz);
        float fade=smoothstep(2.,16.,span)*(1.-smoothstep(1200.,2400.,span));
        float alpha=fade*age*(1.-age)*mix(.62,.43,lit);
        if(droplet){
          alpha=age*(1.-age)*2.34*(1.-smoothstep(15.,43.,span));
          size*=step(.001,alpha);
          sprayColor*=1.49;
        }
        hazeData=vec4(corner,alpha,drift.w+age*.073);
        mvPosition.xy+=corner*size;
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader:`
      #include <fog_pars_fragment>
      uniform sampler2D veins;
      varying vec4 hazeData;
      varying vec3 sprayColor;
      void main(){
        vec2 uv=hazeData.xy;
        vec2 cloud=texture2D(veins,uv*.241+hazeData.w).rg;
        float mask=smoothstep(.0,.84,1.-dot(uv,uv));
        float alpha=mask*hazeData.z*smoothstep(.15,.88,cloud.r+.31*cloud.g);
        gl_FragColor=vec4(sprayColor,alpha);
        #include <fog_fragment>
      }
    `
  })
  const plumes=new T.Mesh(geometry,material)
  scene.add(plumes)
}
