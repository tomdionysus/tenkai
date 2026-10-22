import type { Turns } from '../Kind.ts'
import { PlainsKind } from './PlainsKind.ts'

/** One of the swarm's four ways: its steps, where the swarm starts from, and where its leader starts from. */
export interface SwarmPath {
  steps: Array<[number, number]>
  start: [number, number]
  leaderStart: [number, number]
}

/**
 * The plains' swarm (notes/creatures.md; group 5: ten of these in slots 0 to 9 and their leader in slot 10, $B8B6 to
 * $B8DA): each waits its turn (four frames a slot, the last slot's first), then follows the leader's path a step a
 * frame; at the path's end it waits below the screen and starts again from the path's start. Struck, the leader
 * sends each of them on a few more steps (three a slot), then they go up in smoke as they walk, and start again.
 * The path, chosen by the leader, is the swarm's ($45A to $465 in the original): one of PATHS.
 */
export class Swarmer extends PlainsKind {
  /** The path the swarm follows now (its leader chooses one before any of them walks) */
  static path: SwarmPath
  /** Frames each waits for each slot after its own */
  static readonly TURN_WAIT = 4
  static readonly SLOTS = 10
  /** Its wait below the screen at the path's end */
  static readonly END_WAIT = 70
  /** Steps a slot it goes on after its leader is struck, before its smoke, and steps between the smoke's frames */
  static readonly ON_STEPS = 3
  static readonly SMOKE_STEPS_APART = 4
  /** The smoke's start is this much up and left */
  static readonly SMOKE_BACK = 4
  static readonly ENERGY = 3
  static readonly DAMAGE = 5

  /** How far along the path it is */
  declare pathIndex: number

  constructor (...args: ConstructorParameters<typeof PlainsKind>) {
    super(...args)
    this.pathIndex = 0
  }

  * life (): Turns {
    for (let n = Swarmer.SLOTS - this.slotNumber; n > 0; n--) yield * this.waitB(Swarmer.TURN_WAIT)
    this.become(this.walking())
  }

  /** Along the path ($B8DE): unhittable, a step a frame. */
  * walking (): Turns {
    this.c.mode = 1
    this.c.damage = Swarmer.DAMAGE
    this.show('swarmer')
    for (;;) {
      this.step()
      yield
    }
  }

  /** A step of the path ($B906); at its end, below the screen to wait. */
  step (): void {
    const s = Swarmer.path.steps[this.pathIndex]
    if (!s) this.become(this.waitingBelow())
    this.c.x += s[0]
    this.c.y += s[1]
    this.pathIndex++
  }

  /** Below the screen ($B8F4): END_WAIT frames, then from the start again. */
  * waitingBelow (): Turns {
    this.c.y += PlainsKind.BELOW
    this.c.countB = 0
    yield * this.waitB(Swarmer.END_WAIT)
    this.restart()
  }

  /** From the path's start ($B94A). */
  restart (): never {
    [this.c.x, this.c.y] = Swarmer.path.start
    this.pathIndex = 0
    this.become(this.walking())
  }

  /** Sent on by its leader's death ($B9DC to $BA00, by slot): ON_STEPS steps for each slot after its own and its
   * own, then harmless and unhittable it goes up in smoke, walking on; then whole again and below the screen. */
  * dying (): Turns {
    for (let n = Swarmer.SLOTS - this.slotNumber; n > 0; n--) {
      this.c.countB = Swarmer.ON_STEPS
      do {
        this.step()
        yield
      } while (--this.c.countB !== 0)
    }
    this.c.x -= Swarmer.SMOKE_BACK
    this.c.y -= Swarmer.SMOKE_BACK
    this.c.damage = 0
    this.c.energy = 0
    this.c.mode = -1
    this.smoke(0)
    this.size(PlainsKind.SMOKE_SIZE, PlainsKind.SMOKE_SIZE)
    yield * this.smokeWalking()
    this.c.energy = Swarmer.ENERGY
    this.c.mode = 1
    this.c.damage = Swarmer.DAMAGE
    this.show('swarmer')
    this.become(this.waitingBelow())
  }

  /** Up in smoke along the path ($BA4A): the smoke's steps, SMOKE_STEPS_APART steps of the path each. */
  * smokeWalking (): Turns {
    this.c.countA = PlainsKind.SMOKE_STEPS
    do {
      this.c.countB = Swarmer.SMOKE_STEPS_APART
      do {
        this.step()
        yield
      } while (--this.c.countB !== 0)
      this.smoke(PlainsKind.SMOKE_STEPS + 1 - this.c.countA)
    } while (--this.c.countA !== 0)
  }

  /** The swarm's four paths ($B886): each step's x and y, where the swarm starts and where its leader starts. */
  static readonly PATHS: SwarmPath[] = [
    {
      start: [14661, 16518],
      leaderStart: [14661, 16509],
      steps: [
        [-2, -2], [-2, -2], [-2, -2], [-2, -2], [-2, -2], [-2, -2], [-2, -2], [-2, -2], [-2, -2], [-3, -3], [-2, -2], [-2, -2], [-3, -2], [-2, -2],
        [-2, -1], [-2, -1], [-3, -2], [-3, -1], [-2, -1], [-3, -1], [-2, -1], [-3, -1], [-3, -1], [-3, 0], [-2, -1], [-3, 0], [-3, 0], [-3, 0],
        [-3, 0], [-3, 1], [-3, 1], [-2, 1], [-2, 1], [-2, 2], [-2, 2], [-2, 2], [-2, 3], [-1, 2], [-2, 3], [-1, 2], [-1, 3], [0, 2],
        [-1, 3], [0, 3], [0, 3], [0, 3], [1, 3], [1, 3], [0, 2], [1, 3], [1, 3], [1, 2], [1, 3], [2, 3], [2, 2], [3, 2],
        [2, 1], [2, 2], [3, 1], [2, 2], [3, 1], [2, 1], [3, 2], [3, 1], [2, 1], [2, 1], [3, 1], [2, 1], [3, 1], [3, 1],
        [3, 1], [2, 0], [3, 1], [2, 1], [3, 0], [3, 1], [3, 1], [3, 0], [3, 0], [3, 0], [3, 0], [3, 0], [3, 0], [3, 0],
        [3, -1], [3, 0], [3, 0], [3, 0], [3, -1], [3, 0], [3, 0], [3, 0], [2, -1], [3, 0], [3, 0], [3, -1], [3, 0], [3, -1],
        [2, 0], [3, 0], [3, -1], [3, 0], [3, -1], [3, 0], [2, -1], [3, 0], [3, -1], [3, 0], [2, -1], [3, -1], [3, 0], [3, -1],
        [3, -1], [2, 0], [3, -1], [2, -1], [3, 0], [3, -1], [2, -1], [3, -1], [3, -1], [2, -1], [3, -1], [3, -1], [2, -1], [3, -1],
        [2, -1], [3, -1], [2, -1], [3, -2], [2, -1], [2, -2], [3, -2], [2, -2], [2, -2], [2, -2], [1, -3], [1, -2], [-1, -3], [-1, -3],
        [-1, -2], [-2, -2], [-3, -2], [-2, -1], [-3, -1], [-3, -1], [-3, -1], [-3, 0], [-3, 0], [-3, 0], [-3, 1], [-2, 0], [-2, 1], [-3, 1],
        [-3, 1], [-3, 1], [-3, 1], [-3, 1], [-2, 1], [-2, 1], [-2, 1], [-2, 1], [-3, 1], [-2, 1], [-4, 1], [-3, 2], [-2, 1], [-3, 1],
        [-2, 1], [-3, 1], [-3, 2], [-3, 1], [-3, 1]
      ]
    },
    {
      start: [14661, 16518],
      leaderStart: [14661, 16509],
      steps: [
        [-2, -2], [-2, -2], [-2, -2], [-2, -2], [-2, -2], [-2, -2], [-2, -2], [-2, -2], [-2, -2], [-3, -3], [-2, -2], [-2, -2], [-3, -2], [-2, -2],
        [-2, -1], [-2, -1], [-3, -2], [-3, -1], [-2, -1], [-3, -1], [-2, -1], [-3, -1], [-3, -1], [-3, 0], [-2, -1], [-3, 0], [-3, 0], [-3, 0],
        [-3, 0], [-3, 0], [-2, 1], [-3, 2], [-3, 2], [-2, 2], [-3, 2], [-2, 3], [-1, 2], [-2, 3], [-1, 2], [-1, 3], [0, 3], [0, 3],
        [1, 3], [0, 3], [1, 2], [1, 2], [2, 3], [1, 2], [2, 3], [2, 2], [2, 2], [2, 2], [2, 2], [2, 2], [2, 2], [2, 2],
        [3, 2], [2, 1], [2, 2], [2, 1], [3, 2], [3, 1], [2, 1], [2, 1], [3, 2], [3, 1], [2, 1], [3, 1], [2, 1], [3, 1],
        [3, 1], [3, 0], [2, 1], [3, 1], [3, 0], [3, 1], [3, 0], [2, 1], [3, 0], [3, 0], [3, 0], [3, 1], [3, 0], [3, 0],
        [3, 0], [2, -1], [3, 0], [3, 0], [3, 0], [3, -1], [3, 0], [3, 0], [3, -1], [2, 0], [3, -1], [3, -1], [2, 0], [3, -1],
        [3, -1], [2, -1], [3, -1], [3, -1], [2, -1], [3, -1], [2, -1], [3, -1], [2, -1], [3, -2], [2, -1], [2, -2], [3, -2], [2, -2],
        [2, -1], [2, -2], [2, -3], [1, -2], [1, -3], [1, -3], [1, -3], [1, -3], [1, -3], [1, -3], [1, -2], [1, -3], [1, -2], [1, -2],
        [2, -3], [1, -2], [2, -3], [1, -2], [2, -3], [2, -2], [2, -2], [2, -2], [2, -2], [2, -2], [3, -2], [2, -1], [3, -1], [3, -1],
        [3, 0], [3, 0], [2, 1], [2, 1], [2, 2], [1, 3], [0, 3], [-2, 3], [-2, 2], [-2, 2], [-2, 1], [-3, 2], [-2, 1], [-3, 2],
        [-2, 1], [-3, 1], [-2, 1], [-3, 1], [-3, 1], [-2, 0], [-3, 1], [-3, 0], [-3, 1], [-3, 0], [-2, 0], [-3, 1], [-2, 1], [-3, 0],
        [-3, 1], [-2, 1], [-3, 0], [-3, 1], [-3, 1], [-4, 3], [-3, 2], [-3, 2], [-3, 2], [-3, 2], [-3, 2], [-3, 2], [-3, 2]
      ]
    },
    {
      start: [14661, 16518],
      leaderStart: [14661, 16509],
      steps: [
        [-3, -2], [-2, -2], [-2, -2], [-2, -2], [-3, -3], [-3, -3], [-2, -2], [-2, -2], [-2, -2], [-2, -2], [-2, -2], [-2, -2], [-3, -3], [-3, -3],
        [-1, -2], [-2, -2], [-1, -3], [-1, -2], [-1, -3], [0, -3], [1, -2], [2, -3], [2, -1], [3, 0], [3, 0], [4, 0], [3, 0], [3, 1],
        [3, 0], [3, 1], [3, 0], [3, 1], [2, 0], [3, 0], [3, 1], [3, 0], [3, 1], [2, 0], [3, 0], [3, 1], [3, 0], [3, 1],
        [3, 0], [3, 0], [2, 1], [3, 0], [3, 1], [3, 0], [3, 0], [2, 1], [3, 0], [3, 1], [3, 0], [3, 0], [3, 1], [3, 0],
        [2, 1], [3, 0], [3, 0], [3, 1], [3, 0], [2, 1], [3, 0], [3, 0], [3, 1], [3, 0], [2, 1], [3, 0], [3, 0], [3, 1],
        [4, 0], [3, 0], [3, 1], [3, 1], [3, 1], [2, 0], [3, 1], [2, 1], [3, 2], [2, 1], [2, 2], [3, 2], [1, 2], [2, 2],
        [1, 3], [1, 2], [0, 3], [0, 3], [0, 3], [-1, 3], [-1, 3], [-1, 2], [-2, 3], [-1, 2], [-2, 2], [-2, 3], [-2, 2], [-2, 2],
        [-2, 2], [-2, 2], [-3, 2], [-2, 2], [-2, 1], [-2, 2], [-3, 2], [-2, 1], [-2, 1], [-3, 2], [-2, 1], [-3, 2], [-2, 1], [-3, 2],
        [-2, 1], [-2, 1], [-3, 1], [-2, 1], [-3, 1], [-2, 1], [-3, 0], [-3, 1], [-3, 0], [-3, 1], [-3, 0], [-3, 0], [-3, 1], [-2, 0],
        [-3, 0], [-3, 0], [-3, 0], [-3, 0], [-3, 0], [-3, 0], [-3, 0], [-3, 0], [-3, 0], [-3, 0], [-3, 0], [-3, 0], [-3, 0], [-2, -1],
        [-3, 0], [-3, 0], [-3, 0], [-3, 0], [-3, -1], [-3, 0], [-3, 0], [-3, -1], [-3, 0], [-3, 0], [-2, -1], [-3, 0], [-3, -1], [-3, 0],
        [-2, -1], [-3, -1], [-3, 0], [-3, -1], [-2, -1], [-3, -1], [-2, -1], [-3, -2], [-3, -3], [-3, -3], [-2, -2], [-2, -2], [-1, -2], [-2, -2],
        [-2, -3], [-1, -2], [-2, -2], [-1, -3], [-1, -2], [-2, -3], [-1, -2], [-1, -3], [-1, -3], [0, -2], [-1, -3], [0, -3], [0, -3], [1, -3],
        [1, -2], [1, -3], [1, -2], [2, -2], [1, -2], [2, -1], [2, -1], [2, -1], [3, -1], [3, -1], [3, -1], [2, 0], [3, 0], [3, 0],
        [3, 0], [3, 0], [3, 0], [3, 1], [3, 2], [2, 2], [2, 2], [2, 3], [2, 2], [2, 2], [2, 2], [2, 2], [2, 2], [2, 2],
        [2, 2], [2, 2], [2, 2], [2, 2], [2, 2]
      ]
    },
    {
      start: [14739, 16529],
      leaderStart: [14739, 16520],
      steps: [
        [2, -2], [2, -1], [3, -2], [2, -2], [2, -1], [3, -2], [2, -2], [2, -1], [3, -2], [2, -1], [3, 0], [2, -1], [3, -1], [3, 0],
        [2, -1], [3, 0], [3, 0], [3, 0], [3, 0], [3, 0], [3, 1], [2, 1], [3, 1], [2, 2], [2, 3], [1, 3], [2, 3], [1, 2],
        [1, 3], [0, 2], [1, 3], [0, 3], [0, 4], [0, 3], [-1, 3], [0, 3], [-1, 3], [-1, 2], [-1, 3], [-1, 2], [-1, 1], [-1, 2],
        [-2, 2], [-2, 2], [-2, 2], [-3, 1], [-2, 1], [-3, 1], [-3, 0], [-3, 0], [-2, -1], [-3, -1], [-3, -2], [-2, -1], [-3, -2], [-2, -2],
        [-2, -2], [-2, -2], [-3, -3], [-2, -2], [-2, -2], [-3, -3], [-2, -2], [-2, -2], [-3, -2], [-2, -2], [-2, -1], [-2, -2], [-3, -2], [-2, -1],
        [-3, -2], [-2, -1], [-2, -2], [-3, -1], [-2, -2], [-2, -1], [-3, -1], [-2, -1], [-3, -2], [-2, -1], [-3, -2], [-2, 0], [-3, -2], [-2, -1],
        [-3, -1], [-2, -1], [-3, -1], [-3, -1], [-2, -1], [-3, -1], [-2, -1], [-3, 0], [-3, -1], [-2, -1], [-3, -1], [-3, 0], [-3, -1], [-3, 0],
        [-2, -1], [-3, 0], [-3, 0], [-3, -1], [-3, 0], [-3, 0], [-3, 0], [-3, 1], [-2, 0], [-3, 0], [-3, 1], [-3, 1], [-3, 1], [-2, 0],
        [-3, 2], [-2, 1], [-2, 2], [-3, 2], [-1, 2], [-2, 2], [-1, 3], [-1, 2], [-1, 3], [0, 3], [0, 3], [1, 3], [1, 3], [2, 3],
        [2, 2], [2, 2], [2, 2], [2, 2], [3, 2], [2, 1], [2, 2], [3, 1], [2, 1], [3, 2], [2, 1], [3, 1], [2, 1], [3, 1],
        [2, 1], [3, 1], [3, 1], [2, 0], [3, 1], [3, 1], [3, 1], [2, 0], [3, 1], [3, 0], [2, 1], [3, 0], [3, 1], [3, 0],
        [3, 0], [3, 1], [3, 0], [3, 0], [2, 1], [3, 0], [3, 0], [3, 0], [3, 0], [3, 0], [3, 0], [3, 0], [3, 0], [3, 0],
        [3, 0], [3, 0], [3, 0], [3, 0], [3, -1], [3, 0], [3, 0], [3, 0], [3, 0], [3, -1], [3, -1], [3, -1], [3, -1], [3, -2],
        [3, -2], [2, -2], [2, -2], [2, -2], [3, -2], [2, -2], [2, -2], [2, -2], [2, -2], [2, -2], [2, -3], [2, -2], [1, -2], [2, -2],
        [2, -3], [1, -2], [1, -2], [2, -3], [1, -3], [0, -2], [0, -3], [-1, -2], [-1, -2], [-2, -2], [-2, -2], [-3, -2], [-2, -1], [-3, -2],
        [-3, -1], [-2, -1], [-3, 0], [-3, -1], [-3, 0], [-2, 1], [-3, 0], [-3, 1], [-3, 1], [-4, 1], [-2, 1], [-2, 2], [-2, 1], [-3, 2],
        [-2, 2], [-2, 1], [-3, 3], [-2, 1], [-2, 2], [-3, 2]
      ]
    }
  ]
}
