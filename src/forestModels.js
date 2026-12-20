import { clamp, mix, noise, random, smooth, TAU } from './math.js'

// Tree space has independent units. A horizontal unit is the crown radius
// and a vertical unit is the height. The trunk's foot sits on the ground.
export const species = ['spruce', 'larch', 'oak']
export const tileSize = 256

// Paint premultiplied data so the fine needles keep their colour in the mips.
// R holds local brightness, G is a mask for wood, B varies the foliage tint.
export function paintBranches() {
  const rng = random(441992)
  const n = tileSize
  const pixels = new Uint8Array(n * n * 7 * 4)
  // The hanging sprays share the curve of the horizontal bough. Bend their
  // texture so the two stems meet, without another strip of triangles.
  const sag = new Int16Array(n)
  for (let i = 0; i < n; i++) {
    const u = i/(n-1)
    sag[i] = Math.round(96*u*(1-u))
  }
  let tile = 0
  function brush(x, y, r, value, wood, tint) {
    const x0 = Math.max(0, Math.floor(x-r)), x1 = Math.min(n-1, Math.ceil(x+r))
    const y0 = Math.max(0, Math.floor(y-r)), y1 = Math.min(n-1, Math.ceil(y+r))
    for (let j = y0; j <= y1; ++j) for (let i = x0; i <= x1; ++i) {
      const a = clamp(r + .5 - Math.sqrt((i-x)**2 + (j-y)**2))
      const row = tile === 2 || tile === 4 ? j-sag[i] : j
      if (row < 0) continue
      const k = ((tile*n+row)*n+i)*4
      if (a < .08 || a * 255 < pixels[k+3] * .9) continue
      pixels[k] = value * a
      pixels[k+1] = wood * a
      pixels[k+2] = tint * a
      pixels[k+3] = 255 * a
    }
  }
  function stroke(x, y, dx, dy, width, value, wood, tint) {
    const steps = 1 + Math.ceil(Math.hypot(dx, dy))
    for (let i = 0; i <= steps; i++) {
      const t = i/steps
      brush(x+t*dx, y+t*dy, mix(width, width*.4, t), value, wood, tint)
    }
  }
  // Long, broken furrows run up the bole. Geometry carries the taper.
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k+=4) {
    const u = i + 3*noise(i*.025,j*.042)
    pixels[k] = clamp(115 + 52*noise(u*.17,j*.04) + 50*noise(u*.51,j*.07)
      + 44*rng() - 84*smooth(.2,.85,noise(u*.23,j*.025)), 20, 255)
    pixels[k+1] = pixels[k+3] = 255
  }
  // One main stem branches into side shoots, then into sprays of needles.
  for (tile = 1; tile <= 4; ++tile) {
    const larch = tile >= 3, down = tile%2 === 0
    stroke(0,128,232,0,2.2,92,255,0)
    for (let i = 0; i < 21; i++) {
      const t = (i+rng())/22, side = (i%2)*2-1
      const a = (.76 + rng()*.95 - t*.21 + (down ? .16 : 0)) * side
      const length = (larch ? 103 : 115) * (.43+rng()*.61) * Math.pow(1-t,.51) * (down && side > 0 ? .28 : 1)
      const dx = Math.cos(a)*length, dy = Math.sin(a)*length
      const x = 22+202*t
      stroke(x,128,dx,dy,1.85,90,190,0)
      const light = 43 + 124*rng(), hue = rng()*255
      for (let j = 0; j < 18; ++j) {
        const q = (j+rng())/18
        const b = a + ((j%2)*2-1)*(.51+rng()*.77)*(1-q*.43) - (down ? .32 : 0)
        const h = Math.min(246-x-q*dx, 10+25*rng()*(1-q*.42))
        const bx = Math.cos(b)*h, by = Math.sin(b)*h
        const x0 = x+dx*q, y0 = 128+dy*q
        const tint = Math.min(204,light+q*54+rng()*34)
        stroke(x0,y0,bx,by,larch ? .91 : 1.4,tint*.7,32,hue)
        const count = larch ? 13 : 19
        for (let k = 0; k < count; ++k) {
          const u = (k+rng())/count
          const c = b + ((k%2)*2-1)*(.4+rng())
          const span = 2 + rng()*(larch ? 6 : 9)
          stroke(x0+bx*u,y0+by*u,Math.cos(c)*span,Math.sin(c)*span,
            .32 + .62*rng(),tint*.85+rng()*76,0,hue)
        }
      }
    }
  }
  for (tile = 5; tile <= 6; ++tile) {
    for (let i = 0; i < 11; i++) {
      const a = i*2.4+rng()*.5, r = 68+37*rng()
      const dx = Math.cos(a)*r, dy = Math.sin(a)*r
      stroke(128,128,dx,dy,2,73,255,0)
      for (let j = 0; j < 10; j++) {
        const t = (j+rng())/10, side = (j%2)*2-1
        const x = 128+dx*t, y = 128+dy*t
        const b = a + side*(.49+rng())
        const h = (55-38*t)*(.45+.6*rng())
        const sx = Math.cos(b)*h, sy = Math.sin(b)*h
        const light = 45+120*rng(), hue = rng()*255
        stroke(x,y,sx,sy,1,58,193,0)
        for (let k = 0; k < 8; ++k) {
          const t = (k+rng())/8, a = b + ((k%2)*2-1)*(rng()+.41)
          const length = 5+rng()*10
          const value = light + 45*rng() + 39*t
          stroke(x+sx*t,y+sy*t,Math.cos(a)*length,Math.sin(a)*length,1.4+rng()*2.9,value,0,hue)
        }
      }
    }
  }
  return pixels
}

export function growTree(id) {
  const rng = random(531+id)
  const p = [], n = [], f = [], indices = []
  function vertex(x,y,z,nx,ny,nz,u,v,tile,value) {
    p.push(x,y,z)
    const unit = 1/Math.hypot(nx,ny,nz)
    n.push(nx*unit,ny*unit,nz*unit)
    f.push(u,v,tile,value)
  }
  function band(start, span) {
    for (let i = start; i < start+span-1; i++) {
      indices.push(i,i+1,i+span,i+1,i+span+1,i+span)
    }
  }
  // Tapered branch, rising out from the trunk.
  function bough(x,y,z,dx,dy,dz,r0,r1,sides = 4) {
    const a = Math.atan2(dz,dx), slope = Math.atan2(Math.hypot(dx,dz),dy*3)
    const ca = Math.cos(a), sa = Math.sin(a)
    const start = p.length/3
    for (let i = 0; i < 2; i++) for (let j = 0; j <= sides; j++) {
      const t = j/sides*TAU
      const u = Math.cos(t)*Math.cos(slope), v = Math.sin(t)
      const nx = u*ca-v*sa, nz = u*sa+v*ca, ny = -Math.cos(t)*Math.sin(slope)
      const r = i ? r1 : r0
      vertex(x+dx*i+nx*r,y+dy*i+ny*r*.33,z+dz*i+nz*r,nx,ny,nz,j/sides,i,0,.74)
    }
    band(start,sides+1)
  }
  const oak = id === 2, larch = id === 1
  const trunk = oak ? .056 : .052, tip = oak ? .73 : .996
  const bend = oak ? .07 : .031
  const ox = y => bend*Math.sin(y*6)*y, oz = y => bend*Math.cos(y*8)*y
  const levels = [-.17,.012,.09,.25,.47,.67,.82,1]
  for (let j = 0; j < levels.length; ++j) {
    const y = levels[j]*tip, r = trunk*(1.05-levels[j])*(j < 2 ? 1.5 : 1)
    for (let k = 0; k <= 7; k++) {
      const c = Math.cos(k*TAU/7), s = Math.sin(k*TAU/7)
      vertex(ox(y)+c*r,y,oz(y)+s*r,c,0,s,k/7,j%2,0,1)
    }
    if (j) band((j-1)*8,8)
  }
  if (oak) {
    // Forks carry overlapping sprays. Bias their normals outwards as if the
    // crown were an irregular sphere, independently of the leaves' planes.
    for (let i = 0; i < 10; i++) {
      const a = i*2.4, t = i/9
      const y = .175+t*.396, length = .228+.113*Math.sin((t+.075)*Math.PI)
      const x = Math.cos(a)*length, z = Math.sin(a)*length
      const top = y+.16+rng()*.08
      const mx = x*.41+ox(y), mz = z*.41+oz(y)
      const my = mix(y,top,.68)
      bough(ox(y),y,oz(y),mx-ox(y),my-y,mz-oz(y),.031,.025)
      bough(mx,my-.006,mz,x-mx,top-my+.006,z-mz,.025,.018)
      for (let j = -1; j <= 1; j++) {
        const b = a + j*.55 + rng()*.15, q = length*(.5+rng()*.51)
        const cx = x + Math.cos(b)*q, cy = top + rng()*.103, cz = z + Math.sin(b)*q
        bough(x,top,z,cx-x,cy-top,cz-z,.017,.005,3)
        for (let k = 0; k < 3; k++) {
          const phase = b+k*2.4
          const x0 = cx + Math.cos(phase)*.12, z0 = cz + Math.sin(phase)*.12
          const y0 = Math.min(.908,cy+.093*rng())
          const r = .24+rng()*.11
          for (let j = 0; j < 3; j++) {
            const a0 = j*2.094+phase
            const x1 = Math.cos(a0)*r, z1 = Math.sin(a0)*r, tile = 5+(rng()<.5)
            const value = (.62+cy*.38)*(.65+rng()*.48)
            const start = p.length/3
            for (let u of [-1,1]) for (let v of [-1,1]) {
              const px = x0+x1*u-z1*v*.56, py = y0+v*r*.32, pz = z0+z1*u+x1*v*.56
              vertex(px,py,pz,px,(py-.58)*3,pz,u*.5+.5,v*.5+.5,tile,value)
            }
            band(start,2)
          }
        }
      }
    }
  } else {
    // Wide layers of drooping boughs with uplifted tips and irregular gaps.
    // The second frond hangs almost vertically. Both share the same stem.
    const count = larch ? 107 : 113, base = larch ? .244 : .211
    for (let i = 0; i < count; i++) {
      const a = i*2.4 + rng()*.73, ca = Math.cos(a), sa = Math.sin(a)
      // Boughs emerge in whorls, leaving narrow clear bands that break
      // up the silhouette even when a crown is only twenty pixels high.
      const t = (i+rng())/count
      const whorl = t*(larch ? 70 : 82)+.91*Math.sin(t*21)
      const y = mix(base,.996,t+.011*Math.sin(whorl)*(1-t*t))
      const r = Math.pow(1-t,larch ? .49 : .68)*(.664+rng()*.465)
        * (.722+.278*smooth(0,.14,t)) * (1-.22*smooth(.59,.98,t))
        * (.92-.114*Math.cos(whorl)-.056*Math.sin(t*44))
      const sag = (-.681+t**1.55+rng()*.38)*(larch ? .49 : 1)
      const light = (.54+.82*rng())*(.68+.41*t)*(.99-.14*Math.cos(whorl+.31))
      for (let j = 0; j < 2; ++j) {
        const tile = (larch ? 3 : 1) + j, flip = rng() < .5 && !j
        const pitch = (j ? 1.57 : 0) + rng()*1.2 - .6
        const width = j ? .62 : .48
        const start = p.length/3
        const steps = j ? 1 : 2
        for (let k = 0; k <= steps; k++) for (let side of [-1,1]) {
          const u = k/steps, w = side*width
          const dx = ca*u-sa*w*Math.cos(pitch), dz = sa*u+ca*w*Math.cos(pitch)
          const dy = u*sag - u*(1-u)*.46 + w*Math.sin(pitch)
          vertex(ox(y)+dx*r,y+dy*r*.2,oz(y)+dz*r,
            ca*.53+dx, -.22+.85*u+w*.94, sa*.53+dz,
            u,(flip ? -side : side)*.5+.5,tile,light*(.36+u*.99))
        }
        for (let k = 0; k < steps; k++) band(start+2*k,2)
      }
    }
  }
  return {p,n,f,indices}
}

// Orthographic bakes of those *same* branches for the distant canopy. Four
// heights cover side-on, two aerial angles and straight down. Projection is
// linear in q = projected radius / (projected height + projected radius).
// Keeping the normals allows the trees to relight when the sun moves.
export const bakeWidth = 96, bakeHeight = 144
// Weight the slices towards the shallow angles seen during a low pass.
const elevations = [0,.16,.38,1]
// Min/max projected height of the crown at each of the four elevations.
// Matching silhouette extents keeps a tree from stretching during a pass.
export const crownBounds = new Float32Array([
  -.08,1.03, -.093,.89, -.267,.72, -1.02,1.02,
  -.08,1.03, -.093,.91, -.261,.76, -1.02,1.02,
  -.08,1.03, -.093,.98, -.122,.92, -1.08,1.08
])
export function bakeCrowns(models, branches) {
  const w = bakeWidth, h = bakeHeight, size = w*h
  const crowns = new Uint8Array(size*4*models.length*12)
  const depth = new Float32Array(size)
  models.forEach(({p,n,f,indices},id) => {
    const projected = new Float32Array(p.length)
    for (let layer = 0; layer < 12; layer++) {
      depth.fill(-10)
      const k = elevations[layer%4], angle = Math.floor(layer/4)*TAU/3
      const slot = (id*4+layer%4)*2
      const lo = crownBounds[slot], hi = crownBounds[slot+1]
      const c = Math.cos(angle), s = Math.sin(angle)
      for (let i = 0; i < p.length; i+=3) {
        const x = p[i]*c-p[i+2]*s, y = p[i+1], z = p[i]*s+p[i+2]*c
        projected[i] = (x/2.2+.5)*w-.5
        projected[i+1] = ((1-k)*y-k*z-lo)/(hi-lo)*h-.5
        projected[i+2] = k*y+(1-k)*z
      }
      for (let i = 0; i < indices.length; i+=3) {
        const a = indices[i]*3, b = indices[i+1]*3, c0 = indices[i+2]*3
        const x = projected[a], y = projected[a+1]
        const x1 = projected[b], y1 = projected[b+1]
        const x2 = projected[c0], y2 = projected[c0+1]
        const area = (x1-x)*(y2-y)-(y1-y)*(x2-x)
        if (Math.abs(area) < .001) continue
        const minX = Math.max(0,Math.ceil(Math.min(x,x1,x2)))
        const maxX = Math.min(w-1,Math.floor(Math.max(x,x1,x2)))
        const minY = Math.max(0,Math.ceil(Math.min(y,y1,y2)))
        const maxY = Math.min(h-1,Math.floor(Math.max(y,y1,y2)))
        const u = indices[i]*4, v = indices[i+1]*4, r = indices[i+2]*4
        for (let py = minY; py <= maxY; py++) for (let px = minX; px <= maxX; px++) {
          const bf = ((px-x)*(y2-y)-(py-y)*(x2-x))/area
          const cf = ((py-y)*(x1-x)-(px-x)*(y1-y))/area
          const af = 1-bf-cf
          if (af < 0 || bf < 0 || cf < 0) continue
          const z = projected[a+2]*af + projected[b+2]*bf + projected[c0+2]*cf
          const dst = py*w+px
          if (depth[dst] > z) continue
          const tx = Math.round((f[u]*af+f[v]*bf+f[r]*cf)*(tileSize-1))
          const ty = Math.round((f[u+1]*af+f[v+1]*bf+f[r+1]*cf)*(tileSize-1))
          const src = ((f[u+2]*tileSize+ty)*tileSize+tx)*4
          if (branches[src+3] < 117) continue
          depth[dst] = z
          const light = f[u+3]*af+f[v+3]*bf+f[r+3]*cf
          const nx = n[a]*af + n[b]*bf + n[c0]*cf
          const nz = n[a+2]*af + n[b+2]*bf + n[c0+2]*cf
          const q = ((id*12+layer)*size+dst)*4
          const alpha = branches[src+3]/255
          crowns[q] = branches[src+1] > 172 ? 0 :
            Math.min(255,branches[src]*light*(.57/alpha+.47))
          crowns[q+1] = (nx*c-nz*s+1)*127.5
          crowns[q+2] = (nx*s+nz*c+1)*127.5
          crowns[q+3] = 255
        }
      }
    }
  })
  return crowns
}
