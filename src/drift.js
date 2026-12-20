import * as T from 'three'
import { hash, random, smooth, TAU } from './math.js'
import { height, groundAt, riverX, waterWidth } from './terrain.js'

// Small flecks stay in world space. The vertex shader advances each trajectory
// from its birth time so a slow replay, a pause and a live pass all agree.
const FLAKE = 0, CRYSTAL = 1, SPINDRIFT = 2, SEED = 3, LEAF = 4
const ICE = 5, BLADE = 6, GRIT = 7, SPRAY = 8, PUFF = 9
const vertex = /* glsl */`
  #include <common>
  #include <lights_pars_begin>
  #include <logdepthbuf_pars_vertex>
  attribute vec4 source;    // Position and initial phase or birth time
  attribute vec4 travel;    // Velocity and lifetime
  attribute vec4 bit;       // Kind, radius, opacity and random seed
  uniform vec4 passage;     // Camera travel and simulation time
  varying vec2 vPoint;
  varying vec4 vTint;
  varying vec2 vShape;
  // ridgeLight

  void main() {
    float kind = bit.x, seed = bit.w*PI2;
    float time = passage.w;
    bool puff = kind == 2. || kind >= 8.;
    bool foliage = kind == 4. || kind == 6.;
    vec3 p = source.xyz;
    vec3 velocity = travel.xyz;
    float alpha = bit.z;
    float radius = bit.y;
    float farEdge = 22.;
    float rain = kind==0.&&travel.w>1.5 ? 1.-smoothstep(1100.,2130.,cameraPosition.y) : 0.;
    float tumble = time*8.+seed;
    if (kind == 0.) {
      // Wrap beyond the visibility limit, independently in each direction.
      // Unequal periods and individual terminal velocities break up repetition.
      vec3 span = vec3(40.,36.,39.);
      p += time*velocity + vec3(.53*sin(seed+time*1.5),0.,.36*cos(time+seed));
      p = cameraPosition + mod(p-cameraPosition+span*.5,span)-span*.5;
      farEdge = 18.;
      radius*=1.-.64*rain;
      alpha*=1.+.38*rain;
    } else if (kind < 5.) {
      float u = fract(source.w+time/travel.w);
      float age = u*travel.w;
      p += velocity*age;
      float flutter = seed+age*(3.+bit.w*2.);
      p += vec3(.19*sin(flutter),.118*sin(flutter*1.51),.24*cos(flutter));
      alpha *= smoothstep(.0,.16,u)*(1.-smoothstep(.63,1.,u));
      if (kind == 2.) {
        radius *= .37+1.38*u;
        p.y += radius*.65;
        farEdge = 51.;
      } else if (kind == 4.) {
        p.xz += vec2(.72*sin(flutter),.48*cos(flutter*.84));
        farEdge = 32.;
      }
    } else {
      float age = time-source.w;
      if (age < 0. || age >= travel.w) { gl_Position=vec4(2.,2.,2.,1.); return; }
      float u = age/travel.w;
      float drag = puff ? 4.2 : 2.95;
      float decay = exp(-age*drag);
      p += velocity*((1.-decay)/drag);
      velocity *= decay;
      if (puff) {
        radius *= .39+u*1.56;
        p.y += radius*.42;
      } else {
        p.y -= 3.8*age*age;
        velocity.y -= 7.6*age;
        tumble += age*13.;
      }
      farEdge = 68.;
      alpha *= 1.-smoothstep(.22,1.,u);
    }
    vec4 mvPosition = viewMatrix*vec4(p,1.);
    float z = -mvPosition.z;
    float range = length(mvPosition.xyz);
    if (z < .16 || range > farEdge) { gl_Position=vec4(2.,2.,2.,1.); return; }
    alpha *= smoothstep(.42,1.8,z)*(1.-smoothstep(farEdge*.58,farEdge,range));
    if (kind == 2.) alpha *= smoothstep(.5+radius*5.,.5+radius*10.,z);
    float focal = projectionMatrix[1][1];
    // A long lens across the slope sees the wake, not out-of-focus flakes
    // just in front of the glass.
    if (kind < 5.) alpha *= 1.-smoothstep(1.8,5.,focal);
    vec3 view = normalize(cameraPosition-p);
    vec3 ambient = vec3(.16,.21,.29);
    #if NUM_HEMI_LIGHTS > 0
      ambient = hemisphereLights[0].skyColor*RECIPROCAL_PI;
    #endif
    vec3 direct = vec3(0.);
    float against = 0.;
    #if NUM_DIR_LIGHTS > 0
      vec3 sun = inverseTransformDirection(directionalLights[0].direction,viewMatrix);
      against = max(0.,-dot(view,sun));
      direct = ridgeLight(p)*directionalLights[0].color*RECIPROCAL_PI;
    #endif
    // Irregular, short flashes from facets turning in the sun.
    float facet = sin(seed+time*(6.+bit.w*5.)+view.x*3.);
    float flash = smoothstep(.78,.999,facet);
    vec3 tint = ambient+direct*(.54+.77*against*against);
    tint+=rain*vec3(.31,.47,.72);
    if (kind == 1. || kind == 5.) {
      tint = mix(ambient*.52,tint,smoothstep(-.56,.6,facet))+direct*4.*flash;
    } else if (kind == 2. || kind == 8.) {
      tint = mix(ambient,tint,.37+.62*against)+direct*.12;
    } else if (kind == 3.) {
      tint = tint*vec3(1.,.78,.39)+direct*flash*vec3(.93,.77,.53);
    } else if (foliage) {
      vec3 amber = mix(vec3(.35,.085,.006),vec3(.87,.66,.052),bit.w);
      vec3 grass = mix(vec3(.034,.1,.02),vec3(.57,.45,.09),bit.w*bit.w);
      tint *= (kind == 4. ? amber : grass)*(.68+.6*abs(cos(tumble)));
    } else if (kind == 7. || kind == 9.) {
      tint *= vec3(.51,.45,.37)*(.41+.62*bit.w);
    }
    vec3 flow = mat3(viewMatrix)*(velocity-passage.xyz);
    if (kind == 2.) flow = mat3(viewMatrix)*velocity;
    vec2 path = flow.xy+flow.z*(mvPosition.xy/z);
    float motion = length(path);
    vec2 axis = motion < .001 ? vec2(1.,0.) : path/motion;
    // A short exposure smears flecks in the apparent direction of travel.
    // Conserve their brightness as a subpixel crystal spreads over a streak.
    float width = max(radius,z*.0015/focal);
    float breadth = width;
    float stretch = min((.0021+.0054*rain)*motion,width*(5.+13.*rain));
    if (puff) {
      stretch = width*(kind == 2. ? 3.4 : .98);
    } else if (foliage) {
      axis = vec2(cos(tumble),sin(tumble));
      width *= kind == 4. ? .13+.41*abs(cos(tumble*.69)) : .2;
      stretch *= .09;
    } else {
      alpha *= min(1.,radius/width)*sqrt(width/(width+stretch));
    }
    vec2 across = vec2(-axis.y,axis.x);
    mvPosition.xy += axis*position.x*(breadth+stretch)+across*position.y*width;
    vPoint = vec2(position.x,axis.x < 0. ? -position.y : position.y);
    vTint = vec4(tint,alpha);
    vShape = vec2(kind == 2. ? 3. : puff ? 2. : foliage ? 1. : 0.,bit.w);
    gl_Position = projectionMatrix*mvPosition;
    #include <logdepthbuf_vertex>
  }
`

const fragment = /* glsl */`
  #include <logdepthbuf_pars_fragment>
  varying vec2 vPoint;
  varying vec4 vTint;
  varying vec2 vShape;
  void main() {
    #include <logdepthbuf_fragment>
    vec2 p = vPoint;
    float a = max(0.,1.-dot(p,p));
    vec3 tint = vTint.rgb;
    if (vShape.x > 1.5) {
      float wisp = sin(11.*p.x+vShape.y*28.+p.y*4.)*sin(p.y*7.-p.x*2.);
      a = a*a*(.78+.22*wisp);
      if (vShape.x > 2.5) {
        float light = smoothstep(-.31,.39,p.y+p.x*.13+wisp*.09);
        tint *= mix(vec3(.29,.41,.57),vec3(1.94),light);
      }
    } else if (vShape.x > .5) {
      a = 1.-smoothstep(.68,1.,abs(p.y)+p.x*p.x);
    } else {
      a *= a;
    }
    gl_FragColor = vec4(tint,vTint.a*a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const stride = 12, capacity = 4096
const side = 8

export function createDrift(scene,ridge={},trees=[]) {
  const geometry = new T.InstancedBufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  geometry.setIndex([0,1,2,0,2,3])
  const data = new T.InstancedInterleavedBuffer(new Float32Array(capacity*stride),stride)
  data.setUsage(T.DynamicDrawUsage)
  for (const [i,name] of ['source','travel','bit'].entries()) {
    geometry.setAttribute(name,new T.InterleavedBufferAttribute(data,4,i*4))
  }
  const passage = new T.Vector4()
  const material = new T.ShaderMaterial({
    vertexShader:vertex.replace('// ridgeLight',ridge.glsl || 'float ridgeLight(vec3 p) { return 1.; }'),
    fragmentShader:fragment, lights:true, transparent:true, depthWrite:false,
    uniforms:{
      ...T.UniformsUtils.merge([T.UniformsLib.lights]),
      ...ridge.uniforms,passage:{value:passage}
    }
  })
  const mesh = new T.Mesh(geometry,material)
  mesh.frustumCulled = false
  mesh.renderOrder = 32
  geometry.instanceCount = 0
  scene.add(mesh)
  // Only a few of the trees release leaves. Keep their anchors on the
  // actual crowns so a breath of wind never materialises over bare scree.
  const rows = new Map()
  for (const tree of trees) if (tree.type !== 'spruce' && tree.seed < .23) {
    const row = Math.floor(tree.d/64)
    if (!rows.has(row)) rows.set(row,[])
    rows.get(row).push(tree)
  }

  const array = data.array
  let count = 0, baseCount = 0
  function put(kind,x,y,d,phase,vx,vy,vd,life,size,alpha,seed) {
    if (count >= capacity) return
    let p = count++*stride
    array[p++] = x
    array[p++] = y
    array[p++] = -d
    array[p++] = phase
    array[p++] = vx
    array[p++] = vy
    array[p++] = -vd
    array[p++] = life
    array[p++] = kind
    array[p++] = size
    array[p++] = alpha
    array[p] = seed
  }

  function surroundings(cx,cd,quality,light) {
    count = 0
    const winter = light === 4, storm = light === 2
    const wind = storm ? 1.58 : 1
    if (winter || storm) {
      const rng = random(1529)
      const flakes = (winter ? 1460 : 1670)*[.42,.75,1][quality]
      for (let i=0; i<flakes; ++i) {
        put(FLAKE,rng()*40,rng()*36,rng()*39,0,wind*(1.2+1.9*rng()),storm?-8-rng()*6:-1.1-rng()*1.7,
          .62+rng(),storm?2:1,.009+.023*rng(),.29+.45*rng(),rng())
      }
    }
    if(Math.abs(cd)<8&&Math.abs(cx)<7){
      const rng=random(2246)
      for(let k=0;k<26;++k) {
        const x=-3-7*rng(),d=.14-2.26*rng(),level=height(x,d)
        put(SPINDRIFT,x,level+.035,d,rng(),wind*(4.1+1.5*rng()),.27*rng(),.88+1.23*rng(),
          1.18+rng()*.91,.072+rng()*.24,storm?.143:.094,rng())
      }
    }
    // Patches are scattered in terrain cells, not around the pilot. The
    // outer ring lies beyond the longest lived gust and its fade distance.
    for (let j=cd-9; j<=cd+9; ++j) for (let i=cx-9; i<=cx+9; ++i) {
      const distance = (i-cx)**2+(j-cd)**2
      if (distance > 92) continue
      const odds = hash(i,j)
      if (odds < .34) continue
      const rng = random(Math.imul(i,81011)^Math.imul(j,6719))
      const x = side*(i+rng()-.5), d = Math.round(side*2*(j+rng()-.5))*.5
      const y = height(x,d)
      const frozen = winter ? 1 : smooth(1730,2130,y)
      const green = winter ? 0 : smooth(1250,895,y)
      if (!frozen && !green) continue
      const slope = (height(x+4,d)-y)/4, fall = (height(x,d+3)-y)/3
      if (slope*slope+fall*fall > 1.61) continue
      if (frozen && odds > .51) {
        const vx = wind*(3.3+rng()*2.8), vd = .19+1.45*rng()
        const vy = vx*slope+vd*fall
        const strength = frozen*(.59+.41*rng())
        if (odds > .78) for (let k=0; k<4; k++) {
          put(SPINDRIFT,x,y+.11,d+rng()*.45,rng(),vx,vy+.53*rng(),vd,1.4+.92*rng(),
            .29+.44*rng(),strength*(storm?.36:.27),rng())
        }
        if (distance < 58) for (let k=0; k<7+quality*5; k++) {
          put(CRYSTAL,x,y+.34+3.46*rng()**2,d,rng(),vx,vy+.53+1.41*rng(),vd+rng()-.5,
            1.08+.74*rng(),.014+.022*rng(),strength*.93,rng())
        }
      } else if (green && odds > .63 && Math.abs(x-riverX(d)) > waterWidth(d)+2) {
        for (let k=0; k<4+quality*2; k++) {
          put(SEED,x,y+.42+rng()*1.5,d+rng(),rng(),.86,.25+.86*slope,.23,
            1.7+rng()*1.34,.012+.014*rng(),green*.78,rng())
        }
      }
    }
    if (!winter) {
      const centre = Math.floor(cd*side/64)
      for (let row=centre-1; row<=centre+1; ++row) for (const tree of rows.get(row) || []) {
        const {x,d,y,r,h,seed,type} = tree
        if (Math.abs(x-cx*side)>54 || Math.abs(d-cd*side)>54) continue
        const rng = random(seed*1e8)
        for (let k=0; k<quality+1; k++) {
          const a = rng()*TAU
          const size = type === 'oak' ? .052 : .023
          put(LEAF,x+Math.cos(a)*r,y+h*(.41+rng()*.27),d+Math.sin(a)*r,rng(),
            wind*(.71+rng()),-1.12-rng()*.82,.42,2.66+rng()*2.45,size*(.64+rng()),.9,rng())
        }
      }
    }
    baseCount = count
  }

  let tileX, tileD, lastQuality, lastLight
  let lastTime = -1, lastDust = -2, lastBrush = -2
  const events = []

  function burst(s,brush,light) {
    const t = brush ? s.lastBrush : s.t
    const delay = s.t-t
    const c = Math.cos(s.heading), a = Math.sin(s.heading)
    const v = s.speed*Math.cos(s.angle)
    let x = s.x-delay*v*a, d = s.d-delay*v*c
    let y = groundAt(x,d)
    let sign = Math.sign(s.pan || 1)
    if (brush) {
      const roll = s.roll+s.bank/.61
      const reach = .77*Math.cos(roll)
      const dx = c*reach, dd = -a*reach
      const right = groundAt(x+dx,d+dd), left = groundAt(x-dx,d-dd)
      sign = right-left+1.54*Math.sin(roll)*Math.cos(s.angle) > 0 ? 1 : -1
      x += dx*sign
      d += dd*sign
      y = sign > 0 ? right : left
    } else if (s.near < s.agl) {
      x += c*sign*s.near
      d -= a*sign*s.near
      y = Math.max(y,s.y-.32)
    }
    if (d > 4640 && Math.abs(x-riverX(d)) < waterWidth(d)) return
    const icy = y > 1760 || light === 4
    const kind = icy ? ICE : y < 1180 ? BLADE : GRIT
    const start = count
    const rng = random((t*1702)|0)
    const flecks = brush ? 66 : 10
    for (let j=0; j<flecks; ++j) {
      const along = rng()*(brush ? 3.61 : 1.36)-.42
      const spread = (rng()-.5)*.49
      const u = x+a*along+c*spread, w = d+c*along-a*spread
      const floor = brush ? groundAt(u,w) : y
      const birth = t+(s.rest||0)+along/Math.max(1,v)
      const carry = v*(.15+rng()*.24), across = sign*(rng()*8.2-2.8)
      const vx = a*carry+c*across, vd = c*carry-a*across
      const vy = 2.+rng()*6.3-carry*Math.tan(s.angle)*.44
      const radius = kind === BLADE ? .074 : .039
      put(kind,u,floor+.105,w,birth,vx,vy,vd,.36+rng()*.43,radius*(.39+rng()),
        brush ? .94 : .59,rng())
      if ((kind !== BLADE || brush) && j < (brush ? 7 : 1)) {
        put(icy ? SPRAY : PUFF,u,floor+.11,w,birth,vx*.51,vy*.43,vd*.51,.58+rng()*.45,
          .21+.36*rng(),brush ? .37 : .14,rng())
      }
    }
    events.push({t,points:array.slice(start*stride,count*stride)})
  }

  function update(s,quality=2,light=0,camera) {
    const x = Math.round(s.x/side), d = Math.round(s.d/side)
    const distance = camera ? Math.hypot(s.x-camera.position.x,s.y-camera.position.y,s.d+camera.position.z) : 0
    const speed = s.speed*smooth(22,5,distance)
    const v = speed*Math.cos(s.angle)
    passage.set(v*Math.sin(s.heading),-speed*Math.sin(s.angle),-v*Math.cos(s.heading),s.t+(s.rest||0))
    const changed = x !== tileX || d !== tileD || quality !== lastQuality || light !== lastLight
    if (changed) {
      surroundings(x,d,quality,light)
      tileX = x
      tileD = d
      lastQuality = quality
      lastLight = light
    }
    let dirty = changed
    if (s.t < lastTime || s.t-lastTime > 1.2 || (lastBrush >= 0 && s.lastBrush == null)) {
      events.length = 0
      lastBrush = lastDust = -2
      dirty = true
    }
    lastTime = s.t
    while (events.length && events[0].t < s.t-1.26) {
      events.shift()
      dirty = true
    }
    if (dirty) {
      count = baseCount
      for (const e of events) {
        if (e.points.length+count*stride > array.length) break
        array.set(e.points,count*stride)
        count += e.points.length/stride
      }
    }
    if (s.lastBrush > lastBrush && s.t-s.lastBrush < 1.24) {
      lastBrush = s.lastBrush
      burst(s,true,light)
      dirty = true
    } else if (s.phase === 'flight' && s.speed > 31 && Math.min(s.near,s.agl) < 1.65 &&
               s.t-lastDust > .23 && s.t-lastBrush > .46) {
      lastDust = s.t
      burst(s,false,light)
      dirty = true
    }
    if (dirty) {
      geometry.instanceCount = count
      mesh.visible = count > 0
      data.clearUpdateRanges()
      if (count) {
        data.addUpdateRange(0,count*stride)
        data.needsUpdate = true
      }
    }
  }
  function dispose() {
    scene.remove(mesh)
    geometry.dispose()
    material.dispose()
  }
  return {update,dispose}
}
