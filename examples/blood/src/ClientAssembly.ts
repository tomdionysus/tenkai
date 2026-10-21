// The one place the client is built (Tenkai's Assembly): the view, the HUD, the sounds and the mouse made for the
// engine, the GameClient made before the server is found, and the server found and joined with the client's
// callbacks wired to the engine.
import { Assembly, GameClient, MouseLook } from '../../../index.ts'
import type { Fields, Page } from '../../../index.ts'
import BuildView from './view/BuildView.ts'
import Hud from './view/Hud.ts'
import Sounds from './Sounds.ts'
import { image, data } from './data.ts'
import type BloodClient from './main.ts'
import type { BloodIndexes } from './main.ts'
import type { BloodAction, BloodEvent, HeldInput, PlayerView } from '../common/types.ts'

/** The client of Blood's server: its view of the state, the input it sends, the testing actions */
export type BloodGameClient = GameClient<PlayerView, Fields, HeldInput, BloodAction>

/** The parts the assembly builds */
export interface BloodParts {
  view: BuildView
  hud: Hud
  sounds: Sounds
  mouse: MouseLook
  client: BloodGameClient
}

/** The assembly's options: the page's globals and the data/ indexes the parts are made from */
export interface ClientAssemblyOptions {
  page: Page
  indexes: BloodIndexes
}

/** Whether an event from the server is one of the game's own (they are told by their `type`) */
const isBloodEvent = (e: object): e is BloodEvent => 'type' in e

export default class ClientAssembly extends Assembly<BloodGameClient, BloodParts> {
  declare page: Page
  declare indexes: BloodIndexes
  declare engine: BloodClient

  /**
   * @param options
   * @param options.page the page's globals
   * @param options.indexes data/tiles.json, data/palettes.json and data/sounds.json
   */
  constructor ({ page, indexes }: ClientAssemblyOptions) {
    super({ page, key: 'blood-server', title: 'Blood server' })
    this.indexes = indexes
  }

  build (engine: BloodClient): BloodParts {
    const view = engine.addScene('view', new BuildView({ tiles: this.indexes.tiles, palettes: this.indexes.palettes, image: image(engine) }))
    data(this.page, 'voxels.json').then((v) => view.setVoxels(v)).catch(() => {})
    const hud = new Hud(engine)
    const sounds = new Sounds(engine, this.indexes.sounds)
    sounds.manager.base = ''
    // The mouse turns and looks: the game's from the start (the start screen's click gave it), on the view's canvas
    // (the frame all WebGL) or the engine's
    const mouse = new MouseLook({ elements: [engine.element, view.canvas], held: true })
    // (each change of input numbered: the server's tick says which it has taken, for prediction)
    const client: BloodGameClient = new GameClient({ name: this.page.window.localStorage.getItem('blood-name') || 'Caleb', tickTime: 1 / 30, sequence: true })
    this.engine = engine
    return { view, hud, sounds, mouse, client }
  }

  wire (client: BloodGameClient, address: string | null): void {
    const engine = this.engine
    engine.address = address
    client.onWelcome = (c) => engine.welcome(c)
    // (the game's events beside Tenkai's: only they have a `type`, and only they are the engine's)
    client.onEvent = (e) => { if (isBloodEvent(e)) engine.event(e) }
    const lost = client.onClose
    client.onClose = async (e) => { this.parts!.hud.say('The connection to the server was lost.'); if (lost) await lost(e) }
  }
}
