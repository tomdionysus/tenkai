// The original's memory read as the game's concepts, a reader for each (see the Original classes): the remake starts
// from what they read of the title snapshot; the checks read the emulator's memory with them and compare the concepts
// with the remake's own. They are the one place that knows where the original kept each concept.

import { OriginalRandom } from './OriginalRandom.ts'
import { OriginalPlayer } from './OriginalPlayer.ts'
import { OriginalFlags } from './OriginalFlags.ts'
import { OriginalControls } from './OriginalControls.ts'
import { OriginalFurniture } from './OriginalFurniture.ts'
import { OriginalMobs } from './OriginalMobs.ts'
import { OriginalDeck } from './OriginalDeck.ts'
import { OriginalShip } from './OriginalShip.ts'
import { OriginalView } from './OriginalView.ts'
import { OriginalFade } from './OriginalFade.ts'
import { OriginalPalettes } from './OriginalPalettes.ts'
import { OriginalText } from './OriginalText.ts'
import { OriginalTransfer } from './OriginalTransfer.ts'
import { OriginalConsoles } from './OriginalConsoles.ts'
import { OriginalHighScores } from './OriginalHighScores.ts'
import { OriginalScripts } from './OriginalScripts.ts'
import { OriginalFlowState } from './OriginalFlowState.ts'
import { OriginalStrips } from './OriginalStrips.ts'
import { OriginalMusic } from './OriginalMusic.ts'
import { OriginalListings } from './OriginalListings.ts'
import { OriginalTexts } from './OriginalTexts.ts'
import { Deck } from './Deck.ts'
import { Furniture } from './Furniture.ts'
import { FlowState } from './FlowState.ts'
import { MobsState } from './MobsState.ts'
import type { OriginalPartOptions } from './OriginalPart.ts'
import type { OriginalTextValues } from './OriginalText.ts'
import type { MobsSaved } from './MobsState.ts'
import type { MobsCensus } from './Mobs.ts'
import type { DeckState, FlowStateValues, StartState } from '../../common/types.ts'

/** Where the original stands, every concept's values: the start state's, with the texts and the cursor's font by place. */
export type OriginalStart = Omit<StartState, 'text' | 'mobs'> & { mobs: MobsSaved, texts?: number[][], text: OriginalTextValues | StartState['text'] }

/** The concepts as the census compares them (see `census`). */
export interface OriginalCensus {
  random: Pick<StartState['random'], 'taps' | 'table' | 'sequence'>
  player: StartState['player']
  flags: number[]
  controls: StartState['controls']
  clock: number
  mobs: MobsCensus
  furniture: StartState['furniture']
  deck: DeckState
  ship: StartState['ship']
  view: StartState['view']
  fade: StartState['fade']
  palettes: StartState['palettes']
  text: OriginalTextValues
  transfer: StartState['transfer']
  consoles: StartState['consoles']
  highScores: StartState['highScores']
  scripts: StartState['scripts']
  flowState: Omit<FlowStateValues, 'framesPerWait'>
  strips: StartState['strips']
  listings: number[][]
  texts: number[][]
}

export class OriginalState {
  declare random: OriginalRandom
  declare player: OriginalPlayer
  declare flags: OriginalFlags
  declare controls: OriginalControls
  declare furniture: OriginalFurniture
  declare mobs: OriginalMobs
  declare deck: OriginalDeck
  declare ship: OriginalShip
  declare view: OriginalView
  declare fade: OriginalFade
  declare palettes: OriginalPalettes
  declare text: OriginalText
  declare transfer: OriginalTransfer
  declare consoles: OriginalConsoles
  declare highScores: OriginalHighScores
  declare scripts: OriginalScripts
  declare flowState: OriginalFlowState
  declare strips: OriginalStrips
  declare music: OriginalMusic
  declare listings: OriginalListings
  declare texts: OriginalTexts

  /**
   * @param options
   * @param options.memory a memory image of the original
   * @param options.names
   */
  constructor ({ memory, names }: OriginalPartOptions) {
    const o = { memory, names }
    this.random = new OriginalRandom(o)
    this.player = new OriginalPlayer(o)
    this.flags = new OriginalFlags(o)
    this.controls = new OriginalControls(o)
    this.furniture = new OriginalFurniture(o)
    this.mobs = new OriginalMobs(o)
    this.deck = new OriginalDeck(o)
    this.ship = new OriginalShip(o)
    this.view = new OriginalView(o)
    this.fade = new OriginalFade(o)
    this.palettes = new OriginalPalettes(o)
    this.text = new OriginalText(o)
    this.transfer = new OriginalTransfer(o)
    this.consoles = new OriginalConsoles(o)
    this.highScores = new OriginalHighScores(o)
    this.scripts = new OriginalScripts(o)
    this.flowState = new OriginalFlowState(o)
    this.strips = new OriginalStrips(o)
    this.music = new OriginalMusic(o)
    this.listings = new OriginalListings(o)
    this.texts = new OriginalTexts(o)
  }

  /** Where the game stands, every concept's values (as data/start.json keeps the title's; see ObjectWorld). */
  start (): OriginalStart {
    const furnitureValues = this.furniture.read()
    const furniture = new Furniture(furnitureValues)
    const mobs = this.mobs.read(furniture)
    return {
      random: this.random.read(),
      player: this.player.read(),
      template: this.player.template(),
      flags: this.flags.read(),
      controls: this.controls.read(),
      clock: this.controls.clock(),
      furniture: furnitureValues,
      mobs: MobsState.save(mobs, furniture),
      deck: this.deck.read(),
      ship: this.ship.read(),
      view: this.view.read(),
      fade: this.fade.read(),
      palettes: this.palettes.read(),
      transfer: this.transfer.read(),
      consoles: this.consoles.read(),
      highScores: this.highScores.read(),
      scripts: this.scripts.read(),
      flowState: this.flowState.read(),
      strips: this.strips.read(),
      music: this.music.read(),
      listings: this.listings.bits(),
      texts: this.texts.read(),
      text: this.text.read()
    }
  }

  /**
   * The concepts lifted off memory, as the remake's census gives them. The noise walk is left out: the sound driver
   * steps it too.
   */
  census (): OriginalCensus {
    const r = this.random.read()
    const furniture = new Furniture(this.furniture.read())
    const mobs = this.mobs.read(furniture)
    return { random: { taps: r.taps, table: r.table, sequence: r.sequence }, player: this.player.read(), flags: this.flags.read(), controls: this.controls.read(), clock: this.controls.clock(), mobs: mobs.census(furniture.owners()), furniture: furniture.values(), deck: new Deck(this.deck.read()).census(), ship: this.ship.read(), view: this.view.read(), fade: this.fade.read(), palettes: this.palettes.read(), text: this.text.read(), transfer: this.transfer.read(), consoles: this.consoles.read(), highScores: this.highScores.read(), scripts: this.scripts.read(), flowState: FlowState.census(this.flowState.read()), strips: this.strips.read(), listings: this.listings.read(), texts: this.texts.read() }
  }
}
