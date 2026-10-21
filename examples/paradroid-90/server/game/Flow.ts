// A player's flow, from the title on, as a generator that yields at each frame the original waits for: the title
// (fire to start), a game begun (Get Ready and its fades), decks entered and played, and every way off a deck. The
// server steps it once a tick, before the ship's pass. The stick is read and the screens' clock runs where the
// original reads and runs them, so the same input gives the same game. While the player is at a screen off the deck
// (a lift's ride, a console, the transfer game) its droid stands on the deck, the ship going on.

import { TitleShow } from './TitleShow.ts'
import { GetReady } from './GetReady.ts'
import { LiftRide } from './LiftRide.ts'
import { Pause } from './Pause.ts'
import { EndShow } from './EndShow.ts'
import type { Player } from '../../common/Player.ts'
import type { FlowStateValues } from '../../common/types.ts'
import type { Stick } from './Stick.ts'
import type { Clock } from './Clock.ts'
import type { Fade } from './Fade.ts'
import type { Dice } from './Dice.ts'
import type { Things } from './Things.ts'
import type { Ship } from './Ship.ts'
import type { Voyager } from './Voyager.ts'
import type { Voyage } from './Voyage.ts'
import type { Turns } from './types.ts'

/** How a player's play on a deck ends: on another deck, or the game over. */
export type PlayEnd = 'deck' | 'over'

/** The options of a {@link Flow}. */
export interface FlowOptions {
  stick: Stick
  clock: Clock
  fade: Fade
  dice: Dice
  things: Things
  player: Player
  ship: Ship
  voyage: Voyager
  game: Voyage
  start: FlowStateValues
}

const FIRST_PASSES = 2 // the title's passes before it reads the stick
const MESSAGE_LINES = 5 // a message is printed a line a cycle
const MESSAGE_TICKS = 0x96 // then shown until fire, or for this long
const BAR_CYCLES = 2
const PALETTES = 6 // the ships' palettes, one picked at random
const GET_READY_PLACE = 0x740048 // the message's place: across in the top half, down in the bottom
// The droid's end: the static's blocks and frames, how long the screen shakes, how long the end may take
const TRANSFER_START_PLACE = 0x380080
const STATIC_ROWS = 32
const STATIC_COLUMNS = 20
const STATIC_FRAMES = 3
const STATIC = 0x166 // the static's pictures, 16 x 8 each
const STATIC_WIDTH = 16
const STATIC_HEIGHT = 8
const FULL = 0xff
const SHAKE_TICKS = 0x50
const END_TICKS = 0xe0
// Sounds: the title's tune faded out by steps of four, "Get Ready"'s, the transfer's start, the droid's end (8 bits
// a channel, two channels to a 32-bit number); the deck's hum (its alert's effect less its level)
const TITLE_FADE_STEP = 4
const GET_READY_SOUNDS = 0x220222
const TRANSFER_START_SOUND = 0x4b
const END_SOUNDS = 0x2c082c
const HUM_BASE = 0x0c

export class Flow {
  declare game: Voyage
  declare stick: Stick
  declare clock: Clock
  declare fade: Fade
  declare dice: Dice
  declare things: Things
  declare player: Player
  declare ship: Ship
  declare voyage: Voyager
  declare start: FlowStateValues
  declare steps: Turns<never>
  declare lift: LiftRide
  declare pause: Pause

  /**
   * @param options
   * @param options.stick
   * @param options.clock
   * @param options.fade
   * @param options.dice
   * @param options.things
   * @param options.player
   * @param options.ship
   * @param options.voyage the player's side: what the flow tells of the screen it shows (`screen`), its
   *   screens, where it is on the ship
   * @param options.game the game: entering and arriving on decks, leaving the ship
   * @param options.start the start state's flow: { shipRecord, shipCount, inputDevice }
   */
  constructor ({ stick, clock, fade, dice, things, player, ship, voyage, game, start }: FlowOptions) {
    this.game = game
    this.stick = stick
    this.clock = clock
    this.fade = fade
    this.dice = dice
    this.things = things
    this.player = player
    this.ship = ship
    this.voyage = voyage
    this.start = start
    this.steps = this.run()
    this.lift = new LiftRide({ flow: this, stick, ship, player, things })
    this.pause = new Pause({ stick, keys: () => voyage.keys, sounds: voyage.sounds })
  }

  /** One step: the flow run to its next frame wait. */
  step (): void {
    this.steps.next()
  }

  * run (): Turns<never> {
    for (;;) {
      yield * this.title()
      yield * this.begin()
      yield * this.decks()
    }
  }

  // The cycle every screen but play runs each frame: the stick read, the clock, every thing's turn; then the frame
  * cycle (): Turns {
    this.cycleWork()
    yield
  }

  cycleWork (): void {
    this.stick.read()
    this.clock.tick()
    this.things.pass()
  }

  /** A text printed at once (by name). */
  print (name: string): void {
    this.voyage.text.cursor.print(name)
  }

  // Cycles until the fade has done
  * fading (): Turns {
    do {
      this.fade.on()
      yield * this.cycle()
    } while (this.fade.moving)
  }

  /** The title, shown again each time it runs its course, until fire asks for a game. */
  * title (): Turns {
    let wanted = false
    this.voyage.sounds.silence()
    for (;;) {
      let over = false
      this.voyage.screen('title')
      this.things.clear()
      this.things.add(new TitleShow({ things: this.things, dice: this.dice, fade: this.fade, typing: this.voyage.typing, sounds: this.voyage.sounds, done: () => { over = true } }))
      for (let i = 0; i < FIRST_PASSES; i++) {
        this.things.pass()
        yield
      }
      for (;;) {
        if (this.stick.pressed) wanted = true
        yield * this.cycle()
        if (wanted) return
        if (over) break
      }
    }
  }

  /** A game begun: the title faded out, the droid's game afresh, Get Ready, the first ship and its palette. */
  * begin (): Turns {
    this.voyage.sounds.volume(0, TITLE_FADE_STEP)
    this.fade.out()
    yield * this.fading()
    this.voyage.sounds.silence()
    this.voyage.screen('clear')
    this.things.clear()
    this.player.newGame(this.start.shipCount, this.start.inputDevice)
    this.player.deckChange = 0
    yield
    this.print('textClearPanel')
    this.things.add(new GetReady({ things: this.things, dice: this.dice }))
    this.voyage.sounds.sounds(GET_READY_SOUNDS, 0)
    this.voyage.screen('getReady')
    this.fade.in('deck')
    yield * this.fading()
    yield * this.message('textGetReady', GET_READY_PLACE)
    this.fade.out()
    yield * this.fading()
    this.things.clear()
    for (let i = 0; i < BAR_CYCLES; i++) yield * this.cycle()
    // The first aboard boards the ship; later players join it as it is
    if (!this.ship.live && !this.game.voyagers.some((v) => v.aboard)) {
      this.ship.board(this.start.shipRecord, this.player)
      this.ship.palette = this.dice.below(PALETTES)
    }
  }

  // A message over the screen (each of its five lines printed twice, in two colours), then held until fire or the
  // clock runs out (or until `over()`)
  * message (name: string, place: number, over: () => boolean = () => false): Turns {
    const texts = this.voyage.text.store
    const cursor = this.voyage.text.cursor
    this.voyage.message = name
    cursor.x = place >>> 16
    cursor.y = place
    let n = 0
    for (let i = 0; i < MESSAGE_LINES; i++) {
      this.print(texts.messageLine(n++))
      this.print(name)
      this.print(texts.messageLine(n++))
      this.print(name)
      yield * this.cycle()
    }
    this.clock.value = MESSAGE_TICKS
    do yield * this.cycle()
    while (!this.stick.pressed && this.clock.signed >= 0 && !over())
    this.voyage.message = null
  }

  /** Decks entered and played until the game ends. */
  * decks (): Turns {
    for (;;) {
      this.game.enter(this.voyage)
      yield
      this.game.arrive(this.voyage)
      this.voyage.screen('play')
      yield * this.resume()
      if ((yield * this.play()) !== 'deck') return
    }
  }

  // Back to play once fire is let go, the panel's text printed
  * resume (): Turns {
    this.voyage.resuming = true
    for (;;) {
      this.stick.read()
      if (!this.stick.fireHeld) break
      yield
    }
    this.voyage.resuming = false
    this.print('textPlayPanel')
  }

  // Play, pass after pass, until the droid leaves: 'deck' for another deck
  * play (): Turns<PlayEnd> {
    const v = this.voyage
    if (!(yield * this.top())) return yield * this.quit()
    for (;;) {
      if (!v.leaving) {
        if (!(yield * this.top())) return yield * this.quit()
        continue
      }
      // Off the deck: two frames, then what the droid asked for; its droid stands meanwhile (its droid's end: off the
      // ship at once)
      v.leaving = false
      v.away = true
      // Its screens' clock takes up the ship's (the original has the one)
      this.clock.value = this.ship.clock.value
      const p = this.player
      if (p.energy === 0) this.game.disembark(v)
      yield
      yield
      if (p.energy === 0) {
        yield * this.droidEnd()
        return 'over'
      }
      if (v.target || v.disengaged) {
        if (v.transferWanted && !v.disengaged) yield * this.transfer()
      } else if (v.consoleAsked) {
        v.consoleAsked = false
        yield * v.consoles.use()
      } else if (v.shipCleared) {
        yield * this.shipCleared()
        return 'over'
      } else {
        if (yield * this.lift.ride()) {
          v.away = false
          return 'deck'
        }
        p.deckChange = 0
      }
      v.away = false
      yield * this.resume()
      this.fade.show(v.shownPalette, FULL)
      v.screen('play')
      if (!(yield * this.top())) return yield * this.quit()
    }
  }

  /**
   * The play loop's top, to the next pass: the view's rows, the keys (pausing, quitting), then the frame wait, the
   * stick read with the ship's pass; while paused, the keys each frame. False when the player quit.
   */
  * top (): Turns<boolean> {
    for (;;) {
      if (this.voyage.view) this.voyage.view.rows.run()
      this.pause.look()
      if (this.pause.quit) return false
      if (!this.pause.paused) break
      yield
    }
    const hum: number = this.voyage.deck ? this.voyage.deck.record.hum : 0
    if (hum) this.voyage.sounds.hum(hum + HUM_BASE)
    this.voyage.reading = true
    yield
    return true
  }

  // "Attempting transfer" over the deck (its things set aside), then the transfer game (unless the droid is attacked
  // meanwhile: the transfer broken off)
  * transfer (): Turns {
    this.things.setAside()
    this.print('textClearMessage')
    this.voyage.sounds.sound(TRANSFER_START_SOUND, 2)
    yield * this.message('textTransferStart', TRANSFER_START_PLACE, () => this.voyage.disengaged)
    this.things.back()
    if (!this.voyage.disengaged) yield * this.voyage.transferGame.play()
  }

  /**
   * The droid's end: the screen broken up in blocks of static and shaken, faded out, the end shown until it has run
   * its course, then the high scores.
   */
  * droidEnd (): Turns {
    this.voyage.reset()
    this.voyage.sounds.sounds(END_SOUNDS, END_SOUNDS)
    this.voyage.screen('static')
    this.voyage.staticBlocks = []
    for (let i = 0; i < STATIC_ROWS * STATIC_COLUMNS; i++) {
      const frame = this.dice.masked(STATIC_FRAMES)
      this.voyage.staticBlocks.push(frame)
      this.voyage.display.stamp(STATIC + frame, (i % STATIC_COLUMNS) * STATIC_WIDTH, Math.floor(i / STATIC_COLUMNS) * STATIC_HEIGHT)
    }
    this.cycleWork()
    this.fade.show('deck', FULL)
    yield
    this.clock.value = SHAKE_TICKS
    do {
      this.voyage.shake++
      yield * this.cycle()
    } while (this.clock.value)
    this.fade.out()
    do {
      this.voyage.shake++
      this.fade.on()
      yield * this.cycle()
    } while (this.fade.moving)
    // The end shown over the static (the screen is not changed: the static stays where the end does not draw)
    const end = { over: false }
    this.things.add(new EndShow({ things: this.things, dice: this.dice, fade: this.fade, stick: this.stick, typing: this.voyage.typing.parts('end'), sounds: this.voyage.sounds, done: () => { end.over = true } }))
    this.clock.value = END_TICKS
    do yield * this.cycle()
    while (!end.over)
    this.voyage.reset()
    yield * this.voyage.highScores.enter()
  }

  // The ship cleared: the ship goes on as the screen fades out, the player seeing and hearing its deck still; off the
  // ship, then the high scores
  * shipCleared (): Turns {
    this.voyage.away = false
    this.fade.out()
    do {
      this.fade.on()
      this.stick.read()
      yield
    } while (this.fade.moving)
    this.game.disembark(this.voyage)
    yield * this.voyage.highScores.enter()
  }

  // The player quit: the screen faded out, the game over
  * quit (): Turns<PlayEnd> {
    this.pause.quit = false
    this.game.disembark(this.voyage)
    this.fade.out()
    yield * this.fading()
    return 'over'
  }
}
