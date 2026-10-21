// The game control menu (src/GameMenu.ts) and the battlepod long range scanner (src/Scanner.ts) on their own. The menu
// runs at the pace of the original's short path (a pass every 3 or 4 frames; here every 4) with the game's
// callbacks stood in for: RAM save and load kept in the page, the disk's save and load the browser's own (a file
// downloaded, a file picked: one that is not a save shows DISK READ ERROR), the high scores likewise. The scanner
// runs a tick every 4 frames over a little sky of spores launched and moved as the original's waves do, on
// all four sides.
//
// window.verifyPicture(picture) redraws one of tools/menu_scanner_verify.py's pictures from the original's state
// and counts the pixels that differ from the emulator's screen (tools/menu_scanner_probe.ts).

import { GameMenu, ERRORS } from './GameMenu.ts'
import { Scanner } from './Scanner.ts'
import type { ScannerSpore } from './Scanner.ts'
import type { MenuData, MessagesData, ScannerData, ScreenResult, TerminalsData } from '../common/types.ts'

/** What a screen's step gave, or the page's own note of a click on nothing. */
type Shown = ScreenResult | { sounds: never[], nothing: number[] } | null

/** A picture of tools/menu_scanner_verify.py: the emulator's screen (palette numbers, base64) and its state. */
interface VerifyPicture {
  tick: number
  mode: number
  screen: string
  /** The menu's: the actions replayed, its counter, its text list and icons, its group. */
  actions: (['click', number, number] | ['key', string] | ['error', number])[]
  counter: number
  texts: number[]
  icons: number[]
  group: number
  /** The scanner's: its state, the spore table and the sounds started. */
  pod: number
  crossY: number
  crossX: number
  target: number
  latch: number
  table: number[]
  sounds: [number, number][]
}

/** What the page leaves on the window for whoever drives it. */
type TestWindow = Window & {
  demo?: { menu?: GameMenu, scanner?: Scanner, sky?: Sky }
  verifyPicture?: (pic: VerifyPicture) => unknown
  ready?: boolean
}

/** The little sky of spores the scanner shows. */
interface Sky {
  spores: ScannerSpore[]
  tick (): void
}

const page = window as TestWindow

const load = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image()
  image.onload = () => resolve(image)
  image.onerror = reject
  image.src = 'data/' + src
})

const log = (text: string) => {
  const el = document.getElementById('log') as HTMLElement
  el.textContent = (text + '\n' + el.textContent).slice(0, 4000)
}

// A canvas position from a mouse event, in the 320 by 200 frame
const at = (canvas: HTMLCanvasElement, event: MouseEvent) => {
  const r = canvas.getBoundingClientRect()
  return [Math.floor((event.clientX - r.left) * 320 / r.width), Math.floor((event.clientY - r.top) * 200 / r.height)]
}

// The callbacks of the page's stand-in game
function game (menu: GameMenu): Record<string, () => void> {
  let ram: { score: number } | null = null
  let score = 1250
  const highScores = [['TOM', 25000], ['CLASSIC', 12000]]
  const download = (name: string, data: unknown) => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  // The file picked, as JSON (anything: it may not be a save)
  const pick = (then: (d: { wreckers?: unknown, hiscores?: unknown[] } | null) => void) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'
    input.onchange = () => {
      const f = input.files && input.files[0]
      if (!f) return
      f.text().then((t) => {
        try {
          then(JSON.parse(t))
        } catch (e) {
          menu.report(ERRORS.DISK_READ)
          log('not a save file: DISK READ ERROR')
        }
      })
    }
    input.click()
  }
  return {
    newGame: () => { score = 0; log('NEW: score cleared, game over (the high score table)') },
    ramSave: () => { ram = { score }; log('RAM save: ' + JSON.stringify(ram)) },
    ramLoad: () => log(ram ? 'RAM load: ' + JSON.stringify(ram) : 'RAM load with no RAM save: a new game'),
    fileSave: () => { download('wreckers-save.json', { wreckers: 1, score }); log('file save: downloaded') },
    fileLoad: () => pick((d) => {
      if (!d || d.wreckers !== 1) {
        menu.report(ERRORS.DISK_READ)
        log('file load: not a save: DISK READ ERROR')
      } else log('file load: ' + JSON.stringify(d))
    }),
    hiscoreSave: () => { download('wreckers-hiscores.json', { hiscores: highScores }); log('high scores saved') },
    hiscoreLoad: () => pick((d) => {
      if (!d || !Array.isArray(d.hiscores)) {
        menu.report(ERRORS.DISK_READ)
        log('high scores: not a table: DISK READ ERROR')
      } else log('high scores loaded: ' + d.hiscores.length)
    })
  }
}

// A sky of spores: one launched one tick in 16 (side, direction 0-7, x 0-255, y 0), each moved by its direction's
// step, gone when y passes 127
function sky (directions: number[][]): Sky {
  const spores: ScannerSpore[] = []
  return {
    spores,
    tick () {
      if (Math.random() < 1 / 16 && spores.length < 64) spores.push({ side: Math.floor(Math.random() * 4), direction: Math.floor(Math.random() * 8), x: Math.floor(Math.random() * 256), y: 0 })
      for (const s of spores.slice()) {
        const [dx, dy] = directions[s.direction]
        s.x = (s.x + dx) & 0xff
        s.y += dy
        if (s.y >= 128) spores.splice(spores.indexOf(s), 1)
      }
    }
  }
}

async function main () {
  // The game's own data files, as the tools wrote them
  const [menuData, scannerData, terminals, messages] = await Promise.all(['menu', 'scanner', 'terminals', 'messages'].map((n) => fetch('data/' + n + '.json').then((r) => r.json()))) as [MenuData, ScannerData, TerminalsData, MessagesData]
  const [icons, small, large, corner, sheet, hud] = await Promise.all(
    ['screens-icons.png', 'font-small.png', 'font-large.png', 'screens-corner.png', 'terminals.png', 'hud.png'].map(load))
  const images = { icons, small, large, corner, sheet }

  // ---- the menu, running ----
  {
    const canvas = document.getElementById('menu') as HTMLCanvasElement
    const context = canvas.getContext('2d') as CanvasRenderingContext2D
    const menu = new GameMenu(images, menuData, terminals.sheet, messages)
    const callbacks = game(menu)
    const apply = (r: Shown, what: string) => {
      if (!r) return
      const fields = r as Record<string, unknown>
      const shown = Object.entries(r).filter(([k, v]) => k !== 'sounds' || (v as unknown[]).length).map(([k, v]) => k + ' ' + JSON.stringify(v)).join(', ')
      log('menu ' + what + ': ' + shown)
      for (const k of Object.keys(callbacks)) if (fields[k]) callbacks[k]()
      if (fields.quit) setTimeout(() => apply(menu.open(), 'reopened'), 1000)
    }
    apply(menu.open(), 'open')
    // ?keys=S (or SY, L, ...): keys pressed at the start, for a look at a state
    for (const k of new URLSearchParams(location.search).get('keys') || '') apply(menu.key(k), 'key ' + k)
    // ?error=5: an error reported, as after a failed load
    const error = Number(new URLSearchParams(location.search).get('error'))
    if (error) menu.report(error)
    canvas.addEventListener('mousedown', (event) => {
      const [x, y] = at(canvas, event)
      apply(menu.click(x, y) || { sounds: [], nothing: [x, y] }, 'click')
    })
    window.addEventListener('keydown', (event) => {
      if (document.activeElement && document.activeElement.id === 'scanner') return
      const r = menu.key(event.code)
      if (r) apply(r, 'key ' + event.code)
    })
    let frame = 0
    const step = () => {
      if (++frame % 4 === 0) menu.tick()
      context.drawImage(hud, 0, 0)
      menu.draw(context)
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
    page.demo = { menu }
  }

  // ---- the scanner, running ----
  {
    const canvas = document.getElementById('scanner') as HTMLCanvasElement
    const context = canvas.getContext('2d') as CanvasRenderingContext2D
    const scanner = new Scanner(images, scannerData, messages)
    const s = sky(scannerData.directions)
    const apply = (r: ScreenResult | null, what: string) => {
      if (!r) return
      const shown = Object.entries(r).filter(([k, v]) => k !== 'sounds' || (v as unknown[]).length).map(([k, v]) => k + ' ' + JSON.stringify(v)).join(', ')
      if (shown) log('scanner ' + what + ': ' + shown + ' (battlepod ' + scanner.pod + ')')
      if (r.quit) setTimeout(() => apply(scanner.open(), 'reopened'), 1000)
    }
    apply(scanner.open(), 'open')
    canvas.tabIndex = 0
    canvas.addEventListener('mousedown', (event) => {
      const [x, y] = at(canvas, event)
      apply(scanner.click(x, y), 'click')
    })
    canvas.addEventListener('keydown', (event) => apply(scanner.key(event.code), 'key ' + event.code))
    let frame = 0
    const step = () => {
      if (++frame % 4 === 0) {
        s.tick()
        apply(scanner.tick({ spores: s.spores }), 'tick')
      }
      context.drawImage(hud, 0, 0)
      scanner.draw(context)
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
    ;(page.demo as NonNullable<TestWindow['demo']>).scanner = scanner
    ;(page.demo as NonNullable<TestWindow['demo']>).sky = s
  }

  // ---- the check against the emulator (tools/menu_scanner_verify.py pictures) ----
  const palette = menuData.palette.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)))
  const compare = (pic: VerifyPicture, draw: (context: CanvasRenderingContext2D) => void) => {
    const screen = Uint8Array.from(atob(pic.screen), (c) => c.charCodeAt(0))
    const canvas = document.createElement('canvas')
    canvas.width = 320
    canvas.height = 135
    const context = canvas.getContext('2d') as CanvasRenderingContext2D
    const want = context.createImageData(320, 135)
    for (let i = 0; i < screen.length; i++) {
      const p = palette[screen[i]]
      want.data.set([p[0], p[1], p[2], 255], i * 4)
    }
    context.putImageData(want, 0, 0)
    draw(context)
    const got = context.getImageData(0, 0, 320, 135).data
    const differ: number[][] = []
    for (let i = 0; i < screen.length; i++) {
      if (got[i * 4] !== want.data[i * 4] || got[i * 4 + 1] !== want.data[i * 4 + 1] || got[i * 4 + 2] !== want.data[i * 4 + 2]) differ.push([i % 320, Math.floor(i / 320)])
    }
    return differ
  }

  // The menu: the actions replayed on a fresh menu, the counter as the original's, one pass
  const verifyMenu = (pic: VerifyPicture) => {
    const menu = new GameMenu(images, menuData, terminals.sheet, messages)
    menu.open()
    const results: (ScreenResult | null)[] = []
    for (const action of pic.actions) {
      if (action[0] === 'click') results.push(menu.click(action[1], action[2]))
      else if (action[0] === 'key') results.push(menu.key(action[1]))
      else if (action[0] === 'error') menu.report(action[1])
    }
    menu.counter = pic.counter
    menu.tick()
    const differ = compare(pic, (c) => menu.draw(c))
    // The lists against the original's: the text list's count and entries, the icons' looks
    const theirs = pic.texts
    const textsSame = theirs[0] === menu.count && menu.entries.slice(0, menu.count + 1).every((e, i) => e.text === theirs[1 + 3 * i] && (e.colour & 15) === (theirs[2 + 3 * i] & 15))
    const looks = menu.looks.map((n, i) => n === null ? (i === 10 ? 0xffff : 0xfffe) : n)
    const icons = pic.icons.filter((v, i) => i % 2 === 0).slice(0, 12)
    if (!menu.confirm) icons[11] = looks[11]
    const iconsSame = icons.every((v, i) => v === looks[i])
    return { tick: pic.tick, mode: pic.mode, differ: differ.length, first: differ.slice(0, 6), texts: textsSame, icons: iconsSame, group: [menu.group, pic.group], results }
  }

  // The scanner: its state and the spore table as the original's at the start of the scanner's drawing, one tick
  const verifyScanner = (pic: VerifyPicture) => {
    const scanner = new Scanner(images, scannerData, messages)
    scanner.open()
    Object.assign(scanner, { pod: pic.pod, crossY: pic.crossY, crossX: pic.crossX, target: pic.target, latch: !!pic.latch })
    const spores: ScannerSpore[] = []
    for (let i = 0; i < 64; i++) {
      const [side, direction, x, y] = pic.table.slice(4 * i, 4 * i + 4)
      if (side & 0x80) continue
      spores.push({ side, direction, x, y })
    }
    // (the scanner's tick always answers while it is open)
    const r = scanner.tick({ spores }) as ScreenResult
    const differ = compare(pic, (c) => scanner.draw(c))
    const beep = pic.sounds.some(([id, ch]) => id === 0x1e && ch === 0)
    return { tick: pic.tick, mode: pic.mode, differ: differ.length, first: differ.slice(0, 6), beep: [r.sounds.length > 0, beep], spores: spores.filter((s) => s.side === pic.pod).length }
  }

  page.verifyPicture = (pic) => pic.mode === 3 ? verifyScanner(pic) : verifyMenu(pic)
  page.ready = true
}

main()
