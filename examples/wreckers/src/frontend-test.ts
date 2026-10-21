// The front end's pieces on their own (frontend.html), each as the game would drive it:
//   ?part=title
//   ?part=end&text=bulb&n=2      ?part=end&text=destruct
// Add &frames=N to run N frames at once (then carry on), &pause to stop there, &auto to start without the click
// that sound needs. (The high score table is gone from the remake.)
// window.frontend gives the running piece (`piece`), `advance(frames)` and `input(kind, key)` to a probe.

import { SoundManager, Page, FrameClock } from '../../../index.ts'
import { GameSound } from './GameSound.ts'
import { FrontendAssets } from './FrontendAssets.ts'
import { Title } from './Title.ts'
import { Ending } from './Ending.ts'
import type { SoundsData } from '../common/types.ts'

/** A tune fading out: its handle, the frames the fade takes and those left. */
interface MusicFade {
  handle: NonNullable<GameSound['tune']>
  frames: number
  left: number
}

/** What the page gives a probe: the running piece, its name, the frames run, and its controls. */
interface FrontendProbe {
  readonly piece: Title | Ending
  readonly name: string
  frames: number
  advance (n: number): void
  input (kind: string, key?: string): void
}

const page = window as Window & { frontend?: FrontendProbe }
const params = new URLSearchParams(window.location.search)
// The page's elements (frontend.html has them)
const canvas = document.getElementById('screen') as HTMLCanvasElement
const context = canvas.getContext('2d') as CanvasRenderingContext2D
context.imageSmoothingEnabled = false
context.scale(3, 3)
const status = document.getElementById('status') as HTMLElement

let sound: GameSound | null = null
let musicFade: MusicFade | null = null

async function main () {
  const assets = await FrontendAssets.load(new Page({ window }), 'data/')
  // The game's own data file, as tools/remake_assets.ts wrote it
  const table = await fetch('data/sounds.json').then((r) => r.json()) as SoundsData
  const part = params.get('part') || 'title'

  if (!params.has('auto')) await click()
  try {
    sound = new GameSound(new SoundManager({ base: 'data/' }), table)
    sound.manager.resume()
  } catch (e) {
    sound = null
  }
  const effect = (id: number, channel: number) => { if (sound) sound.effect(id, channel) }
  const callbacks = {
    onMusic: (action: 'play' | 'fade' | 'stop', seconds?: number) => {
      if (!sound) return
      if (action === 'play') sound.playTune('title')
      // (a fade gives its length)
      if (action === 'fade' && sound.tune) musicFade = { handle: sound.tune, frames: Math.round((seconds as number) * 50), left: Math.round((seconds as number) * 50) }
      if (action === 'stop') sound.stopTune()
    },
    onEffect: effect,
    onStopMusic: () => { if (sound) sound.stopTune() },
    onTune: (n: number) => { if (sound) sound.playTune(n) }
  }

  const make = (name: string): Title | Ending => {
    if (name === 'title') return new Title(assets, { ...callbacks, document })
    // (the address names the text: bulb or destruct)
    return new Ending(assets, { ...callbacks, document, text: (params.get('text') || 'destruct') as 'bulb' | 'destruct', bulb: Number(params.get('n') || 0) })
  }
  const piece = make(part)
  const name = part
  const frontend: FrontendProbe = page.frontend = {
    get piece () { return piece },
    get name () { return name },
    frames: 0,
    advance (n: number) {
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
    // (the pieces read the kind only)
    input: (kind: string) => piece.input(kind)
  }

  // After the title or an end, again
  function next () {
    status.textContent = name + ': done after ' + frontend.frames + ' frames'
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return
    if (e.code === 'Tab' || e.code === 'Space' || e.code === 'Backspace') e.preventDefault()
    piece.input('key')
  })
  window.addEventListener('keyup', () => piece.input('keyup'))
  canvas.addEventListener('mousedown', () => piece.input('click'))

  frontend.advance(Number(params.get('frames') || 0))
  let last = performance.now()
  const clock = new FrameClock(50)
  const loop = (now: number) => {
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
function click (): Promise<unknown> {
  context.fillStyle = '#000'
  context.fillRect(0, 0, 320, 200)
  context.fillStyle = '#ccc'
  context.font = '8px sans-serif'
  context.fillText('Click to start', 130, 100)
  return new Promise((resolve) => canvas.addEventListener('mousedown', resolve, { once: true }))
}

main().catch((e: unknown) => { status.textContent = String(e) })
