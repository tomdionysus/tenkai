import { describe, it, expect } from 'vitest'
import { TransferPrints } from '../common/TransferPrints.ts'
import { Transfer } from '../common/Transfer.ts'
import { LEFT, RIGHT, ROW } from '../common/TransferBoard.ts'
import type { TextCursor } from '../common/TextCursor.ts'
import type { TransferStart } from '../common/Transfer.ts'

const TOP = 0x36

// A text cursor that records what is printed where; the column's space moves down a row
function fakeText () {
  return {
    x: 0,
    y: 0,
    printed: [] as [string, number, number][],
    get signedY () { return (this.y << 16) >> 16 },
    print (name: string) {
      this.printed.push([name, this.x, this.y])
      if (name === 'textColumnSpace') this.y += 10
    }
  }
}

function prints (values: TransferStart = {}) {
  const transfer = new Transfer({
    now: { board: LEFT, x: 50, step: 8 },
    other: { board: RIGHT, x: 200, step: 8 },
    ...values
  })
  const text = fakeText()
  // The fake stands in for the text cursor
  return { transfer, text, prints: new TransferPrints({ transfer, text: text as unknown as TextCursor }) }
}

const at = (row: number, column: number) => LEFT + row * ROW + column

describe('TransferPrints', () => {
  it('should print a wire\'s two halves half a row up', () => {
    const { transfer, text, prints: p } = prints()
    transfer.board.setCell(at(0, 0), 4)
    p.circuit()
    expect(text.printed).toEqual([['textWire', 50, TOP - 5], ['textWire', 58, TOP - 5]])
  })

  it('should print a split\'s arms in its column and row', () => {
    const { transfer, text, prints: p } = prints()
    transfer.board.setCell(at(2, 1), 0x8008)
    p.circuit()
    const y = TOP + 20
    expect(text.printed).toEqual([['textSplit', 66, y - 12], ['textWire', 74, y - 12], ['textWire', 74, y + 8]])
  })

  it('should move along the columns and down the rows', () => {
    const { transfer, prints: p } = prints()
    p.circuit()
    expect(transfer.drawX).toBe(50 + 4 * 16)
    expect(transfer.drawY).toBe(TOP + 14 * 10)
  })

  it('should print each part\'s own letters', () => {
    const { transfer, text, prints: p } = prints()
    transfer.board.setCell(at(0, 1), 0x000c)
    transfer.board.setCell(at(1, 1), 0x0010)
    transfer.board.setCell(at(2, 1), 0x0014)
    transfer.board.setCell(at(3, 1), 0x0018)
    p.circuit()
    expect(text.printed.map((e) => e[0])).toEqual([
      'textJoin', 'textWire',
      'textEnd',
      'textRowMark', 'textCircuit',
      'textInverter', 'textInverted'
    ])
  })

  it('should print nothing for an empty cell or a part\'s other half', () => {
    const { transfer, text, prints: p } = prints()
    transfer.board.setCell(at(0, 1), 0x801c)
    transfer.board.setCell(at(1, 1), 0x8000)
    p.circuit()
    expect(text.printed).toEqual([])
  })

  it('should print each side\'s pulsers in a row and its column down to the bottom while a side is chosen', () => {
    const { text, prints: p } = prints({ droidPulsers: 3, robotPulsers: 2 })
    p.choosing()
    const kinds = text.printed.map((e) => e[0])
    expect(kinds[0]).toBe('textChoose')
    const left = kinds.slice(1, 15)
    expect(left).toEqual(['textPulserLeft', 'textPulserLeft', 'textWire'].concat(new Array(11).fill('textColumnSpace')))
    expect(text.printed[1]).toEqual(['textPulserLeft', 50 - 24, 0x27])
    const right = kinds.slice(15)
    expect(right).toEqual(['textPulserRight', 'textInverted'].concat(new Array(11).fill('textColumnSpace')))
    expect(text.printed[15]).toEqual(['textPulserRight', 200 - 24, 0x27])
    expect(text.signedY).toBeGreaterThanOrEqual(0x9f)
  })

  it('should give the player\'s pulsers to the side chosen', () => {
    const { text, prints: p } = prints({ droidPulsers: 2, robotPulsers: 4, playerSide: 0x1c })
    p.choosing()
    const kinds = text.printed.map((e) => e[0])
    expect(kinds.filter((k) => k === 'textPulserLeft').length).toBe(3)
    expect(kinds.filter((k) => k === 'textPulserRight').length).toBe(1)
  })
})
