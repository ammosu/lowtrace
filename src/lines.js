import { smooth, mix } from './math.js'
import { lineX,profile,flank } from './terrain.js'

// Gates are natural landmarks. The width is a half width in metres.
function feature(d,name,zh,width,ceiling,kind='line'){
  return {d,name,zh,width,ceiling,kind}
}

export const lines=[
  {name:'White Current',zh:'白浪',features:[
    feature(445,'Silk Dome','絹雪穹頂',75,37),
    feature(1350,'Blue Split','藍冰裂隙',55,31),
    feature(2010,'The Apron','冰川裙襬',65,26),
    feature(2810,'Basalt Reach','玄岩長坡',52,28),
    feature(3960,'Shale Fan','頁岩扇',65,30),
    feature(4770,'Goldleaf','金葉林',46,30),
    feature(5560,'Wind Gap','風口',54,32),
    feature(6430,'Hay Sweep','牧草坡',52,24)
  ]},
  {name:'Briar Run',zh:'荊棘溪',features:[
    feature(525,'Rime Tail','霜尾坡',55,35),
    feature(1220,'Glass Choir','冰柱林',31,30,'gap'),
    feature(2130,'Frost Hook','霜鉤',37,28),
    feature(2885,'Alder Spire','赤楊岩塔',32,25),
    feature(3680,'Flint Gates','燧石門',24,21,'gap'),
    feature(4540,'Lantern Wood','燈籠林',27,26),
    feature(5340,'Cold Thread','寒溪',20,22),
    feature(5640,'Millrace','急流狹谷',13,19,'gap'),
    feature(6170,'Woven Span','織索橋',23,20,'bridge'),
    feature(6460,'Oat Lip','麥田坡緣',34,21)
  ]},
  {name:'Needle Fold',zh:'針峰褶谷',features:[
    feature(590,'East Knuckle','東稜',42,28),
    feature(1260,'Twin Slivers','雙冰刃',19,20,'gap'),
    feature(2030,'Blue Vault','冰穹',14,15,'arch'),
    feature(2730,'The Shears','剪刀峽',12,16,'gap'),
    feature(3040,'Stone Eye','石眼',14,17,'arch'),
    feature(3760,'Ash Saddle','灰岩鞍部',24,22),
    feature(4620,'Timberline','林線',23,18),
    feature(5410,'High Wire','懸索',18,15,'cable'),
    feature(6080,'The Quarry','採石場',13,21,'gap'),
    feature(6440,'Last Cut','末道山隘',19,19)
  ]}
]

export function routeHeight(i,d) {
  const clearance=3.7+15*Math.pow(.5+.5*Math.sin((d-615)*.0075),2)
  return profile(d)+flank(d,i)+clearance
}
export function routePoint(i,d) {
  return {x:lineX(i,d),y:routeHeight(i,d),d}
}
