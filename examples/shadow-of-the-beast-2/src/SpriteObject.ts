import type { IndexedSheet, IndexedSurface } from '../../../index.ts'
import type { ObjectRoutine } from './ObjectRoutines.ts'
import type { Camera } from './Place.ts'
import type { Ram } from './Ram.ts'
import type { Clip, ObjectsData, PlaceObjectsData } from './types.ts'

/** What the object needs of the hero: whether he ducks or is in the air, and to be hurt. */
export interface HeroToObject {
  ducking: boolean
  aloft: boolean
  hurt (damage: number): boolean
}

/** What happens outside the object: the effect of an item picked up, of a hit. */
export interface ObjectWorld {
  picked (): void
  hit (): void
}

/** A word as a signed number. */
const signed = (v: number): number => (v << 16) >> 16

/**
 * The sprite object (notes/objects.md): the one thing drawn as sprites 6 and 7, at $B1A in the original's memory. It
 * is put in the world by the place's table or the game's when the camera meets one of an entry's triggers (and the
 * entry's kill flag is clear), runs its script each frame, hurts the hero who touches it or, an item, is picked up
 * into the panel's slots, putting back what was in the slot it takes.
 */
export class SpriteObject {
  /** Its record in the original's memory */
  static readonly AT = 0xb1a
  /** The game's own table and its count; the kill flags of a place's entries and the game's */
  static readonly GLOBAL_TABLE = 0x44680
  static readonly GLOBAL_COUNT = 9
  static readonly PLACE_FLAGS = 0xb8d
  static readonly GLOBAL_FLAGS = 0xb9c
  static readonly ENTRY = 0x40
  /** The entry being shown (its kill flag's number) */
  static readonly WHICH = 0x416
  /** The panel's four slots (item numbers, 0 empty), the chosen slot, and the chosen item */
  static readonly SLOTS = 0x2aa
  static readonly CHOSEN = 0x2a9
  static readonly IN_HAND = 0x356
  /** Items picked up; touching an item only once until it is let go */
  static readonly PICKED = 0x2b8
  static readonly TOUCHING = 0x345
  /** The items' definitions (frame, item word, colours: $12 bytes each) */
  static readonly ITEMS = 0x44b80
  /** The camera, as the creatures keep it */
  static readonly CAMERA_X = 0x2be
  static readonly CAMERA_Y = 0x2c0
  /** The object's box against the hero, the object's place less the camera ($6CEE) */
  static readonly TOUCH = { left: 0xfa, leftItem: 0x10a, right: 0x127, bottom: 0x7f, bottomAloft: 0x79, top: 0x52, topDucking: 0x5f }
  /** Where the object's sprites are on the screen: x - camera x - SCREEN_X */
  static readonly SCREEN_X = 0x91
  static readonly MOST_COMMANDS = 1000

  declare ram: Ram
  declare commands: Map<number, [string, number]>
  declare data: PlaceObjectsData
  declare sheet: IndexedSheet
  declare frameNumbers: Map<string, number>
  declare world: ObjectWorld
  declare routines: Map<number, ObjectRoutine>
  /** The colours the object shows in (29, 30, 31, 20, 24, 28), or null before any */
  declare colours: number[] | null

  constructor ({ ram, commands, data, sheet, world, routines }: { ram: Ram, commands: ObjectsData['commands'], data: PlaceObjectsData, sheet: IndexedSheet, world: ObjectWorld, routines: Map<number, ObjectRoutine> }) {
    this.ram = ram
    this.commands = new Map(Object.entries(commands).map(([code, [name, args]]) => [parseInt(code.slice(1), 16), [name, SpriteObject.length(args)]]))
    this.data = data
    this.sheet = sheet
    this.frameNumbers = new Map(Object.keys(data.frames).map((k, n) => [k, n]))
    this.world = world
    this.routines = routines
    this.colours = null
  }

  static length (args: string): number {
    let n = 2
    for (const kind of args) n += kind === 'l' ? 4 : kind === 'b' ? 1 : 2
    return n
  }

  get x (): number { return this.ram.w(SpriteObject.AT) }
  set x (v: number) { this.ram.setW(SpriteObject.AT, v) }
  get y (): number { return this.ram.w(SpriteObject.AT + 2) }
  set y (v: number) { this.ram.setW(SpriteObject.AT + 2, v) }
  get height (): number { return this.ram.w(SpriteObject.AT + 4) }
  set height (v: number) { this.ram.setW(SpriteObject.AT + 4, v) }
  get damage (): number { return this.ram.b(SpriteObject.AT + 6) }
  get pc (): number { return this.ram.l(SpriteObject.AT + 8) }
  set pc (v: number) { this.ram.setL(SpriteObject.AT + 8, v) }
  get frame (): number { return this.ram.l(SpriteObject.AT + 0xc) }
  set frame (v: number) { this.ram.setL(SpriteObject.AT + 0xc, v) }
  get count (): number { return this.ram.sw(SpriteObject.AT + 0x12) }
  set count (v: number) { this.ram.setW(SpriteObject.AT + 0x12, v) }
  /** Its item's number (0 none), and whether it is an item to pick up */
  get item (): number { return this.ram.b(SpriteObject.AT + 0x20) }
  get pickup (): boolean { return this.ram.b(SpriteObject.AT + 0x21) !== 0 }

  /** Going into a place: no object. */
  enter (): void {
    this.x = 0
    this.colours = null
  }

  /** One frame ($6A70): with no object, the tables' entries the camera meets; with one, its script. */
  update (hero: HeroToObject): void {
    if (this.flash) this.ram.setB(SpriteObject.AT + 0x28, this.flash - 1)
    if (this.x === 0) this.spawn()
    else this.run(hero)
  }

  /** The first entry the camera meets: when its kill flag is clear, the object from it. */
  spawn (): void {
    const r = this.ram
    const cx = r.w(SpriteObject.CAMERA_X)
    const cy = r.w(SpriteObject.CAMERA_Y)
    for (const [table, count, flags] of [[this.data.table, this.data.count, SpriteObject.PLACE_FLAGS], [SpriteObject.GLOBAL_TABLE, SpriteObject.GLOBAL_COUNT, SpriteObject.GLOBAL_FLAGS]]) {
      for (let k = 0; k < count; k++) {
        const e = table + k * SpriteObject.ENTRY
        const met = [2, 8].some((t) => r.w(e + t) === cx && cy >= r.w(e + t + 2) && cy <= r.w(e + t + 4))
        if (!met) continue
        const n = r.w(e)
        if (r.b(flags + n)) return
        r.setW(SpriteObject.WHICH, n)
        this.place(e + 0xe)
        return
      }
    }
  }

  /** The object from an entry's definition, as $6AE2 copies it. */
  place (d: number): void {
    const r = this.ram
    const o = SpriteObject.AT
    for (let i = 0; i < 16; i += 4) r.setL(o + i, r.l(d + i))
    r.setL(o + 0x1c, r.l(d + 0x10))
    r.setW(o + 0x20, r.w(d + 0x14))
    r.setW(o + 0x28, r.w(d + 0x16))
    r.setW(o + 0x22, r.w(d + 0x18))
    r.setL(o + 0x30, r.l(d + 0x1a))
    r.setW(o + 0x24, r.w(d + 0x1e))
    r.setL(o + 0x34, r.l(d + 0x20))
    r.setW(o + 0x26, r.w(d + 0x24))
    r.setL(o + 0x2a, r.l(d + 0x26))
    r.setW(o + 0x2e, r.w(d + 0x2a))
    this.colours = [0, 1, 2, 3, 4, 5].map((i) => r.w(d + 0x26 + i * 2))
  }

  /** Run its script up to a yield. */
  run (hero: HeroToObject): void {
    const r = this.ram
    for (let n = 0; n < SpriteObject.MOST_COMMANDS && this.x !== 0; n++) {
      const at = this.pc
      const cmd = this.commands.get(r.w(at))
      if (!cmd) return
      const [name, length] = cmd
      const word = r.sw(at + 2)
      const rel = (at + word) >>> 0
      this.pc = at + length
      switch (name) {
        case 'call': this.routines.get(rel)?.(this, r); break
        case 'move': this.x += word; this.y += r.sw(at + 4); break
        case 'frame+': this.frame = (this.frame + word) >>> 0; this.height = r.w(this.frame); break
        case 'frame': this.frame = r.l(at + 2); this.height = r.w(this.frame); break
        case 'height': this.height = word; break
        case 'goto': this.pc = rel; break
        case 'count': this.count = word; break
        case 'wait':
          if (this.count === 0) {
            this.count = word
            this.pc = at
            this.yielded(hero)
            return
          }
          this.count = this.count - 1
          if (this.count > 0) {
            this.pc = at
            this.yielded(hero)
            return
          }
          break
        case 'loop':
          this.count = this.count - 1
          if (this.count !== 0) this.pc = rel
          break
        case 'harmless': r.setB(SpriteObject.AT + 7, 0xff); break
        case 'harmful': r.setB(SpriteObject.AT + 7, 0); break
        case 'damage': r.setB(SpriteObject.AT + 6, word); break
        case 'damage0': r.setB(SpriteObject.AT + 6, 0); break
        case 'chase': this.chase(); break
        case 'gosub': r.setL(SpriteObject.AT + 0x18, this.pc); this.pc = rel; break
        case 'return': this.pc = r.l(SpriteObject.AT + 0x18); break
        case 'kill': this.kill(); return
        case 'yield': this.yielded(hero); return
        default: break
      }
    }
  }

  /** Gone: its kill flag set, no object. */
  kill (): void {
    const n = this.ram.w(SpriteObject.WHICH)
    if (n) this.ram.setB(SpriteObject.PLACE_FLAGS + n, 1)
    this.x = 0
    this.height = 0
  }

  /** One pixel towards the hero's place from its middle ($6BFA). */
  chase (): void {
    const r = this.ram
    const y = this.y + (this.height >> 1)
    const tx = r.w(SpriteObject.CAMERA_X) + 0x110
    const ty = r.w(SpriteObject.CAMERA_Y) + 0x62
    if (this.x > tx) this.x--
    else if (this.x < tx) this.x++
    if (y > ty) this.y--
    else if (y < ty) this.y++
  }

  /** At a yield ($6CBC): removed at the camera's points or its own x; else touching the hero. */
  yielded (hero: HeroToObject): void {
    const r = this.ram
    const o = SpriteObject.AT
    const cx = r.w(SpriteObject.CAMERA_X)
    const cy = r.w(SpriteObject.CAMERA_Y)
    if ((r.w(o + 0x22) === cx && cy >= r.w(o + 0x30) && cy <= r.w(o + 0x32)) ||
      (r.w(o + 0x24) === cx && cy >= r.w(o + 0x34) && cy <= r.w(o + 0x36)) ||
      r.w(o + 0x26) === this.x) {
      this.kill()
      return
    }
    this.touch(hero, cx, cy)
  }

  /** Touching the hero: hurting him, or, an item, picked up (once a touch). */
  touch (hero: HeroToObject, cx: number, cy: number): void {
    const r = this.ram
    const T = SpriteObject.TOUCH
    const dx = this.x - cx
    const dy = this.y - cy
    const touching = dx >= (this.pickup ? T.leftItem : T.left) && dx <= T.right &&
      dy <= (hero.aloft ? T.bottomAloft : T.bottom) && dy + this.height >= (hero.ducking ? T.topDucking : T.top) && this.damage !== 0
    if (!touching) {
      r.setB(SpriteObject.TOUCHING, 0)
      return
    }
    if (!this.pickup) {
      hero.hurt(this.damage)
      return
    }
    if (r.b(SpriteObject.TOUCHING)) return
    r.setB(SpriteObject.TOUCHING, 1)
    this.pick()
  }

  /** Picked up ($6D74): into the first empty slot, or the chosen one when all are full, putting back what was there. */
  pick (): void {
    const r = this.ram
    let slot = [0, 1, 2, 3].find((i) => r.b(SpriteObject.SLOTS + i) === 0)
    if (slot === undefined) slot = r.b(SpriteObject.CHOSEN)
    const old = r.b(SpriteObject.SLOTS + slot)
    const item = this.item
    r.setB(SpriteObject.SLOTS + slot, item)
    if (slot === r.b(SpriteObject.CHOSEN)) r.setB(SpriteObject.IN_HAND, item)
    this.world.picked()
    const n = r.w(SpriteObject.WHICH)
    if (old === 0) {
      this.x = 0
      r.setB(SpriteObject.PICKED, r.b(SpriteObject.PICKED) + 1)
      if (n) r.setB(SpriteObject.GLOBAL_FLAGS + n, 1)
      return
    }
    // What was in the slot is put down here instead, and in the game's table for when it comes again
    const d = SpriteObject.ITEMS + (old - 1) * 0x12
    const e = SpriteObject.GLOBAL_TABLE + (n - 1) * SpriteObject.ENTRY
    r.setL(e + 0x1a, r.l(d))
    this.frame = r.l(d)
    r.setW(e + 0x22, r.w(d + 4))
    r.setW(SpriteObject.AT + 0x20, r.w(d + 4))
    for (let i = 0; i < 12; i += 4) r.setL(e + 0x34 + i, r.l(d + 6 + i))
    this.colours = [0, 1, 2, 3, 4, 5].map((i) => r.w(d + 6 + i * 2))
  }

  /** Frames left of its hit flash */
  get flash (): number { return this.ram.b(SpriteObject.AT + 0x28) }

  /** Whether a weapon may hit it: one it does not name as harmless to it (+7), with energy left (+$20), not
   * flashing. */
  hittable (weapon: number): boolean {
    const guard = this.ram.sb(SpriteObject.AT + 7)
    return this.x !== 0 && guard >= 0 && guard !== weapon && this.ram.sb(SpriteObject.AT + 0x20) > 0 && this.flash === 0
  }

  /** A thrown weapon at (x, y) hitting it ($43E1A), by the weapon's box: whether it did. */
  struck (x: number, y: number, below: number, depth: number, weapon: number): boolean {
    if (!this.hittable(weapon)) return false
    const dy = signed(y - this.y)
    if (dy < below || dy - this.height > depth) return false
    const dx = signed(x - this.x)
    if (dx <= -10 || dx > 0x19) return false
    this.hit()
    return true
  }

  /** The mace's ball (the original's units, and the swing's drop) hitting it ($43F12). */
  maced (ball: number, drop: number, camera: Camera, weapon: number): void {
    if (!this.hittable(weapon)) return
    const dy = signed(this.y - camera.y - drop)
    if (dy > 0x65 || dy + this.height < 0x5a) return
    const dx = signed(ball * 2 + camera.x - this.x)
    if (dx < -10 || dx > 0x1a) return
    this.hit()
  }

  /** A hit ($43F58): one energy less; with some left the hit effect and a flash, with none harmless and its death
   * script. */
  hit (): void {
    const r = this.ram
    const left = r.sb(SpriteObject.AT + 0x20) - 1
    r.setB(SpriteObject.AT + 0x20, left)
    if (left > 0) {
      this.world.hit()
      r.setB(SpriteObject.AT + 0x28, 7)
      return
    }
    r.setB(SpriteObject.AT + 6, 0)
    this.pc = r.l(SpriteObject.AT + 0x1c)
  }

  /** Draw it (sprites, in front of the playfields), on the screen at its place less the camera's. */
  draw (frame: IndexedSurface, camera: Camera, clip?: Clip): void {
    if (this.x === 0 || !this.height) return
    const key = '$' + this.frame.toString(16) + '/' + this.height + '/' + (this.pickup ? 'item' : 'pair')
    const n = this.frameNumbers.get(key)
    if (n === undefined) return
    this.sheet.draw(frame, n, this.x - camera.x - SpriteObject.SCREEN_X, this.y - camera.y, { key: 0, clip })
  }
}
