// The one place the client is built: the assets loaded, the GameClient made before the server is found, every part
// given what it uses, and the server found and joined.

import { GameClient, ServerFinder, ServerConfig, IndexedSurface } from '../../../../index.js'
import { AssetLoader } from './AssetLoader.js'
import { DeckPicture } from './DeckPicture.js'
import { CellPainter } from './CellPainter.js'
import { ObjectPainter } from './ObjectPainter.js'
import { PanelPainter } from './PanelPainter.js'
import { PanelLayout } from './PanelLayout.js'
import { LetterPainter } from './LetterPainter.js'
import { PlayInput } from './PlayInput.js'
import { PlayScreen } from './PlayScreen.js'
import { SoundPlayer } from './SoundPlayer.js'

export class ClientAssembly {
  /**
   * @param {object} options
   * @param {Page} options.browser the page's globals
   * @param {string} options.server the server's suggested address
   */
  constructor ({ browser, server }) {
    this.browser = browser
    this.server = server
    this.parts = null
  }

  async build (engine) {
    const { pictures, decks, deckPalettes, spriteColours, stars, sounds, panel } = await new AssetLoader({ browser: this.browser }).load()
    const client = new GameClient({ name: 'player', tickTime: 1 / 25 })
    const surface = new IndexedSurface({ width: 320, height: 200 })
    const play = new PlayScreen({
      surface,
      client,
      deck: new DeckPicture({ tiles: pictures.tiles, decks, cells: new CellPainter({ pictures }) }),
      objects: new ObjectPainter({ pictures }),
      panel: new PanelPainter({ art: panel, pictures, layout: new PanelLayout() }),
      letters: new LetterPainter({ pictures }),
      stars,
      deckPalettes,
      spriteColours
    })
    const input = new PlayInput({ input: engine.input, client })
    // Sound once the page has an unlocked audio context (not on the bare ?original screen)
    const sound = engine.audioContext ? new SoundPlayer({ context: engine.audioContext, sounds }) : null
    if (sound) client.onEvent = (event) => sound.cue(event)
    this.parts = { client, surface, play, input, sound }
    return this.parts
  }

  async connect () {
    const browser = this.browser
    const { client } = this.parts
    const finder = new ServerFinder({ key: 'paradroid90-server', config: new ServerConfig({ document: browser.document, title: 'Paradroid 90 server' }), suggestion: this.server })
    const { socket, address } = await finder.find()
    client.onClose = async () => {
      await finder.lost(address)
      browser.reload()
    }
    client.connect(socket)
  }
}
