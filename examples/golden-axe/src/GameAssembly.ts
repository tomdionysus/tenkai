// The one composition root: given the engine (its assets, scenes, input and modes), the page, the atlases and the
// data, it builds every part and hands the game the flow. Nothing here decides anything; it only says who is
// given what.

import { Assembly, Scene, BackgroundScene, PictureAtlas } from '../../../index.ts'
import type { AssemblyParts } from '../../../lib/Assembly.ts'
import type GameClient from '../../../lib/GameClient.ts'
import type Page from '../../../lib/Page.ts'
import type Asset from '../../../lib/Asset.ts'
import type { Size } from '../../../lib/types.ts'
import { Sound } from './Sound.ts'
import { Fonts } from './Fonts.ts'
import { CharacterSheets } from './CharacterSheets.ts'
import { StageHud } from './StageHud.ts'
import { StageFactory } from './StageFactory.ts'
import { Flow } from './Flow.ts'
import type { GoldenAxe } from './GoldenAxe.ts'
import type { Atlases, Stages, Enemies, Heroes } from './types.ts'

/** The data files the parts are given. */
export interface GameData {
  stages: Stages
  enemies: Enemies
  heroes: Heroes
}

/** What {@link GameAssembly} is given. */
export interface GameAssemblyOptions {
  engine: GoldenAxe
  page: Page
  /** `random()`: 0 to 1 */
  random: () => number
  atlases: Atlases
  data: GameData
}

/** Every part, built and wired; the sound's effects loading. */
export interface GameParts extends AssemblyParts {
  sound: Sound
  fonts: Fonts
  art: PictureAtlas
  sheets: CharacterSheets
  far: BackgroundScene
  world: BackgroundScene
  hud: StageHud
  flow: Flow
  loaded: Promise<unknown>
}

export class GameAssembly extends Assembly<GameClient, GameParts> {
  declare engine: GoldenAxe
  declare random: () => number
  declare atlases: Atlases
  declare data: GameData

  /**
   * @param parts
   * @param parts.engine
   * @param parts.page
   * @param parts.random `random()`: 0 to 1
   * @param parts.atlases data/atlases.json
   * @param parts.data `stages`, `enemies`, `heroes` (data/*.json)
   */
  constructor ({ engine, page, random, atlases, data }: GameAssemblyOptions) {
    super({ page })
    this.engine = engine
    this.random = random
    this.atlases = atlases
    this.data = data
  }

  /** Every part, built and wired; the sound's effects loading. */
  build (): GameParts {
    const engine = this.engine
    const asset = (name: string): Asset => engine.getAsset(name)
    // The screen: the arcade's 320 by 224, the canvas's size
    const view: Size = { width: engine.width, height: engine.height }
    // The engine's audio context, unlocked by the start screen's click
    const sound = new Sound({ context: engine.audioContext })
    const fonts = new Fonts(asset('font'))
    // The screen pieces of the packed sprite sheet by name (Tenkai's PictureAtlas), and the characters' frames in it
    const art = new PictureAtlas({ image: asset('sprites'), regions: this.atlases.ui })
    const sheets = new CharacterSheets(this.atlases, asset('sprites'))
    // Distant background: a parallax strip repeated across the screen over the sky colour, scrolled by the stage at
    // a fraction of the camera speed; each stage sets it or hides it
    const far = engine.addScene('far', new BackgroundScene({ repeatX: true, width: 1, height: 1, span: view.width, z: 0, visible: false }))
    // The stage: its picture, then the characters in depth order, by where they stand; each stage sets it
    const world = engine.addScene('world', new BackgroundScene({ z: 1, perspectiveMode: Scene.PERSPECTIVE_DEPTH, visible: false }))
    const hud = new StageHud({ fonts, pots: art, view })
    const stageFactory = new StageFactory({ view, world, far, asset, sheets, sound, input: engine.input, random: this.random, heroes: this.data.heroes, enemies: this.data.enemies })
    const flow = new Flow({
      engine,
      view,
      stages: this.data.stages.stages,
      stageFactory,
      hud,
      fonts,
      art,
      pictures: { title: asset('title').element!, logo: asset('logo').element! },
      input: engine.input,
      sound
    })
    return { sound, fonts, art, sheets, far, world, hud, flow, loaded: sound.loadAll() }
  }
}
