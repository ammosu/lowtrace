import { riverX,waterLevel,waterWidth } from './terrain.js'
import { mix } from './math.js'

// Each cross-section is a level line. Reuse the exact float vertices of
// the strip at the bank, including the widening around exposed gravel.
export const start=4640,end=9630
let sheet
export function riverStrip(){
  if(sheet)return sheet
  sheet=new Float32Array((2*(end-start)+1)*6)
  for(let d=start,k=0;d<=end;d+=.5,k+=6){
    const x=riverX(d),y=waterLevel(d),r=waterWidth(d)+.33
    sheet.set([x-r,y,-d,x+r,y,-d],k)
  }
  return sheet
}

export function riverSurface(x,d){
  if(d<start||d>end)return -Infinity
  const p=riverStrip()
  const row=(d-start)*2, i=Math.min(row|0,p.length/6-2)
  const j=i*6,t=row-i
  if(x<mix(p[j],p[j+6],t)||x>mix(p[j+3],p[j+9],t))return -Infinity
  return mix(p[j+1],p[j+7],t)
}
