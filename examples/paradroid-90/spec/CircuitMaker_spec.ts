import { describe, it, expect } from 'vitest'
import { CircuitMaker } from '../common/CircuitMaker.ts'
import { Transfer } from '../common/Transfer.ts'
import { LEFT, RIGHT, VALUES, ROW } from '../common/TransferBoard.ts'
import type { Random } from '../common/Random.ts'

const WIRE = 4
const JOIN = 0xc
const EMITTER = 0x14
const OTHER_HALF = 0x1c
const USED = 0x8000
const USED_DEAD_END = 0x8010
const USED_SPLIT = 0x8008
const USED_OTHER_HALF = 0x801c

// A random source giving the numbers listed, then the last one for ever
function fakeRandom (numbers: number[]): { calls: number, next (): number } {
  const r = { calls: 0, next: (): number => 0 }
  r.next = () => numbers[Math.min(r.calls++, numbers.length - 1)]
  return r
}

function maker (numbers: number[], board = LEFT) {
  const transfer = new Transfer({ now: { board } })
  const random = fakeRandom(numbers)
  // The fake stands in for the generator
  return { transfer, random, maker: new CircuitMaker({ transfer, random: random as unknown as Random }) }
}

const cell = (transfer: Transfer, row: number, column: number, board = LEFT) => transfer.board.cell(board + row * ROW + column)

describe('CircuitMaker', () => {
  it('should make 14 rows of wires ending in nothing when every pick is a wire', () => {
    const { transfer, random, maker: m } = maker([0x14])
    m.make()
    for (let r = 0; r < 14; r++) {
      expect([0, 1, 2, 3].map((c) => cell(transfer, r, c))).toEqual([WIRE, WIRE, WIRE, 0])
    }
    // Two draws a row, the first and last rows included
    expect(random.calls).toBe(28)
  })

  it('should make emitters in both columns when every draw is nought', () => {
    const { transfer, maker: m } = maker([0])
    m.make()
    for (let r = 0; r < 14; r++) {
      expect([0, 1, 2, 3].map((c) => cell(transfer, r, c))).toEqual([WIRE, EMITTER, EMITTER, 0])
    }
  })

  it('should clear the side\'s circuit first and leave the rest of the board alone', () => {
    const { transfer, maker: m } = maker([0x14])
    for (let i = 0; i < 14 * ROW; i++) transfer.board.setCell(LEFT + i, 0x1234)
    transfer.board.setCell(VALUES, 0x55)
    transfer.board.setCell(RIGHT, 0x66)
    m.make()
    expect(cell(transfer, 5, 3)).toBe(0)
    expect(transfer.board.cell(VALUES)).toBe(0x55)
    expect(transfer.board.cell(RIGHT)).toBe(0x66)
  })

  it('should make the circuit on the right when the side worked on is there', () => {
    const { transfer, maker: m } = maker([0x14], RIGHT)
    m.make()
    expect(cell(transfer, 13, 2, RIGHT)).toBe(WIRE)
    expect(cell(transfer, 13, 2, LEFT)).toBe(0)
  })

  it('should put a split\'s other halves above and below it and mark the cells before them', () => {
    // The first row wires, then a split in the second row's column 1, then wires
    const { transfer, maker: m } = maker([0x14, 0x14, 0x04, 0x14])
    m.make()
    expect(cell(transfer, 0, 0)).toBe(USED_DEAD_END)
    expect(cell(transfer, 0, 1)).toBe(OTHER_HALF)
    expect(cell(transfer, 1, 0)).toBe(WIRE)
    expect(cell(transfer, 1, 1)).toBe(USED_SPLIT)
    // A wire after a used cell is nothing
    expect(cell(transfer, 1, 2)).toBe(USED)
    expect(cell(transfer, 2, 0)).toBe(USED_DEAD_END)
    expect(cell(transfer, 2, 1)).toBe(OTHER_HALF)
    expect(cell(transfer, 2, 2)).toBe(WIRE)
  })

  it('should make a split directly into a clear board', () => {
    const { transfer, maker: m } = maker([0])
    const at = LEFT + 4 * ROW + 1
    m.split(at)
    expect(transfer.board.cell(at)).toBe(USED_SPLIT)
    expect(transfer.board.cell(at - ROW)).toBe(OTHER_HALF)
    expect(transfer.board.cell(at + ROW)).toBe(OTHER_HALF)
    expect(transfer.board.cell(at - ROW - 1)).toBe(USED_DEAD_END)
    expect(transfer.board.cell(at + ROW - 1)).toBe(USED_DEAD_END)
  })

  it('should make nothing instead of a split after a used cell', () => {
    const { transfer, maker: m } = maker([0])
    const at = LEFT + 4 * ROW + 1
    transfer.board.setCell(at - 1, USED_DEAD_END)
    m.split(at)
    expect(transfer.board.cell(at)).toBe(USED)
    expect(transfer.board.cell(at - ROW)).toBe(0)
  })

  it('should make a wire instead of a split under another part\'s other half', () => {
    const { transfer, maker: m } = maker([0])
    const at = LEFT + 4 * ROW + 1
    transfer.board.setCell(at - ROW, OTHER_HALF)
    m.split(at)
    expect(transfer.board.cell(at)).toBe(WIRE)
  })

  it('should make a join from its halves above and below', () => {
    const { transfer, maker: m } = maker([0])
    const at = LEFT + 4 * ROW + 1
    m.join(at)
    expect(transfer.board.cell(at)).toBe(JOIN)
    expect(transfer.board.cell(at - ROW)).toBe(USED_OTHER_HALF)
    expect(transfer.board.cell(at + ROW)).toBe(USED_OTHER_HALF)
    expect(transfer.board.cell(at - ROW + 1)).toBe(USED)
    expect(transfer.board.cell(at - 1)).toBe(USED_DEAD_END)
  })

  it('should make a wire instead of a join below a used cell', () => {
    const { transfer, maker: m } = maker([0])
    const at = LEFT + 4 * ROW + 1
    transfer.board.setCell(at - ROW - 1, USED_DEAD_END)
    m.join(at)
    expect(transfer.board.cell(at)).toBe(WIRE)
  })

  it('should turn a used dead end into a split three times in sixteen', () => {
    const at = LEFT + 4 * ROW + 1
    const yes = maker([2])
    yes.transfer.board.setCell(at, USED_DEAD_END)
    yes.maker.row(at - 1)
    expect(yes.transfer.board.cell(at)).toBe(USED_SPLIT)
    const no = maker([3])
    no.transfer.board.setCell(at, USED_DEAD_END)
    no.maker.row(at - 1)
    expect(no.transfer.board.cell(at)).toBe(USED_DEAD_END)
  })

  it('should move on a row of cells from a row', () => {
    const { maker: m } = maker([0x14])
    expect(m.row(LEFT)).toBe(LEFT + ROW)
    expect(m.endRow(LEFT + ROW)).toBe(LEFT + 2 * ROW)
  })

  it('should keep the split\'s other half in the next row from being made over', () => {
    const { transfer, random, maker: m } = maker([0])
    const at = LEFT + ROW
    transfer.board.setCell(at + 1, OTHER_HALF)
    m.row(at)
    expect(transfer.board.cell(at + 1)).toBe(OTHER_HALF)
    // Only the third column drew a number
    expect(random.calls).toBe(1)
  })
})
