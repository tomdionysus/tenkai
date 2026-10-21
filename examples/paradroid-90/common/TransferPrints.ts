import { ROW } from './TransferBoard.ts'
import type { Transfer } from './Transfer.ts'
import type { TransferSide } from './TransferSide.ts'
import type { TextCursor } from './TextCursor.ts'

// The transfer screen's text as the original prints it: the parts of a circuit (each a few of the circuit font's
// letters at the cell's place) and, while a side is chosen, each side's row of pulsers and the columns under them.
// The pictures drawn between (the two droids, the panel) are the clients'; the printing moves the text cursor and
// is the logic's to keep.

const ROWS = 14
const TOP = 0x36
const ROW_HEIGHT = 10
const BOTTOM = 0x9f
const COLUMNS = 4
// A cell's part (bits 2-4), the parts with text from the wire (1) to the changer (6)
const PART = 0x1c
const LAST_PART = 6
// The parts' text above the cell's place: most a half row up, a split's and a join's arm higher, a split's other
// arm two rows below it
const TEXT_ABOVE = 5
const ARM_ABOVE = 0xc
const ARMS_APART = 0x14
// The pulsers in a row, three steps back from the side's first column
const PULSERS_BACK = 3
const PULSERS_TOP = 0x27

export class TransferPrints {
  declare transfer: Transfer
  declare text: TextCursor

  /**
   * @param options
   * @param options.transfer the transfer game's board and sides
   * @param options.text
   */
  constructor ({ transfer, text }: { transfer: Transfer, text: TextCursor }) {
    this.transfer = transfer
    this.text = text
  }

  print (name: string): void { this.text.print(name) }
  moveX (by: number): void { this.text.x = this.text.x + by }
  moveY (by: number): void { this.text.y = this.text.y + by }

  /** The current side's circuit, column by column. */
  circuit (): void {
    const t = this.transfer
    t.drawX = t.now.x
    // The side's circuit is on the board while a game is played
    for (let c = 0; c < COLUMNS; c++) this.column((t.now.board as number) + c)
  }

  column (first: number): void {
    const t = this.transfer
    const step = t.now.step
    t.drawY = TOP
    for (let r = 0; r < ROWS; r++) {
      const part = (t.board.cell(first + r * ROW) & PART) >> 2
      if (part >= 1 && part <= LAST_PART) {
        this.text.x = t.drawX
        this.text.y = t.drawY
        this.part(part, step)
      }
      t.drawY = t.drawY + ROW_HEIGHT
    }
    t.drawX = t.drawX + step * 2
  }

  part (part: number, step: number): void {
    switch (part) {
      case 1:
        this.moveY(-TEXT_ABOVE); this.print('textWire')
        this.moveX(step); this.print('textWire')
        break
      case 2:
        this.moveY(-ARM_ABOVE); this.print('textSplit')
        this.moveX(step); this.print('textWire')
        this.moveY(ARMS_APART); this.print('textWire')
        break
      case 3:
        this.moveY(-ARM_ABOVE); this.print('textJoin')
        this.moveX(step); this.print('textWire')
        break
      case 4:
        this.moveY(-TEXT_ABOVE); this.print('textEnd')
        break
      case 5:
        this.moveY(-TEXT_ABOVE); this.print('textRowMark')
        this.moveX(step); this.print('textCircuit')
        break
      default:
        this.moveY(-TEXT_ABOVE); this.print('textInverter')
        this.moveX(step); this.print('textInverted')
    }
  }

  /**
   * While a side is chosen: each side's pulsers in a row (two fewer than it has, then the last) above its column, the
   * column filled down to the bottom; the player's on the side chosen.
   */
  choosing (): void {
    const t = this.transfer
    this.print('textChoose')
    let left = t.droidPulsers
    let right = t.robotPulsers
    if (t.playerSide) [left, right] = [right, left]
    this.pulsers(t.now, left, 'textPulserLeft', 'textWire')
    this.pulsers(t.other, right, 'textPulserRight', 'textInverted')
  }

  pulsers (side: TransferSide, count: number, text: string, last: string): void {
    this.text.x = side.x + side.step * -PULSERS_BACK
    this.text.y = PULSERS_TOP
    for (let n = (count - 2) & 0xffff; ; n = (n - 1) & 0xffff) {
      this.print(text)
      if (n === 0) break
    }
    this.print(last)
    this.moveY(ROW_HEIGHT)
    while (this.text.signedY < BOTTOM) this.print('textColumnSpace')
  }
}
