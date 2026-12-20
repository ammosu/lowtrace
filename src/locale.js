export const text=(lang,en,zh)=>lang==='zh'?zh:en
export const named=(lang,v)=>lang==='zh'?v.zh:v.name

export const ZONES=[
  ['Snow dome','雪穹'],['Icefall','冰瀑'],['Black couloir','黑岩溝'],['Moraine','冰磧坡'],
  ['Larch forest','落葉松林'],['Stream gorge','溪谷'],['Hay meadows','牧草地']
]
export const MODES={
  score:['Score attack','高分挑戰'],time:['Time trial','計時賽'],cup:['Velune Open','維倫公開賽'],
  free:['Free flight','自由飛行'],school:['Flight school','飛行學校']
}
export const OBJECTIVE={
  score:['Stay low, link features and land within 160 m.','貼地飛行、連過地標，並降落在目標 160 公尺內。'],
  time:['Race your ghost to the pull line. Each missed feature adds 8 s. Land within 160 m.','與自己的紀錄競速。每漏一處地標加 8 秒，請降落在目標 160 公尺內。'],
  cup:['Beat five pilots. Land within 160 m to place.','與五位飛行員比高分，降落在目標 160 公尺內才列入排名。'],
  free:['Explore anywhere. Start or retry at any feature.','自由探索，從任一地標起飛或重試。']
}
export const DIFFICULTY=[['Open','入門'],['Technical','進階'],['Severe','高手']]
export const CHARACTER=[
  ['Wide glacier turns and long meadow skims.','越過冰川的大彎，再貼著草坡滑翔。'],
  ['Follow the meltwater beneath a rope bridge.','沿著冰川融水飛進峽谷，穿過繩橋下方。'],
  ['Thread twin arches and the narrowest slots.','接連鑽過冰拱與岩洞，穿越最窄的岩縫。']
]
export const LIGHTS=[
  ['Clear','晴空'],['Dawn','破曉'],['Storm','風暴'],['Autumn dusk','秋日黃昏'],['Winter','冬雪']
]
export const SUITS=[['Siro','熾羽'],['Tidemist','潮霧'],['Ambertip','琥珀翼']]
export const SUIT_INFO=[
  ['Balanced handling','均衡操控'],['More lift, gentler turns','升力較強，轉彎平穩'],['Faster roll, smaller wing','翼面較小，側滾靈敏']
]
export const CAMERA={
  chase:['Chase','跟隨'],helmet:['Helmet','頭盔'],belly:['Belly','腹部'],pole:['Reverse pole','前置回望'],
  drone:['Drone','空拍'],ground:['Ground','地面'],tele:['Long lens','長焦'],auto:['Director','自動運鏡']
}
export const MEDAL=[['Unranked','未得牌'],['Bronze','銅牌'],['Silver','銀牌'],['Gold','金牌']]
export const ASSISTS=[['Manual','手動'],['Assisted','輔助'],['Coach · ×3 max','教練 · 最高 3 倍']]
export const QUALITY=[['Light','省電'],['Balanced','均衡'],['High','精緻']]
export function timeString(t){
  const cs=Math.round(t*100)
  return Math.floor(cs/6000)+':'+(cs%6000/100).toFixed(2).padStart(5,'0')
}
export const number=n=>Math.round(n).toLocaleString('en-US')
export const localized=(lang,pair)=>pair[lang==='zh'?1:0]
export const causes={
  slope:['Too steep to land','坡面過陡'],low:['Too low to open','開傘高度不足'],ground:['Ground contact','撞上地面'],
  rock:['Rock strike','撞上岩石'],ice:['Ice strike','撞上冰柱'],tree:['Tree strike','撞上樹木'],
  flag:['Flagpole strike','撞上旗杆'],cable:['Cable strike','撞上纜繩'],plank:['Bridge strike','撞上吊橋'],timber:['Bridge strike','撞上橋柱'],
  plaster:['Chalet strike','撞上小屋'],roof:['Roof strike','撞上屋頂'],water:['Water contact','碰到水面'],
  herd:['Pasture contact','碰到牛群'],bale:['Hay bale strike','撞上乾草捆'],fence:['Fence strike','撞上圍欄'],
  hard:['Hard landing','重落地']
}
