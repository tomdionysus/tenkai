// The front end's screen (src/Title.ts, src/Ending.ts): like the original's, a 320 x 200 picture of palette
// indices shown through 16 Amiga colours, so that its fades and flashes change colours and its blits work on
// indices (the title ORs bitplanes together). Pictures come from tools/frontend_data.py as grey PNGs, grey =
// index x 17. Tenkai's IndexedSurface, shown by an IndexedScene through a Palette set from the colours' 4-bit
// levels; a held picture of the game before it faded with PaletteFade's steps.

import { IndexedSurface, IndexedScene, Palette, PaletteFade } from '../../../index.ts'

export const WIDTH = 320
export const HEIGHT = 200

/** The screen: indices, 16 colours, and what the original shows of them. */
export class Screen {
  declare document: Document
  declare surface: IndexedSurface
  declare colours: number[]
  declare palette: Palette
  declare scene: IndexedScene
  declare snapshot: ImageData | null
  declare snapshotLevel: number
  declare held: HTMLCanvasElement

  /** @param document Where the snapshot's scratch canvas is made */
  constructor (document: Document) {
    this.document = document
    this.surface = new IndexedSurface({ width: WIDTH, height: HEIGHT })
    // The 16 colours as the original's levels (0-15), red, green and blue each
    this.colours = new Array(48).fill(0)
    this.palette = new Palette({ size: 16 })
    this.scene = new IndexedScene({ surface: this.surface, palette: this.palette })
    // A picture of the game to fade from (an RGB snapshot, its colours already the original's 4-bit ones), and the
    // steps it has faded
    this.snapshot = null
    this.snapshotLevel = 0
  }

  setColours (colours: number[]): void {
    this.colours = colours.slice()
  }

  /** Hold a picture of what was on the screen before (a canvas or image, 320 x 200), to fade it out. */
  holdSnapshot (source: CanvasImageSource | null | undefined): void {
    if (!source) {
      this.snapshot = null
      return
    }
    const c = this.document.createElement('canvas')
    c.width = WIDTH
    c.height = HEIGHT
    const g = c.getContext('2d', { willReadFrequently: true })
    if (!g) return
    g.imageSmoothingEnabled = false
    g.drawImage(source, 0, 0, WIDTH, HEIGHT)
    this.snapshot = g.getImageData(0, 0, WIDTH, HEIGHT)
    this.held = c
    this.snapshotLevel = 0
  }

  draw (context: CanvasRenderingContext2D): void {
    if (this.snapshot) {
      // A palette fade to black lowers each component one step at a time, whatever its index was
      const g = this.held.getContext('2d')
      if (!g) return
      const faded = g.createImageData(WIDTH, HEIGHT)
      faded.data.set(this.snapshot.data)
      PaletteFade.fadeRGBA(faded.data, this.snapshotLevel)
      // The screen is opaque, as the original's is
      for (let i = 3; i < faded.data.length; i += 4) faded.data[i] = 255
      g.putImageData(faded, 0, 0)
      context.drawImage(this.held, 0, 0)
      return
    }
    this.palette.setLevels(this.colours)
    this.scene.draw(context)
  }
}
