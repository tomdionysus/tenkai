import { describe, it, expect } from 'vitest'
import { CircuitFlow } from '../common/CircuitFlow.ts'
import { Transfer } from '../common/Transfer.ts'
import { LEFT, RIGHT, OWNERS, ROW } from '../common/TransferBoard.ts'
import type { TextCursor } from '../common/TextCursor.ts'

const X = 100
const STEP = 8
const TOP = 0x36

function flowOf () {
  const transfer = new Transfer({
    now: { board: LEFT, x: X, step: STEP, frames: 0x100, framesOther: 0x200 },
    other: { board: RIGHT, framesOther: 0x300 }
  })
  const cues = { stamps: [] as number[][], stamp (f: number, x: number, y: number) { this.stamps.push([f, x, y]) } }
  const text = { x: 0, y: 0, printed: [] as [string, number, number][], print (at: string) { this.printed.push([at, this.x, this.y]) } }
  // The fake stands in for the text cursor
  return { transfer, cues, text, flow: new CircuitFlow({ transfer, text: text as unknown as TextCursor, cues }) }
}

const at = (row: number, column: number) => LEFT + row * ROW + column

describe('CircuitFlow', () => {
  it('should move a signal along a wire to the next cell and light the wire', () => {
    const { transfer, cues, flow } = flowOf()
    transfer.board.setCell(at(0, 0), 0x0504)
    flow.flow()
    expect(transfer.board.cell(at(0, 0))).toBe(0x0005)
    expect(transfer.board.signal(at(0, 1))).toBe(5)
    expect(cues.stamps).toEqual([[0x201, X, TOP], [0x201, X + STEP, TOP]])
  })

  it('should draw each column a row\'s height down and two steps across', () => {
    const { transfer, cues, flow } = flowOf()
    transfer.board.setCell(at(3, 2), 0x0104)
    flow.flow()
    expect(cues.stamps[0]).toEqual([0x201, X + STEP * 4, TOP + 30])
  })

  it('should dim a wire with no signal and count it busy', () => {
    const { transfer, cues, flow } = flowOf()
    transfer.board.setCell(at(0, 0), 0x0006)
    flow.flow()
    expect(transfer.board.cell(at(0, 0))).toBe(0x0005)
    expect(transfer.active).toBe(1)
    expect(cues.stamps).toEqual([[0x201, X, TOP], [0x201, X + STEP, TOP]])
  })

  it('should leave an unlit wire with no signal alone', () => {
    const { transfer, cues, flow } = flowOf()
    transfer.board.setCell(at(0, 0), 0x0004)
    flow.flow()
    expect(transfer.board.cell(at(0, 0))).toBe(4)
    expect(transfer.active).toBe(0)
    expect(cues.stamps).toEqual([])
  })

  it('should not overwrite a signal already in the cell fed', () => {
    const { transfer, flow } = flowOf()
    transfer.board.setCell(at(0, 0), 0x0504)
    transfer.board.setCell(at(0, 1), 0x0300)
    flow.part(at(0, 0), X, TOP)
    expect(transfer.board.signal(at(0, 1))).toBe(3)
  })

  it('should send a split\'s signal up and down a row into the next column', () => {
    const { transfer, cues, flow } = flowOf()
    transfer.board.setCell(at(4, 1), 0x0708)
    flow.part(at(4, 1), X, 80)
    expect(transfer.board.signal(at(3, 2))).toBe(7)
    expect(transfer.board.signal(at(5, 2))).toBe(7)
    expect(transfer.board.cell(at(4, 1))).toBe(0x0009)
    expect(cues.stamps).toEqual([[0x201, X + STEP, 70], [0x201, X + STEP, 90]])
  })

  it('should join the signals from above and below, both needed', () => {
    const { transfer, flow } = flowOf()
    transfer.board.setCell(at(4, 1), 0x000c)
    transfer.board.setSignal(at(3, 1), 6)
    transfer.board.setSignal(at(5, 1), 3)
    flow.part(at(4, 1), X, 80)
    expect(transfer.board.signal(at(4, 2))).toBe(6 & 3)
    expect(transfer.board.signal(at(3, 1))).toBe(0)
    expect(transfer.board.signal(at(5, 1))).toBe(0)
    expect(transfer.board.cell(at(4, 1)) & 3).toBe(1)
  })

  it('should not join a signal from one side only', () => {
    const { transfer, flow } = flowOf()
    transfer.board.setCell(at(4, 1), 0x000d)
    transfer.board.setSignal(at(3, 1), 6)
    flow.part(at(4, 1), X, 80)
    expect(transfer.board.signal(at(4, 2))).toBe(0)
    expect(transfer.board.signal(at(3, 1))).toBe(6)
    expect(transfer.board.cell(at(4, 1))).toBe(0x000c)
  })

  it('should negate a signal through a colour changer, drawn in the other side\'s frames', () => {
    const { transfer, cues, flow } = flowOf()
    transfer.board.setCell(at(2, 1), 0x0518)
    flow.part(at(2, 1), X, 60)
    expect(transfer.board.signal(at(2, 2))).toBe(0xfb)
    expect(transfer.board.signal(at(2, 1))).toBe(0)
    expect(cues.stamps).toEqual([[0x301, X + STEP, 60]])
  })

  it('should stop a signal at a dead end', () => {
    const { transfer, flow } = flowOf()
    transfer.board.setCell(at(2, 1), 0x0510)
    flow.part(at(2, 1), X, 60)
    expect(transfer.board.cell(at(2, 1))).toBe(0x0010)
    expect(transfer.board.signal(at(2, 2))).toBe(0)
  })

  it('should count a pulser down while it sends, busy, and start the cell after it', () => {
    const { transfer, cues, flow } = flowOf()
    transfer.board.setCell(at(0, 0), 0xb014)
    flow.part(at(0, 0), X, TOP)
    expect(transfer.board.signal(at(0, 0))).toBe(0xaf)
    expect(transfer.board.cell(at(0, 0)) & 3).toBe(1)
    expect(transfer.board.signal(at(0, 1))).toBe(1)
    expect(transfer.active).toBe(1)
    expect(cues.stamps).toEqual([[0x100 + 3 - (0xaf & 3), X, TOP], [0x201, X + STEP, TOP]])
  })

  it('should keep an emitter counting round from $fb back to $ff, never busy', () => {
    const { transfer, flow } = flowOf()
    transfer.board.setCell(at(0, 1), 0xfc14)
    flow.part(at(0, 1), X, TOP)
    expect(transfer.board.signal(at(0, 1))).toBe(0xff)
    expect(transfer.active).toBe(0)
  })

  it('should make an unlit pulser at the end of its count an emitter', () => {
    const { transfer, flow } = flowOf()
    transfer.board.setCell(at(0, 1), 0x0114)
    flow.part(at(0, 1), X, TOP)
    expect(transfer.board.signal(at(0, 1))).toBe(0xff)
  })

  it('should burn a lit pulser out at the end of its count into a wire, printing over it', () => {
    const { transfer, text, flow } = flowOf()
    transfer.board.setCell(at(0, 0), 0x0115)
    flow.part(at(0, 0), X, TOP)
    // Burnt into a fully lit wire, then dimmed a step as a wire with no signal
    expect(transfer.board.cell(at(0, 0))).toBe(6)
    expect(transfer.active).toBe(2)
    expect(text.printed).toEqual([['textWire', X, TOP - 5]])
  })

  it('should do nothing with a pulser that has no count', () => {
    const { transfer, cues, flow } = flowOf()
    transfer.board.setCell(at(0, 0), 0x0014)
    flow.part(at(0, 0), X, TOP)
    expect(transfer.board.cell(at(0, 0))).toBe(0x14)
    expect(cues.stamps).toEqual([])
  })

  it('should score rows by the greater signal at their ends, summing the owners', () => {
    const { transfer, cues, flow } = flowOf()
    const m = transfer.board
    for (let r = 0; r < 14; r++) m.setCell(OWNERS + r, 1)
    m.setSignal(LEFT + 3, 5)
    m.setSignal(RIGHT + 3, 3)
    m.setSignal(LEFT + ROW + 3, 2)
    m.setSignal(RIGHT + ROW + 3, 4)
    m.setSignal(LEFT + 2 * ROW + 3, 3)
    m.setSignal(RIGHT + 2 * ROW + 3, 3)
    m.setCell(OWNERS + 3, 2)
    flow.score()
    expect(m.cell(OWNERS)).toBe(0)
    expect(m.cell(OWNERS + 1)).toBe(2)
    expect(m.cell(OWNERS + 2)).toBe(1)
    expect(m.cell(OWNERS + 3)).toBe(2)
    expect(transfer.result).toBe(0 + 2 + 1 + 2 + 10)
    expect(m.signal(LEFT + 3)).toBe(0)
    expect(m.signal(RIGHT + ROW + 3)).toBe(0)
    expect(cues.stamps).toEqual([[0x163, 0x98, 0x31], [0x165, 0x98, 0x31 + 10]])
  })

  it('should count a negated signal as the lesser', () => {
    const { transfer, flow } = flowOf()
    const m = transfer.board
    for (let r = 0; r < 14; r++) m.setCell(OWNERS + r, 1)
    m.setSignal(LEFT + 3, 0xfb)
    m.setSignal(RIGHT + 3, 1)
    flow.score()
    expect(m.cell(OWNERS)).toBe(2)
  })

  it('should score a draw as 14 when no row signals', () => {
    const { transfer, cues, flow } = flowOf()
    for (let r = 0; r < 14; r++) transfer.board.setCell(OWNERS + r, 1)
    flow.score()
    expect(transfer.result).toBe(14)
    expect(cues.stamps).toEqual([])
  })
})
