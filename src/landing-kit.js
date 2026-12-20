import * as T from 'three'
import { TAU } from './math.js'
import { LAND } from './terrain.js'
import { Skin } from './pilot-surface.js'

const navy='#071d38',gold='#ffcc45',snow='#f5f9ff',fire='#ff4021',plain=11

// Use the same panel layout as the suit. Three print swatches and a white
// swatch let metalwork, the two banners and the sock share a single draw.
function prints(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const c=canvas.getContext('2d')
  c.fillStyle='#fff'
  c.fillRect(0,0,1024,1024)
  function tile(i){
    c.setTransform(.5,0,0,.5,i*256+3,3)
  }
  function rect(fill,x,y,w,h){
    c.fillStyle=fill
    c.fillRect(x,y,w,h)
  }
  function fill(color,path){
    c.fillStyle=color
    c.fill(new Path2D(path))
  }
  function stitch(x,y,w,h){
    rect('#05122345',x,y,w,h)
    rect('#faf3e656',x+1,y+1,w>h?w:1.3,w>h?1.3:h)
  }
  for(let i=0;i<2;i++){
    tile(i)
    const base=i?gold:navy,accent=i?navy:gold
    rect(base,-6,-6,512,512)
    fill(i?'#fff1bf59':'#6981a52c','M-6 268L506 178V212L-6 304ZM-6 370L506 299V332L-6 405Z')
    fill(accent,'M-6 398L506 323V506H-6Z')
    fill(base,'M-6 429L506 352V361L-6 438Z')
    fill(snow,'M-6 456L506 380V391L-6 467Z')
    rect(navy,-6,-6,26,512)
    rect(accent,21,-6,5,512)
    c.save()
    c.translate(63,80)
    c.scale(7.45,4.6)
    fill(i?navy:snow,'M0 0L23 8V15L8 10ZM52 0L29 8V15L44 10ZM9 14L23 19V26L15 22ZM43 14L29 19V26L37 22Z')
    fill(i?fire:gold,'M26 28L34 24L26 37L18 24Z')
    c.restore()
    for(const x of [14,36,492])stitch(x,0,4,500)
    for(const y of [6,493])stitch(0,y,500,3)
    for(const y of [17,161,322,477]){
      rect('#2c3948',0,y,35,9)
      rect('#cad3d7',0,y+1,35,3)
    }
  }
  tile(2)
  rect(fire,-6,-6,512,512)
  for(const x of [100,300])rect('#fffcec',x,-6,100,512)
  for(let i=1;i<5;i++)stitch(i*100,0,4,500)
  for(let i=0;i<8;i++)stitch(0,i*62.5,500,4)
  rect(gold,7,-6,7,512)
  for(const x of [4,17,483,494])stitch(x,0,4,500)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  map.flipY=false
  return map
}

function shaft(mesh,{a,b,r,style}) {
  const [x,y,d]=a,z=LAND.d-d,h=b[1]-y
  const sock=style==='sock'
  function tube(y0,y1,r0,r1,color){
    const set=mesh.panel(12,1,plain,color)
    for(let i=0;i<=12;i++){
      const u=Math.cos(i*TAU/12),v=Math.sin(i*TAU/12)
      set(i,0,x+u*r0,y+y0,z+v*r0)
      set(i,1,x+u*r1,y+y1,z+v*r1)
    }
  }
  if(sock){
    const radius=t=>r*(1-.28*t/h)
    for(let i=0;i<7;i++){
      const top=i===6?h:i+1
      tube(i,top,radius(i),radius(top),i%2?fire:'#c4cace')
    }
  }else tube(0,h,r,.72*r,'#59656e')
  tube(-.16,.64,r*1.51,r*1.51,navy)
  tube(.6,.74,r*1.57,r*1.35,gold)
  tube(h-.1,h,r*.94,r*.79,'#78818a')
  tube(h,h+.022,r*.79,0,'#bccacc')
  if(sock){
    tube(h-1.02,h-.63,r*1.32,r*1.32,navy)
    tube(h-.63,h-.51,r*1.42,r*1.42,gold)
  }else{
    for(const y of [h*.26,h-.24])tube(y,y+.093,r*1.17,r*1.17,'#bccacc')
  }
}

function banner(mesh,{a,b,style}) {
  const [x,y,d]=a,z=LAND.d-d,h=b[1]-y
  const n=15,m=11
  const set=mesh.panel(n,m,style==='gold'?1:0)
  const phase=x*.31+z*.17
  return (t,wind)=>{
    const curl=.26+.11*Math.sin(phase+t*2.9)
    for(let j=0;j<=m;j++){
      const v=j/m
      const step=h*(.481-.069*(1-Math.abs(2*v-1)))/n
      const across=1.8*v+phase-t*6.7
      let px=x+.036,pz=z
      for(let i=0;i<=n;i++){
        const u=i/n,q=10*u+across
        const yaw=wind+curl*Math.sin(q)+.23*u*Math.cos(q*1.47-3.1*v)
        if(i){
          px+=step*Math.cos(yaw)
          pz-=step*Math.sin(yaw)
        }
        const toss=u*(.078*Math.cos(q-2*v)-.11+.036*u*Math.sin(2.4*q))
        set(i,j,px,b[1]-.18-.692*h*v+toss,pz)
      }
    }
  }
}

function windsock(mesh,{a,b}) {
  const x=a[0],z=LAND.d-a[2],y=b[1]-.82
  const n=28,m=24
  const set=mesh.panel(n,m,2)
  const hoop=mesh.panel(4,m,plain,'#343b41')
  const struts=Array.from({length:4},()=>mesh.panel(4,1,plain,'#3c4654'))
  const hoopRadii=[.66,.701,.706,.667,.66],depths=[-.031,-.019,.027,.035,-.031]
  const ring=Array.from({length:m+1},(_,i)=>[Math.cos(i*TAU/m),Math.sin(i*TAU/m)])
  return (t,wind)=>{
    const slack=.34+.16*Math.sin(t*1.53)+.056*Math.cos(t*2.71)
    let px=x+.92*Math.cos(wind),py=y,pz=z-.92*Math.sin(wind)
    for(let i=0;i<=n;i++){
      const u=i/n,q=t*7.4-u*8
      const pitch=u*(slack+.124*Math.sin(q)+.098*u*Math.sin(2*q))
      const yaw=wind+u*(.15*Math.sin(q+2)+.093*u*Math.cos(1.8*q))
      const c=Math.cos(yaw),s=Math.sin(yaw),p=Math.sin(pitch),r=Math.cos(pitch)
      // Accumulate distances along the tube so its striped panels keep
      // their lengths as a gust lifts the tail and rolls down the sock.
      if(i){
        px+=4.32/n*c*r
        py-=4.32/n*p
        pz-=4.32/n*s*r
      }
      for(let j=0;j<=m;j++){
        const [v,w]=ring[j]
        const ripple=.021*u*Math.sin(2.8*q+v*11)+.037*u*u*Math.cos(1.7*q+4*w)
        const radius=.682-.386*u+ripple
        const rx=c*p*v+s*w,ry=r*v,rz=-s*p*v+c*w
        set(i,j,px+radius*rx,py+radius*ry,pz+radius*rz)
        if(i!==0)continue
        for(let k=0;k<=4;k++){
          const depth=depths[k],r=hoopRadii[k]
          hoop(k,j,px+c*depth+r*rx,py+r*ry,pz-s*depth+r*rz)
        }
        if(j<m&&j%6===0){
          const rod=struts[j/6]
          for(let k=0;k<=4;k++){
            const side=.018*Math.sin(k*TAU/4),up=.018*Math.cos(k*TAU/4)
            rod(k,0,x+s*side,y+up,z+c*side)
            rod(k,1,px+.68*rx+s*side,py+.68*ry+up,pz+.68*rz+c*side)
          }
        }
      }
    }
  }
}

export function createKit(scene,world,ridge) {
  const map=prints()
  const material=ridge.apply(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,map}))
  const mesh=new Skin(material),move=[]
  const marker=new Skin(material)
  let animateExit
  for(const pole of world.cables){
    if(pole.kind!=='flag')continue
    if(pole.style==='exit'){
      const [x,y,d]=pole.a
      marker.position.set(x,y,-d)
      const local={...pole,style:'gold',a:[0,0,LAND.d],b:[0,pole.b[1]-y,LAND.d]}
      shaft(marker,local)
      animateExit=banner(marker,local)
      scene.add(marker.seal(2))
      continue
    }
    shaft(mesh,pole)
    move.push(pole.style==='sock'?windsock(mesh,pole):banner(mesh,pole))
  }
  mesh.position.z=-LAND.d
  mesh.visible=false
  scene.add(mesh.seal(150))
  let last=-1
  return {
    update(s,quality){
      marker.visible=s.d<500
      if(marker.visible&&animateExit){
        const t=s.t+(s.rest||0)
        animateExit(t*1.56,.26+.096*Math.sin(t*1.76))
        marker.refresh()
      }
      const distance=Math.hypot(s.x,LAND.d-s.d,s.y)
      mesh.visible=distance<1420
      if(!mesh.visible)return
      const rate=distance>390?6:distance>185||quality===0?20:0
      const t=rate?Math.round((s.t??0)*rate)/rate:s.t??0
      if(last===t)return
      last=t
      const wind=.301+.121*Math.sin(t*.71)+.068*Math.cos(1.28*t)
      for(const animate of move)animate(t,wind)
      mesh.refresh()
    },
    dispose(){
      marker.removeFromParent()
      marker.geometry.dispose()
      mesh.removeFromParent()
      mesh.geometry.dispose()
      material.dispose()
      map.dispose()
    }
  }
}
