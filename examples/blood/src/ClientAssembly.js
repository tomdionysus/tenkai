// The one place the client is built (Tenkai's Assembly): the view, the HUD, the sounds and the mouse made for the
// engine, the GameClient made before the server is found, and the server found and joined with the client's
// callbacks wired to the engine.
import { Assembly, GameClient, MouseLook } from '../../../index.ts'
import BuildView from './view/BuildView.js'
import Hud from './view/Hud.js'
import Sounds from './Sounds.js'
import { image } from './data.js'

export default class ClientAssembly extends Assembly {
  /**
   * @param {object} options
   * @param {Page} options.page the page's globals
   * @param {object} options.indexes data/tiles.json, data/palettes.json and data/sounds.json
   */
  constructor ({ page, indexes }) {
    super({ page, key: 'blood-server', title: 'Blood server' })
    this.indexes = indexes
  }

  build (engine) {
    const view = engine.addScene('view', new BuildView({ tiles: this.indexes.tiles, palettes: this.indexes.palettes, image: image(engine) }))
    this.page.json('data/voxels.json').then((v) => view.setVoxels(v)).catch(() => {})
    const hud = new Hud(engine)
    const sounds = new Sounds(engine, this.indexes.sounds)
    sounds.manager.base = ''
    // The mouse turns and looks: the game's from the start (the start screen's click gave it), on the view's canvas
    // (the frame all WebGL) or the engine's
    const mouse = new MouseLook({ elements: [engine.element, view.canvas], held: true })
    // (each change of input numbered: the server's tick says which it has taken, for prediction)
    const client = new GameClient({ name: this.page.window.localStorage.getItem('blood-name') || 'Caleb', tickTime: 1 / 30, sequence: true })
    this.engine = engine
    return { view, hud, sounds, mouse, client }
  }

  wire (client, address) {
    const engine = this.engine
    engine.address = address
    client.onWelcome = (c) => engine.welcome(c)
    client.onEvent = (e) => engine.event(e)
    const lost = client.onClose
    client.onClose = async () => { this.parts.hud.say('The connection to the server was lost.'); if (lost) await lost() }
  }
}
