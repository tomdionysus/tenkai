import type { IndexedSheet, IndexedSurface } from '../../../index.ts'
import type { Creatures } from './Creatures.ts'
import type { Camera } from './Place.ts'
import type { Ram } from './Ram.ts'
import type { Clip } from './types.ts'
import { SpriteObject } from './SpriteObject.ts'

/** How the hero stands when he uses what he holds: standing, ducking, in the air, on a ladder. */
export type Pose = 'stand' | 'duck' | 'air' | 'climb'

/** What happens outside the hero's arms: a sound effect by name, and energy given back. */
export interface ArmsWorld {
  effect (name: string): void
  heal (amount: number): void
}

/** A kind of thrown weapon: its first frames (right, left), the step between frames, how many it may have in flight,
 * its speed, how often its picture steps (0 never), its frames' height, its colours (21 to 23, 25 to 27), the
 * creatures' box it hits by, the heights it starts at from the camera (standing, ducking, in the air, on a ladder),
 * its sound; the frames after which its picture starts again (right, left), the frame at which it is gone, or the
 * burst it shows on a hit (else it vanishes). */
interface Throw {
  frames: [number, number]
  step: number
  most: number
  speed: number
  every: number
  height: number
  colours: number[]
  hit: [number, number]
  starts: Record<Pose, number>
  sound: string
  wrap: [number, number] | null
  end: number | null
  burst: number | null
}

/**
 * The hero's arms (notes/items.md): what he does with the item in hand ($356) when fire is pressed. The weapons that
 * are thrown (items 2, 16, 14: up to four missiles at once, in the table at $35E, as the original keeps them), the
 * potions (energy back), the things used at their places (opening what they open), each used up when used.
 */
export class Arms {
  /** The missiles: four of $C bytes from here (x, y, frame, burst count, way) */
  static readonly MISSILES = 0x35e
  static readonly MISSILE = 0xc
  /** How many are in flight; the step count for the pictures; the weapon thrown last */
  static readonly IN_FLIGHT = 0x359
  static readonly STEPS = 0x35a
  static readonly THROWN = 0x357
  /** The camera; the place's number; the hero's facing (set: right) */
  static readonly CAMERA_X = 0x2be
  static readonly CAMERA_Y = 0x2c0
  static readonly PLACE = 0x2c9
  static readonly FACING = 0x2d9
  /** Items used up: how many the hero has */
  static readonly ITEMS = 0x2b8
  /** The camera's wall going right */
  static readonly WALL_RIGHT = 0x3be
  /** A missile far enough from the camera is gone (its x less the camera's beyond these), or above this line */
  static readonly GONE = { right: 0x1b2, left: 0x76, above: 0x41 }
  /** A missile on the screen: x - camera x - SCREEN_X, y - camera y - SCREEN_Y */
  static readonly SCREEN_X = 0x91
  static readonly SCREEN_Y = 0x2c
  /** The frame that marks a burst done */
  static readonly BURST_END = 0x42818

  static readonly THROWS: Record<number, Throw> = {
    2: {
      frames: [0x42110, 0x42350],
      step: 0x48,
      most: 4,
      speed: 4,
      every: 3,
      height: 16,
      colours: [0x421, 0x533, 0x655],
      hit: [0x1c, 0x28],
      starts: { stand: 0x84, duck: 0x90, air: 0x84, climb: 0x86 },
      sound: 'throw',
      wrap: [0x42350, 0x42590],
      end: null,
      burst: 0x42590
    },
    16: {
      frames: [0x42c38, 0x42c38],
      step: 0xac,
      most: 1,
      speed: 4,
      every: 3,
      height: 41,
      colours: [0xbcd, 0x47a, 0x239],
      hit: [0x5, 0x26],
      starts: { stand: 0x7b, duck: 0x87, air: 0x7b, climb: 0x7d },
      sound: 'throw-heavy',
      wrap: null,
      end: 0x430ec,
      burst: null
    },
    14: {
      frames: [0x430ec, 0x4319c],
      step: 0x2c,
      most: 4,
      speed: 5,
      every: 0,
      height: 9,
      colours: [0x432, 0x544, 0x777],
      hit: [0x24, 0x27],
      starts: { stand: 0x88, duck: 0x94, air: 0x88, climb: 0x8a },
      sound: 'throw',
      wrap: null,
      end: null,
      burst: null
    }
  }
  /** The potions: the energy each gives back */
  static readonly POTIONS: Record<number, number> = { 4: 35, 6: 46, 8: 40, 9: 46, 13: 40, 17: 46, 20: 46 }
  /** The mace's colours (21 to 23, 25 to 27) */
  static readonly MACE_COLOURS = [0x221, 0x333, 0x555]

  declare ram: Ram
  declare sheet: IndexedSheet
  declare frameNumbers: Map<number, number>
  declare world: ArmsWorld
  /** The colours of sprites 2 to 5 (the mace's or the weapon thrown last) */
  declare colours: number[]

  constructor ({ ram, sheet, frames, world }: { ram: Ram, sheet: IndexedSheet, frames: string[], world: ArmsWorld }) {
    this.ram = ram
    this.sheet = sheet
    this.frameNumbers = new Map(frames.map((a, n) => [parseInt(a.slice(1), 16), n]))
    this.world = world
    this.colours = Arms.MACE_COLOURS
  }

  /** Fire with the item in hand (not the mace): whether the hero takes his throwing pose. */
  use (item: number, pose: Pose): boolean {
    const t = Arms.THROWS[item]
    if (t) return this.throw(item, t, pose)
    const heal = Arms.POTIONS[item]
    if (heal) {
      this.usedUp(item)
      this.world.effect('effect-04')
      this.world.heal(heal)
      return false
    }
    this.useAtPlace(item)
    return false
  }

  /** Throw one: when fewer than its most are in flight, from the hero's hand the way he faces. */
  throw (item: number, t: Throw, pose: Pose): boolean {
    const r = this.ram
    const flying = r.b(Arms.IN_FLIGHT)
    if (flying >= t.most || (t.most === 1 && this.missiles().some((m) => r.l(m + 4) === t.frames[0]))) return false
    if (flying === 0) r.setW(Arms.STEPS, t.every)
    r.setB(Arms.THROWN, item)
    this.colours = t.colours
    r.setB(Arms.IN_FLIGHT, flying + 1)
    const right = r.b(Arms.FACING) !== 0
    const free = this.missiles().find((m) => r.w(m) === 0)
    if (free === undefined) return true
    // Each missile in flight has its own frame (its own sprite data in the original)
    let frame = right ? t.frames[0] : t.frames[1]
    if (t.most > 1) {
      while (this.missiles().some((m) => r.w(m) !== 0 && r.l(m + 4) === frame)) frame += t.step
    }
    r.setW(free, r.w(Arms.CAMERA_X) + (right ? 0x128 : 0x10a))
    r.setW(free + 2, r.w(Arms.CAMERA_Y) + t.starts[pose])
    r.setL(free + 4, frame)
    r.setW(free + 8, 0)
    r.setW(free + 0xa, right ? 1 : 0)
    this.world.effect(t.sound)
    return true
  }

  /** The four missiles' addresses. */
  missiles (): number[] {
    return [0, 1, 2, 3].map((i) => Arms.MISSILES + i * Arms.MISSILE)
  }

  /** One frame of the missiles in flight ($43C06): on, or bursting, or gone; hitting the creatures and the object. */
  update (creatures: Creatures | null, object: SpriteObject | null): void {
    const r = this.ram
    const t = Arms.THROWS[r.b(Arms.THROWN)]
    if (!t) return
    let stepNow = false
    if (t.every) {
      r.setW(Arms.STEPS, r.w(Arms.STEPS) - 1)
      if (r.w(Arms.STEPS) === 0) {
        r.setW(Arms.STEPS, t.every)
        stepNow = true
      }
    }
    const cx = r.w(Arms.CAMERA_X)
    const cy = r.w(Arms.CAMERA_Y)
    for (const m of this.missiles()) {
      if (r.w(m) === 0) continue
      if (r.w(m + 8) !== 0) {
        this.bursting(m, t, cy)
        continue
      }
      const right = r.w(m + 0xa) !== 0
      if (stepNow) {
        let f = r.l(m + 4) + t.step
        if (t.wrap && f === (right ? t.wrap[0] : t.wrap[1])) f = right ? t.frames[0] : t.frames[1]
        if (f === t.end) {
          this.gone(m)
          continue
        }
        r.setL(m + 4, f)
      }
      r.setW(m, r.w(m) + (right ? t.speed : -t.speed))
      const d = ((r.w(m) - cx) << 16) >> 16
      if ((right && d >= Arms.GONE.right) || (!right && d <= Arms.GONE.left) || (((r.w(m + 2) - cy) << 16) >> 16) < Arms.GONE.above) {
        this.gone(m)
        continue
      }
      const hit = (creatures !== null && creatures.struck(r.w(m), r.w(m + 2), t.hit[0], t.hit[1], item16(r))) ||
        (object !== null && object.struck(r.w(m), r.w(m + 2), t.hit[0], t.hit[1], r.b(Arms.THROWN)))
      if (!hit) continue
      if (t.burst) {
        r.setL(m + 4, t.burst)
        r.setW(m + 8, 4)
      } else {
        this.gone(m)
      }
    }
  }

  /** A missile bursting: its picture steps every 4 frames to the last, then it is gone. */
  bursting (m: number, t: Throw, cy: number): void {
    const r = this.ram
    r.setW(m + 8, r.w(m + 8) - 1)
    if (r.w(m + 8) !== 0) return
    const f = r.l(m + 4) + t.step
    if (f === Arms.BURST_END || (((r.w(m + 2) - cy) << 16) >> 16) < Arms.GONE.above) {
      this.gone(m)
      return
    }
    r.setL(m + 4, f)
    r.setW(m + 8, 4)
  }

  gone (m: number): void {
    this.ram.setW(m, 0)
    this.ram.setB(Arms.IN_FLIGHT, this.ram.b(Arms.IN_FLIGHT) - 1)
  }

  /** An item used up ($59DC): out of its slot (and the hand), one item fewer. */
  usedUp (item: number): void {
    const r = this.ram
    r.setB(Arms.ITEMS, r.b(Arms.ITEMS) - 1)
    for (let i = 0; i < 4; i++) {
      if (r.b(SpriteObject.SLOTS + i) !== item) continue
      if (r.b(SpriteObject.IN_HAND) === item) r.setB(SpriteObject.IN_HAND, 0)
      r.setB(SpriteObject.SLOTS + i, 0)
      return
    }
  }

  /** The things used at their places: each only in its place, at its camera, facing its way, and there it opens what
   * it opens and is used up ($43A9E, $43AE0, $43B2E, $43B62, $43BA2). */
  useAtPlace (item: number): void {
    const r = this.ram
    const place = r.b(Arms.PLACE)
    const cx = r.w(Arms.CAMERA_X)
    const cy = r.w(Arms.CAMERA_Y)
    const right = r.b(Arms.FACING) !== 0
    const objectScript = SpriteObject.AT + 8
    if (item === 10 && place === 2 && cx >= 0x3f16 && cx <= 0x3f1c && cy === 0x40c0 && right && r.l(objectScript) === 0xe412) {
      r.setL(objectScript, 0xe446)
      r.setW(Arms.WALL_RIGHT, 0)
      this.usedUp(item)
    } else if (item === 11 && place === 2 && cx >= 0x3dc2 && cx <= 0x3dc8 && cy === 0x4160 && !right && r.l(objectScript) === 0xe590 && r.b(0x4ea52) !== 0) {
      r.setL(objectScript, 0xe5ba)
      r.setL(0x5e0, 0xcf3a)
      this.usedUp(item)
    } else if (item === 3 && place === 4 && cx >= 0x3276 && cx <= 0x327e && cy === 0x3f40 && right) {
      r.setL(0x74e, 0xdbba)
      this.usedUp(item)
    } else if (item === 5 && place === 4 && cx === 0x40a2 && cy === 0x4220 && !right && r.b(0x452) === 0) {
      r.setL(0x5e0, 0xbcd4)
      r.setL(0x566, 0xc03a)
      r.setB(0x452, 1)
      this.usedUp(item)
    } else if (item === 19 && place === 6 && cx >= 0x398e && cx <= 0x3994) {
      r.setL(0x472, 0xbd9c)
      r.setL(0x4ec, 0xbd90)
      this.usedUp(item)
    }
  }

  /** Draw the missiles (sprites 2 to 5, behind the foreground, in front of the creatures). */
  draw (frame: IndexedSurface, camera: Camera, maps: number[][], clip?: Clip): void {
    const r = this.ram
    this.missiles().forEach((m, i) => {
      if (r.w(m) === 0) return
      const n = this.frameNumbers.get(r.l(m + 4))
      if (n === undefined) return
      const x = r.w(m) - camera.x - Arms.SCREEN_X
      const y = r.w(m + 2) - camera.y - Arms.SCREEN_Y
      this.sheet.draw(frame, n, x, y, { key: 0, map: maps[i < 2 ? 0 : 1], clip })
    })
  }
}

/** Whether the weapon thrown last is item 16 (whose hits take 3 more energy). */
function item16 (r: Ram): boolean { return r.b(Arms.THROWN) === 16 }
