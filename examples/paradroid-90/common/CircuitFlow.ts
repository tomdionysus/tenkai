// The transfer game's signals: each pass, a side's three columns of parts move the signals one cell along, left to
// right and row by row (a signal is the cell's high half; a part passes it on to the cell it feeds and lights up a
// step, and dims a step when nothing passes), and the rows' ends are then compared: a row is won by the side whose
// signal reaches its end with the greater high 8 bits. The original draws each part as it changes; only the drawing's text
// (a pulser burnt out) moves the logic's text cursor, and the busy count tells the end of the game when all has settled.

import { OWNERS, LEFT, RIGHT, ROW } from './TransferBoard.ts'
import type { TransferBoard } from './TransferBoard.ts'
import type { Transfer } from './Transfer.ts'
import type { TextCursor } from './TextCursor.ts'

/** Where the parts' pictures are stamped as they light and dim. */
export interface CircuitCues {
  stamp (frame: number, x: number, y: number): void
}

const ROWS = 14
const COLUMNS = 3
const TOP = 0x36
const ROW_HEIGHT = 10
// The row lights down the middle, owned left, neither or right
const LIGHTS = 0x163
const LIGHTS_X = 0x98
const LIGHTS_TOP = 0x31
const END = 3 // a row's end, column 3
// A cell's bits: its part (bits 2-4) and how lit it is (bits 0-1)
const PART = 0x1c
const LIT = 3
const UNLIT = 0xfffc
const LIT_WIRE = 7 // a wire, fully lit
// A pulser's count: an emitter's goes round from 0xff down to 0xfb
const EMITTER_COUNT = 0xff
const EMITTER_WRAP = 0xfb
const TEXT_ABOVE = 5 // a burnt-out pulser's text, above the part
// A row's owner
const OWNED_LEFT = 0
const OWNED_BY_NEITHER = 1
const OWNED_RIGHT = 2

export class CircuitFlow {
  declare transfer: Transfer
  declare text: TextCursor
  declare cues: CircuitCues

  /**
   * @param options
   * @param options.transfer the transfer game's board and sides
   * @param options.text
   * @param options.cues `stamp(frame, x, y)`: the parts' pictures drawn as they light and dim
   */
  constructor ({ transfer, text, cues }: { transfer: Transfer, text: TextCursor, cues: CircuitCues }) {
    this.transfer = transfer
    this.text = text
    this.cues = cues
  }

  get board (): TransferBoard { return this.transfer.board }

  /** The current side's signals moved on a cell. */
  flow (): void {
    const side = this.transfer.now
    // The side's circuit is on the board while a game is played
    const board = side.board as number
    let x = side.x
    for (let c = 0; c < COLUMNS; c++) {
      let y = TOP
      for (let r = 0; r < ROWS; r++) {
        this.part(board + c + r * ROW, x, y)
        y += ROW_HEIGHT
      }
      x = (x + side.step * 2) & 0xffff
    }
  }

  part (cell: number, x: number, y: number): void {
    switch ((this.board.cell(cell) & PART) >> 2) {
      case 1: this.wire(cell, x, y); break
      case 2: this.split(cell, x, y); break
      case 3: this.join(cell, x, y); break
      case 4: this.board.setSignal(cell, 0); break
      case 5: this.pulser(cell, x, y); break
      case 6: this.changer(cell, x, y); break
      default:
    }
  }

  busier (): void { this.transfer.active = this.transfer.active + 1 }

  // A step brighter or dimmer; the new level, or -1 when it was already at the end
  lightUp (cell: number): number {
    const m = this.board
    const w = m.cell(cell)
    if ((w & LIT) === LIT) return -1
    m.setCell(cell, (w & UNLIT) | ((w & LIT) + 1))
    return (w & LIT) + 1
  }

  dim (cell: number): number {
    const m = this.board
    const w = m.cell(cell)
    if ((w & LIT) === 0) return -1
    m.setCell(cell, (w & UNLIT) | ((w & LIT) - 1))
    return (w & LIT) - 1
  }

  across (x: number): number { return (x + this.transfer.now.step) & 0xffff }

  // Passes a signal into a cell unless one is there already
  feed (cell: number, signal: number): void {
    if (this.board.signal(cell) === 0) this.board.setSignal(cell, signal)
  }

  // A pulser counts its signal down while it sends; at the end of its count it burns out into a lit wire. A count
  // that reaches 0xfb goes back to 0xff: a pulser that emits for ever (an emitter part, set off by any signal).
  pulser (cell: number, x: number, y: number): void {
    const m = this.board
    const b = m.signal(cell)
    if (b === 0) return
    let d = (b - 1) & 0xff
    if (d === 0) {
      if (m.cell(cell) & LIT) {
        this.burnOut(cell, x, y)
        return
      }
      d = EMITTER_COUNT
    } else if (d === EMITTER_WRAP) d = EMITTER_COUNT
    else if (d < EMITTER_WRAP) this.busier()
    m.setSignal(cell, d)
    if (m.signal(cell + 1) === 0) m.setSignal(cell + 1, 1)
    this.cues.stamp(this.transfer.now.frames + 3 - (d & 3), x, y)
    const lit = this.lightUp(cell)
    if (lit >= 0) this.cues.stamp(this.transfer.now.framesOther + lit, this.across(x), y)
  }

  burnOut (cell: number, x: number, y: number): void {
    const m = this.board
    this.busier()
    m.setCell(cell, LIT_WIRE)
    this.text.x = x
    this.text.y = y - TEXT_ABOVE
    this.text.print('textWire')
    this.wire(cell, x, y)
  }

  // A wire's two halves drawn at its level
  wireAt (level: number, x: number, y: number): void {
    if (level < 0) return
    const f = this.transfer.now.framesOther + level
    this.cues.stamp(f, x, y)
    this.cues.stamp(f, this.across(x), y)
  }

  wire (cell: number, x: number, y: number): void {
    const m = this.board
    const b = m.signal(cell)
    if (b) {
      this.feed(cell + 1, b)
      m.setSignal(cell, 0)
      this.wireAt(this.lightUp(cell), x, y)
      return
    }
    const level = this.dim(cell)
    if (level >= 0) this.busier()
    this.wireAt(level, x, y)
  }

  // A split's arms up and down, a join's and a changer's out, drawn at the level
  armsAt (level: number, x: number, y: number, frames = this.transfer.now.framesOther): void {
    if (level < 0) return
    const f = frames + level
    this.cues.stamp(f, this.across(x), (y - ROW_HEIGHT) & 0xffff)
    this.cues.stamp(f, this.across(x), (y + ROW_HEIGHT) & 0xffff)
  }

  outAt (level: number, x: number, y: number, frames = this.transfer.now.framesOther): void {
    if (level < 0) return
    this.cues.stamp(frames + level, this.across(x), y)
  }

  split (cell: number, x: number, y: number): void {
    const m = this.board
    const b = m.signal(cell)
    if (!b) { this.armsAt(this.dim(cell), x, y); return }
    this.feed(cell - ROW + 1, b)
    this.feed(cell + ROW + 1, b)
    m.setSignal(cell, 0)
    this.armsAt(this.lightUp(cell), x, y)
  }

  join (cell: number, x: number, y: number): void {
    const m = this.board
    const b = m.signal(cell - ROW) & m.signal(cell + ROW)
    if (!b) { this.outAt(this.dim(cell), x, y); return }
    this.feed(cell + 1, b)
    m.setSignal(cell - ROW, 0)
    m.setSignal(cell + ROW, 0)
    this.outAt(this.lightUp(cell), x, y)
  }

  // A colour changer sends the signal on negated (it then counts for the other side)
  changer (cell: number, x: number, y: number): void {
    const m = this.board
    const b = m.signal(cell)
    if (!b) { this.outAt(this.dim(cell), x, y, this.transfer.other.framesOther); return }
    m.setSignal(cell + 1, (-b) & 0xff)
    m.setSignal(cell, 0)
    this.outAt(this.lightUp(cell), x, y, this.transfer.other.framesOther)
  }

  /**
   * The rows' ends compared: the left side's signal against the right side's (the signals' difference's sign), a row
   * kept as it was when neither signals; the owners (0 left, 1 neither, 2 right) summed into the result (14 a draw).
   */
  score (): void {
    const m = this.board
    const owners = OWNERS
    const left = LEFT + END
    const right = RIGHT + END
    let total = 0
    for (let r = 0; r < ROWS; r++) {
      const a = left + r * ROW
      const b = right + r * ROW
      let owner = m.cell(owners + r)
      const l = m.signal(a)
      const rt = m.signal(b)
      if (l | rt) {
        const d = (rt - l) & 0xff
        owner = d & 0x80 ? OWNED_LEFT : d === 0 ? OWNED_BY_NEITHER : OWNED_RIGHT
      }
      total += owner
      m.setSignal(a, 0)
      m.setSignal(b, 0)
      if (owner !== m.cell(owners + r)) {
        m.setCell(owners + r, owner)
        this.cues.stamp(LIGHTS + owner, LIGHTS_X, LIGHTS_TOP + r * ROW_HEIGHT)
      }
    }
    this.transfer.result = total
  }
}
