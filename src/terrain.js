import { smooth, mix, noise, sq, clamp } from './math.js'

export const EXIT = 2910
export const LAND = {x:0,d:7320}
export const BOUNDS = [850,2280,3490,4260,5160,6200,6950]
export const PULL=BOUNDS[BOUNDS.length-1]
export function zoneAt(d) {
  for(let i=0;i<6;i++) if(d<BOUNDS[i]) return i
  return 6
}

// The three lines share the entry dome and the last shoulder. The west ravine
// tightens faster than the central glacier. The east ridge doubles back.
export function lineX(i,d) {
  const f=smooth(20,1560,d)*smooth(6940,4930,d)
  const base=(Math.sin(d*.0033)*74+19*Math.sin(.005*d+.87))*smooth(130,1410,d)*smooth(6940,5900,d)
  if(i===0) return base
  if(i===1) return base-f*(335+43*Math.sin(.005*d))-smooth(4680,5260,d)*smooth(6580,6060,d)*64*Math.sin(.0046*d-.37)
  return base+f*(346+49*Math.cos(.0056*d+.8))+smooth(1890,2560,d)*smooth(4190,3860,d)*56*Math.sin(.0058*d)
}

export function profile(d) {
  return 2728-.365*d + 11*Math.sin(.005*d)-7*Math.sin(.009*d+.1)
}

export function riverX(d) {
  // The last tributary bends around two ribs before cutting the headwall.
  const gorge=smooth(6230,6650,d)*smooth(7098,6975,d)
  return lineX(1,d)-smooth(5960,7090,d)*(321+87*Math.sin(.005*d+2))+
    smooth(7420,9660,d)*240*Math.sin(.0022*d)+
    window(d,4770,5950,330)*(1.31*Math.sin(.026*d)+.68*Math.cos(.081*d))+
    (gorge?gorge*(22*Math.sin((d-6630)*.024)+4.5*Math.cos(.051*d)+1.44*noise(17,d*.041)):0)
}

function window(d,a,b,width) {
  return smooth(a-width,a,d)*smooth(b+width,b,d)
}
export function floorAt(d) {
  return mix(mix(EXIT,profile(d),smooth(1,26,d)),0,smooth(6830,7130,d))
}

export function flank(d,i) {
  const blend=window(d,1700,5230,1250)
  return i===0?0:(i===1?1:-1)*blend*(11*Math.sin(d*.0048)+8*Math.cos(d*.0066))
}

export function clearanceDrop(d,i) {
  // The floor recedes beneath several of the lips. Diving into every hollow
  // will be costly at the next rise.
  const pulse = (centre,radius) => smooth(radius,0,Math.abs(d-centre))
  const slide = i===0?0:i===1?27:-26
  return 20*pulse(827,225) + 29*pulse(1610+slide,280) + (i===1?19:39)*pulse(2370,327)
    + (i===1?20:30)*pulse(3300-slide,249)+25*pulse(4180,232)
    + 19*pulse(5010+slide,250)+(i===1?5:21)*pulse(5850,225)+13*pulse(6680,175)
}

export function waterLevel(d) {
  const fall=floorAt(d)+flank(d,1)-clearanceDrop(d,1)
  // Successive shelves of harder rock, then a plunge over the last lip.
  const drop=(24*smooth(6560,6800,d)+21*smooth(6846,6865,d))*smooth(7037,6884,d)
    +12*smooth(6928,6942,d)*smooth(7032,6945,d)
  return mix(fall-.42-smooth(6010,6930,d)*12,-15-.0027*(d-7130),smooth(6960,7130,d))-drop
}

export function waterWidth(d) {
  const creek=1.76+.51*Math.sin(d*.043)+.31*Math.sin(d*.086-.9)+.24*noise(713,d*.28)+.28*noise(86,d*.093)
  const river=13.6+3.81*Math.sin(d*.017)+1.7*Math.cos(d*.011+.41)+.48*noise(21,d*.086)
  const main=mix(creek,river,smooth(5920,7260,d))*smooth(4640,4830,d)
  if(d<=6100||d>=7120)return main
  const chute=2.45+.49*Math.sin(.109*d)+1.03*noise(15,.047*d)+.41*noise(57,.214*d)
  return mix(main,chute,smooth(6100,6630,d)*smooth(7120,7010,d))
}

function makeSection(d) {
  const paths=[0,1,2].map(i=>lineX(i,d))
  const lift=[0,1,2].map(i=>flank(d,i)-clearanceDrop(d,i))
  return {
    d,paths,lift,h:floorAt(d),
    cut:window(d,1200,6050,900),
    gorge:window(d,2520,3250,735),
    eastSlot:window(d,2540,3150,365)+window(d,5970,6120,170),
    channel:window(d,5210,5850,445), river:d>4640?riverX(d):0,
    ice:window(d,1120,2210,480),scree:window(d,3250,4300,680),
    water:d>4640?waterLevel(d):0,width:d>4640?waterWidth(d):0,meadows:smooth(5990,6930,d),
    cross: .25*Math.sin(d*.00385+.22)+.115*Math.sin(d*.0083-.82),
    shelves: window(d,920,2110,670)+window(d,4230,5690,770),
    spur: Math.sin(d*.00295-1.82),
    arete: window(d,430,1010,390)+window(d,3850,4440,405),
    crest: window(d,340,920,290),
    shoulder: window(d,1080,1970,420),
    apron: Math.sin(.00783*d-.37),
    ramparts:window(d,2130,3490,520)
  }
}

// Profiles can be shared across the many samples of each row in a mesh.
const sections=new Array(24000)
let lastProfile
function section(d) {
  const k=(d+1500)*2
  if((k|0)!==k || k<0 || k>=sections.length){
    if(lastProfile?.d!==d)lastProfile=makeSection(d)
    return lastProfile
  }
  return sections[k] || (sections[k]=makeSection(d))
}

// Sharp ridged multifractal. Domain warping branches the ridgelines. Small
// octaves are stronger near divides, softer at the base of each cirque.
function massif(x,d) {
  let u=x*.000225+1.54, v=d*.000242
  u+=.165*noise(u*1.65+91,v*1.65)
  v+=.178*noise(u*1.51,v*1.53-47)
  let value=0,amp=1
  for(let k=0;k<7;k++){
    const ridge=1-Math.abs(noise(u+2.5,v-2.1))
    value+=amp*ridge*ridge
    const nu=1.62*u+1.27*v+6.3
    v=1.62*v-1.27*u-4.7
    u=nu
    amp*=.455*(.56+.44*ridge)
  }
  return value
}

// The valley opens onto a pair of flanking cirques with split spurs.
// Finer ridges follow the projected run-off rather than the sampling grid.
function headwalls(x,d,n) {
  const east=(x-2670)/2100,south=(d-11270)/2260
  const west=(x+3080)/2010,north=(d-9900)/2680
  const toEast=Math.sqrt(east*east+south*south)
  const toWest=Math.sqrt(west*west+north*north)
  const width=Math.min(toEast,toWest)
  if(width>1.26)return 0
  const high=Math.max(0,1-width+.13*n)
  const chisel=noise(x*.0021+d*.00066,d*.0027)
  const shear=noise((d+.32*x)*.0079+n*.77,x*.0043+chisel*.4)
  const heat=1-Math.abs(shear)
  const rise=Math.max(0,1.17-width+.19*chisel+.062*heat)
  return smooth(1.26,.6,width)*(high*615+rise*(814+112*n)+
    chisel*129+(heat*heat-.43)*136+noise(x*.016,d*.021)*46)
}

// Across the valley, a separate watershed. The skyline is cut by
// passes much wider than the small channels on an individual mountain.
// Each summit is the intersection of three unlike rock faces.
function summit(x,d,shape,drop,grade){
  const side=x+d*.36
  const front=Math.max(side*.75-d*.59,-side*.53-d*.89,d*.74+Math.abs(side)*.21)
  return drop-front*grade+Math.max(0,shape-.41)*(196+.12*front)
}
function divide(x,d,n,chains,base){
  const ax=Math.abs(x)
  const spread=Math.max(smooth(3800,6400,ax),smooth(10900,13440,d))
  if(!spread)return base
  const crest=noise(x*.00023+.27,d*.00028+4.1)
  const ripple=noise(.0036*x-n*.23,.0024*d+.18*crest)
  const warp=314*n+102*ripple+157*crest
  const w=x+warp,j=d+205*chains+132*n
  const fold=1-Math.abs(noise(x*.0013-.24*ripple,d*.0012+.19*n))
  const group=Math.max(
    summit(w+7390,j-9870,fold,2870,1.96),
    summit(w+3460,j-16320,fold,3970,1.47),
    summit(w+2180,j-15810,fold,3360,1.63),
    summit(-w-2580,j-15980,fold,3320,2.2),
    summit(w-3630,j-15240,fold,2530,1.55),
    summit(-w+5690,j-13450,fold,3270,1.74),
    summit(w-7470,j-12900,fold,3680,1.81),
    summit(-w+9030,j-12020,fold,3340,1.61))
  const spur=group+(base-1600)*.37+n*183+ripple*93+(fold*fold-.38)*149
  const distant=base*(.78+.32*crest+.09*chains)+340*chains+86
  return mix(base,Math.max(distant,spur),spread)
}

export function height(x,d) {
  const ax=Math.abs(x)
  const outer=Math.max(ax*.76-160,d-9400,-d-490)
  const n=noise(x*.0013,d*.0012)
  const mountains=smooth(295,1690,outer+n*125)
  let ranges=0
  if(mountains>0) {
    const distant=smooth(2800,9600,Math.hypot(x,d-3980))
    const base=clamp(1610-d*.237,165,1920)
    const chains=noise(x*.00012+.54,d*.00017)
    ranges=mix(base,284+chains*512,distant)+
      massif(x,d)*(1055+420*distant)+182*n+145*chains
    if(d>6290){
      const flute=noise(x*.0028+d*.0012+1.34*n,d*.0029-.00111*x+.71*chains)
      const cut=noise(d*.0079-.0031*x+1.12*flute+.42*n,x*.0058+d*.0014+.42*chains)
      const distantRelief=Math.max(smooth(1560,2430,ax),smooth(9190,10200,d))
      const corrugation=flute*(147-51*distantRelief)+(Math.abs(cut)-.37)*(87-19*distantRelief)
      const edge=Math.max(smooth(1275,1675,ax),smooth(9190,9770,d))
      ranges+=edge*smooth(6290,7310,d)*(headwalls(x,d,n)+corrugation)
    }
    ranges=divide(x,d,n,chains,ranges)
    if(mountains===1)return ranges
  }
  const p=section(d)
  const a=x-p.paths[0],b=x-p.paths[1],c=x-p.paths[2]
  const side=Math.abs(b)<Math.abs(a)?1:Math.abs(c)<Math.abs(a)?2:0
  const delta=side===0?a:side===1?b:c
  const margin=Math.abs(delta)
  const n2=noise(.006*x+29,.005*d)
  const n3=noise(.018*x-.004*d,.013*d)
  const n4=noise(.061*x,.047*d)
  const n5=noise(.24*x,.153*d)
  const rough=(.4+.6*p.scree)
  const relief=86*n+66*n2+31*n3+8*n4+3*n5
  const centre=smooth(0,85,margin)
  const edge=smooth(10,313,margin)
  const deep=smooth(42,580,margin)
  let y=p.h
  if(d<150&&d>-290){
    // A snow cornice above two broken rock bands. Broad gullies split
    // into smaller chutes at the shale belt between the two scarps.
    const broken=smooth(3.5,27,ax)
    const rib=noise(x*.035+n3*.16,10+.011*d)
    const gullies=noise(x*.0084-.0031*d,28+.0017*d)
    const lip=broken*(18*n2+18*gullies+13*rib+3*n3+2*n4+.7*n5)
    const split=broken*(7+9*n3+5*n4+1.6*n5)
    const fall=d-lip
    const wall=.41*smooth(.94,15+split*.31,fall)+.59*smooth(11+split,32+split*1.15,fall)
    const mantle=mix(smooth(.94,25,fall),wall,smooth(.9,7.5,ax))
    const shelf=window(d,-82,32,113)*smooth(4,93,ax)
    const relief=26*n2+17*n3+2.7*n4+30*gullies+16*rib
    const runnels=window(d,19,47,53)*smooth(2,23,ax)
    y=mix(EXIT,profile(d),mantle)+shelf*(relief-7.6)
      +runnels*(8*n4+3*n5-23*Math.abs(rib))
  }
  // Smoothly blend the two offset floors into the common dome and apron.
  const wx=smooth(30,-30,Math.abs(b)-Math.abs(a))
  const ex=smooth(30,-30,Math.abs(c)-Math.abs(a))
  y+=mix(mix(p.lift[0],p.lift[1],wx),p.lift[2],ex)*(1-smooth(56,150,margin))
  const signed=mix(mix(a,b,wx),c,ex)
  const cross=signed*p.cross*smooth(12,46,margin)*smooth(138,65,margin)
  const flankSign=smooth(-38,38,signed)*2-1
  const asymmetry=(.25+.52*p.shelves)*p.spur*flankSign*smooth(139,62,margin)
  const block=98+71*n2+24*n3+11*n4
  y+=p.cut*(edge*(block+p.gorge*(256+147*n2))*(1+asymmetry)+
    deep*(127+relief)+centre*(relief*.21+rough*n5)+cross)
  const shared=smooth(0,31,Math.min(b,-c))*smooth(1050,505,d)
  y-=p.arete*smooth(14,156,margin)*(83+37*n3)*(1-.82*shared)
  // A wind lip trails the summit. Stacked scallops fret its leeward edge.
  if(p.crest>0){
    const lee=smooth(-18,30,signed+9*n3)
    const roll=smooth(3.9+2*n4,52+28*n3+17*lee,margin)
    const cut=smooth(11+5*n4+3*n3,54+16*n3+9*n4,margin)
    const chip=roll*(13+9*n3+3.2*n4)+cut*lee*(32+22*n2+5*n4+2*n5)
    const cap=smooth(4,41,margin)*(8*p.apron+9*n2+5*n3+1.4*n4)
    y-=p.crest*mix(chip,cap,shared)
    y+=p.crest*(.25*n3+.11*n4+.06*n5)
  }
  // Pass a side ridge, open a view over its shoulder, then re-enter rock.
  const west=smooth(13,130,-a)*smooth(270,145,-a)
  const east=smooth(18,119,a)*smooth(260,160,a)
  y-=smooth(0,49,margin)*p.shelves*(west*(68+29*p.spur)+east*(51-57*p.spur))*(1-shared)
  // Successive tongues of receding ice leave the centre ridge and join
  // the next tongue across a broken transverse shelf.
  if(p.shoulder>0){
    const lateral=smooth(-84,84,a+29*n3)-.5
    const sweep=p.apron*lateral*2
    const swell=13*n3+7*n2+2.1*n4
    const trough=20+47*sweep+25*n2
    y+=p.shoulder*smooth(5,57,margin)*(swell+trough)*smooth(314,121,Math.abs(a))
    y+=p.shoulder*smooth(5,29,margin)*smooth(190,34,margin)*
      (5.6*n3+2.6*n4+.51*n5+3*p.apron*flankSign)
  }
  // Uneven shoulders are independent of the line, including above the exit.
  const falloff=smooth(630,2460,ax)
  y+=falloff*(295+relief*1.45)*(1-p.meadows*.57)
  if(d>5770&&ax>1275){
    const foothills=smooth(1275,1730,ax)*smooth(5770,7390,d)
    y+=foothills*(170+142*n+86*n2+63*n3+12*n4)
  }
  y-=smooth(0,360,-d)*(.42*-d+58)
  y-=smooth(700,100,d)*smooth(6,560,ax)*(329+relief*1.4)
  y+=smooth(0,150,d)*(1-p.meadows)*(.14*n4+.10*n5)*rough
  if(p.gorge+p.eastSlot+p.channel>0) {
    const buttress=smooth(24+7*n3,97+31*n2,Math.abs(a))
    y+=p.gorge*buttress*(1-smooth(116,220,Math.abs(a)))*(89+62*n2+37*n3+14*n4)*(.68+.44*flankSign*p.spur)
    const narrow=smooth(10+2.2*n4,37+14*n3,Math.abs(c))
    y+=p.eastSlot*narrow*(1-smooth(49,83,Math.abs(c)))*(46+13*n3+5*n4)
    y+=p.channel*smooth(6+2*n4,31+6*n3,Math.abs(b))*(1-smooth(45,87,Math.abs(b)))*(28+7*n3+3*n4)
  }
  // Three old transverse valleys cut the divides at different angles.
  // Sunlight can reach the floor even below the surrounding summit walls.
  if(p.ramparts>0&&margin>5){
    const outerRidge=smooth(105,470,margin)
    const line=d-.694*x+49*n2+24*n3+8*n4
    const north=smooth(315,88,Math.abs(line-2520-.123*x))
    const centre=smooth(250,58,Math.abs(line-3120+.02*x))
    const south=smooth(316,116,Math.abs(line-3640+.033*x))
    const valley=Math.max(north,centre,south)
    const erode=smooth(5,36,margin)*p.ramparts
    const crest=Math.max(y-p.h,0)
    const flute=1-Math.abs(noise(x*.035+d*.012,d*.021+n3*.36))
    const detail=(flute*flute-.54)*24+12*n4+5*n5+11*n3
    const notch=erode*(.26*outerRidge+valley*(.96-.248*outerRidge))
    y+=erode*(detail*(1+.6*outerRidge)*(1-.43*valley))-crest*notch
    ranges-=Math.max(0,ranges-p.h)*notch*smooth(1550,850,ax)
  }
  if(p.ice>0) {
    // Tensile cracks run obliquely across the convex parts of the glacier.
    const split=d+.42*x+9*n3+2*n4+18*n2
    const r=split*.028+1.2*n
    const width=Math.max(.72,2.76+1.42*n2+.93*n3+.3*n4)
    const dist=Math.abs(Math.sin(r))/.028
    const fissure=1-smooth(width*.61,width*1.72,dist)
    const strength=smooth(-.72,.13,n2*.71+n3*.5+Math.sin(split*.011))
    const depth=5.5+1.55*n3+2.34*n2+13*smooth(8,48,margin)
    const fractured=window(d,1160,1660,250)
    const slip=x*.836-d*.47+17*n2+6*n3+1.8*n4
    const shift=Math.abs(Math.sin(slip*.066))/.066
    const splitB=1-smooth(.64,3.86+1.7*n3,shift)
    const lip=(1-fissure)*smooth(width*4,width,dist)
    const crest=lip*(.45+5*smooth(4,28,margin))*(1.08+n4+.26*n5)
    y+=p.ice*(strength*(.26*n4+crest-fissure*depth)+smooth(8,85,margin)*(6*n3+2.9*n4))
    y-=fractured*splitB*(3.2+2.51*n3+10*smooth(3,42,margin))*smooth(-.45,.14,n3+.6*n2)
    y+=fractured*smooth(4,37,margin)*(2.9*n4+.88*n5)
  }
  // A wandering meltwater incision opens into a wide valley river.
  if(p.meadows>0){
    const outside=smooth(50,510,ax)
    y+=p.meadows*(outside*(12*n2+34*n+1.5*n3)+.14*n4+.045*n5)
    y+=smooth(7940,10500,d)*(135+relief)
  }
  if(d>4640) {
    const dist=Math.abs(p.river-x)
    const chute=smooth(6480,6800,d)*smooth(7070,6960,d)
    const span=7+2.24*p.width+chute*(37+14*n2+7*n3)
    if(dist<p.width+2*span) {
      const depth=1.12+.154*p.width
      const width=2.25+.42*p.width
      // Exposed bars break the shoreline. The water collision strip extends
      // 33 cm past the nominal bank, so never cut an uncovered trough.
      const toe=smooth(.86,.18,Math.abs(dist-p.width+.17))
      const rock=.39*n5+.45*n4+(toe?toe*(.11+.51*noise(.76*x,.68*d)):0)
      const delta=smooth(7060,7150,d)*smooth(.16,.83,dist/p.width)
      const bar=smooth(-.14,.86,.95*n3+.65*n4+.22*n2)
      const pebble=delta&&dist<p.width+5?delta*smooth(p.width+5,p.width,dist)*noise(.59*x,.49*d):0
      const bars=(.15+.59*n5+.61*n4+.3*n3)*(1+.092*p.width)
        +delta*(p.width*.38*bar+1.22*smooth(.3,.78,n5+.36*n4))+1.36*pebble
      const stones=Math.max(-.085-Math.max(0,dist-p.width-.33),mix(rock,bars*smooth(0,.9,dist),smooth(6100,6480,d)))
      const bank=p.water+depth*(smooth(p.width-width,p.width+width,dist+stones)*2-1)
      const ribs=chute*(11*n2+12*n3+3.7*n4+1.36*n5)
      const ledge=Math.max(y+ribs,p.water+depth+.54*n4+.36*n3)
      const canyon=chute*(9*n3+3*n4+2.4*n5)
      const section=mix(bank,ledge,smooth(p.width+.12*width,p.width+span,dist+canyon*smooth(p.width+1,p.width+16,dist)))
      const cut=smooth(4640,4770,d)*smooth(9860,9330,d)
      y=mix(y,section,cut*(1-smooth(p.width+span,p.width+span*2,dist)))
    }
  }
  return mix(y,ranges,mountains)
}

// Same diagonal and spacing as the innermost ring of the rendered mesh.
export const STEP=.5
export function groundAt(x,d) {
  const i=Math.floor(x/STEP)*STEP,j=Math.floor(d/STEP)*STEP
  const u=(x-i)/STEP,v=(d-j)/STEP
  return u+v<1?
    (1-u-v)*height(i,j)+u*height(i+STEP,j)+v*height(i,j+STEP):
    (u+v-1)*height(i+STEP,j+STEP)+(1-u)*height(i,j+STEP)+(1-v)*height(i+STEP,j)
}
