import type { Turns } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'

/** One of the two ways a lurker faces: what differs in its rise, launch and retreat. */
interface LurkerWay {
  name: string
  /** Its x across: -1 left, 1 right */
  sign: number
  /** Where it comes up: one of four places along x, by chance */
  places: number[]
  /** The slot of the first of its pair, and the slots its spores go into: the first's and the other's; the spore */
  first: number
  spore: string
  sporeSlots: [number, number]
  /** Its move as it launches, and back after */
  launch: [number, number]
  back: [number, number]
  /** Its last two moves after its last frame, going back down, and its retreat below the screen */
  after: [[number, number], [number, number]]
  retreat: [number, number]
  /** Its rest below, and the first's rest more */
  rest: number
  firstRest: number
}

/**
 * The lurkers below the ground west of the pygmies' wood (group 4, slots 0 to 3, $CC9E facing left and $CF7E right):
 * each comes up at one of four places by chance, crawls a little, rears through its frames, launches a spore, and
 * hops back below the screen to rest a while before the next. The first of each pair rests longer.
 */
export class Lurker extends KaramoonKind {
  /** How far below the screen it waits */
  static readonly BELOW = 1000
  /** Its crawl as it comes up: so many frames of each move across (times its sign), and its hop back the other way
   * after the launch */
  static readonly CRAWL: Array<[number, number]> = [[1, 3], [1, 3], [4, 2], [6, 1]]
  static readonly HOP: Array<[number, number]> = [[1, 2], [1, 2], [3, 3], [1, 4], [1, 4]]
  /** Rearing: each frame after a move, held so many frames */
  static readonly REAR: Array<[[number, number], number, number]> = [[[0, 0], 1, 8], [[0, 0], 0, 6], [[0, -4], 2, 8], [[0, 2], 3, 2], [[0, 1], 4, 8], [[0, -3], 5, 2]]
  static readonly LAUNCH_WAIT = 8
  static readonly WAYS: LurkerWay[] = [
    { name: 'lurker-left-', sign: -1, places: [16473, 16326, 16121, 15974], first: 0, spore: 'spore-left', sporeSlots: [7, 8], launch: [-16, -8], back: [16, 6], after: [[4, 0], [4, 0]], retreat: [-9, 1006], rest: 50, firstRest: 20 },
    { name: 'lurker-right-', sign: 1, places: [16485, 16338, 16133, 15986], first: 2, spore: 'spore-right', sporeSlots: [9, 10], launch: [0, -8], back: [0, 6], after: [[12, 0], [-4, 0]], retreat: [-7, 1006], rest: 54, firstRest: 14 }
  ]

  /** Its way: the first pair of slots faces left, the second right. */
  get way (): LurkerWay { return Lurker.WAYS[this.slotNumber < Lurker.WAYS[1].first ? 0 : 1] }

  /** Up, a launch and back down, over and over ($CCA8 and $CCC2; $CF88 and $CFA2). */
  * life (): Turns {
    const w = this.way
    for (;;) {
      this.c.x = w.places[this.random() & 3]
      this.c.y -= Lurker.BELOW
      yield
      yield * this.flight(Lurker.CRAWL.map(([frames, dx]) => [frames, dx * w.sign, 0]))
      for (const [[dx, dy], frame, held] of Lurker.REAR) {
        this.c.x += dx
        this.c.y += dy
        this.show(w.name + frame)
        yield * this.waitB(held)
      }
      this.c.x += w.launch[0]
      this.c.y += w.launch[1]
      this.show(w.name + 6)
      this.spawn(this.slotNumber === w.first ? w.sporeSlots[0] : w.sporeSlots[1], w.spore)
      yield * this.waitB(Lurker.LAUNCH_WAIT)
      this.c.x += w.back[0]
      this.c.y += w.back[1]
      this.show(w.name + 2)
      yield
      yield * this.flight(Lurker.HOP.map(([frames, dx]) => [frames, -dx * w.sign, 0]))
      this.show(w.name + 7)
      yield * this.flight(w.after.map(([dx, dy]) => [1, dx, dy]))
      this.c.x += w.retreat[0]
      this.c.y += w.retreat[1]
      this.show(w.name + 0)
      yield * this.waitB(w.rest)
      if (this.slotNumber === w.first) yield * this.waitB(w.firstRest)
    }
  }
}
