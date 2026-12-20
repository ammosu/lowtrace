import { makeMaps } from './relief.js'
import { patterns } from './textures.js'

import { samples } from './sounds.js'

self.postMessage('ready')
const maps=makeMaps()
const tiles=patterns()
const sounds=samples()
self.postMessage({maps,tiles,sounds},[
  maps.terrain.buffer,maps.distant.buffer,
  ...Object.values(tiles).map(t=>t.data.buffer),
  ...Object.values(sounds).map(pcm=>pcm.buffer)
])

