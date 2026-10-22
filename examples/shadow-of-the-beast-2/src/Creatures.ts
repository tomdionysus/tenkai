import type { IndexedSheet, IndexedSurface } from '../../../index.ts'
import { Copper } from './Copper.ts'
import { Creature } from './Creature.ts'
import type { Camera } from './Place.ts'
import type { Ram } from './Ram.ts'
import { Talk } from './Talk.ts'
import { Redirected } from './creatures/Kind.ts'
import type { KindClass, Turns } from './creatures/Kind.ts'
import type { CreatureWorld as KindWorld } from './creatures/World.ts'
import type { Clip, CreatureDefinition, CreatureFrame, CreatureGroup, CreaturesData, PlaceCreatures, PlaceCreaturesData } from './types.ts'

/** What the scripts' routines work with: the original's memory, its random numbers, and the parts of the game
 * outside the creatures that they reach (the map, the ground, the tune, the sprite object, the camera). */
export interface CreatureWorld {
  ram: Ram
  random (): number
  /** Change a byte of the map (a tile), by its address in the original */
  setMap (address: number, tile: number): void
  /** A byte of the map (a tile), by its address in the original */
  tile (address: number): number
  /** Change a height of the ground, by its address in the original's table of heights ($5125C on, 16 a ground tile) */
  setHeight (address: number, height: number): void
  /** Ask for a tune by its number in the music */
  tune (n: number): void
  /** Start the sprite object from a definition (the command object, $6154), at a place relative to x and y */
  object (definition: number, x: number, y: number): void
  /** Raise the camera by some lines, the hero with it (the original's $3736, through $BF2) */
  raise (lines: number): void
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
  /** Whether the weapon in use is item 16 (its hits take 3 energy) */
  heavy: boolean
  /** Lose energy, unless already hurt: whether it was */
  hurt (damage: number): boolean
}

/**
 * The creatures of a place (notes/creatures.md): twelve slots in the original's memory; groups spawned when the
 * camera meets their triggers; each creature taking a turn each frame, its kind's behaviour where the kind is
 * written again as a class (src/creatures/), its script run up to a yield otherwise; drawn into playfield 2 behind
 * the foreground; touching the hero and hit by his mace. Positions are the original's camera values.
 */
export class Creatures {
  static readonly SLOTS = 12
  /** The first slot's address, which spawn commands and groups count from */
  static readonly FIRST_SLOT = 0x466
  /** The camera's x and y in the original's memory */
  static readonly CAMERA_X = 0x2be
  static readonly CAMERA_Y = 0x2c0
  /** How many creatures are alive (a place's ways out are open only when none are) */
  static readonly ALIVE = 0x413
  /** The random numbers' state, and what it is at the start of play */
  static readonly SEED = 0xbe2
  static readonly FIRST_SEED = 0xa2f8f586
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
  declare ram: Ram
  declare commands: Map<number, [string, number]>
  /** The place's frames and groups */
  declare data: PlaceCreatures
  /** What its scripts not yet written again run on */
  declare legacy: PlaceCreaturesData
  declare region: Uint8Array
  /** The frames, in the order of the place's picture */
  declare sheet: IndexedSheet
  declare routines: Map<number, Routine>
  /** The kinds written again as classes, by name */
  declare kinds: Map<string, KindClass>
  declare slots: Creature[]
  /** Each frame's number in the sheet and its size, by its address in the original */
  declare frameNumbers: Map<number, number>
  declare frames: Map<number, CreatureFrame>
  /** What the scripts' routines work with, and what the kinds written again work with */
  declare routineWorld: CreatureWorld
  declare world: KindWorld
  /** The camera as last given */
  declare camera: Camera

  constructor ({ ram, commands, data, legacy, region, sheet, routines, kinds, world, routineWorld }: { ram: Ram, commands: CreaturesData['commands'], data: PlaceCreatures, legacy: PlaceCreaturesData, region: Uint8Array, sheet: IndexedSheet, routines: Map<number, Routine>, kinds: Map<string, KindClass>, world: KindWorld, routineWorld: Omit<CreatureWorld, 'ram' | 'random'> }) {
    this.ram = ram
    this.commands = new Map(Object.entries(commands).map(([code, [name, args]]) => [parseInt(code.slice(1), 16), [name, Creatures.length(args)]]))
    this.data = data
    this.legacy = legacy
    this.region = region
    this.sheet = sheet
    this.routines = routines
    this.kinds = kinds
    this.slots = Array.from({ length: Creatures.SLOTS }, (_, i) => new Creature(ram, Creatures.FIRST_SLOT + i * Creature.BYTES))
    const frames = Object.values(data.frames)
    this.frameNumbers = new Map(frames.map((f, n) => [f.address, n]))
    this.frames = new Map(frames.map((f) => [f.address, f]))
    this.world = world
    this.routineWorld = { ...routineWorld, ram, random: () => this.random() }
    this.camera = { x: 0, y: 0 }
  }

  /** A command's length from its arguments' kinds. */
  static length (args: string): number {
    let n = 2
    for (const kind of args) n += kind === 'l' ? 4 : kind === 'b' ? 1 : 2
    return n
  }

  /** Going into the place: its files into memory, every slot free, none alive. */
  enter (): void {
    this.ram.load(this.legacy.region[0], this.region)
    for (const c of this.slots) c.free()
    this.ram.setB(Creatures.ALIVE, 0)
  }

  /** How many creatures are alive. */
  get alive (): number { return this.ram.b(Creatures.ALIVE) }

  /** The original's random numbers ($26A): the state shifted left, its new bit 0 bit 23 exclusive-or bit 1. */
  random (): number {
    let v = (this.ram.l(Creatures.SEED) << 1) >>> 0
    if (((v >>> 23) & 1) ^ ((v >>> 1) & 1)) v = (v + 1) >>> 0
    this.ram.setL(Creatures.SEED, v)
    return v
  }

  /** One frame: the groups the camera meets (the original's spawner ends a frame, its scripts start the next), then
   * each creature's script. */
  update (camera: Camera): void {
    this.camera = camera
    this.ram.setW(Creatures.CAMERA_X, camera.x)
    this.ram.setW(Creatures.CAMERA_Y, camera.y)
    this.spawn(camera)
    for (const c of this.slots) {
      if (c.used) {
        if (c.behaviour) this.turn(c)
        else this.run(c)
      }
      if (c.flash > 0) c.flash--
    }
  }

  /** A creature of a kind written again takes its turn: its behaviour up to its yield, going on at once in another
   * when it is sent there; at the yield, as at a script's. A behaviour that has ended holds. */
  turn (c: Creature): void {
    for (let n = 0; n < Creatures.MOST_COMMANDS && c.used; n++) {
      const b = c.behaviour!
      try {
        b.next()
      } catch (e) {
        if (!(e instanceof Redirected)) throw e
        continue
      }
      if (c.behaviour !== b) continue
      if (c.used) this.yielded(c)
      return
    }
  }

  /** A creature of a kind written again goes on in a behaviour from its next turn (as a script's touch or death
   * script replaces its script). */
  send (c: Creature, behaviour: Turns | null): void {
    if (behaviour) c.behaviour = behaviour
  }

  /** Show a frame by its name: the slot's frame (its address) and, unless its mode is raw, its size. */
  show (c: Creature, name: string): void {
    const f = this.data.frames[name]
    if (!f) throw new Error('no creature frame ' + name)
    c.frame = f.address
    this.sized(c)
  }

  /** What touching the hero does to a creature of a kind written again: nothing (false: not harmful by touch), its
   * damage once (true), or a behaviour it goes on in; the slot's touch field says which, as a script's would. */
  touches (c: Creature, how: boolean | (() => Turns)): void {
    c.touchScript = typeof how === 'function' ? how : null
    c.touch = how === false ? 0 : how === true ? 0xffffffff : 1
  }

  /** The group the camera is at ($5B04): the search ends at the first group with a trigger at the camera's x (the
   * first trigger looked at first), and with the camera's y in that trigger's range the group spawns. */
  spawn (camera: Camera): void {
    const x = camera.x & 0xffff
    const y = signed(camera.y)
    for (const g of this.data.groups) {
      const t = g.triggers.find((t) => t.x === x)
      if (t) {
        if (y >= signed(t.y[0]) && y < signed(t.y[1])) this.group(g)
        return
      }
    }
  }

  /** A group's creatures into their slots, each where its slot is free and its kill flag clear; when any went in, its
   * colours into the copper (colour 9 first where the group gives seven). */
  group (g: CreatureGroup): void {
    const r = this.ram
    let any = false
    g.creatures.forEach((c, k) => {
      const n = g.slot + k
      const slot = Creatures.FIRST_SLOT + n * Creature.BYTES
      if (r.w(slot) !== 0 || this.killed(c.kill)) return
      this.place(slot, c)
      this.animate(this.slots[n], c)
      any = true
    })
    if (!any) return
    const words = g.colours.map(([red, green, blue]) => (red << 8) | (green << 4) | blue)
    if (words.length > 6) Copper.set(r, Copper.NINE_WORD, words.shift()!)
    words.forEach((w, i) => Copper.set(r, Copper.CREATURE_WORDS + i * 4, w))
  }

  /** A creature's definition into a slot, as the spawner copies it ($5B04); from (x, y) on, as the command spawn
   * puts a definition relative to the spawner's place ($60D6). */
  place (slot: number, c: CreatureDefinition, x = 0, y = 0): void {
    const r = this.ram
    const l = c.legacy
    r.setW(slot + 0x60, c.kill)
    if (r.w(slot) === 0) r.setB(Creatures.ALIVE, r.b(Creatures.ALIVE) + 1)
    r.setW(slot, c.x + x)
    r.setW(slot + 2, c.y + y)
    r.setW(slot + 4, c.width / 8)
    r.setW(slot + 6, c.height)
    r.setB(slot + 8, c.damage)
    r.setB(slot + 9, c.mode)
    r.setB(slot + 0xa, c.energy)
    r.setB(slot + 0xb, 0)
    r.setB(slot + 0x18, c.drawn)
    r.setL(slot + 0xc, l.script)
    r.setL(slot + 0x10, l.frame)
    r.setL(slot + 0x14, l.death)
    r.setL(slot + 0x76, l.touch < 0 ? 0xffffffff : l.touch)
    r.setB(slot + 0x19, 0)
    r.setW(slot + 0x1a, c.box[0])
    r.setW(slot + 0x1c, c.box[1])
    r.setL(slot + 0x1e, l.message)
    r.setL(slot + 0x22, l.talk)
    r.setL(slot + 0x72, l.offers)
    for (let o = 0x54; o < 0x60; o += 4) r.setL(slot + o, 0)
    r.setW(slot + 0x62, c.remove[0].x)
    r.setW(slot + 0x6a, c.remove[0].y[0])
    r.setW(slot + 0x6c, c.remove[0].y[1])
    r.setW(slot + 0x64, c.remove[1].x)
    r.setW(slot + 0x6e, c.remove[1].y[0])
    r.setW(slot + 0x70, c.remove[1].y[1])
    r.setW(slot + 0x66, c.removeAt)
    r.setW(slot + 0x68, 0)
  }

  /** The command spawn as a kind written again gives it: the definition by name into a slot (by its number),
   * relative to the spawner's place, unless its kill flag is set. */
  spawnNamed (c: Creature, slot: number, name: string): void {
    const d = this.data.spawns[name]
    if (!d) throw new Error('no spawn definition named ' + name)
    if (this.killed(d.kill)) return
    const at = Creatures.FIRST_SLOT + slot * Creature.BYTES
    this.place(at, d, c.x, c.y)
    this.animate(this.slots[slot], d)
  }

  /** A creature of a kind written again as a class: the kind over the slot, its first frame, its touch, its life. */
  animate (c: Creature, d: CreatureDefinition): void {
    const K = this.kinds.get(d.kind)
    if (!K) {
      c.kind = null
      c.behaviour = null
      c.touchScript = null
      return
    }
    c.kind = new K(c, this)
    c.pc = 0
    if (d.frame) this.show(c, d.frame)
    this.touches(c, d.legacy.touch === 0 ? false : d.legacy.touch < 0 ? true : () => c.kind!.touched() ?? c.kind!.life())
    c.behaviour = c.kind.life()
  }

  /** The command spawn ($60D6): the 44-byte definition at d into the slot, at the spawner's place plus its own. */
  spawned (c: Creature, slot: number, d: number): void {
    const r = this.ram
    const kill = r.w(d)
    if (this.killed(kill)) return
    r.setW(slot + 0x60, kill)
    if (r.w(slot) === 0) r.setB(Creatures.ALIVE, r.b(Creatures.ALIVE) + 1)
    r.setW(slot, r.w(d + 2) + c.x)
    r.setW(slot + 2, r.w(d + 4) + c.y)
    r.setL(slot + 4, r.l(d + 6))
    r.setW(slot + 8, r.w(d + 10))
    r.setB(slot + 0xa, r.b(d + 12))
    r.setB(slot + 0xb, 0)
    r.setB(slot + 0x18, r.b(d + 13))
    r.setL(slot + 0xc, r.l(d + 14))
    r.setL(slot + 0x10, r.l(d + 18))
    r.setL(slot + 0x14, r.l(d + 22))
    r.setL(slot + 0x76, r.l(d + 26))
    r.setB(slot + 0x19, 0)
    for (let o = 0x1a; o < 0x26; o += 4) r.setL(slot + o, 0)
    r.setL(slot + 0x72, 0)
    for (let o = 0x54; o < 0x60; o += 4) r.setL(slot + o, 0)
    r.setW(slot + 0x62, r.w(d + 30))
    r.setL(slot + 0x6a, r.l(d + 32))
    r.setW(slot + 0x64, r.w(d + 36))
    r.setL(slot + 0x6e, r.l(d + 38))
    r.setW(slot + 0x66, r.w(d + 42))
    r.setW(slot + 0x68, 0)
  }

  /** Whether a kill flag is set: the place's own, from its address in the place's data. */
  killed (kill: number): boolean {
    return this.ram.b(this.legacy.killed + kill) !== 0
  }

  /** Set a creature's kill flag (when it has one). */
  mark (c: Creature): void {
    if (c.kill) this.setKilled(c.kill, true)
  }

  /** Set or clear a kill flag by its number in the place's (a kind that opens a way for creatures to come again,
   * or shuts it). */
  setKilled (kill: number, set: boolean): void {
    this.ram.setB(this.legacy.killed + kill, set ? 1 : 0)
  }

  /** A creature gone for good: its kill flag set, one fewer alive, its slot free. */
  remove (c: Creature): void {
    this.mark(c)
    this.vanish(c)
  }

  /** A creature gone, to come again: one fewer alive, its slot free. */
  vanish (c: Creature): void {
    this.ram.setB(Creatures.ALIVE, this.ram.b(Creatures.ALIVE) - 1)
    c.free()
  }

  /** The size a frame's header gives, in the slot's units. */
  sized (c: Creature): void {
    if (c.mode < 0) return
    const f = this.frames.get(c.frame)
    if (f) {
      c.w = f.w / 8
      c.h = f.h
    }
  }

  /** Run a creature's script up to a yield. */
  run (c: Creature): void {
    const r = this.ram
    for (let n = 0; n < Creatures.MOST_COMMANDS && c.used; n++) {
      const at = c.pc
      const cmd = this.commands.get(r.w(at))
      if (!cmd) return
      const [name, length] = cmd
      // Arguments: a word, a long, or a word giving an address relative to the command
      const word = r.sw(at + 2)
      const rel = (at + word) >>> 0
      const next = at + length
      c.pc = next
      switch (name) {
        case 'call': {
          const routine = this.routines.get(rel)
          if (routine) routine(c, this.routineWorld)
          break
        }
        case 'flag0': c.flag = 0; break
        case 'flag1': c.flag = 1; break
        case 'move': c.x += word; c.y += r.sw(at + 4); break
        case 'frame+': c.frame = (c.frame + word) >>> 0; this.sized(c); break
        case 'frame': c.frame = r.l(at + 2); this.sized(c); break
        case 'size': c.w = r.w(at + 2); c.h = r.w(at + 4); break
        case 'goto': c.pc = rel; break
        case 'countA': c.countA = word; break
        case 'countB': c.countB = word; break
        case 'waitA':
        case 'waitB': {
          const k = name === 'waitA' ? 'countA' : 'countB'
          if (c[k] === 0) {
            c[k] = word
            c.pc = at
            this.yielded(c)
            return
          }
          c[k] = c[k] - 1
          if (c[k] > 0) {
            c.pc = at
            this.yielded(c)
            return
          }
          break
        }
        case 'loopA':
        case 'loopB': {
          const k = name === 'loopA' ? 'countA' : 'countB'
          c[k] = c[k] - 1
          if (c[k] !== 0) c.pc = rel
          break
        }
        case 'ground1': c.ground = true; break
        case 'ground0': c.ground = false; break
        case 'damage': c.damage = word; break
        case 'damage0': c.damage = 0; break
        case 'mode1': c.mode = 1; break
        case 'mode0': c.mode = 0; break
        case 'mode-1': c.mode = -1; break
        case 'touch': c.touch = rel; break
        case 'touch0': c.touch = 0; break
        case 'touchOnce': c.touch = 0xffffffff; break
        case 'energy': c.energy = word; break
        case 'talk': r.setL(c.at + 0x22, rel); break
        case 'special': r.setL(c.at + 0x72, rel); break
        case 'chase': this.chase(c); break
        case 'gosubA': c.returnA = next; c.pc = rel; break
        case 'gosubB': c.returnB = next; c.pc = rel; break
        case 'returnA': c.pc = c.returnA; break
        case 'returnB': c.pc = c.returnB; break
        case 'spawn': this.spawned(c, Creatures.FIRST_SLOT + word, (at + r.sw(at + 4)) >>> 0); break
        case 'object': this.routineWorld.object(rel, c.x, c.y); break
        case 'kill': this.remove(c); return
        case 'vanish': this.vanish(c); return
        case 'killed': this.mark(c); break
        case 'yield': this.yielded(c); return
        default: break
      }
    }
  }

  /** At a yield ($622A): its message shown once the hero is near; removed at its x, or with the camera at one of its
   * removal points. */
  yielded (c: Creature): void {
    Talk.near(this.ram, c.at)
    const cx = this.ram.w(Creatures.CAMERA_X)
    const cy = this.ram.w(Creatures.CAMERA_Y)
    if (c.x === c.removeAt || c.remove.some((p) => p.x === cx && cy >= p.y[0] && cy <= p.y[1])) this.remove(c)
  }

  /** One pixel towards the hero, in x and in y, from its middle ($606C). */
  chase (c: Creature): void {
    const x = c.x + c.w * 4
    const y = c.y + (c.h >> 1)
    const tx = this.ram.w(Creatures.CAMERA_X) + 0x192
    const ty = this.ram.w(Creatures.CAMERA_Y) + 0x60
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
        const touch = c.touch
        if (touch) {
          if (!c.damage) continue
          if (touch !== 0xffffffff) {
            if (c.kind) this.send(c, c.touchScript?.() ?? null)
            else c.pc = touch
            c.countB = 0
            c.countA = 0
          }
        }
        if (c.damage && hero.hurt(c.damage) && touch) c.damage = 0
      }
    }
    if (hero.ball === null) return
    const H = Creatures.HIT
    for (const c of this.slots) {
      if (!c.used || c.mode !== 0 || c.energy <= 0 || c.flash) continue
      const dy = c.y - camera.y - hero.drop
      const dx = hero.ball * 2 + camera.x - c.x
      if (dy <= H.below && dy + c.h >= H.above && dx >= H.reach && dx - c.w * 8 <= H.edge) this.hit(c, hero.heavy)
    }
  }

  /** A thrown weapon at (x, y) hitting a creature ($43D84), by the weapon's box (below, depth): whether it hit one. */
  struck (x: number, y: number, below: number, depth: number, heavy: boolean): boolean {
    for (const c of this.slots) {
      if (!c.used || c.mode !== 0 || c.energy <= 0 || c.flash) continue
      const dy = signed(y - c.y)
      if (dy <= below || dy - c.h > depth) continue
      const dx = signed(c.x - x)
      if (dx >= 0x7e || dx + c.w * 8 < 0x78) continue
      this.hit(c, heavy)
      return true
    }
    return false
  }

  /** A hit ($43DE0): one energy less (three with item 16 in use); with some left it flashes, with none its death
   * script runs. */
  hit (c: Creature, heavy = false): void {
    c.energy = c.energy - (heavy ? 3 : 1)
    if (c.energy > 0) {
      c.flash = Creatures.FLASH
      return
    }
    c.damage = 0
    c.ground = false
    if (c.kind) this.send(c, c.kind.die())
    else c.pc = c.death
    c.countB = 0
    c.countA = 0
  }

  /** Draw the creatures into the frame (playfield 2's colours), each on the screen at its place less the camera's. */
  draw (frame: IndexedSurface, camera: Camera, clip?: Clip): void {
    for (const c of this.slots) {
      if (!c.used || !c.frame) continue
      const n = this.frameNumbers.get(c.frame)
      if (n === undefined) continue
      const dx = c.x - camera.x - Creatures.SCREEN_X
      const dy = c.y - camera.y
      this.sheet.draw(frame, n, dx, dy, { key: 0, map: c.flash >= Creatures.FLASH_SOLID ? SOLID_MAP : undefined, clip })
    }
  }
}

/** A word as a signed number. */
const signed = (v: number): number => (v << 16) >> 16

/** Every colour of a frame shown as the flash's */
const SOLID_MAP = Array.from({ length: 16 }, (_, i) => (i ? Creatures.SOLID : 0))
