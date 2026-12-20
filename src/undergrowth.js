import * as T from 'three'
import { height, riverX, waterWidth, STEP, LAND } from './terrain.js'
import { woodland, seedMask, seedBed, sheafRange, sheafCapacity } from './forestFloor.js'
import { clamp, hash, noise, random, smooth, TAU } from './math.js'

const ranges = [14,22,32]
const stride = 12
const low = .168, near = .46, mid = .72, brackenRange = .87

// Terrain samples and habitat data live in circular caches. Each cell may
// hold several dozen stems, all planted on its actual two ground triangles.
const slot = (i,j) => (i&255) | ((j&255)<<8)
const key = (i,j) => (i&65535) | (j<<16)
function soilGrid(clear,wood) {
  const samples = new Float32Array(65536)
  const plants = new Float32Array(65536*stride)
  const bracken = new Float32Array(65536)
  const litter = new Float32Array(65536)
  const tint = new Float32Array(65536)
  const sampleKeys = new Int32Array(65536).fill(0x7fffffff)
  const plantKeys = new Int32Array(65536).fill(0x7fffffff)
  const waterRow = new Int32Array(256)
  const leftBank = new Float32Array(256), rightBank = new Float32Array(256)
  function sample(i,j) {
    const k = slot(i,j)
    if (sampleKeys[k] !== key(i,j)) {
      sampleKeys[k] = key(i,j)
      samples[k] = height(i*STEP,j*STEP)
    }
    return samples[k]
  }
  function patch(i,j) {
    const k = slot(i,j), p = k*stride
    if (plantKeys[k] === key(i,j)) return p
    plantKeys[k] = key(i,j)
    bracken[k] = litter[k] = 0
    plants[p+8] = plants[p+9] = plants[p+10] = 0
    const x = (i+.5)*STEP, d = (j+.5)*STEP
    const y = sample(i,j)
    if (y > 1930) return p
    let wet = 0
    if (d > 4640) {
      const row = j&255
      if (waterRow[row] !== j) {
        waterRow[row] = j
        const centre = riverX(d), half = waterWidth(d)
        leftBank[row] = centre-half
        rightBank[row] = centre+half
      }
      const shore = Math.max(leftBank[row]-x,x-rightBank[row])
      if (shore < .52) return p
      wet = smooth(3.4,.63,shore)
    }
    const mask = clear ? clamp(clear(x,d)) : 1
    if (mask <= 0) return p
    const dx = sample(i+1,j)-y, dd = sample(i,j+1)-y, both = sample(i+1,j+1)-y
    const steep = Math.sqrt((dx*dx+dd*dd)/(STEP*STEP))
    if (steep > 1.68) return p
    const seed = hash(i,j)*.5+.5
    const patchiness = noise(x*.19,d*.19)*.54+noise(x*.72+3,d*.72)*.36
    const field = noise(x*.055,d*.06)
    const meadow = smooth(1390,950,y+field*80)*smooth(1.36,.49,steep)
    const canopy = meadow > .01 ? wood(x,d) : 0
    const rank = smooth(-.46,.29,patchiness+.15*field)
    const growth = meadow*mask*(1-wet)
    // Keep the short, green stubble of the landing field through the
    // transition from distant mown stripes to the individual stems.
    let mown = 0
    if (d>7165 && d<7440) {
      const margin = Math.abs(x+8-(d-7302)*.072)-(d-7302)*.113
      mown = smooth(7165,7212,d)*smooth(7440,7391,d)*smooth(82,53,margin)
    }
    const grass = growth*(.35+.65*rank)*(1-.36*canopy)*(1-.37*mown)
    const bed = canopy*smooth(1.24,.7,steep)*mask*(1-wet)
    if (bed>.137 && hash(i+115,j-92)<bed*1.68-.18) {
      litter[k]=bed
      tint[k]=wood(x,d,true)
    }
    const loose = smooth(1930,1550,y)*(1-meadow*.94)*smooth(1.68,.81,steep)
    const stones = Math.max(wet*.93,loose*smooth(-.62,.43,patchiness+.16*field))*mask*(1-mown)
    const colors = noise(x*.18+17,d*.16)
    const flowers = grass*smooth(.28,.64,colors)*smooth(1175,851,y)*(1-.74*canopy)*smooth(7020,6650,d)
    // Dry knolls and the edge of the woods carry downy heather and bracken.
    // Low pastures are cut for hay. Leave the mown grass there uninterrupted.
    const herbs = growth*smooth(7000,6530,d)
    if (herbs > .1) {
      const spread = smooth(.09,.54,.35*field-.54*colors+.48*patchiness+.57*canopy)
      const amount = herbs*(.041+.72*spread)*smooth(1.04,.47,steep)
      if (hash(i+18,j-43)*.5+.5 < amount) bracken[k] = .16+.72*spread+.26*canopy
    }
    plants[p] = i*STEP
    plants[p+1] = y
    plants[p+2] = -j*STEP
    plants[p+3] = seed
    plants[p+4] = dx
    plants[p+5] = dd
    plants[p+6] = both
    plants[p+7] = field
    plants[p+8] = grass > .055 ? grass : 0
    plants[p+9] = stones > .06 && hash(i+87,j)*.5+.5 < stones*1.55 ? stones : 0
    plants[p+10] = flowers > .19 && hash(i,j-7) < flowers*.94-.57 ? flowers : -wet
    plants[p+11] = clamp(.41+field*.51-patchiness*.41+.29*smooth(660,1140,y)+.19*smooth(180,0,y)+.16*canopy)*(1-.56*mown)
    return p
  }
  return {plants,patch,bracken,litter,tint}
}

// A sparse disc for the taller, broad-leaved plants. One jittered
// candidate per 1.5 m square keeps this much cheaper than a second grass disc.
function brushCells(range) {
  const limit = Math.ceil((range*brackenRange+4.8)/(3*STEP))*3
  const cells = []
  for (let j=-limit;j<=limit;j+=3) for (let i=-limit;i<=limit;i+=3) {
    if (Math.hypot(i,j)<=limit) cells.push(i,j)
  }
  return new Int16Array(cells)
}

// Fixed order means the smaller draw ranges reuse the first part of the
// larger instanced buffer. The extra border covers movement between updates.
function cells(range) {
  const n = Math.ceil((range+2.5)/STEP)
  const bands = [[],[],[],[]]
  for (let j=-n; j<=n; j++) for (let i=-n; i<=n; i++) {
    const distance = Math.hypot(i+.5,j+.5)*STEP-2.5
    if (distance > range) continue
    const band = distance <= range*low ? 0 : distance <= range*near ? 1 : distance <= range*mid ? 2 : 3
    bands[band].push(i,j)
  }
  return bands.map(band=>new Int16Array(band))
}

function geometry() {
  const p = [], n = [], tuft = [], indices = []
  function point(x,y,z,nx,ny,nz,u,v,kind,tone) {
    p.push(x,y,z)
    n.push(nx,ny,nz)
    tuft.push(u,v,kind,tone)
  }
  function finish() {
    const geo = new T.InstancedBufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
    geo.setAttribute('normal',new T.Float32BufferAttribute(n,3))
    geo.setAttribute('tuft',new T.Float32BufferAttribute(tuft,4))
    geo.setIndex(indices)
    geo.instanceCount = 0
    return geo
  }
  return {point,indices,finish,size:()=>p.length/3}
}

// Stubble close to the ground, curved leaves, and straight blades.
// Only the tallest layer carries ripening stems with a spike of grain.
function grasses(layer) {
  const g = geometry(), rng = random(874+layer)
  const short = layer < 0
  const count = short ? 73 : [27,9,4][layer]
  let x0,z0
  for (let i=0; i<count; ++i) {
    const tall = layer === 2 && i === 0
    if (i % (short ? 3 : 4) === 0) {
      x0 = rng()
      z0 = rng()
    }
    const u = x0+.143*rng(), v = z0+.143*rng(), a = rng()*TAU
    const x = Math.cos(a), z = Math.sin(a)
    const w = tall ? .0043 : short ? .0029+.0047*rng() : .0043+.0059*rng()+.00052*layer
    const h = tall ? .418 : short ? .047+.091*rng() : .097+.212*rng()+.036*layer
    const bend = h*(tall ? .21 : short ? .3+rng()*1.15 : .24+rng()*.73)
    const start = g.size()
    function blade(t,side) {
      const b = t*t*bend
      // Opposite edges catch different amounts of grazing light.
      const curl = side*.61
      g.point(b*x-side*z*w,h*t-(short ? .007 : .022),b*z+side*x*w,
        x-z*curl,.3+t*.52+.22*side,z+x*curl,u,v,tall ? .35 : short ? .08 : 0,t)
    }
    blade(0,-1)
    blade(0,1)
    if ((layer === 0 && i < 13) || tall) {
      blade(.61,-.64)
      blade(.61,.64)
      blade(1,tall ? -.61 : 0)
      g.indices.push(start,start+1,start+2,start+2,start+1,start+3,start+2,start+3,start+4)
      if (tall) {
        blade(1,.61)
        g.indices.push(start+4,start+3,start+5)
      }
    } else {
      blade(1,0)
      g.indices.push(start,start+1,start+2)
    }
    if (tall) {
      // Small alternating bracts around a single narrow spike. Keep
      // the central stem continuous right up through the seed head.
      const k = g.size()
      function husk(t,side,depth,tone) {
        const y=h-.028+t*.109
        const r=(1+t*.62)*bend+depth
        g.point(r*x-z*side,y,r*z+x*side,
          x-z*side*37,.62,z+x*side*37,u,v,1,tone)
      }
      husk(0,-.003,0,.41)
      husk(0,.003,0,.56)
      husk(.46,-.008,0,.68)
      husk(.47,.008,0,.88)
      husk(1,0,0,.91)
      g.indices.push(k,k+1,k+2,k+2,k+1,k+3,k+2,k+3,k+4)
      for (let n=0; n<4; ++n) {
        const m=g.size(), side=n%2 ? 1 : -1, t=.043+.146*n
        husk(t,0,0,.52)
        husk(t+.243,.014*side,.009,.71)
        husk(t+.46,.021*side,-.004,1)
        g.indices.push(m,m+1,m+2)
      }
    }
  }
  return g.finish()
}

function flowers() {
  const g = geometry(), rng = random(395)
  for (let i=0; i<3; ++i) {
    const u = rng(), v = rng(), h = .244+.148*rng()
    const r = .027+rng()*.023
    const base = g.size()
    for (let j of [-1,1]) g.point(j*.005,-.013,0,0,.5,1,u,v,0,0)
    g.point(.023,h,0,0,.8,1,u,v,0,1)
    g.indices.push(base,base+1,base+2)
    const petals = 6+i
    for (let j=0; j<petals; j++) {
      const a = j*TAU/petals+i, k = g.size()
      g.point(.023,h,0,0,1,0,u,v,2,.01)
      for (const side of [-1,1]) {
        const x = Math.cos(a+side*.33), z = Math.sin(a+side*.33)
        g.point(.023+r*x,h+.016+r*x*(i-.84),r*z,x,1,z,u,v,2,1)
      }
      g.indices.push(k,k+1,k+2)
    }
  }
  return g.finish()
}

// Each shoot carries opposite pairs of leaves. A single shared base point
// keeps the small leaflets attached when a gust deflects the entire shoot.
function bracken() {
  const g = geometry(), rng = random(3277)
  for (let b=0; b<5; ++b) {
    const u = .23+rng()*.53, v = .17+rng()*.57
    const a = b*2.4+rng()*.48, x = Math.cos(a), z = Math.sin(a)
    const reach = .22+.26*rng(), h = .17+.25*rng()
    const start = g.size(), width = .011
    function blade(t,r,s,light) {
      // Each leaf has a different azimuth, with stiff, upturned margins.
      const along = t*reach+r
      const y = h*(t*(1.72-.72*t)+s*.213)+r*.39
      g.point(along*x-z*s,y-.025,along*z+x*s,x-z*s*4,.64,x*s*4+z,u,v,4,light)
    }
    for (const j of [-1,1]) blade(0,0,width*j,.04)
    for (const j of [-1,1]) blade(.57,0,width*j*.59,.28)
    blade(1,.031,0,.7)
    g.indices.push(start,start+1,start+2,start+2,start+1,start+3,start+2,start+3,start+4)
    for (let j=0;j<5;++j) {
      const t = .14+j*.17, s = (.101+rng()*.069)*(1-t*.6)
      const length = s*(.69+rng()*.43)
      for (const side of [-1,1]) {
        const i=g.size(), light=.33+.46*t+.23*rng()
        blade(t,0,0,light*.43)
        blade(t,length*.04,s*.64*side,light*.78)
        blade(t,length,s*side,light)
        g.indices.push(i,i+1,i+2)
      }
    }
  }
  return g.finish()
}

// Torn leaves on the floor of a stand. Let the corners lift a little
// from the slope so the copper edges pick up sunlight between trunks.
function litter() {
  const g=geometry(), rng=random(991)
  for (let j=0;j<11;++j) {
    const u=rng(),v=rng(),angle=rng()*TAU
    const x=Math.cos(angle),z=Math.sin(angle)
    const r=.021+rng()*.031, w=r*(j%3===0?.09:.29)
    const start=g.size()
    function leaf(length,breadth,y,tint){
      const a=r*length,b=w*breadth
      g.point(a*x-b*z,y,a*z+b*x,x*breadth,1,z*breadth,u,v,6,tint)
    }
    leaf(-1,0,.009,.41)
    leaf(-.23,-.94,.008,.62)
    leaf(1,0,.017,.77)
    leaf(-.19,1,.006,.37)
    leaf(.04,.16,.023,.52)
    g.indices.push(start,start+1,start+4,start+4,start+1,start+2,start,start+4,start+3,start+3,start+4,start+2)
  }
  return g.finish()
}

function sheaves() {
  const g=geometry()
  for (const [angle,lean,offset] of [[.1,.32,-.54],[1.31,-.32,.37],[2.72,.46,.63]]) {
    const start=g.size(), x=Math.cos(angle), z=Math.sin(angle)
    for (const t of [0,1]) for (const side of [-1,1]) {
      const reach=.79*side, cross=offset+t*lean
      g.point(x*reach-z*cross,t*.87-.19,z*reach+x*cross,x,.56,z,side*.5+.5,t,5,t)
    }
    g.indices.push(start,start+1,start+2,start+2,start+1,start+3)
  }
  return g.finish()
}

function stones() {
  const g = geometry(), rng = random(8911)
  for (let j=0; j<3; j++) {
    const u = rng(), v = rng(), r = [.204,.117,.052][j]
    const ring = []
    const sides = j === 0 ? 6 : 4
    for (let i=0; i<sides; i++) {
      const a = (i+rng()*.51)*TAU/sides
      ring.push([Math.cos(a)*r,-r*(.16+rng()*.42),Math.sin(a)*r*.86])
    }
    const top = [r*.24,r*(.41+rng()*.36),-r*.23]
    const notch = [-r*.45,top[1]*.69,r*.17]
    function facet(a,b,c) {
      const k = g.size()
      const e = new T.Vector3(...b).sub(new T.Vector3(...a))
      const f = new T.Vector3(...c).sub(new T.Vector3(...a))
      e.cross(f).normalize()
      if (e.y < 0) e.negate()
      for (const p of [a,b,c]) g.point(...p,e.x,e.y,e.z,u,v,3,clamp(.45+p[1]/r))
      g.indices.push(k,k+1,k+2)
    }
    for (let i=0; i<sides; i++) {
      const node = i >= sides/4 && i < sides*.75 ? notch : top
      facet(ring[i],ring[(i+1)%sides],node)
      if (i === Math.ceil(sides/4) || i === Math.ceil(sides*.75)) facet(top,notch,ring[i])
    }
  }
  return g.finish()
}

const vertex = /* glsl */`
  #include <common>
  #include <lights_pars_begin>
  #include <logdepthbuf_pars_vertex>
  #include <fog_pars_vertex>
  #include <shadowmap_pars_vertex>
  attribute vec4 cellBase;    // world coordinates, seed
  attribute vec4 relief;      // three corner offsets, low-frequency field
  attribute vec4 habitat;     // growth, cover or scree, wetness or litter hue, dryness
  attribute vec4 tuft;        // local UV, type, height along blade
  uniform vec4 coverFocus;
  #ifdef CAST
    uniform vec3 coverEye;
  #endif
  uniform vec4 breeze;
  uniform float grassWinter;
  uniform float rangeScale;
  // On a thin blade the pixel centre can sit far outside the triangle.
  // Interpolate lighting at a covered sample to keep tips from sparkling black.
  centroid varying vec3 skylight;
  centroid varying vec3 beam;
  varying vec2 vDepth;
  #ifdef SHEAF
    varying vec3 vSheaf;
  #endif
  // ridgeLight

  void main() {
    float seed = cellBase.w;
    float kind = tuft.z;
    bool herb = kind > 3.5 && kind < 4.5;
    bool stem = kind > .1 && kind < 1.5;
    bool stubble = kind > .07 && kind < .1;
    bool rock = kind > 2.5 && kind < 3.5;
    bool fallen = kind > 5.5;
    float variation = fract(seed*49.3+tuft.x*5.2+tuft.y);
    vec2 f = fract(tuft.xy+vec2(seed,fract(seed*71.7)));
    #ifdef SHEAF
      bool small = rangeScale < 1.;
      float span = small ? ${STEP.toFixed(2)} : 2.;
      variation = fract(seed*53.154);
      f = vec2(seed,fract(seed*81.4));
    #else
      const float span = ${STEP.toFixed(2)};
    #endif
    vec3 base = cellBase.xyz + vec3(f.x,0.,-f.y)*span;
    vec2 gradient = relief.xy;
    if (f.x+f.y > 1.) {
      gradient = relief.z-relief.yx;
      base.y += relief.z+dot(f-1.,gradient);
    } else {
      base.y += dot(f,gradient);
    }
    gradient /= span;
    vec3 groundNormal = normalize(vec3(-gradient.x,1.,gradient.y));
    float radius = rangeScale*coverFocus.w;
    float dist = distance(base,coverFocus.xyz);
    float fade = 1.-smoothstep(radius*.62,radius,dist);
    #ifdef SHEAF
      if (!small) fade *= smoothstep(.26*coverFocus.w,.72*coverFocus.w,dist);
    #endif
    if (fade <= 0.) { gl_Position = vec4(2.,2.,2.,1.); return; }
    float landing = length(base.xz-vec2(${LAND.x.toFixed(1)},${(-LAND.d).toFixed(1)}));
    float a = seed*6.283;
    mat2 turn = mat2(cos(a),sin(a),-sin(a),cos(a));
    #ifdef SHEAF
    float size = small ? .156+.221*habitat.x : .58+.45*habitat.x;
    if (small) size *= mix(.28,1.,smoothstep(10.,19.,landing));
    vec3 p = position*size;
    p.xz = turn*p.xz*.92;
    p.x += size*tuft.y*(.15+.08*sin(base.x*.71+base.z*.33+breeze.x*1.95));
    p.y *= (.32+.52*fract(seed*31.5+normal.z))*mix(1.,.22,grassWinter);
    p.y += dot(gradient,vec2(p.x,-p.z));
    vSheaf = vec3(tuft.xy,fade);
    if (fract(seed*37.61) > .5) vSheaf.x = 1.-vSheaf.x;
    #else
    float size = rock ? .28+.72*habitat.y :
      (.18+1.01*habitat.x)*mix(1.,.17,grassWinter)*(.66+.63*fract(seed*37.17));
    if (herb) size = (.16+.92*habitat.y)*(.63+.71*fract(seed*37.17))*mix(1.,.37,grassWinter);
    if (fallen) size = (.26+.81*habitat.y)*(.61+.61*variation)*(1.-grassWinter);
    size *= mix(.19,1.,smoothstep(11.,19.,landing));
    if (stem) size *= .19+.81*smoothstep(.42,.91,seed+habitat.w*.52);
    if (kind < .1) size += .39*habitat.y*variation*(1.-grassWinter);
    vec3 p = position*size;
    if (herb) {
      p.xz *= .72+.63*fract(seed*43.71+tuft.x*4.31);
      p.y *= .67+.53*fract(seed*32.83+tuft.y*3.44);
    }
    p.xz = turn*p.xz;
    if (rock || fallen) {
      p *= fade;
      p.y += dot(gradient,vec2(p.x,-p.z))-(fallen ? .0 : .006);
    } else {
      // A passing suit flattens a little corridor in the grass. Stalks
      // spring upright behind it as the wake loses strength.
      vec2 offset = base.xz-coverFocus.xz;
      vec2 across = vec2(-breeze.w,breeze.z);
      float behind = -dot(offset,breeze.zw);
      float side = dot(offset,across);
      float wake = breeze.y*smoothstep(-1.,.7,behind)*(1.-smoothstep(2.,14.,behind))
        *(1.-smoothstep(.5,2.2,abs(side)));
      float wind = sin(dot(base.xz,vec2(.68,.42))+breeze.x*2.4);
      float flex = herb ? .32 : kind > .5 ? 1. : tuft.w;
      p.xz += p.y*flex*(vec2(.147+wind*.291,.056+variation*.114)+across*side*wake);
      p.y *= 1.-wake*.62;
      if (herb || stubble) p.y += .46*dot(gradient,vec2(p.x,-p.z));
      p *= fade;
      p.y -= .008;
    }
    #endif
    // The radius of a shoot must stay inside the distance from its
    // root to the lens. Ease the stalk down with its flowers or leaves,
    // and limit long tips separately when the wind is strong.
    #ifdef CAST
      vec3 viewer = coverEye;
    #else
      vec3 viewer = cameraPosition;
    #endif
    vec3 gap = viewer-base;
    #ifdef SHEAF
      // In macro shots the broad, crossed clumps give way to individual
      // blades. Leave the packed centre of the landing target clear.
      if (small) vSheaf.z *= smoothstep(.27,1.33,length(gap))*smoothstep(3.,12.,landing);
    #endif
    if (!rock && !fallen && dot(gap,gap)<9.) {
      float clearance = max(0.,length(gap)-.177);
      float extent = size*(herb ? .82 : kind > 4.5 ? 1.19 : stem ? .59 : stubble ? .13 : .38);
      p *= min(1.,clearance/max(length(p),max(.001,extent)));
    }
    vec4 worldPosition = vec4(base+p,1.);
    vec4 mvPosition = viewMatrix*worldPosition;
    gl_Position = projectionMatrix*mvPosition;
    #include <logdepthbuf_vertex>
    #ifdef CAST
      vDepth = gl_Position.zw;
    #else
      vec3 n = normal;
      n.xz = turn*n.xz;
      n = rock ? normalize(n+groundNormal-vec3(0.,1.,0.))
        : normalize(n*.51+groundNormal);
      vec3 albedo;
      #ifdef SHEAF
      vec3 green = mix(vec3(.076,.118,.028),vec3(.123,.217,.043),1.-smoothstep(290.,764.,base.y));
      vec3 dry = vec3(.353,.247,.054);
      float tone = clamp(habitat.w+.33*variation-.16,0.,1.);
      albedo = mix(green,dry,tone*tone);
      albedo *= (.63+.53*tuft.w)*(.88+.33*variation-.34*habitat.y);
      if (small) albedo *= .95;
      albedo = mix(albedo,vec3(.23,.164,.087),grassWinter);
      #else
      if (fallen) {
        float amber = smoothstep(.18,.92,variation)*(.22+.78*smoothstep(.11,.69,habitat.z));
        vec3 mulch = vec3(.076,.044,.013);
        vec3 leaf = mix(vec3(.238,.087,.018),vec3(.49,.262,.037),fract(seed*31.7));
        albedo = mix(mulch,leaf,amber)*(.15+tuft.w*.91);
      } else if (rock) {
        vec3 dark = vec3(.087,.094,.102), pale = vec3(.34,.31,.254);
        albedo = mix(dark,pale,clamp(variation*.74+relief.w*.27+.08,0.,1.));
        albedo = mix(albedo,vec3(.23,.245,.102),smoothstep(.79,.91,variation)*habitat.x);
        albedo *= 1.-.55*max(0.,-habitat.z);
        albedo = mix(albedo,vec3(.84,.92,1.),grassWinter*smoothstep(.35,.94,n.y));
        albedo *= mix(.29,1.08,tuft.w);
      } else if (herb) {
        float wilt = smoothstep(.15,.92,habitat.w+.32*variation-.11);
        vec3 fresh = mix(vec3(.036,.085,.024),vec3(.102,.157,.033),variation);
        vec3 dry = mix(vec3(.219,.053,.017),vec3(.39,.211,.049),variation);
        albedo = mix(fresh,dry,wilt)*(.18+1.03*tuft.w);
        albedo = mix(albedo,vec3(.55,.58,.61),grassWinter*smoothstep(.31,.77,tuft.w));
      } else {
        float dry = clamp(habitat.w+variation*.45-.225+grassWinter,0.,1.);
        float valley = 1.-smoothstep(210.,705.,base.y);
        vec3 green = mix(vec3(.061,.118,.027),vec3(.129,.203,.046),valley);
        vec3 hay = mix(vec3(.363,.231,.074),vec3(.468,.35,.128),valley);
        albedo = mix(green,hay,dry*dry+.15*dry*(1.-dry));
        if (kind < .5) albedo *= 1.-habitat.y*.51;
        albedo = mix(albedo,vec3(.24,.195,.103),grassWinter);
        albedo *= (.25+1.09*tuft.w)*(.62+.71*variation);
        if (kind > .5) albedo = mix(albedo,vec3(.67,.461,.129)*tuft.w,.62);
        if (kind > 1.5) {
          vec3 petal = relief.w > .27 ? vec3(.41,.211,.65) : vec3(.96,.92,.76);
          if (relief.w < -.12) petal = vec3(1.,.61,.07);
          albedo = mix(vec3(.69,.238,.01),petal,smoothstep(.08,.57,tuft.w));
          albedo = mix(albedo,vec3(.34,.28,.18),grassWinter);
        }
      }
      #endif
      vec3 sky = ambientLightColor;
      #if NUM_HEMI_LIGHTS > 0
        sky += mix(hemisphereLights[0].groundColor,hemisphereLights[0].skyColor,.5+.5*n.y);
      #endif
      skylight = albedo*sky*RECIPROCAL_PI;
      beam = vec3(0.);
      #if NUM_DIR_LIGHTS > 0
        vec3 sun = inverseTransformDirection(directionalLights[0].direction,viewMatrix);
        vec3 eye = normalize(cameraPosition-base);
        float direct = max(0.,dot(n,sun));
        float through = rock ? 0. : max(0.,-dot(sun,eye))*tuft.w*.55;
        float shine = max(0.,dot(n,normalize(sun+eye)));
        float glint = smoothstep(.927,.999,shine)*tuft.w*
          (rock ? .053+.28*max(0.,-habitat.z) : (.17+.38*(1.-sun.y))*smoothstep(.53,.9,variation));
        #ifdef SHEAF
          through *= .41;
          glint *= .08;
        #endif
        beam = (albedo*(direct+through*vec3(1.18,.97,.56))+glint*vec3(1.1,.94,.61)) *
          directionalLights[0].color*ridgeLight(base)*RECIPROCAL_PI;
      #endif
      vec3 transformedNormal = mat3(viewMatrix)*groundNormal;
      #include <shadowmap_vertex>
      #include <fog_vertex>
    #endif
  }
`
const fragment = /* glsl */`
  #include <common>
  #include <packing>
  #include <fog_pars_fragment>
  #include <logdepthbuf_pars_fragment>
  #include <shadowmap_pars_fragment>
  uniform bool receiveShadow;
  #include <shadowmask_pars_fragment>
  centroid varying vec3 skylight;
  centroid varying vec3 beam;
  varying vec2 vDepth;
  #ifdef SHEAF
    uniform sampler2D haySeed;
    uniform float rangeScale;
    varying vec3 vSheaf;
  #endif
  void main() {
    #ifdef SHEAF
      vec4 blade = texture(haySeed,vSheaf.xy,-.75);
      float cutoff = mix(1.02,rangeScale < 1. ? .345 : .39,vSheaf.z)+.26*(1.-smoothstep(.18,.46,vSheaf.y));
      if (blade.a < cutoff) discard;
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
      gl_FragColor = vec4(skylight+beam*getShadowMask(),1.);
      #ifdef SHEAF
        gl_FragColor.rgb *= .44+1.01*blade.r/blade.a;
      #endif
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    #endif
  }
`

export function createUndergrowth(scene,ridge={},clear) {
  const wood = woodland(scene)
  const grid = soilGrid(clear,wood)
  const haySeed = {value:seedMask()}
  const longGrass = seedBed(wood,clear)
  const offsets = ranges.map(cells)
  const brush = ranges.map(brushCells)
  const capacity = offsets[2].reduce((total,band)=>total+band.length/2,0)
  const focus = new T.Vector4(), breeze = new T.Vector4()
  const grassWinter = {value:0}
  const coverEye = {value:new T.Vector3()}
  function material(scale,cast=false,sheaf=false) {
    return new T.ShaderMaterial({
      vertexShader: vertex.replace('// ridgeLight',ridge.glsl || 'float ridgeLight(vec3 p) { return 1.; }'),
      fragmentShader: fragment,
      defines:{...(cast ? {CAST:1} : {}),...(sheaf ? {SHEAF:1} : {})},
      side:T.DoubleSide, lights:!cast, fog:!cast,
      uniforms:{
        ...T.UniformsUtils.merge([T.UniformsLib.lights,T.UniformsLib.fog]),
        ...ridge.uniforms, grassWinter, haySeed, coverEye,
        coverFocus:{value:focus}, breeze:{value:breeze}, rangeScale:{value:scale}
      }
    })
  }
  function buffer(n=capacity) {
    const data = new T.InstancedInterleavedBuffer(new Float32Array(n*stride),stride)
    data.setUsage(T.DynamicDrawUsage)
    return {data,count:0}
  }
  const greens = buffer(), gravel = buffer(), blooms = buffer()
  const herbs = buffer(brush[2].length/2)
  const mulch = buffer((offsets[2][0].length+offsets[2][1].length)/2)
  const stalks = buffer(sheafCapacity(ranges[2]))
  const layers = []
  function add(geo,scale,storage,cast=false,sheaf=false) {
    for (const [key,i] of [['cellBase',0],['relief',4],['habitat',8]]) {
      geo.setAttribute(key,new T.InterleavedBufferAttribute(storage.data,4,i))
    }
    const mesh = new T.Mesh(geo,material(scale,false,sheaf))
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.castShadow = cast
    if (cast) {
      mesh.customDepthMaterial = material(scale,true,sheaf)
      // The depth pass uses the lamp's cameraPosition. Supply the
      // viewing position separately so the silhouettes stay aligned.
      mesh.onBeforeShadow = (renderer,object,camera) => coverEye.value.copy(camera.position)
    }
    mesh.renderOrder = 12
    scene.add(mesh)
    layers.push({mesh,geo,storage})
    return geo
  }
  // Keep the full-width swath on the smallest setting with no extra
  // draw for the few centimetres of stubble nearest the camera.
  const turf = add(grasses(-1),low,greens)
  const close = add(grasses(0),near,greens)
  const middle = add(grasses(1),mid,greens)
  add(grasses(2),1,greens)
  add(flowers(),.68,blooms)
  add(stones(),1,gravel,true)
  add(bracken(),brackenRange,herbs,true)
  add(litter(),near,mulch)
  const roots = add(sheaves(),near,greens,true,true)
  const outer = add(sheaves(),sheafRange,stalks,true,true)

  function put(storage,p) {
    const array = storage.data.array, dst = storage.count++*stride
    for (let j=0; j<stride; j++) array[dst+j] = grid.plants[p+j]
    return dst
  }
  let cx = Infinity, cy = Infinity, cd = Infinity, lastRange, lastLight
  function update(s,quality=2,light=0) {
    const range = ranges[quality] ?? 32
    focus.set(s.x,s.y,-s.d,range)
    const strength = s.phase === 'flight' ? smooth(4.5,.55,s.agl)*smooth(10,47,s.speed) : 0
    breeze.set(s.t,strength,Math.sin(s.heading||0),-Math.cos(s.heading||0))
    if (light !== lastLight) {
      lastLight = light
      grassWinter.value = light === 4 ? 1 : 0
      // Winter leaves a few dry stems and the tips of the taller ferns.
      for (const {geo,storage,mesh} of layers) {
        if (storage===mulch || storage===blooms || geo===roots || geo===outer) mesh.visible = light !== 4
      }
    }
    longGrass(s,range,stalks)
    outer.instanceCount=stalks.count
    const x0 = Math.round(s.x/STEP), d0 = Math.round(s.d/STEP)
    if (s.y > 1980 || s.agl > 86) {
      if (cx !== Infinity) {
        for (const layer of layers) if(layer.geo!==outer)layer.geo.instanceCount = 0
        cx = Infinity
      }
      // Fill the cache gradually before the ice gives way to scree and on
      // final approach. Avoid building a whole disc on the first visible frame.
      const fill = Math.min(smooth(2030,1980,s.y),smooth(142,86,s.agl))
      if (fill > 0) {
        const r = Math.ceil((range+2.5)*fill/STEP)
        for (let j=d0-r; j<=d0+r; j++) for (let i=x0-r; i<=x0+r; i++) grid.patch(i,j)
      }
      return
    }
    if (lastRange === range && (s.x-cx)**2+(s.d-cd)**2+(quality===0?(s.y-cy)**2:0) < 2.25) return
    lastRange = range
    cx = s.x
    cy = s.y
    cd = s.d
    greens.count = gravel.count = blooms.count = herbs.count = mulch.count = 0
    const bands = offsets[quality] ?? offsets[2]
    // On Light, avoid submitting whole patches the vertex shader would
    // fade out. Keep the full 1.5 m of movement until the next refresh
    // plus two centimetres for rounding on the ground mesh.
    const margin = 1.52, reach = (range+margin)**2, fields = grid.plants
    let closest = Infinity
    for (let b=0; b<4; ++b) {
      const band = bands[b]
      for (let i=0; i<band.length; i+=2) {
        const p = grid.patch(x0+band[i],d0+band[i+1])
        if (quality===0 && (fields[p+8] || fields[p+9])) {
          // Both ground triangles and every plant root fit in this box.
          const dx = Math.max(0,Math.abs(fields[p]+STEP*.5-cx)-STEP*.5)
          const dz = Math.max(0,Math.abs(fields[p+2]-STEP*.5+cd)-STEP*.5)
          const dy = Math.max(0,cy-fields[p+1]-Math.max(0,fields[p+4],fields[p+5],fields[p+6]))
          const r2 = dx*dx+dy*dy+dz*dz
          if (r2 > reach) continue
          if (r2 < closest) closest = r2
        }
        if (grid.plants[p+8]) greens.data.array[put(greens,p)+9]=grid.litter[p/stride]
        if (grid.plants[p+9]) put(gravel,p)
        if (grid.plants[p+10] > 0 && b < 3) blooms.data.array[put(blooms,p)+9]=0
        if (b < 2 && grid.litter[p/stride]) {
          const k=put(mulch,p)
          mulch.data.array[k+9]=grid.litter[p/stride]
          mulch.data.array[k+10]=grid.tint[p/stride]
        }
      }
      if (b === 0) turf.instanceCount = quality ? greens.count : 0
      if (b === 1) close.instanceCount = quality || closest < (range*near+margin)**2 ? greens.count : 0
      if (b === 2) middle.instanceCount = quality || closest < (range*mid+margin)**2 ? greens.count : 0
    }
    if (s.y < 1520 && s.d < 7070) {
      const bounds = brush[quality] ?? brush[2]
      const x = 3*Math.round(x0/3), d = 3*Math.round(d0/3)
      for (let k=0; k<bounds.length; k+=2) {
        const a=x+bounds[k], b=d+bounds[k+1]
        const i=a+Math.round(hash(a+1,b)),j=b+Math.round(hash(a,b+1))
        const p=grid.patch(i,j), cover=grid.bracken[slot(i,j)]
        if (cover) herbs.data.array[put(herbs,p)+9] = cover
      }
    }
    for (const {geo,storage,mesh} of layers) {
      if (storage===herbs || storage===stalks) mesh.castShadow = quality > 0
      if (geo===roots) {
        mesh.castShadow = quality === 2
        geo.instanceCount = close.instanceCount
      } else if (geo !== turf && geo !== close && geo !== middle) geo.instanceCount = storage.count
    }
    for (const {data,count} of [greens,gravel,blooms,herbs,mulch]) {
      data.clearUpdateRanges()
      if (count) {
        data.addUpdateRange(0,count*stride)
        data.needsUpdate = true
      }
    }
  }
  function dispose() {
    haySeed.value.dispose()
    for (const {mesh,geo} of layers) {
      scene.remove(mesh)
      mesh.material.dispose()
      mesh.customDepthMaterial?.dispose()
      geo.dispose()
    }
  }
  return {update,dispose}
}
