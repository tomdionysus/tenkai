import type { IndexedSheet, IndexedSurface } from '../../../index.ts'
import { Creature } from './Creature.ts'
import type { Camera } from './Place.ts'
import type { CreatureData, CreaturesData, PlaceCreaturesData } from './types.ts'

/** What a place's routine may look at and change: the creature, the camera, the game's own variables. */
export interface CreatureWorld {
  camera: Camera
  vars: Map<number, number>
}

/** One of a place's 68000 routines that its creatures' scripts call, written again: it may move the script on by
 * setting the creature's pc. */
export type Routine = (c: Creature, world: CreatureWorld) => void

/** What the hero is to the creatures: whether he ducks, is in the air or on a ladder, and his mace's ball when he
 * swings it (the original's units, and the swing's drop). */
export interface HeroToCreatures {
  ducking: boolean
  aloft: boolean
  ball: number | null
  drop: number
  hurt (damage: number): void
}

/**
 * The creatures of a place, as the original runs them (notes/creatures.md): twelve slots; groups spawned when the
 * camera meets their triggers; each creature's script run each frame up to a yield; drawn into playfield 2 behind the
 * foreground; touching the hero and hit by his mace. Positions are kept in the original's camera values.
 */
export class Creatures {
  static readonly SLOTS = 12
  static readonly SLOT_BYTES = 0x7a
  /** The first slot's address, which spawn commands and groups count from */
  static readonly FIRST_SLOT = 0x466
  /** Commands a creature may run in a frame before it is stopped (a script that never yields) */
  static readonly MOST_COMMANDS = 1000
  /** The screen's left edge in the creatures' x: x - camera x - SCREEN_X */
  static readonly SCREEN_X = 0x100
  /** The hero's box against a creature's place less the camera (notes/creatures.md, $667A) */
  static readonly TOUCH = { left: 0x18a, right: 0x196, top: 0x52, topDucking: 0x5f, bottom: 0x7f, bottomAloft: 0x79 }
  /** The mace's ball against a creature (the original's units, $43EAC) */
  static readonly HIT = { reach: -0x7c, edge: -0x74, below: 0x65, above: 0x5a }
  /** Frames a hit creature flashes; from this many left it shows solid */
  static readonly FLASH = 4
  static readonly FLASH_SOLID = 3
  /** The colour a flashing creature shows in */
  static readonly SOLID = 15

  declare commands: CreaturesData['commands']
  declare data: PlaceCreaturesData
  declare sheet: IndexedSheet
  declare routines: Map<number, Routine>
  declare slots: Creature[]
  /** The kill flags set: creatures killed are not spawned again */
  declare killed: Set<number>
  /** Playfield 2's colours 10 to 15 of the group spawned last, or null before any */
  declare colours: number[] | null
  declare vars: Map<number, number>
  /** Spawn definitions by address, for the command spawn */
  declare spawns: Map<number, CreatureData>
  /** Each frame's number in the sheet, by its address */
  declare frameNumbers: Map<number, number>

  constructor ({ commands, data, sheet, routines, spawns }: { commands: CreaturesData['commands'], data: PlaceCreaturesData, sheet: IndexedSheet, routines: Map<number, Routine>, spawns: Map<number, CreatureData> }) {
    this.commands = commands
    this.data = data
    this.sheet = sheet
    this.routines = routines
    this.spawns = spawns
    this.slots = Array.from({ length: Creatures.SLOTS }, () => new Creature())
    this.killed = new Set()
    this.colours = null
    this.vars = new Map()
    this.frameNumbers = new Map(Object.keys(data.frames).map((a, n) => [parseInt(a.slice(1), 16), n]))
  }

  /** One frame: each creature's script, then the groups the camera meets. */
  update (camera: Camera): void {
    const world: CreatureWorld = { camera, vars: this.vars }
    for (const c of this.slots) {
      if (c.used) this.run(c, world)
      if (c.flash > 0) c.flash--
    }
    this.spawn(camera)
  }

  /** The groups whose trigger the camera is at: their creatures into their slots. */
  spawn (camera: Camera): void {
    for (const g of this.data.groups) {
      if (!g.triggers.some((t) => t.x === camera.x && camera.y >= t.y[0] && camera.y < t.y[1])) continue
      let any = false
      g.creatures.forEach((d, k) => {
        const slot = this.slots[(g.slot - Creatures.FIRST_SLOT) / Creatures.SLOT_BYTES + k]
        if (!slot || slot.used || this.killed.has(d.kill)) return
        slot.start(d, d.x, d.y)
        any = true
      })
      if (any) this.colours = g.colours
    }
  }

  /** A command's name and length. */
  command (code: number): [string, number] {
    const c = this.commands['$' + code.toString(16)]
    if (!c) return ['', 2]
    let length = 2
    for (const kind of c[1]) length += kind === 'l' ? 4 : kind === 'b' ? 1 : 2
    return [c[0], length]
  }

  /** The size a frame's header gives, in the slot's units. */
  sized (c: Creature): void {
    if (c.mode < 0) return
    const f = this.data.frames['$' + c.frame.toString(16)]
    if (f) {
      c.w = f.w / 8
      c.h = f.h
    }
  }

  /** Run a creature's script up to a yield. */
  run (c: Creature, world: CreatureWorld): void {
    for (let n = 0; n < Creatures.MOST_COMMANDS && c.used; n++) {
      const at = c.pc
      const cmd = this.data.scripts['$' + at.toString(16)]
      if (!cmd) return
      const [code, a, b] = cmd
      const [name, length] = this.command(code)
      const next = at + length
      c.pc = next
      switch (name) {
        case 'call': {
          const r = this.routines.get(a)
          if (r) r(c, world)
          break
        }
        case 'flag0': c.flag = 0; break
        case 'flag1': c.flag = 1; break
        case 'move': c.x += a; c.y += b; break
        case 'frame+': c.frame = (c.frame + a) >>> 0; this.sized(c); break
        case 'frame': c.frame = a; this.sized(c); break
        case 'size': c.w = a >>> 16; c.h = a & 0xffff; break
        case 'goto': c.pc = a; break
        case 'countA': c.countA = a; break
        case 'countB': c.countB = a; break
        case 'waitA':
        case 'waitB': {
          const k = name === 'waitA' ? 'countA' : 'countB'
          if (c[k] === 0) {
            c[k] = a
            c.pc = at
            return
          }
          c[k]--
          if (c[k] > 0) {
            c.pc = at
            return
          }
          break
        }
        case 'loopA':
        case 'loopB': {
          const k = name === 'loopA' ? 'countA' : 'countB'
          c[k]--
          if (c[k] !== 0) c.pc = a
          break
        }
        case 'ground1': c.ground = true; break
        case 'ground0': c.ground = false; break
        case 'damage': c.damage = a & 0xff; break
        case 'damage0': c.damage = 0; break
        case 'mode1': c.mode = 1; break
        case 'mode0': c.mode = 0; break
        case 'mode-1': c.mode = -1; break
        case 'touch': c.touch = a; break
        case 'touch0': c.touch = 0; break
        case 'touchOnce': c.touch = -1; break
        case 'energy': c.energy = a & 0xff; break
        case 'chase': this.chase(c, world.camera); break
        case 'gosubA': c.returnA = next; c.pc = a; break
        case 'gosubB': c.returnB = next; c.pc = a; break
        case 'returnA': c.pc = c.returnA; break
        case 'returnB': c.pc = c.returnB; break
        case 'spawn': {
          const d = this.spawns.get(b)
          const slot = this.slots[a / Creatures.SLOT_BYTES]
          if (d && slot && !this.killed.has(d.kill)) slot.start(d, c.x + d.x, c.y + d.y)
          break
        }
        case 'kill':
          if (c.kill) this.killed.add(c.kill)
          c.free()
          return
        case 'killed':
          if (c.kill) this.killed.add(c.kill)
          break
        case 'yield':
          this.yielded(c, world.camera)
          return
        default:
          break
      }
    }
  }

  /** At a yield: removed at its x, or with the camera at one of its removal points (its kill flag set). */
  yielded (c: Creature, camera: Camera): void {
    const gone = c.x === c.removeAt || c.remove.some((r) => r.x === camera.x && camera.y >= r.y[0] && camera.y <= r.y[1])
    if (gone) {
      if (c.kill) this.killed.add(c.kill)
      c.free()
    }
  }

  /** One pixel towards the hero, in x and in y, from its middle. */
  chase (c: Creature, camera: Camera): void {
    const x = c.x + c.w * 4
    const y = c.y + (c.h >> 1)
    const tx = camera.x + 0x192
    const ty = camera.y + 0x60
    if (x > tx) c.x--
    else if (x < tx) c.x++
    if (y > ty) c.y--
    else if (y < ty) c.y++
  }

  /** The creatures touching the hero (their touch scripts started, their damage done), and the mace's ball hitting
   * them. */
  fight (camera: Camera, hero: HeroToCreatures): void {
    const T = Creatures.TOUCH
    const top = hero.ducking ? T.topDucking : T.top
    const bottom = hero.aloft ? T.bottomAloft : T.bottom
    for (const c of this.slots) {
      if (!c.used) continue
      const dx = c.x - camera.x
      const dy = c.y - camera.y
      if (dx <= T.right && dx >= T.left - c.w * 8 && dy <= bottom && dy >= top - c.h) {
        if (c.touch && c.touch !== -1 && c.damage) c.pc = c.touch
        if (c.damage) {
          hero.hurt(c.damage)
          if (c.touch) c.damage = 0
        }
      }
    }
    if (hero.ball === null) return
    const H = Creatures.HIT
    for (const c of this.slots) {
      if (!c.used || c.mode !== 0 || c.energy <= 0 || c.flash) continue
      const dy = c.y - camera.y - hero.drop
      const dx = hero.ball * 2 + camera.x - c.x
      if (dy <= H.below && dy + c.h >= H.above && dx >= H.reach && dx - c.w * 8 <= H.edge) this.hit(c)
    }
  }

  /** A hit: one energy less; with some left it flashes, with none its death script runs. */
  hit (c: Creature): void {
    c.energy--
    if (c.energy > 0) {
      c.flash = Creatures.FLASH
      return
    }
    c.damage = 0
    c.ground = false
    c.pc = c.death
  }

  /** Draw the creatures into the frame (playfield 2's colours), each on the screen at its place less the camera's. */
  draw (frame: IndexedSurface, camera: Camera): void {
    for (const c of this.slots) {
      if (!c.used || !c.frame) continue
      const n = this.frameNumbers.get(c.frame)
      if (n === undefined) continue
      const dx = c.x - camera.x - Creatures.SCREEN_X
      const dy = c.y - camera.y
      const solid = c.flash >= Creatures.FLASH_SOLID ? SOLID_MAP : undefined
      this.sheet.draw(frame, n, dx, dy, { key: 0, map: solid })
    }
  }
}

/** Every colour of a frame shown as the flash's */
const SOLID_MAP = Array.from({ length: 16 }, (_, i) => (i ? Creatures.SOLID : 0))
