// The pictures as the page has them, made in Node for the checks that draw as a client does: the PNG sheets read
// with NumberPng into IndexedSurfaces and cut by PictureSheets, and the cell painter over them.
import fs from 'fs'
import path from 'path'
import { IndexedSurface } from '../../../../index.ts'
import { PictureSheets } from '../../src/PictureSheets.ts'
import { CellPainter } from '../../src/CellPainter.ts'
import { NumberPng } from '../export/NumberPng.ts'
import type { FontsData, FrameData, PanelData } from '../../common/types.ts'

export class ClientPictures {
  /** @param root the game's folder */
  static load (root: string): { pictures: PictureSheets, panel: PanelData, cells: CellPainter } {
    // The data files, as the exporters wrote them
    const data = <T>(n: string): T => JSON.parse(fs.readFileSync(path.join(root, 'data', n), 'utf8')) as T
    const fonts = data<FontsData>('fonts.json')
    const panel = data<PanelData>('panel.json')
    const surfaces = Object.fromEntries(PictureSheets.names(fonts).map((n) => {
      const { width, height, pixels } = NumberPng.read(path.join(root, 'data/pictures', n + '.index.png'))
      return [n, new IndexedSurface({ width, height, transparent: true, pixels })]
    }))
    const pictures = new PictureSheets({ surfaces, frames: data<FrameData[]>('frames.json'), fonts, panel })
    return { pictures, panel, cells: new CellPainter({ pictures }) }
  }
}
