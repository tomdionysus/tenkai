import type { Creature } from '../Creature.ts'
import type { Creatures } from '../Creatures.ts'
import type { Camera } from '../Place.ts'
import type { CreatureWorld, HeroState } from './World.ts'

/** What a creature does over its turns: a generator, each yield the end of a frame's turn. */
export type Turns<Result = void> = Generator<void, Result, unknown>

/** Thrown by `become`: the turn goes on in the new behaviour at once, whatever was running unwound. */
export class Redirected {}

/**
 * A kind of creature written again as a class: what one of its creatures does (`life`), what it does when struck
 * to death (`die`) and when it touches the hero (`touched`), over the slot it lives in. A behaviour is a generator
 * that yields at the end of each frame's turn; `become` goes on in another behaviour in the same turn, as the
 * original's routines send a script elsewhere. The frames are the place's, by name; the world is the camera, the
 * hero, the random numbers and the other creatures.
 *
 * The original's scripts count on two counters of the slot, A and B, shared by their loops and their waits, and
 * cleared when a touch or a hit sends the script elsewhere but not when a routine does: a wait after a loop cut
 * short by a routine is itself cut short by the counter's leftover. So a kind keeps to the counters as the script
 * does: a loop of n passes is `this.c.countB = n; do { ... } while (--this.c.countB !== 0)`, and a wait is
 * `yield* this.waitB(n)` (or A), which is n frames from a cleared counter.
 */
export abstract class Kind {
  declare c: Creature
  declare creatures: Creatures

  constructor (c: Creature, creatures: Creatures) {
    this.c = c
    this.creatures = creatures
  }

  /** What it does from its first turn. */
  abstract life (): Turns

  /** Struck with no energy left: what it does then (none: nothing). */
  die (): Turns | null { return null }

  /** Touching the hero: what it does then, or null for nothing of its own (its damage is done once). */
  touched (): Turns | null { return null }

  /** The camera, as the creatures last saw it. */
  get camera (): Camera { return this.creatures.camera }

  /** The world outside the slot: the hero, the walls, the sprite object, the flags, the map and the ground. */
  get world (): CreatureWorld { return this.creatures.world }

  get hero (): HeroState { return this.world.hero }

  /** The original's random number. */
  random (): number { return this.creatures.random() }

  /** The creature in a slot, by number. */
  slot (n: number): Creature { return this.creatures.slots[n] }

  /** The command spawn: a definition of the place's (by name) into a slot (by number), relative to this creature. */
  spawn (slot: number, definition: string): void {
    this.creatures.spawnNamed(this.c, slot, definition)
  }

  /** The creature's x less the camera's: where it is from the screen's left plus 256. */
  get fromCamera (): number { return signed(this.c.x - this.camera.x) }

  /** Show a frame of the place's picture, by name; the creature takes the frame's size unless its mode is raw. */
  show (name: string): void {
    this.creatures.show(this.c, name)
  }

  /** The creature's size, for raw frames. */
  size (width: number, height: number): void {
    this.c.w = width / 8
    this.c.h = height
  }

  /** Whether it is harmful by touch, and what touching the hero does: nothing of its own (`true`: its damage once),
   * or a behaviour it goes on in. */
  touches (how: boolean | (() => Turns)): void {
    this.creatures.touches(this.c, how)
  }

  /** One pixel towards the hero, in x and in y, from its middle ($606C). */
  chase (): void {
    this.creatures.chase(this.c)
  }

  /** Gone for good: its kill flag set, its slot free. */
  kill (): void {
    this.creatures.remove(this.c)
  }

  /** Gone, to come again. */
  vanish (): void {
    this.creatures.vanish(this.c)
  }

  /** Go on in another behaviour from this turn, unwinding the one running. */
  become (behaviour: Turns): never {
    this.c.behaviour = behaviour
    throw new Redirected()
  }

  /** A wait on counter A or B, as the script commands waitA and waitB: from a cleared counter, the frames given;
   * from a counter with something left, that many less one. */
  * waitA (frames: number): Turns {
    yield * this.waitOn('countA', frames)
  }

  * waitB (frames: number): Turns {
    yield * this.waitOn('countB', frames)
  }

  * waitOn (counter: 'countA' | 'countB', frames: number): Turns {
    const c = this.c
    if (c[counter] === 0) {
      c[counter] = frames
      yield
    }
    for (;;) {
      c[counter] = c[counter] - 1
      if (c[counter] <= 0) return
      yield
    }
  }
}

/** A kind's class: made for a slot when a creature of the kind is spawned. */
export type KindClass = new (c: Creature, creatures: Creatures) => Kind

/** A word as a signed number. */
export const signed = (v: number): number => (v << 16) >> 16
