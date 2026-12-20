import * as T from 'three'
import {random,TAU} from './math.js'

// Straw follows the circumference of each roll. The cut face exposes
// shallower spiral layers where the swath wrapped around the core.
function farmAtlas() {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=768
  const c=canvas.getContext('2d'),rng=random(52305)
  c.scale(1.5,1.5)
  function tile(x,y,base,paint) {
    c.save()
    c.translate(x,y)
    c.beginPath()
    c.rect(0,0,256,256)
    c.clip()
    c.fillStyle=base
    c.fillRect(0,0,256,256)
    paint()
    c.restore()
  }
  function line(x,y,u,v,width,col) {
    c.strokeStyle=col
    c.lineWidth=width
    c.beginPath()
    c.moveTo(x,y)
    c.lineTo(u,v)
    c.stroke()
  }
  const straw=['#371f0e','#e9d398','#e7c780','#9e702d','#cab275','#6e3812']
  tile(0,0,'#916536',()=>{
    for(let i=0;i<145;i++) {
      c.globalAlpha=.2+.33*rng()
      const x=256*rng(),y=256*rng()
      line(x,y,x-66+rng()*121,y+5+rng()*42,4+24*rng(),straw[Math.floor(6*rng())])
    }
    for(let i=0;i<8950;i++) {
      c.globalAlpha=.19+.5*rng()
      const x=rng()*256,y=rng()*274-18
      line(x,y,x+(rng()-.5)*34,y+1+rng()*17,.4+rng(),straw[Math.floor(6*rng())])
    }
    c.globalAlpha=.95
    for(const x of [46,209]) {
      line(x+1,0,x+1,256,4.7,'#422b16')
      line(x,0,x,256,1.8,'#d2b984')
      for(let i=0;i<256;i+=3)line(x-1,i,x+1,i+1,.55,'#684f31')
    }
  })
  tile(256,0,'#a57534',()=>{
    c.translate(128,128)
    for(let i=0;i<1100;i++) {
      const a=i*.086,r=2+i*.114+rng()*4
      c.strokeStyle=i%7<4?'#51270b':'#f0dea7'
      c.globalAlpha=.27
      c.beginPath()
      c.arc(Math.cos(a*4)*1.5,Math.sin(a*2)*1.7,r,a,a+.76)
      c.stroke()
    }
    for(let i=0;i<8100;i++) {
      const a=TAU*rng(),r=135*Math.sqrt(rng())
      const x=Math.cos(a)*r,y=Math.sin(a)*r
      c.globalAlpha=.28+rng()*.56
      line(x,y,x-4+8*rng()-y*.07,y-3+6*rng()+x*.07,.85,straw[Math.floor(6*rng())])
    }
    for(let i=0;i<61;i++)
      line(-4+8*rng(),-3+6*rng(),-8+16*rng(),-16+32*rng(),.76,i%5?'#55361e':'#f1c485')
  })
  tile(0,256,'#74533b',()=>{
    for(let i=0;i<620;i++) {
      const x=rng()*316-60,y=rng()*256
      c.globalAlpha=.1+.47*rng()
      line(x,y,x+12+102*rng(),y+rng()*11-5,1+rng()*6,i%3?'#a48b72':'#2c2119')
    }
    for(let i=0;i<6;i++) {
      const x=24+197*rng(),y=245*rng()
      for(let j=1;j<=5;j++) {
        c.strokeStyle='#311807'
        c.beginPath()
        c.ellipse(x,y,1+j*.9,j*4.7,.035,0,TAU)
        c.stroke()
      }
    }
  })
  tile(256,256,'#a87c52',()=>{
    c.translate(103,112)
    c.strokeStyle='#633f29'
    for(let i=4;i<230;i+=5+rng()*5) {
      c.lineWidth=1+rng()*3
      c.beginPath()
      c.ellipse(0,0,i,i*.88,.13,0,TAU)
      c.stroke()
    }
  })
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.flipY=false
  tex.anisotropy=4
  return tex
}

export function createFarmProps(scene,world,ridge) {
  const forms=world.forms.filter(f=>f.farm)
  const n=forms.reduce((s,f)=>s+f.v.length/3,0)
  const len=forms.reduce((s,f)=>s+f.indices.length,0)
  if(!n)return
  const xyz=new Float32Array(n*3),uv=new Float32Array(n*2)
  const colors=new Uint8Array(n*3),indices=n>65535?new Uint32Array(len):new Uint16Array(len)
  let v=0,k=0
  for(const f of forms) {
    xyz.set(f.v,v*3)
    uv.set(f.uv,v*2)
    for(let j=0;j<f.v.length;j+=3) {
      const t=f.kind==='bale'?T.MathUtils.smoothstep(f.v[j+1],f.y0,f.y0+.65):1
      colors.fill((180+75*f.seed)*(.45+.55*t),v*3+j,v*3+j+3)
    }
    for(const index of f.indices)indices[k++]=index+v
    v+=f.v.length/3
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(xyz,3))
  geo.setAttribute('uv',new T.BufferAttribute(uv,2))
  geo.setAttribute('color',new T.BufferAttribute(colors,3,true))
  geo.setIndex(new T.BufferAttribute(indices,1))
  geo.computeVertexNormals()
  const mat=new T.MeshLambertMaterial({vertexColors:true,map:farmAtlas()})
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader='uniform float season;\n'+shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        float up=(vec4(normal,0.)*viewMatrix).y;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.81,.9),
          smoothstep(.47,.91,up)*step(3.5,season));
      `)
  }
  ridge.apply(mat)
  mat.customProgramCacheKey=()=>'farm-props'
  const mesh=new T.Mesh(geo,mat)
  mesh.castShadow=mesh.receiveShadow=true
  mesh.matrixAutoUpdate=false
  scene.add(mesh)
  // Warm the material on the first view, then omit this whole batch
  // while the airfield is behind the ridge, over three kilometres away.
  let ready=false
  mesh.onAfterRender=()=>{ready=true}
  return (d,camera)=>{
    mesh.visible=!ready||d>3900||camera?.z< -3900
  }
}
