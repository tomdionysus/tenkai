import type { Creature } from '../../Creature.ts'
import { Kind } from '../Kind.ts'
import type { Turns } from '../Kind.ts'

/**
 * What the plains' kinds (the plains, their east and the pit) share: the slot's number, and the puff of smoke a
 * creature goes up in (raw frames, shown in mode -1 at the creature's own size).
 */
export abstract class PlainsKind extends Kind {
  /** How many steps the smoke goes through after its first */
  static readonly SMOKE_STEPS = 6
  /** The smoke's size (raw frames), the frames each step shows, and its sound */
  static readonly SMOKE_SIZE = 32
  static readonly SMOKE_WAIT = 4
  static readonly SMOKE_SOUND = 12
  /** How far below the screen a creature waits out of sight */
  static readonly BELOW = 3000

  /** The number of the slot it lives in. */
  get slotNumber (): number { return this.creatures.slots.indexOf(this.c) }

  /** Whether a creature (this one unless given) shows a frame, by name. */
  shows (name: string, c: Creature = this.c): boolean {
    return c.frame === this.creatures.data.frames[name]?.address
  }

  /** Show a step of the smoke. */
  smoke (step: number): void {
    this.show('smoke-' + step)
  }

  /** Go up in smoke ($C43E, $BA4A less its walking): the smoke's sound, then its steps, SMOKE_WAIT frames each, from
   * the first already showing. */
  * burst (): Turns {
    this.world.sound(PlainsKind.SMOKE_SOUND)
    this.c.countA = PlainsKind.SMOKE_STEPS
    do {
      yield * this.waitB(PlainsKind.SMOKE_WAIT)
      this.smoke(PlainsKind.SMOKE_STEPS + 1 - this.c.countA)
    } while (--this.c.countA !== 0)
  }

  /** Go up in smoke from below the screen ($B764): risen by BELOW for the burst, then back down, the smoke's first
   * frame showing again. */
  * burstRisen (): Turns {
    this.world.sound(PlainsKind.SMOKE_SOUND)
    this.c.y -= PlainsKind.BELOW
    this.c.countA = PlainsKind.SMOKE_STEPS
    do {
      yield * this.waitB(PlainsKind.SMOKE_WAIT)
      this.smoke(PlainsKind.SMOKE_STEPS + 1 - this.c.countA)
    } while (--this.c.countA !== 0)
    this.c.y += PlainsKind.BELOW
    this.smoke(0)
  }

  /** Gone, to come again. */
  * gone (): Turns {
    this.vanish()
  }
}
