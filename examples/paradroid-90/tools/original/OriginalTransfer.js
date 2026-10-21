// The transfer game where the original keeps it (see Transfer): the board from the row owners on, the two sides,
// and its words; the board as cells of two places each, places on it as cell numbers from its start.

import { OriginalPart } from './OriginalPart.js'
import { Transfer } from '../../remake/src/Transfer.js'
import { TransferBoard } from '../../remake/src/TransferBoard.js'
import { TransferSide } from '../../remake/src/TransferSide.js'

const PLACES = {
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
const SIDES = { now: 'sideNow', other: 'sideOther' }
// A cell's places in the original's memory
const CELL = 2

export class OriginalTransfer extends OriginalPart {
  field (block, k) { return this.at(block) + this.names.in('side', k) }

  read () {
    const m = this.memory
    const base = this.at('rowOwners')
    const place = (a) => a ? (a - base) / CELL : null
    const side = (block) => {
      const out = { board: place(m.long(this.field(block, 'board'))) }
      for (const k of TransferSide.SIXTEEN_BIT) out[k] = m.word(this.field(block, k))
      return out
    }
    const out = {
      board: Array.from({ length: TransferBoard.CELLS }, (_, i) => m.word(base + i * CELL)),
      now: side(SIDES.now),
      other: side(SIDES.other),
      evaluatedBoard: place(m.long(this.at('evaluatedBoard')))
    }
    for (const k of Transfer.SIXTEEN_BIT) out[k] = m.word(this.at(PLACES[k]))
    return out
  }

  write (values) {
    const m = this.memory
    const base = this.at('rowOwners')
    const address = (p) => p === null ? 0 : base + p * CELL
    values.board.forEach((v, i) => m.setWord(base + i * CELL, v))
    for (const [k, block] of Object.entries(SIDES)) {
      const side = values[k]
      m.setLong(this.field(block, 'board'), address(side.board))
      for (const w of TransferSide.SIXTEEN_BIT) m.setWord(this.field(block, w), side[w])
    }
    m.setLong(this.at('evaluatedBoard'), address(values.evaluatedBoard))
    for (const k of Transfer.SIXTEEN_BIT) m.setWord(this.at(PLACES[k]), values[k])
  }
}
