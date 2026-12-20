// Shared render-host queue client used by the visual checks.
import fs from 'node:fs'
import path from 'node:path'

export async function render(job) {
  const dir=path.join('.work','render')
  fs.mkdirSync(path.join(dir,'req'),{recursive:true})
  fs.mkdirSync(path.join(dir,'res'),{recursive:true})
  const id=`${Date.now()}_${process.pid}.json`
  const file=path.join(dir,'req',id)
  fs.writeFileSync(file+'.tmp',JSON.stringify(job))
  fs.renameSync(file+'.tmp',file)
  const answer=path.join(dir,'res',id)
  const deadline=Date.now()+(Number(job.timeoutMs)||90000)+30000
  while(!fs.existsSync(answer)){
    if(Date.now()>deadline)throw Error('No reply from the render host')
    await new Promise(resolve=>setTimeout(resolve,100))
  }
  const res=JSON.parse(fs.readFileSync(answer,'utf8'))
  fs.unlinkSync(answer)
  for(const item of new Set(res.console||[]))console.log(item)
  if(!res.ok||res.errors?.length||res.failedRequests?.length||res.console?.some(m=>m.startsWith('[error]'))) {
    console.error('Failed render',res.errors,res.failedRequests,res.error,res.steps)
    throw Error('See the browser console above')
  }
  console.log(`${res.shots.length} frames in ${(res.ms/1000).toFixed(2)} s · clean console check`)
  return res
}

export const args=Object.fromEntries(process.argv.slice(2).map(s=>{
  const [key,val='true']=s.replace(/^--/,'').split('=')
  return [key,val]
}))

// The inspection sheet is assembled from our own screenshots on a separate
// local canvas. No third-party assets or shell processes are involved.
export async function sheet(tiles,path,columns=4,w=420,h=236,gutter=0) {
  const width=w*columns,height=(h+gutter)*Math.ceil(tiles.length/columns)
  const html=`<!doctype html><meta charset="utf-8">
    <style>body{margin:0;background:#09111c}</style>
    <canvas width="${width}" height="${height}"></canvas>
    <script>
    const ctx=document.querySelector('canvas').getContext('2d')
    ctx.imageSmoothingQuality='high'
    ctx.font='bold 13px monospace'
    Promise.all(${JSON.stringify(tiles)}.map(async({name,src},i)=>{
      const im=new Image()
      im.src='/'+src
      await im.decode()
      const x=(i%${columns})*${w},y=Math.floor(i/${columns})*${h+gutter}
      ctx.drawImage(im,x+1,y+1+${gutter},${w-2},${h-2})
      ctx.fillStyle='rgba(0,10,20,.78)'
      ctx.fillRect(x+1,y+1,ctx.measureText(name).width+14,21)
      ctx.fillStyle='#fff'
      ctx.fillText(name,x+8,y+16)
    })).then(()=>window.done=true)
    </script>`
  const source='.work/sheet-'+process.pid+'.html'
  fs.writeFileSync(source,html)
  await render({url:'/'+source,size:[width,height],steps:[{waitFor:'window.done'},{shot:path}]})
}

