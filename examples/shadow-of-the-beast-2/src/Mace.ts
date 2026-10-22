import type { IndexedSheet, IndexedSurface } from '../../../index.ts'
import type { Facing } from './Hero.ts'

/**
 * The hero's mace: a spiked ball on a chain of three links, swung out from his shoulder while fire is held and drawn
 * back when it is let go or the chain is out to its length. Each piece's place is kept as the original keeps it, in
 * steps of 2 pixels from a start for each facing: the ball and the first link go out 3 a step, the second link once
 * the ball is 12 out, the third once it is 21 out; the chain is out to its length at 27. Drawing back, the links
 * follow while the ball is out that far; the swing ends when the ball is back past its start.
 */
export class Mace {
  /** Each piece's start for each facing, and where the screen's x 0 is in the same steps */
  static readonly START: Record<Facing, number[]> = { right: [0x95, 0x8d, 0x8e, 0x8f], left: [0x83, 0x8b, 0x8a, 0x89] }
  static readonly STEP = 3
  /** How far out the ball is when the second and third links begin to move, and the chain's length */
  static readonly SECOND = 12
  static readonly THIRD = 21
  static readonly LENGTH = 27
  /** How far out the ball must still be for the links to follow it back; where the swing ends */
  static readonly FOLLOW = 3
  static readonly END = -3
  /** The pieces' rows below the top of the hero's picture: the ball's, the links' */
  static readonly BALL_ROW = 9
  static readonly LINK_ROW = 16
  /** Where the hero's picture is in the steps' frame: the screen's x of step 0 less his picture's left */
  static readonly ORIGIN = 272

  declare sheet: IndexedSheet
  declare pieces: Record<Facing, number[]>
  declare facing: Facing
  /** How far out each piece is */
  declare out: number[]
  declare drawingBack: boolean
  /** Steps since the swing began */
  declare steps: number
  declare swinging: boolean

  constructor ({ sheet, pieces }: { sheet: IndexedSheet, pieces: Record<Facing, number[]> }) {
    this.sheet = sheet
    this.pieces = pieces
    this.facing = 'right'
    this.out = [0, 0, 0, 0]
    this.drawingBack = false
    this.steps = 0
    this.swinging = false
  }

  /** Begin a swing the way he faces. */
  swing (facing: Facing): void {
    this.facing = facing
    this.out = [0, 0, 0, 0]
    this.drawingBack = false
    this.steps = 0
    this.swinging = true
  }

  /** One step of the swing, fire held or not; false when it has ended. */
  update (fire: boolean): boolean {
    if (!this.swinging) return false
    this.steps++
    const o = this.out
    const S = Mace.STEP
    if (!this.drawingBack && !fire) this.drawingBack = true
    if (!this.drawingBack) {
      o[0] += S
      o[1] += S
      if (o[0] >= Mace.SECOND) o[2] += S
      if (o[0] >= Mace.THIRD) o[3] += S
      if (o[0] === Mace.LENGTH) this.drawingBack = true
    } else {
      o[0] -= S
      if (o[0] >= Mace.FOLLOW) {
        o[1] -= S
        if (o[0] >= Mace.SECOND) o[2] -= S
        if (o[0] >= Mace.THIRD) o[3] -= S
      } else if (o[0] < Mace.END) {
        this.swinging = false
      }
    }
    return this.swinging
  }

  /** Draw the swing, the hero's picture's top left at (left, top) (lower when he ducks), the ball and first link in
   * the first colour table, the other links in the second. */
  draw (frame: IndexedSurface, left: number, top: number, map: number[][], clip?: { x: number, y: number, width: number, height: number }): void {
    if (!this.swinging || this.steps === 0) return
    const way = this.facing === 'right' ? 1 : -1
    const starts = Mace.START[this.facing]
    // The links first, the ball over them
    for (let i = 3; i >= 0; i--) {
      const at = starts[i] + way * this.out[i]
      const x = left + 2 * at - Mace.ORIGIN
      const y = top + (i === 0 ? Mace.BALL_ROW : Mace.LINK_ROW)
      this.sheet.draw(frame, this.pieces[this.facing][i], x, y, { key: 0, map: map[i < 2 ? 0 : 1], clip })
    }
  }
}
