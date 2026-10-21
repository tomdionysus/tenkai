// The flow between the screens: the title, the select, each round, the map between rounds, the game over, the
// ending, the sound test. Each screen is a Tenkai mode, made here with what it uses, and shown on the engine.

import { TitleScreen } from './TitleScreen.js'
import { SelectScreen } from './SelectScreen.js'
import { PlayMode } from './PlayMode.js'
import { MapScreen } from './MapScreen.js'
import { GameOverScreen } from './GameOverScreen.js'
import { EndingScreen } from './EndingScreen.js'
import { SoundTest } from './SoundTest.js'

const MUSIC = ['coin', 'player-select', 'wilderness', 'battlefield', 'thief', 'old-map', 'turtle-village', 'game-over']

export class Flow {
  /**
   * @param {object} parts
   * @param {object} parts.engine `setMode(mode)`, `after(seconds, fn)`: the engine
   * @param {{width: number, height: number}} parts.view The screen's size
   * @param {object[]} parts.stages The rounds' layouts (data/stages.json)
   * @param {StageFactory} parts.stageFactory
   * @param {StageHud} parts.hud
   * @param {Fonts} parts.fonts
   * @param {PictureAtlas} parts.art
   * @param {object} parts.pictures `title`, `logo`: the elements
   * @param {Input} parts.input
   * @param {Sound} parts.sound
   */
  constructor ({ engine, view, stages, stageFactory, hud, fonts, art, pictures, input, sound }) {
    this.engine = engine
    this.view = view
    this.stages = stages
    this.stageFactory = stageFactory
    this.hud = hud
    this.fonts = fonts
    this.art = art
    this.pictures = pictures
    this.input = input
    this.sound = sound
    this.round = 0
    this.hero = 'ax'
    this.current = null
  }

  // What every screen is given
  get common () {
    return { view: this.view, fonts: this.fonts, art: this.art, input: this.input, sound: this.sound, flow: this }
  }

  show (screen) {
    this.current = screen
    this.engine.setMode(screen)
  }

  /** Whether a screen is the one showing (a delayed tune only if it still is). */
  isCurrent (screen) { return this.current === screen }

  after (seconds, fn) { this.engine.after(seconds, fn) }

  title () { this.show(new TitleScreen(Object.assign({ title: this.pictures.title }, this.common))) }
  select () { this.show(new SelectScreen(this.common)) }
  soundTest () { this.show(new SoundTest(Object.assign({ music: MUSIC }, this.common))) }

  /** A new game as a hero ('ax', 'gilius' or 'tyris'). */
  startGame (hero) {
    this.hero = hero
    this.play(0, {})
  }

  /** Round n (0 based) with what the player carries in. */
  play (n, carry) {
    this.round = n
    const def = this.stages[n]
    const make = () => this.stageFactory.make(def, this.hero, carry, { onNextRound: (c) => this.nextRound(c), onGameOver: () => this.gameOver() })
    this.show(new PlayMode({ make, hud: this.hud, music: def.music, sound: this.sound }))
  }

  nextRound (carry) {
    const n = this.round + 1
    if (n < this.stages.length) this.show(new MapScreen(Object.assign({ next: () => this.play(n, carry) }, this.common)))
    else this.show(new EndingScreen(Object.assign({ logo: this.pictures.logo, carry }, this.common)))
  }

  gameOver () { this.show(new GameOverScreen(this.common)) }
}
