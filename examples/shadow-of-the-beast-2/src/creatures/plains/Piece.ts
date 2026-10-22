import type { Turns } from '../Kind.ts'
import { PlainsKind } from './PlainsKind.ts'

/**
 * A piece of the way the ogre's fall sends flying (spawned into slots 9 and 10, $C82A and $C822): it turns over
 * through its frames as it flies, out and down ever faster, the left piece leftwards, the right piece rightwards,
 * until its fall is done.
 */
export class Piece extends PlainsKind {
  /** Each by its slot: where it starts, how many frames between its strides and the stride */
  static readonly PIECES: Record<number, { x: number, every: number, stride: number }> = {
    9: { x: 21072, every: 3, stride: -1 },
    10: { x: 21088, every: 2, stride: 1 }
  }
  static readonly START_Y = 16736
  /** Its frames (piece-0 to piece-22, the pieces starting part way round), shown TURN frames each */
  static readonly FRAMES = 23
  static readonly TURN = 4
  /** The fall: so many frames at each drop, the last with no frames ending it */
  static readonly FALL: Array<[number, number]> = [[12, 1], [11, 2], [80, 3], [0, 0]]

  /** The frame it shows, frames to its next turn and to its next stride; frames left at its drop, and the drop; which
   * drop is next */
  declare turned: number
  declare turnLeft: number
  declare strideLeft: number
  declare fallLeft: number
  declare drop: number
  declare fall: number

  * life (): Turns {
    const p = Piece.PIECES[this.slotNumber]
    this.turned = Array.from({ length: Piece.FRAMES }, (_, n) => n).find((n) => this.shows('piece-' + n)) ?? 0
    this.turnLeft = Piece.TURN
    this.strideLeft = p.every
    this.fallLeft = 0
    this.drop = 0
    this.fall = 0
    this.c.x = p.x
    this.c.y = Piece.START_Y
    for (;;) {
      this.flying(p)
      yield
    }
  }

  /** A frame of the flight ($C83A). */
  flying (p: { every: number, stride: number }): void {
    if (--this.turnLeft === 0) {
      this.turnLeft = Piece.TURN
      this.turned = (this.turned + 1) % Piece.FRAMES
      this.show('piece-' + this.turned)
    }
    if (--this.strideLeft === 0) {
      this.strideLeft = p.every
      this.c.x += p.stride
    }
    if (--this.fallLeft <= 0) {
      const [frames, drop] = Piece.FALL[this.fall]
      this.fallLeft = frames
      if (frames === 0) this.become(this.gone())
      this.drop = drop
      this.fall++
    }
    this.c.y += this.drop
  }
}
