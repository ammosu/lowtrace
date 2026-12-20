import * as T from 'three'
import { riverX,waterWidth,LAND } from './terrain.js'
import { WIDTH,ROWS,CELL,X0,D0 } from './relief.js'
import { fieldMap } from './farms.js'
import { patterns } from './textures.js'

// One material family spans the bedrock and free-standing forms. Texture
// coordinates are in metres, so a wall, a talus field and an arch line up.
const declarations=`
  varying vec3 vPlace,vRockNormal;
  uniform sampler2D veins;
  uniform sampler2D gravel;
  uniform sampler2D shale;
  uniform sampler2D slopes;
  uniform sampler2D turf;
  uniform sampler2D farmland;
  uniform sampler2D bedrock;
  uniform sampler2D riverPath;
  uniform vec3 sunVector;
  uniform float season;
  uniform float outcrop;

  // Dominant-plane blends keep projecting strata on vertical faces.
  vec4 strata(vec3 p, vec3 w){
    vec4 q=texture2D(veins,p.xz)*w.y;
    q+=texture2D(veins,p.xy)*w.z;
    q+=texture2D(veins,p.zy)*w.x;
    return q;
  }
  // Reuse the same plane weights and oblique basis as the colour layers.
  // The transpose is the chain rule for the slope of the warped texture.
  vec3 cut(vec3 p,vec3 weights) {
    vec3 q=vec3(0.);
    if(weights.y>.001)q.xz+=(texture2D(slopes,p.xz).rg-.50196)*weights.y;
    if(weights.z>.001)q.xy+=(texture2D(slopes,p.xy).rg-.50196)*weights.z;
    if(weights.x>.001)q.zy+=(texture2D(slopes,p.zy).rg-.50196)*weights.x;
    return vec3(q.x-.36*q.y-.17*q.z,.16*q.x+1.57*q.y,q.z+.31*q.y);
  }
  vec3 reliefNormal(vec3 N,float h) {
    vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
    vec3 u=cross(dy,N),v=cross(N,dx);
    float det=dot(dx,u);
    vec3 dg=sign(det)*(dFdx(h)*u+dFdy(h)*v);
    return normalize(abs(det)*N-dg);
  }
  float ramp(float a,float b,float v){
    return clamp((v-a)/(b-a),0.,1.);
  }
`

const albedo=`
  vec3 p=vPlace;
  vec3 N=normalize(vRockNormal);
  // Deposition follows the rounded shoulder of a slab. Light still
  // catches the individual planes of its broken outer shell.
  vec3 face=normalize(cross(dFdx(p),dFdy(p)));
  if(outcrop>.5){
    if(!gl_FrontFacing)N=-N;
    N=normalize(mix(N,face,.31));
  }
  float grade=N.y;
  float altitude=p.y;
  float metres=length(vViewPosition);
  float track=-p.z;
  float winter=step(3.5,season);
  // Warp large rock exposures over an entire watershed. A repeated tile
  // on a high wall otherwise resolves into an obvious grid at long range.
  vec2 ridgeUV=vec2(p.x-.37*p.z,p.z+.31*p.x-.56*p.y);
  vec4 relief=texture2D(veins,ridgeUV*.000092);
  vec4 valleys=texture2D(veins,vec2(ridgeUV.y*.00035+.03*relief.r,ridgeUV.x*.00056+.11*relief.a));
  float remote=smoothstep(790.,2560.,max(abs(p.x),max(track-8160.,-track-240.)));
  vec3 corrugate=remote*((relief.rgb-.5)*149.+(valleys.abr-.5)*42.);
  vec4 region=texture2D(veins,(p.xz+corrugate.xz)*.00124);
  vec3 w=pow(abs(N),vec3(5.));
  w/=max(.0001,w.x+w.y+w.z);
  vec3 oblique=vec3(p.x+p.y*.16,p.y*1.57-p.x*.36+p.z*.31,p.z-p.x*.17)+corrugate;
  vec4 spur=strata(oblique*.0058,w);
  vec4 seam=strata(oblique*.027+spur.r*.032,w);
  vec4 shard=strata(oblique*.17,w);
  vec4 sand=texture2D(gravel,(p.xz+vec2(.43,.76)*p.y)*.74);
  float coarse=(spur.r-.5)*.68+(spur.a-.46)*.57+(seam.r-.5)*.38;
  float mid=(seam.g-.5)*.48+(seam.a-.48)*.59+(shard.a-.48)*.46;
  float grit=shard.g-.5+sand.g*.72-.36;

  // Fractures, pale bedding planes and dark rain-streaked shelves.
  float tilt=oblique.y+spur.r*4.+seam.g*.33;
  vec3 offset=vec3(p.x+p.z*.62,p.y*1.3+p.x*.33+p.z*.51,p.z-p.x*.62);
  offset.y+=region.g*5.1+spur.r*2.1+seam.g*.13;
  vec4 joints=strata(offset*vec3(.0098,.057,.0098)+shard.r*.003,w);
  vec4 slip=strata(offset*vec3(.071,.247,.071)+seam.g*.048,w);
  vec4 stain=texture2D(veins,vec2((p.x*.89-p.z)*.027,(p.y+p.x*.04)*.0019)+spur.g*.012);
  vec4 beds=texture2D(veins,vec2((p.x+p.z*.42)*.0032,tilt*.026)+region.rg*vec2(.35,.58)+spur.gr*vec2(.043,.026));
  float layers=smoothstep(.46,.73,beds.g+slip.r*.17);
  float fault=joints.b*.76+shard.r*.14+slip.g*.16-.15;
  float crack=1.-smoothstep(.017,.118,fault);
  float seamDark=1.-smoothstep(.08,.47,slip.b+.32*slip.g+.27*shard.r);
  float split=mix(.83,1.,smoothstep(.03,.18,seam.b+shard.r*.15-.085));
  float varnish=smoothstep(.36,.84,stain.r*.78+stain.g*.41+(1.-grade)*.12+coarse*.32);
  float slab=(joints.a-.53)*1.13+(beds.r-.5)*.71+(slip.g-.5)*.79+(layers-.55)*.18;
  float mica=smoothstep(.63,.92,beds.r+seam.g*.16);
  vec3 basalt=mix(vec3(.026,.033,.041),vec3(.169,.131,.098),smoothstep(.18,.86,region.r+coarse*.56));
  basalt=mix(basalt,vec3(.124,.138,.153),.37*region.a+.085*layers);
  basalt=mix(basalt,vec3(.33,.303,.262),mica*.179);
  basalt*=max(.17,1.+coarse*.93+mid*.84+grit*.68+slab*1.09);
  basalt*=split*(1.-crack*.46)*(1.-seamDark*.41)*mix(1.,.51,varnish);
  float patina=region.a*.47+region.g*.32+spur.r*.53+coarse*.36;
  vec3 cliff=mix(vec3(.036,.039,.047),vec3(.16,.146,.12),smoothstep(.33,.92,patina));
  basalt=mix(basalt,cliff*max(.31,.87+1.18*mid+.71*coarse),smoothstep(96.,920.,metres)*.9);
  // Small, angular material washed onto the floor below the cliff.
  float gentle=smoothstep(.56,.89,grade+coarse*.11);
  float talus=gentle*(1.-smoothstep(1730.,2110.,altitude));
  vec4 cobble=texture2D(gravel,p.xz*.108+spur.r*.018);
  float rubble=(cobble.r-.5)*.83+(sand.r-.5)*.92+grit*.27;
  vec3 dust=mix(vec3(.055,.049,.048),vec3(.238,.191,.149),region.a);
  dust*=max(.13,.98+rubble*1.89+(seam.r-.5)*.86+mid*1.07+coarse*.43);
  float wash=smoothstep(.4,.82,spur.r*.46+seam.r*.37+region.g*.36+mid*.24);
  // Repeated tongues of coarse stone alternate with finer meltwater
  // channels. Warp the beds on a longer scale than the individual flakes.
  vec3 shaleSlope=vec3(0.);
  float moraine=smoothstep(970.,1210.,altitude)*(1.-smoothstep(1660.,1910.,altitude));
  if(moraine>.001&&metres<860.){
    float fresh=moraine*(1.-smoothstep(305.,860.,metres));
    vec2 fan=vec2(p.x+.069*p.z,p.z-.05*p.x);
    vec4 run=texture2D(veins,fan*vec2(.0121,.0023)+.021*spur.ar+.038*region.gr);
    float vein=smoothstep(.32,.78,.54*run.r+.48*run.a+.22*region.a+mid*.33);
    float silt=smoothstep(.39,.78,run.g*.72+run.r*.34+shard.r*.08+seam.g*.19);
    vec3 loose=mix(vec3(.075,.071,.068),vec3(.29,.204,.142),vein);
    loose=mix(loose,vec3(.193,.171,.142),silt*.66);
    vec2 bed=fan+.79*spur.ba+.18*seam.rg;
    vec4 shaleA=texture2D(shale,bed*vec2(.052,.047));
    vec4 shaleB=texture2D(shale,mat2(.7,.714,-.714,.7)*bed*.146);
    float fanEdge=smoothstep(.41,.66,.58*run.r+.27*seam.a+.24*run.a+mid*.28);
    float plates=(shaleA.r-.504)*mix(.61,1.93,fanEdge)+(shaleB.r-.504)*(.94-.49*fanEdge);
    vec3 deposit=loose*max(vec3(.115),1.015+plates+rubble*.71+.57*mid+.65*coarse+
      (shaleA.g-.5)*vec3(.41,.078,-.159)*fanEdge);
    dust=mix(dust,deposit,.91*fresh);
    vec2 chips=mat2(.7,-.714,.714,.7)*(shaleB.ba-.50196);
    shaleSlope.xz=((shaleA.ba-.50196)*(.93+1.31*fanEdge)+chips*(1.44-.81*fanEdge))*fresh;
    if(outcrop>.5){
      vec3 splinter=basalt*mix(vec3(1.12,1.14,1.13),vec3(1.61,1.4,1.29),vein);
      splinter+=vec3(.046,.041,.032)*(.42+mica+.51*layers+.47*grade)*(1.-.54*crack);
      basalt=mix(basalt,splinter,fresh);
    }
  }
  vec3 stone=mix(basalt,dust,talus*(.63+.37*wash));

  // Irregular snowline. Sheltered ledges keep snow long below the summit.
  float climate=altitude+region.r*222.-114.+coarse*94.;
  float beyond=max(abs(p.x)-1310.,max(-track-320.,track-8900.));
  float snowline=climate-(888.+377.*(region.g-.5))*smoothstep(110.,2840.,beyond);
  float cover=smoothstep(1630.,1990.,snowline);
  float tucked=smoothstep(.31,.77,stain.r+coarse*.38+grit*.18+slab*.12);
  float patches=smoothstep(1520.,1650.,snowline+tucked*181.+spur.r*91.-154.);
  float snow=max(cover,patches)*smoothstep(.618,.749,grade+coarse*.37+mid*.19+grit*.089+slab*.098);
  float fluting=valleys.r*.36+valleys.a*.24+relief.g*.31+region.g*.13-.51;
  float depth=clamp(.65+fluting*1.33,.19,1.11);
  stone=mix(stone,stone*depth*vec3(.78,.88,1.07),remote);
  float settle=smoothstep(.52,.88,grade+.63*fluting+coarse*.19);
  snow=mix(snow,pow(settle,1.15)*max(cover,patches),remote);
  float glacier=smoothstep(635.,996.,track)*(1.-smoothstep(2150.,2460.,track));
  glacier*=1.-smoothstep(655.,955.,abs(p.x));
  vec2 atlas=(vec2(p.x,track)-vec2(${X0}.,${D0}.))/${CELL}.;
  float capHeight=texture2D(bedrock,(atlas+.5)/vec2(${WIDTH}.,${ROWS}.)).r+2728.-.365*track;
  float incision=glacier*smoothstep(.68,4.6,capHeight-altitude+coarse*.78+mid*.61);
  float blue=glacier*smoothstep(1590.,1920.,altitude);
  vec2 wind=vec2(p.x+p.z*.36,p.z-p.x*.36);
  vec4 drifts=texture2D(veins,wind*vec2(.078,.019)+region.a*.073);
  vec4 ripples=texture2D(veins,wind*vec2(.87,.29)+drifts.r*.29);
  // Sastrugi have a short steep windward edge and a long soft tail.
  vec2 dune=wind*vec2(.033,.010)+drifts.r*.017;
  vec4 ribbons=texture2D(veins,dune+vec2(.184,.973));
  float windPhase=2.2*wind.x-.48*wind.y+ribbons.r*17.+drifts.g*1.21;
  float lip=sin(windPhase);
  float mantle=smoothstep(.17,.74,ribbons.r*.72+ribbons.g*.36);
  float scour=pow(max(0.,lip),5.)*mantle;
  float powder=(drifts.r-.5)*.28+(drifts.a-.46)*.146+(ripples.g-.5)*.19-scour*.212;
  float fracture=1.-smoothstep(.016,.145,spur.b*.89+seam.b*.17);
  vec3 cornice=vec3(.795,.871,.951)*max(.48,.957+powder+grit*.105+(region.g-.5)*.14);
  float grain=(p.y*.068+dot(p.xz,vec2(-.010,.018)))+spur.r*.184+seam.g*.039;
  vec4 sediment=texture2D(veins,vec2((p.x-p.z)*.0081,grain));
  float fold=(sediment.g-.5)*.31+(sediment.r-.5)*.57;
  float cloudiness=ramp(.13,.86,.73*seam.r+spur.r*.24+coarse*.69+fold*.7);
  vec3 glacial=mix(vec3(.079,.17,.241),vec3(.533,.686,.764),cloudiness);
  glacial*=.76+shard.r*.31+seam.g*.16+mid*.23+fold*.33;
  // Light transmitted through a fractured face is blue at depth. Keep
  // a narrow frosty rim even when the interior falls into deep shade.
  vec3 deepIce=vec3(.008,.066,.127)*(.53+.51*seam.r+fold*.34);
  glacial=mix(glacial,deepIce,incision*.88);
  float bareIce=blue*clamp(.05+.71*fracture+(1.-gentle)*.81+coarse*.33,0.,1.);
  bareIce=max(bareIce,incision);
  float mantleHeight=2740.-.365*track;
  float lineExtent=1.-smoothstep(41.,131.,altitude-mantleHeight);
  bareIce*=max(incision,lineExtent*(1.-.54*smoothstep(.38,.66,region.a+coarse)));

  // Pasture greens, late-season gold and the darker understory.
  float meadow=1.-smoothstep(205.,984.,altitude);
  float pasture=(1.-smoothstep(987.,1331.,climate))*gentle;
  vec3 gold=mix(vec3(.162,.143,.041),vec3(.355,.329,.076),region.r);
  vec3 green=mix(vec3(.036,.08,.026),vec3(.168,.265,.064),meadow);
  float field=smoothstep(.34,.86,region.g*.36+spur.r*.47+region.a*.4+mid*.17);
  vec3 grass=mix(green,gold,field*.79);
  grass*=max(.33,1.+coarse*.58+mid*.35+grit*.18+(sand.r-.42)*.68);
  vec2 mapUV=(vec2(p.x,track)+vec2(1536.,-6250.))/3072.;
  vec2 fieldBorder=min(mapUV,1.-mapUV);
  vec4 plot=texture2D(farmland,mapUV);
  float farm=smoothstep(.0,.07,min(fieldBorder.x,fieldBorder.y))*smoothstep(6260.,7020.,track);
  vec3 crop=mix(vec3(.046,.124,.025),vec3(.397,.298,.092),plot.r);
  grass=mix(grass,crop*(.93+grit*.14+(region.g-.5)*.35),farm*plot.b*.77);
  // Canopies blend into a broken dark band beyond the last visible
  // branches. Leave grassy openings on the low benches below it.
  float fringe=max(smoothstep(910.,1520.,abs(p.x)),smoothstep(8270.,9110.,track));
  float foot=max(smoothstep(640.,1190.,abs(p.x)),smoothstep(8670.,9700.,track));
  // Distant tree stands follow the folds, leaving exposed avalanche
  // paths, pastures and shelves of open bedrock between their spurs.
  vec4 woods=texture2D(veins,p.xz*.00083+relief.ra*.14+spur.gr*.009);
  vec4 crowns=texture2D(veins,vec2(p.x+.293*p.z,p.z-.293*p.x+.48*p.y)*.0083+spur.rr*.035);
  float density=region.g*.28+spur.r*.26+woods.r*.68+mid*.19+coarse*.24+crowns.a*.29;
  float grove=smoothstep(.559,.742,density);
  float firline=altitude-139.*(valleys.r-.48)-345.*(woods.g-.47)-143.*(spur.r-.51);
  float timber=fringe*grove*(1.-smoothstep(908.,1391.,firline))*smoothstep(23.,177.,altitude+62.*foot);
  timber*=smoothstep(.38,.73,grade+coarse*.082+woods.r*.15);
  float needles=(crowns.a-.44)*2.9+(crowns.b-.5)*.61+mid*.87+coarse*.6;
  float late=smoothstep(.59,.82,woods.r*.33+region.g*.27+spur.r*.45+crowns.g*.22);
  vec3 stand=mix(vec3(.011,.026,.019),vec3(.094,.072,.016),late);
  stand*=max(.12,.76+needles);
  grass=mix(grass,stand,timber);
  // The wind gathers blades into small swathes. Litter and older cuts
  // below the upright layer are denser near the foot of the slope.
  float underfoot=pasture*(1.-smoothstep(21.,91.,metres))*(1.-winter)*(1.-step(.5,outcrop));
  vec3 tuftNormal=vec3(0.);
  if(underfoot>.001){
    vec2 tufts=p.xz+vec2(.74,.56)*spur.ra+vec2(-.19,.21)*seam.rr;
    vec4 thatch=texture2D(turf,tufts*.306);
    vec4 stems=texture2D(turf,mat2(.63,.77,-.77,.63)*tufts*.571);
    float wild=1.-.24*farm*plot.b;
    float streak=(thatch.r-.426)*1.88+(stems.r-.421)*.67;
    float straw=(thatch.g-.382)*.61+(stems.g-.386)*.35;
    float moss=(shard.r-.48)*.58+(cobble.r-.42)*.69+mid*.42;
    vec3 heath=grass*max(vec3(.23),1.+(streak+moss)*wild+straw*vec3(.55,.3,-.06));
    grass=mix(grass,heath,underfoot);
    vec2 blade=thatch.ba-.5+mat2(.63,-.77,.77,.63)*(stems.ba-.5)*.61;
    tuftNormal=underfoot*vec3(blade.x,0.,blade.y)*wild*1.47;
  }
  vec3 ground=mix(stone,grass,pasture);
  vec3 gravelLane=mix(vec3(.183,.16,.119),vec3(.45,.37,.266),plot.g)*(.96+mid*.27+grit*.22);
  ground=mix(ground,gravelLane,smoothstep(.14,.76,plot.g)*farm);
  float tire=abs(abs(plot.a-.6)-.092)+grit*.012;
  float rut=(1.-smoothstep(.005,.019,tire))*smoothstep(.33,.49,plot.g);
  ground*=1.-rut*clamp(.257+mid*.78,.13,.36)*(1.-smoothstep(35.,81.,metres));
  vec2 river=texture2D(riverPath,vec2((track-4640.+.625)/5120.,.5)).rg;
  float bankDistance=abs(p.x-river.x)-river.y;
  float shore=smoothstep(4640.,4740.,track)*(1.-smoothstep(9140.,9690.,track))*
    (1.-smoothstep(.7,2.43+river.y*.21,bankDistance+coarse*1.66+mid*.33));
  vec3 bankDust=dust*mix(.38,.96,smoothstep(.25,1.55,bankDistance));
  ground=mix(ground,bankDust,shore);
  snow=max(snow,winter*smoothstep(.41,.88,grade+coarse*.36));
  if(outcrop>.5){
    float apron=smoothstep(-.16,.13,grade+coarse*.32+fold*.1);
    snow=step(1.5,outcrop)*max(apron*.17,smoothstep(.37,.84,grade+coarse*.38+mid*.17));
    snow=max(snow,max(cover,winter)*smoothstep(.715,.951,grade+mid*.43+coarse*.52+grit*.14));
    ground=basalt;
    bareIce=step(1.5,outcrop)*(1.-snow*.94);
  }
  // Frost survives on narrow seams and hollows in the shaded exit wall.
  if(track<139.&&altitude>2540.){
    float cold=(1.-smoothstep(39.,139.,track))*smoothstep(2540.,2710.,altitude);
    float streaks=stain.g*.36+beds.r*.37+slip.g*.15-tucked*.11+mid*.28;
    float pocket=smoothstep(.51,.76,grade*.51+streaks+coarse*.24);
    snow=max(snow,cold*pocket);
    bareIce*=1.-.65*cold*pocket;
    if(outcrop>1.5)bareIce*=.77;
  }
  diffuseColor.rgb=mix(mix(ground,cornice,snow),glacial,bareIce);
  if(winter>.5) {
    float packed=.3*smoothstep(.14,.65,plot.g)+.21*rut*(1.-smoothstep(40.,115.,metres));
    diffuseColor.rgb*=1.-snow*farm*packed;
  }
  // Imprints leading to the edge, scuffed by the final two steps.
  float packedSnow=0.;
  if(track<.49&&track>-13.&&abs(p.x)<3.&&outcrop<.5){
    float stride=.468;
    float path=p.z+.051*sin(p.z*2.5)-.23;
    float stepNo=floor(path/stride+.5);
    float side=mod(stepNo,2.)*2.-1.;
    float centre=.107*side-.13*sin(stepNo*.56)+.041*sin(1.17*stepNo)+.005*stepNo*stepNo;
    vec2 q=vec2(p.x-centre,path-stepNo*stride)+vec2(sand.gb-.5)*.012;
    q.x+=side*.107*q.y;
    float heel=smoothstep(.02,.067,q.y);
    float waist=1.-smoothstep(.0,.063,abs(q.y-.024));
    float edge=length(vec2(q.x/max(.2,1.-heel*.17-waist*.19),max(abs(q.y)-.091,0.)));
    float press=1.-smoothstep(.046,.102,edge);
    float rim=smoothstep(.079,.11,edge)*(1.-smoothstep(.114,.155,edge));
    float lug=smoothstep(.17,.74,sin(192.*q.y+39.*abs(q.x)))*step(.013,abs(q.x));
    packedSnow=press*(.854+.146*lug)-.27*rim;
    float wash=smoothstep(-.55,.29,stepNo)*(1.-smoothstep(16.,27.,stepNo));
    packedSnow*=wash;
    diffuseColor.rgb*=1.-packedSnow*vec3(.52,.46,.39);
    diffuseColor.rgb+=rim*wash*vec3(.13,.11,.09);
  }
  // Fluorescent fabric and mown stripes lie on the actual landing surface.
  vec2 landing=p.xz-vec2(${LAND.x}.,-${LAND.d}.);
  float radius=length(landing);
  if(radius<22.){
    float aa=clamp(fwidth(radius)*.64,.018,1.7);
    float edge=radius+(sand.r-.45)*.045+(shard.r-.5)*.074;
    float stripe=1.-smoothstep(1.11-aa,1.11+aa,abs(edge-11.8));
    float chalk=1.-smoothstep(.135-aa,.135+aa,abs(edge-10.1));
    float inset=1.-smoothstep(.42-aa,.42+aa,abs(edge-4.3));
    float dotMark=1.-smoothstep(1.06-aa,1.06+aa,edge);
    float dry=step(7.5,mod(edge,15.));
    float segment=fract(atan(landing.x,landing.y)*1.909859+.5);
    float clip=1.-smoothstep(.06,.14,abs(segment-.5));
    vec3 cloth=mix(vec3(.98,.112,.018),vec3(.95,.93,.87),.92*clip);
    float seed=grit*.14+.26*(sand.r-.5)+.17*(cobble.r-.5);
    float dye=clamp(stripe+dotMark+chalk+inset,0.,1.);
    vec3 mark=mix(cloth,mix(vec3(.99,.924,.806),vec3(.057,.104,.168),winter),max(chalk,inset));
    mark=mix(mark,vec3(.98,.156,.016),dotMark);
    mark*=max(.37,.86+seed);
    diffuseColor.rgb*=mix(1.,.78+dry*.12,1.-smoothstep(14.,17.,radius));
    diffuseColor.rgb=mix(diffuseColor.rgb,mark,dye);
    totalEmissiveRadiance+=mark*dye*.17;
  }
  float frost=max(snow,bareIce);
  vec3 eye=normalize(cameraPosition-p);
  vec2 crystal=wind*9.3;
  vec4 flake=texelFetch(gravel,ivec2(mod(floor(crystal),512.)),0);
  vec2 seed=fract(crystal)-.5-(flake.gb-.5)*.63;
  float lens=1.-smoothstep(.011,.16,dot(seed,seed));
  float spec=smoothstep(.992,1.011,flake.a+dot(eye,N)*.031);
  float speck=spec*lens*(1.-smoothstep(9.,30.,metres));
  float glint=speck*max(0.,dot(sunVector,N))*snow;
  float transmittance=pow(max(0.,dot(-eye,sunVector)),2.);
  // A second system of fractures sits just under the skin. A short
  // refracted ray shifts it against the surface cracks in close passes.
  float iceFront=bareIce*(1.-smoothstep(53.,319.,metres));
  float under=0.;
  if(iceFront>.005){
    vec3 into=refract(-eye,N,.766);
    vec3 core=p+(.41+.58*seam.r)*into;
    vec3 slabUV=vec3(core.x+.21*core.z,.71*core.y-.23*core.x+.056*core.z,core.z-.41*core.x);
    slabUV+=.215*spur.grb+.109*seam.rba+.041*shard.brg;
    vec4 matter=strata(slabUV*vec3(.014,.009,.013),w);
    float strand=1.-smoothstep(.019,.112,matter.b+mid*.19);
    float ghost=1.-smoothstep(.12,.44,matter.b+slip.b*.18+coarse*.09);
    float hollow=1.-smoothstep(.04,.31,slip.b+.29*shard.r);
    float pale=clamp(fracture*seam.a*.91+.48*strand+.31*ghost,0.,1.);
    float steam=smoothstep(.39,.82,layers*.19+matter.r*.43+seam.a*.57);
    under=pale*steam*(1.-.77*incision);
    vec3 shell=mix(vec3(.28,.405,.58),vec3(.931,1.,1.),clamp(steam+.21*cloudiness,0.,1.));
    diffuseColor.rgb*=mix(vec3(1.),shell*(1.-.39*hollow),iceFront*.82);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.691,.887,.98),iceFront*under*.91);
  }
  float scatter=bareIce*(.014+seam.a*.044+.151*transmittance)*(1.-.88*incision);
  scatter+=iceFront*under*.14;
  totalEmissiveRadiance+=vec3(.23,.74,1.)*scatter;
  float boulder=1.-max(frost,pasture);
  float nearAmt=1.-smoothstep(67.,312.,metres);
  vec3 detail=vec3(0.);
  // The height mask changes by metres at a snow / gravel boundary.
  // Blend the resulting slopes rather than differentiating the mask.
  if(metres<330.&&max(boulder,bareIce)>.01){
    vec3 crags=cut(oblique*.027+spur.r*.032,w);
    vec3 chips=cut(oblique*.17,w);
    vec3 stoneGradient=crags*1.58+chips*.9;
    detail+=nearAmt*stoneGradient*(boulder*(1.-.42*talus)+.196*bareIce);
    if(talus>.01){
      vec2 gravelNormal=texture2D(slopes,p.xz*.19+spur.r*.018).rg-.50196;
      detail.xz+=gravelNormal*talus*boulder*nearAmt;
      if(outcrop<.5)detail+=shaleSlope*talus*boulder*nearAmt;
    }
  }
  if(metres<190.&&snow>.01){
    vec2 ripple=(texture2D(slopes,wind*vec2(.078,.019)+region.a*.073).ba-.50196);
    vec2 grainNormal=texture2D(slopes,wind*vec2(.87,.29)+drifts.r*.29).ba-.50196;
    vec2 pattern=ripple*vec2(.51,.19)+grainNormal*vec2(.28,.141);
    detail.xz+=snow*(1.-smoothstep(33.,189.,metres))*mat2(1.,.36,-.36,1.)*pattern;
  }
  detail.xz+=vec2(.28,.034)*cos(windPhase)*scour*snow*nearAmt;
  float bumpiness=-.033*packedSnow;
  // Clip the much slower relief term independently to retain broad
  // geological folds and the dark edge of wide seams in the distance.
  float major=coarse*.19+spur.r*.07+slab*.011-crack*.012;
  detail+=tuftNormal*(1.-max(shore,frost));
`

function repeat({size,data}) {
  const tex=new T.DataTexture(data,size,size,T.RGBAFormat)
  tex.generateMipmaps=true
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.anisotropy=4
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.needsUpdate=true
  return tex
}

export function createGeology(ridge,world,tiles=patterns()) {
  const path=new Uint16Array(8192)
  for(let i=0;i<4096;i++) {
    const d=4640+i*1.25
    path[2*i]=T.DataUtils.toHalfFloat(riverX(d))
    path[2*i+1]=T.DataUtils.toHalfFloat(waterWidth(d))
  }
  const riverPath=new T.DataTexture(path,4096,1,T.RGFormat,T.HalfFloatType)
  riverPath.minFilter=riverPath.magFilter=T.LinearFilter
  riverPath.needsUpdate=true
  const textures={riverPath:{value:riverPath},farmland:{value:fieldMap(world)}}
  for(const [name,tile] of Object.entries(tiles))textures[name]={value:repeat(tile)}
  function make(outcrop=0){
    const material=new T.MeshLambertMaterial({side:outcrop?T.DoubleSide:T.FrontSide})
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,textures,{outcrop:{value:outcrop}})
      shader.vertexShader='varying vec3 vPlace,vRockNormal;\n'+shader.vertexShader
        .replace('#include <project_vertex>',`
        vPlace=transformed;
        vRockNormal=normal;
        #include <project_vertex>`)
      shader.fragmentShader=shader.fragmentShader
        .replace('void main() {',declarations+'\nvoid main() {')
        .replace('#include <color_fragment>',albedo)
        .replace('#include <lights_fragment_end>',`
          #include <lights_fragment_end>
          reflectedLight.directDiffuse*=1.+glint*2.9+vec3(2.96,3.43,4.17)*glitter*boulder*varnish+vec3(1.05,1.22,1.36)*glitter*bareIce;
        `)
        .replace('#include <normal_fragment_maps>',`
          if(outcrop>.5)normal=normalize(mix(normal,mat3(viewMatrix)*face,.68));
          vec3 roughN=reliefNormal(normal,bumpiness);
          vec3 rockN=reliefNormal(normal,major);
          vec3 wrinkle=mat3(viewMatrix)*detail;
          wrinkle-=normal*dot(wrinkle,normal);
          vec3 dent=(roughN-normal)*snow*(1.-.9*bareIce);
          vec3 grainVec=(rockN-normal)*mix(.22,.43,nearAmt)*(boulder+.26*bareIce);
          normal=normalize(normal+dent+grainVec+wrinkle);
          vec3 halfway=normalize(normalize(vViewPosition)+mat3(viewMatrix)*sunVector);
          float glitter=pow(max(0.,dot(halfway,normal)),58.);
          float rim=pow(1.-clamp(dot(eye,N),0.,1.),4.);
          totalEmissiveRadiance+=vec3(.006,.009,.012)*rim*boulder*varnish;

        `)
    }
    ridge.apply(material,!outcrop)
    material.customProgramCacheKey=()=>outcrop?'outcrop':'ground'
    return material
  }
  return {make,textures}
}
