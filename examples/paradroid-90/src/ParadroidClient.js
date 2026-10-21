// The page: a Tenkai engine that finds the game's server, joins it, sends the stick and fire, and shows the play
// screen for the state it is sent. The game runs only on the server (server/index.mjs). The original's 320 x 200
// screen is kept whole and centred in the window at the largest whole scale. Its parts come from the assembly.

import { GameEngine, IndexedScene } from '../../../index.js'
import { PlayInput } from './PlayInput.js'

export class ParadroidClient extends GameEngine {
  /**
   * @param {object} options As a GameEngine's, and:
   * @param {ClientAssembly} options.assembly builds the page's parts and connects to the server
   */
  constructor (options = {}) {
    const { assembly, ...rest } = options
    super(Object.assign({
      targetId: 'game',
      fullscreen: true,
      block: { width: 320, height: 200 },
      stepRate: 50,
      pixelated: true,
      enableScroll: false,
      enableZoom: false,
      keys: PlayInput.KEYS,
      startScreen: { title: 'PARADROID 90', year: 1990, publisher: 'Hewson Consultants', cover: 'assets/cover.jpg' }
    }, rest))
    this.assembly = assembly
    this.parts = null
  }

  async init () {
    this.parts = await this.assembly.build(this)
    this.scene = this.addScene('play', new IndexedScene({ surface: this.parts.surface, palette: this.parts.play.palette }))
    await this.assembly.connect()
  }

  update (dt) {
    super.update(dt)
    if (!this.parts) return
    this.parts.input.step()
    const sound = this.parts.sound
    if (sound) {
      if (this.parts.client.state) sound.tuneIs(this.parts.client.state.tune || 0)
      sound.update(dt)
    }
    this.scene.palette = this.parts.play.draw()
    this.scene.regions = this.parts.play.regions
  }
}
