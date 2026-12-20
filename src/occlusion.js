import * as T from 'three'

// Short-range ambient obscurance reconstructed from the lens depth buffer.
// Samples follow a spiral in the image, then fall off in view-space metres.
// A two-channel buffer carries visibility and depth through the edge filter.
const fragment=`
uniform sampler2D surfaceDepth;
uniform vec4 frustum;
uniform vec2 pixel;
uniform vec2 clipPlane;
varying vec2 coord;

vec3 viewPoint(vec2 uv) {
  float z=textureLod(surfaceDepth,uv,0.).r;
  float depth=clipPlane.x*clipPlane.y/(clipPlane.y-z*(clipPlane.y-clipPlane.x));
  return vec3((uv*2.-1.+frustum.zw)*frustum.xy,-1.)*depth;
}

vec3 flank(vec3 p,vec2 uv,vec2 delta) {
  vec3 r=viewPoint(uv+delta)-p;
  vec3 l=p-viewPoint(uv-delta);
  return abs(r.z)<abs(l.z)?r:l;
}

void main() {
  vec2 uv=(floor((coord*.5+.5)/pixel)+.5)*pixel;
  vec3 p=viewPoint(uv);
  float depth=-p.z;
  if(depth>760.){
    gl_FragColor=vec4(1.,depth,0.,1.);
    return;
  }
  vec3 n=cross(flank(p,uv,vec2(pixel.x,0.)),flank(p,uv,vec2(0.,pixel.y)));
  n*=inversesqrt(max(1e-21,dot(n,n)));
  float rotation=6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  vec2 dir=vec2(cos(rotation),sin(rotation));
  mat2 spin=mat2(-.73737,.67549,-.67549,-.73737);
  float radius=min(depth*.228+.09,44.);
  float pixels=min(radius/(depth*frustum.y*pixel.y*2.),116.);
  float bias=depth*(.00077+depth*.0000019);
  float shade=0.;
  for(int i=0;i<22;i++) {
    float t=(float(i)+.38)/22.;
    vec2 shift=floor(dir*(1.+pixels*t*t)+.5);
    vec3 v=viewPoint(uv+shift*pixel)-p;
    float rr=dot(v,v);
    float cosine=(dot(v,n)-bias)*inversesqrt(rr+.000001);
    float fade=max(0.,1.-rr/(radius*radius));
    shade+=max(0.,cosine-.079)*fade;
    dir=spin*dir;
  }
  float strength=2.75*(1.-smoothstep(185.,760.,depth));
  float visibility=max(.38,1.-strength*shade/22.);
  gl_FragColor=vec4(visibility,depth,0.,1.);
}
`

export const contactShade=`
uniform sampler2D shade;
uniform vec2 shadePixel;
uniform float contactPower;
float darken(vec2 uv,float depth) {
  vec2 sum=vec2(.018);
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
    vec2 q=textureLod(shade,uv+shadePixel*vec2(float(i),float(j)),0.).rg;
    float bias=(q.y-depth)/max(.001,depth);
    float weight=1./(1.+bias*bias*594.+.32*float(i*i+j*j));
    sum+=vec2(q.x,1.)*weight;
  }
  return mix(1.,sum.x/sum.y,contactPower);
}
`

export function createOcclusion(vertexShader,surfaceDepth) {
  const target=new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,format:T.RGFormat,depthBuffer:false,
    magFilter:T.NearestFilter,minFilter:T.NearestFilter
  })
  const uniforms={
    frustum:{value:new T.Vector4()},clipPlane:{value:new T.Vector2()},
    pixel:{value:new T.Vector2()},surfaceDepth:{value:surfaceDepth}
  }
  const pixel=new T.Vector2()
  const material=new T.ShaderMaterial({vertexShader,fragmentShader:fragment,uniforms,depthTest:false,depthWrite:false})
  function resize(w,h) {
    target.setSize(Math.ceil(w*.5),Math.ceil(h*.5))
    pixel.set(1/target.width,1/target.height)
    uniforms.pixel.value.set(1/w,1/h)
  }
  function update(cam) {
    const m=cam.projectionMatrix.elements
    uniforms.frustum.value.set(1/m[0],1/m[5],m[8],m[9])
    uniforms.clipPlane.value.set(cam.near,cam.far)
  }
  return {target,material,pixel,resize,update}
}
