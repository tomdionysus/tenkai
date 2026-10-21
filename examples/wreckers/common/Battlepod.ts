// The Battlepod (notes/battlepod.md): a pod on a tether hanging from the hull, seen from outside, that pulls the
// spores of its bay's sector into its nozzle with a beam of shrinking rings. Nothing out there can hurt it. It
// replaces the station view while it runs (the original's drawing step runs the pod instead); the station goes
// on underneath.
//
// Per tick: background() in the camera's place (the starfield, which draws random numbers), then tick() in the
// drawing step (input and movement, the tether, spores and catching, the nozzle, the beam). What a tick draws is
// kept and shown until the next.
//
// Coordinates are the screen's (320 wide); the view window is x 32-287, y 7-134. The pod's state is not reset
// on entry: a later flight starts where the last one docked.

import { Snapshot } from './Snapshot.ts'
import type { Copied } from './Snapshot.ts'
import type { BattlepodData } from './types.ts'

const CENTRE = 152
const ANCHOR = [152, 20]
const BALL = 8
const SPORE = 9 // first spore frame in the sheet
const STAR = 8 // colour index
const BEAM = [14, 14, 13, 13, 13, 12, 12, 11] // the beam's colours, by dot

/** A spore as the pod sees it: its bay's side, where it is, and whether the beam holds it. */
export interface BattlepodSpore {
  side: number
  x: number
  y: number
  held?: boolean
}

/** What the pod is given. */
export interface BattlepodGame {
  random: { next (): number }
  aliens: { spores: BattlepodSpore[] }
  sound: (id: number, channel: number) => void
}

/** A dot or sprite drawn: x, y and a frame or colour. */
export type PodMark = [number, number, number]

/** What the last tick drew: the stars (x, y), the spores, the tether and pod, and the beam's dots. */
export interface PodDrawing {
  stars: [number, number][]
  spores: PodMark[]
  sprites: PodMark[]
  beam: PodMark[]
}

/** What the pod saves of itself (its drawing, stars and trail sent only to its pilot). */
export type BattlepodSnapshot = ReturnType<Battlepod['snapshot']>

export class Battlepod {
  declare data: BattlepodData
  declare game: BattlepodGame
  declare x: number
  declare y: number
  declare facing: number
  declare next: number
  declare trail: number[][]
  declare phase: number
  declare lockout: number
  declare hold: number
  declare nozzle: { x: number, y: number }
  declare stars: number[][]
  declare active: boolean
  declare bay: number
  declare pilot?: number
  declare fire: boolean
  declare drawn: PodDrawing

  /**
   * @param data battlepod.json
   * @param game { random (next()), aliens (spores), sound(id, channel) }. The hum,
   *   which the beam retunes, is the client's (src/PodHum.ts), from `active` and `fire`
   */
  constructor (data: BattlepodData, game: BattlepodGame) {
    this.data = data
    this.game = game
    const s = data.start
    this.x = s.x
    this.y = s.y
    this.facing = s.facing
    this.next = s.facing
    this.trail = s.trail.map((p) => p.slice())
    this.phase = s.phase
    this.lockout = s.lockout
    this.hold = s.hold
    this.nozzle = { x: s.x + data.nozzle[s.facing][0], y: s.y + data.nozzle[s.facing][1] }
    this.stars = data.stars.map((t) => t.slice())
    this.active = false
    this.bay = 0
    this.fire = false
    this.drawn = { stars: [], spores: [], sprites: [], beam: [] }
  }

  /** Into the pod from bay `bay` (0-3), flown by officer `pilot`: the bay doors' branch of the station rules. */
  enter (bay: number, pilot = 0): void {
    this.active = true
    this.bay = bay
    this.pilot = pilot
    this.fire = false
  }

  // ---- The starfield: the stars, before the pod's own update

  background (): void {
    const d = this.data
    const sine = (a: number): number => a >= 0 ? d.sine[a % 360] : d.sineBefore[90 + a]
    const hi = (v: number, r: number): number => Math.floor(v * r / 65536)
    const points: [number, number][] = []
    for (const s of this.stars) {
      const [a, r] = s
      const x = 160 + hi(sine(a), r)
      const y = 71 + hi(sine(a - 90), r)
      if (x <= 32 || x >= 288 || y <= 32 || y >= 135) {
        s[1] = 7 + (this.game.random.next() & 15)
        s[2] = 7 + (this.game.random.next() & 15)
        continue
      }
      points.push([x, y])
      s[1] = (s[1] + s[2]) & 0xffff
    }
    this.drawn.stars = points
  }

  // ---- One pod update. `stick` is the joystick's bits (1 up, 2 down, 4 left, 8 right), `button` fire,
  // `t` the main loop's counter. Returns 'dock' when the pod docks.

  tick (stick: number, button: boolean, t: number): 'dock' | null {
    const d = this.data
    // Input, movement, turning, docking
    this.fire = button
    let j = stick
    if (this.lockout > 0) {
      this.lockout--
      j = 0
    }
    const [dx, dy, aim] = d.stick[j]
    this.x = Math.max(96, Math.min(208, this.x + dx))
    const ny = this.y + dy
    if (ny <= 21) {
      this.hold = j === 1 ? (this.hold + 1) & 0xff : 0
      if (this.x < CENTRE) this.x++
      else if (this.x > CENTRE) this.x--
    } else {
      this.y = ny
      if (ny > 96) this.lockout = 15
    }
    const target = this.hold > 24 ? 0 : aim
    let diff = (this.facing - target) << 24 >> 24
    let facing = this.facing
    if (diff) {
      let s = 1
      if (diff < 0) {
        diff = -diff
        s = -1
      }
      facing = (diff < 4 ? facing - s : facing + s) & 7
    }
    this.next = facing
    const dock = this.hold > 56 && facing === 0
    if (dock) this.hold = 0

    // The trail of the pod's last positions, the tether's links, and the wobble while not holding up
    this.trail.shift()
    this.trail.push([this.x, this.y])
    const sprites: PodMark[] = [[ANCHOR[0], ANCHOR[1], BALL]]
    for (let i = 1; i <= 9; i++) {
      const [tx, ty] = this.trail[i]
      let lx = tx >= CENTRE ? CENTRE + Math.floor((tx - CENTRE + 5) / 10) * i : CENTRE - Math.floor((CENTRE - tx + 5) / 10) * i
      const ly = 20 + Math.floor((ty - 20 + 5) / 10) * i
      if (this.hold <= 24) lx += d.wobble[(t & 31) + i - 1]
      sprites.push([lx, ly, BALL])
    }
    if (this.hold <= 24) this.x += d.wobble[(t & 31) + 9]

    // The catch box from last tick's nozzle and facing; spores of this bay's side in the box are held
    // and pulled 4 units an axis a tick into the nozzle, where they are destroyed (15 points)
    const spores: PodMark[] = []
    let box: { cx: number, cy: number, x0: number, x1: number, y0: number, y1: number } | null = null
    if (this.fire) {
      const cx = ((this.nozzle.x - 16) >> 1) + 56
      const cy = ((256 - this.nozzle.y) >> 1) - 4
      const [x0, x1, y0, y1] = d.catchBox[this.facing]
      box = { cx, cy, x0: cx + x0, x1: cx + x1, y0: cy + y0, y1: cy + y1 }
    }
    for (const s of this.game.aliens.spores.slice()) {
      if (s.side !== this.bay || s.x < 57 || s.x > 191) continue
      let frame = 4
      if (box && s.x >= box.x0 && s.x <= box.x1 && s.y >= box.y0 && s.y <= box.y1) {
        s.held = true
        let k = 0
        const py = box.cy - s.y
        if (py >= 8) {
          s.y += 4
          k = 6
        } else if (py <= -8) {
          s.y -= 4
          k = 3
        } else s.y = box.cy & 0xff
        const px = box.cx - s.x
        if (px >= 8) {
          s.x += 4
          k += 1
        } else if (px <= -8) {
          s.x -= 4
          k += 2
        } else {
          s.x = box.cx
          if (k === 0) {
            this.catch(s)
            continue
          }
        }
        frame = d.sporeFrames[k]
      }
      // Drawn with its top-left at (2x - 96, 247 - 2y) only while 0 <= 256 - 2y <= 144 (y 56-128: from below
      // the window's bottom to above its top); draw() clips it to the window as the original does
      const below = 256 - 2 * s.y
      if (below >= 0 && below <= 144) spores.push([2 * s.x - 96, 247 - 2 * s.y, frame])
    }

    // The nozzle by the new facing, then the pod body and the nozzle
    this.facing = this.next
    this.nozzle = { x: this.x + d.nozzle[this.facing][0], y: this.y + d.nozzle[this.facing][1] }
    sprites.push([this.x, this.y, BALL])
    sprites.push([this.nozzle.x, this.nozzle.y, this.facing])

    // While firing, rings of dots shrinking toward the pod
    const beam: PodMark[] = []
    if (this.fire) {
      const [ox0, oy0] = d.beamOrigin[this.facing]
      const ox = this.x + ox0
      const oy = this.y + oy0
      this.phase = (this.phase - 1) & 7
      const Q = d.quarterSine
      for (let r = 8 + this.phase; r < 52; r += 8) {
        d.arcs[this.facing].forEach(([a0, step, ys, xs], arc) => {
          for (let i = 0; i < 8; i++) {
            const a = a0 + step * i
            const x = ox + (xs ? -1 : 1) * ((Q[90 - a] * r) >> 8)
            const y = oy + (ys ? -1 : 1) * ((Q[a] * r) >> 8)
            if (x > 32 && x < 288 && y >= 8 && y < 135) beam.push([x, y, BEAM[arc ? i : 7 - i]])
          }
        })
      }
    }
    this.drawn.spores = spores
    this.drawn.sprites = sprites
    this.drawn.beam = beam
    return dock ? 'dock' : null
  }

  catch (s: BattlepodSpore): void {
    const list = this.game.aliens.spores
    list.splice(list.indexOf(s), 1)
    this.game.sound(0x13, 0)
  }

  /** Back to the station. */
  dock (): void {
    this.active = false
  }

  /**
   * The pod's screen as the last tick drew it, in the view window: the hull strip, black space, the stars,
   * the spores, the tether and pod, the beam. `sheet` is battlepod.png.
   */
  draw (context: CanvasRenderingContext2D, sheet: CanvasImageSource): void {
    const pal = this.data.palette
    context.save()
    context.beginPath()
    context.rect(32, 7, 256, 128)
    context.clip()
    context.drawImage(sheet, 0, 16, 256, 16, 32, 7, 256, 16)
    context.fillStyle = pal[0]
    context.fillRect(32, 23, 256, 112)
    context.fillStyle = pal[STAR]
    for (const [x, y] of this.drawn.stars) context.fillRect(x, y, 1, 1)
    // Spores, cut exactly at the window's four edges (as the original: rows above row 7 skipped, rows past 134 not
    // drawn; at x < 64 units only the sprite's right word, at x > 184 only its left, each to the pixel)
    for (const [x, y, f] of this.drawn.spores) context.drawImage(sheet, (SPORE + f) * 16, 0, 16, 16, x, y, 16, 16)
    context.restore()
    // The tether and pod are drawn without clipping
    for (const [x, y, f] of this.drawn.sprites) context.drawImage(sheet, f * 16, 0, 16, 16, x, y, 16, 16)
    for (const [x, y, c] of this.drawn.beam) {
      context.fillStyle = pal[c]
      context.fillRect(x, y, 1, 1)
    }
  }

  snapshot (): Copied<Battlepod, 'data' | 'game'> {
    return Snapshot.copy<Battlepod, 'data' | 'game'>(this, ['data', 'game'])
  }

  restore (s: Partial<BattlepodSnapshot>): void {
    Object.assign(this, Snapshot.clone(s))
  }
}
