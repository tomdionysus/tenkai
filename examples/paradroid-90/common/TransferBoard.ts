// The transfer game's board: 140 cells, each a 16-bit number, one strip: the rows' owners (a cell a row: 0 left,
// 1 neither, 2 right), the robot's values for its rows, then the two circuits (14 rows of 4 cells each, the right's
// after the left's). A circuit cell's low half is its part and how lit it is, its high half a signal passing. Places
// on the board are cell numbers along the strip, so a split or join made at a circuit's edge marks the cells beyond
// it, in the other circuit or the row values, as the original's did, and the game plays on with those marks.

export const OWNERS = 0
export const VALUES = 14
export const LEFT = 28
export const RIGHT = 84
/** A circuit's row: the cells from one to the one below it. */
export const ROW = 4
const CELLS = 140
const SIGNAL_SHIFT = 8
const LOW = 0xff

export class TransferBoard {
  declare cells: number[]

  /** @param cells the cells to start with */
  constructor (cells: number[] = []) {
    this.cells = new Array(CELLS).fill(0)
    cells.slice(0, CELLS).forEach((v, i) => { this.cells[i] = v & 0xffff })
  }

  static get CELLS (): number { return CELLS }

  // A place off the board is a mistake in the remake
  check (i: number): void {
    if (i < 0 || i >= CELLS) throw new Error('off the transfer board at cell ' + i)
  }

  cell (i: number): number { this.check(i); return this.cells[i] }
  signedCell (i: number): number { return (this.cell(i) << 16) >> 16 }
  setCell (i: number, v: number): void { this.check(i); this.cells[i] = v & 0xffff }

  /** A cell's signal (its high half). */
  signal (i: number): number { return this.cell(i) >> SIGNAL_SHIFT }
  setSignal (i: number, v: number): void { this.setCell(i, ((v & LOW) << SIGNAL_SHIFT) | (this.cell(i) & LOW)) }

  values (): number[] { return this.cells.slice() }
}
