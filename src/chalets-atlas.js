import * as T from 'three'
import { random } from './math.js'

// Each wall bay has its own continuous surface. Glazing, painted shutters and
// ambient shade survive mip filtering at canopy altitude without depth fighting.
// The close geometry reuses the same UVs on the faces of the projecting trim.
export const BLANK=0, FRONT=4, HAY=5, AIR=6, GLASS=7
export const SLATE=48, TILE=50, ZINC=52, SHAKE=54
export const GABLE=56, STONE=58, LOGS=59, WHITE=60, SOOT=61, LIGHT=62, BOARD=63
export const wide=id=>id>=SLATE&&id<=GABLE
const size=256
export const margin=10/size

export function chaletAtlas(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const g=canvas.getContext('2d')
  const r=random(87639)
  function fill(x,y,w,h,color){
    g.fillStyle=color
    g.fillRect(x,y,w,h)
  }
  function line(x,y,u,v,w,color){
    g.strokeStyle=color
    g.lineWidth=w
    g.beginPath()
    g.moveTo(x,y)
    g.lineTo(u,v)
    g.stroke()
  }
  function grad(x,y,w,h,first,last,vertical=true){
    const stops=g.createLinearGradient(x,y,vertical?x:x+w,vertical?y+h:y)
    stops.addColorStop(0,first)
    stops.addColorStop(1,last)
    fill(x,y,w,h,stops)
  }
  function tile(id,draw){
    const width=wide(id)?size*2:size
    g.save()
    g.scale(.5,.5)
    g.translate((id%8)*size,Math.floor(id/8)*size)
    g.beginPath()
    g.rect(0,0,width,size)
    g.clip()
    const u=width*margin,v=size*margin
    g.translate(u,v)
    g.scale(1-margin*2,1-margin*2)
    draw(width)
    g.restore()
  }
  const palettes=[
    ['#efe3c8','#355a50','#634437'],
    ['#ded2c0','#843e32','#70503d'],
    ['#815439','#32585a','#d1a770'],
    ['#a98054','#613a32','#6f4128'],
    ['#986547','#637051','#e1cfa9'],
    ['#66503f','#674c35','#372b24']
  ]

  // Wood grain is clustered along growth lines; cuts at the joins catch light.
  function boards(vertical,base,spacing,length=256){
    g.save()
    if(vertical)g.transform(0,1,1,0,0,0)
    const w=vertical?256:length,h=vertical?length:256
    fill(-30,-30,w+60,h+60,base)
    for(let y=-spacing;y<h+spacing;y+=spacing){
      fill(-30,y,w+60,spacing,r()>.5?'#ffc68014':'#39180720')
      fill(-30,y,w+60,1.4,'#fdd59c50')
      fill(-30,y+spacing-1.8,w+60,2.4,'#25191198')
      for(let n=0;n<9;n++){
        const s=y+2+r()*(spacing-4)
        const x=(r()-.22)*w
        line(x,s,x+15+r()*110,s+r()*1.4-.7,r()+.4,r()>.5?'#13080335':'#efd4af20')
      }
      if(r()<.56){
        const x=r()*w
        line(x,y,x,y+spacing,1.8,'#20120777')
        fill(x-7,y+spacing*.45,2,2,'#201207b0')
        fill(x+5,y+spacing*.45,2,2,'#201207b0')
      }
    }
    g.restore()
  }
  function pane(x,y,w,h,trim,curtains,bright){
    fill(x,y,w,h,'#221912')
    fill(x+3,y+3,w-6,h-6,trim)
    grad(x+9,y+9,w-18,h-18,bright?'#715242':'#506475','#11191c')
    if(bright)grad(x+10,y+12,w-20,h*.71,'#e6a355','rgba(240,172,82,0)')
    if(curtains)for(let i=0;i<2;i++){
      const p=x+9+(w-18)*i
      for(let k=0;k<6;k++){
        const u=p+(1-2*i)*(1+k*2.3)
        line(u,y+10,u+(1-2*i)*(.2+r()*3),y+h-9,2.7,k%2?'#c3aa8588':'#f8dfaeaa')
      }
    }
    line(x+w*.46,y+10,x+10,y+h*.62,5,'#c3e8fd21')
    fill(x+w*.5-2,y+7,4,h-14,trim)
    fill(x+6,y+h*.41,w-12,3,trim)
    grad(x+5,y+5,w-10,28,'#170e13b5','#170e1300')
  }
  function facade(row,kind){
    const [base,paint,trim]=palettes[row]
    if(row<2){
      fill(-20,-20,296,296,base)
      for(let i=0;i<36;i++)fill(-5+r()*260,-10+r()*260,1+r()*6,4+r()*34,'#4f311207')
      grad(-20,134,296,132,'#44240000','#47250948')
    }else boards(row===3||row===5,base,row===3?15:20)
    if(kind===HAY){
      fill(17,31,227,230,'#2b1d17')
      fill(27,42,202,222,'#593a27')
      for(let x=28;x<227;x+=12){
        grad(x,44,11,228,r()<.5?'#895f40':'#81563c','#463024')
      }
      for(const x of [22,126,230])fill(x,42,5,225,'#382016')
      for(const x of [28,132]){
        line(x+4,223,x+87,68,9,'#ad7c4a')
        for(const y of [63,215]){
          fill(x,y,93,9,'#b9885b')
          fill(x===28?x:x+59,y+1,33,7,'#201f1c')
        }
      }
      fill(11,26,235,10,'#201d19')
      grad(17,37,227,66,'#211807ab','#24180900')
    }else if(kind===AIR){
      for(let x=74;x<=158;x+=42){
        fill(x,56,21,90,'#1e1611')
        fill(x-2,146,25,4,'#dbba975e')
      }
    }else if(kind!==BLANK){
      const door=kind===FRONT||kind===GLASS
      const h=door?217:118
      const shutters=kind===1||kind===2
      grad(69,66,121,h+22,'#32160283','#21130714')
      pane(75,44,106,h,trim,kind===1||kind===3,kind===2||kind===GLASS)
      if(door){
        const wood=kind===FRONT
        fill(82,wood?117:174,92,92,paint)
        fill(78,113,100,6,trim)
        if(wood)for(let x=86;x<174;x+=10)fill(x,122,1.8,140,'#1a110771')
        fill(154,137,13,4,'#e5b368')
      }else{
        if(shutters)for(const x of [26,183]){
          fill(x-2,44,51,126,'#1d110c99')
          fill(x,45,47,117,paint)
          for(let i=0;i<11;i++)fill(x+5,52+i*10,37,4,'#130f1152')
          fill(x+4,49,2,108,'#e6e8d755')
          for(const y of [59,144])fill(x+13,y,27,4,'#28221e')
        }
        fill(70,161,116,7,trim)
        grad(70,168,116,18,'#23141383','#23141300')
      }
      fill(70,38,116,8,trim)
      fill(70,38,116,2,'#ecc6998c')
    }
    grad(-20,-12,296,82,'#25110cbd','#170c0500')
  }
  for(let row=0;row<6;row++)for(let j=0;j<8;j++)tile(row*8+j,()=>facade(row,j))

  // Slate, small fired tiles, folded standing seam and battered wood shingles.
  for(const id of [SLATE,TILE,ZINC,SHAKE])tile(id,w=>{
    if(id===ZINC){
      fill(-44,-20,w+88,296,'#8b9493')
      for(let x=-20;x<w+38;x+=22){
        grad(x,-20,22,296,'#d7dfe12e','#050f2325',false)
        fill(x,-20,1.8,296,'#111d298e')
        fill(x+2,-20,1.5,296,'#eef9fe')
      }
      for(let y=73;y<256;y+=106)fill(-30,y,w+60,1.7,'#392f282e')
    }else{
      const slate=id===SLATE,tile=id===TILE
      const cw=slate?14:10,ch=slate?9:tile?10:16
      fill(-32,-20,w+64,296,slate?'#59616a':tile?'#ac5c3c':'#8b7560')
      for(let j=-2;j*ch<276;j++){
        const y=j*ch
        for(let x=-2*cw+((j&1)&&!tile?cw*.5:0);x<w+36;x+=cw){
          const py=y+r()*1.7
          fill(x,py,cw,ch,r()>.48?'#2d201c24':'#fff0cf11')
          fill(x,py,1.3,ch,'#251e1a55')
          fill(x,py+ch-1.2,cw,1.6,'#1a151688')
          if(tile)fill(x+2,py+1,2.5,ch-2,'#ffcd992d')
        }
      }
    }
    for(let i=0;i<420;i++){
      const y=r()*216,x=r()*w
      fill(x,y,r()*3,6+r()*60,'#34271915')
    }
    grad(-26,-2,w+52,258,'#fffdea10','#0a0d1f4a')
  })
  tile(GABLE,w=>{
    boards(true,'#946642',13,w)
    for(const side of [-1,1]){
      line(256,-6,256+side*272,258,44,'#24161164')
      line(256,0,256+side*266,256,12,'#412519')
    }
    fill(231,88,50,100,'#402a1e')
    fill(237,98,38,80,'#181317')
    for(let y=100;y<179;y+=12)fill(237,y,38,5,'#735542')
    fill(-20,234,560,28,'#352318')
  })
  tile(STONE,()=>{
    fill(-20,-20,296,296,'#544f46')
    for(let y=-18;y<270;y+=18)for(let x=-40-r()*20;x<280;){
      const w=14+r()*38
      const color=~~(103+64*r())
      fill(x,y+r()*2,w-1.3,16,'rgb('+color+','+(color-6)+','+(color-13)+')')
      fill(x+1,y+1,w-5,1.5,'#e8e1cb60')
      x+=w
    }
  })
  tile(LOGS,()=>{
    fill(-20,-20,296,296,'#291911')
    for(let y=-16;y<270;y+=22)for(let x=-24-r()*16;x<282;x+=23){
      g.fillStyle=r()>.5?'#ab713c':'#d9a569'
      g.beginPath()
      g.arc(x,y+r()*3,7+r()*4,0,Math.PI*2)
      g.fill()
      line(x,y,x-r()*8,y+5,1.3,'#523316')
    }
  })
  tile(WHITE,()=>fill(-20,-20,296,296,'#ffffff'))
  tile(SOOT,()=>{
    fill(-20,-20,296,296,'#cfbca2')
    for(let j=0;j<10;j++){
      fill(-20,j*27,296,3,'#49393064')
      for(let i=0;i<3;i++)fill(i*106+(j%2)*54,j*27,3,27,'#49393064')
    }
    grad(-20,-20,296,215,'#2c2624dd','#2c262400')
  })
  tile(LIGHT,()=>{
    fill(-20,-20,296,296,'#452d22')
    pane(9,9,238,238,'#b8ac90',false,false)
    grad(20,20,216,216,'#b1dcfbaa','#0e1a2a11')
  })
  tile(BOARD,()=>boards(false,'#7c4c35',19))
  const map=new T.CanvasTexture(canvas)
  map.flipY=false
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}
