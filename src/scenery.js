import * as T from 'three'
import { createKit } from './landing-kit.js'
import { createChalets } from './chalets.js'
import { createFarmProps } from './farm-props.js'

// On small screens the fraction of a distant rock that survives rasterization
// can be smaller than a pixel. Keep the original triangles and normals, and
// only stream the index runs that affect the current view or its shadows.
function lowDetail(mesh,parts) {
  const original=mesh.geometry
  const index=original.index.array
  const active=new T.BufferAttribute(new index.constructor(index.length),1).setUsage(T.DynamicDrawUsage)
  const compact=new T.BufferGeometry()
  for(const [name,a] of Object.entries(original.attributes))compact.setAttribute(name,a)
  compact.setIndex(active)
  compact.boundingBox=original.boundingBox
  compact.boundingSphere=original.boundingSphere
  let at=0
  const surfaces=parts.map(({x0,x1,y0,y1,d0,d1,indices})=>{
    const span=Math.max(x1-x0,y1-y0,d1-d0)
    const r=Math.hypot(x1-x0,y1-y0,d1-d0)*.5
    const sphere=new T.Sphere(new T.Vector3((x0+x1)/2,(y0+y1)/2,-(d0+d1)/2),r)
    const segment=index.subarray(at,at+indices.length)
    at+=indices.length
    return {sphere,span,segment,flags:0}
  })
  let shadowEnd=0,viewStart=0,viewEnd=0
  mesh.onBeforeShadow=()=>compact.setDrawRange(0,shadowEnd)
  mesh.onBeforeRender=()=>compact.setDrawRange(viewStart,viewEnd-viewStart)
  function restore() {
    mesh.geometry=original
    mesh.visible=mesh.castShadow=true
  }
  function update(frustum,depth,cut,focus,sun,right,up,offset) {
    mesh.geometry=compact
    const box=compact.boundingBox
    const shadows=box.distanceToPoint(focus)<336
    const view=frustum.intersectsBox(box)
    if(!shadows&&!view){mesh.visible=false;return}
    let shadowOnly=0,both=0,mainOnly=0,dirty=false
    for(const part of surfaces) {
      const {center:c,radius:r}=part.sphere
      let flags=0
      if(shadows) {
        offset.subVectors(c,focus)
        // Match the sun's 78 m half-width with extra room for camera
        // travel between updates and for the outer shadow samples.
        if(Math.abs(offset.dot(right))<88+r && Math.abs(offset.dot(up))<88+r &&
            Math.abs(offset.dot(sun))<313+r)flags=1
      }
      if(view) {
        const d=-(depth[2]*c.x+depth[6]*c.y+depth[10]*c.z+depth[14])
        if(part.span>(d-r-118)*cut && frustum.intersectsSphere(part.sphere))flags|=2
      }
      if(flags!==part.flags)dirty=true
      part.flags=flags
      if(flags===1)shadowOnly+=part.segment.length
      if(flags===2)mainOnly+=part.segment.length
      if(flags===3)both+=part.segment.length
    }
    // Shadow only | shared | colour only. The two passes read overlapping
    // intervals of one buffer and a visible surface is uploaded just once.
    shadowEnd=shadowOnly+both
    viewStart=shadowOnly
    viewEnd=shadowEnd+mainOnly
    mesh.visible=viewEnd>0
    mesh.castShadow=shadowEnd>0
    if(!mesh.visible||!dirty)return
    let a=0,b=shadowOnly,c=shadowEnd
    for(const {flags,segment} of surfaces) {
      if(flags===1){active.array.set(segment,a);a+=segment.length}
      if(flags===2){active.array.set(segment,c);c+=segment.length}
      if(flags===3){active.array.set(segment,b);b+=segment.length}
    }
    active.clearUpdateRanges()
    active.addUpdateRange(0,viewEnd)
    active.needsUpdate=true
  }
  return {update,restore}
}

function rockVisibility(groups,ridge) {
  const matrix=new T.Matrix4(),frustum=new T.Frustum(),focus=new T.Vector3()
  const right=new T.Vector3(),up=new T.Vector3(),offset=new T.Vector3()
  const eye=new T.Vector3(),rotation=new T.Quaternion(),sun0=new T.Vector3()
  let batches,lastScale=0

  // A roll or off-centre lens can swing a corner into a new part of the
  // mountain. Reuse a padded view only while all four rays fit inside it.
  function enclosed(camera) {
    for(let i=0;i<4;i++) {
      offset.set(i&1?1:-1,i&2?1:-1,0)
        .applyMatrix4(camera.projectionMatrixInverse).applyQuaternion(camera.quaternion)
      for(let j=0;j<4;j++)if(frustum.planes[j].normal.dot(offset)<0)return false
    }
    return true
  }

  return (s,quality,camera,height)=>{
    if(quality!==0||!camera||!height) {
      if(lastScale)for(const batch of batches)batch.restore()
      lastScale=0
      return
    }
    if(!batches)batches=groups.map(({mesh,parts})=>lowDetail(mesh,parts))
    const sun=ridge.uniforms.sunVector.value
    const scale=camera.projectionMatrix.elements[5]*height*.5
    if(Math.abs(scale-lastScale)<.023*scale && sun.equals(sun0) &&
        Math.abs(rotation.dot(camera.quaternion))>.99978 &&
        eye.distanceToSquared(camera.position)<36 &&
        (s.x-focus.x)**2+(s.y-focus.y)**2+(s.d+focus.z)**2<36 && enclosed(camera))return
    lastScale=scale
    eye.copy(camera.position)
    rotation.copy(camera.quaternion)
    sun0.copy(sun)
    camera.updateMatrixWorld()
    matrix.copy(camera.projectionMatrix)
    matrix.elements[0]*=.90
    matrix.elements[5]*=.90
    matrix.multiply(camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(matrix)
    for(const plane of frustum.planes)plane.constant+=8
    focus.set(s.x,s.y,-s.d)
    right.set(sun.z,0,-sun.x).normalize()
    up.crossVectors(sun,right)
    for(const batch of batches)batch.update(frustum,camera.matrixWorldInverse.elements,
      2.4/scale,focus,sun,right,up,offset)
  }
}

export function createScenery(scene,world,ridge,geology){
  const groups=new Map(),natural=[]
  const colors={timber:0x674327,plank:0xa28c6b,cable:0x474342}
  // Count once and write directly into the upload buffers. The shared
  // contact surfaces already give us tight bounds for each part.
  for(const shape of world.forms) {
    const {kind,indices}=shape
    if(shape.farm||kind==='plaster'||kind==='roof')continue
    const key=kind+Math.floor(shape.d0/430)
    if(!groups.has(key))groups.set(key,{parts:[],size:0,kind})
    const group=groups.get(key)
    group.parts.push(shape)
    group.size+=indices.length*3
  }
  const mat=ridge.apply(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  const rock=geology.make(1),ice=geology.make(2)
  for(const {parts,size,kind} of groups.values()){
    const geometry=new T.BufferGeometry()
    const floats=parts.reduce((sum,part)=>sum+part.v.length,0)
    const pos=new Float32Array(floats)
    const index=floats<65535*3?new Uint16Array(size/3):new Uint32Array(size/3)
    const col=colors[kind]?new Float32Array(floats):null
    const tint=new T.Color()
    const bounds=new T.Box3(),v3=new T.Vector3()
    let j=0,face=0
    for(const {v,indices,seed,paint,x0,x1,y0,y1,d0,d1} of parts){
      bounds.expandByPoint(v3.set(x0,y0,-d1))
      bounds.expandByPoint(v3.set(x1,y1,-d0))
      const first=j/3
      pos.set(v,j)
      if(col){
        tint.set(paint??colors[kind]).multiplyScalar(.78+.42*seed)
        for(let k=j;k<j+v.length;k+=3)tint.toArray(col,k)
      }
      for(let k=0;k<indices.length;k++)index[face++]=first+indices[k]
      j+=v.length
    }
    geometry.boundingBox=bounds
    geometry.boundingSphere=bounds.getBoundingSphere(new T.Sphere())
    geometry.setAttribute('position',new T.BufferAttribute(pos,3))
    geometry.setIndex(new T.BufferAttribute(index,1))
    geometry.computeVertexNormals()
    if(col)geometry.setAttribute('color',new T.BufferAttribute(col,3))
    ridge.cast.cache(geometry)
    const m=new T.Mesh(geometry,kind==='rock'?rock:kind==='ice'?ice:mat)
    m.castShadow=m.receiveShadow=true
    scene.add(m)
    if(kind==='rock'||kind==='ice')natural.push({mesh:m,parts})
  }
  const visibility=rockVisibility(natural,ridge)
  const cables=world.cables.filter(c=>c.kind!=='flag')
  const rope=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,6),new T.MeshLambertMaterial({color:0x312b24}),cables.length)
  const obj=new T.Object3D()
  cables.forEach(({a,b,r},i)=>{
    const A=new T.Vector3(a[0],a[1],-a[2]),B=new T.Vector3(b[0],b[1],-b[2])
    obj.position.copy(A).lerp(B,.5)
    obj.scale.set(r,A.distanceTo(B),r)
    obj.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),B.sub(A).normalize())
    obj.updateMatrix()
    rope.setMatrixAt(i,obj.matrix)
  })
  rope.castShadow=true
  scene.add(rope)
  const farms=createFarmProps(scene,world,ridge)
  const village=createChalets(scene,world,ridge)
  const kit=createKit(scene,world,ridge)
  return {update(s,quality,light,camera,lens,bufferHeight){
    visibility(s,quality,lens,bufferHeight)
    farms?.(s.d,camera)
    village.update(s,quality,light,camera)
    kit.update(s,quality)
  }}
}
