import type { Creature } from '../../Creature.ts'
import { Kind, signed } from '../Kind.ts'
import type { Turns } from '../Kind.ts'

/** A flight step by step: so many frames of a move in x and in y. */
export type Steps = Array<[number, number, number]>

/**
 * What Karamoon's kinds share: the slot's number, the frame by name, the place's lower part and its end, the pauses
 * and the flights the scripts spell out step by step, the smoke a creature goes up in (the small, raw frames every
 * place shares, and the behemoth's own), the burst a spore goes up in, and what a missile does touching the hero.
 */
export abstract class KaramoonKind extends Kind {
  /** The smoke: SMOKE_STEPS steps after its first, SMOKE_WAIT frames each, at SMOKE_SIZE (raw frames); its sound */
  static readonly SMOKE_STEPS = 6
  static readonly SMOKE_WAIT = 4
  static readonly SMOKE_SIZE = 32
  static readonly SMOKE_SOUND = 12
  /** The behemoth's own smoke: six raw frames of this size */
  static readonly BIG_SMOKE_SIZE: [number, number] = [48, 47]
  /** The burst: its frames BURST_WAIT frames apart */
  static readonly BURST_WAIT = 4
  static readonly BURST_ARMED = 2
  static readonly BURST_HARMLESS = 4
  /** The camera's y past which it is in the place's lower part (the mount's ground below the trapdoor) */
  static readonly LOWER_FROM = 16256
  /** The camera's place at the mount's ground's end: its x, with its y below END_Y */
  static readonly END_X = 18576
  static readonly END_Y = 16560
  /** A missile touching the hero: this far up, out of sight, for SPENT_WAIT frames, then gone */
  static readonly SPENT_UP = 4000
  static readonly SPENT_WAIT = 50
  /** The sounds: a throw, a creature struck down */
  static readonly THROW_SOUND = 6
  static readonly DEATH_SOUND = 15

  /** The number of the slot it lives in. */
  get slotNumber (): number { return this.creatures.slots.indexOf(this.c) }

  /** Whether the camera is in the place's lower part. */
  get lower (): boolean { return signed(this.camera.y) > KaramoonKind.LOWER_FROM }

  /** Whether the camera is at the mount's ground's end. */
  get atEnd (): boolean { return this.camera.x === KaramoonKind.END_X && signed(this.camera.y) > KaramoonKind.END_Y }

  /** Whether a creature (this one unless given) shows a frame, by name. */
  shows (name: string, c: Creature = this.c): boolean {
    return c.frame === this.creatures.data.frames[name]?.address
  }

  /** The name of the frame it shows, or null for one the place's picture lacks. */
  frameName (): string | null {
    for (const [name, f] of Object.entries(this.creatures.data.frames)) if (f.address === this.c.frame) return name
    return null
  }

  /** So many frames doing nothing, counted on B (the scripts' countB n; yield; loopB). */
  * pause (frames: number): Turns {
    this.c.countB = frames
    do {
      yield
    } while (--this.c.countB !== 0)
  }

  /** So many frames doing nothing, uncounted (the scripts' yields one after another). */
  * hold (frames: number): Turns {
    for (let n = 0; n < frames; n++) yield
  }

  /** A flight step by step: each so many frames of a move (a plain move and a yield for one frame, a loop on counter
   * B for more, as the scripts have them). */
  * flight (steps: Steps): Turns {
    for (const [frames, dx, dy] of steps) {
      if (frames === 1) {
        this.c.x += dx
        this.c.y += dy
        yield
        continue
      }
      this.c.countB = frames
      do {
        this.c.x += dx
        this.c.y += dy
        yield
      } while (--this.c.countB !== 0)
    }
  }

  /** The smoke's first frame at its size (its mode set raw by the caller). */
  smokeStart (): void {
    this.show('smoke-0')
    this.size(KaramoonKind.SMOKE_SIZE, KaramoonKind.SMOKE_SIZE)
  }

  /** Through the smoke's steps, SMOKE_WAIT frames each: looping on one counter and waiting on the other, or on plain
   * frames (`wait` null), as each script has it. */
  * smoking (loop: 'countA' | 'countB', wait: 'countA' | 'countB' | null): Turns {
    const c = this.c
    c[loop] = KaramoonKind.SMOKE_STEPS
    do {
      yield * this.smokeWait(wait)
      this.show('smoke-' + (KaramoonKind.SMOKE_STEPS + 1 - c[loop]))
    } while (--c[loop] !== 0)
  }

  /** The behemoth's own smoke ($D626): its first frame at its size, then its steps on counter A, SMOKE_WAIT plain
   * frames each. The original steps the frame on once more at the end, to the behemoth's own picture, but never shows
   * it: it is gone, or at the first frame again, in the same turn. */
  * bigSmoke (): Turns {
    const c = this.c
    this.show('behemoth-smoke-0')
    this.size(...KaramoonKind.BIG_SMOKE_SIZE)
    c.countA = KaramoonKind.SMOKE_STEPS
    do {
      yield * this.smokeWait(null)
      if (c.countA > 1) this.show('behemoth-smoke-' + (KaramoonKind.SMOKE_STEPS + 1 - c.countA))
    } while (--c.countA !== 0)
  }

  * smokeWait (counter: 'countA' | 'countB' | null): Turns {
    if (counter) yield * this.waitOn(counter, KaramoonKind.SMOKE_WAIT)
    else yield * this.hold(KaramoonKind.SMOKE_WAIT)
  }

  /** The burst a spore goes up in ($CEEA): unhittable; its frames BURST_WAIT frames apart, the first on counter B's
   * wait, BURST_ARMED more counted on A, then harmless and BURST_HARMLESS more. */
  * burst (): Turns {
    const c = this.c
    c.mode = 1
    this.show('burst-0')
    yield * this.waitB(KaramoonKind.BURST_WAIT)
    c.countA = KaramoonKind.BURST_ARMED
    do {
      this.show('burst-' + (KaramoonKind.BURST_ARMED + 1 - c.countA))
      yield * this.waitB(KaramoonKind.BURST_WAIT)
    } while (--c.countA !== 0)
    this.touches(false)
    c.damage = 0
    c.countA = KaramoonKind.BURST_HARMLESS
    do {
      this.show('burst-' + (KaramoonKind.BURST_ARMED + KaramoonKind.BURST_HARMLESS + 1 - c.countA))
      yield * this.waitB(KaramoonKind.BURST_WAIT)
    } while (--c.countA !== 0)
  }

  /** A missile that touched the hero ($E67C): far up out of sight, SPENT_WAIT frames, then gone. */
  * spent (): Turns {
    this.c.countB = 0
    this.c.y -= KaramoonKind.SPENT_UP
    yield * this.waitB(KaramoonKind.SPENT_WAIT)
    this.vanish()
  }

  /** Gone, to come again. */
  * gone (): Turns {
    this.vanish()
  }
}
