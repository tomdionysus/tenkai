// The one composition root: given the engine (its assets, scenes, input and modes), the page, the atlases and the
// data, it builds every part and hands the game the flow. Nothing here decides anything; it only says who is
// given what.

import { Assembly, Scene, BackgroundScene, PictureAtlas } from '../../../index.js'
import { Sound } from './Sound.js'
import { Fonts } from './Fonts.js'
import { CharacterSheets } from './CharacterSheets.js'
import { StageHud } from './StageHud.js'
import { StageFactory } from './StageFactory.js'
import { Flow } from './Flow.js'

export class GameAssembly extends Assembly {
  /**
   * @param {object} parts
   * @param {GoldenAxe} parts.engine
   * @param {Page} parts.page
   * @param {function} parts.random `random()`: 0 to 1
   * @param {object} parts.atlases data/atlases.json
   * @param {object} parts.data `stages`, `enemies`, `heroes` (data/*.json)
   */
  constructor ({ engine, page, random, atlases, data }) {
    super({ page })
    this.engine = engine
    this.random = random
    this.atlases = atlases
    this.data = data
  }

  /** Every part, built and wired; the sound's effects loading. */
  build () {
    const engine = this.engine
    const asset = (name) => engine.getAsset(name)
    // The screen: the arcade's 320 by 224, the canvas's size
    const view = { width: engine.width, height: engine.height }
    const sound = new Sound()
    // Sound needs a key first: the browser's rule
    this.page.window.addEventListener('keydown', () => sound.resume())
    const fonts = new Fonts(asset('font'))
    // The UI sheet's pieces by name (Tenkai's PictureAtlas)
    const art = new PictureAtlas({ image: asset('ui'), regions: this.atlases.ui })
    const sheets = new CharacterSheets(this.atlases, asset)
    // Distant background: a parallax strip repeated across the screen over the sky colour, scrolled by the stage at
    // a fraction of the camera speed; each stage sets it or hides it
    const far = engine.addScene('far', new BackgroundScene({ repeatX: true, width: 1, height: 1, span: view.width, z: 0, visible: false }))
    // The stage: its background strip, then the characters in depth order, by where they stand
    const world = engine.addScene('world', new Scene({
      z: 1,
      perspectiveMode: Scene.PERSPECTIVE_DEPTH,
      background: (context) => {
        if (world.image) context.drawImage(world.image, 0, 0, world.imageSize[0], world.imageSize[1], 0, 0, world.imageSize[0], world.imageSize[1])
      }
    }))
    const hud = new StageHud({ fonts, pots: asset('items').element, potsMeta: this.atlases.items, view })
    const stageFactory = new StageFactory({ view, world, far, asset, sheets, sound, input: engine.input, random: this.random, heroes: this.data.heroes, enemies: this.data.enemies })
    const flow = new Flow({
      engine,
      view,
      stages: this.data.stages.stages,
      stageFactory,
      hud,
      fonts,
      art,
      pictures: { title: asset('title').element, logo: asset('logo').element },
      input: engine.input,
      sound
    })
    return { sound, fonts, art, sheets, far, world, hud, flow, loaded: sound.loadAll() }
  }
}
