// The transfer game, played when the droid's probe has touched a robot: both circuits made, a side chosen (the stick
// left or right, until fire or the timer), then each pass both sides move their cursors, put in pulsers and their
// signals flow, until the timer ends and the signals settle. More rows won takes the robot over; fewer loses (the
// droid's energy gone, and the robot's); a draw plays again. The droid attacked on the deck meanwhile (the deck runs
// on), the game stops, no winner, nobody harmed. The circuits' rules are CircuitMaker, CircuitFlow,
// TransferSides and TransferPrints (common), on the game's board.

import { OWNERS } from '../../common/TransferBoard.ts'
import { TransferTimer } from './TransferTimer.ts'
import type { Transfer } from '../../common/Transfer.ts'
import type { CircuitMaker } from '../../common/CircuitMaker.ts'
import type { CircuitFlow } from '../../common/CircuitFlow.ts'
import type { TransferSides } from '../../common/TransferSides.ts'
import type { TransferPrints } from '../../common/TransferPrints.ts'
import type { Player } from '../../common/Player.ts'
import type { Flow } from './Flow.ts'
import type { Stick } from './Stick.ts'
import type { Clock } from './Clock.ts'
import type { Things } from './Things.ts'
import type { Thing } from './Thing.ts'
import type { Voyager } from './Voyager.ts'
import type { Droid } from './Droid.ts'
import type { Robot } from './Robot.ts'
import type { Turns } from './types.ts'

/** The options of a {@link TransferGame}. */
export interface TransferGameOptions {
  flow: Flow
  stick: Stick
  clock: Clock
  things: Things
  player: Player
  voyager: Voyager
  transfer: Transfer
  maker: CircuitMaker
  circuit: CircuitFlow
  sides: TransferSides
  prints: TransferPrints
}

const DRAW = 14
const RIGHT = 0x1c
const WEIGHT = 7
const MORE_PULSERS = 4
const SETTLE_TICKS = 0x20
const OWNED_LEFT = 0
const OWNED_RIGHT = 2
const ROW_PAIRS = 7
const CELLS = 0x38
// The indicator over the lights (the left's two frames, then a draw's, then the right's two) and the two droids'
// icons over their circuits as a side is chosen (the left's and the right's x, the droid's head on its body)
const INDICATOR = 0x136
const INDICATOR_X = 0x98
const INDICATOR_Y = 0x11
const INDICATOR_DRAW = 2
const INDICATOR_RIGHT = 3
const ICONS_Y = 0xd
const ICONS_LEFT = 0x60
const ICONS_RIGHT = 0xc0
const HEAD = 8
const FULL = 0xff
// The choosing's pace: the original waits five frames a cycle while a side is chosen (a tick is two)
const CHOOSING_FRAMES = 5
const TICK_FRAMES = 2
// Sounds (8 bits a channel, two channels to a 32-bit number): a draw, won, lost; the contest's start and end
const DRAW_SOUNDS = 0x2b002b
const WON_SOUNDS = 0x4c004d
const LOST_SOUNDS = 0x280029
const CONTEST_SOUNDS = 0x250027
// The messages' places (across in the top half, down in the bottom)
const DRAW_PLACE = 0x70006a
const WON_PLACE = 0x3d006a
const LOST_PLACE = 0x40006a

export class TransferGame {
  declare voyager: Voyager
  declare flow: Flow
  declare stick: Stick
  declare clock: Clock
  declare things: Things
  declare player: Player
  declare transfer: Transfer
  declare maker: CircuitMaker
  declare circuit: CircuitFlow
  declare sides: TransferSides
  declare prints: TransferPrints
  declare ended: boolean
  declare owed: number

  /**
   * @param options
   * @param options.flow whose cycles and messages it runs
   * @param options.stick
   * @param options.clock
   * @param options.things
   * @param options.player
   * @param options.voyager the player playing (its droid and the robot its probe touched)
   * @param options.transfer the board and the two sides
   * @param options.maker
   * @param options.circuit
   * @param options.sides
   * @param options.prints
   */
  constructor ({ flow, stick, clock, things, player, voyager, transfer, maker, circuit, sides, prints }: TransferGameOptions) {
    this.voyager = voyager
    this.flow = flow
    this.stick = stick
    this.clock = clock
    this.things = things
    this.player = player
    this.transfer = transfer
    this.maker = maker
    this.circuit = circuit
    this.sides = sides
    this.prints = prints
    this.ended = false
    // Frames owed to the choosing's waits
    this.owed = 0
  }

  // A side's pulsers: its weight and four more (the 001 counts as weight 1)
  pulsersOf (thing: Thing, least: number): number {
    const k = thing.contactKind & WEIGHT
    return (k === 0 ? least : k) + MORE_PULSERS
  }

  /** The game against the robot the player's probe touched. */
  * play (): Turns {
    const v = this.voyager
    const flow = this.flow
    const t = this.transfer
    this.things.setAside()
    // A transfer is played by a droid on the deck against the robot its probe touched
    t.droidPulsers = this.pulsersOf(v.droid as Droid, 1)
    t.robotPulsers = this.pulsersOf(v.target as Robot, 0)
    for (;;) {
      this.ended = false
      t.result = 0
      t.playerSide = 0
      for (let i = 0; i < 2; i++) {
        this.maker.make()
        this.sides.swap()
      }
      this.things.add(new TransferTimer({ sounds: v.sounds, up: () => { this.ended = true } }))
      flow.voyage.screen('transfer')
      this.prints.print('textTransfer')
      for (let i = 0; i < 2; i++) {
        this.prints.circuit()
        this.sides.swap()
      }
      flow.cycleWork()
      flow.fade.show('deck', FULL)
      yield
      yield * this.choose()
      if (!v.disengaged) yield * this.contest()
      if (v.disengaged) break
      this.prints.print('textClearMessage')
      if (t.result === DRAW) {
        v.sounds.sounds(DRAW_SOUNDS, 0)
        yield * flow.message('textDraw', DRAW_PLACE)
        continue
      }
      if ((t.result > DRAW ? RIGHT : 0) === t.playerSide) {
        v.sounds.sounds(WON_SOUNDS, 0)
        yield * flow.message('textWon', WON_PLACE)
      } else {
        v.sounds.sounds(LOST_SOUNDS, 0)
        ;(v.target as Robot).energy = 0
        v.target = null
        // The droid's energy gone: at its next turn its form is lost, or it dies as the 001 (as a wound to nothing)
        this.player.energy = 0
        this.player.form = 0
        ;(v.droid as Droid).timedOut = true
        yield * flow.message('textLost', LOST_PLACE)
      }
      break
    }
    v.transferring = false
    this.things.clear()
    this.things.back()
  }

  // The timer's end seen (and taken)
  over (): boolean {
    const was = this.ended
    this.ended = false
    return was
  }

  // The side chosen: the stick's left or right moves the player's side; fire or the timer ends the choosing
  * choose (): Turns {
    const t = this.transfer
    this.owed = 0
    for (;;) {
      const x = this.stick.x
      if (x > 0) {
        if (!t.playerSide) t.playerSide = RIGHT
      } else if (x < 0) {
        if (t.playerSide) t.playerSide = 0
      }
      this.prints.choosing()
      this.droids()
      yield * this.choosingCycle()
      if (this.voyager.disengaged) return
      if (this.stick.pressed) {
        do yield * this.choosingCycle()
        while (!this.over() && !this.voyager.disengaged)
        return
      }
      if (this.over()) return
    }
  }

  // The game proper, then the signals left to settle
  * contest (): Turns {
    const t = this.transfer
    for (let i = 0; i < ROW_PAIRS; i++) {
      t.board.setCell(OWNERS + i * 2, OWNED_RIGHT)
      t.board.setCell(OWNERS + i * 2 + 1, OWNED_LEFT)
    }
    for (let i = 0; i < 2; i++) {
      this.lightsOut()
      this.sides.swap()
    }
    let mine = t.droidPulsers
    let theirs = t.robotPulsers
    if (t.playerSide) [mine, theirs] = [theirs, mine]
    t.now.pulsers = mine
    t.other.pulsers = theirs
    t.now.row = 0
    t.other.row = 0
    this.sides.evaluate()
    this.voyager.sounds.sounds(CONTEST_SOUNDS, 0)
    do {
      for (let i = 0; i < 2; i++) {
        this.sides.input()
        this.sides.cursor()
        this.circuit.flow()
        this.sides.swap()
      }
      this.round()
      yield * this.cycle()
      if (this.voyager.disengaged) return
    } while (!this.over())
    this.voyager.sounds.sounds(CONTEST_SOUNDS, 0)
    this.clock.value = SETTLE_TICKS
    do {
      t.active = 0
      for (let i = 0; i < 2; i++) {
        this.circuit.flow()
        this.sides.swap()
      }
      this.round()
      yield * this.cycle()
      if (this.voyager.disengaged) return
    } while (t.active || this.clock.signed >= 0)
  }

  // A cycle of the choosing, then the rest of its five frames waited (whole ticks, the half carried on)
  * choosingCycle (): Turns {
    yield * this.cycle()
    this.owed += CHOOSING_FRAMES - TICK_FRAMES
    while (this.owed >= TICK_FRAMES) {
      this.owed -= TICK_FRAMES
      yield
    }
  }

  // The cycle, then what the screen shows copied to stay
  * cycle (): Turns {
    yield * this.flow.cycle()
    this.voyager.display.backdrop()
  }

  // The rows scored; the indicator over the lights blinking for the side ahead, steady on a draw
  round (): void {
    const t = this.transfer
    this.circuit.score()
    t.blink = t.blink ^ 1
    const on = t.blink
    const step = t.result === DRAW ? INDICATOR_DRAW : t.result > DRAW ? INDICATOR_RIGHT + on : on
    this.voyager.display.stamp(INDICATOR + step, INDICATOR_X, INDICATOR_Y)
  }

  // The two droids over their circuits as a side is chosen: the player's droid (its form's body, then its head on it)
  // and the robot (with its head where it sits)
  droids (): void {
    const v = this.voyager
    const display = v.display
    let [droidX, robotX] = [ICONS_LEFT, ICONS_RIGHT]
    if (this.transfer.playerSide) [droidX, robotX] = [robotX, droidX]
    const droid = v.droid as Droid
    if (droid.body) display.stamp(droid.body.frame(), droidX, ICONS_Y)
    display.stamp(droid.frame(), droidX + HEAD, ICONS_Y + HEAD)
    const r = v.target as Robot
    if (!r.hidden && r.draw) display.stamp(r.frame(), robotX, ICONS_Y)
    if (r.head) display.stamp(r.head.frame(), robotX + r.head.sits, ICONS_Y + r.head.sits)
  }

  // Every cell's signal cleared
  lightsOut (): void {
    const m = this.transfer.board
    const board = this.transfer.now.board as number
    for (let i = 0; i < CELLS; i++) m.setSignal(board + i, 0)
  }
}
