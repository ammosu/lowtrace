// Every panel has its own cutting pattern. Matching UVs on the pressure skin
// put the sewn seams at the physical valleys between ribs.
import * as T from 'three'
import { random } from './math.js'

const ink = '#151e2b', charcoal = '#313b4a', chalk = '#fff4d9', gold = '#ffc13f'
const colours = [
  ['#fe3e27', '#b51722', chalk, gold],
  ['#00c6bf', '#087680', '#fff8dd', '#fa552c'],
  ['#ffb51c', '#a73136', '#fff1d5', '#b581ff'],
  ['#1c6cf2', '#142f81', '#fff4db', '#34ecdf'],
  ['#f82576', '#981342', '#fff8e8', '#fddb29']
]

// Atlas cells, ordered left to right. A narrow gutter guards against filtering
// between patterns. The flat white swatch takes vertex colours for small parts.
export const cloth = {
  left:0, right:1, tail:2, sleeve:3,
  leg:4, torso:5, pack:6, web:7,
  shell:8, rubber:9, glove:10, flat:11,
  chute:12, mouth:13, under:14, cap:15,
  fingers:16, boot:17, cuff:18
}

// Split the old plain cell into four smaller swatches for hardware and
// accessories. The white quadrant accepts any colour from a mesh.
export const swatchBounds=Array.from({length:19},(_,index)=>{
  if(index===cloth.flat||index>=cloth.fingers){
    const part=index===cloth.flat?0:index-cloth.fingers+1
    return [1542+(part%2)*256,1030+Math.floor(part/2)*256,244]
  }
  return [(index%4)*512+6,Math.floor(index/4)*512+6,500]
})

export function fabrics(suit,lite) {
  const [main, trim, pale, signal] = colours[suit] || colours[0]
  const size = lite ? 512 : 2048
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d')
  const bump = document.createElement('canvas')
  bump.width = bump.height = lite ? 16 : 1024
  const b = bump.getContext('2d')
  const rng = random(835)
  const centre = (tile) => {
    const [x,y,width]=swatchBounds[tile]
    for(const ctx of [c,b]) {
      ctx.setTransform(1,0,0,1,0,0)
      ctx.scale(ctx.canvas.width/2048,ctx.canvas.height/2048)
      ctx.translate(x,y)
      if(tile>=cloth.fingers)ctx.scale(width/500,width/500)
    }
    b.fillStyle = '#808080'
    b.fillRect(-6,-6,512,512)
  }
  const rect = (t,x=-6,y=-6,w=512,h=512) => {
    c.fillStyle = t
    c.fillRect(x,y,w,h)
  }
  const poly = (t,...pts) => {
    c.fillStyle=t
    c.beginPath()
    for(let i=0;i<pts.length;i+=2) c.lineTo(pts[i],pts[i+1])
    c.closePath()
    c.fill()
  }
  function stroke(ctx,t,width,pts,dash=[]) {
    ctx.strokeStyle = t
    ctx.lineWidth = width
    ctx.beginPath()
    for(let i=0;i<pts.length;i+=2) ctx.lineTo(pts[i],pts[i+1])
    ctx.setLineDash(dash)
    ctx.stroke()
    ctx.setLineDash([])
  }
  function seam(...pts) {
    stroke(c,'#080c1a56',4,pts)
    stroke(c,'#ffefc89c',1.42,pts,[3,1.6])
    if(!lite) {
      stroke(b,'#363636',3,pts)
      stroke(b,'#dfdfdf',1.3,pts,[3,1.5])
    }
  }
  function piping(width,...pts) {
    stroke(c,ink,width,pts)
    if(!lite) stroke(b,'#bbbbbb',width*.79,pts)
    seam(...pts)
  }
  function folds(count,cells=0) {
    if(lite) return
    // Small tension wrinkles fan out from the stitched ribs and die away
    // towards the crown of each pressurised cell.
    for(let i=0;i<count;i++) {
      const sign=rng()<.5?-1:1
      const x=cells?Math.round(rng()*cells)*500/cells:rng()*500
      const y=2+rng()*494
      const dx=cells?sign*500/cells*(.08+.32*rng()):(rng()-.5)*39
      const dy=(rng()-.5)*(cells?51:81)
      const endX=Math.min(498,Math.max(2,x+dx))
      const endY=Math.min(498,Math.max(2,y+dy))
      const midX=x+(endX-x)*.38,midY=(y+endY)*.5
      const depth=rng()>.51?1:-1
      const width=1.2+rng()*4.75
      for(const ctx of [b,c]) {
        ctx.fillStyle=ctx===b?(depth>0?'#aaaaaa':'#585858'):(depth>0?'#fffefa12':'#0206161b')
        ctx.beginPath()
        ctx.moveTo(x,y)
        ctx.quadraticCurveTo(midX+width,midY,endX,endY)
        ctx.quadraticCurveTo(midX-width,midY,x,y)
        ctx.fill()
      }
    }
    if(cells)for(let i=0;i<cells;i++){
      const pitch=500/cells
      for(let j=0;j<17;j++){
        const x=(i+(j%2))*pitch,y=9+479*rng(),dx=(j%2?-1:1)*pitch*(.13+.33*rng())
        pinch(x,y,dx,(rng()-.5)*21,1+5*rng())
      }
    }
    for(let i=0;i<=500;i+=7) {
      rect('#00102609',0,i,500,1)
      rect('#000C240a',i,0,1,500)
    }
  }
  function pinch(x,y,dx,dy,width){
    if(lite)return
    // A soft valley with a brighter upper edge. Lighter thread alone
    // disappears at the glancing angles of the chase lens.
    const mx=x+dx*.38,my=y+dy*.38
    for(const ctx of [b,c])for(const side of [-1,1]){
      ctx.fillStyle=ctx===b?(side<0?'#b8b8b8':'#444444'):(side<0?'#fff6e91c':'#130b1f1d')
      ctx.beginPath()
      ctx.moveTo(x,y+width*.46*side)
      ctx.quadraticCurveTo(mx,my+width*(.52+side),x+dx,y+dy)
      ctx.quadraticCurveTo(mx,my+width*.52,x,y)
      ctx.fill()
    }
  }
  function joint(radius,x,y,rows){
    if(lite)return
    for(let i=0;i<rows;i++){
      const dx=radius*(.43+.57*rng())
      const z=y+5*(i-rows*.5)+7*rng()
      const start=x-dx*.56+(rng()-.5)*radius*.86
      pinch(start,z,dx,(rng()-.5)*.39*radius,3+7*rng())
    }
  }
  function anchor(x,y){
    rect('#1216258c',x-8,y-11,16,22)
    rect('#555767',x-5,y-8,10,16)
    for(let i=-6;i<=6;i+=3) rect('#d0be96',x-4,y+i,8,1.35)
  }
  function edgeShade(fromX,fromY,toX,toY) {
    const shade=c.createLinearGradient(fromX,fromY,toX,toY)
    shade.addColorStop(0,'#06091591')
    shade.addColorStop(.21,'#080b1a56')
    shade.addColorStop(.64,'#090c1914')
    shade.addColorStop(1,'#06091500')
    rect(shade)
  }
  function crest(t,x,y,scale=1) {
    c.save()
    c.translate(x,y)
    c.scale(scale,scale)
    // Split dart insignia, repeated at the crown, container and tail.
    poly(t, -61,18, -5,-32, -7,2, -49,31)
    poly(t, 61,18, 5,-32, 7,2, 49,31)
    poly(t, -19,31, 0,13, 19,31)
    c.restore()
  }
  function number(x,y,scale=1) {
    c.save()
    c.translate(x,y)
    c.scale(scale,scale)
    c.transform(1,0,-.16,1,0,0)
    if(suit===3) {
      // No. 42
      poly(pale,0,0,20,0,20,47,34,47,34,18,54,18,54,94,34,94,34,67,0,67)
      poly(pale,65,0,120,0,120,43,85,68,85,74,120,74,120,94,65,94,65,57,99,32,99,19,65,19)
    } else if(suit===4) {
      // No. 26
      poly(pale,0,0,55,0,55,43,20,68,20,74,55,74,55,94,0,94,0,57,34,32,34,19,0,19)
      poly(pale,65,0,120,0,120,19,85,19,85,37,120,37,120,94,65,94)
      rect(ink,84,55,17,20)
    } else {
      poly(pale,0,16,19,0,39,0,39,94,17,94,17,27,0,42)
      poly(pale,51,0,119,0,119,18,83,94,58,94,93,20,51,20)
    }
    c.restore()
  }

  for(let side=0;side<2;side++) {
    centre(side)
    rect(main)
    poly(trim,-6,282,506,411,506,506,-6,506)
    poly(side?ink:pale,-6,-6,506,-6,506,111,-6,253)
    poly(pale,-6,274,506,127,506,169,-6,316)
    poly(signal,-6,329,506,178,506,192,-6,344)
    poly(ink,391,506,506,148,506,506)
    poly(ink,-6,-6,506,-6,506,30,-6,91)
    for(let i=0;i<6;i++) {
      const x = i*100
      seam(x,0,x,500)
      const shade=c.createLinearGradient(x,0,x+100,0)
      shade.addColorStop(0,'#0b08153e')
      shade.addColorStop(.12,'#0b081520')
      shade.addColorStop(.28,'#0b081500')
      shade.addColorStop(.5,'#fffff20a')
      shade.addColorStop(.71,'#0b081500')
      shade.addColorStop(.88,'#0b081520')
      shade.addColorStop(1,'#0b08153e')
      if(i<5) rect(shade,x,0,100,500)
    }
    seam(0,315,500,168)
    piping(12,492,0,492,500)
    piping(8,0,494,500,494)
    seam(0,88,500,28)
    for(let i=1;i<5;i++){
      anchor(i*100,82-i*12)
      anchor(i*100,481)
    }
    seam(471,0,474,198,465,460)
    seam(476,0,479,198,470,460)
    if(side) number(139,60,1.11)
    else crest(ink,183,132,1.03)
    edgeShade(0,0,131,0)
    edgeShade(0,29,0,81)
    folds(224,5)
  }

  centre(cloth.tail)
  rect(trim)
  poly(main, -6,-6,506,-6,506,496,250,381,-6,496)
  poly(ink, -6,-6,506,-6,506,112,250,251,-6,112)
  poly(pale, -6,126,250,268,506,126,506,194,250,331,-6,194)
  poly(signal, -6,210,250,346,506,210,506,224,250,361,-6,224)
  crest(pale,250,158,1.3)
  for(let i=0;i<=7;i++) seam(i*500/7,0,i*500/7,500)
  for(let i=1;i<=7;i++) {
    const x=i*500/7
    const rib=c.createLinearGradient(x-500/7,0,x,0)
    for(const [pos,a] of [[0,'3e'],[.12,'22'],[.4,'00'],[.64,'00'],[.88,'22'],[1,'3e']]){
      rib.addColorStop(pos,'#0b0815'+a)
    }
    rect(rib,x-500/7,0,500/7,500)
    if(i<7)anchor(x,470)
  }
  seam(0,194,250,330,500,194)
  piping(15,0,491,500,491)
  edgeShade(27,0,138,0)
  edgeShade(473,0,362,0)
  edgeShade(0,41,0,122)
  folds(345,7)

  centre(cloth.sleeve)
  rect(ink)
  poly(main,-6,-6,506,-6,506,279,-6,351)
  poly(pale,-6,235,506,157,506,219,-6,296)
  poly(signal,-6,311,506,235,506,249,-6,325)
  rect(trim,-6,50,512,8)
  seam(0,57,500,57)
  edgeShade(0,14,0,78)
  rect(charcoal,0,405,500,37)
  rect(main,0,442,500,14)
  for(const x of [114,365]) {
    piping(18,x,0,x,500)
    stroke(c,'#939495',5,[x,0,x,407],[2,2])
    // Bound intake with a bias-cut lip and mesh over the mouth.
    const hood=[x-24,88,x-13,79,x+13,79,x+24,88,x+24,152,x+13,168,x-13,168,x-24,152]
    poly(ink,...hood)
    seam(...hood,x-24,88)
    rect('#111522',x-18,89,36,64)
    for(let y=92;y<153;y+=8){
      stroke(c,'#525967',3,[x-16,y,x+16,y-1])
      stroke(c,'#050a12',3,[x-16,y+3,x+16,y+2])
    }
    rect(signal,x-8,155,16,7)
    stroke(c,'#dee0cf',2,[x-19,94,x-11,86,x+11,86,x+19,94])
    stroke(b,'#434343',18,[x,96,x,145])
    stroke(b,'#e7e7e7',4,[x-22,90,x-12,81,x+12,81,x+22,90])
  }
  for(let i=0;i<16;i++){
    const x=122+i*16,y=86+Math.sin(i*.73)*8
    stroke(c,'#4d101918',1.7,[x,58,x+i%3-2,y,x+1,y+7])
  }
  seam(0,296,500,219)
  seam(0,400,500,400)
  seam(0,234,500,157)
  seam(0,302,500,225)
  seam(178,53,191,143,185,350,179,406)
  seam(322,53,309,143,315,350,321,406)
  for(const x of [73,173,263,359,431]){
    joint(57,x,86,10)
    joint(76,x,223,11)
    joint(72,x,386,14)
  }
  folds(314)

  centre(cloth.leg)
  rect(ink)
  poly(trim,140,-6,360,-6,385,251,330,435,170,435,115,251)
  poly(main,144,61,356,61,356,209,319,396,181,396,144,209)
  poly(pale,144,210,250,270,356,210,356,248,250,309,144,248)
  rect(signal,210,403,80,19)
  for(const x of [101,390]) {
    piping(22,x,0,x,500)
    stroke(c,'#98968b',5,[x,7,x,449],[2,2])
  }
  seam(169,0,169,219,202,408)
  seam(330,0,330,219,297,408)
  seam(0,433,500,433)
  seam(0,440,500,440)
  seam(150,74,250,88,350,74)
  seam(155,82,250,96,345,82)
  for(const x of [73,212,278,404]){
    joint(76,x,92,11)
    joint(72,x,211,14)
    joint(72,x,408,12)
  }
  folds(516)

  centre(cloth.torso)
  rect(ink)
  rect(main,-6,0,512,159)
  rect(charcoal,10,166,480,191)
  rect('#111521',0,342,500,37)
  for(let i=0;i<=500;i+=100) seam(i,0,i,500)
  seam(0,348,500,348)
  for(const a of [0,1]) {
    c.save()
    b.save()
    for(const ctx of [c,b]) {
      ctx.translate(500*a,0)
      ctx.scale(1-2*a,1)
    }
    poly('#454d58',-3,151,67,147,73,217,62,314,100,404,78,475,-4,476)
    poly(trim,73,305,105,226,180,187,179,410,134,431,101,395)
    poly(main,73,307,93,253,130,227,103,304,134,382,102,376)
    poly(pale,93,317,145,321,152,343,100,333)
    piping(12,54,52,44,234,47,300,79,403,77,484)
    stroke(c,'#888888',4,[54,52,44,234,47,300,79,403,77,484],[2,2])
    seam(53,222,59,285,85,371)
    seam(76,299,107,378,133,392)
    seam(0,366,53,353)
    seam(0,375,56,364)
    for(let j=0;j<10;j++)pinch(43,199+15*j,-38,29*rng()-12,7)
    for(let j=0;j<9;j++)pinch(71,354+9*j,-54,33*rng()-21,10)
    joint(51,87,167,12)
    rect(ink,-2,0,7,474)
    rect('#8f8981',0,69,1.5,355)
    rect('#686762',17,237,17,4)
    rect(signal,17,237,5,4)
    b.restore()
    c.restore()
  }
  folds(476)

  centre(cloth.pack)
  rect(ink)
  poly(charcoal,104,42,396,42,338,425,162,425)
  poly('#252e40',112,77,388,77,250,271)
  poly(trim,131,98,369,98,309,263,191,263)
  poly(main,139,102,361,102,315,227,185,227)
  rect(pale,214,68,72,13)
  // The broad face occupies a narrow strip in the rolled pack pattern.
  c.save()
  c.translate(250,156)
  c.scale(.65,1.1)
  crest(pale,0,0)
  c.restore()
  number(217,305,.68)
  for(const x of [121,379]) {
    const side=Math.sign(250-x)
    piping(35,x,0,x,213,x+side*34,331,x+side*18,500)
    seam(x+side*9,0,x+side*9,207,x+side*43,331,x+side*27,500)
  }
  seam(136,188,250,273,364,188)
  seam(141,177,250,263,359,177)
  seam(152,289,348,289)
  seam(180,401,250,421,320,401)
  seam(0,406,500,406)
  rect(main,0,428,500,15)
  for(let i=0;i<88;i++) rect('#080c1920',0,i*5,500,2)
  joint(64,179,212,9)
  joint(64,316,212,9)
  joint(79,267,402,6)
  folds(222)

  centre(cloth.web)
  rect('#2d3440')
  for(let i=0;i<500;i+=6) rect('#98948a58',0,i,500,1.4)
  for(let i=0;i<500;i+=18) rect('#070d1837',i,0,3,500)
  edgeShade(0,0,99,0)
  edgeShade(500,0,401,0)
  for(const x of [36,75,425,464]) seam(x,0,x,500)

  centre(cloth.shell)
  rect(pale)
  rect(main,0,0,500,133)
  rect(ink,0,129,500,52)
  rect(main,0,173,500,28)
  poly(main,-6,140,137,227,190,506,-6,506)
  poly(main,506,140,363,227,310,506,506,506)
  poly(ink,-6,194,116,245,160,506,-6,506)
  poly(ink,506,194,384,245,340,506,506,506)
  rect(pale,0,192,500,8)
  rect(signal,0,183,500,8)
  crest(pale,250,92,.43)
  crest(ink,250,439,.92)
  rect(ink,0,460,500,46)
  rect(main,0,475,500,7)
  for(const x of [62,438]) crest(pale,x,345,.75)
  // The crown stripe wraps around the rear seam.
  for(const a of [0,1]) {
    c.save()
    c.translate(500*a,0)
    c.scale(1-2*a,1)
    poly(pale,-6,0,63,0,32,85,22,178,0,226,-6,226)
    poly(ink,-6,0,21,0,10,84,7,171,0,190,-6,190)
    poly(main,-6,249,36,216,36,246,0,277,-6,277)
    c.restore()
  }

  centre(cloth.rubber)
  rect('#121824')
  for(let i=0;i<10;i++) {
    const y=12+i*50
    stroke(c,'#323b4a',35,[0,y,250,y+16,500,y])
    stroke(c,'#65707b',4,[0,y+15,250,y+31,500,y+15])
    stroke(c,ink,5,[0,y-10,250,y+6,500,y-10])
  }
  stroke(c,main,34,[0,72,250,93,500,72])
  stroke(c,main,34,[0,391,250,412,500,391])
  rect('#121722',229,0,42,500)
  rect('#171d29',106,191,288,112)
  crest(pale,250,245,1.43)

  centre(cloth.glove)
  rect(ink)
  rect(charcoal,113,15,274,441)
  rect(main,0,89,500,54)
  rect(pale,0,151,500,19)
  const pad=[133,228,178,191,322,191,367,228,339,341,296,371,204,371,161,341,133,228]
  poly('#151c27',...pad)
  seam(...pad)
  seam(163,241,189,207,311,207,337,241)
  poly('#293343',164,257,189,220,311,220,336,257,311,334,189,334)
  crest(pale,250,277,.95)
  for(let i=0;i<13;i++){
    const v=217+i*9
    stroke(c,'#9ea3a94f',1.5,[118,v,144,v+4])
    stroke(c,'#9ea3a94f',1.5,[382,v,356,v+4])
  }
  for(let i=0;i<4;i++) {
    rect('#111822',161+i*50,369,32,75)
    rect(trim,166+i*50,403,20,24)
  }
  seam(0,170,500,170)
  seam(0,79,500,79)
  seam(123,226,168,180,332,180,377,226)
  for(let i=0;i<3;i++) {
    const x=106+i*13
    stroke(c,'#c4c9c2',6,[x,243,x+15,264])
    stroke(c,'#c4c9c2',6,[500-x,243,485-x,264])
  }
  for(let i=0;i<8;i++)rect('#ffffff38',156+i*26,97,14,6)
  folds(69)

  centre(cloth.flat)
  rect('#ffffff')
  if(!lite) {
    centre(cloth.fingers)
    rect('#171d2c')
    poly(charcoal,77,-6,423,-6,402,263,359,385,312,431,188,431,141,385,98,263)
    poly('#2b3441',138,-6,362,-6,340,294,160,294)
    for(let j=0;j<15;j++){
      const y=8+j*20
      stroke(c,'#030d2394',8,[82,y,250,y+37,418,y])
      stroke(c,'#b8c1c540',5,[82,y+5,250,y+42,418,y+5])
      stroke(b,'#4b4b4b',8,[82,y,250,y+37,418,y])
    }
    seam(76,0,96,251,142,383,183,432,317,432,358,383,404,251,424,0)
    for(const x of [106,394]) {
      rect(ink,x-18,220,36,101)
      rect(main,x-12,233,24,62)
    }
    rect('#747d86',173,321,154,9)
    rect('#151f2a',175,331,150,12)
    centre(cloth.boot)
    rect('#2b3444')
    for(let i=0;i<48;i++) rect('#0d131e73',0,i*11,500,3)
    for(const side of [0,1]) {
      c.save()
      b.save()
      for(const ctx of [c,b]){
        ctx.translate(500*side,0)
        ctx.scale(1-2*side,1)
      }
      poly('#111722',-6,-6,254,-6,254,402,206,366,156,183,124,215,49,318,-6,331)
      poly('#1a2230',-6,381,62,355,139,403,188,391,250,346,250,506,-6,506)
      poly('#414957',58,278,146,94,173,231,136,205,73,308)
      poly(trim,79,404,112,343,174,254,185,311,158,374,96,423)
      poly(main,102,372,160,278,167,298,126,377)
      seam(32,308,83,245,126,147,141,156,177,238,201,332,244,376)
      seam(37,318,86,253,128,162,141,170)
      seam(0,384,62,350,142,391,203,365,250,336)
      seam(64,405,166,270,193,321)
      rect('#111620',78,126,29,108)
      for(let i=0;i<4;i++) {
        rect('#0b121c',81,135+25*i,21,19)
        rect('#9aa2a9',85,139+25*i,12,9)
        stroke(c,'#d0ced2',7,[90,146+25*i,0,101+25*i])
      }
      b.restore()
      c.restore()
    }
    rect('#0a1018',0,431,500,25)
    rect('#454954',0,456,500,11)
    centre(cloth.cuff)
    rect('#141b25')
    rect('#323b4a',0,56,500,379)
    for(let i=0;i<500;i+=8) rect('#07102377',i,66,3,370)
    for(let y=100;y<430;y+=300){
      stroke(c,'#0e1423',23,[0,y,500,y])
      stroke(c,'#c0bcb5',9,[0,y,500,y],[7,4])
    }
    rect('#0d1322',167,137,166,228)
    seam(172,161,326,161,326,346,172,346,172,161)
    rect(main,189,199,73,86)
    rect(pale,194,213,65,17)
  }
  for(const cell of [cloth.chute, cloth.under]) {
    centre(cell)
    rect(cell===cloth.chute ? main : pale)
    poly(cell===cloth.chute?pale:main,-6,72,250,268,506,72,506,506,-6,506)
    poly(trim,-6,287,250,420,506,287,506,506,-6,506)
    for(let i=0;i<=14;i++) seam(i*500/14,0,i*500/14,500)
    rect(ink,0,462,500,38)
    rect(signal,0,467,500,9)
    crest(cell===cloth.chute ? ink : pale,250,345,1.54)
    for(const x of [0,464]) rect(ink,x,0,36,500)
    folds(416,14)
  }
  centre(cloth.mouth)
  rect('#301d24')
  for(let i=0;i<14;i++) rect(pale,i*500/14,0,2,500)
  centre(cloth.cap)
  rect(pale)
  rect(main,0,178,500,139)
  for(let i=0;i<=8;i++) seam(i*500/8,0,i*500/8,500)

  const map=new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.flipY=false
  map.anisotropy=4
  const bumpMap=lite ? null : new T.CanvasTexture(bump)
  if(bumpMap){
    bumpMap.flipY=false
    bumpMap.anisotropy=2
  }
  const material = new T.MeshStandardMaterial({
    map, vertexColors:true, side:T.DoubleSide,
    roughness:.564, bumpMap, bumpScale:.61
  })
  const shell = new T.MeshStandardMaterial({
    map, vertexColors:true, side:T.DoubleSide, roughness:.308
  })
  function dispose() {
    material.dispose()
    shell.dispose()
    map.dispose()
    bumpMap?.dispose()
  }
  return {material,shell,main,trim,pale,signal,ink,charcoal,dispose}
}
