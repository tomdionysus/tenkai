// The flow between the screens: the title, the select, each round, the map between rounds, the game over, the
// ending, the sound test. Each screen is a Tenkai mode, made here with what it uses, and shown on the engine.

import type GameEngine from '../../../lib/GameEngine.ts'
import type { Mode } from '../../../lib/GameEngine.ts'
import type Input from '../../../lib/Input.ts'
import type PictureAtlas from '../../../lib/PictureAtlas.ts'
import type { Size } from '../../../lib/types.ts'
import type { StageFactory } from './StageFactory.ts'
import type { StageHud } from './StageHud.ts'
import type { Fonts } from './Fonts.ts'
import type { Sound } from './Sound.ts'
import type { Carry, HeroName, StageDef } from './types.ts'
import { TitleScreen } from './TitleScreen.ts'
import { SelectScreen } from './SelectScreen.ts'
import { PlayMode } from './PlayMode.ts'
import { MapScreen } from './MapScreen.ts'
import { GameOverScreen } from './GameOverScreen.ts'
import { EndingScreen } from './EndingScreen.ts'
import { SoundTest } from './SoundTest.ts'

const MUSIC = ['coin', 'player-select', 'wilderness', 'battlefield', 'thief', 'old-map', 'turtle-village', 'game-over']

/** What {@link Flow} is given. */
export interface FlowParts {
  /** `setMode(mode)`, `mode`, `after(seconds, fn)`: the engine */
  engine: Pick<GameEngine, 'setMode' | 'mode' | 'after'>
  /** The screen's size */
  view: Size
  /** The rounds' layouts (data/stages.json) */
  stages: StageDef[]
  stageFactory: StageFactory
  hud: StageHud
  fonts: Fonts
  art: PictureAtlas
  /** `title`, `logo`: the elements */
  pictures: { title: HTMLImageElement, logo: HTMLImageElement }
  input: Input
  sound: Sound
}

/** What every screen is given. */
export interface ScreenParts {
  /** The screen's size */
  view: Size
  fonts: Fonts
  art: PictureAtlas
  input: Input
  sound: Sound
  flow: Flow
}

export class Flow {
  declare engine: Pick<GameEngine, 'setMode' | 'mode' | 'after'>
  declare view: Size
  declare stages: StageDef[]
  declare stageFactory: StageFactory
  declare hud: StageHud
  declare fonts: Fonts
  declare art: PictureAtlas
  declare pictures: { title: HTMLImageElement, logo: HTMLImageElement }
  declare input: Input
  declare sound: Sound
  /** The round being played, 0 based */
  declare round: number
  /** The hero chosen */
  declare hero: HeroName

  /**
   * @param parts
   * @param parts.engine `setMode(mode)`, `mode`, `after(seconds, fn)`: the engine
   * @param parts.view The screen's size
   * @param parts.stages The rounds' layouts (data/stages.json)
   * @param parts.stageFactory
   * @param parts.hud
   * @param parts.fonts
   * @param parts.art
   * @param parts.pictures `title`, `logo`: the elements
   * @param parts.input
   * @param parts.sound
   */
  constructor ({ engine, view, stages, stageFactory, hud, fonts, art, pictures, input, sound }: FlowParts) {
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
  }

  // What every screen is given
  get common (): ScreenParts {
    return { view: this.view, fonts: this.fonts, art: this.art, input: this.input, sound: this.sound, flow: this }
  }

  show (screen: Mode): void {
    this.engine.setMode(screen)
  }

  /** Whether a screen is the one showing (a delayed tune only if it still is). */
  isCurrent (screen: Mode): boolean { return this.engine.mode === screen }

  after (seconds: number, fn: () => void): void { this.engine.after(seconds, fn) }

  title (): void { this.show(new TitleScreen(Object.assign({ title: this.pictures.title }, this.common))) }
  select (): void { this.show(new SelectScreen(this.common)) }
  soundTest (): void { this.show(new SoundTest(Object.assign({ music: MUSIC }, this.common))) }

  /** A new game as a hero ('ax', 'gilius' or 'tyris'). */
  startGame (hero: HeroName): void {
    this.hero = hero
    this.play(0, {})
  }

  /** Round n (0 based) with what the player carries in. */
  play (n: number, carry: Partial<Carry>): void {
    this.round = n
    const def = this.stages[n]
    const make = () => this.stageFactory.make(def, this.hero, carry, { onNextRound: (c) => this.nextRound(c), onGameOver: () => this.gameOver() })
    this.show(new PlayMode({ make, hud: this.hud, music: def.music, sound: this.sound }))
  }

  nextRound (carry: Carry): void {
    const n = this.round + 1
    if (n < this.stages.length) this.show(new MapScreen(Object.assign({ next: () => this.play(n, carry) }, this.common)))
    else this.show(new EndingScreen(Object.assign({ logo: this.pictures.logo, carry }, this.common)))
  }

  gameOver (): void { this.show(new GameOverScreen(this.common)) }
}
