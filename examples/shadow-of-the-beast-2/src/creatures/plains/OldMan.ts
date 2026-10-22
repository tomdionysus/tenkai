import type { Turns } from '../Kind.ts'
import { PlainsKind } from './PlainsKind.ts'

/**
 * The plains' old man (group 1, $C454; notes/talk.md): he stands shifting from foot to foot and talks of his stolen
 * ring. Struck down he falls, says nothing more, and lies there; come upon again once felled (the game's flag), he
 * lies there still.
 */
export class OldMan extends PlainsKind {
  /** Frames on each foot */
  static readonly SHIFT = 8
  /** Falling: four frames FALL_WAIT apart, then a drop before each of three more and one after */
  static readonly FALL_FRAMES = 4
  static readonly FALL_WAIT = 7
  static readonly FALL_DROPS = [7, 10, 11, 10]
  static readonly FALL_LATER = ['oldman-fall-5', 'oldman-fall-6', 'oldman-lying']
  /** Lying, found felled: this much lower than standing */
  static readonly LYING_DROP = 38

  die (): Turns { return this.falling() }

  * life (): Turns {
    if (this.world.flags.felled) {
      this.silence()
      this.become(this.lying())
    }
    for (;;) {
      yield * this.waitB(OldMan.SHIFT)
      this.show('oldman-1')
      yield * this.waitB(OldMan.SHIFT)
      this.show('oldman-0')
    }
  }

  /** Felled before ($C484): lying where he fell. */
  * lying (): Turns {
    this.c.y += OldMan.LYING_DROP
    this.show('oldman-lying')
    yield * this.still()
  }

  /** Lying still ($C490): unhittable. */
  * still (): Turns {
    this.c.mode = 1
    for (;;) yield
  }

  /** Struck down ($C498): felled for good; falling frame by frame, dropping as he goes, then still. */
  * falling (): Turns {
    this.world.flags.felled = 1
    this.show('oldman-fall-0')
    this.c.countA = OldMan.FALL_FRAMES
    do {
      yield * this.waitB(OldMan.FALL_WAIT)
      this.show('oldman-fall-' + (OldMan.FALL_FRAMES + 1 - this.c.countA))
    } while (--this.c.countA !== 0)
    for (let n = 0; n < OldMan.FALL_DROPS.length; n++) {
      this.c.y += OldMan.FALL_DROPS[n]
      yield * this.waitB(OldMan.FALL_WAIT)
      if (n < OldMan.FALL_LATER.length) this.show(OldMan.FALL_LATER[n])
    }
    this.silence()
    this.become(this.still())
  }

  /** No message, no talk, no offers taken ($C476). */
  silence (): void {
    this.c.message = 0
    this.c.talk = 0
    this.c.offers = 0
  }
}
