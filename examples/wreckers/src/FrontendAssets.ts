// The front end's screen (src/Title.ts, src/Ending.ts): like the original's, a 320 x 200 picture of palette
// indices shown through 16 Amiga colours, so that its fades and flashes change colours and its blits work on
// indices (the title ORs bitplanes together). Pictures come from tools/frontend_data.py as grey PNGs, grey =
// index x 17. Drawn into a 320 x 200 canvas, scaled by the caller's context. Loaded through the page (a Tenkai Page).

import { IndexedSurface } from '../../../index.ts'
import type { Page } from '../../../index.ts'
import type { FrontendData, MapData } from '../common/types.ts'

/** The front end's pictures (as IndexedSurfaces), its data and the map. */
export interface FrontendPictures {
  data: FrontendData
  title: IndexedSurface
  station: IndexedSurface
  logo: IndexedSurface
  scroller: IndexedSurface
  end: IndexedSurface
  endFrames: IndexedSurface
  tiles: IndexedSurface
  map: MapData
}

export class FrontendAssets {
  /** A picture of tools/frontend_data.py (grey = index x 17) as an IndexedSurface, read through a scratch canvas. */
  static picture (image: HTMLImageElement, document: Document): IndexedSurface {
    return IndexedSurface.fromNumbers(image, { scale: 17, transparent: false, createCanvas: () => document.createElement('canvas') })
  }

  /** Load the front end's pictures and frontend.json from `base` (the remake's data/) through the page. */
  static async load (page: Page, base = 'data/'): Promise<FrontendPictures> {
    const names = ['title', 'station', 'logo', 'scroller', 'end', 'end-frames', 'tiles']
    const load = (n: string) => page.image(base + 'frontend-' + n + '.png').then((image) => FrontendAssets.picture(image, page.document))
    const [data, ...pictures] = await Promise.all([page.json(base + 'frontend.json'), ...names.map(load)])
    const out: Record<string, unknown> = { data }
    names.forEach((n, i) => { out[n.replace('-f', 'F')] = pictures[i] })
    // The map (128 tiles a row) for the high score table's background
    out.map = await page.json(base + 'map.json')
    // The game's own data files and pictures, as the tools wrote them
    return out as unknown as FrontendPictures
  }
}
