// The data terminal (mode 7) and the promotion letter (mode 10) of src/TerminalScreen.ts and src/PromotionLetter.ts on their own, with the
// station held as tools/terminals_screens.py holds it for the emulator's screenshots (build/shots/terminals-*):
// Tweddell, PILOT OFFICER, the start of a game's levels ($D0), Hambleton and Knight asleep, and one value
// changed for each picture. The terminals tick at the original's pace in them (a tick every 4.4 frames or so);
// the letters run from the push to the letter and, on a click, Space or Q, back again.
//
// window.verify(name, picture) and window.verifyLetter(rank, picture) draw one case and count the pixels that
// differ from an emulator screenshot (a data: URL of build/shots/terminals-*.png, 320 x 256, the screen from
// line 25); the terminal is tried at each of the monitor's 32 rows.

import { TerminalStatus } from '../common/TerminalStatus.ts'
import { TerminalScreen } from './TerminalScreen.ts'
import { PromotionLetter } from './PromotionLetter.ts'
import { OriginalFont } from './OriginalFont.ts'
import type { TerminalState } from './TerminalScreen.ts'
import type { TerminalStation } from '../common/TerminalStatus.ts'
import type { MessagesData, TerminalsData } from '../common/types.ts'

/** A case of the station as a terminal reads it. */
type TerminalCase = TerminalState & TerminalStation

/** The differing pixels in a rectangle: how many, the first few, and a picture of them if asked. */
interface Difference {
  n: number
  first: number[][]
  map?: string
}

/** What the page leaves on the window for whoever drives it. */
type TestWindow = Window & {
  verify?: (name: string, url: string, map?: boolean) => Promise<unknown>
  verifyLetter?: (officer: number, rank: number, url: string, map?: boolean) => Promise<unknown>
  verifyFade?: (officer: number, rank: number, url: string, phase: string, split?: number) => Promise<unknown>
  statusOf?: (name: string) => unknown
  cases?: string[]
  ready?: boolean
}

const page = window as TestWindow

const load = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image()
  image.onload = () => resolve(image)
  image.onerror = reject
  image.src = src
})

const log = (text: string) => {
  const el = document.getElementById('log') as HTMLElement
  el.textContent += text + '\n'
}

// The station as cryo-open.state has it
function station (changes: Partial<TerminalCase> = {}): TerminalCase {
  return Object.assign({
    officer: 0,
    rank: 0,
    zone: 6,
    counts: new Array(34).fill(0),
    levels: [0xd0, 0xd0, 0xd0, 0xd0],
    bulbs: [0, 1, 2, 3].map(() => ({ unstable: false, level: 8 })),
    pods: [0xff, 1, 2],
    building: 0,
    countdown: null
  }, changes)
}

const infested = (zone: number, n: number) => {
  const counts = new Array(34).fill(0)
  counts[zone] = n
  return counts
}

// The cases, by the screenshot each matches
const CASES: Record<string, TerminalCase> = {
  'z06-cryo-two': station(),
  'z06-cryo-one': station({ pods: [0xff, 1, 0xff] }),
  'z06-cryo-vacant': station({ pods: [0xff, 0xff, 0xff] }),
  'z06-cryo-infested': station({ counts: infested(6, 0x11) }),
  'z09-grav': station({ zone: 9 }),
  'z09-grav-failing': station({ zone: 9, levels: [0xd0, 0xd0, 0x40, 0xd0] }),
  'z09-grav-failing-low': station({ zone: 9, levels: [0xd0, 0xd0, 0x10, 0xd0] }),
  'z21-factory': station({ zone: 21 }),
  'z21-factory-building': station({ zone: 21, building: 2 }),
  'z21-factory-building1': station({ zone: 21, building: 1 }),
  'z21-factory-nopower': station({ zone: 21, levels: [0x30, 0xd0, 0xd0, 0xd0] }),
  'z21-factory-malfunction': station({ zone: 21, counts: infested(21, 0x10) }),
  'z26-generator': station({ zone: 26 }),
  'z26-generator-70': station({ zone: 26, levels: [0x70, 0xd0, 0xd0, 0xd0] }),
  'z26-generator-7f': station({ zone: 26, levels: [0x7f, 0xd0, 0xd0, 0xd0] }),
  'z26-generator-80': station({ zone: 26, levels: [0x80, 0xd0, 0xd0, 0xd0] }),
  'z26-generator-60': station({ zone: 26, levels: [0x60, 0xd0, 0xd0, 0xd0] }),
  'z06-countdown': station({ countdown: { minutes: 49, seconds: 42 } }),
  'z02-battlepod0': station({ zone: 2 }),
  'z02-battlepod0-lowpower': station({ zone: 2, levels: [0x18, 0xd0, 0xd0, 0xd0] }),
  'z04-atmo': station({ zone: 4 }),
  'z04-atmo-stress': station({ zone: 4, levels: [0xd0, 0x60, 0xd0, 0xd0] }),
  'z11-battlepod1': station({ zone: 11 }),
  'z13-bulb1': station({ zone: 13 }),
  'z13-bulb1-unstable': station({ zone: 13, bulbs: [{ unstable: false, level: 8 }, { unstable: true, level: 8 }, { unstable: false, level: 8 }, { unstable: false, level: 8 }] }),
  'z13-bulb1-cooling': station({ zone: 13, bulbs: [{ unstable: false, level: 8 }, { unstable: false, level: 7 }, { unstable: false, level: 8 }, { unstable: false, level: 8 }] }),
  'z15-recharge': station({ zone: 15 }),
  'z15-recharge-low': station({ zone: 15, levels: [0x60, 0xd0, 0xd0, 0xd0] }),
  'z17-bulb2': station({ zone: 17 }),
  'z19-stores': station({ zone: 19 }),
  'z19-stores-infested': station({ zone: 19, counts: infested(19, 3) }),
  'z23-battlepod2': station({ zone: 23 }),
  'z28-stores': station({ zone: 28 }),
  'z30-bulb3': station({ zone: 30 })
}
// The ones shown running on the page
const SHOWN = ['z06-cryo-two', 'z06-cryo-infested', 'z09-grav-failing', 'z21-factory-building', 'z26-generator', 'z26-generator-70', 'z06-countdown']

async function main () {
  // The game's own data files, as the tools wrote them
  const [data, messages] = await Promise.all(['terminals', 'messages'].map((n) => fetch('data/' + n + '.json').then((r) => r.json()))) as [TerminalsData, MessagesData]
  const [sheet, icons, large, small, hud] = await Promise.all(['terminals.png', 'screens-icons.png', 'font-large.png', 'font-small.png', 'hud.png'].map((n) => load('data/' + n)))
  const fonts = { large: new OriginalFont(large), small: new OriginalFont(small, 'small') }
  const images = { sheet, icons }

  // A terminal case drawn as the game would: the HUD, then the view (which covers the score box: the original
  // hides it in mode 7)
  const drawTerminal = (context: CanvasRenderingContext2D, screen: TerminalScreen) => {
    context.fillStyle = '#000000'
    context.fillRect(0, 0, 320, 200)
    context.drawImage(hud, 0, 0)
    screen.draw(context)
  }
  const terminal = (state: TerminalCase) => {
    const screen = new TerminalScreen(images, data, fonts, messages)
    screen.open(state)
    return screen
  }

  const grid = document.getElementById('terminals') as HTMLElement
  const running: { canvas: HTMLCanvasElement, screen: TerminalScreen, state: TerminalCase }[] = []
  for (const name of SHOWN) {
    const figure = document.createElement('figure')
    const caption = document.createElement('figcaption')
    const canvas = document.createElement('canvas')
    canvas.width = 320
    canvas.height = 200
    figure.append(caption, canvas)
    grid.append(figure)
    const state = CASES[name]
    const screen = terminal(state)
    caption.textContent = name + ': text ' + screen.status.number
    canvas.addEventListener('mousedown', (event) => {
      const r = canvas.getBoundingClientRect()
      const x = Math.floor((event.clientX - r.left) * 320 / r.width)
      const y = Math.floor((event.clientY - r.top) * 200 / r.height)
      log(name + ': click (' + x + ', ' + y + ') -> ' + screen.hotspots(() => log(name + ': quit')).click(x, y))
    })
    running.push({ canvas, screen, state })
  }

  // The letters: a frozen terminal under the fade out and the fade back
  const letters: { canvas: HTMLCanvasElement, context: CanvasRenderingContext2D, under: TerminalScreen, letter: PromotionLetter, status: HTMLElement, officer: number, rank: number, frames: number }[] = []
  for (const [id, officer, rank] of [['letter1', 0, 1], ['letter7', 0, 7]] as [string, number, number][]) {
    const canvas = document.getElementById(id) as HTMLCanvasElement
    const context = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
    const under = terminal(station())
    const status = document.getElementById(id + '-status') as HTMLElement
    let score = 100
    // The game's callbacks the letter has, and those of the original's letter it no longer calls
    const callbacks = {
      tune: (n: number) => log(id + ': tune ' + n),
      fadeTune: () => log(id + ': tune fades out'),
      score: (points: number) => {
        score += points
        log(id + ': score + ' + points + ' = ' + score)
      },
      ticker: () => log(id + ': status line reset'),
      silentTick: () => log(id + ': silent tick'),
      back: () => log(id + ': back to play (hum on channel 2)')
    }
    const letter = new PromotionLetter(images, data, fonts, messages, document, callbacks)
    letter.start(officer, rank)
    canvas.addEventListener('mousedown', () => letter.input('click'))
    letters.push({ canvas, context, under, letter, status, officer, rank, frames: 0 })
  }
  window.addEventListener('keydown', (event) => {
    const what = event.code === 'Space' ? 'space' : event.code === 'KeyQ' ? 'q' : null
    if (!what) return
    event.preventDefault()
    for (const l of letters) l.letter.input(what)
  })

  // 50 frames a second; a terminal tick every 4.4 frames
  let frame = 0
  let last = performance.now()
  let ticks = 0
  const step = (now: number) => {
    const n = Math.min(10, Math.floor((now - last) / 20))
    last += n * 20
    for (let i = 0; i < n; i++) {
      frame++
      const due = Math.floor(frame / 4.4)
      if (due > ticks) {
        ticks = due
        for (const r of running) r.screen.update(r.state)
      }
      for (const l of letters) {
        l.letter.update(1)
        l.frames++
        // Once back in play, again after a second
        if (l.letter.done && l.frames > 50) {
          l.letter.start(l.officer, l.rank)
          l.frames = 0
        } else if (!l.letter.done) l.frames = 0
      }
    }
    for (const r of running) drawTerminal(r.canvas.getContext('2d') as CanvasRenderingContext2D, r.screen)
    for (const l of letters) {
      drawTerminal(l.context, l.under)
      l.letter.draw(l.context)
      l.status.textContent = l.letter.done ? 'play' : l.letter.name
    }
    requestAnimationFrame(step)
  }
  requestAnimationFrame(step)

  // ---- The checks against the emulator's screenshots
  const pixels = async (url: string) => {
    const image = await load(url)
    const c = document.createElement('canvas')
    c.width = 320
    c.height = 200
    const g = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
    g.drawImage(image, 0, -25)
    return g.getImageData(0, 0, 320, 200).data
  }
  // The differing pixels in a rectangle; with `map`, a picture of them (the emulator's screen, differences white)
  const compare = (got: Uint8ClampedArray, want: Uint8ClampedArray, x0: number, y0: number, x1: number, y1: number, map = false): Difference => {
    const first: number[][] = []
    let n = 0
    const marks = map ? new ImageData(new Uint8ClampedArray(want), 320, 200) : null
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * 320 + x) * 4
        if (got[i] !== want[i] || got[i + 1] !== want[i + 1] || got[i + 2] !== want[i + 2]) {
          n++
          if (first.length < 6) first.push([x, y])
          if (marks) marks.data.set([255, 255, 255, 255], i)
        }
      }
    }
    if (marks) {
      const c = document.createElement('canvas')
      c.width = 320
      c.height = 200
      ;(c.getContext('2d') as CanvasRenderingContext2D).putImageData(marks, 0, 0)
      return { n, first, map: c.toDataURL() }
    }
    return { n, first }
  }
  const scratch = document.createElement('canvas')
  scratch.width = 320
  scratch.height = 200
  const sg = scratch.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D

  page.verify = async (name, url, map = false) => {
    const want = await pixels(url)
    const screen = terminal(CASES[name])
    let best: { row: number, view: Difference, screen: Difference } | null = null
    for (let row = 0; row < 32; row++) {
      screen.counter = row
      drawTerminal(sg, screen)
      const got = sg.getImageData(0, 0, 320, 200).data
      // The view (the terminal) and the whole screen (the HUD's moving parts are not drawn here)
      const view = compare(got, want, 32, 7, 288, 135, map)
      if (!best || view.n < best.view.n) best = { row, view, screen: compare(got, want, 0, 0, 320, 200) }
    }
    // (set by the first row)
    const b = best!
    return { name, text: screen.status.number, status: screen.status.text, row: b.row, view: b.view.n, first: b.view.first, screen: b.screen.n, map: b.view.map }
  }
  page.verifyLetter = async (officer, rank, url, map = false) => {
    const want = await pixels(url)
    const letter = new PromotionLetter(images, data, fonts, messages, document, {})
    letter.start(officer, rank)
    letter.update(65 + 12 + 49)
    sg.fillStyle = '#000000'
    sg.fillRect(0, 0, 320, 200)
    letter.draw(sg)
    const got = sg.getImageData(0, 0, 320, 200).data
    const all = compare(got, want, 0, 0, 320, 200, map)
    return { officer, rank, phase: letter.name, differ: all.n, first: all.first, map: all.map }
  }
  // A picture taken during the fade up ('in') or the fade on leaving ('leaving'): the frame of that part that
  // matches best
  page.verifyFade = async (officer, rank, url, phase, split = 142) => {
    const want = await pixels(url)
    const letter = new PromotionLetter(images, data, fonts, messages, document, {})
    letter.start(officer, rank)
    while (letter.name !== phase) {
      if (letter.name === 'waiting') letter.input('click')
      else letter.update(1)
    }
    let best: { frame: number, differ: number, first: number[][], map?: string } | null = null
    const parts: string[] = []
    for (let f = 0; letter.name === phase; f++) {
      sg.fillStyle = '#000000'
      sg.fillRect(0, 0, 320, 200)
      letter.draw(sg)
      const got = sg.getImageData(0, 0, 320, 200).data
      const all = compare(got, want, 0, 0, 320, 200, true)
      parts.push([f, compare(got, want, 0, 0, 320, split).n, compare(got, want, 0, split, 320, 200).n].join(' '))
      if (!best || all.n < best.differ) best = { frame: f, differ: all.n, first: all.first, map: all.map }
      letter.update(1)
    }
    return Object.assign({ phase, rank, parts: parts.join(', ') }, best)
  }
  // (every case has a zone)
  page.statusOf = (name) => new TerminalStatus({ zones: data.terminal.zones, messages }).of(CASES[name].zone as number, CASES[name].zone as number, CASES[name])
  page.cases = Object.keys(CASES)
  page.ready = true
}

main()
