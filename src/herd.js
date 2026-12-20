import * as T from 'three'
import { hash, noise, random, clamp, mix, smooth, TAU } from './math.js'
import { onPasture, headPoint } from './pastures.js'
import { groundAt } from './terrain.js'

const up=[0,1,0],crosswise=[0,0,-1],ahead=[1,0,0]
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const add=(a,b,t=1)=>[a[0]+t*b[0],a[1]+t*b[1],a[2]+t*b[2]]
const along=(a,b,t)=>add(a,sub(b,a),t)
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
function unit(v) {
  const r=1/Math.hypot(...v)
  return [v[0]*r,v[1]*r,v[2]*r]
}
const pigment=(color,patch=2,shine=0)=>({color:new T.Color(color),patch,shine})
const black=pigment(0x1f1311),cream=pigment(0xffefd8)
const horn=pigment(0xe5cb93),hoof=pigment(0x362e2c)
const nose=pigment(0xa77662),lip=pigment(0x5d4139)
const inside=pigment(0x99573c),eye=pigment(0x170b05,2,.82)
const strap=pigment(0x752318),brass=pigment(0xe99532,2,1),rim=pigment(0xffd06a,2,.7)

// R is an uneven boundary between pale hair and the animal's base coat.
// G is shorter hair. Sample continuously over the flank, neck and thighs.
function hideMap() {
  const w=192,data=new Uint8Array(w*w*4),rng=random(71051)
  function pattern(x,y,n) {
    x=(x+1)*n;y=(y+1)*n
    const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j
    const f=u*u*(3-2*u),g=v*v*(3-2*v)
    const a=i%n,b=j%n,c=(i+1)%n,d=(j+1)%n
    return mix(mix(hash(a,b),hash(c,b),f),mix(hash(a,d),hash(c,d),f),g)
  }
  for(let j=0;j<w;j++)for(let i=0;i<w;i++) {
    const u=i/w,v=j/w
    const a=u+pattern(u,v,9)*.031,b=v+pattern(v,u,11)*.027
    const patch=.5+pattern(a,b,6)*.43+pattern(a,b,13)*.154
      +pattern(a,b,34)*.087+pattern(a,b,81)*.051
    const k=(j*w+i)*4
    data[k]=255*clamp(patch)
    data[k+1]=255*clamp(.22+.55*rng()+.27*noise(i*.39,j*.82))
    data[k+2]=data[k+3]=255
  }
  const tex=new T.DataTexture(data,w,w)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.generateMipmaps=true
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}

function animal(cow,batch) {
  const {coat,seed,legs,alert,pitch}=cow
  const hide=pigment([0x7f371b,0x40271b,0x62321d,0x9e5c32][coat],[.555,.684,.476,.413][coat])
  const fur=pigment([0x762f16,0x432718,0x60301b,0x98532b][coat])
  const sock=pigment(0xe8d1af)
  const blaze=coat===2||coat===3
  const phase=TAU*seed
  function vertex(p,paint,w=0,light=1) {
    const [x,y,d]=onPasture(cow,p)
    const n=batch.p.length/3
    batch.p.push(x,y,-d)
    const {color,patch,shine}=paint
    const ao=light*(.71+.29*clamp(p[1]*1.2))
    batch.rgb.push(color.r*ao,color.g*ao,color.b*ao)
    batch.uv.push(p[0]*.312+seed,p[1]*.368+seed*2.9,p[2]*.375+seed*4.02,patch)
    const tail=w<0
    const a=Math.abs(w)*cow.size
    const dx=(tail?-.055:.019)*a,dz=(tail?.312:.045)*a
    batch.motion.push(cow.c*dx+cow.s*dz,(tail?.029:alert?.041:.022)*a,
      cow.c*dz-cow.s*dx,tail?-1-phase:phase)
    batch.shine.push(shine,ao)
    if(paint===hide&&Math.abs(p[0])>.29&&Math.abs(p[2])>.125){
      // The thigh and the flank meet in a continuous muscle mass. Carry
      // the rounded barrel normals over the top of the leg.
      const blend=smooth(.57,.82,p[1])*smooth(1.33,1.06,p[1])*smooth(.125,.22,Math.abs(p[2]))
      if(blend>.03){
        const [x,y,z]=unit([p[0]*.21,(p[1]-1.034)*2.91,Math.sign(p[2])])
        batch.weld.push(3*n,cow.c*x+cow.s*z,y,cow.c*z-cow.s*x,.84*blend)
      }
    }
    return n
  }

  // Sections are [centre, vertical radius, side radius, optional paint,
  // optional motion weight, axial shear]. Tilt the throat rings so they
  // continue the withers right up to a lowered head without a seam.
  function tube(rows,paint,sides=9,axis=null,ref=crosswise,weight=0,detail=false) {
    const idx=detail?batch.detail:batch.body
    const start=batch.p.length/3
    for(let j=0;j<rows.length;j++){
      const [p,h,r,style=paint,w=weight,shear=0]=rows[j]
      const forward=axis||unit(sub(rows[Math.min(j+1,rows.length-1)][0],rows[Math.max(0,j-1)][0]))
      const a=unit(cross(forward,ref)),b=cross(forward,a)
      for(let i=0;i<sides;i++) {
        const u=Math.cos(i*TAU/sides),v=Math.sin(i*TAU/sides)
        const point=add(add(p,a,h*u),b,r*v)
        point[0]+=shear*u
        const mat=typeof style==='function'?style(u,v,j):style
        const light=1.-.32*Math.max(0,-(a[1]*u+b[1]*v))
        const k=vertex(point,mat,w,light)
        if(j) {
          const next=i===sides-1?k+1-sides:k+1
          idx.push(k-sides,next-sides,k,k,next-sides,next)
        }
      }
    }
    const end=start+sides*(rows.length-1)
    for(let j=1;j<sides-1;j++)idx.push(start,start+j+1,start+j,end,end+j,end+j+1)
  }
  function bead(p,x,y,z,paint,w) {
    tube([-.97,-.5,.5,.97].map(k=>[add(p,ahead,k*x),y*Math.sqrt(1-k*k),z*Math.sqrt(1-k*k)]),
      paint,7,ahead,crosswise,w,true)
  }

  // Wide hips, a raised wither, an angular point of shoulder and a
  // pendulous belly give different silhouettes from the side and above.
  const sections=[
    [-.958,1.124,1.294,.087],[-.935,.914,1.341,.19],
    [-.871,.80,1.389,.259],[-.78,.728,1.422,.297],
    [-.655,.688,1.452,.334],[-.549,.653,1.439,.347],
    [-.396,.611,1.411,.347],[-.26,.572,1.403,.374],
    [-.088,.549,1.405,.388],[.106,.567,1.418,.384],
    [.242,.598,1.439,.356],[.372,.618,1.461,.333],
    [.468,.621,1.46,.327],[.539,.642,1.446,.318],
    [.612,.662,1.413,.3]
  ]
  const body=sections.map(([x,low,high,r])=>[[x,(low+high)*.5+pitch*x,0],(high-low)*.5,r])
  for(const [p,h,r,spotted,w,shear] of cow.throat)
    body.push([p,h,r,spotted?hide:fur,w,shear])
  tube(body,hide,16,ahead)
  for(const {front,side,thigh,knee,joint,ankle,hoof:foot} of legs) {
    const white=coat!==1||side===1
    const lower=white?sock:fur
    const upper=add(along(thigh,knee,.38),[0,0,side*.011])
    const fore=add(joint,[.012,.074,0])
    const tend=add(ankle,[0,.084,0])
    tube([
      [add(thigh,[0,.238,0]),front?.143:.222,.097],
      [thigh,front?.201:.266,front?.142:.164],
      [upper,front?.163:.239,front?.132:.151],
      [along(upper,knee,.64),front?.136:.209,front?.104:.14],
      [knee,front?.116:.177,front?.097:.12],
      [along(knee,fore,.5),front?.084:.127,front?.073:.092],
      [fore,front?.071:.09,.073],[joint,.079,.071],
      [along(joint,tend,.34),.065,.061,lower],
      [tend,.049,.047,lower],[ankle,.064,.057,lower],
      [add(foot,[0,.054,0]),.067,.063,lower],
      [foot,.073,.072,hoof]
    ],hide,8,[0,-1,0])
    for(const toe of [-1,1]) {
      const p=add(foot,[.023,0,toe*.034])
      tube([[add(p,[0,.047,0]),.053,.03],[p,.084,.034],
        [add(p,[.007,-.055,0]),.091,.038]],hoof,6,[0,-1,0],crosswise,0,true)
    }
  }
  // The neck narrows at the poll. The bell hangs from its own leather
  // loop, independent of the downward slope of the head.
  const {belt,hanger}=cow
  tube(belt,strap,16,ahead)
  for(const side of [-1,1]) {
    const stud=add(belt[2][0],[.023,0,side*belt[2][2]])
    bead(stud,.013,.013,.012,rim,.48)
  }
  const bell=add(hanger,[0,-.075,0])
  tube([[hanger,.024,.021],[bell,.021,.023]],brass,6,null,crosswise,.45,true)
  tube([[bell,.037,.045],[add(bell,[0,-.041,0]),.056,.059],
    [add(bell,[0,-.092,0]),.063,.069],
    [add(bell,[0,-.125,0]),.082,.082,rim],
    [add(bell,[0,-.132,0]),.078,.076,black]],brass,8,[0,-1,0],crosswise,.45)
  bead(add(bell,[0,-.147,0]),.021,.029,.021,black,.45)

  const {face,sideAxis}=cow
  const head=(t,n,z)=>headPoint(cow,t,n,z)
  const mask=(u,v)=>u>(blaze?.47:.91)?cream:fur
  tube([
    [head(-.13,0,0),.091,.083,fur],
    [head(.022,0,0),.155,.164,mask],
    [head(.17,0,0),.183,.183,mask],
    [head(.355,-.018,0),.189,.165,mask],
    [head(.53,-.031,0),.148,.142,mask],
    [head(.746,-.023,0),.117,.122,blaze?cream:mask],
    [head(.792,-.021,0),.111,.119,cream],
    [head(.846,-.015,0),.118,.134,nose],
    [head(.937,-.011,0),.113,.14,nose],
    [head(1.012,.004,0),.081,.119,nose],
    [head(1.043,.006,0),.051,.091,lip]
  ],fur,12,face,crosswise,1)
  tube([[head(.91,-.067,-.124),.008,.008],[head(1.021,-.051,-.076),.009,.009],
    [head(1.043,-.044,0),.009,.009],[head(1.021,-.051,.076),.009,.009],
    [head(.91,-.067,.124),.008,.008]],black,5,null,up,1,true)
  for(const {side,base,tip,root,mid,end} of cow.ears) {
    bead(head(.978,.067,side*.076),.022,.016,.019,black,1)
    const orbit=head(.276,.052,side*.158)
    bead(orbit,.043,.03,.021,fur,1)
    bead(add(orbit,sideAxis,side*.016),.029,.019,.016,eye,1)
    bead(add(add(orbit,sideAxis,side*.031),up,.005),.0035,.0035,.0035,cream,1)
    const earMid=along(base,tip,.57)
    tube([[base,.027,.031],[earMid,.049,.07],[tip,.012,.017]],fur,7,null,up,1)
    tube([[add(base,[.018,0,0]),.014,.017],[add(earMid,[.038,0,0]),.021,.04],
      [add(tip,[.007,0,0]),.006,.008]],inside,6,null,up,1,true)
    if(cow.size>.85) {
      tube([[root,.036,.037],[mid,.029,.028],[end,.009,.011,hoof],
        [add(end,[.024,.029,0]),.002,.002,hoof]],horn,7,null,up,1)
    }
  }
  const side=seed>.5?1:-1
  const tail=(x,y,z)=>[x,y-pitch*.86,side*z]
  tube([
    [tail(-.861,1.357,0),.049,.052,hide,0],
    [tail(-.958,1.268,.012),.035,.04,fur,-.02],
    [tail(-.963,.984,.046),.021,.024,fur,-.21],
    [tail(-.988,.673,.098),.017,.017,fur,-.54],
    [tail(-1.013,.544,.13),.036,.041,black,-.82],
    [tail(-1.029,.393,.134),.018,.024,black,-.95],
    [tail(-1.043,.324,.125),.006,.007,black,-1]
  ],fur,7)
}

// Keep the same restrained movement on the visible and depth passes.
function movement(material,t) {
  material.onBeforeCompile=shader=>{
    shader.uniforms.herdTime=t
    shader.vertexShader='uniform float herdTime; attribute vec4 graze;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float swing=graze.w<0.?
          sin(herdTime*4.2-graze.w)*pow(.5+.5*cos(herdTime*1.35+graze.w),4.):
          .72*sin(herdTime*1.53+graze.w)+.28*cos(herdTime*4.72+graze.w);
        transformed+=graze.xyz*swing;
      `)
  }
}

function material(ridge,t) {
  const mat=new T.MeshPhongMaterial({vertexColors:true,shininess:27,specular:0xd3b885})
  const texture=hideMap()
  movement(mat,t)
  const edit=mat.onBeforeCompile
  mat.onBeforeCompile=shader=>{
    edit(shader)
    shader.uniforms.coatMap={value:texture}
    shader.vertexShader='attribute vec4 hide; attribute vec2 glint; varying vec4 vMark; varying vec2 vGlint;\n'+
      shader.vertexShader.replace('#include <color_vertex>',`
        #include <color_vertex>
        vMark=hide;
        vGlint=glint;
      `)
    shader.fragmentShader='uniform sampler2D coatMap; varying vec4 vMark; varying vec2 vGlint;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 hair=texture2D(coatMap,vMark.xy).rg*.52+texture2D(coatMap,vMark.xz).rg*.27+
          texture2D(coatMap,vMark.zy).rg*.21;
        float blur=clamp(fwidth(hair.r)*.57,.016,.139);
        float piebald=smoothstep(vMark.w-blur,vMark.w+blur,hair.r);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.77,.658,.523)*vGlint.y,piebald);
        diffuseColor.rgb*=.681+.638*hair.g;
      `).replace('#include <specularmap_fragment>',`
        #include <specularmap_fragment>
        specularStrength*=.017+.92*vGlint.x;
      `)
  }
  ridge.apply(mat)
  mat.customProgramCacheKey=()=>'pasture-coats'
  mat.addEventListener('dispose',()=>texture.dispose())
  return mat
}

// A few pixels of cast shadow remain important in the high approach.
// Outside the moving shadow map, project an ellipsoid along the sun onto
// the local slope. Fade it out on the same border as the full shadow.
function meadowShade(scene,cattle,ridge) {
  if(!ridge.uniforms?.sunVector)return null
  const focus=new T.Vector3(),right=new T.Vector3(),vertical=new T.Vector3()
  const direction=new T.Vector3(),perimeter=12
  const geo=new T.BufferGeometry(),indices=[],uv=[]
  for(let i=0;i<cattle.length*2;++i){
    const base=i*(perimeter+1)
    uv.push(0,0)
    for(let j=0;j<perimeter;++j){
      uv.push(Math.cos(j*TAU/perimeter),Math.sin(j*TAU/perimeter))
      indices.push(base,base+1+j,base+1+(j+1)%perimeter)
    }
  }
  const p=new T.BufferAttribute(new Float32Array(uv.length/2*3),3)
  const soft=new T.BufferAttribute(new Float32Array(p.count),1)
  geo.setAttribute('position',p)
  geo.setAttribute('soft',soft)
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    polygonOffset:true,polygonOffsetUnits:-2,polygonOffsetFactor:-.65,
    uniforms:{...ridge.uniforms,centre:{value:focus},horizontal:{value:right},vertical:{value:vertical}},
    vertexShader:ridge.glsl+`
      uniform vec3 centre,horizontal,vertical;
      attribute float soft;
      varying vec4 vMask;
      void main(){
        vec3 diff=position-centre;
        float extent=max(abs(dot(diff,horizontal)),abs(dot(diff,vertical)));
        float opacity=1.-smoothstep(248.,610.,length(cameraPosition-position));
        // Border fade in illumination.js converted to the 78 m frustum.
        float shade=.58*smoothstep(51.,76.,extent)*ridgeLight(position);
        vMask=vec4(uv,opacity*mix(shade,.194,soft),soft);
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec4 vMask;
      void main(){
        float inside=1.-smoothstep(.42-.42*vMask.w,1.,dot(vMask.xy,vMask.xy));
        gl_FragColor=vec4(.011,.022,.047,inside*vMask.z);
      }
    `
  })
  const mesh=new T.Mesh(geo,mat)
  mesh.frustumCulled=false
  scene.add(mesh)
  let warm=false
  mesh.onAfterRender=()=>{warm=true}
  function update(s,camera) {
    mesh.visible=!warm||-camera.z>6090&&-camera.z<8200
    if(!mesh.visible)return
    focus.set(s.x,s.y,-s.d)
    const sun=ridge.uniforms.sunVector.value
    if(direction.equals(sun))return
    direction.copy(sun)
    right.set(sun.z,0,-sun.x).normalize()
    vertical.crossVectors(sun,right)
    let j=0
    for(const cow of cattle) {
      const {c,s,size}=cow
      const x=cow.x+.15*c,d=cow.d+.15*s
      const gradeX=(groundAt(x+1,d)-groundAt(x-1,d))*.5
      const gradeD=(groundAt(x,d+1)-groundAt(x,d-1))*.5
      const angle=sun.y-sun.x*gradeX+sun.z*gradeD
      // A soft patch under the legs grounds the silhouette in shade.
      // The longer sun patch is a projection onto the plane of the field.
      // Transform a circle using the two projected squared radii plus
      // the vertical radius projected along the slope of the light.
      function oval(a,b,width,length,ambient){
        const u=Math.sqrt(length*c*c+width*s*s+.254*a*a)
        const v=((length-width)*c*s+.254*a*b)/u
        const w=Math.sqrt(Math.max(0,length*s*s+width*c*c+.254*b*b-v*v))
        for(let i=0;i<=perimeter;i++,j++) {
          const X=x+size*(.875*a+u*uv[2*j]),D=d+size*(.875*b+v*uv[2*j]+w*uv[2*j+1])
          p.setXYZ(j,X,groundAt(X,D)+(ambient?.021:.081),-D)
          soft.setX(j,ambient)
        }
      }
      oval(0,0,.392,1.92,1)
      if(angle>.103)oval(-sun.x/angle,sun.z/angle,.289,1.68,0)
    }
    p.needsUpdate=soft.needsUpdate=true
    geo.setDrawRange(0,j/(perimeter+1)*perimeter*3)
  }
  function dispose(){mesh.removeFromParent();geo.dispose();mat.dispose()}
  return {update,dispose}
}

export function createHerd(scene,world,ridge) {
  const shade=meadowShade(scene,world.herd,ridge)
  const clock={value:0}
  const paint=material(ridge,clock)
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  movement(depth,clock)
  depth.customProgramCacheKey=()=>'pasture-depth'
  const clusters=[]
  // The first cattle warm the shaders. During the long approach build
  // the remaining batches one animal at a time. A jump to the valley
  // (practice, replay or a camera cut) finishes before the next draw.
  function* prepare() {
    const groups=new Map()
    for (const cow of world.herd) {
      if (!groups.has(cow.group)) groups.set(cow.group,[])
      groups.get(cow.group).push(cow)
    }
    for(const cattle of groups.values()) {
      const herd={p:[],rgb:[],uv:[],motion:[],shine:[],body:[],detail:[],weld:[]}
      const bounds=new T.Box3()
      for(const cow of cattle) {
        bounds.expandByPoint(new T.Vector3(cow.x,cow.y+1,-cow.d))
        animal(cow,herd)
        if(clusters.length)yield
      }
      if(!herd.body.length)continue
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(herd.p,3))
      geo.setAttribute('color',new T.Float32BufferAttribute(herd.rgb,3))
      geo.setAttribute('hide',new T.Float32BufferAttribute(herd.uv,4))
      geo.setAttribute('glint',new T.Float32BufferAttribute(herd.shine,2))
      geo.setAttribute('graze',new T.Float32BufferAttribute(herd.motion,4))
      geo.setIndex(herd.body.concat(herd.detail))
      if(clusters.length)yield
      geo.computeVertexNormals()
      if(clusters.length)yield
      const normals=geo.attributes.normal.array, {weld}=herd
      for(let i=0;i<weld.length;i+=5) {
        const k=weld[i],weight=weld[i+4]
        for(let j=0;j<3;j++)normals[k+j]=mix(normals[k+j],weld[i+j+1],weight)
      }
      geo.normalizeNormals()
      geo.boundingSphere=bounds.expandByScalar(2.4).getBoundingSphere(new T.Sphere())
      const mesh=new T.Mesh(geo,paint)
      mesh.castShadow=mesh.receiveShadow=true
      mesh.customDepthMaterial=depth
      mesh.matrixAutoUpdate=false
      scene.add(mesh)
      clusters.push({mesh,count:herd.body.length})
      yield mesh
    }
  }
  // Warm both programs with the first batch while the valley is in haze.
  const batches=prepare()
  let next=batches.next()
  const first=next.value
  if(first) {
    first.frustumCulled=false
    first.onAfterRender=()=>{first.frustumCulled=true}
  }
  function update(s,quality,light,camera) {
    clock.value=s.t
    shade?.update(s,camera)
    if(!next.done) {
      do next=batches.next()
      while(!next.done && Math.max(s.d,-camera.z)>4810)
    }
    for(const {mesh,count} of clusters){
      const sphere=mesh.geometry.boundingSphere
      const distance=sphere.center.distanceTo(camera)-sphere.radius
      mesh.visible=!mesh.frustumCulled || distance<1580
      mesh.geometry.setDrawRange(0,distance>(quality?138:84)?count:Infinity)
    }
  }
  function dispose() {
    shade?.dispose()
    batches.return()
    for(const {mesh} of clusters) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
    }
    paint.dispose()
    depth.dispose()
  }
  return {update,dispose}
}
