// The original's memory read as the game's concepts, a reader for each (see the Original classes): the remake starts
// from what they read of the title snapshot; the checks read the emulator's memory with them and compare the concepts
// with the remake's own. They are the one place that knows where the original kept each concept.

import { OriginalRandom } from './OriginalRandom.js'
import { OriginalPlayer } from './OriginalPlayer.js'
import { OriginalFlags } from './OriginalFlags.js'
import { OriginalControls } from './OriginalControls.js'
import { OriginalFurniture } from './OriginalFurniture.js'
import { OriginalMobs } from './OriginalMobs.js'
import { OriginalDeck } from './OriginalDeck.js'
import { OriginalShip } from './OriginalShip.js'
import { OriginalView } from './OriginalView.js'
import { OriginalFade } from './OriginalFade.js'
import { OriginalPalettes } from './OriginalPalettes.js'
import { OriginalText } from './OriginalText.js'
import { OriginalTransfer } from './OriginalTransfer.js'
import { OriginalConsoles } from './OriginalConsoles.js'
import { OriginalHighScores } from './OriginalHighScores.js'
import { OriginalScripts } from './OriginalScripts.js'
import { OriginalFlowState } from './OriginalFlowState.js'
import { OriginalStrips } from './OriginalStrips.js'
import { OriginalMusic } from './OriginalMusic.js'
import { OriginalListings } from './OriginalListings.js'
import { OriginalTexts } from './OriginalTexts.js'
import { Deck } from './Deck.js'
import { Furniture } from './Furniture.js'
import { FlowState } from './FlowState.js'
import { MobsState } from './MobsState.js'

export class OriginalState {
  /**
   * @param {object} options
   * @param {Memory} options.memory a memory image of the original
   * @param {Names} options.names
   */
  constructor ({ memory, names }) {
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

  /** Where the game stands, every concept's values (as remake/data/start.json keeps the title's; see ObjectWorld). */
  start () {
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
  census () {
    const r = this.random.read()
    const furniture = new Furniture(this.furniture.read())
    const mobs = this.mobs.read(furniture)
    return { random: { taps: r.taps, table: r.table, sequence: r.sequence }, player: this.player.read(), flags: this.flags.read(), controls: this.controls.read(), clock: this.controls.clock(), mobs: mobs.census(furniture.owners()), furniture: furniture.values(), deck: new Deck(this.deck.read()).census(), ship: this.ship.read(), view: this.view.read(), fade: this.fade.read(), palettes: this.palettes.read(), text: this.text.read(), transfer: this.transfer.read(), consoles: this.consoles.read(), highScores: this.highScores.read(), scripts: this.scripts.read(), flowState: FlowState.census(this.flowState.read()), strips: this.strips.read(), listings: this.listings.read(), texts: this.texts.read() }
  }
}
