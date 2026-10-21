// The droid factory (notes/droids.md section 2): ten command ports, one per droid slot. A vacant port can
// commission any of the eight models (FIGHTER 4-6 need rank); the droid is built while the factory system is
// above 96, a step every 8 ticks, appears in its bay 16 steps before the end and reports for duty.
// The desk screen (game mode 4) is the original's, captured bare (tools/factoryscreen.py), with its texts,
// pictures and progress bar drawn over it as the original draws them. Only the capture's view is drawn (the rest
// of the capture is the original's HUD frame), and the black round the desk's panel is transparent: the panel is
// drawn over the live station view.

import { Hotspots } from '../../../index.ts'
import type { Rect } from '../../../index.ts'
import type { FactoryData } from '../common/types.ts'
import type { FontPair } from './Archive.ts'
import type { OutsideClear } from './OutsideClear.ts'

/** A droid at a port, as the desk reads it: its model, and what is being built there. */
export interface DeskDroid {
  model?: number | null
  building?: { type: number, counter: number } | null
}

/** The droids as the desk reads them: the one at a port (every port has its droid). */
export interface DeskDroids {
  droids: { droid (port: number): DeskDroid | null | undefined }
}

/** The factory as the desk sees it (src/FactoryDesk.ts): the droids at its ports, and a commission asked. */
export interface DeskFactory extends DeskDroids {
  commission (port: number, type: number): boolean
}

/** The desk's pictures: the desk (occupied, then vacant, stacked) and the models' pictures. */
export interface FactoryImages {
  desk: CanvasImageSource
  pictures: CanvasImageSource
}

// Palette A colours of the texts (12, 13, 14, 15)
const COLOUR: Record<number, string> = { 12: '#cc4422', 13: '#cc8800', 14: '#eeee00', 15: '#eeeeee' }
// The view in the capture: the original's play area; round it the capture holds the original's HUD, which the
// remake draws in its own place (the panel's halves in the window's corners)
const VIEW = { x: 32, y: 7, width: 256, height: 128 }

export class FactoryScreen {
  declare document: Document
  declare images: FactoryImages
  declare outside: OutsideClear | null | undefined
  declare desks: HTMLCanvasElement[] | null
  declare boxes: Rect[]
  declare layout: FactoryData
  declare fonts: FontPair
  declare text: (n: number) => string
  declare port: number
  declare browsing: boolean
  declare type: number

  /**
   * @param images { desk (occupied, then vacant, stacked), pictures (per model) }
   * @param layout factory.json
   * @param fonts { large, small } (BitmapFont)
   * @param text Text n of the screens' table, its words expanded
   * @param outside Makes the black round the panel transparent
   * @param document Where the desks' canvases are made
   */
  constructor (images: FactoryImages, layout: FactoryData, fonts: FontPair, text: (n: number) => string, outside: OutsideClear | null | undefined, document: Document) {
    this.document = document
    this.images = images
    this.outside = outside
    this.desks = null
    this.layout = layout
    this.fonts = fonts
    this.text = text
    this.port = 1
    this.browsing = false
    this.type = 1
  }

  open (port = 1): void {
    this.port = port
    this.browsing = false
  }

  vacant (factory: DeskDroids): boolean {
    const d = factory.droids.droid(this.port) as DeskDroid
    return d.model === null && !d.building
  }

  // The two desks cut out of the capture (occupied, vacant), and the box of what shows of each
  prepare (): HTMLCanvasElement[] {
    if (this.desks) return this.desks
    const desks = this.desks = [0, this.layout.height].map((top) => this.cut(top))
    this.boxes = desks.map((canvas) => this.box(canvas))
    return desks
  }

  /** The rectangle the desk covers over the live game (for its frame), in the screen's coordinates. */
  bounds (factory: DeskDroids): Rect {
    this.prepare()
    return this.boxes[this.vacant(factory) ? 1 : 0]
  }

  // The box round a canvas's pixels that are not transparent, offset to the view
  box (canvas: HTMLCanvasElement): Rect {
    const g = canvas.getContext('2d')
    if (!g) return { x: VIEW.x, y: VIEW.y, width: VIEW.width, height: VIEW.height }
    const d = g.getImageData(0, 0, canvas.width, canvas.height).data
    let x0 = canvas.width
    let y0 = canvas.height
    let x1 = -1
    let y1 = -1
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        if (!d[(y * canvas.width + x) * 4 + 3]) continue
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
    }
    if (x1 < 0) return { x: VIEW.x, y: VIEW.y, width: VIEW.width, height: VIEW.height }
    return { x: VIEW.x + x0, y: VIEW.y + y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }
  }

  // The capture's view from the desk picture at `top` (occupied 0, vacant below it), the black round the panel
  // made transparent
  cut (top: number): HTMLCanvasElement {
    const canvas = this.document.createElement('canvas')
    canvas.width = VIEW.width
    canvas.height = VIEW.height
    const g = canvas.getContext('2d')
    if (g) g.drawImage(this.images.desk, VIEW.x, top + VIEW.y, VIEW.width, VIEW.height, 0, 0, VIEW.width, VIEW.height)
    return this.outside ? this.outside.image(canvas) : canvas
  }

  /**
   * The desk's buttons, in the original's pointer coordinates (Tenkai's Hotspots): the quit icon, and on a vacant
   * port the arrows and, while a model is shown, OK. `factory` is the factory as the desk sees it (its commission
   * goes to the server); `quit` leaves the desk.
   */
  hotspots (factory: DeskFactory, quit: () => void): Hotspots {
    const spots = new Hotspots()
    const vacant = () => this.vacant(factory)
    spots.add({ rect: [268, 8, 288, 24], onClick: quit })
    spots.add({ rect: [264, 31, 280, 48], enabled: vacant, onClick: () => this.step(1) })
    spots.add({ rect: [264, 55, 280, 71], enabled: vacant, onClick: () => this.step(-1) })
    spots.add({
      rect: [264, 79, 280, 96],
      enabled: () => vacant() && this.browsing,
      onClick: () => { if (factory.commission(this.port, this.type)) this.browsing = false }
    })
    return spots
  }

  // The arrows: the next or previous model, 1 to 8 round
  step (n: number): void {
    this.browsing = true
    this.type = ((this.type - 1 + n + 8) % 8) + 1
  }

  /**
   * The desk: `models` are the models this player's officer may commission (index 1-8), as the server says.
   */
  draw (context: CanvasRenderingContext2D, factory: DeskDroids, models: ArrayLike<unknown>, frame: number): void {
    const d = factory.droids.droid(this.port) as DeskDroid
    const vacant = this.vacant(factory)
    // The desk as captured from the original, its view only, over the live view
    const desks = this.prepare()
    context.drawImage(desks[vacant ? 1 : 0], VIEW.x, VIEW.y)
    const model = this.browsing ? this.type : d.building ? d.building.type : d.model
    const denied = this.browsing && !models[this.type]
    if (model) {
      const p = this.layout.pictures
      context.drawImage(this.images.pictures, (model - 1) * p.width, 0, p.width, p.height, p.x, p.y, p.width, p.height)
    }
    const large = this.fonts.large
    const port = this.port === 10 ? '10' : this.port + ' '
    large.draw(context, this.text(26).replace('0 ', port), 112, 10, { colour: COLOUR[14] })
    large.draw(context, this.text(27), 80, 22, { colour: COLOUR[13] })
    if (model) large.draw(context, this.text(model - 1), 168, 22, { colour: COLOUR[12] })
    // ACCESS DENIED blinks with a blank every 4 frames
    const spec = denied ? (frame & 4 ? 42 : 105) : 28
    large.draw(context, this.text(spec), 80, 32, { colour: COLOUR[denied ? 14 : 13] })
    large.draw(context, this.text(29), 56, 100, { colour: COLOUR[12] })
    const description = denied ? 106 : model && (this.browsing || !vacant) ? 32 + model : 32
    // The description lines up with the headings above it (x 80; the original draws it at 72)
    this.fonts.small.draw(context, this.text(description), 80, 42, { colour: COLOUR[15], maxWidth: 44 * 4 })
    const status = this.browsing ? 43 : vacant ? 44 : d.building ? 42 : 41
    large.draw(context, this.text(status), 136, 100, { colour: COLOUR[14] })
    // Under construction: a bar of counter / 2 pixels from (112, 99), 9 lines
    if (d.building && !this.browsing) {
      context.fillStyle = '#00aa00'
      context.fillRect(112, 99, Math.floor(d.building.counter / 2), 9)
    }
  }
}
