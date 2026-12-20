import * as T from 'three'
import { TAU } from './math.js'
import { cloth,swatchBounds } from './pilot-fabric.js'

export const v3 = (x=0,y=0,z=0) => new T.Vector3(x,y,z)
const signed = (v,p) => Math.sign(v)*Math.pow(Math.abs(v),p)

// A single draw for related cloth panels. Topology and UVs stay fixed as
// the suit inflates. Only positions and normals are sent on subsequent frames.
export class Skin extends T.Mesh {
  constructor(material) {
    super(new T.BufferGeometry(),material)
    this.castShadow = this.receiveShadow = true
    this.vertices = []
    this.tex = []
    this.tint = []
    this.indices = []
  }
  panel(cols,rows,swatch=cloth.flat,colour=0xffffff,reverse=false,mirror=false) {
    const start=this.vertices.length/3, stride=cols+1
    const rgb=new T.Color(colour)
    const [tx,ty,width]=swatchBounds[swatch]
    for(let j=0;j<=rows;j++) for(let i=0;i<=cols;i++) {
      this.vertices.push(0,0,0)
      this.tint.push(rgb.r,rgb.g,rgb.b)
      this.tex.push((tx+width*(mirror?1-i/cols:i/cols))/2048,(ty+width*j/rows)/2048)
      if(i<cols&&j<rows) {
        const a=start+i+j*stride, b=a+stride
        if(reverse) this.indices.push(a,a+1,b,b,a+1,b+1)
        else this.indices.push(a,b,a+1,b,b+1,a+1)
      }
    }
    return (i,j,x,y,z) => {
      const a=3*(start+i+j*stride)
      this.vertices[a]=x
      this.vertices[a+1]=y
      this.vertices[a+2]=z
    }
  }
  seal(radius=0) {
    const geo=this.geometry
    this.vertices=new Float32Array(this.vertices)
    geo.setIndex(this.indices)
    geo.setAttribute('position',new T.BufferAttribute(this.vertices,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(this.tex,2))
    geo.setAttribute('color',new T.Float32BufferAttribute(this.tint,3))
    this.indices=this.tex=this.tint=null
    geo.computeVertexNormals()
    if(radius) {
      geo.attributes.position.setUsage(T.DynamicDrawUsage)
      geo.attributes.normal.setUsage(T.DynamicDrawUsage)
      geo.boundingSphere=new T.Sphere(v3(),radius)
    }
    return this
  }
  refresh() {
    // Rebuild the area-weighted normals in the fixed, indexed pattern.
    // Direct writes keep the cost low during deployment, when both wings
    // and the canopy change shape at the same time.
    const {position,normal}=this.geometry.attributes
    const p=position.array,n=normal.array,tri=this.geometry.index.array
    n.fill(0)
    for(let i=0;i<tri.length;i+=3) {
      const a=3*tri[i],b=3*tri[i+1],c=3*tri[i+2]
      const x=p[c]-p[b],y=p[c+1]-p[b+1],z=p[c+2]-p[b+2]
      const u=p[a]-p[b],v=p[a+1]-p[b+1],w=p[a+2]-p[b+2]
      const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
      n[a]+=nx
      n[a+1]+=ny
      n[a+2]+=nz
      n[b]+=nx
      n[b+1]+=ny
      n[b+2]+=nz
      n[c]+=nx
      n[c+1]+=ny
      n[c+2]+=nz
    }
    for(let i=0;i<n.length;i+=3) {
      const x=n[i],y=n[i+1],z=n[i+2]
      const scale=1/(Math.sqrt(x*x+y*y+z*z)||1)
      n[i]=x*scale
      n[i+1]=y*scale
      n[i+2]=z*scale
    }
    position.needsUpdate=normal.needsUpdate=true
  }
  // Rounded cross sections running from head to feet.
  loft(sections,n,swatch,colour,round=1) {
    const set=this.panel(n,sections.length-1,swatch,colour)
    sections.forEach(([x,y,z,rx,ry],j)=>{
      for(let i=0;i<=n;i++) {
        // Sample the flatter portions of a superellipse more densely. The
        // same spacing in angle would stretch the centre of the print.
        let u=i/n
        if(round<1) {
          const quadrant=Math.floor(4*u),q=4*u-quadrant
          u=(quadrant+q**(1/round)/(q**(1/round)+(1-q)**(1/round)))/4
        }
        const a=TAU*(u-.5)
        set(i,j,x+rx*signed(Math.sin(a),round),y+ry*signed(Math.cos(a),round),z)
      }
    })
  }
  bead(x,y,z,rx,ry,rz,colour,n=8,swatch=cloth.flat) {
    const m=Math.max(3,n>>1)
    const rings=[]
    for(let i=0;i<=m;i++){
      const angle=Math.PI*(i/m-.5),r=Math.cos(angle)
      rings.push([x,y,z+rz*Math.sin(angle),rx*r,ry*r])
    }
    this.loft(rings,n,swatch,colour)
  }
  // The two edges of a piece of webbing are defined at each station.
  strip(stations,colour,swatch=cloth.web) {
    const set=this.panel(1,stations.length-1,swatch,colour)
    stations.forEach(([x,y,z,dx,dy=0,dz=0],j)=>{
      set(0,j,x-dx,y-dy,z-dz)
      set(1,j,x+dx,y+dy,z+dz)
    })
  }
}

const frame=new T.Matrix4(),ax=v3(),ay=v3(),az=v3()
export function align(object,start,end) {
  az.subVectors(end,start).normalize()
  ax.set(az.z,0,-az.x).normalize()
  ay.crossVectors(az,ax)
  object.position.copy(start)
  object.quaternion.setFromRotationMatrix(frame.makeBasis(ax,ay,az))
}

// Link a garment across a flexing joint, carrying its sections through
// the bend so the elbow/knee stays closed when the arm or leg folds.
export function sleeve(skin,swatch,radii,n) {
  const set=skin.panel(n,radii.length-1,swatch)
  const ring=[],creases=[]
  for(let i=0;i<=n;i++){
    const t=TAU*(i/n-.5)
    ring.push([Math.sin(t),Math.cos(t)])
  }
  // The inside of a bent sleeve compresses in narrow diagonal folds.
  // Precompute the creases in pattern space so they stay sewn to the cloth.
  if(n>6)for(let j=0;j<radii.length;j++){
    const u=radii[j][0]
    const pinch=Math.exp(-23*(u-1)**2)+.81*Math.exp(-77*(u-1.84)**2)
    const wrinkle=[]
    for(let i=0;i<=n;i++){
      const a=TAU*(i/n-.5),t=31*u-2*Math.sin(2*a)
      const pleat=.56*Math.sin(t+2*a)+.26*Math.cos(7*a-t*.64)+.18*Math.sin(5*a+u*21)
      wrinkle.push(pleat*(.019+.077*pinch))
    }
    creases.push(wrinkle)
  }
  const upper=v3(),lower=v3(),p=v3(),xAxis=v3()
  const rotation=new T.Quaternion()
  return (a,b,c,scale=1) => {
    upper.subVectors(b,a).normalize()
    lower.subVectors(c,b).normalize()
    const bend=.54+.55*(1-upper.dot(lower))
    xAxis.set(upper.z,0,-upper.x).normalize()
    for(let j=0;j<radii.length;j++) {
      const [u,r,ry=r]=radii[j]
      if(u<1) p.lerpVectors(a,b,u)
      else p.lerpVectors(b,c,u-1)
      az.lerpVectors(upper,lower,Math.max(0,Math.min(1,(u-.72)/.56))).normalize()
      // Parallel transport keeps the zipper on the same side of the arm
      // when the elbow bends past ninety degrees under the canopy.
      rotation.setFromUnitVectors(upper,az)
      ax.copy(xAxis).applyQuaternion(rotation)
      ay.crossVectors(az,ax)
      for(let i=0;i<=n;i++) {
        const radius=n<=6?scale:scale*(1+bend*creases[j][i])
        const x=radius*r*ring[i][0], y=radius*ry*ring[i][1]
        set(i,j,p.x+ax.x*x+ay.x*y,p.y+ax.y*x+ay.y*y,p.z+ax.z*x+ay.z*y)
      }
    }
  }
}

export function strap(skin,width,tint,swatch=cloth.web) {
  const set=skin.panel(1,1,swatch,tint)
  return (a,b) => {
    set(0,0,a.x-width,a.y,a.z)
    set(1,0,a.x+width,a.y,a.z)
    set(0,1,b.x-width,b.y,b.z)
    set(1,1,b.x+width,b.y,b.z)
  }
}
