import type { Ram } from './Ram.ts'

/** What the people's routines work with: the original's memory, its random numbers, and the parts of the game
 * outside it. */
export interface TalkRoutineWorld {
  ram: Ram
  /** The original's random number ($26A) */
  random (): number
  /** The item offered ($3CB) used up ($59D8) */
  useOffered (): void
  /** The sprite object spawned from an entry of the game's table, unless its kill flag is set ($6AD0) */
  give (entry: number): void
}

/**
 * A routine an answer or an offer runs before its message: given where the talk reads the message next (A2), it
 * gives back where to read it, so that it may choose another message.
 */
export type TalkRoutine = (world: TalkRoutineWorld, next: number) => number

/** The hero on a ladder; the old man's ring given back; the old man's gift given; Barloom's door opened */
const ON_LADDER = 0x3c4
const RING_BACK = 0x454
const GIFT_GIVEN = 0x456
const BARLOOM_OPEN = 0x457
const IN_HAND = 0x356
/** Set by TEN PINTS: the hero is not hurt ($6E78) */
const CHEAT = 0x1816
/** The ring, and the other thing the old man would take */
const RING = 7
const OTHER = 12

/** The money and the score (BCD, the low three bytes of each), and where the score's message keeps their digits */
const MONEY = 0x2b0
const SCORE = 0x2b4
const MONEY_DIGITS = 0x2987
const SCORE_DIGITS = 0x299b

/** Six BCD digits written as characters. */
const digits = (ram: Ram, at: number, value: number): void => {
  for (let i = 0; i < 6; i++) ram.setB(at + i, 0x30 + ((value >>> (20 - i * 4)) & 15))
}

/** The old man's answers, each with another once his ring is back ($CAC6 on, 12 bytes apart; the others at $CB86 on). */
const OLD_MAN: Array<[number, TalkRoutine]> = Array.from({ length: 16 }, (_, k) => [
  0xcac6 + k * 12,
  ({ ram }, next) => (ram.b(RING_BACK) ? 0xcb86 + k * 4 : next)
])

/**
 * The people's routines, written again from the original's: by place, by address (the places' people files: file 21
 * Karamoon's, file 3 the goblins', file 45 the plains', file 30 Barloom's, file 42 the lake's).
 */
export class TalkRoutines {
  /** The program's own, for every place */
  static readonly PROGRAM = new Map<number, TalkRoutine>([
    // The money and the score written into their message ($29A2)
    [0x29a2, ({ ram }, next) => {
      digits(ram, MONEY_DIGITS, ram.l(MONEY))
      digits(ram, SCORE_DIGITS, ram.l(SCORE))
      return next
    }]
  ])

  static readonly BY_PLACE: Record<string, Map<number, TalkRoutine>> = {
    karamoon: new Map<number, TalkRoutine>([
      // TEN PINTS
      [0xb68e, ({ ram }, next) => {
        ram.setB(CHEAT, 1)
        return next
      }],
      // One of two answers, at random
      [0xb880, (w, next) => (w.random() & 1 ? 0xb87c : next)]
    ]),
    goblins: new Map<number, TalkRoutine>([
      // Other answers to the hero on a ladder
      [0xb130, ({ ram }, next) => (ram.b(ON_LADDER) ? 0xb12c : next)],
      [0xb13c, ({ ram }, next) => (ram.b(ON_LADDER) ? 0xb11e : next)],
      // One of three answers, at random (two in four the first)
      [0xb34c, (w, next) => {
        const n = w.random() & 3
        if (n === 0) return next
        return n === 1 ? 0xb348 : 0xb344
      }]
    ]),
    plains: new Map<number, TalkRoutine>([
      ...OLD_MAN,
      // His ring given back
      [0xceec, (w, next) => {
        w.useOffered()
        w.ram.setB(RING_BACK, 1)
        return next
      }],
      // What he takes: before, the ring or the other thing; after, his thanks for the ring, or another answer
      [0xcefa, ({ ram }, next) => {
        const item = ram.b(IN_HAND)
        if (!ram.b(RING_BACK)) return item === RING || item === OTHER ? next : 0xcf16
        return item === RING ? 0xcf2e : 0xcf5e
      }],
      // His gift: what was offered used up, and the object he gives spawned
      [0xcf3e, (w, next) => {
        w.useOffered()
        w.ram.setB(GIFT_GIVEN, 1)
        w.give(0x44a40)
        return next
      }]
    ]),
    barloom: new Map<number, TalkRoutine>([
      [0xe228, ({ ram }, next) => {
        ram.setB(BARLOOM_OPEN, 1)
        return next
      }]
    ]),
    lake: new Map<number, TalkRoutine>([
      // Answers read from elsewhere
      [0xd800, () => 0xd808],
      [0xd814, () => 0xd81c],
      [0xd8ac, () => 0xd8b4]
    ])
  }

  /** A place's routines (the east of the plains has the plains'), and the program's. */
  static of (place: string): Map<number, TalkRoutine> {
    return new Map([...TalkRoutines.PROGRAM, ...(TalkRoutines.BY_PLACE[place === 'plains-east' ? 'plains' : place] ?? [])])
  }
}
