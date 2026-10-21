// The transfer game where the original keeps it (see Transfer): the board from the row owners on, the two sides,
// and its words; the board as cells of two places each, places on it as cell numbers from its start.

import { OriginalPart } from './OriginalPart.ts'
import { Transfer } from '../../common/Transfer.ts'
import { TransferBoard } from '../../common/TransferBoard.ts'
import { TransferSide } from '../../common/TransferSide.ts'

import type { TransferField, TransferSideValues, TransferValues } from '../../common/types.ts'

const PLACES: Record<TransferField, string> = {
  drawX: 'drawX',
  drawY: 'drawY',
  result: 'transferResult',
  playerSide: 'playerSide',
  droidPulsers: 'droidPulsers',
  robotPulsers: 'robotPulsers',
  active: 'circuitActive',
  move: 'transferMove',
  fire: 'transferFire',
  evaluatedSide: 'evaluatedSide',
  inputSkip: 'inputSkip',
  blink: 'transferBlink'
}
const SIDES: Record<'now' | 'other', string> = { now: 'sideNow', other: 'sideOther' }
// A cell's places in the original's memory
const CELL = 2

export class OriginalTransfer extends OriginalPart {
  field (block: string, k: string): number { return this.at(block) + this.names.in('side', k) }

  read (): TransferValues {
    const m = this.memory
    const base = this.at('rowOwners')
    const place = (a: number): number | null => a ? (a - base) / CELL : null
    const side = (block: string): TransferSideValues => {
      const out: Partial<TransferSideValues> = { board: place(m.long(this.field(block, 'board'))) }
      for (const k of TransferSide.SIXTEEN_BIT) out[k] = m.word(this.field(block, k))
      return out as TransferSideValues
    }
    const out: Partial<TransferValues> = {
      board: Array.from({ length: TransferBoard.CELLS }, (_, i) => m.word(base + i * CELL)),
      now: side(SIDES.now),
      other: side(SIDES.other),
      evaluatedBoard: place(m.long(this.at('evaluatedBoard')))
    }
    for (const k of Transfer.SIXTEEN_BIT) out[k] = m.word(this.at(PLACES[k]))
    return out as TransferValues
  }

  write (values: TransferValues): void {
    const m = this.memory
    const base = this.at('rowOwners')
    const address = (p: number | null): number => p === null ? 0 : base + p * CELL
    values.board.forEach((v, i) => m.setWord(base + i * CELL, v))
    for (const [k, block] of Object.entries(SIDES) as ['now' | 'other', string][]) {
      const side = values[k]
      m.setLong(this.field(block, 'board'), address(side.board))
      for (const w of TransferSide.SIXTEEN_BIT) m.setWord(this.field(block, w), side[w])
    }
    m.setLong(this.at('evaluatedBoard'), address(values.evaluatedBoard))
    for (const k of Transfer.SIXTEEN_BIT) m.setWord(this.at(PLACES[k]), values[k])
  }
}
