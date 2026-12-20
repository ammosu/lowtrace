import { Quaternion } from 'three'
import { clamp,mix,smooth,TAU } from './math.js'
import { cloth } from './pilot-fabric.js'
import { Skin,sleeve,align,v3 } from './pilot-surface.js'
import { boot,glove } from './pilot-kit.js'

// The high and low pressure sides meet at the trailing edge. Channels meet
// along the stitching, with extra depth at the middle of each inflated cell.
function foil(mesh,pattern,ribs,rows,side,lite) {
  const cols=ribs*(lite?2:6)
  const upper=mesh.panel(cols,rows,pattern,0xffffff,side<0)
  const lower=mesh.panel(cols,rows,pattern,0xffffff,side>0,side>0)
  const billow=new Float32Array((cols+1)*(rows+1))
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const crown=Math.pow(Math.abs(Math.sin(Math.PI*ribs*i/cols)),.61)
    const tension=.021*Math.sin(.63*i+.89*j)+.019*Math.cos(.47*i-.724*j)
    billow[i+j*(cols+1)]=.762+.238*crown+tension
  }
  return (i,j,x,y,z,r,wave) => {
    const d=r*billow[i+j*(cols+1)]
    upper(i,j,x,y+d+wave,z)
    lower(i,j,x,y-d+wave,z)
  }
}

// Uneven gathers travel across the unpressurised fabric. Anchor the main
// folds to the cutting pattern so the loose skirt follows the leg swing.
function gathers(cols,rows,side){
  const wrinkles=new Float32Array((cols+1)*(rows+1))
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const u=i/cols,v=j/rows
    const bend=side*1.07+1.39*Math.sin(8*u+2.9*v)
    const broad=.014*Math.sin(29*u-5*v+bend)
    const small=.005*Math.sin(45*u+4*v-1.44*bend)
    wrinkles[i+j*(cols+1)]=(broad+small)*(.9+.32*Math.sin(8*u-5*v+side))
  }
  return wrinkles
}

// A shallow scoop sits over the sewn inlet at the front of each upper
// sleeve. The bound lip lifts in the airstream, uncovering the dark grille.
function intake(mesh,s,f){
  const pocket=mesh.panel(8,8,cloth.web,0xeeeeee,s<0)
  const inside=mesh.panel(6,6,cloth.flat,'#080e17',s<0)
  const veins=Array.from({length:5},()=>mesh.panel(5,1,cloth.flat,'#636c74',s<0))
  const tape=mesh.panel(4,1,cloth.flat,f.signal,s<0)
  const axis=v3(),front=v3(),up=v3(),p=v3(),centre=v3(),base=v3()
  function strip(surface,cols,rows,u0,length,span,offset,pressure){
    for(let j=0;j<=rows;j++){
      const u=j/rows,along=u0+length*u
      centre.copy(base).addScaledVector(axis,along)
      const round=Math.sin(Math.PI*u)
      for(let i=0;i<=cols;i++){
        const v=2*i/cols-1
        const theta=.116*s+v*span*(1-.17*(1-round)**4)
        const lift=pressure*Math.max(0,1-1.14*v*v)*Math.max(0,1-((along-.255)/.184)**2)
        const r=.112-.027*along+offset+.009*lift
        p.copy(centre).addScaledVector(front,r*Math.cos(theta)).addScaledVector(up,r*Math.sin(theta))
        surface(i,j,p.x,p.y,p.z)
      }
    }
  }
  return (shoulder,elbow,pressure)=>{
    axis.subVectors(elbow,shoulder)
    front.set(s*axis.z,0,-s*axis.x).normalize()
    up.crossVectors(axis,front).normalize().multiplyScalar(s)
    base.copy(shoulder)
    strip(pocket,8,8,.109,.406,.331,0,pressure)
    strip(inside,6,6,.152,.298,.222,.0019,pressure)
    for(let i=0;i<5;i++)strip(veins[i],5,1,.179+i*.057,.011,.185,.003,pressure)
    strip(tape,4,1,.464,.028,.108,.0017,pressure)
  }
}

function armWing(mesh,s,lite) {
  const cols=lite?10:30,rows=lite?7:19
  const set=foil(mesh,s<0?cloth.left:cloth.right,5,rows,s,lite)
  const wrinkles=gathers(cols,rows,s)
  const edge=v3(),inner=v3(),cuff=v3(),curve=v3(),chest=v3(.155*s,0,-.48)
  return (limb,{pressure,flow,gather:fold,flutter,beat,filling,run,drape,inhale},release) => {
    const {elbow,grip,hip,knee,ankle}=limb
    const p=pressure*(1-.88*release),slack=1-p
    // The wrist releases a panel zipper to reach the toggles. Slack fabric
    // then hangs between elbow and hip rather than stretching to the hand.
    edge.lerpVectors(grip,elbow,fold)
    edge.x-=s*fold*.068*smooth(.24,.41,Math.abs(edge.x))
    curve.lerpVectors(chest,edge,.5).sub(elbow).multiplyScalar(-1+fold)
    cuff.lerpVectors(ankle,knee,fold*.84+.16*drape)
    cuff.x+=s*(.034+.03*fold)
    cuff.z+=.061*p
    for(let j=0;j<=rows;j++) {
      const v=j/rows
      // Stations along the underarm seam follow the torso and outer leg.
      const t=v*(1-.29*fold-.045*drape)
      if(t<.414) inner.lerpVectors(chest,hip,t/.414)
      else if(t<.718) inner.lerpVectors(hip,knee,(t-.414)/.304)
      else inner.lerpVectors(knee,ankle,(t-.718)/.282)
      inner.x+=s*.018
      const bow=4*v*(1-v)
      // The inlets catch first. A slower rolling fold heads aft through
      // the loose fabric until pressure pulls the outside seam tight.
      const billow=filling*slack*bow*Math.sin(11*v-.484*flow+1.789*s)
      const local=p+filling*p*slack*(.834-1.61*v)
      // At the exit the trailing seam hangs close to the knee in folds.
      // Those folds travel along the wing and open out as the arms spread.
      const pinch=drape*(.099+.022*Math.sin(11*v+s-1.3*inhale+.133*flow))
      const x=mix(edge.x,cuff.x,v)+s*(bow*(.035*p+.043*slack-pinch)+.015*billow)
      const y=mix(edge.y,cuff.y,v)-(.063*slack+.051*drape)*bow+.056*billow+.059*fold*run*s*bow
      const z=mix(edge.z,cuff.z,v)+slack*bow*(.085+.018*drape)
      const seamLift=smooth(0,.112,v)
      const depth=(.066+.027*Math.sin(Math.PI*v))*(1-Math.pow(v,1.36))*seamLift
      const wave0=Math.sin(27*v-flow+s)
      for(let i=0;i<=cols;i++) {
        const u=i/cols,c=4*u*(1-u)*(1-v)
        const seam=smooth(.012,.18,1-u)
        const flutterEdge=u*u*(.15+.85*v)
        const ripple=Math.sin(13*u+34*v-flow*1.46+s)
        const ridge=wrinkles[i+j*(cols+1)]
        let wave=(wave0*.62+ripple*.38)*flutter*(.24+flutterEdge)
         +slack*(ridge+beat*.005)*c
         +fold*(ridge+.009*Math.sin(18*u-7*v+.6*run))*(.91+.66*bow)*smooth(0,.21,u)
        if(drape)wave+=drape*(1.06*ridge+.015*Math.sin(17*u-4*v+1.27*s+inhale-.194*flow))
          *(.55+.51*bow)*smooth(0,.18,u)
        const radius=depth*(.12+.88*local)*seam*(1-.27*u)
        const wx=mix(inner.x,x,u)+c*curve.x
        const wy=mix(inner.y,y,u)+c*curve.y+.032*c*p*seamLift
        const wz=mix(inner.z,z,u)+c*curve.z+fold*(.036*Math.sin(17*u+3*v)+.081*bow)*u
        set(i,j,wx,wy,wz,radius,wave)
      }
    }
  }
}

function tailWing(mesh,lite) {
  const cols=lite?14:42,rows=lite?6:16
  const set=foil(mesh,cloth.tail,7,rows,1,lite)
  const wrinkles=gathers(cols,rows,0)
  const a=v3(),b=v3()
  return (left,right,{pressure,flow,flutter,gather:fold,filling,drape,inhale}) => {
    for(let j=0;j<=rows;j++) {
      const v=j/rows,t=.097+v*(.944-fold*.37)
      if(t<.5) {
        a.lerpVectors(left.hip,left.knee,t*2)
        b.lerpVectors(right.hip,right.knee,t*2)
      }else{
        a.lerpVectors(left.knee,left.ankle,t*2-1)
        b.lerpVectors(right.knee,right.ankle,t*2-1)
      }
      const local=pressure+filling*pressure*(1-pressure)*(.646-1.48*v)
      const depth=.103*(1-Math.pow(v,2.7))*(.09+.91*local)
      const flap=.042*filling*(1-pressure)*v*Math.sin(13*v-.523*flow)
      const wave0=Math.sin(26*v-flow)
      for(let i=0;i<=cols;i++) {
        const u=i/cols,c=4*u*(1-u)
        const ridge=(1-pressure)*wrinkles[i+j*(cols+1)]
        let wave=flutter*(.22+.77*v)*(.6*wave0+.4*Math.sin(17*u+55*v-flow*1.68))
          +(ridge+(1-pressure)*.004*wave0+flap)*c
        if(drape)wave+=drape*(.78*ridge+.013*Math.sin(16*u-6*v-inhale+.148*flow))*c
        const z=mix(a.z,b.z,u)+v*v*(.028*c+.051*pressure+.0025*Math.sin(7*TAU*u)-.39*ridge)
        set(i,j,mix(a.x,b.x,u),mix(a.y,b.y,u)-fold*c*.062,z,depth*(.46+.54*c),wave)
      }
    }
  }
}

const sleeveShape=[
  [-.196,.031],[-.153,.07,.073],[-.102,.089,.098],[.014,.099,.104],
  [.136,.103,.107],[.218,.102,.105],[.32,.097,.101],[.487,.092,.098],
  [.66,.083,.091],[.886,.079,.084],[1,.075,.08],[1.13,.077,.077],
  [1.27,.078,.074],[1.43,.073,.071],[1.61,.068],[1.76,.06],[1.87,.054],
  [1.91,.057],[1.94,.059],[1.97,.054],[2,.049],[2.021,.044],[2.04,.005]
]
const legShape=[
  [-.13,.078],[-.05,.089,.113],[.14,.106,.12],[.38,.093,.104],
  [.71,.081,.089],[.95,.076],[1.08,.071,.077],[1.31,.084,.086],
  [1.66,.073,.077],[1.87,.063,.07],[1.96,.071],[2.05,.064],[2.12,.01]
]

// Keep both bones at length as the hand pulls a toggle through the stroke.
// The authored elbow acts as a pole vector, setting the plane of the bend.
const axis=v3(),hinge=v3(),shoeTarget=new Quaternion()
function flex(a,b,c,amount,upper=.334,lower=.298) {
  axis.subVectors(c,a)
  const distance=axis.length()
  if(distance<.02||distance>upper+lower)return
  axis.divideScalar(distance)
  const along=(distance*distance+upper**2-lower**2)/(2*distance)
  const height=Math.sqrt(Math.max(0,upper**2-along*along))
  hinge.subVectors(b,a)
  hinge.addScaledVector(axis,-hinge.dot(axis)).setLength(height)
  hinge.addScaledVector(axis,along).add(a)
  b.lerp(hinge,amount)
}

// A split stance on the snow. The left boot finishes the push while the
// trailing heel is already clear. Convert each planted shoe back to the
// pitching body's frame and solve its knee before unfurling the leg wing.
function stepOff(g,s,hip,knee,ankle,bootPitch) {
  const {t,launchTilt,bodyY}=g
  const c=Math.cos(launchTilt),v=Math.sin(launchTilt)
  const front=s<0
  const toe=front?.823*smooth(.073,.236,t):.94*smooth(.008,.156,t)
  const toeHeight=.109*Math.cos(toe)+.193*Math.sin(toe)
  const unweight=front?smooth(.121,.245,t):smooth(.025,.19,t)
  const travel=5.953*Math.min(t,front?.166:.067)
  const place=travel-(front?.266:-.311)-.193*(1-Math.cos(toe))-.109*Math.sin(toe)
  const height=toeHeight-(1+.718*t-4.905*t*t+bodyY)
  const kick=smooth(.81,.25,t)
  const y=mix(c*height+v*place,front?.096:.147+.18*kick,unweight)
  const z=mix(c*place-v*height,front?.893:.842-.173*kick,unweight)
  const push=smooth(front?1.046:1.19,.31,t)
  ankle.y=mix(ankle.y,y,push)
  ankle.z=mix(ankle.z,z,push)
  knee.y=mix(knee.y,-.231,push)
  knee.x=mix(knee.x,.154*s,push)
  // Aim the bend forward from the hip. A pole halfway to the ankle
  // crosses the straight leg as the chest moves over the planted toe.
  knee.z=mix(knee.z,hip.z,push)
  axis.subVectors(ankle,hip)
  if(axis.lengthSq()>.834**2)ankle.copy(hip).addScaledVector(axis,.834/axis.length())
  flex(hip,knee,ankle,push,.431,.404)
  const pointed=mix(Math.PI*.5-launchTilt-toe,front?-.517:-.837,unweight)
  return mix(bootPitch,pointed,push)
}

// Convert the planted shoe into the pilot's frame and flex the knee.
function runOut(g,s,hip,knee,ankle) {
  const {rollout,touchdown,bodyX,bodyY}=g
  const shoe=g.shoes[s<0?0:1]
  axis.set(-bodyX,-bodyY,rollout).add(shoe.ankle).applyQuaternion(g.inverse)
  ankle.lerp(axis,touchdown)
  knee.y=mix(knee.y,(ankle.y+hip.y)*.5-.148,touchdown)
  knee.x=mix(knee.x,(ankle.x+hip.x)*.5+s*.014,touchdown)
  if(axis.subVectors(ankle,hip).lengthSq()>.835**2)knee.lerpVectors(hip,ankle,.516)
  flex(hip,knee,ankle,touchdown,.431,.404)
  shoeTarget.multiplyQuaternions(g.inverse,shoe.rotation)
}

function limb(group,mesh,f,s,lite) {
  const shoulder=v3(),elbow=v3(),wrist=v3(),grip=v3(),hip=v3(),knee=v3(),ankle=v3()
  const joint={shoulder,elbow,wrist,grip,hip,knee,ankle}
  const arm=sleeve(mesh,cloth.sleeve,lite?[[-.1,.085],[.5,.098],[1,.084],[2,.052],[2.31,.03],[2.35,0]]:sleeveShape,lite?6:24)
  const leg=sleeve(mesh,cloth.leg,lite?[[-.1,.1],[.5,.115],[1,.087],[1.78,.076],[2.25,.067],[2.3,0]]:legShape,lite?6:14)
  const wing=armWing(mesh,s,lite)
  const inlet=lite?null:intake(mesh,s,f)
  const hand=lite?null:glove(f,s),foot=lite?null:boot(f)
  if(!lite) group.add(hand,foot)
  function pose(g) {
    const {stretch,flare,steer,stall,dive,turn,beat,fold,reach,throwing,run,brace,tuck,back,twist,push,
      track,breath,shift,settle,contact}=g
    const bank=s*(turn+.71*twist)
    const flutter=beat*stall*s
    const arch=.093*dive-.034*flare-.131*back
    const stride=run*s
    const release=s>0?reach:0
    const armSpan=g.t<1.71?smooth(.117+.067*s,1.128+.082*s,g.t):stretch
    const spread=armSpan*(1-release)
    const open=throwing*s
    const brake=clamp(steer*s*.72+flare)
    shoulder.set(.176*s,.012-.028*bank,-.486+.025*bank)
    elbow.set(
      s*(mix(.23,.489-.022*bank,spread)+.114*brace)+.091*release,
      .049+spread*(.011+arch*.6-.064*bank)-.053*stride+.102*release+.045*brace,
      mix(-.174,-.351+.031*bank+.041*dive-.048*flare,spread)
    )
    wrist.set(
      s*(mix(.238,.724-.034*bank-.035*dive,spread)+.186*brace)-.042*release,
      mix(-.056,.024+arch-.1*bank-.078*flare+.028*flutter,spread)-.12*stride+.262*release+.173*brace,
      mix(.098,-.17+.044*bank+.067*dive-.078*flare,spread)-.008*release-.041*brace
    )
    grip.set(
      s*(mix(.228,.824-.039*bank-.055*dive,spread)+.227*brace)-.099*release,
      mix(-.078,.009+arch-.1*bank-.088*flare+.037*flutter,spread)-.141*stride+.268*release+.187*brace,
      mix(.204,-.114+.049*bank+.074*dive-.091*flare,spread)-.034*release-.041*brace
    )
    if(track) {
      // The low shoulder leads the turn. Tiny asymmetric changes in angle
      // and span keep the pressure edges under tension between corrections.
      const trimMotion=.011*s*shift+.007*track*breath
      const twistLoad=track*(.034*bank+.021*flare-.016*dive)
      shoulder.y+=trimMotion
      elbow.y+=.65*trimMotion-.47*twistLoad
      wrist.y+=1.31*trimMotion-twistLoad
      grip.y+=1.52*trimMotion-1.14*twistLoad
      wrist.z+=trimMotion
      grip.z+=1.18*trimMotion
    }
    if(brace||push) {
      const relax=.043*brace-.012*g.inhale
      shoulder.z-=.008*g.inhale
      elbow.x-=.56*s*relax
      wrist.x-=.91*s*relax
      grip.x-=s*relax
      elbow.x+=.061*s*push
      elbow.y+=.087*push-.054*s*brace
      wrist.x+=.098*s*push
      wrist.y+=.139*push-.142*s*brace
      grip.x+=.101*s*push
      grip.y+=.155*push-.17*s*brace
      wrist.z-=.044*s*brace
      grip.z-=.055*s*brace
      flex(shoulder,elbow,wrist,.49*Math.max(brace,push))
    }
    if(s>0&&throwing){
      const flick=release*open*4
      elbow.y+=.146*open
      wrist.x-=.079*open
      grip.x-=.084*open
      wrist.y+=.253*open
      grip.y+=.293*open
      wrist.z+=.091*flick
      grip.z+=.128*flick
    }else if(s<0&&reach){
      elbow.z+=.044*reach
      wrist.z+=.112*reach
      grip.z+=.15*reach
      wrist.x+=.097*reach
      grip.x+=.114*reach
    }
    if(fold) {
      elbow.x=mix(elbow.x,s*(.459-.009*brake),fold)
      elbow.y=mix(elbow.y,-.105+.087*brake,fold)
      elbow.z=mix(elbow.z,-.583+.277*brake,fold)
      wrist.x=mix(wrist.x,s*(.36+.031*brake),fold)
      wrist.y=mix(wrist.y,-.159-.096*brake,fold)
      wrist.z=mix(wrist.z,-.866+.548*brake,fold)
      grip.x=mix(grip.x,s*(.337+.016*brake),fold)
      grip.y=mix(grip.y,-.173-.123*brake,fold)
      grip.z=mix(grip.z,-.96+.58*brake,fold)
    }
    if(g.land){
      const balance=s*(.034*run-.026*contact)
      elbow.x+=s*(.041*contact+.033*settle)
      elbow.y+=.074*settle-.092*stride
      wrist.x+=s*(.024*contact+.062*settle)+balance
      wrist.y+=.057*contact-.127*stride-.081*settle
      wrist.z-=.085*Math.abs(stride)+.036*settle
      grip.x+=s*(.021*contact+.072*settle)+balance
      grip.y+=.062*contact-.153*stride-.094*settle
      grip.z-=.113*Math.abs(stride)+.041*settle
      if(s<0){
        // The pilot keeps the left brake in hand while the canopy settles
        // on that side. A short pull takes the slack out of its line.
        const hold=smooth(.997,1.62,g.land)
        const pull=smooth(1.365,1.948,g.land)
        elbow.x=mix(elbow.x,-.328,hold)
        elbow.y=mix(elbow.y,.049,hold)
        elbow.z=mix(elbow.z,-.192,hold)
        wrist.x=mix(wrist.x,-.302+.049*pull,hold)
        wrist.y=mix(wrist.y,-.199+.03*pull,hold)
        wrist.z=mix(wrist.z,-.301+.191*pull,hold)
        grip.x=mix(grip.x,-.292+.067*pull,hold)
        grip.y=mix(grip.y,-.204-.027*pull,hold)
        grip.z=mix(grip.z,-.388+.194*pull,hold)
      }
    }
    if(fold||release||throwing||reach||g.land){
      axis.subVectors(wrist,shoulder)
      const distance=axis.length()
      if(distance>.632){
        axis.multiplyScalar(.632/distance-1)
        wrist.add(axis)
        grip.add(axis)
      }
      flex(shoulder,elbow,wrist,Math.max(fold,release,throwing*.7,.69*settle,
        s<0?smooth(.99,1.5,g.land):0))
    }
    hip.set(s*.091,.011,.084)
    const bend=.046*stretch+.025*bank+.071*stall+.03*flutter
    knee.set(
      s*(.121+.105*stretch+.012*bank+.042*brace),
      -.055*(1-stretch)+.013*stretch-.115*tuck+.103*stride-(.148-.053*s)*brace-.128*g.swing,
      .515-.043*tuck-.027*Math.abs(stride)-.048*brace
    )
    ankle.set(
      s*(.128+.235*stretch+.016*bank+.048*tuck+.049*brace),
      bend+arch-.039*flare+.055*tuck+.308*stride+(-.10+s*.11)*brace-.219*g.swing,
      .89-.023*stretch-.063*tuck-.115*Math.abs(stride)+(-.052+.024*s)*brace
    )
    if(tuck){
      const swing=.053*tuck*s*(.81+.19*Math.cos(g.t*2.17))
      knee.y-=swing
      ankle.y-=swing*1.43
      ankle.z-=s*.034*tuck
    }
    if(track){
      knee.y+=track*(.028*dive-.042*flare-.023*bank)+.011*s*shift
      ankle.y+=track*(.033*dive-.061*flare-.038*bank)+.021*s*shift
      ankle.z-=.014*track*Math.abs(bank)
    }
    let bootPitch=-stretch*.98+arch+.24*tuck+.35*stride+.217*brace+.083*s*shift+.119*track*bank
    if(g.t<1.19)bootPitch=stepOff(g,s,hip,knee,ankle,bootPitch)
    if(g.touchdown)runOut(g,s,hip,knee,ankle)
    if(!lite) {
      align(hand,wrist,grip)
      if(release)hand.rotateZ(-.913*release)
      foot.position.copy(ankle)
      foot.rotation.set(bootPitch,-s*.14*stretch,-s*.084)
      if(g.touchdown)foot.quaternion.slerp(shoeTarget,g.touchdown)
    }
    arm(shoulder,elbow,wrist)
    leg(hip,knee,ankle)
    wing(joint,g,release)
    inlet?.(shoulder,elbow,g.pressure)
  }
  return {...joint,pose}
}

export function wings(group,f,lite) {
  const mesh=new Skin(f.material)
  const left=limb(group,mesh,f,-1,lite),right=limb(group,mesh,f,1,lite)
  const tail=tailWing(mesh,lite)
  group.add(mesh.seal(1.4))
  function update(g) {
    left.pose(g)
    right.pose(g)
    tail(left,right,g)
    mesh.refresh()
  }
  return {left,right,update}
}
