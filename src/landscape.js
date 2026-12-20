import * as T from 'three'
import { height,STEP } from './terrain.js'

const detail=[168,168,168,168,192,220,248,252,252,236,204]
const side=(quality,index)=>quality===2?detail[index]:quality===1?120:80

// Half widths for the 4–128 m grids. Distant trees follow the same
// transition between levels that supports their root positions.
export const ringRadii=quality=>Array.from({length:6},(_,i)=>side(quality,i+3)*(2<<i))

// Mesh rings snap by two cells, so the inner hole of a ring is always on
// coarse vertices. As a ring moves only the exposed strips are resampled.
export function createLandscape(scene,quality=2,geology,sample=height) {
  const focus=new T.Vector2()
  const material=geology.make()
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  for(const m of [material,depth]) {
    const prior=m.onBeforeCompile
    m.onBeforeCompile=function(shader,renderer) {
      prior.call(this,shader,renderer)
      shader.uniforms.focus={value:focus}
      shader.vertexShader=`
        uniform vec2 focus;
        attribute vec2 nextGrid;
      `+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec2 dist=abs(transformed.xz-focus);
        float k=max(dist.x,dist.y)*nextGrid.y;
        transformed.y=mix(transformed.y,nextGrid.x,smoothstep(0.68,0.97,k));
      `)
    }
  }
  const rings=[]
  const count=quality===0?12:11
  for(let i=0;i<count;i++) {
    const ring=new Ring(side(quality,i),STEP*2**i,i,material,depth)
    ring.sample=ring.cell>=8?sample:height
    rings.push(ring)
    scene.add(ring.mesh)
  }
  return {
    update(x,d){
      focus.set(x,-d)
      for(let i=0;i<rings.length;i++)rings[i].update(x,d,rings[i-1])
    },
    dispose(){
      for(const r of rings){r.mesh.removeFromParent();r.mesh.geometry.dispose()}
      material.dispose()
      depth.dispose()
    }
  }
}

class Ring {
  constructor(n,cell,index,material,depth) {
    this.n=n
    this.cell=cell
    this.index=index
    const size=(n+1)**2
    this.y=new Float32Array((n+3)**2)
    this.temp=new Float32Array(this.y.length)
    const geo=new T.BufferGeometry()
    for(const [name,dim] of [['position',3],['normal',3],['nextGrid',2]]) {
      geo.setAttribute(name,new T.BufferAttribute(new Float32Array(size*dim),dim).setUsage(T.DynamicDrawUsage))
    }
    geo.setIndex(new T.BufferAttribute(new Uint16Array(n*n*6),1).setUsage(T.DynamicDrawUsage))
    const mesh=new T.Mesh(geo,material)
    mesh.customDepthMaterial=depth
    mesh.frustumCulled=false
    mesh.castShadow=cell<=4
    mesh.receiveShadow=true
    mesh.renderOrder=index
    this.mesh=mesh
    this.x=this.d=Infinity
  }

  update(x,d,fine) {
    const {cell,n}=this
    const u=Math.round(x/(cell*2))*2-n/2
    const v=Math.round(d/(cell*2))*2-n/2
    if(u!==this.x||v!==this.d)this.move(u,v)
    const i=fine?fine.x*.5-u:0
    const j=fine?fine.d*.5-v:0
    if(i!==this.i||j!==this.j)this.triangulate(i,j,fine?fine.n/2:0)
  }

  move(u,v) {
    const {n,cell,y:old,temp:h,x,d}=this
    const w=n+3
    const shiftX=u-x,shiftD=v-d
    this.x=u;this.d=v;this.y=h;this.temp=old
    for(let j=0;j<w;j++){
      const row=j*w,source=(j+shiftD)*w
      const reuse=source>=0&&source<old.length&&Math.abs(shiftX)<w
      for(let i=0;i<w;i++) {
        const a=i+shiftX
        h[row+i]=reuse&&a>=0&&a<w?old[source+a]:this.sample((u+i-1)*cell,(v+j-1)*cell,cell)
      }
    }
    const {position,normal,nextGrid}=this.mesh.geometry.attributes
    const p=position.array,g=nextGrid.array,b=normal.array
    const inv=1/(cell*n*.5)
    let m=0,k=0
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
      const a=(j+1)*w+i+1
      const target=(j&1)?((i&1)?w-1:w):i&1
      g[k++]=(h[a-target]+h[a+target])*.5
      g[k++]=inv
      const dx=h[a-1]-h[a+1], dz=h[a+w]-h[a-w]
      const len=1/Math.sqrt(dx*dx+dz*dz+4*cell*cell)
      p[m]=(u+i)*cell; b[m++]=dx*len
      p[m]=h[a]; b[m++]=2*cell*len
      p[m]=-(v+j)*cell; b[m++]=dz*len
    }
    position.needsUpdate=normal.needsUpdate=nextGrid.needsUpdate=true
  }

  triangulate(a,b,span) {
    const {n}=this,w=n+1
    this.i=a;this.j=b
    const geo=this.mesh.geometry,f=geo.index.array
    // Collapse odd edge vertices onto matched parent vertices to avoid
    // T-junction cracks at the boundary of adjacent resolutions.
    function at(i,j){
      if((i===0||i===n)&&(j&1))j--
      if((j===0||j===n)&&(i&1))i--
      return j*w+i
    }
    let k=0
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      if(this.index&&i>=a&&i<a+span&&j>=b&&j<b+span)continue
      const A=at(i,j),B=at(i+1,j),C=at(i,j+1),D=at(i+1,j+1)
      f[k++]=A;f[k++]=B;f[k++]=C
      f[k++]=C;f[k++]=B;f[k++]=D
    }
    geo.index.needsUpdate=true
    geo.setDrawRange(0,k)
  }
}

