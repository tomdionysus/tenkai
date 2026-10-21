// The remake's screen as the page draws it, made in Node: a snapshot of the server's game drawn by the client's own
// PlayScreen (deck, objects, letters, bars, the panel) from the same picture sheets the page loads (ClientPictures),
// and written as a 320 x 200 PNG through its palette and bar regions.
import fs from 'fs'
import path from 'path'
import { IndexedSurface } from '../../../../index.js'
import { ClientPictures } from './ClientPictures.mjs'
import { DeckPicture } from '../../remake/client/DeckPicture.js'
import { ObjectPainter } from '../../remake/client/ObjectPainter.js'
import { PanelPainter } from '../../remake/client/PanelPainter.js'
import { PanelLayout } from '../../remake/client/PanelLayout.js'
import { LetterPainter } from '../../remake/client/LetterPainter.js'
import { PlayScreen } from '../../remake/client/PlayScreen.js'
import { Png } from '../export/Png.mjs'

export class ScreenShooter {
  /** @param {string} root the game's folder */
  constructor (root) {
    const data = (n) => JSON.parse(fs.readFileSync(path.join(root, 'remake/data', n), 'utf8'))
    const { pictures, panel, cells } = ClientPictures.load(root)
    this.client = { state: null }
    this.surface = new IndexedSurface({ width: 320, height: 200 })
    this.screen = new PlayScreen({
      surface: this.surface,
      client: this.client,
      deck: new DeckPicture({ tiles: pictures.tiles, decks: data('decks.json'), cells }),
      objects: new ObjectPainter({ pictures }),
      panel: new PanelPainter({ art: panel, pictures, layout: new PanelLayout() }),
      letters: new LetterPainter({ pictures }),
      stars: data('stars.json'),
      deckPalettes: data('deck-palettes.json'),
      spriteColours: data('screen-colours.json').sprites
    })
  }

  /** Draws a snapshot and writes it to `file`. */
  shoot (snapshot, file) {
    const pixels = this.pixels(snapshot)
    const rgba = new Uint8Array(320 * 200 * 4)
    for (let i = 0; i < pixels.length; i++) rgba.set([(pixels[i] >> 16) & 255, (pixels[i] >> 8) & 255, pixels[i] & 255, 255], i * 4)
    Png.write(file, 320, 200, rgba)
  }

  /** Draws a snapshot: its pixels as numbers (0xrrggbb), row by row. */
  pixels (snapshot) {
    this.client.state = snapshot
    const palette = this.screen.draw()
    const regions = this.screen.regions
    const out = new Int32Array(320 * 200)
    for (let y = 0; y < 200; y++) {
      let p = palette
      for (const r of regions) if (r.from <= y) p = r.palette
      for (let x = 0; x < 320; x++) {
        const [r, g, b] = p.get(this.surface.get(x, y))
        out[y * 320 + x] = (r << 16) | (g << 8) | b
      }
    }
    return out
  }
}
