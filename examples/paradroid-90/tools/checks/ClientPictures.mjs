// The pictures as the page has them, made in Node for the checks that draw as a client does: the PNG sheets read
// with NumberPng into IndexedSurfaces and cut by PictureSheets, and the cell painter over them.
import fs from 'fs'
import path from 'path'
import { IndexedSurface } from '../../../../index.js'
import { PictureSheets } from '../../remake/client/PictureSheets.js'
import { CellPainter } from '../../remake/client/CellPainter.js'
import { NumberPng } from '../export/NumberPng.mjs'

export class ClientPictures {
  /** @param {string} root the game's folder */
  static load (root) {
    const data = (n) => JSON.parse(fs.readFileSync(path.join(root, 'remake/data', n), 'utf8'))
    const fonts = data('fonts.json')
    const panel = data('panel.json')
    const surfaces = Object.fromEntries(PictureSheets.names(fonts).map((n) => {
      const { width, height, pixels } = NumberPng.read(path.join(root, 'remake/data/pictures', n + '.index.png'))
      return [n, new IndexedSurface({ width, height, transparent: true, pixels })]
    }))
    const pictures = new PictureSheets({ surfaces, frames: data('frames.json'), fonts, panel })
    return { pictures, panel, cells: new CellPainter({ pictures }) }
  }
}
