// Force a graphics interruption in the middle of the icefall, with the
// real-time clock running. Exercise the existing renderer and flight.
import { render,args } from './host.mjs'
import assert from 'node:assert/strict'

const result=await render({
  url:(args.dist?'/dist':'')+'/index.html?test=1&view=flight&t=33&lang=zh',
  size:[1024,576],
  steps:[
    {waitFor:'window.game?.ready&&window.__frames>10'},
    {eval:`window.lose=document.getElementById('mountain').getContext('webgl2').getExtension('WEBGL_lose_context')
      if(!lose)throw Error('This host cannot suspend the graphics context')
      lose.loseContext()
      true`},
    {waitFor:"document.querySelector('aside[role=status]')"},
    {eval:'game.debug.state().t'},
    {wait:380},
    {eval:'lose.restoreContext();true'},
    {waitFor:"!document.querySelector('aside[role=status]')&&game.debug.mode().view==='pause'"},
    {wait:750},
    {eval:'game.debug.state().t'},
    {press:'Escape'},
    {wait:410},
    {eval:'[game.debug.state().t,game.debug.mode().view]'}
  ]
})
const start=result.steps[3].result
const restored=result.steps[8].result
const [end,view]=result.steps.at(-1).result
assert.equal(start,restored)
assert.equal(view,'flight')
assert.ok(end>start&&end<start+2)
console.log('Stopped at',start,'restored at',restored,'resumed to',end)
