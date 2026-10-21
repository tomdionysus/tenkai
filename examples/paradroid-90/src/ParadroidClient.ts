// The page: a Tenkai engine that finds the game's server, joins it, sends the stick and fire, and shows the play
// screen for the state it is sent. The game runs only on the server (server/index.ts). The original's 320 x 200
// screen is kept whole and centred in the window at the largest whole scale. Its parts come from the assembly.

import { GameEngine, IndexedScene } from '../../../index.ts'
import { PlayInput } from './PlayInput.ts'
import type { GameEngineOptions } from '../../../index.ts'
import type { ClientAssembly, ParadroidParts } from './ClientAssembly.ts'

/** The options of a {@link ParadroidClient}: a GameEngine's, and the assembly. */
export interface ParadroidClientOptions extends Omit<GameEngineOptions, 'assembly'> {
  assembly: ClientAssembly
}

export class ParadroidClient extends GameEngine {
  declare assembly: ClientAssembly
  declare parts: ParadroidParts | null
  declare scene: IndexedScene

  /**
   * @param options As a GameEngine's, and:
   * @param options.assembly builds the page's parts and connects to the server
   */
  constructor (options: ParadroidClientOptions) {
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

  async init (): Promise<void> {
    this.parts = await this.assembly.build(this)
    this.scene = this.addScene('play', new IndexedScene({ surface: this.parts.surface, palette: this.parts.play.palette }))
    await this.assembly.connect()
  }

  update (dt: number): void {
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
