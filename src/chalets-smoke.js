import * as T from 'three'

// Cold chimney vapour. Puffs disperse downwind and curl in the same mild
// cross-valley breeze. A single batch covers all occupied houses.
const vertex=`
  uniform float clock, strength;
  attribute vec2 plume;
  varying vec2 st;
  varying float alpha;
  void main(){
    float seed=plume.y;
    float age=fract(plume.x+clock*(.162+.036*seed)+seed);
    float turn=sin(13.*age-1.87*clock+31.*seed);
    float gust=sin(5.4*age-1.13*clock+19.*seed);
    float dist=length(cameraPosition-position);
    vec3 delta=vec3(4.1+gust*.83,4.8+turn*.21+seed*1.63,-1.4+turn*.33)*age;
    delta.y-=age*age*1.36;
    delta.xz*=.4+age;
    vec4 mvPosition=modelViewMatrix*vec4(position+delta,1.);
    st=uv*2.-1.;
    mvPosition.xy+=st*(.28+age*(1.1+.28*turn));
    alpha=strength*(1.-smoothstep(.27,1.,age))*(1.-smoothstep(310.,610.,dist));
    alpha*=smoothstep(.22,1.4,-mvPosition.z);
    gl_Position=projectionMatrix*mvPosition;
  }
`
const fragment=`
  varying vec2 st;
  varying float alpha;
  void main(){
    float f=max(0.,1.-dot(st,st));
    gl_FragColor=vec4(.48,.49,.51,alpha*f*f);
  }
`

export function chimneySmoke(scene,designs){
  const pos=[],uv=[],plume=[],ix=[]
  for(const {house,chimney} of designs){
    if(!chimney||house.seed<.26)continue
    const {x,z}=chimney,c=Math.cos(house.angle),s=Math.sin(house.angle)
    const top=house.y+house.h+3.58-2.6*Math.abs(x)/(house.w+.88)
    for(let i=0;i<17;i++){
      const p=pos.length/3
      for(let j=0;j<4;j++){
        pos.push(house.x+x*c-z*s,top,-house.d+x*s+z*c)
        plume.push(i/17,house.seed)
      }
      uv.push(0,0,1,0,1,1,0,1)
      ix.push(p,p+1,p+2,p,p+2,p+3)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('plume',new T.Float32BufferAttribute(plume,2))
  geo.setIndex(ix)
  const uniforms={clock:{value:0},strength:{value:0}}
  const mat=new T.ShaderMaterial({
    vertexShader:vertex,fragmentShader:fragment,uniforms,
    transparent:true,depthWrite:false
  })
  const mesh=new T.Mesh(geo,mat)
  mesh.visible=false
  scene.add(mesh)
  return {
    update(s,quality,light){
      mesh.visible=light>0&&quality>0&&s.d>5600
      uniforms.clock.value=s.t??0
      uniforms.strength.value=light===4?.162:.106
    },
    dispose(){
      scene.remove(mesh)
      geo.dispose()
      mat.dispose()
    }
  }
}
