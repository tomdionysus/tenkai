import { describe, it, expect } from 'vitest'
import fs from 'fs'
import { TransferSides } from '../common/TransferSides.ts'
import { Transfer } from '../common/Transfer.ts'
import { Texts } from '../common/Texts.ts'
import { LEFT, RIGHT, VALUES, ROW } from '../common/TransferBoard.ts'
import type { TextCursor } from '../common/TextCursor.ts'
import type { TextsData, TransferSideValues } from '../common/types.ts'

const exported = JSON.parse(fs.readFileSync(new URL('../data/texts.json', import.meta.url), 'utf8')) as TextsData

const WIRE = 4
const JOIN = 0xc
const PULSER = 0xb014

function sides ({ now = {}, other = {}, playerSide = 0 }: { now?: Partial<TransferSideValues>, other?: Partial<TransferSideValues>, playerSide?: number } = {}) {
  const transfer = new Transfer({
    playerSide,
    now: { board: LEFT, x: 60, step: 8, colour: 0x10, colourWord: 0x31, sound: 2, pulsers: 3, ...now },
    other: { board: RIGHT, x: 200, step: 8, colour: 0x20, id: 0x1c, ...other }
  })
  const text = { x: 0, y: 0, printed: [] as [string, number, number][], print (at: string) { this.printed.push([at, this.x, this.y]) } }
  const sounds = { played: [] as number[][], sound (n: number, channel: number) { this.played.push([n, channel]) } }
  const loop = { reads: [] as unknown[], read (input?: unknown) { this.reads.push(input) } }
  const controls = { y: 0, fireHeld: 0 }
  const clock = { value: 0 }
  // The texts, the circuit's among them
  const texts = new Texts(exported)
  // The fake stands in for the text cursor
  const s = new TransferSides({ transfer, text: text as unknown as TextCursor, loop, controls, clock, texts, sounds })
  return { s, transfer, text, sounds, loop, controls, clock, texts }
}

const at = (row: number, column: number, board = LEFT) => board + row * ROW + column

describe('TransferSides', () => {
  it('should swap the sides and colour the circuit texts with the new side\'s', () => {
    const { s, transfer, texts } = sides()
    s.swap()
    expect(transfer.now.board).toBe(RIGHT)
    expect(transfer.other.board).toBe(LEFT)
    expect(texts.code('textWire', 0)).toBe(0x20)
    expect(texts.code('textInverted', 0)).toBe(0x26)
    expect(texts.code('textSplit', 0)).toBe(0x21)
    expect(texts.code('textJoin', 0)).toBe(0x22)
    expect(texts.code('textEnd', 0)).toBe(0x23)
    expect(texts.code('textRowMark', 0)).toBe(0x24)
  })

  it('should take the player\'s move from the stick every other read, and the fire held', () => {
    const { s, transfer, loop, controls } = sides()
    controls.y = 1
    controls.fireHeld = 0x8000
    s.input('pad')
    expect(loop.reads).toEqual(['pad'])
    expect(transfer.move).toBe(1)
    expect(transfer.fire).toBe(0x8000)
    expect(transfer.inputSkip).toBe(1)
    s.input('pad')
    expect(transfer.move).toBe(0)
    expect(transfer.inputSkip).toBe(0)
    expect(loop.reads.length).toBe(2)
  })

  it('should choose the robot\'s free row its circuit values most', () => {
    const { s, transfer } = sides({ now: { id: 0x1c }, playerSide: 0 })
    const m = transfer.board
    m.setCell(at(2, 0), WIRE)
    m.setCell(at(4, 0), WIRE)
    m.setCell(at(6, 0), WIRE | 1)
    m.setCell(at(8, 0), PULSER)
    m.setCell(VALUES + 2, 5)
    m.setCell(VALUES + 4, 9)
    m.setCell(VALUES + 6, 20)
    m.setCell(VALUES + 8, 20)
    // Rows count from 1
    expect(s.choose()).toBe(5)
  })

  it('should choose the first of equal rows', () => {
    const { s, transfer } = sides()
    transfer.board.setCell(at(2, 0), WIRE)
    transfer.board.setCell(at(4, 0), WIRE)
    expect(s.choose()).toBe(3)
  })

  it('should choose no row when every free row is valued below nought', () => {
    // Only a value above -1 is chosen; with none, the robot aims nowhere and does not fire this pass
    const { s, transfer } = sides()
    transfer.board.setCell(at(2, 0), WIRE)
    transfer.board.setCell(VALUES + 2, 0xfffe)
    expect(s.choose()).toBe(0)
  })

  it('should move the robot\'s cursor towards its aim every four passes, then fire', () => {
    const { s, transfer, clock, loop } = sides({ now: { id: 0x1c } })
    transfer.board.setCell(at(4, 0), WIRE)
    s.input()
    expect(loop.reads).toEqual([])
    expect(transfer.now.aim).toBe(5)
    expect(transfer.move).toBe(1)
    expect(transfer.fire).toBe(0)
    clock.value = 1
    s.input()
    expect(transfer.move).toBe(0)
    clock.value = 4
    transfer.now.row = 5
    s.input()
    expect(transfer.move).toBe(0)
    expect(transfer.fire).toBe(0x8000)
  })

  it('should move the robot\'s cursor the short way round', () => {
    const { s, transfer } = sides({ now: { id: 0x1c, row: 12, aim: 2 } })
    s.input()
    expect(transfer.move).toBe(1)
    transfer.now.row = 2
    transfer.now.aim = 12
    s.input()
    expect(transfer.move).toBe(0xffff)
  })

  it('should print nothing for a side with no pulsers left', () => {
    const { s, text } = sides({ now: { pulsers: 0 } })
    s.cursor()
    expect(text.printed).toEqual([])
  })

  it('should draw the cursor, move it and mark its new row', () => {
    const { s, transfer, text, texts } = sides({ now: { row: 2 } })
    transfer.move = 1
    s.cursor()
    expect(transfer.now.row).toBe(3)
    expect(texts.code('textCursor', 0)).toBe(0x31)
    expect(text.printed).toEqual([
      ['textCursor', 52, 2 * 10 + 0x27],
      ['textRowMark', 52, 3 * 10 + 0x27]
    ])
  })

  it('should move the cursor round from the last row to the first and back', () => {
    const { s, transfer } = sides({ now: { row: 14 } })
    transfer.move = 1
    s.cursor()
    expect(transfer.now.row).toBe(1)
    transfer.move = 0xffff
    s.cursor()
    expect(transfer.now.row).toBe(14)
    transfer.now.row = 0
    s.cursor()
    expect(transfer.now.row).toBe(14)
  })

  it('should put a pulser in at the row fired on a wire, with one pulser fewer shown', () => {
    const { s, transfer, text, sounds } = sides({ now: { row: 3 } })
    transfer.board.setCell(at(2, 0), WIRE | 1)
    transfer.fire = 0x8000
    s.cursor()
    expect(transfer.board.cell(at(2, 0))).toBe(PULSER | WIRE | 1)
    expect(sounds.played).toEqual([[0x26, 2]])
    expect(transfer.now.row).toBe(0)
    expect(transfer.now.pulsers).toBe(2)
    expect(text.printed[1]).toEqual(['textWire', 52 - 16, 2 * 10 + 0x1d])
    expect(text.printed.length).toBe(2)
  })

  it('should print nothing more when the last pulser goes in', () => {
    const { s, transfer, text } = sides({ now: { row: 1, pulsers: 1 } })
    transfer.board.setCell(at(0, 0), WIRE)
    transfer.fire = 0x8000
    s.cursor()
    expect(transfer.now.pulsers).toBe(0)
    expect(text.printed.length).toBe(1)
  })

  it('should not put a pulser in where the row is not a plain wire', () => {
    const { s, transfer, text, sounds } = sides({ now: { row: 1 } })
    transfer.board.setCell(at(0, 0), JOIN)
    transfer.fire = 0x8000
    s.cursor()
    expect(transfer.board.cell(at(0, 0))).toBe(JOIN)
    expect(sounds.played).toEqual([])
    expect(transfer.now.pulsers).toBe(3)
    expect(text.printed[1][0]).toBe('textRowMark')
  })

  it('should value the robot\'s rows along its circuit, the right one when the player is on the left', () => {
    const { s, transfer } = sides()
    const m = transfer.board
    for (const r of [0, 1]) for (const c of [0, 1, 2]) m.setCell(at(r, c, RIGHT), WIRE)
    // A dead end and a changer
    m.setCell(at(2, 0, RIGHT), WIRE)
    m.setCell(at(2, 1, RIGHT), 0x8010)
    m.setCell(at(6, 0, RIGHT), WIRE)
    m.setCell(at(6, 1, RIGHT), 0x18)
    // A pulser adds as a wire does, and more
    m.setCell(at(7, 0, RIGHT), PULSER)
    s.evaluate()
    expect(transfer.evaluatedSide).toBe(1)
    expect(transfer.evaluatedBoard).toBe(RIGHT)
    // Three wires; the second row's end scores one more
    expect(m.cell(VALUES)).toBe(6)
    expect(m.cell(VALUES + 1)).toBe(7)
    expect(m.signedCell(VALUES + 2)).toBe(2 - 8)
    expect(m.signedCell(VALUES + 6)).toBe(2 - 6)
    expect(m.cell(VALUES + 7)).toBe(3)
  })

  it('should follow a split up and down', () => {
    const { s, transfer } = sides()
    const m = transfer.board
    m.setCell(at(4, 0, RIGHT), WIRE)
    m.setCell(at(4, 1, RIGHT), 0x8008)
    m.setCell(at(3, 2, RIGHT), WIRE)
    m.setCell(at(5, 2, RIGHT), WIRE)
    s.evaluate()
    // 2 + 3, a wire up (+2) and its end (+1), then a wire down (+2) and its end (+1)
    expect(m.cell(VALUES + 4)).toBe(11)
  })

  it('should value the left circuit when the player is on the right', () => {
    const { s, transfer } = sides({ playerSide: 0x1c })
    for (const c of [0, 1, 2]) transfer.board.setCell(at(0, c, LEFT), WIRE)
    s.evaluate()
    expect(transfer.evaluatedSide).toBe(0)
    expect(transfer.evaluatedBoard).toBe(LEFT)
    // Three wires; on this side the first row's end scores one more
    expect(transfer.board.cell(VALUES)).toBe(7)
  })
})
