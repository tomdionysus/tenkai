// The outside (notes/outside.md): the officer in his spacesuit over the station's roof, out through an airlock
// and back through any of them (the original let him back only through the one he left by). The view is the same map; he flies with a jetpack (screen-relative,
// eight directions, stepped velocity), his suit has power, oxygen and spray fluid, and the spray kills aliens
// still eating through the hull. Everything here replaces his movement script while he is out.

// Joystick index: 0 none, 1 up, 2 down, 3 left, 4 up-left, 5 down-left, 6 right, 7 up-right, 8 down-right
// Target velocity per index, world units a tick: 8 is 16 screen pixels
import { Snapshot } from './Snapshot.ts'
import type { Copied } from './Snapshot.ts'
import type { Emit, MapPoint, OutsideData, StickInput } from './types.ts'

const TARGET = [[0, 0], [8, 8], [-8, -8], [4, -4], [8, 0], [0, -8], [-4, 4], [0, 8], [-8, 0]]
// The facing it turns towards: 0 up, 1 up-right, 2 right, 3 down-right, 4 down, 5 down-left, 6 left, 7
// up-left
const FACE: (number | null)[] = [null, 0, 4, 6, 7, 5, 2, 1, 3]
// Suit frames by facing (+128 mirrored) and the bobbing heights
const FRAMES = [0x12, 0x93, 0x94, 0x16, 0x15, 0x96, 0x14, 0x13]
const BOB = [34, 34, 34, 33, 33, 32, 31, 31, 30, 30, 30, 31, 31, 32, 33, 33]
// 2 a tick straight ahead on screen, by facing
const AHEAD = [[2, 2], [0, 2], [-2, 2], [-2, 0], [-2, -2], [0, -2], [2, -2], [2, 0]]
// The spray nozzle and the jet from the officer, by facing
const NOZZLE = [[-4, 4, 27], [0, 14, 12], [-6, 6, 18], [-14, 0, 26], [-4, 5, 12], [0, 1, 11], [-2, 2, 20], [-1, 0, 27]]
const JET = [[-4, 4, 22], [0, 6, 12], [-2, 2, 18], [-6, 0, 26], [-4, 4, 13], [0, 9, 11], [-6, 6, 20], [-8, 1, 27]]
// The spray's catch rectangle from the officer, by facing (X1, X2, Y1, Y2). Facing 2 is empty in the
// original (X1 > X2: spraying to the right catches nothing), kept as it is
const CATCH = [[4, 24, 4, 24], [-8, 8, 16, 32], [-3, -8, 8, 36], [-36, -8, -8, 8], [-36, -8, -36, -8], [-8, 8, -36, -8], [8, 24, -24, -12], [8, 36, -8, 8]]

/** An alien record as the spray sees it: its state, its body, and its entity. */
export interface SprayedAlien {
  state: number
  body: MapPoint
  entity: { state: number }
}

/** What the outside is given. */
export interface OutsideGame {
  project (x: number, y: number, z: number): MapPoint
  toWorld (sx: number, sy: number, z: number): MapPoint
  random: { next (): number }
  emit: Emit
  aliens: { records: (SprayedAlien | null)[] }
}

/** The officer's body outside. */
export interface OutsideBody {
  x: number
  y: number
  z: number
}

/** A drop of spray: where it is and goes, how long it lingers once landed, its colour and wobble. */
export interface SprayParticle {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  linger: number
  landed: boolean
  wobble?: { axis: 'x' | 'y', sign: number }
  colour?: number
}

/** A dash of the jet. */
export interface JetDash {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  life: number
  slot: number
}

/** The camera outside: the view's origin and the X it is heading for. */
export interface OutsideScroll {
  x: number
  y: number
  target: number
}

/** What the outside saves of itself, and whether the officer has been out. */
export type OutsideSnapshot = ReturnType<Outside['snapshot']>

export class Outside {
  declare data: OutsideData
  declare game: OutsideGame
  declare active: boolean
  declare particles: (SprayParticle | null)[]
  declare jet: (JetDash | null)[]
  /** The airlock he went out by, or came back in by. */
  declare stop: number
  /** His body, once he has been out. */
  declare body: OutsideBody
  declare zone: number
  /** Power, oxygen and spray fluid. */
  declare suit: number[]
  declare vx: number
  declare vy: number
  declare facing: number
  declare drifting: boolean
  declare lowering: boolean
  declare dead: boolean
  declare struggle: number
  declare bob: number
  declare index: number
  declare frame: number
  declare height: number
  declare scroll: OutsideScroll

  /** The frame of a death's struggle outside with d ticks left of 96 (the original's struggle script, approximated: $13 twice, then $18/$19 in turns, $1A at the end; floating as $1B after). */
  static struggleFrame (d: number): number {
    return d >= 94 ? 0x13 : d <= 3 ? 0x1a : (Math.floor(d / 4) & 1 ? 0x18 : 0x19)
  }

  /**
   * @param data outside.json (stars, arrow, reentry)
   * @param game { project(x, y, z), toWorld(sx, sy, z), random, emit(name, data), aliens }
   */
  constructor (data: OutsideData, game: OutsideGame) {
    this.data = data
    this.game = game
    this.active = false
    this.particles = []
    this.jet = []
  }

  /** Out through airlock `stop`: the suit full, zone by deck, drifting out 28 ticks. */
  exit (body: OutsideBody, stop: number, scroll: MapPoint): void {
    this.active = true
    this.stop = stop
    this.body = body
    this.zone = body.z > 512 ? 39 : 40
    this.suit = [210, 210, 210]
    this.vx = 0
    this.vy = 0
    this.facing = 1
    this.drifting = true
    this.lowering = false
    this.dead = false
    this.struggle = 0
    this.bob = 0
    this.index = 0
    this.frame = FRAMES[1]
    this.height = 34
    this.particles = []
    this.jet = []
    this.scroll = { x: scroll.x, y: scroll.y, target: scroll.x }
  }

  /** The joystick index from the screen directions held. */
  static index (up?: boolean, down?: boolean, left?: boolean, right?: boolean): number {
    const v = up ? 1 : down ? 2 : 0
    const h = left ? 1 : right ? 2 : 0
    return [[0, 3, 6], [1, 4, 7], [2, 5, 8]][v][h]
  }

  /**
   * One tick of the officer outside, instead of his movement script: drifting out, lowering back in, or flying.
   * `keys` is { up, down, left, right, fire }. Returns 'in' when he has been lowered into the airlock.
   */
  tick (keys: Partial<StickInput>, ticks: number): 'in' | null {
    const b = this.body
    const g = this.game
    if (this.dead) return this.dying()
    if (this.drifting) {
      // The movement script for leaving a hatch: up out of it, Z + 2 and Y + 1 a tick, facing 1, until Z & 127 = 56
      b.z += 2
      b.y += 1
      this.facing = 1
      this.frame = FRAMES[1]
      if ((b.z & 127) === 56) this.drifting = false
      return null
    }
    if (this.lowering) {
      // Down into the hatch: Z - 4 and Y - 1 a tick, facing 5, until Z & 127 = 0
      b.z -= 4
      b.y -= 1
      this.facing = 5
      this.frame = FRAMES[5]
      if ((b.z & 127) === 0) {
        this.active = false
        this.lowering = false
        return 'in'
      }
      return null
    }
    // The jetpack: no thrust and no turning without power
    this.index = this.suit[0] > 0 ? Outside.index(keys.up, keys.down, keys.left, keys.right) : 0
    if (this.index) g.emit('sound', { id: 0x20, channel: 1 })
    // On even ticks each axis of the velocity steps 1 towards the stick's target
    if (!(ticks & 1)) {
      const [tx, ty] = TARGET[this.index]
      this.vx += Math.sign(tx - this.vx)
      this.vy += Math.sign(ty - this.vy)
    }
    // Turning one 45-degree step a tick, the short way round
    if (this.index) {
      const d = ((FACE[this.index] ?? 0) - this.facing) & 7
      if (d) this.facing = (this.facing + (d <= 4 ? 1 : -1)) & 7
    }
    // Moving, within the map: screen x 0..4064, y 24..2044 (the velocity is kept against an edge)
    b.x += this.vx
    b.y += this.vy
    const p = g.project(b.x, b.y, b.z)
    const sx = Math.max(0, Math.min(4064, p.x))
    const sy = Math.max(24, Math.min(2044, p.y))
    if (sx !== p.x || sy !== p.y) {
      const w = g.toWorld(sx, sy, b.z)
      b.x = Math.round(w.x)
      b.y = Math.round(w.y)
    }
    // Upper (39) or lower (40) by screen height; changing over moves the deck-relative coordinates only
    const zone = sy < (sx <= 2048 ? 912 : 1168) ? 39 : 40
    if (zone !== this.zone) {
      const s = zone === 39 ? 1 : -1
      b.z += 896 * s
      b.x -= 448 * s
      b.y -= 448 * s
      this.zone = zone
    }
    // Back in through any airlock (types 20-27: X1 < X <= X2, Y1 < Y <= Y2), which becomes his stop: the hatch
    // sequence in is that airlock's
    for (const r of this.data.reentry[this.zone]) {
      if (b.x > r.x1 && b.x <= r.x2 && b.y > r.y1 && b.y <= r.y2 && !this.lowering) {
        this.stop = r.type - 16
        g.emit('sound', { id: 0x0d, channel: 1 })
        this.vx = 0
        this.vy = 0
        b.x = ((r.x1 + r.x2) >> 1) & ~3
        b.y = r.y2 + 8
        this.lowering = true
      }
    }
    this.frame = FRAMES[this.facing]
    // Bobbing while not thrusting: the suit frames' height cycles over 16 ticks
    if (!this.index) this.bob = (this.bob + 1) & 15
    this.height = BOB[this.bob]
    // Breathing, every 64 ticks
    if ((ticks & 63) === 0) g.emit('sound', { id: 3, channel: 2 })
    if ((ticks & 63) === 32) g.emit('sound', { id: 4, channel: 2 })
    return null
  }

  // Every 16 ticks: power -3 while a direction is held, oxygen -2; messages at the exact values;
  // oxygen out is death
  drain (ticks: number): void {
    if (this.drifting || this.lowering || this.dead || (ticks & 15)) return
    const s = this.suit
    const g = this.game
    if (this.index) s[0] = Math.max(0, s[0] - 3)
    s[1] = Math.max(0, s[1] - 2)
    if (s[0] === 96) g.emit('message', { id: 35 })
    if (s[0] === 24) g.emit('message', { id: 36 })
    if (s[1] === 120) g.emit('message', { id: 38 })
    if (s[1] === 48) g.emit('message', { id: 39 })
    if (s[1] === 0) this.die()
  }

  die (): void {
    this.dead = true
    this.vx = 0
    this.vy = 0
    this.struggle = 96
    this.game.emit('suit dead')
  }

  // 96 ticks of struggle, choking (samples $81 and $82), then the death tune, floating as frame $1B
  dying (): null {
    const g = this.game
    if (this.struggle > 0) {
      const d = --this.struggle
      this.frame = Outside.struggleFrame(d)
      if ((d & 31) === 0 && d) g.emit('sound', { id: 0x81, channel: 3 })
      if ((d & 31) === 16) g.emit('sound', { id: 0x82, channel: 3 })
      if (d === 3) this.body.z += 3
      if (d === 0) {
        this.body.z += 2
        g.emit('tune', 2)
      }
    } else this.frame = 0x1b
    return null
  }

  /**
   * The spray and the jet, each tick after movement: spray particles while fire is held and
   * the fluid lasts, landing on the hull at the officer's Z - 8; the first landed one sets the catch rectangle,
   * and aliens on the hull (state 1) in it die.
   */
  sprayTick (fire: boolean, ticks: number): void {
    if (!this.active) return
    const g = this.game
    const rnd = () => g.random.next()
    const b = this.body
    const s = this.suit
    if (fire && !this.dead && !this.drifting && !this.lowering) {
      if (s[2] > 0 && (ticks & 3) === 0) {
        s[2]--
        if (s[2] === 96) g.emit('message', { id: 41 })
        if (s[2] === 24) g.emit('message', { id: 42 })
      }
      if (s[2] > 0) {
        let budget = 7
        for (let slot = 0; slot < 64 && budget > 0; slot++) {
          if (this.particles[slot]) continue
          budget--
          const [nx, ny, nz] = NOZZLE[this.facing]
          const [ax, ay] = AHEAD[this.facing]
          const p: SprayParticle = { x: b.x + nx, y: b.y + ny, z: b.z + nz, vx: ax + this.vx, vy: ay + this.vy, vz: (slot & 7) + 2 + (rnd() & 3), linger: 0, landed: false }
          const w = rnd() & 3
          if (w >= 2) p.wobble = { axis: w === 2 ? 'x' : 'y', sign: rnd() & 8 ? -1 : 1 }
          p.colour = rnd() & 3
          p.linger = p.colour
          this.particles[slot] = p
          g.emit('sound', { id: 0x10, channel: 1 })
        }
      }
    }
    let catchRect: number[] | null = null
    for (let slot = 0; slot < 64; slot++) {
      const p = this.particles[slot]
      if (!p) continue
      if (p.landed) {
        if (p.linger-- <= 0) this.particles[slot] = null
        else if (!catchRect) catchRect = this.catchRect()
        continue
      }
      p.x += p.vx
      p.y += p.vy
      if (p.wobble && (ticks & 3) === 0) p[p.wobble.axis] += p.wobble.sign
      if (p.vz < 0) p.z += p.vz
      p.vz -= 3
      if (p.z <= b.z - 8) {
        p.z = b.z - 8
        p.landed = true
        if (!catchRect) catchRect = this.catchRect()
      }
    }
    if (catchRect) {
      for (const r of g.aliens.records) {
        if (!r || r.state !== 1) continue
        const { x, y } = r.body
        if (x >= catchRect[0] && x <= catchRect[1] && y >= catchRect[2] && y <= catchRect[3]) {
          r.state = 5
          r.entity.state = 5
          g.emit('sound', { id: 6, channel: 0 })
        }
      }
    }
    // The jet: while thrusting, each free slot of 16 starts a dash with chance 1/8, behind his back, for 9 ticks
    for (let slot = 0; slot < 16; slot++) {
      const j = this.jet[slot]
      if (j) {
        j.x += j.vx
        j.y += j.vy
        if (--j.life <= 0) this.jet[slot] = null
      } else if (this.index && !this.dead && (rnd() & 7) === 0) {
        const [jx, jy, jz] = JET[this.facing]
        const [bx, by] = AHEAD[(this.facing + 4) & 7]
        this.jet[slot] = { x: b.x + jx, y: b.y + jy, z: b.z + jz + (rnd() % 3) - 1, vx: bx, vy: by, life: 9, slot }
      }
    }
  }

  catchRect (): number[] {
    const [x1, x2, y1, y2] = CATCH[this.facing]
    const b = this.body
    return [b.x + x1, b.x + x2, b.y + y1, b.y + y2]
  }

  /**
   * The camera outside: vertically it follows (screen y - 96, 0..1920); across, a new target only when
   * he is 88 pixels from the scroll, then 8 a tick towards it (16 when far). Returns the view origin.
   */
  camera (): MapPoint {
    const p = this.game.project(this.body.x, this.body.y, this.body.z)
    const c = this.scroll
    if (!this.dead) c.y = Math.max(0, Math.min(1920, p.y - 96))
    const t = Math.max(0, p.x - 120) & ~7
    if (Math.abs(c.x - t) >= 88) c.target = t
    const d = c.target - c.x
    if (d < 0) c.x -= d < -8 ? 16 : 8
    else if (d > 0) c.x += d > 16 ? 16 : 8
    c.x = Math.max(0, Math.min(3840, c.x))
    return { x: c.x, y: c.y }
  }

  /** The outside's state as plain data (the officer's body is the officer's own). */
  snapshot (): Copied<Outside, 'data' | 'game' | 'body'> & { hasBody: boolean } {
    return Object.assign(Snapshot.copy<Outside, 'data' | 'game' | 'body'>(this, ['data', 'game', 'body']), { hasBody: !!this.body })
  }

  /** Puts the outside back as a snapshot says, about the officer's `body` once he has been out. */
  restore (s: OutsideSnapshot, body: OutsideBody): void {
    Object.assign(this, Snapshot.copy(s, ['hasBody']), { body: s.hasBody ? body : undefined })
  }
}
