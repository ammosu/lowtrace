import * as T from 'three'

// A sunward depth atlas for the stationary rock, ice and bridge geometry.
// Its long axis follows the mountainside. The map is rendered only when
// the player changes the lighting. Close to the pilot, a finer moving
// map takes over and includes the pilot, terrain and trees.
export const distantShadows=`
uniform mat4 castMatrix;
uniform sampler2D castMap;
uniform vec2 castTexel;

float castTap(vec2 uv,float depth){
  float delta=(depth-texture2D(castMap,uv).x)*10500.;
  return smoothstep(.73,2.49,delta);
}
float castLight(vec3 place) {
  vec3 c=(castMatrix*vec4(place,1.)).xyz*.5+.5;
  vec3 margin=min(c,1.-c);
  if(min(margin.z,min(margin.x,margin.y))<=0.)return 1.;
  vec2 p=c.xy/castTexel-.5;
  vec2 uv=(floor(p)+.5)*castTexel;
  vec2 t=fract(p);
  float a=castTap(uv,c.z);
  float b=castTap(uv+vec2(castTexel.x,0.),c.z);
  float d=castTap(uv+vec2(0.,castTexel.y),c.z);
  float e=castTap(uv+castTexel,c.z);
  return 1.-mix(mix(a,b,t.x),mix(d,e,t.x),t.y);
}
`

export function createCast(renderer) {
  const scene=new T.Scene()
  const depth=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,10500.1)
  const uniforms={
    castMap:{value:null},castMatrix:{value:new T.Matrix4()},castTexel:{value:new T.Vector2()}
  }
  let target
  function cache(geometry) {
    const mesh=new T.Mesh(geometry,depth)
    scene.add(mesh)
  }
  function set(dir,quality) {
    if(!scene.children.length)return
    const focus=new T.Vector3(0,1304,-3990)
    camera.position.copy(focus).addScaledVector(dir,5200)
    camera.up.set(0,-.36,-1).normalize()
    camera.lookAt(focus)
    camera.updateMatrixWorld()
    const box=new T.Box3()
    const v=new T.Vector3()
    for(const {geometry} of scene.children) {
      if(!geometry.boundingBox)geometry.computeBoundingBox()
      const {min,max}=geometry.boundingBox
      for(let i=0;i<8;i++)box.expandByPoint(v.set(i&1?max.x:min.x,i&2?max.y:min.y,i&4?max.z:min.z).applyMatrix4(camera.matrixWorldInverse))
    }
    camera.left=box.min.x-15
    camera.right=box.max.x+15
    camera.top=box.max.y+15
    camera.bottom=box.min.y-15
    camera.updateProjectionMatrix()
    uniforms.castMatrix.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const h=Math.min([1024,2048,4096][quality],renderer.capabilities.maxTextureSize)
    const w=h/2
    if(!target||target.height!==h){
      target?.dispose()
      target=new T.WebGLRenderTarget(w,h,{format:T.RedFormat,
        depthTexture:new T.DepthTexture(w,h,T.UnsignedIntType)})
      uniforms.castMap.value=target.depthTexture
      uniforms.castTexel.value.set(1/w,1/h)
    }
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
  }
  return {cache,set,uniforms}
}
