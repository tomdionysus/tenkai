// The transfer game's two sides. The original keeps the side being worked on in one record and the other side in
// another, and swaps them to work on each in turn (so the same work serves both); with the swap, the circuit
// texts take the current side's colour. A side's pulsers go in at column 0: the player's side moves its cursor with
// the stick (a row every other pass) and fires; the robot's side picks the free row its circuit values most and moves
// its cursor there a row every four passes, then fires.

import { VALUES, LEFT, RIGHT, ROW } from './TransferBoard.ts'
import type { Transfer } from './Transfer.ts'
import type { TransferSide } from './TransferSide.ts'
import type { TextCursor } from './TextCursor.ts'
import type { Texts } from './Texts.ts'

/** The input read: the player's stick read for this pass (given what the server holds of it). */
export interface InputLoop {
  read (input?: unknown): void
}

/** The stick as the transfer game reads it: up or down, and fire held. */
export interface TransferControls {
  y: number
  fireHeld: number
}

/** The pass clock. */
export interface PassClock {
  value: number
}

/** The player's sound: an effect on a channel. */
export interface TransferSounds {
  sound (number: number, channel: number): void
}

/** The options of {@link TransferSides}. */
export interface TransferSidesOptions {
  transfer: Transfer
  text: TextCursor
  loop: InputLoop
  controls: TransferControls
  clock: PassClock
  texts: Texts
  sounds: TransferSounds
}

const ROWS = 14
const WIRE = 4
const JOIN = 0xc
const PULSER = 0xb014
// A cell's bits: its part (bits 2-4), and the cell without how lit it is (bits 0-1)
const PART = 0x1c
const UNLIT = 0xfffc
const INVERTED = 6 // the inverted text's colour, the side's with these bits flipped
const PULSER_SOUND = 0x26
// The robot's cursor: a row every four passes, down when its row is no more than half the rows on, else up
const ROBOT_MOVES = 3
const HALF_WAY = 7
const UP = 0xffff
const FIRE = 0x8000
// The cursor's text, a row's height apart from the top row's, and the pulsers' row above
const ROW_HEIGHT = 10
const CURSOR_TOP = 0x27
const PULSERS_TOP = 0x1d
// What the robot makes of each part along a row: wires, splits and pulsers add to its value, a join or a dead end
// takes a lot from it, a changer less, another part's half one
const WIRE_VALUE = 2
const SPLIT_VALUE = 3
const PULSER_VALUE = 3
const BLOCKED_COST = 8
const CHANGER_COST = 6
const HALF_COST = 1

export class TransferSides {
  declare sounds: TransferSounds
  declare texts: Texts
  declare transfer: Transfer
  declare clock: PassClock
  declare controls: TransferControls
  declare text: TextCursor
  declare loop: InputLoop

  /**
   * @param options
   * @param options.names
   * @param options.transfer the transfer game's board and sides
   * @param options.text
   * @param options.loop `read()`: the input read
   * @param options.controls the stick and fire
   * @param options.clock the pass clock
   * @param options.texts the texts the game prints and writes into
   * @param options.sounds the player's sound
   */
  constructor ({ transfer, text, loop, controls, clock, texts, sounds }: TransferSidesOptions) {
    this.sounds = sounds
    this.texts = texts
    this.transfer = transfer
    this.clock = clock
    this.controls = controls
    this.text = text
    this.loop = loop
  }

  get side (): TransferSide { return this.transfer.now }

  /** The other side becomes the current one; the circuit texts take its colour. */
  swap (): void {
    this.transfer.swap()
    const c = this.side.colour & 0xff
    this.texts.setCode('textWire', 0, c)
    this.texts.setCode('textInverted', 0, c ^ INVERTED)
    this.texts.setCode('textSplit', 0, c + 1)
    this.texts.setCode('textJoin', 0, c + 2)
    this.texts.setCode('textEnd', 0, c + 3)
    this.texts.setCode('textRowMark', 0, c + 4)
  }

  /** The current side's move and fire: the player's from the stick (with a read of its own), else the robot's. */
  input (input?: unknown): void {
    const t = this.transfer
    const side = this.side
    if (t.playerSide === side.id) {
      this.loop.read(input)
      if (t.inputSkip) {
        t.move = 0
        t.inputSkip = t.inputSkip - 1
      } else {
        t.move = this.controls.y
        t.inputSkip = t.inputSkip + 1
      }
      t.fire = this.controls.fireHeld
      return
    }
    t.move = 0
    if (side.row === 0) side.aim = this.choose()
    if ((this.clock.value & ROBOT_MOVES) === 0 && side.aim !== 0) {
      let d = ((side.aim - side.row) << 16) >> 16
      if (d === 0) {
        t.fire = FIRE
        return
      }
      if (d < 0) d += ROWS
      t.move = d <= HALF_WAY ? 1 : UP
    }
    t.fire = 0
  }

  // The robot's row: the free wire in column 0 whose row its circuit values most (the first of equals)
  choose (): number {
    const m = this.transfer.board
    let best = -1
    let row = 0
    // The side's circuit is on the board while a game is played
    let cell = this.side.board as number
    const values = VALUES
    for (let r = 1; r <= ROWS; r++) {
      if (m.cell(cell) === WIRE) {
        const v = m.signedCell(values + r - 1)
        if (v > best) {
          row = r
          best = v
        }
      }
      cell += ROW
    }
    return row
  }

  /**
   * The current side's cursor: drawn at its row; moved (round from row 14 to 1); on fire, a pulser put in at the row
   * when its cell is a plain wire, the cursor taken away and one pulser fewer shown.
   */
  cursor (): void {
    const t = this.transfer
    const side = this.side
    const pulsers = side.pulsers
    if (!pulsers) return
    const text = this.text
    text.x = side.x - side.step
    this.texts.setCode('textCursor', 0, side.colourWord & 0xff)
    text.y = side.row * ROW_HEIGHT + CURSOR_TOP
    this.text.print('textCursor')
    const move = t.signedMove
    if (move) {
      let r = ((move + side.row) << 16) >> 16
      if (r <= 0) r = ROWS
      else if (r > ROWS) r = 1
      side.row = r
    }
    const row = side.row
    if (t.fire && row) {
      const cell = (side.board as number) + (row - 1) * ROW
      if ((t.board.cell(cell) & UNLIT) === WIRE) {
        t.board.setCell(cell, t.board.cell(cell) | PULSER)
        this.sounds.sound(PULSER_SOUND, side.sound)
        side.row = 0
        const left = (pulsers - 1) & 0xffff
        side.pulsers = left
        if (!left) return
        text.y = left * ROW_HEIGHT + PULSERS_TOP
        text.x = text.x - side.step * 2
        this.text.print('textWire')
        return
      }
    }
    text.y = side.row * ROW_HEIGHT + CURSOR_TOP
    this.text.print('textRowMark')
  }

  /**
   * The robot's values for its rows (once, as the game starts): following each row's wire from column 0, parts that
   * carry the signal on add to it, dead ends take from it; a row ending where the other side's colour stands scores
   * one more.
   */
  evaluate (): void {
    const t = this.transfer
    const left = t.playerSide !== 0
    t.evaluatedSide = left ? 0 : 1
    let board = left ? LEFT : RIGHT
    t.evaluatedBoard = board
    let out = VALUES
    for (let r = ROWS - 1; r >= 0; r--) {
      t.board.setCell(out, this.value(0, board, r))
      out += 1
      board += ROW
    }
  }

  // The value along from a cell (the original's recursion, `left` its count of rows still to value)
  value (v: number, cell: number, left: number): number {
    const t = this.transfer
    const m = t.board
    const next = cell + 1
    switch ((m.cell(cell) & PART) >> 2) {
      case 0: {
        // The row along the circuit evaluated (only which of two counts)
        const row = (next - (t.evaluatedBoard as number)) >> 2
        return (t.evaluatedSide ^ row) & 1 ? (v + 1) & 0xffff : v
      }
      case 1: return this.value((v + WIRE_VALUE) & 0xffff, next, left)
      case 2: return this.value(this.value((v + SPLIT_VALUE) & 0xffff, next - ROW, left), next + ROW, left)
      case 3: case 4: return (v - BLOCKED_COST) & 0xffff
      case 5: return this.value((v + PULSER_VALUE) & 0xffff, next, left)
      case 6: return (v - CHANGER_COST) & 0xffff
      default: {
        const to = left !== 0 && m.cell(next + ROW - 1) === JOIN ? next + ROW : next - ROW
        return this.value((v - HALF_COST) & 0xffff, to, left)
      }
    }
  }
}
