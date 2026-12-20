import { clamp, damp, mix, noise as field, random, smooth, TAU } from './math.js'
import { riverX } from './terrain.js'
import { proximity } from './score.js'

import { samples,RATE } from './sounds.js'

function makeBank(ctx,data) {
  const bank={}
  for(const [name,pcm] of Object.entries(data||samples())){
    const mono=bank[name]=ctx.createBuffer(1,pcm.length,RATE)
    mono.getChannelData(0).set(pcm)
  }
  return bank
}

const hz = key => 440 * 2**((key-69)/12)
const side = x => clamp(x,-1,1)

// Grit centre (Hz), grit level, reflection pitch, canyon echo.
// The order follows the seven terrain zones from the exit to the field.
const surfaces = [
  [1640,.42,1,.04],[3410,.68,1.41,.21],[1320,.71,.7,.51],
  [3190,.78,.89,.18],[2370,.69,1.13,.12],[1710,.61,.82,.38],[3720,.52,1.21,.06]
]

// Each chord lasts two bars. The bass and inner voice move in contrary
// motion. The second phrase answers the first in the lower register.
const harmony = [
  [40,59,66,67],[36,55,62,64],[43,59,62,69],[38,57,62,66],
  [45,60,64,71],[36,59,64,67],[38,57,64,66],[40,59,64,67],
  [43,55,62,71],[38,57,64,66],[40,59,62,67],[36,55,62,64],
  [45,55,60,64],[40,55,59,66],[38,57,62,64],[43,59,62,67]
]

// One clock drives both the live mixer and offline checks. Continuous
// layers use smoothed targets. Short sounds carry their own envelopes so
// display frame time has no effect on a crack or the timing of a note.
function mixer(ctx, bank, seed) {
  const rng = random(seed)
  const spread = () => rng()*2-1
  const loops = [], voices = new Set()
  const targets = new WeakMap()
  const change = (param,value,at,time=.042) => {
    const last = targets.get(param)
    if (last !== undefined && Math.abs(last-value)<.00004+.004*Math.abs(value)) return
    targets.set(param,value)
    param.setTargetAtTime(value,at,time)
  }
  const gain = (out,level=1) => {
    const node = ctx.createGain()
    node.gain.value = level
    node.connect(out)
    return node
  }
  const filter = (out,type,freq,q) => {
    const node = ctx.createBiquadFilter()
    node.type = type
    node.frequency.value = freq
    node.Q.value = q
    node.connect(out)
    return node
  }
  const stereo = (out,pan) => {
    const node = ctx.createStereoPanner()
    node.pan.value = side(pan)
    node.connect(out)
    return node
  }

  // Dry through the ordinary operating range. Catch the rare coincident
  // wing hit, rock pass and score chime without audible gain pumping.
  const limiter = ctx.createWaveShaper()
  const curve = new Float32Array(2049)
  for (let i=0;i<curve.length;i++) {
    const x = i/1024-1
    curve[i] = Math.abs(x)<.55 ? x : Math.sign(x)*(.55+.32*Math.tanh((Math.abs(x)-.55)/.32))
  }
  limiter.curve = curve
  limiter.connect(ctx.destination)
  // Measure both ears. A mono analyser would under-report a close pass.
  const ears = ctx.createChannelSplitter(2)
  limiter.connect(ears)
  const meters = [0,1].map(index => {
    const meter=ctx.createAnalyser()
    meter.fftSize=2048
    ears.connect(meter,index)
    return meter
  })
  const samples = new Float32Array(meters[0].fftSize)
  const master = filter(limiter,'highpass',30,-1)
  const sound = gain(master,0), music = gain(master,0)
  const world = gain(sound,0), local = gain(world), calls = gain(world)
  const perspective = filter(world,'lowpass',15000,-2)
  const motion = gain(perspective,0), song = gain(music,0)

  function echoes(out,length,feedback,cutoff) {
    const delay = ctx.createDelay(1)
    delay.delayTime.value = length
    const input = filter(delay,'lowpass',cutoff,-1)
    delay.connect(out)
    delay.connect(gain(input,feedback))
    return input
  }
  const valley = echoes(world,.192,.26,1620)
  const hall = echoes(song,3*60/84/4,.34,2060)
  const cliffs = gain(valley,0)
  motion.connect(cliffs)

  function noise(name) {
    const node = ctx.createBufferSource()
    node.buffer = bank[name]
    node.loop = true
    node.loopStart = .04
    return node
  }
  function bed(name,out,type,q,pan=0) {
    const src = noise(name)
    const p = stereo(out,pan), v = gain(p,0)
    const f = filter(v,type,500,q)
    src.connect(f)
    src.start(0, rng()*src.buffer.duration)
    loops.push(src)
    return (t,level,rate,freq,position=pan,tau=.05) => {
      change(v.gain,level,t,tau)
      if (level===0) return
      change(src.playbackRate,rate,t,tau)
      change(f.frequency,freq,t,tau)
      change(p.pan,side(position),t,tau)
    }
  }

  // An oscillator for a pure tone or a slice of a generated buffer.
  // For buffers, "rate" is a playback ratio. For tones it is hertz.
  function hit(out,name,t,level,rate,length,pan=0,options={}) {
    if (level<.0001 || voices.size>96) return
    const {attack=.005, hold=0, end=rate, slide=length, cutoff, tail, q=.8, send=0, type='bandpass'} = options
    const tone = name==='tone'
    const src = tone ? ctx.createOscillator() : ctx.createBufferSource()
    const control = tone ? src.frequency : src.playbackRate
    let offset=0
    if (!tone) {
      src.buffer = bank[name]
      src.loop = name!=='tine' && name!=='bell'
      if (src.loop) {
        src.loopStart = name==='string' ? 0 : .04
        offset = rng()*src.buffer.duration
      }
    }
    control.setValueAtTime(rate,t)
    if (end!==rate) control.exponentialRampToValueAtTime(end,t+slide)
    const p = stereo(out,pan)
    if (send) p.connect(gain(out===song ? hall : valley,send))
    const env = gain(p,0)
    if (cutoff) {
      const f = filter(env,type,cutoff,q)
      if (tail) {
        f.frequency.setValueAtTime(cutoff,t)
        f.frequency.exponentialRampToValueAtTime(tail,t+length)
      }
      src.connect(f)
    } else src.connect(env)
    const a = t+attack+hold
    env.gain.setValueAtTime(0,t)
    env.gain.linearRampToValueAtTime(level,t+attack)
    env.gain.setTargetAtTime(0,a,Math.max(.002,(length-attack-hold)*.2))
    env.gain.setValueAtTime(0,t+length+.005)
    const voice = {src,env,out,stop:t+length+.008}
    voices.add(voice)
    src.onended = () => voices.delete(voice)
    if (tone) src.start(t)
    else src.start(t,offset)
    src.stop(voice.stop)
  }
  function clear(t,only) {
    for (const voice of voices) {
      const {src,env,out} = voice
      if (only && only!==out) continue
      if (env.gain.cancelAndHoldAtTime) env.gain.cancelAndHoldAtTime(t)
      else env.gain.cancelScheduledValues(t)
      env.gain.setTargetAtTime(0,t,.004)
      src.stop(t+.024)
      voices.delete(voice)
    }
  }

  const sky = bed('air',local,'lowpass',-2)
  const rush = bed('air',motion,'lowpass',-1)
  const left = bed('air',motion,'bandpass',.77,-.86)
  const right = bed('air',motion,'bandpass',.73,.86)
  const vent = bed('air',motion,'bandpass',14)
  const ripple = bed('cloth',motion,'lowpass',.8)
  const buffeting = bed('cloth',motion,'bandpass',.56)
  const floor = bed('air',motion,'bandpass',.9)
  const details = bed('grain',motion,'bandpass',1.1)
  const passing = bed('air',motion,'bandpass',.8)
  const current = bed('sand',local,'lowpass',-.4)
  const water = bed('air',local,'bandpass',.66)
  const weather = bed('air',local,'bandpass',.63)
  const flakes = bed('sleet',local,'highpass',-1)
  const grass = bed('grass',local,'lowpass',-2)

  let lastPhase, lastZone=0, lastTime, lastCam, lastControl=-1, farthest=100
  let passAt=-1, closest=100, passSide=0, lastDistance, doppler=1
  let breathAt=0, birdAt=0, bellAt=0, rustleAt=0, danger=0
  let beatAt=0, note=0, pressure=0, crack=false, jump=false
  let lastFX={}, quiet=false, enabled=false, cueUntil=-1, gatePitch=71
  let wasPaused=false, hadMusic=false, thunderAt=0
  let rightScale=1, wakePan=0, mic=1, alertUntil=-1, snow=false, braked=false
  let lastAward, awards=0, alerts=0

  // One catch at the closest point of a pass. The continuous layer above
  // starts to rise on approach, so even a short missed frame has a lead-in.
  function flyby(t,distance,pan,speed,zone) {
    farthest=Math.max(farthest,distance)
    if (distance<closest && farthest-distance>.62) {
      closest = distance
      passSide = pan
    }
    if (distance>closest+.17 && closest<14 && t>=passAt) {
      const amount = smooth(15,0,closest)*smooth(12,48,speed)
      const width = clamp((closest+7)/speed,.16,.42)
      const timbre = zone===4 ? 4100 : zone<=1 ? 2450 : 1640
      hit(motion,'air',t,1.72*amount,1.48,width+.16,passSide,
        {attack:.031,hold:.033,end:.51,cutoff:670,tail:88,q:.63})
      hit(motion,'sand',t,.76*amount,1.16,width+.06,passSide,
        {attack:.019,hold:.013,end:.71,cutoff:timbre,tail:450,q:.67})
      passAt = t+.18
      farthest = distance
      closest = 100
    }
    if (distance>16) closest = 100
  }

  function breathe(t,level,stress) {
    const duration = mix(1.18,.58,stress)
    hit(local,'air',t,.36*level,.93,duration,-.03,
      {attack:.28*duration,hold:.19*duration,cutoff:880,tail:1820,q:1.7})
    hit(local,'sand',t,.12*level,1.09,duration*.87,.025,
      {attack:.4*duration,cutoff:2600,tail:3700})
    hit(local,'air',t+duration+.17,.47*level,.87,duration*1.53,.05,
      {attack:.24*duration,hold:.36*duration,cutoff:634,tail:260,q:1.54})
    breathAt = t+mix(4.9,2.54,stress)+.46*spread()
  }
  function valleyLife(t,level,interval,light,listenerX,herd,s,axis,ear) {
    if (t>birdAt) {
      const f = (1860+470*spread())*(light===3 ? .82 : light===1 ? 1.15 : 1)
      const p = .8*spread()
      const motif = light===4 ? [1,.88] : rng()>.5 ? [1,1.19,1.02,.98] : [.87,1,1.33]
      for (let i=0;i<motif.length;i++) {
        const base = f*motif[i]
        const length = .078+.105*rng()
        hit(local,'tone',t+i*.16,.023*level*(.83+.22*rng()),base,length,p,
          {attack:.017,hold:.018,end:base*(i%2 ? .73 : 1.37),send:.29})
        hit(local,'tone',t+i*.16+.006,.004*level,base*2,length*.91,p,
          {attack:.015,end:base*(i%2 ? 1.46 : 2.74)})
      }
      if (light===1) {
        const reply = .87*f
        hit(local,'tone',t+.88,.014*level,reply,.16,-p,{attack:.018,end:1.21*reply,send:.33})
        hit(local,'tone',t+1.06,.013*level,1.23*reply,.27,-p,{attack:.033,end:.82*reply,send:.33})
      }
      birdAt = t+(2.2+6.6*rng())*([1,.72,2,1.27,1.87][light]||1)
      bellAt = Math.max(bellAt,t+(light===1 ? 1.54 : .9))
    }
    if (t>bellAt) {
      // Anchor bell clusters to the nearest grazing animals in camera
      // space, keeping the valley quieter high above the field.
      let west = rng()>.47
      let p=(west ? -.74 : .56)*listenerX,weight=1
      if(herd?.length){
        let nearest=Infinity,dx,dy,dz
        for(const cow of herd){
          const x=cow.x-(ear?.x??s.x)
          const y=cow.y+1-(ear?.y??s.y)
          const z=(ear?-ear.z:s.d)-cow.d
          const r=x*x+y*y+z*z
          if(r<nearest){nearest=r;dx=x;dy=y;dz=z}
        }
        const radius=Math.max(2,Math.sqrt(nearest))
        weight=.3+1.31/(1+radius*.009)
        p=axis?(dx*axis[0]+dy*axis[1]+dz*axis[2])/radius:dx*listenerX/radius
        west=dx<0
      }
      const rate = (west ? .68 : .86)+.054*spread()
      p=side(.95*p+.07*spread())
      const beats = 1+Math.floor(3*rng())
      for (let i=0;i<beats;i++) {
        hit(local,'bell',t+i*.34,.11*level*weight*(1+.28*spread()),rate*(1+.018*spread()),1.2,p,
          {attack:.002,cutoff:2350,type:'lowpass',send:.38})
      }
      bellAt = t+3.4+4.7*rng()+interval
    }
  }

  function thunder(t) {
    const pan=.65*spread()
    hit(local,'air',t,.72,.47,3.3,pan,{attack:.22,hold:.19,cutoff:148,tail:58,q:.53,send:.36})
    hit(local,'tone',t+.22,.043,81,1.9,pan,{attack:.19,end:46,slide:.81})
    hit(local,'air',t+.64,.74,.69,4.2,-pan,{attack:.56,cutoff:86,tail:49,q:.76,send:.4})
    thunderAt=t+28+rng()*27
  }

  function playMusic(t,active,flying,canopy) {
    // Let the last chord ring out in open air. Inside the ground layer
    // another hand joins on the off-beat and the bass finds a pulse.
    if (!active) {
      beatAt = 0
      return
    }
    if (!beatAt) note=Math.ceil(note/16)*16
    if (!beatAt || beatAt<t-.06) beatAt=t+.01
    const tick = 60/84/2
    while (beatAt<t+.12) {
      const at = beatAt, i = note%16
      const chord = harmony[(note>>4)%harmony.length]
      const pulse = flying ? pressure : 0
      if (!i) {
        for (let k=0;k<4;k++) {
          const pan = [0,-.63,.65,-.26][k]
          hit(song,'string',at+k*.064,[.163,.149,.128,.101][k],hz(chord[k])/220,
            tick*30,pan,{attack:1.15,hold:4.42,send:.19})
        }
      }
      const pick = i===2 || i===9 || !canopy && i===14 && note%64>32 || pulse>.39 && (i===6 || i===12)
      if (pick) {
        const degree = [1,3,2,1,3,2][(note+(note>>4))%6]
        const key = chord[degree]+(note%32===9 || degree===1 && note%64<48 ? 12 : 0)
        hit(song,'tine',at,.218+.091*pulse,hz(key)/330,1.9,i>8 ? .37 : -.42,
          {attack:.012,hold:.46,send:.45})
        if (i===9 && note%32===9) {
          hit(song,'tine',at+tick,.108,hz(chord[2]+12)/330,1.34,-.57,
            {attack:.013,hold:.4,send:.48})
        }
      }
      if (pulse>.12 && (i===0 || i===6 || i===8 || i===12)) {
        hit(song,'tone',at,.15*pulse,114,.39,0,{attack:.011,end:52,slide:.083})
        hit(song,'air',at,.17*pulse,.91,.1,.13,{cutoff:510,tail:120})
      }
      if (pulse>.27 && (i===3 || i===5 || i===11 || i===13 || i===15)) {
        hit(song,'sand',at,(i%4===1 ? .043 : .069)*pulse,.9,.095,i%4===1 ? -.4 : .4,
          {cutoff:3620,tail:1240,attack:.02})
      }
      beatAt += tick*(canopy ? 1.26 : 1)
      note++
    }
  }

  function effect(t,name,pan=0,strength=1) {
    if (!enabled || quiet) return
    if (t-(lastFX[name]??-10)<.065) return
    lastFX[name]=t
    const p=side(pan*rightScale), a=clamp(strength,0,1.5)
    switch(name) {
      case 'click':
        hit(sound,'tine',t,.105*a,2.16,.075,p)
        hit(sound,'sand',t,.13*a,.91,.025,p,{cutoff:3400})
        break
      case 'obstacle':
        alerts++
        alertUntil=t+.24
        clear(t,calls)
        hit(world,'tone',t,.076*a,1330,.09,p*.83,{attack:.007,hold:.021,end:1980,slide:.067})
        hit(world,'tone',t+.105,.069*a,1510,.084,p*.83,{attack:.005,hold:.021,end:2170,slide:.073})
        hit(world,'sand',t,.11*a,.96,.20,p*.83,{cutoff:2040,tail:2890,q:1.73})
        break
      case 'radio':
        if(t<alertUntil) break
        cueUntil=t+.23
        hit(calls,'sand',t,.18*a,1.12,.32,p,{cutoff:2170,hold:.09,q:2.2})
        hit(calls,'tone',t+.018,.055*a,1228,.096,p,{hold:.042})
        hit(calls,'tone',t+.102,.046*a,1540,.059,p,{hold:.02})
        hit(calls,'sand',t+.186,.23*a,.94,.047,p,{cutoff:1230})
        break
      case 'gate':
        if(t<alertUntil) break
        cueUntil=t+.27
        hit(calls,'tine',t,.29*a,hz(gatePitch)/330,.93,p,{hold:.16,send:.28})
        hit(calls,'tine',t+.083,.24*a,hz(gatePitch+7)/330,1.12,p,{hold:.24,send:.24})
        break
      case 'roll':
        hit(motion,'cloth',t,.9*a,1.12,.41,-p,{cutoff:1780,tail:381})
        hit(motion,'air',t+.13,1.14*a,.67,.58,p,{cutoff:420,tail:1900,attack:.09})
        break
      case 'brush':
        hit(world,'sand',t,.98*a,1.19,.4,p,{cutoff:lastZone<2||snow ? 4200 : 2700,tail:600,q:.57})
        hit(world,'cloth',t,1.56*a,2.8,.52,p,{cutoff:890,tail:384})
        hit(world,'tone',t,.129*a,173,.114,p,{end:66})
        break
      case 'impact':
        hit(world,'air',t,1.54*a,1.25,.42,p,{cutoff:704,tail:109,q:.42,send:.13,attack:.011})
        hit(world,'tone',t,.34*a,121,.29,p,{end:38,slide:.14,attack:.011})
        hit(world,'cloth',t+.051,1.33*a,1.82,.47,-p,{cutoff:1490,tail:360})
        break
      case 'deploy':
        hit(world,'cloth',t,.97*a,2,.54,.72*rightScale,{cutoff:2350,tail:700})
        hit(world,'sand',t+.11,.62*a,1,.76,-.31*rightScale,
          {cutoff:2530,tail:4110,q:2.7,attack:.49})
        break
      case 'crack':
        hit(world,'sand',t,1.97*a,1.24,.145,-.13*rightScale,{cutoff:3690,tail:890,attack:.002,q:.45,send:.21})
        hit(world,'air',t+.012,2.21*a,.97,.42,.24*rightScale,{cutoff:580,tail:95,q:.43,send:.23})
        hit(world,'grain',t+.069,1.17*a,1.52,.29,-.55*rightScale,{cutoff:2590,tail:846,attack:.006})
        hit(world,'tone',t+.022,.23*a,132,.29,0,{end:39,slide:.14})
        hit(world,'cloth',t+.066,1.72*a,2.11,.87,.37*rightScale,{cutoff:1690,tail:531,end:.82,hold:.071})
        break
      case 'land':
        for (let i=0;i<3;i++) {
          const at = t+.23*i+.033*i*i
          const step = a*(1-.29*i), shoe = (i%2 ? -.32 : .32)*rightScale
          hit(world,'tone',at,.148*step,146,.159,shoe,{end:52,slide:.097,attack:.007,hold:.008})
          hit(world,'air',at,.82*step,.86,.23,shoe,{cutoff:235,tail:61,q:.63,attack:.016})
          hit(world,'grain',at+.016,.35*step,1.18,.26,shoe,{cutoff:snow?3420:2060,tail:528,q:.72,attack:.031})
          hit(world,'grain',at+.13,.24*step,.92,.14,shoe,{cutoff:2300,tail:959,attack:.025})
          if(snow)hit(world,'sleet',at+.033,.72*step,1.78,.38,shoe,{attack:.044,end:.92,hold:.055})
        }
        hit(world,'cloth',t+.49,.62*a,1.3,.95,-.47*rightScale,{cutoff:914,tail:350,attack:.19,end:.63})
        hit(world,'grain',t+.75,.24*a,.87,.91,-.63*rightScale,{attack:.28,cutoff:1480,tail:492})
        break
    }
  }

  // The results panel silences the valley. Ring the earned medal on
  // the interface bus so this still works after a skipped approach.
  function award(t,medal) {
    awards++
    const notes = medal===3 ? [64,71,78,83] : medal===2 ? [64,71,78] : [64,71]
    for (let i=0;i<notes.length;i++) {
      const at = t+.132*i, ratio = hz(notes[i])/330, pan = -.36+.72*i/(notes.length-1)
      hit(sound,'tine',at,.27,ratio,1.34,pan,{attack:.007,hold:.29})
      hit(sound,'tine',at+.227,.055,ratio,1.17,-pan,{attack:.029,hold:.24})
    }
    hit(sound,'string',t,.125,hz(52)/220,1.75,-.11,{attack:.19,hold:.39})
    hit(sound,'string',t+.13,.094,hz(59)/220,1.61,.19,{attack:.22,hold:.23})
    if (medal===3) hit(sound,'sand',t+.17,.082,1.35,.69,0,{attack:.24,cutoff:2180,tail:6930})
  }

  function mute(t) {
    if (quiet) return
    quiet = true
    change(sound.gain,0,t,.006)
    change(music.gain,0,t,.006)
    clear(t)
    beatAt = 0
  }
  function update(s,opts,dt,t) {
    // During an offline render, the "ended" callbacks arrive only after
    // the entire flight has been scheduled. Retire old voices by time too.
    for (const voice of voices) if (voice.stop<t) voices.delete(voice)
    const {sound:fx=.8,music:score=.35,paused=false,cam,light=0,camera} = opts
    if (paused && !wasPaused) clear(t)
    if (hadMusic && !score) clear(t,song)
    hadMusic=score>0
    wasPaused=paused
    quiet = false
    enabled = fx>0
    change(sound.gain,clamp(fx),t,.025)
    change(music.gain,paused ? 0 : clamp(score),t,.032)
    change(world.gain,paused ? 0 : 1,t,.021)
    if (opts.view==='results' && s?.phase==='landed' && s.score?.medal && s.score!==lastAward) {
      lastAward=s.score
      if(enabled && !opts.unranked && (opts.mode==='score'||opts.mode==='cup'))award(t+.035,s.score.medal)
    }
    if (paused || !s) {
      beatAt = 0
      return
    }
    const {phase='ready',phaseTime=0,agl=80,bank=0,speed=0,flare=0,alpha=.5,stall=0,
      steer=0,near=100,pan=0,inflation=1,angle=.35,zone=0} = s
    const flying = phase==='flight', opening = phase==='opening', canopy = phase==='canopy'
    const landed = phase==='landed', impact = phase==='impact'
    // Fast-forward is continuous in a long approach. Only flush the
    // acoustic scene for a real seek, a restart or a jump to a new drill.
    const reset = s.t<lastTime-.12 || s.t-lastTime>Math.max(.7,dt*(canopy||lastPhase==='canopy' ? 31 : 4))
    if (reset || (phase==='ready' && phase!==lastPhase)) {
      clear(t)
      lastFX={}
      beatAt = 0
      breathAt = birdAt = bellAt = rustleAt = t+.16
      passAt = cueUntil = alertUntil = lastControl = -1
      closest = farthest = 100
      lastDistance = undefined
      pressure = danger = 0
      braked = crack = jump = false
      thunderAt = 0
    }

    // Project the direction of the right wing onto the actual listener
    // axis. This handles a reversed pole, a rolling helmet and every
    // intermediate angle in an orbit without guessing from camera names.
    const helmet = cam==='helmet', storm=light===2, winter=light===4
    const outside = cam==='ground' || cam==='tele' || cam==='drone'
    const m = camera?.matrixWorld?.elements, pos = camera?.position
    const h=s.heading||0, cos=Math.cos(h), sin=Math.sin(h)
    const roll=opts.cameraRoll??1, spin=roll>.54 ? s.roll||0 : .64*roll*Math.sin(s.roll||0)
    const relative = m ? side(cos*m[0]+sin*m[2]) :
      cam==='pole'||cam==='hero' ? -1 : helmet ? Math.cos(bank*roll+spin) : 1
    const listenerX = m ? m[0] : cos*relative
    rightScale=relative
    snow = winter || zone===0
    let distance=outside ? 12 : 0, wake=0
    if (outside && pos && Number.isFinite(s.x)) {
      const x=s.x-pos.x, y=s.y-pos.y, z=-s.d-pos.z
      distance=Math.hypot(x,y,z)
      if(m) {
        // The lens tracks the pilot's centre. Most of the transmitted
        // roar comes from a turbulent wake a few metres behind the suit.
        const axis = x*m[0]+y*m[1]+z*m[2]
        const course = Math.cos(angle)*(sin*m[0]-cos*m[2])-Math.sin(angle)*m[1]
        wake = .89*side((axis-course*3.2)/Math.max(2,distance*.63))
      }
    }
    distance = opts.cameraDistance??distance
    const cameraPan = side(opts.cameraPan??wake)
    wakePan = cameraPan
    const cut = lastCam!==cam || lastDistance===undefined
    const delta = (lastDistance??distance)-distance
    const closing = opts.cameraSpeed??(!cut && Math.abs(delta)<110*dt ? delta/Math.max(.005,dt) : 0)
    if(cut) {
      doppler = 1
      closest = farthest = 100
    }
    doppler = damp(doppler,outside ? 342/(342-clamp(closing,-90,90)) : 1,20,dt)
    lastDistance = distance
    lastCam = cam
    mic = outside ? .055+1.04/(1+(.047*Math.max(0,distance-2))**1.48) : 1

    if (lastPhase && lastPhase!==phase && !reset) {
      if (impact) effect(t,'impact',near<1.5 ? pan : 0,Math.sqrt(mic))
      if (opening) effect(t,'deploy')
      if (landed) effect(t,'land',0,(.91+clamp((s.sink||1)/6)*.52)*Math.sqrt(mic))
    }
    if (flying) braked=crack=false
    if (opening && !crack && phaseTime>=1.2) {
      crack=true
      clear(t,song)
      // Leave a silent interval under the bloom of the opening shock.
      // Air, a long exhale and the sounds of the valley return in order.
      breathAt=t+1.33
      birdAt=t+2.77
      rustleAt=t+3.76
      bellAt=t+4.19
      if (phaseTime<1.5) effect(t,'crack',0,Math.sqrt(mic))
    }
    if (flying && !jump && inflation>.72 && phaseTime<4) {
      jump=true
      hit(motion,'cloth',t,.76,1.6,.73,-.22,{attack:.046,cutoff:1120,tail:390})
    }
    const airspeed = clamp((speed-3)/65,0,1.13)**1.25
    const skydiving = flying || (opening && !crack)
    const activity = skydiving ? 1 : 0
    const close = activity*proximity(agl)
    const warning = Math.max(stall,smooth(36,28,speed)*inflation*clamp(alpha-.55))
    const load = clamp((alpha-.3)*.97+flare*.39)
    pressure = damp(pressure,clamp(.18*airspeed+1.1*close+.18*load),1.7,dt)
    danger = damp(danger,Math.max(pressure,warning),.78,dt)
    lastTime = s.t
    lastPhase = phase
    lastZone = zone
    gatePitch = [69,71,74,76,79][Math.floor(clamp(s.mult||1,1,5))-1]
    const passPan=side(cameraPan+pan*relative*(1+.64*smooth(9,1,near)))
    if (skydiving && enabled) flyby(t,near,passPan,speed,zone)

    const musicIn = flying ? smooth(2,6,phaseTime) : canopy ? .32*smooth(1,4,phaseTime) : landed ? .22 : 0
    const cue = t<cueUntil, alert=t<alertUntil
    change(song.gain,musicIn*(1-.61*stall)*(alert ? .35 : cue ? .62 : 1),t,alert ? .016 : opening||impact||cue ? .09 : .38)
    playMusic(t,score>0 && musicIn>0,flying,canopy||landed)
    if (!enabled) return

    if (storm && flying) {
      if (!thunderAt) thunderAt=t+11+rng()*9
      if (t>=thunderAt && agl>14 && phaseTime>6) thunder(t)
    }
    if (t>breathAt && !impact && !outside && !opening && !alert) {
      breathe(t,flying ? helmet ? .94 : .65 : canopy ? .29 : .34,danger)
    }
    const altitude=outside && pos ? Math.max(0,agl+pos.y-s.y) : agl
    const pasture=zone>=4 ? 1/(1+.009*altitude) : 0
    if (pasture>.2 && !impact && !opening && !alert) {
      valleyLife(t,(canopy||landed ? 1.18 : .95)*pasture*(winter||storm ? .55 : 1),activity*3.2,light,listenerX,opts.herd,s,m,pos)
    }
    if (canopy && t>rustleAt) {
      hit(local,'cloth',t,.27*mic,.86+.41*rng(),.57,spread(),{cutoff:1110,tail:520,attack:.1})
      rustleAt = t+2.3+3.2*rng()
    }
    if (canopy && !braked && flare>.07) {
      braked=true
      for (const side of [-.58,.58]) {
        const at=t+(side>0 ? .029 : 0)
        hit(local,'cloth',at,.47*mic,1.44,.61,side,{attack:.061,cutoff:1700,tail:431,end:.82})
        hit(local,'air',at+.084,.27*mic,.93,.54,side,{attack:.107,cutoff:763,tail:246})
      }
    }
    if (t-lastControl<1/50 && !cut && !alert) return
    lastControl=t

    // Thin, clear wind at the rim. Every shoulder has its own stream.
    // Pitch attacks and a loaded outside arm lift the centre frequencies.
    const gust = (.6*field(.84*t,15)+.4*field(2.27*t,17))*(storm ? 1.38 : 1)
    const surge = .6*field(5.73*t,8)+.4*field(13.5*t,9)
    const lean = side(bank+.41*Math.sin(s.roll||0))*relative
    const turn = Math.abs(lean), kick = clamp(Math.abs(steer-bank)+angle*.26)
    const fabric = s.suit===1 ? .91 : s.suit===2 ? 1.13 : 1
    const pitchRate = doppler*clamp(opts.replayRate??1,.2,1)**.28
    const speedRate = (.64+airspeed*.55)*pitchRate
    const edge = (286+919*airspeed+589*load+241*kick+120*gust)*pitchRate*fabric
    const wing = (.04+.33*airspeed+.17*turn+.072*gust+.042*surge)*(helmet ? 1.17 : 1)
    const canopyWind = .084+.062*Math.abs(steer)+.089*flare
    const hush = canopy ? canopyWind : landed ? .066 : phase==='ready' ? .093 : .034
    const ambient = impact ? 0 : opening&&crack ? .06 : canopy ? mix(.28,1,smooth(0,1.6,phaseTime)) :
      landed ? mix(.51,1,smooth(.31,1.1,phaseTime)) : alert ? .54 : 1
    change(local.gain,ambient,t,impact||alert||opening ? .013 : .08)
    sky(t,impact ? 0 : hush*(1+.29*gust)*(storm ? 1.45 : light===1 ? .71 : winter ? .79 : 1),
      .72+.055*gust,(460+140*gust+.6*speed)*(winter ? .72 : 1))

    // A gust crosses the microphone. Ice pellets are a close-mic sound.
    // At dusk, the field chorus emerges as the air quiets under canopy.
    const swell = .61+.38*gust+.13*surge, autumn=light===3
    const airPan = side(field(.46*t,13)*.86*listenerX)
    const gustLevel = storm ? (skydiving ? .38 : .2) : autumn ? .22*pasture : 0
    weather(t,gustLevel*swell,.81+.11*gust,(autumn ? 1390 : 188)*(1+.41*gust),airPan,.093)
    const ice = (winter ? 1 : storm ? .64 : 0)*(helmet ? 1.16 : mic)
    flakes(t,ice*(.162+.53*airspeed*activity)*swell,.98+.71*airspeed+surge*.22,1150,side(airPan+.35*lean),.036)
    grass(t,(autumn ? .113 : light===1 ? .035 : 0)*pasture,1+.018*gust,4980,-.63*listenerX,.37)
    change(perspective.frequency,outside ? 980+13000*mic : helmet ? 8400 : 15000,t,.057)
    change(motion.gain,activity*mic*smooth(4,17,speed)*(alert ? .46 : cue ? .74 : 1),t,activity&&!alert ? .042 : .013)
    rush(t,Math.max(0,.067+.55*airspeed+.11*gust+.048*surge)*(1-.27*warning),speedRate,
      (138+336*airspeed+84*turn)*pitchRate,cameraPan)
    left(t,Math.max(0,wing*(1+.58*lean)),speedRate*.93,edge*(1+.19*lean),mix(-.86,cameraPan,+outside))
    right(t,Math.max(0,wing*(1-.58*lean)),speedRate*1.06,edge*(1-.19*lean),mix(.86,cameraPan,+outside))
    vent(t,(.053+.67*airspeed*inflation+.21*load)*(1-warning)*(1+.38*gust),
      speedRate*.86,(227+speed*11+322*load+68*gust)*pitchRate*fabric,side(lean*.56+cameraPan))
    ripple(t,(.14+.51*load+.29*kick+.39*(1-inflation))*smooth(8,24,speed),
      speedRate*(1.39+.14*surge)*fabric,(1040+900*airspeed)*pitchRate,side(-.42*lean+cameraPan))
    buffeting(t,1.62*warning,(.48+.41*speedRate+.16*surge),344+296*warning,side(lean*.42+cameraPan),.027)

    // The reflection under the pilot shifts up in pitch as clearance falls.
    // Snow absorbs the top end. Ice rings and scree scatters a broad hiss.
    const [texture,hardness,pitch,reflect] = winter && zone>=3 ? surfaces[0] : surfaces[zone]||surfaces[0]
    change(cliffs.gain,reflect*(.6+close*.63),t,.28)
    const reflection = close*(.43+.83*airspeed)*(cam==='belly' ? 1.21 : 1)
    floor(t,(1.63+.21*surge)*reflection,speedRate*.82,(86+59*airspeed+201*close)*pitch*pitchRate,cameraPan,.031)
    details(t,reflection*hardness,speedRate*(.91+.16*gust),texture*(.46+.57*airspeed+.093*gust)*pitchRate,
      side(.41*lean+cameraPan+.18*surge),.028)
    passing(t,1.12*smooth(21,1,near)*airspeed,speedRate*.76,
      (263+916*smooth(18,0,near))*pitchRate,passPan,.017)

    const d=outside && pos ? -pos.z : s.d, x=outside && pos ? pos.x : s.x
    const stream = s.river??(d>4640 && Number.isFinite(x) ? riverX(d)-x : zone===5 ? 0 : zone===6 ? 106 : 1e4)
    const attenuation = 1/(1+.027*Math.hypot(stream,altitude))
    const waterPan = .74*side(stream/43)*listenerX
    const river = impact ? 0 : attenuation*(winter ? .6 : 1)*(canopy||landed ? .15 : opening && crack ? .07 : .39)
    current(t,river,.89+.021*gust,1690+1180*attenuation,waterPan,.24)
    water(t,river*1.02,1.17,641+282*gust,waterPan*.78,.19)
  }
  function stats() {
    let peak = 0
    function power(meter) {
      meter.getFloatTimeDomainData(samples)
      let sum=0
      for (const x of samples) {
        peak = Math.max(peak,Math.abs(x))
        sum += x*x
      }
      return sum/samples.length
    }
    const l=power(meters[0]), r=power(meters[1])
    const db = x => Math.round(200*Math.log10(Math.max(x,.00001)))/10
    return {state:ctx.state,sampleRate:ctx.sampleRate,peakDb:db(peak),rmsDb:db(Math.sqrt((l+r)*.5)),
      leftDb:db(Math.sqrt(l)),rightDb:db(Math.sqrt(r)),
      voices:voices.size,layers:loops.length,pressure,musicStep:note,doppler,
      cameraDistance:lastDistance,listenerRight:rightScale,cameraPan:wakePan,mic,alerts,awards}
  }
  function release(t) {
    mute(t)
    for (const src of loops) src.stop(t+.03)
    setTimeout(() => limiter.disconnect(),70)
  }
  return {update,effect,mute,release,stats}
}

// Unlock from a gesture. Browsers without audio support can still play.
// An optional context and clock let the same graph render an offline test.
export function createAudio({context,now,seed=19671,sounds}={}) {
  let ctx = context, mixdown, disposed=false
  const clock = now || (() => ctx.currentTime)
  function background() {
    if (globalThis.document?.hidden) suspend()
  }
  function unlock() {
    if (disposed) return
    if (!ctx) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!Audio) return
      try { ctx = new Audio({latencyHint:'interactive'}) }
      catch { return }
    }
    if (!context && ctx.state!=='running' && ctx.state!=='closed') ctx.resume().catch(()=>{})
    if (!mixdown) {
      mixdown = mixer(ctx,makeBank(ctx,sounds),seed)
      sounds=null
      if (!context) globalThis.document?.addEventListener('visibilitychange',background)
    }
  }
  function suspend() {
    mixdown?.mute(clock())
  }
  function update(s,settings={},dt=1/60) {
    if (!mixdown) return
    if (!context && globalThis.document?.hidden) return suspend()
    mixdown.update(s,settings,clamp(dt,0,.15),clock())
  }
  function effect(name,pan,strength) {
    mixdown?.effect(clock(),name,pan,strength)
  }
  function stats() {
    return mixdown?.stats()||{state:disposed ? 'closed' : 'locked'}
  }
  function dispose() {
    if (disposed) return
    disposed=true
    if (!context) globalThis.document?.removeEventListener('visibilitychange',background)
    mixdown?.release(clock())
    mixdown=null
    if (ctx && !context && ctx.state!=='closed') ctx.close().catch(()=>{})
    ctx=null
  }
  return {unlock,update,effect,suspend,dispose,stats}
}
