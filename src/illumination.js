import * as T from 'three'
import { distantShadows, createCast } from './cast.js'
import { WIDTH,ROWS,CELL,X0,D0,COLS,LINES,STRIDE,FAR_X,FAR_D,makeMaps,sampleMap,sweep } from './relief.js'
import { height } from './terrain.js'


const glsl=`
uniform sampler2D ridgeMap;
uniform sampler2D distantMap;
uniform vec2 squall;
// Breaks in a storm ceiling cast broad, soft shadows. Project onto a
// horizontal datum along the key light to keep trunks, crowns, pilot,
// rock and shadowed grass in the same pool of light.
float filteredSun(vec3 p) {
  if(squall.x<.001)return 1.;
  vec2 x=p.xz-p.y*vec2(1.05769,-1.15385)-vec2(4.,-2.4)*squall.y;
  float fold=sin(.0077*x.x+.0033*x.y+.72*cos(.012*x.y));
  float edge=sin(.0053*x.y-.0027*x.x+.52*fold);
  float front=.39*fold+.91*edge+.38*sin(.017*x.x+.008*x.y+1.11*fold)+.16*sin(.042*x.x+.029*x.y);
  return .128+1.07*smoothstep(.107,1.22,front);
}
float ridgeLight(vec3 place) {
  vec2 point=(vec2(place.x,-place.z)-vec2(${X0}.,${D0}.))/${CELL}.;
  vec2 uv=(point+.5)/vec2(${WIDTH}.,${ROWS}.);
  vec2 margin=min(uv,1.-uv);
  float extent=smoothstep(.0,.05,min(margin.x,margin.y));
  float horizon=texture2D(ridgeMap,uv).r;
  float local=smoothstep(-4.4,.6,place.y+1.3-horizon);
  float transmission=filteredSun(place);
  if(extent>=1.)return local*transmission;
  vec2 farPoint=(vec2(place.x,-place.z)-vec2(${FAR_X}.,${FAR_D}.))/${STRIDE}.;
  vec2 farUV=(farPoint+.5)/vec2(${COLS}.,${LINES}.);
  vec2 farBorder=min(farUV,1.-farUV);
  float skyline=textureLod(distantMap,farUV,0.).r;
  float light=smoothstep(-22.,7.,place.y+5.2-skyline);
  float farLight=mix(1.,light,smoothstep(0.,.1,min(farBorder.x,farBorder.y)));
  return mix(farLight,local,extent)*transmission;
}
`

function coverage(world,dir) {
  // Atlas of tree occlusion for views beyond the dynamic shadow frustum.
  const scale=.6,w=2048,h=3072
  const data=new Uint8Array(w*h)
  const dx=-dir.x/dir.y,dd=dir.z/dir.y
  function spot(x,y,r,power) {
    const rr=r*r
    for(let v=Math.max(0,Math.floor(y-r));v<=Math.min(h-1,y+r);v++)
      for(let u=Math.max(0,Math.floor(x-r));u<=Math.min(w-1,x+r);u++){
        const ds=(v-y)**2+(u-x)**2
        if(ds>rr)continue
        const i=v*w+u,weight=power*(1-ds/rr)
        data[i]+=Math.min(255-data[i],(255-data[i])*weight)
      }
  }
  for(const t of world.trees){
    const x=w/2+t.x*scale,d=(t.d-3780)*scale
    const r=t.r*scale
    spot(x,d,r*1.84+1,.54)
    for(let i=0;i<6;i++){
      const u=i/6,tall=t.h*u*scale
      spot(x+dx*tall,d+dd*tall,r*(1.21-u*.57)+.8,.87)
    }
  }
  for(const bale of world.farm?.bales||[])for(let i=0;i<=3;i++){
    const tall=bale.r*scale*i*.58
    spot(w*.5+bale.x*scale+dx*tall,(bale.d-3780)*scale+dd*tall,bale.r*scale+1.06,.52)
  }
  for(const run of world.farm?.fences||[])for(const [x,,d] of run)
    spot(w*.5+(x+dx*.5)*scale,(d-3780+dd*.5)*scale,1.54,.35)
  castChalets(world.houses,data,w,h,scale,3780,dx,dd)
  return data
}

function tex(array,w,h,type){
  const texture=new T.DataTexture(array,w,h,T.RedFormat,type)
  texture.minFilter=texture.magFilter=T.LinearFilter
  texture.needsUpdate=true
  return texture
}

export function createIllumination(world,renderer,maps=makeMaps()) {
  const cast=createCast(renderer)
  const {terrain,distant}=maps
  function sample(x,d,cell){
    if(cell<STRIDE)return sampleMap(terrain,x,d)
    const i=(x-FAR_X)/STRIDE,j=(d-FAR_D)/STRIDE
    return i>=0&&i<COLS&&j>=0&&j<LINES?distant[j*COLS+i]:height(x,d)
  }
  const farHorizon=tex(new Uint16Array(COLS*LINES),COLS,LINES,T.HalfFloatType)
  // Store residual elevation about the mean grade, retaining centimetre
  // detail near the route even in a 16-bit floating point channel.
  const residual=new Uint16Array(terrain.length)
  for(let j=0,k=0;j<ROWS;j++)for(let i=0;i<WIDTH;i++,k++)
    residual[k]=T.DataUtils.toHalfFloat(terrain[k]-2728+.365*(D0+j*CELL))
  const bedrock=tex(residual,WIDTH,ROWS,T.HalfFloatType)
  const ridges=tex(new Uint16Array(WIDTH*ROWS),WIDTH,ROWS,T.HalfFloatType)
  const trees=tex(null,2048,3072,T.UnsignedByteType)
  trees.generateMipmaps=true
  trees.minFilter=T.LinearMipmapLinearFilter
  const uniforms={
    ...cast.uniforms,
    distantMap:{value:farHorizon},
    bedrock:{value:bedrock},ridgeMap:{value:ridges},treeMap:{value:trees},
    sunVector:{value:new T.Vector3()},season:{value:0},squall:{value:new T.Vector2()}
  }
  function set(dir,index) {
    const cast=sweep(terrain,dir)
    const far=sweep(distant,dir,COLS,LINES,STRIDE)
    for(let i=0;i<far.length;i++)farHorizon.image.data[i]=T.DataUtils.toHalfFloat(far[i])
    farHorizon.needsUpdate=true
    const pixels=ridges.image.data
    for(let i=0;i<cast.length;i++)pixels[i]=T.DataUtils.toHalfFloat(cast[i])
    ridges.needsUpdate=true
    trees.image.data=coverage(world,dir)
    trees.needsUpdate=true
    uniforms.season.value=index
    uniforms.squall.value.x=+(index===2)
    uniforms.sunVector.value.copy(dir)
  }
  function apply(material,isTerrain=false){
    const base=material.onBeforeCompile
    material.onBeforeCompile=function(shader,renderer){
      base.call(this,shader,renderer)
      Object.assign(shader.uniforms,uniforms)
      shader.vertexShader='varying vec3 vLitPlace;\n'+shader.vertexShader
        .replace('#include <project_vertex>',`
          #include <project_vertex>
          vLitPlace=(modelMatrix*vec4(transformed,1.)).xyz;
        `)
      shader.fragmentShader=glsl+distantShadows+`
        varying vec3 vLitPlace;
        uniform sampler2D treeMap;
      `+shader.fragmentShader
        .replace('#include <lights_fragment_begin>',T.ShaderChunk.lights_fragment_begin.replace(
          /directLight.color \*= \( directLight.visible && receiveShadow \) \? getShadow\( directionalShadowMap[^;]+;/,
          x=>`
            vec2 patchUV = vDirectionalShadowCoord[ i ].xy / vDirectionalShadowCoord[ i ].w;
            vec2 borderUV = min(patchUV,1.-patchUV);
            float inside = smoothstep(.015,.17,min(borderUV.x,borderUV.y));
            vec3 fullLight = directLight.color;
            ${x}
            inside*=step(0.,vDirectionalShadowCoord[i].z)*step(vDirectionalShadowCoord[i].z,1.);
            float distant=inside<.999?castLight(vLitPlace):1.;
            directLight.color = mix(fullLight*distant,directLight.color,inside);
          `))
        .replace('#include <lights_fragment_end>',`
          #include <lights_fragment_end>
          reflectedLight.directDiffuse *= ridgeLight(vLitPlace);
          reflectedLight.directSpecular *= ridgeLight(vLitPlace);
          ${isTerrain?`
          vec2 treeUV = vec2(.5+vLitPlace.x*.6/2048.,(-vLitPlace.z-3780.)*.6/3072.);
          float occlusion=texture2D(treeMap,treeUV).r;
          vec2 treeBorder=min(treeUV,1.-treeUV);
          occlusion*=smoothstep(.0,.03,min(treeBorder.x,treeBorder.y));
          reflectedLight.indirectDiffuse*=1.-occlusion*.51;
          reflectedLight.directDiffuse*=1.-occlusion*mix(.3,.94,smoothstep(32.,76.,length(vViewPosition)));
          `:''}
        `)
    }
    material.customProgramCacheKey=()=>isTerrain?'ground-light':'prop-light'
    return material
  }
  return {uniforms,glsl,set,apply,terrain,cast,sample}
}
// A swept, oriented rectangle needs three pairs of supporting planes:
// walls, gable ends and the two lines parallel to the cast direction.
function castChalets(houses,data,width,height,scale,originD,dx,dd){
  for(const b of houses){
    const c=Math.cos(b.angle),s=Math.sin(b.angle)
    const h=(b.h+1.1)*scale
    const x=width*.5+b.x*scale+dx*h*.5,z=(b.d-originD)*scale+dd*h*.5
    const w=(b.w+.68)*scale,l=(b.l+.68)*scale
    const u=(dx*c-dd*s)*h,v=(dx*s+dd*c)*h
    const len=Math.hypot(u,v)||1
    const nx=v/len,ny=-u/len
    const sw=w+Math.abs(u)*.5,sl=l+Math.abs(v)*.5
    const span=w*Math.abs(nx)+l*Math.abs(ny)
    const radius=Math.hypot(w,l)+len*.5+2
    for(let j=Math.max(0,Math.floor(z-radius));j<=Math.min(height-1,z+radius);j++){
      for(let i=Math.max(0,Math.floor(x-radius));i<=Math.min(width-1,x+radius);i++){
        const px=i+.5-x,pz=j+.5-z
        const a=c*px-s*pz,bx=s*px+c*pz
        const edge=Math.min(sw-Math.abs(a),sl-Math.abs(bx),span-Math.abs(a*nx+bx*ny))
        if(edge<=-1.45)continue
        const shade=Math.min(1,.5+edge/2.9)
        const k=j*width+i
        data[k]+=(255-data[k])*shade*.94
      }
    }
  }
}
