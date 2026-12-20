import { mix, noise as field, random, smooth, TAU } from './math.js'

// All the sounds start here. These short mono buffers are shared by many
// independent play heads, including the two shoulders and the passing terrain.
export const RATE = 24000
export function samples() {
  const rng = random(27301)
  const bank = {}
  const buffer = (name,length) => bank[name]=new Float32Array(length)
  const n = RATE * 3
  const air = buffer('air', n)
  const sand = buffer('sand', n)
  const grain = buffer('grain', n)
  const cloth = buffer('cloth', n)
  let low=0, mid=0, high=0, next=0, pressure=0, slap=0, phase=0, rate=0
  let edge=0, nextEdge=0, rough=0
  for (let i=0; i<n; ++i) {
    const w = 2*rng()-1
    low += .012*(w-low)
    mid += .078*(w-mid)
    high += .36*(w-high)
    // A slope near pink in the main audible band. Use the difference
    // from the slowest pole to remove the lowest rumble from the fabric.
    sand[i] = .48*w
    air[i] = .08*w + .17*high + .51*mid + 1.12*low
    if (i>=nextEdge) {
      rough = rng()**2
      nextEdge = i+RATE*(.012+.057*rng())
    }
    edge += .0019*(rough-edge)
    grain[i] = (.69+.42*edge)*(.31*w+.24*high+.21*mid)
    if (i>=next) {
      next = i+RATE*(.032+.072*rng())
      pressure = .42+.58*rng()
      rate = TAU*(116+147*rng())/RATE
    }
    phase += rate*(1+pressure*.65)
    slap += .017*(pressure-slap)
    cloth[i] = slap*(.84*(mid-low)+.42*high+.11*Math.sin(phase))
    pressure *= .9973
  }
  // Snow hitting stretched fabric makes sparse, short taps. The grass
  // chorus has slower clusters of pulses, two slightly detuned carriers
  // and a varying pulse rate to avoid a steady electronic whistle.
  const sleet = buffer('sleet',n), grass = buffer('grass',n)
  const gust = random(7128)
  let tap=0, tick=0, carrier=0, pulse=0, last=0
  for (let i=0; i<n; ++i) {
    if (i>=tick) {
      tap = .13+.87*gust()**2
      tick = i+RATE*(.002+.083*gust()**2)
    }
    const white = gust()*2-1
    sleet[i] = (.58*white+.19*last)*tap
    tap *= .985
    last=white
    const s=i/RATE
    carrier += TAU*(3020+190*field(5*s,2)+90*field(17*s,8))/RATE
    pulse += TAU*(18+5*field(3*s,0))/RATE
    const envelope = smooth(-.61,.55,field(3*s,13))*(.5+.5*Math.sin(pulse))**3
    grass[i] = (.39*Math.sin(carrier)+.18*Math.sin(1.093*carrier)+.063*white)*envelope
  }
  // Close the loop without a click in either the low frequencies or
  // the resonant slap of a cell. Crossfade into a copy, not silence.
  for (const b of [air,sand,grain,cloth,sleet,grass]) {
    const seam = 960
    for (let i=0;i<seam;++i) {
      b[n-seam+i] = mix(b[n-seam+i],b[i],smooth(0,seam,i))
    }
  }

  // A membrane, a struck tine and sustained upper strings. A damped pair
  // of poles makes each partial. The string frequencies complete whole
  // turns in two seconds so even a very quiet long chord can loop.
  function modes(name, hz, length, partials) {
    const b = buffer(name, RATE*length)
    for (const [ratio, weight, decay] of partials) {
      const w = TAU*hz*ratio/RATE
      const a = decay ? Math.exp(-1/(RATE*decay)) : 1
      const c = 2*a*Math.cos(w), k = a*a
      const phi = rng()*TAU
      let x = weight*Math.sin(phi), y = weight*Math.sin(phi-w)/a
      for (let i=0; i<b.length; i++) {
        b[i] += x
        const z = c*x-k*y
        y = x
        x = z
      }
    }
  }
  modes('string',1,2,[
    [219.5,.22],[220,.27],[221,.16],[439,.09],[440.5,.12],[441,.051],
    [659.5,.07],[662,.039],[878,.037],[882,.019],[1101,.027],[1540.5,.017]
  ])
  modes('tine',330,2.5,[
    [1,.49,.61],[1.005,.14,.44],[2.002,.18,.39],[3.01,.095,.14],
    [4.03,.11,.10],[5.12,.055,.058],[7.27,.041,.04]
  ])
  modes('bell',613,1.5,[
    [1,.33,.29],[1.032,.14,.36],[1.59,.19,.17],[1.98,.14,.11],
    [2.71,.11,.19],[3.39,.10,.072],[4.1,.064,.08],[5.53,.046,.032]
  ])
  return bank
}

