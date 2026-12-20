export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const mix = (a, b, u) => a + (b-a)*u
export const smooth = (a,b,x) => {
  const t = clamp((x-a)/(b-a))
  return t*t*(3-2*t)
}
export const damp = (a,b,rate,dt) => mix(a,b,1-Math.exp(-rate*dt))
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
export const sq = x => x*x
export const rad = Math.PI/180
export const TAU = Math.PI*2

export function random(seed) {
  return () => {
    seed = (Math.imul(1664525,seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function hash(x,y) {
  let q = Math.imul(x,354887761) ^ Math.imul(y,1640531513)
  q = Math.imul(q ^ (q >>> 15), 2246822519)
  q = Math.imul(q ^ (q >>> 13), 3266489917)
  return ((q ^ (q >>> 16)) >>> 0) / 2147483648 - 1
}

export function noise(x,y) {
  const i=Math.floor(x), j=Math.floor(y), u=x-i, v=y-j
  const f=u*u*(3-2*u), g=v*v*(3-2*v)
  return mix(mix(hash(i,j),hash(i+1,j),f),mix(hash(i,j+1),hash(i+1,j+1),f),g)
}
