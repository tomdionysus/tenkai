import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalTransfer } from '../tools/original/OriginalTransfer.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import { TransferBoard } from '../common/TransferBoard.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

describe('OriginalTransfer', () => {
  let memory: Memory
  let reader: OriginalTransfer

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalTransfer({ memory, names })
  })

  it('should read places on the board as cell numbers from the row owners, none when 0', () => {
    const t = reader.read()
    expect(t.board.length).toBe(TransferBoard.CELLS)
    expect(t.now.board).toBe(null)
    expect(t.evaluatedBoard).toBe(null)
  })

  it('should write the transfer game and read it back the same', () => {
    const values = reader.read()
    values.board = values.board.map((_, i) => (i * 0x0101 + 1) & 0xffff)
    values.now.board = 28
    values.now.pulsers = 3
    values.other.board = 84
    values.evaluatedBoard = 28
    values.result = 14
    values.blink = 1
    reader.write(values)
    expect(reader.read()).toEqual(values)
    expect(memory.long(names.at('sideNow') + names.in('side', 'board'))).toBe(names.at('rowOwners') + 28 * 2)
    // A cell is a word, two places in the original's memory
    expect(memory.word(names.at('rowOwners') + 5 * 2)).toBe(values.board[5])
  })
})
