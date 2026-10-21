// One player aboard: the Influence Device's player record, the stick, the screens it sees (each with its own things,
// fade and timer clock), its flow from the title through the ship's decks, and where it is on the ship: the deck its
// droid is on, its view of that deck, and what its droid has asked for (to leave the deck by a lift or a console, a
// transfer game against a robot, the ship cleared). The ship goes on whatever screen the player is at.

import { Player } from '../../common/Player.ts'
import { Stick } from './Stick.ts'
import { Clock } from './Clock.ts'
import { Fade } from './Fade.ts'
import { Things } from './Things.ts'
import { Flow } from './Flow.ts'
import { Scene } from './Scene.ts'
import { Display } from './Display.ts'
import { Sounds } from './Sounds.ts'
import { Texts } from '../../common/Texts.ts'
import { TextReader } from '../../common/TextReader.ts'
import { TextCursor } from '../../common/TextCursor.ts'
import { NumberText } from '../../common/NumberText.ts'
import { Typing } from './Typing.ts'
import { ConsoleMenu } from './ConsoleMenu.ts'
import { DeckPlans } from './DeckPlans.ts'
import { DeckReport } from './DeckReport.ts'
import { RobotDatabase } from './RobotDatabase.ts'
import { ShipReport } from './ShipReport.ts'
import { Transfer } from '../../common/Transfer.ts'
import { CircuitMaker } from '../../common/CircuitMaker.ts'
import { CircuitFlow } from '../../common/CircuitFlow.ts'
import { TransferSides } from '../../common/TransferSides.ts'
import { TransferPrints } from '../../common/TransferPrints.ts'
import { TransferGame } from './TransferGame.ts'
import { HighScores } from './HighScores.ts'
import { HighScoreTable } from '../../common/HighScoreTable.ts'
import type { GameData } from '../../common/GameData.ts'
import type { GameTables } from '../../common/GameTables.ts'
import type { Names } from '../../common/Names.ts'
import type { ScreenData, ScreenMode, StartState } from '../../common/types.ts'
import type { Voyage } from './Voyage.ts'
import type { Dice } from './Dice.ts'
import type { Ship } from './Ship.ts'
import type { Deck, DeckView } from './Deck.ts'
import type { Droid } from './Droid.ts'
import type { Robot } from './Robot.ts'
import type { PaletteName } from './Fade.ts'
import type { Controls, StickInput, StickSource } from './Stick.ts'
import type { Printing, ScreenTexts } from './types.ts'

/** The parts every console screen is made with. */
export interface ScreenParts {
  flow: Flow
  stick: Stick
  things: Things
  typing: Typing
  ship: Ship
  player: Player
  texts: ScreenTexts
  tables: GameTables
}

/** A tick's command for a player: its stick and fire, and its keys (Help, Esc) as names or as the codes held. */
export interface VoyagerCommand {
  x?: number
  y?: number
  fire?: boolean
  pause?: boolean
  quit?: boolean
  keys?: Set<number>
}

/** The options of a {@link Voyager}. */
export interface VoyagerOptions {
  voyage: Voyage
  state: StartState
  source: StickSource | null
}

const TRANSFER_WANTED = 2 // the display's flags: the transfer game played (the start state's)
const HELP = 0x5f // the keys' codes, as the original's keyboard gives them
const ESC = 0x45
const STILL: StickInput = { x: 0, y: 0, fire: false }

export class Voyager {
  declare voyage: Voyage
  declare data: GameData
  declare names: Names
  declare dice: Dice
  declare input: StickInput
  declare keys: Set<number>
  declare player: Player
  declare stick: Stick
  declare clock: Clock
  declare fade: Fade
  declare sounds: Sounds
  declare palettes: Record<PaletteName, number>
  declare shownPalette: 'deck' | 'cleared'
  declare things: Things
  declare mode: ScreenMode
  declare screenData: ScreenData | null
  declare message: string | null
  declare shake: number
  declare staticBlocks: number[]
  declare deck: Deck | null
  declare droid: Droid | null
  declare view: DeckView | null
  declare leaving: boolean
  declare consoleAsked: boolean
  declare shipCleared: boolean
  declare resuming: boolean
  declare transferring: boolean
  declare disengaged: boolean
  declare target: Robot | null
  declare away: boolean
  declare reading: boolean
  declare alarm: number
  declare text: Printing
  declare display: Display
  declare texts: ScreenTexts
  declare scene: Scene
  declare flow: Flow
  declare typing: Typing
  declare consoles: ConsoleMenu
  declare transferWanted: boolean
  declare highScores: HighScores
  declare transferGame: TransferGame

  /**
   * @param options
   * @param options.voyage the game it plays in (the ship, the data, the shared dice)
   * @param options.state the start state (a copy of its own)
   * @param options.source `read()` giving `{ x, y, fire }` for each read, or null for the commands
   */
  constructor ({ voyage, state, source }: VoyagerOptions) {
    this.voyage = voyage
    const data = voyage.data
    this.data = data
    this.names = voyage.names
    this.dice = voyage.dice
    this.input = STILL
    /** The keys held now (codes, as the original's keyboard gives them): Help pauses, Esc quits. */
    this.keys = new Set()
    this.player = new Player(state.player, state.template)
    this.stick = new Stick({ state: state.controls, source: source || { read: () => this.input } })
    this.clock = new Clock(state.clock)
    this.fade = new Fade(state.fade)
    /** What it hears. */
    this.sounds = new Sounds(state.music)
    /** The palettes its screens fade, by name (the original's places). */
    this.palettes = { title: state.palettes.deck, deck: state.palettes.deck, end: state.palettes.deck, other: state.palettes.other, cleared: state.palettes.cleared }
    /** The palette its deck is shown in: 'deck', or 'cleared' once the deck has no robots. */
    this.shownPalette = 'deck'
    this.things = new Things(null, data.tables.animations)
    this.things.afterPass = () => this.drawn(this.things)
    this.mode = 'title'
    this.screenData = null
    this.message = null
    /** The droid's end: how far the screen has shaken, the static's frames. */
    this.shake = 0
    this.staticBlocks = []
    // Where it is on the ship, and what its droid asked for
    this.deck = null
    this.droid = null
    this.view = null
    this.leaving = false
    this.consoleAsked = false
    this.shipCleared = false
    /** Back from a screen, waiting for fire to be let go before play goes on. */
    this.resuming = false
    /**
     * In a transfer: from its droid's probe touching a robot until the transfer game is decided, or broken off
     * (`disengaged`) by its droid being attacked meanwhile.
     */
    this.transferring = false
    this.disengaged = false
    /** The robot its droid's probe touched: the transfer game's opponent. */
    this.target = null
    /** At a screen (a lift, a console, the transfer game): its droid stands still meanwhile. */
    this.away = false
    /** At the play loop's top: its stick read with the ship's next pass. */
    this.reading = false
    /** The alarm's countdown: when it runs out while the droid's animation is held, the alarm sounds again. */
    this.alarm = state.scripts.alarm
    // The game's data has every file (GameData.read)
    const store = new Texts(data.texts!)
    const reader = new TextReader()
    this.text = { store, reader, cursor: new TextCursor({ texts: store, reader, fonts: data.fonts, inks: data.inks, state: state.text, letter: (l) => this.display.letter(l) }) }
    /** Its screen as the drawing leaves it. */
    this.display = new Display({ text: this.text.cursor, frames: data.frames, tables: data.tables, fonts: data.fonts })
    this.texts = { store, numbers: new NumberText(store), cursor: this.text.cursor }
    /** What it sees (what its clients are sent). */
    this.scene = new Scene(this)
    this.flow = new Flow({ stick: this.stick, clock: this.clock, fade: this.fade, dice: this.dice, things: this.things, player: this.player, ship: voyage.ship, voyage: this, game: voyage, start: state.flowState })
    const typing = this.typing = new Typing({ typing: data.typing!, text: this.text, things: this.things, tables: data.tables, player: this.player })
    const screen = { flow: this.flow, stick: this.stick, things: this.things, typing, ship: voyage.ship, player: this.player, texts: this.texts, tables: data.tables }
    this.consoles = new ConsoleMenu({
      flow: this.flow,
      stick: this.stick,
      clock: this.clock,
      things: this.things,
      typing,
      screens: [new DeckPlans(screen), new DeckReport(screen), new RobotDatabase(Object.assign({ classes: data.tables.classes, tables: data.tables }, screen)), new ShipReport(screen)]
    })
    // The transfer game: the circuits' rules on the game's board, their pictures stamped on its screen and their sounds
    // its own
    const transfer = new Transfer(state.transfer)
    const screenSide = { stamp: (frame: number, x: number, y: number) => this.display.stamp(frame, x, y), cue () {}, sound: (n: number, c: number) => this.sounds.sound(n, c), sounds: (a: number, b?: number) => this.sounds.sounds(a, b) }
    const cursor = this.text.cursor
    this.transferWanted = (state.flags[1] & TRANSFER_WANTED) !== 0
    this.highScores = new HighScores({ table: new HighScoreTable(state.highScores), player: this.player, flow: this.flow, things: this.things, stick: this.stick, clock: this.clock, fade: this.fade, dice: this.dice, geometry: voyage.geometry, sounds: this.sounds, texts: this.texts, tables: data.tables })
    this.transferGame = new TransferGame({
      flow: this.flow,
      stick: this.stick,
      clock: this.clock,
      things: this.things,
      player: this.player,
      voyager: this,
      transfer,
      maker: new CircuitMaker({ transfer, random: voyage.random }),
      circuit: new CircuitFlow({ transfer, text: cursor, cues: screenSide }),
      sides: new TransferSides({ transfer, texts: store, text: cursor, sounds: screenSide, loop: { read: () => this.stick.read() }, controls: this.stick, clock: this.clock }),
      prints: new TransferPrints({ transfer, text: cursor })
    })
  }

  /** The command for this tick: its stick and fire, and its keys. */
  command (c: VoyagerCommand = {}): void {
    this.input = { x: c.x || 0, y: c.y || 0, fire: !!c.fire }
    // A set of key codes given is used as it is (the checks' keys change while a tick runs)
    this.keys = c.keys instanceof Set ? c.keys : new Set([...(c.pause ? [HELP] : []), ...(c.quit ? [ESC] : [])])
  }

  /**
   * The screen it shows from now: 'title', 'getReady', 'play'...; what the screen shows besides (stars); nothing left
   * on it, unless what was drawn is kept (where the new screen does not draw, the old shows).
   */
  screen (mode: ScreenMode, data: ScreenData | null = null, kept = false): void {
    this.mode = mode
    this.screenData = data
    if (!kept) this.display.reset()
  }

  /** Whether it sees its deck (else its screen's things). */
  get onDeck (): boolean { return this.mode === 'play' && this.deck !== null && this.view !== null }

  /**
   * The drawing after a pass of its deck's things while it plays there (not once it leaves the deck: its screen holds),
   * or of its screen's.
   */
  drawn (things: Things): void {
    const deck = this.onDeck && !this.away
    if ((things === this.things) === deck) return
    this.display.pass(things, deck ? this.view : null)
  }

  /** The frame's end, for its screen. */
  frame (): void {
    this.display.frame(this.onDeck, this.onDeck && !this.away)
  }

  /** Off the deck for now: leaving it, at a screen, or back and waiting for fire to be let go. */
  get offDeck (): boolean { return this.leaving || this.away || this.resuming }

  /** Whether its droid is on the ship (from arriving on a deck until its game ends). */
  get aboard (): boolean { return this.deck !== null }

  /** Paused (Help), while it plays on a deck. */
  get paused (): boolean { return this.flow.pause.paused }

  /** Off the ship: nothing asked for, nothing to come back to. */
  offShip (): void {
    this.leaving = false
    this.consoleAsked = false
    this.shipCleared = false
    this.target = null
    this.transferring = false
    this.disengaged = false
    this.away = false
    this.reading = false
  }

  /**
   * Its droid attacked during a transfer: the transfer broken off, nobody harmed; the robot it was against goes on as
   * it was (the deck runs on while the player is at the transfer game; the original's stood still).
   */
  disengage (): void {
    if (!this.transferring) return
    this.transferring = false
    this.disengaged = true
    if (this.target) this.target.released = true
    this.target = null
  }

  /** Its screen's things gone (a screen cleared). */
  reset (): void {
    this.things.clear()
  }

  /** The stick its droid answers to: its own while it plays on the deck, still while it leaves or is away at a screen. */
  get controls (): Controls { return this.away || this.leaving ? Voyager.STILL_STICK : this.stick }

  static get STILL_STICK (): Controls {
    return { x: 0, y: 0, angle: -1, fireHeld: 0, pressed: false, fireHeldStill: 0 }
  }
}
