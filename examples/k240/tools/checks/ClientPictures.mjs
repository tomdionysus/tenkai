// The client's pictures and palettes made in Node from remake/data, as the page's AssetLoader makes them, so the
// client's own painters can draw screens in the checks; and a frame written to a PNG through a palette.
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { IndexedSurface, Palette } from '../../../../index.js'
import { Pictures } from '../../remake/client/Pictures.js'
import { Png } from './Png.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const data = (file) => path.join(root, 'remake/data', file)

export class ClientPictures {
  static json (file) {
    return JSON.parse(fs.readFileSync(data(file), 'utf8'))
  }

  /** A picture of colour numbers as a transparent IndexedSurface. */
  static surface (file) {
    const n = Png.numbers(data(file))
    return new IndexedSurface({ width: n.width, height: n.height, transparent: true, pixels: n.pixels })
  }

  static pictures () {
    const table = ClientPictures.json('pictures.json')
    const sheets = {}
    for (const [name, file] of Object.entries(table.sheets)) sheets[name] = ClientPictures.surface(file)
    return new Pictures({ table, sheets })
  }

  static palette (name) {
    return Palette.fromCSS(ClientPictures.json('palettes.json')[name].colours)
  }

  /** A frame (an IndexedSurface) written as an RGB PNG through a palette. */
  static write (file, frame, palette) {
    const rgb = new Uint8Array(frame.width * frame.height * 3)
    for (let i = 0; i < frame.width * frame.height; i++) {
      const n = Math.max(0, frame.pixels[i])
      rgb[i * 3] = palette.colors[n * 3]
      rgb[i * 3 + 1] = palette.colors[n * 3 + 1]
      rgb[i * 3 + 2] = palette.colors[n * 3 + 2]
    }
    Png.write(file, frame.width, frame.height, rgb)
  }
}
