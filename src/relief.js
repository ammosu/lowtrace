import { height } from './terrain.js'

// Includes the last trees beyond the valley and the support vertices
// of their 256 m LOD cells. Keep the origin aligned across all levels.
export const CELL=8,WIDTH=800,ROWS=1536,X0=-3200,D0=-1024

// A common height atlas for hill shading and sunlight. All major landforms
// are present here, with finer ones filled in by the camera's terrain rings.
export function makeRelief() {
  const data=new Float32Array(WIDTH*ROWS)
  for(let j=0,k=0;j<ROWS;j++)for(let i=0;i<WIDTH;i++)
    data[k++]=height(X0+i*CELL,D0+j*CELL)
  return data
}

export function sweep(terrain,dir,width=WIDTH,rows=ROWS,cell=CELL) {
  // March down-sun, carrying the height of the highest occluding ridge.
  // Bresenham offsets keep long shadow edges from diffusing across the valley.
  const shade=new Float32Array(terrain.length)
  const horizontal=Math.abs(dir.x)>Math.abs(dir.z)
  const len=horizontal?width:rows
  const count=horizontal?rows:width
  const step=horizontal?1:width
  const stride=horizontal?width:1
  const major=horizontal?dir.x:-dir.z
  const minor=horizontal?-dir.z:dir.x
  const sign=major>0?-1:1
  const descent=dir.y*cell/Math.abs(major)
  for(let r=0;r<len;r++){
    const row=sign>0?r:len-1-r
    const a=minor/Math.abs(major)
    const shift=Math.round(r*a)-Math.round((r-1)*a)
    for(let k=0;k<count;k++){
      const i=step*row+stride*k
      if(!r||k+shift<0||k+shift>=count){shade[i]=terrain[i]-descent;continue}
      const prev=i-step*sign+stride*shift
      shade[i]=Math.max(shade[prev],terrain[prev])-descent
    }
  }
  return shade
}

export const COLS=512,LINES=640,STRIDE=32,FAR_X=-8192,FAR_D=-4096

// Both relief maps lie on a common lattice. Reuse the overlap and the same
// vertices whenever a terrain ring asks for an exact grid coordinate.
export function sampleMap(terrain,x,d) {
  const i=(x-X0)/CELL,j=(d-D0)/CELL
  return i>=0&&i<WIDTH&&j>=0&&j<ROWS?terrain[j*WIDTH+i]:height(x,d)
}

export function makeMaps(){
  const terrain=makeRelief()
  const distant=new Float32Array(COLS*LINES)
  for(let j=0,k=0;j<LINES;j++)for(let i=0;i<COLS;i++)
    distant[k++]=sampleMap(terrain,FAR_X+i*STRIDE,FAR_D+j*STRIDE)
  return {terrain,distant}
}

