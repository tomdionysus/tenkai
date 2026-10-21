import { ROW } from './TransferBoard.ts'
import type { Random } from './Random.ts'
import type { Transfer } from './Transfer.ts'

// The transfer game's circuit for one side, made afresh at random as the original makes it: 14 rows of 4 cells (see
// TransferBoard). Column 0 is all wires (where pulsers go in), column 3 the row's end; columns 1 and 2
// get a random part. A cell's bits 2-4 are its part (1 wire, 2 a split up and down, 3 a join from above and below, 4
// a dead end, 5 a lasting emitter, 6 a colour changer, 7 a part's other half), bits 0-1 how lit it is, bit 15 marks a
// cell a part has used (nothing is made there), and the high half carries a signal while one passes.

// A cell's parts (bits 2-4)
const WIRE = 4
const SPLIT = 8
const JOIN = 0xc
const DEAD_END = 0x10
const EMITTER = 0x14
const CHANGER = 0x18
const OTHER_HALF = 0x1c
// Bit 15: a cell a part has used
const USED = 0x8000
const EMPTY = USED
const USED_DEAD_END = USED | DEAD_END
const USED_SPLIT = USED | SPLIT
const USED_OTHER_HALF = USED | OTHER_HALF
const CELLS = 0x38 // 14 rows of 4
const ROWS_BETWEEN = 12
// The random numbers' parts: 0-15 for odds in sixteen, and 0-15 from bits 2-5 to pick a part with
const ODDS = 0xf
const PICK = 0x3c
const SPLIT_ODDS = 3 // a used dead end becomes a split three times in sixteen

export class CircuitMaker {
  declare transfer: Transfer
  declare random: Random

  /**
   * @param options
   * @param options.transfer the transfer game's board and sides
   * @param options.random
   */
  constructor ({ transfer, random }: { transfer: Transfer, random: Random }) {
    this.transfer = transfer
    this.random = random
  }

  /** The current side's circuit: cleared, the first row, 12 rows between, the last row. */
  make (): void {
    const m = this.transfer.board
    // The side's circuit is on the board while a game is made
    const board = this.transfer.now.board as number
    for (let i = 0; i < CELLS; i++) m.setCell(board + i, 0)
    let at = this.endRow(board)
    for (let i = 0; i < ROWS_BETWEEN; i++) at = this.row(at)
    this.endRow(at)
  }

  rnd (): number { return this.random.next() }
  cell (at: number): number { return this.transfer.board.cell(at) }
  used (at: number): boolean { return (this.transfer.board.cell(at) & USED) !== 0 }

  // The first and last rows: no part reaching up or down out of the circuit
  endRow (at: number): number {
    const m = this.transfer.board
    if (!this.used(at)) m.setCell(at, WIRE)
    at += 1
    if (!this.used(at) && this.cell(at) !== OTHER_HALF) {
      if ((this.rnd() & ODDS) === 0) this.part(at, EMITTER)
      else this.wire(at)
    }
    at += 1
    if (!this.used(at) && this.cell(at) !== OTHER_HALF) {
      switch ((this.rnd() & PICK) >> 2) {
        case 0: this.part(at, EMITTER); break
        case 1: this.part(at, CHANGER); break
        default: this.wire(at)
      }
    }
    return at + 2
  }

  row (at: number): number {
    const m = this.transfer.board
    if (!this.used(at)) m.setCell(at, WIRE)
    at += 1
    const second = this.cell(at)
    if (second & USED) {
      if (second === USED_DEAD_END && (this.rnd() & ODDS) < SPLIT_ODDS) this.split(at)
    } else if (second !== OTHER_HALF) {
      switch ((this.rnd() & PICK) >> 2) {
        case 0: this.part(at, EMITTER); break
        case 1: case 3: this.split(at); break
        case 2: this.join(at); break
        default: this.wire(at)
      }
    }
    at += 1
    if (!this.used(at) && this.cell(at) !== OTHER_HALF) {
      switch ((this.rnd() & PICK) >> 2) {
        case 0: this.part(at, EMITTER); break
        case 1: this.part(at, CHANGER); break
        case 2: case 4: this.split(at); break
        case 3: this.join(at); break
        default: this.wire(at)
      }
    }
    return at + 2
  }

  // A wire, or nothing when the cell to the left is used
  wire (at: number): void {
    const m = this.transfer.board
    if (this.used(at - 1)) m.setCell(at, EMPTY)
    else if (!this.used(at)) m.setCell(at, WIRE)
  }

  part (at: number, value: number): void {
    this.transfer.board.setCell(at, this.used(at - 1) ? EMPTY : value)
  }

  // A split: the signal goes on up and down a row; the cells above and below are its other halves, and the cells
  // before them are used. Not where it would meet another part.
  split (at: number): void {
    const m = this.transfer.board
    if (this.used(at - 1) || this.cell(at - ROW - 1) === OTHER_HALF || this.cell(at - ROW - 3) === USED_SPLIT ||
      this.cell(at - ROW) === USED_OTHER_HALF || this.cell(at - ROW) === OTHER_HALF || this.cell(at - ROW + 1) === JOIN) {
      this.wire(at)
      return
    }
    m.setCell(at - ROW, OTHER_HALF)
    m.setCell(at + ROW, OTHER_HALF)
    m.setCell(at, USED_SPLIT)
    if (!(this.cell(at - ROW - 1) & USED)) m.setCell(at - ROW - 1, USED_DEAD_END)
    if (!this.used(at + ROW - 1)) m.setCell(at + ROW - 1, USED_DEAD_END)
  }

  // A join: the signals from the rows above and below meet and go on along this row
  join (at: number): void {
    const m = this.transfer.board
    if (this.used(at - ROW - 1) || this.cell(at - ROW) === USED_OTHER_HALF || this.cell(at - ROW) === OTHER_HALF ||
      this.cell(at - ROW - 3) === JOIN) {
      this.wire(at)
      return
    }
    m.setCell(at - ROW, USED_OTHER_HALF)
    m.setCell(at + ROW, USED_OTHER_HALF)
    m.setCell(at, JOIN)
    const d = this.cell(at - ROW + 1)
    if (d !== USED_OTHER_HALF && d !== JOIN && d !== OTHER_HALF) m.setCell(at - ROW + 1, EMPTY)
    if (!this.used(at - 1)) m.setCell(at - 1, USED_DEAD_END)
  }
}
