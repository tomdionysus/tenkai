// The robots a deck lists, made from their listed type: each type is a robot class and the way it patrols. The odd
// types (a robot destroyed or taken over on an earlier visit) make nothing.

import { Robot } from './Robot.ts'
import type { RobotKind, RobotLook } from './Robot.ts'
import type { RobotClasses } from '../../common/RobotClasses.ts'
import type { Deck } from './Deck.ts'

/** A robot type: its class's number, its patrol's kind, and its legs. */
interface RobotType extends RobotLook {
  form: number
  kind: RobotKind
}

// Each robot type: its class (by number in the class table), its patrol's kind, and how its legs move (see Robot):
// 'always' an animation that never stops, 'restart' one begun again at each walk and held at each stop, 'resume' one
// held and let go on, 'heavy' a frame for standing and one for walking (and a recoil when it fires), 'march' the
// 729's single walk
const TYPES: Record<number, RobotType> = {
  42: { form: 1, kind: 'flee', legs: 'always', walk: 'fleeWalking' }, // 123
  44: { form: 2, kind: 'flee' }, // 296
  46: { form: 3, kind: 'flee' }, // 302
  48: { form: 4, kind: 'burst', legs: 'always', walk: 'burstWalking' }, // 476
  50: { form: 5, kind: 'guard', legs: 'restart', walk: 'legsWalking' }, // 614
  52: { form: 8, kind: 'sniper', legs: 'resume', walk: 'legsWalking' }, // 742
  54: { form: 9, kind: 'burst' }, // 783
  56: { form: 6, kind: 'burst' }, // 683
  58: { form: 12, kind: 'gunHead', unseen: true }, // 821 (its head is its picture)
  60: { form: 10, kind: 'walkingGun' }, // 734
  62: { form: 11, kind: 'walkingGun', legs: 'always', walk: 'burstWalking' }, // 852
  70: { form: 5, kind: 'sentry' }, // 614, standing guard
  72: { form: 7, kind: 'emplacement', legs: 'march', walk: 'emplacementMarching' }, // 729
  74: { form: 14, kind: 'heavy', legs: 'heavy', recoil: 'heavyRecoil' }, // 999
  76: { form: 13, kind: 'listedRaider', legs: 'restart', walk: 'legsWalking' } // 500, a listed raider
}

const RAIDER = 13 // the raiders' class
const RAIDER_HEADING = 0x40
const RAIDER_LOOK: RobotLook = { legs: 'restart', walk: 'legsWalking' }

export class RobotMaker {
  declare classes: RobotClasses

  /**
   * @param options
   * @param options.classes the robot classes
   */
  constructor ({ classes }: { classes: RobotClasses }) {
    this.classes = classes
  }

  /** A listed robot: { type, entry, x, y, heading, deck }, or null when its type makes nothing. */
  make ({ type, entry, x, y, heading, deck }: { type: number, entry: number, x: number, y: number, heading: number, deck: Deck }): Robot | null {
    const t = TYPES[type]
    if (!t) return null
    return new Robot({ form: t.form, kind: t.kind, cls: this.classes.of(t.form * Robot.CLASS_SIZE), x, y, heading, deck, entry, look: t })
  }

  /** A raider come aboard at a place (in pixels). */
  raider ({ x, y, deck }: { x: number, y: number, deck: Deck }): Robot {
    return new Robot({ form: RAIDER, kind: 'raider', cls: this.classes.of(RAIDER * Robot.CLASS_SIZE), x, y, heading: RAIDER_HEADING, deck, entry: null, look: RAIDER_LOOK })
  }
}
