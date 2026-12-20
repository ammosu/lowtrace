import { WIDTH, X0, D0, CELL } from './relief.js'
import { lines } from './lines.js'
import { height, lineX, riverX } from './terrain.js'
import { mix, clamp, smooth } from './math.js'
import { localized,named } from './locale.js'

const W=1500,H=860
const colors=['#84edfb','#aaed9d','#fc7855']

// A small oblique atlas made by back-to-front scan conversion of the exact
// relief used for long shadows. X is the cross-valley coordinate, d downhill.
const fx=(d,x)=>W*(.094+.802*d/7320-.000044*x)
const fy=(d,x,h)=>H*(.194+.568*d/7320-.00035*x-.000087*(h-2820+.378*d))

function generate(relief) {
  // Oblique projection exposes a corner past the usual shadow atlas.
  const pad=122,offset=WIDTH*pad
  const data=new Float32Array(relief.length+offset)
  for(let j=0,k=0;j<pad;j++)for(let i=0;i<WIDTH;i++)
    data[k++]=height(X0+i*CELL,D0+(j-pad)*CELL)
  data.set(relief,offset)
  const buffer=document.createElement('canvas')
  buffer.width=W;buffer.height=H
  const c=buffer.getContext('2d')
  const image=c.createImageData(W,H),pixels=image.data
  for(let x=0;x<W;x++) {
    let previous=-1000
    for(let i=WIDTH-2;i>0;i--){
      const e=i*CELL+X0
      const d=(x/W-.094+.000044*e)*7320/.802
      const row=(d-D0)/CELL,j=Math.floor(row)
      const k=offset+i+j*WIDTH
      if(k<5*WIDTH||k>=data.length-WIDTH*5)continue
      const t=row-j
      const h=mix(data[k],data[k+WIDTH],t)
      const py=Math.floor(fy(d,e,h))
      if(py<0){previous=py;continue}
      if(previous>H&&py>H){previous=py;continue}
      const dx=(data[k-1]-data[k+1])*.0275+(data[k-5]-data[k+5])*.007
      const dd=(data[k-WIDTH]-data[k+WIDTH])*.0275+(data[k-5*WIDTH]-data[k+5*WIDTH])*.007
      const slope=Math.sqrt(1+dx*dx+dd*dd)
      const facing=(.63+dx*.48-dd*.91)/slope
      const contour=Math.min(1,Math.abs(h/80-Math.round(h/80))*16)
      const value=clamp(.535+.39*facing,.235,1.05)*(.79+.21*contour)
      const white=smooth(1650,2410,h-128*Math.min(2.6,slope))
      const field=(1-smooth(570,1490,h))*smooth(2.1,1.14,slope)
      const r=mix(mix(92,105,field),207,white)*value
      const g=mix(mix(109,146,field),231,white)*value
      const b=mix(mix(124,118,field),250,white)*value
      for(let y=Math.max(0,Math.min(py,previous));y<=Math.min(H-1,py);y++){
        const p=(y*W+x)*4
        pixels[p]=r;pixels[p+1]=g;pixels[p+2]=b;pixels[p+3]=255
      }
      previous=py
    }
  }
  c.putImageData(image,0,0)
  c.strokeStyle='#9ddddd'
  c.lineWidth=2
  c.beginPath()
  for(let d=4720;d<9300;d+=14){
    const e=riverX(d)
    c.lineTo(fx(d,e),fy(d,e,height(e,d)))
  }
  c.stroke()
  return buffer
}

// Project the recorded flight rather than painting scores onto an ideal
// course. A flown section between turns can be far outside the gate line.
function trail(tape,project,samples) {
  if(!tape||!tape.length)return []
  let reached=-Infinity
  const points=[]
  for(let t=tape.start;t<=tape.end+.21;t+=.22){
    const s=tape.sample(Math.min(t,tape.end))
    const [x,y]=project(s.d,s.x)
    const bin=Math.floor(s.d*.01)
    const active=s.phase==='flight'&&s.t>=3&&s.d>reached&&bin>=0
    const value=active?(samples[bin]||0):0
    points.push({x,y,t:s.t,value,tape})
    reached=Math.max(reached,s.d)
  }
  return points
}

export function createChart(data){
  let base,observer
  function clear(){
    observer?.disconnect()
    observer=null
  }
  function paint(canvas,line,lang,options={}) {
    clear()
    base||=generate(data)
    let w=0,h=0
    const ctx=canvas.getContext('2d')
    function resize(){
      if(w===canvas.clientWidth&&h===canvas.clientHeight)return
      w=canvas.clientWidth;h=canvas.clientHeight
      if(!w||!h)return
      const ratio=clamp(devicePixelRatio*1.45,1.5,2.35)
      canvas.width=Math.round(w*ratio)
      canvas.height=Math.round(h*ratio)
      ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0)
      draw(ctx,w,h)
    }
    resize()
    observer=new ResizeObserver(resize)
    observer.observe(canvas)
    function draw(c,w,h){
      c.drawImage(base,0,0,w,h)
      c.fillStyle='rgba(4,24,44,.27)'
      c.fillRect(0,0,w,h)
      c.lineCap=c.lineJoin='round'
      const unit=clamp(w/830,.72,1.24)
      const tiny=h<180||w<500
      const result=options.samples
      const course=lines[line].features
      const project=(d,x)=>[fx(d,x)*w/W,fy(d,x,height(x,d))*h/H]
      const route=(d,i)=>project(d,lineX(i,d))

      // Keep markers circular and labels at a readable size even when
      // fitting the whole mountain into a very wide or a portrait chart.
      function label(text,x,y,anchor='left',color='white'){
        c.textAlign=anchor
        c.textBaseline='middle'
        c.font='650 '+clamp(14.5*unit,10.5,20)+'px system-ui'
        const width=c.measureText(text).width
        const start=anchor==='center'?width*.5:anchor==='right'?width:0
        x=clamp(x,7+start,w-7-(width-start))
        c.lineWidth=4*unit
        c.strokeStyle='rgba(1,15,26,.84)';c.strokeText(text,x,y)
        c.fillStyle=color;c.fillText(text,x,y)
      }
      for(const i of result?[line]:[(line+1)%3,(line+2)%3,line]){
        const active=i===line
        c.beginPath()
        for(let d=0;d<=7320;d+=15)c.lineTo(...route(d,i))
        c.strokeStyle='rgba(0,21,34,.72)'
        c.lineWidth=unit*(active&&!result?7:4)
        c.stroke()
        c.lineWidth=unit*(active&&!result?3.4:1.8)
        c.strokeStyle=result?'#c0d4df':active?'#ffce46':colors[i]
        if(!active||result)c.setLineDash([6*unit,5*unit])
        c.stroke()
        c.setLineDash([])
      }
      const actual=[]
      if(result){
        const sorted=result.filter(x=>x>0).sort((a,b)=>a-b)
        // Keep the whole gradient usable even if one gap is worth more
        // than the surrounding kilometre of proximity flight.
        const high=sorted[Math.floor(.81*sorted.length)]||1
        for(const tape of [options.first,options.tape]){
          const track=trail(tape,project,result)
          if(!track.length)continue
          actual.push(...track)
          c.beginPath()
          for(const p of track)c.lineTo(p.x,p.y)
          c.lineWidth=10*unit
          c.strokeStyle='rgba(4,18,34,.8)'
          c.stroke()
          let last=track[0]
          for(const p of track){
            const v=clamp(p.value/high)
            c.beginPath();c.moveTo(last.x,last.y);c.lineTo(p.x,p.y)
            c.lineWidth=(v?3.6+4.9*v:2.8)*unit
            const low=clamp(v*1.78),hot=clamp((v-.56)/.44)
            c.strokeStyle=v?'rgb('+Math.round(97+158*low)+' '+Math.round(228-112*hot)+' '+Math.round(255-201*low+15*hot)+')':'#d0e8f2'
            c.stroke()
            last=p
          }
        }
      }
      const points=[]
      for(let j=0;j<course.length;j++){
        const [x,y]=route(course[j].d,line)
        points.push({x,y})
        const active=j===options.feature
        const mark=options.end?.score.marks.find(m=>m.index===j)
        const ink=result?(mark?(mark.hit?'#bbffe9':'#ff866a'):'#8ba3b5'):'#ffcc45'
        const big=!tiny||active
        c.fillStyle=active?ink:'#07223b'
        c.strokeStyle=active?'white':ink
        c.lineWidth=active?2.4:1.5
        c.beginPath();c.arc(x,y,unit*(active?14.7:big?10.6:5.9),0,Math.PI*2);c.fill();c.stroke()
        c.textAlign='center';c.textBaseline='middle'
        c.fillStyle=active?'#071d38':result?ink:'white'
        if(big){
          c.font='bold '+(unit*(active?14:12.2))+'px system-ui'
          c.fillText(result&&mark&&!mark.hit?'×':String(j+1),x,y+.2)
        }else if(mark){
          c.beginPath();c.arc(x,y,1.8,0,Math.PI*2);c.fill()
        }
      }
      const [startX,startY]=route(0,line),[endX,endY]=route(7320,line)
      const current=course[options.feature]
      if(!result){
        for(const [x,y,idx] of [[startX,startY,-1],[endX,endY,course.length]]){
          const active=idx===options.feature
          c.beginPath();c.arc(x,y,(active?8:5.6)*unit,0,Math.PI*2)
          c.fillStyle=active?'#ffcc45':'#082439';c.fill()
          c.strokeStyle=active?'white':'#ffcc45';c.lineWidth=1.8;c.stroke()
          points.push({x,y,index:idx})
        }
      }
      if(!tiny||(!result&&h>280)){
        if(!current||options.feature>1)label(localized(lang,['Velune summit','維倫峰頂']),startX-16*unit,Math.max(result?15:41,startY-24*unit))
        if(!current||options.feature<course.length-2)label(localized(lang,['Landing field','降落草地']),endX+16*unit,Math.min(h-(result?14:45),endY+21*unit),'right')
      }
      if(current){
        const {x,y}=points[options.feature]
        const offset=y<67&&h>=280?31*unit:-30*unit
        label(named(lang,current),x,y+offset,'center','#ffe190')
      }
      if(options.end) {
        const {x,d,phase}=options.end
        c.beginPath();c.arc(...project(d,x),7*unit,0,2*Math.PI)
        c.fillStyle=phase==='landed'?'#60dcb6':'#ff6342';c.fill();c.lineWidth=2.5;c.strokeStyle='#fff';c.stroke()
      }
      const replay=!!options.jump&&actual.length>1
      canvas.style.cursor=replay?'pointer':options.select?'crosshair':'default'
      if(replay||options.select)canvas.onclick=event=>{
        const bounds=canvas.getBoundingClientRect()
        const x=event.clientX-bounds.left,y=event.clientY-bounds.top
        let best=Infinity,index=-1
        const targets=replay?actual:points
        targets.forEach((p,i)=>{
          const distance=Math.hypot(p.x-x,p.y-y)
          if(distance<best){best=distance;index=i}
        })
        if(replay)options.jump(actual[index].t,actual[index].tape)
        else if(index!==-1&&best<Math.max(35,w*.11))options.select(points[index].index??index)
      }
    }
  }
  return {paint,clear}
}
