// The one place the client is built: the assets loaded, the GameClient made before the server is found, every part
// given what it uses, and the server found and joined.

import { Assembly, GameClient, IndexedSurface } from '../../../index.ts'
import { AssetLoader } from './AssetLoader.ts'
import { DeckPicture } from './DeckPicture.ts'
import { CellPainter } from './CellPainter.ts'
import { ObjectPainter } from './ObjectPainter.ts'
import { PanelPainter } from './PanelPainter.ts'
import { PanelLayout } from './PanelLayout.ts'
import { LetterPainter } from './LetterPainter.ts'
import { PlayInput } from './PlayInput.ts'
import { PlayScreen } from './PlayScreen.ts'
import { SoundPlayer } from './SoundPlayer.ts'
import type { Fields, GameEngine, Page } from '../../../index.ts'
import type { PlayerInput, SoundCue, VoyageView } from '../common/types.ts'

/** The game's client: the state is the player's view of the voyage, the input the stick and keys. */
export type ParadroidGameClient = GameClient<VoyageView, Fields, PlayerInput>

/** The page's parts. */
export interface ParadroidParts {
  client: ParadroidGameClient
  surface: IndexedSurface
  play: PlayScreen
  input: PlayInput
  sound: SoundPlayer | null
}

export class ClientAssembly extends Assembly<ParadroidGameClient, ParadroidParts> {
  declare browser: Page

  /**
   * @param options
   * @param options.browser the page's globals
   * @param options.server the server's suggested address
   */
  constructor ({ browser, server }: { browser: Page, server: string }) {
    super({ page: browser, server, key: 'paradroid90-server', title: 'Paradroid 90 server' })
    this.browser = browser
  }

  async build (engine: GameEngine): Promise<ParadroidParts> {
    const { pictures, decks, deckPalettes, spriteColours, stars, sounds, panel } = await new AssetLoader({ browser: this.browser }).load()
    const client: ParadroidGameClient = new GameClient({ name: 'player', tickTime: 1 / 25 })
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
    // The server's events are the player's sound cues
    if (sound) client.onEvent = (event) => sound.cue(event as SoundCue)
    this.parts = { client, surface, play, input, sound }
    return this.parts
  }
}
