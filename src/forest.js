import * as T from 'three'
import { ringRadii } from './landscape.js'
import { canopyCover } from './forestFloor.js'
import { X0,D0,CELL } from './relief.js'
import { species, paintBranches, growTree, bakeCrowns, tileSize, bakeWidth, bakeHeight, crownBounds } from './forestModels.js'

const vertex = /* glsl */`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  #include <fog_pars_vertex>
  #include <shadowmap_pars_vertex>
  attribute vec4 site;     // World position and maximum crown radius
  attribute vec3 tree;     // Height, seed, species
  #ifdef CROWN
    uniform vec2 crownBounds[12];
    #ifdef CAST
      uniform vec3 sunVector;
    #else
      uniform vec2 farLimit;
    #endif
  #else
    attribute vec4 frond;  // Texture coordinates, layer, ambient occlusion
  #endif
  uniform vec4 forestFocus;
  uniform vec3 foreground;
  uniform vec2 forestClock;
  varying vec3 vLeaf;
  varying vec3 vHue;
  varying vec3 vEye;
  varying vec3 vN;
  varying vec4 vPlant;
  varying vec2 vTreeLight;
  varying vec2 vDepth;
  // ridgeLight
  uniform sampler2D bedrock;
  uniform float grids[6];

  // Distant triangles are much wider than the ground at the trunk.
  // Interpolate their endpoints across the same diagonal as the mesh.
  // Residual heights are measured about the (linear) mean valley slope.
  float floorHeight(vec2 place,float cell){
    vec2 grid=place/cell;
    vec2 fraction=fract(grid);
    float signStep=fraction.x+fraction.y>1.?-1.:1.;
    vec2 origin=floor(grid)*cell;
    if(signStep<0.){
      fraction=1.-fraction;
      origin+=cell;
    }
    ivec2 i=ivec2((origin-vec2(${X0}.,${D0}.))/${CELL}.);
    int k=int(signStep*cell/${CELL}.);
    float y=texelFetch(bedrock,i,0).r*(1.-fraction.x-fraction.y);
    y+=texelFetch(bedrock,i+ivec2(k,0),0).r*fraction.x;
    y+=texelFetch(bedrock,i+ivec2(0,k),0).r*fraction.y;
    return y+2728.-.365*place.y;
  }

  float rootOffset(vec2 delta){
    float dist=max(abs(delta.x),abs(delta.y));
    if(dist<=grids[0]*.68)return 0.;
    int level=0;
    float cell=4.;
    for(int i=1;i<6;++i)if(dist>grids[i]*.68){
      level=i;
      cell*=2.;
    }
    float t=smoothstep(.68,.97,dist/grids[level]);
    vec2 p=vec2(site.x,-site.z);
    float lo=level==0?site.y:floorHeight(p,cell);
    float hi=floorHeight(p,cell*2.);
    return mix(lo,hi,t)-site.y;
  }

  void main() {
    vec3 centre = site.xyz + vec3(0.,tree.x*.5,0.);
    vec3 eye = normalize(cameraPosition-centre);
    vec3 fromPilot = forestFocus.xyz-centre;
    vec3 fromLens = foreground-centre;
    float distanceToTree = sqrt(min(dot(fromPilot,fromPilot),dot(fromLens,fromLens)));
    float range = forestFocus.w * clamp(sqrt(tree.x*.0625),.75,1.15);
    float blend = smoothstep(range*.67,range,distanceToTree);
    float seed = tree.y, kind = tree.z;
    float tint = fract(seed*23.2);
    float yaw = seed*6.283;
    float c = cos(yaw), s = sin(yaw);
    vec3 pos;
    #ifdef CROWN
      // Stretch a camera-facing impostor by its apparent width when seen
      // from above, so the treetops remain full even in a vertical dive.
      #ifdef CAST
        // Orthographic projection through the foliage from the sun.
        eye=normalize(sunVector);
        vTreeLight=vec2(1.,distanceToTree);
      #else
        if (farLimit.y>0.) blend *= 1.-smoothstep(farLimit.x,farLimit.y,length(fromLens));
        if (blend == 0.) { gl_Position = vec4(2.,2.,2.,1.); return; }
      #endif
      vec3 right = normalize(vec3(eye.z+.000001,0.,-eye.x));
      vec3 up = cross(eye,right);
      float w = abs(eye.y)*site.w;
      float h = length(eye.xz)*tree.x;
      float q = w/(w+h);
      float taper = 1.-.065*smoothstep(.28,.74,q)*step(kind,1.5);
      // Invert the nonuniform elevation samples in bakeCrowns.
      float k = q < .16 ? q/.16 : q < .38 ? 1.+(q-.16)/.22 : min(2.999,2.+(q-.38)/.62);
      int slot = int(kind)*4+int(k);
      vec2 span = mix(crownBounds[slot],crownBounds[slot+1],fract(k));
      pos = site.xyz + vec3(0.,tree.x*uv.y,0.)
        + right*(uv.x-.5)*site.w*2.2*taper
        + up*((w*taper+h)*mix(span.x,span.y,uv.y)-uv.y*h);
      float azimuth = mod(floor(seed*3.+.5),3.);
      vLeaf = vec3(uv,12.*kind+4.*azimuth+floor(k));
      vN = right;
      vPlant = vec4(blend,uv.y,kind,fract(k));
    #else
      #ifndef CAST
        if (blend == 1.) { gl_Position = vec4(2.,2.,2.,1.); return; }
      #endif
      mat2 spin = mat2(c,s,-s,c);
      pos = position*vec3(site.w,tree.x,site.w);
      pos.xz = spin*pos.xz;
      pos += site.xyz;
      vN = vec3((spin*normal.xz).x,normal.y,(spin*normal.xz).y);
      vLeaf = frond.xyz;
      vPlant = vec4(blend,position.y,kind,frond.w);
    #endif
    pos.y+=rootOffset(fromPilot.xz);
    float gust = sin(forestClock.x*1.3+site.z*.15+site.x*.08+seed*4.);
    pos.x += site.w*pow(max(0.,vPlant.y),2.)*(.085*s+gust*.031);
    vec4 worldPosition = vec4(pos,1.);
    vec4 mvPosition = viewMatrix*worldPosition;
    gl_Position = projectionMatrix*mvPosition;
    #include <logdepthbuf_vertex>
    #ifdef CAST
      vDepth = gl_Position.zw;
    #else
      vEye = eye;
      // Dark needles, amber needles, and olive-gold broadleaf.
      vHue = kind < .5 ? mix(vec3(.031,.061,.050),vec3(.081,.124,.042),tint)
           : kind < 1.5 ? mix(vec3(.465,.114,.014),vec3(.596,.472,.047),tint)
           : mix(vec3(.093,.138,.026),vec3(.439,.317,.048),tint);
      if (kind > 1.5 && tree.x < 5.) {
        // Younger shrubs by the creek still hold their green leaves.
        vHue = mix(vec3(.048,.109,.031),vec3(.286,.358,.072),tint);
      }
      if (kind > .5 && kind < 1.5) {
        // Green needles remain in pockets among the shaded lower branches.
        float fresh = smoothstep(.62,.98,tint)*(1.-smoothstep(.21,.87,vPlant.y));
        vHue = mix(vHue,vec3(.169,.222,.039),fresh);
      }
      vHue = mix(vHue,vec3(.11,.086,.059),forestClock.y*step(.5,kind)*.73);
      vHue *= .79+.42*fract(seed*61.5);
      vTreeLight = vec2(ridgeLight(pos),distanceToTree);
      #include <fog_vertex>
      #ifndef CROWN
        vec3 transformedNormal = mat3(viewMatrix)*vN;
        #include <shadowmap_vertex>
      #endif
    #endif
  }
`

const fragment = /* glsl */`
  #include <common>
  #include <packing>
  #include <logdepthbuf_pars_fragment>
  #include <fog_pars_fragment>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  uniform highp sampler2DArray leafData;
  uniform vec2 forestClock;
  varying vec3 vLeaf;
  varying vec3 vHue;
  varying vec3 vEye;
  varying vec3 vN;
  varying vec4 vPlant;
  varying vec2 vTreeLight;
  varying vec2 vDepth;

  void main() {
    #ifdef CROWN
      // Long, narrow projections otherwise average out the whorls. Keep
      // more of the branch detail until each tree is only a few pixels tall.
      float bias = -1.14-1.06*smoothstep(56.,190.,vTreeLight.y)
                   +1.42*smoothstep(510.,1250.,vTreeLight.y);
      vec4 leaf = texture(leafData,vLeaf,bias);
      leaf = mix(leaf,texture(leafData,vLeaf+vec3(0.,0.,1.),bias),vPlant.w);
      // Avoid cutting off a whole spray at once between elevation samples.
      float keep = fract(dot(gl_FragCoord.xy,vec2(.75488,.56984)));
      float mixAmount = vPlant.w*(1.-vPlant.w);
      float cutoff = mix(.445,.263,smoothstep(185.,1600.,vTreeLight.y));
      if (leaf.a < cutoff+(keep-.5)*(.117+.76*mixAmount)) discard;
    #else
      vec4 leaf = texture(leafData,vLeaf,-1.27);
      if (leaf.a < .46) discard;
    #endif
    #include <logdepthbuf_fragment>
    #ifdef CAST
      #ifdef USE_REVERSED_DEPTH_BUFFER
        float depth = vDepth.x/vDepth.y;
      #else
        float depth = .5*vDepth.x/vDepth.y+.5;
      #endif
      gl_FragColor = packDepthToRGBA(depth);
    #else
      // Complementary coverage. The transition uses a stationary, irregular
      // screen-door pattern that doesn't flicker as the branches move.
      vec3 grain = fract(gl_FragCoord.xyx * vec3(.281,.389,.617));
      grain += dot(grain,grain.yzx+19.19);
      float mask = fract((grain.x+grain.y)*grain.z);
      leaf.rgb /= leaf.a;
      #ifdef CROWN
        if (mask >= vPlant.x) discard;
        float wood = 1.-smoothstep(.015,.1,leaf.r);
        float value = max(.081,leaf.r*1.39-.198);
        float tone = mix(value*(vPlant.z < .5 ? .874 : vPlant.z < 1.5 ? .794 : .85),.31,wood);
        vec2 local = leaf.gb*2.-1.;
        vec3 n = normalize(vN*local.x+vec3(0.,.16+tone*.28+.114*max(0.,vEye.y),0.)
          + vec3(vN.z*-1.,0.,vN.x)*local.y);
        tone += (.059-.042*forestClock.y)*smoothstep(.84,1.,vEye.y)*(1.-wood);
        float hue = tone-.404;
      #else
        if (mask < vPlant.x) discard;
        float wood = leaf.g;
        float tone = leaf.r*vPlant.w*(.57+.47*leaf.a);
        vec3 n = normalize(vN + vec3(leaf.b-.5,leaf.r-.55,leaf.a-.67)*.71*(1.-wood));
        float hue = leaf.b-.5;
      #endif
      float snow = forestClock.y * (1.-wood)*smoothstep(.2,.85,tone+.43*n.y+.11*vPlant.y);
      vec3 albedo = vHue * vec3(1.+hue*.28,1.+hue*.15,1.-hue*.22);
      albedo = mix(albedo,vec3(.137,.080,.042),wood);
      albedo = mix(albedo,vec3(.85,.89,.97),snow)*(.065+1.71*tone);
      vec3 sky = ambientLightColor;
      #if NUM_HEMI_LIGHTS > 0
        sky += mix(hemisphereLights[0].groundColor,hemisphereLights[0].skyColor,.56+n.y*.35);
      #endif
      float height = clamp(vPlant.y,0.,1.);
      vec3 diffuse = sky*(.46+.58*height);
      #if NUM_DIR_LIGHTS > 0
        vec3 sun = inverseTransformDirection(directionalLights[0].direction,viewMatrix);
        float direct = max(0.,dot(n,sun));
        float back = max(0.,-dot(sun,vEye));
        // Approximate occlusion inside distant crowns. Fade in the moving
        // shadow map away from its hard cut-off on nearby boughs.
        float exposed = clamp(.05+.21*height+.33*tone+.47*direct,0.,1.);
        float shadow = .06+.94*exposed*exposed;
        #if !defined(CROWN) && defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          vec2 uv = vDirectionalShadowCoord[0].xy/vDirectionalShadowCoord[0].w;
          vec2 border = min(uv,1.-uv);
          shadow = mix(shadow,getShadowMask(),smoothstep(0.,.09,min(border.x,border.y)));
        #endif
        float thin = (1.-wood)*(1.-snow)*(.19+.81*smoothstep(.25,1.,vPlant.z));
        // Transmitted light on autumn foliage, lifted most on backlit tips.
        float through = thin*(.09+.79*back*back*back) * (.38+tone);
        vec3 trans = vec3(1.12,.83,.42)*through;
        diffuse += directionalLights[0].color * vTreeLight.x * shadow *
          (vec3(.055+direct*.94)+trans);
      #endif
      gl_FragColor = vec4(albedo * diffuse * RECIPROCAL_PI,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    #endif
  }
`

function texture(data,w,h) {
  const tex = new T.DataArrayTexture(data,w,h,data.length/(4*w*h))
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

// On Light the same distant batch is filled from the visible patches.
// Cache the source attributes once. Upload again only when a patch enters
// or leaves the padded view, including the shift to a detached camera.
function crownPatches(trees) {
  const cells=new Map(),point=new T.Vector3()
  for(const t of trees) {
    const id=species.indexOf(t.type)
    if(id<0)continue
    const key=Math.floor(t.x/192)+256*Math.floor(t.d/192)
    if(!cells.has(key))cells.set(key,{bounds:new T.Box3(),site:[],tree:[],visible:false})
    const cell=cells.get(key)
    cell.bounds.expandByPoint(point.set(t.x,t.y,-t.d))
    cell.site.push(t.x,t.y,-t.d,t.r)
    cell.tree.push(t.h,t.seed,id)
  }
  // Allow for wind, tree height and coarse ring elevation at distance.
  for(const cell of cells.values()) {
    cell.bounds.expandByVector(point.set(15,170,15))
    cell.site=new Float32Array(cell.site)
    cell.tree=new Float32Array(cell.tree)
  }
  return Array.from(cells.values())
}

function upload(geo) {
  for(const key of ['site','tree']) {
    const attr=geo.attributes[key]
    attr.clearUpdateRanges()
    if(geo.instanceCount) {
      attr.addUpdateRange(0,geo.instanceCount*attr.itemSize)
      attr.needsUpdate=true
    }
  }
}

// A ridge sampler can be shared with the terrain's lighting shader.
export function createForest(scene, trees, ridge = {}) {
  canopyCover(scene,trees)
  const models = species.map((_,i) => growTree(i))
  const branches = paintBranches()
  const leaves = texture(branches,tileSize,tileSize)
  const crowns = texture(bakeCrowns(models,branches),bakeWidth,bakeHeight)
  const focus = new T.Vector4(), foreground = new T.Vector3(), clock = new T.Vector2()
  const rings={value:ringRadii(2)}
  const farLimit={value:new T.Vector2()}
  function material(defines) {
    return new T.ShaderMaterial({
      vertexShader: vertex.replace('// ridgeLight',ridge.glsl || 'float ridgeLight(vec3 p) { return 1.; }'),
      fragmentShader: fragment,
      defines, side:T.DoubleSide, fog:!defines.CAST, lights:!defines.CAST,
      uniforms: {
        ...T.UniformsUtils.merge([T.UniformsLib.lights,T.UniformsLib.fog]),
        ...ridge.uniforms,
        grids:rings, farLimit, forestFocus: {value:focus}, foreground: {value:foreground}, forestClock: {value:clock},
        crownBounds: {value:crownBounds},
        leafData: {value:defines.CROWN ? crowns : leaves}
      }
    })
  }
  const nearMat = material({}), depthMat = material({CAST:1}), farMat = material({CROWN:1})
  const all = [], rows = new Map()
  const counts = [0,0,0]
  function batch(count,model) {
    const geo = new T.InstancedBufferGeometry()
    if (model) {
      geo.setAttribute('position',new T.Float32BufferAttribute(model.p,3))
      geo.setAttribute('normal',new T.Float32BufferAttribute(model.n,3))
      geo.setAttribute('frond',new T.Float32BufferAttribute(model.f,4))
      geo.setIndex(model.indices)
    } else {
      geo.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(12),3))
      geo.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1],2))
      geo.setIndex([0,1,2,0,2,3])
    }
    for (const [key,size] of [['site',4],['tree',3]]) {
      const a = new T.InstancedBufferAttribute(new Float32Array(count*size),size)
      a.setUsage(T.DynamicDrawUsage)
      geo.setAttribute(key,a)
    }
    const mesh = new T.Mesh(geo,model ? nearMat : farMat)
    mesh.frustumCulled = false
    mesh.renderOrder = model ? 14 : 15
    mesh.castShadow = mesh.receiveShadow = !!model
    if (model) mesh.customDepthMaterial = depthMat
    geo.instanceCount = 0
    scene.add(mesh)
    all.push(mesh)
    return geo
  }
  function add(geo,t,id) {
    const i = geo.instanceCount++
    geo.attributes.site.setXYZW(i,t.x,t.y,-t.d,t.r)
    geo.attributes.tree.setXYZ(i,t.h,t.seed,id)
  }
  const far = batch(trees.length)
  for (let i = 0; i < trees.length; i++) {
    const t = trees[i], id = species.indexOf(t.type)
    if (id < 0) continue
    counts[id]++
    add(far,t,id)
    const row = Math.floor(t.d/128)
    if (!rows.has(row)) rows.set(row,[])
    rows.get(row).push(t)
  }
  const near = models.map((model,id) => batch(counts[id],model))
  const branchMeshes=all.filter(m=>m.material===nearMat)
  // On the smallest setting cast each tree with the silhouette of the
  // branch model seen from above, preserving the detailed visible tree.
  // The 65 m collection radius can meet at most three adjacent rows.
  let maxRow=0
  for(const row of rows.values())maxRow=Math.max(maxRow,row.length)
  const casters=batch(maxRow*3)
  const silhouette=material({CROWN:1,CAST:1})
  const shadow=all[all.length-1]
  shadow.castShadow=true
  shadow.visible=false
  shadow.customDepthMaterial=silhouette
  let shadowCount=0
  shadow.onBeforeRender=()=>{shadowCount=casters.instanceCount;casters.instanceCount=0}
  shadow.onAfterRender=()=>{casters.instanceCount=shadowCount}

  const frustum=new T.Frustum(),matrix=new T.Matrix4(),sphere=new T.Sphere()
  const rotation=new T.Quaternion(),ray=new T.Vector3()
  let patches,lightMode=false
  function enclosed(camera) {
    if(Math.abs(rotation.dot(camera.quaternion))<.99978)return false
    for(let i=0;i<4;i++) {
      ray.set(i&1?1:-1,i&2?1:-1,0)
        .applyMatrix4(camera.projectionMatrixInverse).applyQuaternion(camera.quaternion)
      for(let j=0;j<4;j++)if(frustum.planes[j].normal.dot(ray)<0)return false
    }
    return true
  }
  function filter(camera,reset) {
    if(!patches)patches=crownPatches(trees)
    camera.updateMatrixWorld()
    rotation.copy(camera.quaternion)
    matrix.copy(camera.projectionMatrix)
    matrix.elements[0]*=.9
    matrix.elements[5]*=.9
    matrix.multiply(camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(matrix)
    for(const plane of frustum.planes)plane.constant+=8
    // Above the cloud deck only the closest slopes are visible. Open the
    // range back out before the first valleys appear below the pilot.
    const reach=4700-1800*T.MathUtils.clamp((foreground.y-1260)/565,0,1)
    farLimit.value.set(reach*.79,reach)
    let changed=reset
    for(const cell of patches) {
      const visible=frustum.intersectsBox(cell.bounds)&&cell.bounds.distanceToPoint(foreground)<reach+32
      if(visible!==cell.visible)changed=true
      cell.visible=visible
    }
    if(!changed)return
    let count=0
    for(const cell of patches)if(cell.visible) {
      far.attributes.site.array.set(cell.site,count*4)
      far.attributes.tree.array.set(cell.tree,count*3)
      count+=cell.tree.length/3
    }
    far.instanceCount=count
    upload(far)
  }
  const lastPilot = new T.Vector3(), lastLens = new T.Vector3()
  let q0
  function distanceSquared(t,point) {
    return (t.x-point.x)**2+(t.d+point.z)**2+(t.y+t.h*.5-point.y)**2
  }
  function collect(point,skipPilot) {
    // The shader scales the handoff by sqrt(height / 16). Keep a 6 m
    // movement allowance and extra short-tree casters around the pilot.
    const range = focus.w, d = -point.z
    const padded = (range+8)**2
    const r = (range+8)*1.15
    for (let row = Math.floor((d-r)/128); row <= Math.floor((d+r)/128); row++) {
      const list = rows.get(row)
      if (!list) continue
      for (const t of list) {
        const r2 = padded*Math.min(1.15**2,Math.max(.81,t.h/16))
        if (distanceSquared(t,point) > r2 || (skipPilot && distanceSquared(t,lastPilot) <= r2)) continue
        const id = species.indexOf(t.type)
        if(lightMode) {
          if(!skipPilot)add(casters,t,id)
          sphere.center.set(t.x,t.y+t.h*.5,-t.d)
          sphere.radius=t.h*.6+t.r
          if(!frustum.intersectsSphere(sphere))continue
        }
        add(near[id],t,id)
      }
    }
  }
  function update(s,quality=2,light=0,view=null,camera=null) {
    focus.set(s.x,s.y,-s.d,[48,78,111][quality] ?? 111)
    foreground.copy(view || focus)
    clock.set(s.t,light === 4 ? 1 : 0)
    const low=quality===0&&!!camera
    if (quality === q0 && low===lightMode && lastPilot.distanceToSquared(focus) < 36 &&
        lastLens.distanceToSquared(foreground) < 36 && (!low||enclosed(camera))) return
    if(low)filter(camera,!lightMode)
    else if(lightMode) {
      farLimit.value.set(0,0)
      far.instanceCount=0
      for(const tree of trees){
        const id=species.indexOf(tree.type)
        if(id>=0)add(far,tree,id)
      }
      upload(far)
    }
    if(lightMode!==low) {
      for(const mesh of branchMeshes)mesh.castShadow=!low
      shadow.visible=lightMode=low
    }
    casters.instanceCount=0
    lastPilot.copy(focus)
    lastLens.copy(foreground)
    if(quality!==q0)rings.value=ringRadii(quality)
    q0 = quality
    for (const batch of near) batch.instanceCount = 0
    collect(lastPilot,false)
    // Replay cameras can sit well outside the pilot's local shadow volume.
    if (!lastLens.equals(lastPilot)) collect(lastLens,true)
    for (const batch of near)upload(batch)
    if(low)upload(casters)
  }
  function dispose() {
    for (const mesh of all) {
      scene.remove(mesh)
      mesh.geometry.dispose()
    }
    for (const item of [nearMat,depthMat,farMat,silhouette,leaves,crowns]) item.dispose()
  }
  return {update,dispose}
}
