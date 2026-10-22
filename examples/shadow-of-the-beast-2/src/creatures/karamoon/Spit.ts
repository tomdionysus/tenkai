import type { Turns } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'

/** One of the behemoth's two spits: its frames, its move a frame, its bob with its second frame, where it bursts. */
interface SpitWay {
  name: string
  step: [number, number]
  bob: number
  burstAt: [number, number]
}

/**
 * The behemoth's spit (spawned into slots 1 and 2, $D4C4 and $D4F0; the scripts at $D51C flying level and $D57E
 * rising): two things flung at the hero with a sound, each flapping between two frames as it goes, that burst after
 * CYCLES flaps or touching him, and linger out of sight before going.
 */
export class Spit extends KaramoonKind {
  static readonly WAYS: Record<number, SpitWay> = {
    1: { name: 'spit-low-', step: [-6, 0], bob: 1, burstAt: [-4, -6] },
    2: { name: 'spit-high-', step: [-6, -4], bob: 0, burstAt: [-4, -7] }
  }
  /** The flight: CYCLES flaps, each frame FLAP frames (a frame still, then the moves) */
  static readonly CYCLES = 4
  static readonly FLAP = 4
  /** Burst, it goes this far up out of sight and lingers LINGER frames */
  static readonly HIDE = 4000
  static readonly LINGER = 128

  get way (): SpitWay { return Spit.WAYS[this.slotNumber] }

  * life (): Turns {
    const w = this.way
    this.world.sound(KaramoonKind.THROW_SOUND)
    this.c.countB = Spit.CYCLES
    do {
      yield * this.flapping(w)
      this.show(w.name + 1)
      this.c.y += w.bob
      yield * this.flapping(w)
      this.show(w.name + 0)
      this.c.y -= w.bob
    } while (--this.c.countB !== 0)
    yield * this.bursting()
  }

  * flapping (w: SpitWay): Turns {
    this.c.countA = Spit.FLAP
    do {
      yield
      this.c.x += w.step[0]
      this.c.y += w.step[1]
    } while (--this.c.countA !== 0)
  }

  touched (): Turns { return this.bursting() }

  /** Bursting ($D55C, $D5B2): up in smoke (raw; the steps on counter B, plain frames between), then hittable again
   * but far up out of sight, lingering, gone. */
  * bursting (): Turns {
    const w = this.way
    this.world.sound(KaramoonKind.SMOKE_SOUND)
    this.c.x += w.burstAt[0]
    this.c.y += w.burstAt[1]
    this.c.mode = -1
    this.c.energy = 0
    this.smokeStart()
    yield * this.smoking('countB', null)
    this.c.mode = 0
    this.c.y -= Spit.HIDE
    yield * this.waitB(Spit.LINGER)
    this.vanish()
  }
}
