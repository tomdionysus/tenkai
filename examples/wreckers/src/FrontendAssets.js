// The front end's screen (src/title.js, src/ending.js): like the original's, a 320 x 200 picture of palette
// indices shown through 16 Amiga colours, so that its fades and flashes change colours and its blits work on
// indices (the title ORs bitplanes together). Pictures come from tools/frontend_data.py as grey PNGs, grey =
// index x 17. Drawn into a 320 x 200 canvas, scaled by the caller's context. Loaded through the page (a Tenkai Page).

import { IndexedSurface } from '../../../index.js'

export class FrontendAssets {
  /** A picture of tools/frontend_data.py (grey = index x 17) as an IndexedSurface, read through a scratch canvas. */
  static picture (image, document) {
    return IndexedSurface.fromNumbers(image, { scale: 17, transparent: false, createCanvas: () => document.createElement('canvas') })
  }

  /** Load the front end's pictures and frontend.json from `base` (the remake's data/) through the page. */
  static async load (page, base = 'data/') {
    const names = ['title', 'station', 'logo', 'scroller', 'end', 'end-frames', 'tiles']
    const load = (n) => page.image(base + 'frontend-' + n + '.png').then((image) => FrontendAssets.picture(image, page.document))
    const [data, ...pictures] = await Promise.all([page.json(base + 'frontend.json'), ...names.map(load)])
    const out = { data }
    names.forEach((n, i) => { out[n.replace('-f', 'F')] = pictures[i] })
    // The map (128 tiles a row) for the high score table's background
    out.map = await page.json(base + 'map.json')
    return out
  }
}
