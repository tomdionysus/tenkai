// The front end's pieces on their own (frontend.html), each as the game would drive it:
//   ?part=title
//   ?part=end&text=bulb&n=2      ?part=end&text=destruct
// Add &frames=N to run N frames at once (then carry on), &pause to stop there, &auto to start without the click
// that sound needs. (The high score table is gone from the remake.)
// window.frontend gives the running piece (`piece`), `advance(frames)` and `input(kind, key)` to a probe.

import { SoundManager, Page, FrameClock } from '../../../index.ts'
import { GameSound } from './GameSound.js'
import { FrontendAssets } from './FrontendAssets.js'
import { Title } from './Title.js'
import { Ending } from './Ending.js'
const params = new URLSearchParams(window.location.search)
const canvas = document.getElementById('screen')
const context = canvas.getContext('2d')
context.imageSmoothingEnabled = false
context.scale(3, 3)
const status = document.getElementById('status')

let sound = null
let musicFade = null

async function main () {
  const assets = await FrontendAssets.load(new Page({ window }), 'data/')
  const table = await fetch('data/sounds.json').then((r) => r.json())
  const part = params.get('part') || 'title'

  if (!params.has('auto')) await click()
  try {
    sound = new GameSound(new SoundManager({ base: 'data/' }), table)
    sound.manager.resume()
  } catch (e) {
    sound = null
  }
  const effect = (id, channel) => { if (sound) sound.effect(id, channel) }
  const callbacks = {
    onMusic: (action, seconds) => {
      if (!sound) return
      if (action === 'play') sound.playTune('title')
      if (action === 'fade' && sound.tune) musicFade = { handle: sound.tune, frames: Math.round(seconds * 50), left: Math.round(seconds * 50) }
      if (action === 'stop') sound.stopTune()
    },
    onEffect: effect,
    onStopMusic: () => { if (sound) sound.stopTune() },
    onTune: (n) => { if (sound) sound.playTune(n) }
  }

  const make = (name) => {
    if (name === 'title') return new Title(assets, { ...callbacks, document })
    return new Ending(assets, { ...callbacks, document, text: params.get('text') || 'destruct', bulb: Number(params.get('n') || 0) })
  }
  const piece = make(part)
  const name = part
  const frontend = window.frontend = {
    get piece () { return piece },
    get name () { return name },
    frames: 0,
    advance (n) {
      for (let i = 0; i < n; i++) {
        piece.advance(1)
        frontend.frames++
        if (musicFade) {
          musicFade.left--
          musicFade.handle.volume = Math.max(0, musicFade.left / musicFade.frames)
          if (musicFade.left <= 0) musicFade = null
        }
        if (piece.done) next()
      }
    },
    input: (kind, key) => piece.input(kind, key)
  }

  // After the title or an end, again
  function next () {
    status.textContent = name + ': done after ' + frontend.frames + ' frames'
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return
    if (e.code === 'Tab' || e.code === 'Space' || e.code === 'Backspace') e.preventDefault()
    piece.input('key', e.code)
  })
  window.addEventListener('keyup', (e) => piece.input('keyup', e.code))
  canvas.addEventListener('mousedown', () => piece.input('click'))

  frontend.advance(Number(params.get('frames') || 0))
  let last = performance.now()
  const clock = new FrameClock(50)
  const loop = (now) => {
    const n = clock.frames(Math.min(0.25, (now - last) / 1000))
    last = now
    if (!params.has('pause') && !piece.done) frontend.advance(n)
    piece.draw(context)
    if (!piece.done) status.textContent = name + ' ' + (piece.phase || '') + ', frame ' + frontend.frames
    window.requestAnimationFrame(loop)
  }
  window.requestAnimationFrame(loop)
}

// Sound needs a click first: the browser's rule
function click () {
  context.fillStyle = '#000'
  context.fillRect(0, 0, 320, 200)
  context.fillStyle = '#ccc'
  context.font = '8px sans-serif'
  context.fillText('Click to start', 130, 100)
  return new Promise((resolve) => canvas.addEventListener('mousedown', resolve, { once: true }))
}

main().catch((e) => { status.textContent = String(e) })
