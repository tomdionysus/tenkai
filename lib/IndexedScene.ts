import Scene from './Scene.ts'
import type { SceneOptions } from './Scene.ts'
import type IndexedSurface from './IndexedSurface.ts'
import type { CreateCanvas, PaletteRegion } from './IndexedSurface.ts'
import type Palette from './Palette.ts'

/**
 * IndexedScene shows an {@link IndexedSurface} through a {@link Palette}: each frame it turns the surface's
 * indices into colours and draws the result as its background, under any child scenes and entities. The
 * game draws into the surface and changes the palette; the scene only presents them.
 *
 * Small surfaces can be laid over the picture as `layers`, such as a cursor drawn in the game's own colours.
 * Layers are composed only into what is shown, never into the surface, so game code that reads the surface
 * back does not see them.
 *
 * Ranges of lines can be shown through other palettes (`regions`), as a copper list switches palettes part
 * way down an Amiga screen: each region's palette is used from its line down to the next region's.
 *
 * The picture is drawn at one canvas pixel per surface pixel; use the scene's or the engine's `scale` to
 * enlarge it, with the engine's `pixelated` option for sharp pixels.
 *
 * @extends Scene
 * @example
const frame = new IndexedSurface({ width: 320, height: 200 })
const palette = new Palette({ colors: roomColors })
const pointer = { surface: cursorSurface, x: 0, y: 0, visible: true }
game.addScene('screen', new IndexedScene({ surface: frame, palette, layers: [pointer] }))
 */
class IndexedScene extends Scene {
  declare surface: IndexedSurface | undefined
  declare palette: Palette | undefined
  declare layers: IndexedLayer[]
  declare regions: PaletteRegion[]
  declare _createCanvas: CreateCanvas
  declare _canvas: HTMLCanvasElement | null
  declare _context?: CanvasRenderingContext2D
  declare _image: ImageData | null

  /**
   * @param options Scene options, and:
   * @param options.surface The picture
   * @param options.palette Its colours
   * @param options.layers Surfaces laid over it, each `{ surface, x, y, visible }`, first
   * lowest (optional)
   * @param options.regions Other palettes from a line down, each `{ from, palette }`, in order of
   * `from` (optional)
   * @param options.createCanvas Makes the offscreen canvas, as `createCanvas(width, height)`
   * (optional, default a DOM canvas)
   */
  constructor (options: IndexedSceneOptions = {}) {
    super(options)
    this.surface = options.surface
    this.palette = options.palette
    this.layers = options.layers || []
    this.regions = options.regions || []
    this._createCanvas = options.createCanvas || ((w: number, h: number): HTMLCanvasElement => {
      var canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      return canvas
    })
    this._canvas = null
    this._image = null
  }

  /**
   * Turn the surface and its layers into colours, in an ImageData kept between frames.
   * @returns The image, the size of the surface
   */
  render (): ImageData {
    var s = this.surface!
    if (!this._canvas || this._canvas.width !== s.width || this._canvas.height !== s.height) {
      this._canvas = this._createCanvas(s.width, s.height)
      this._context = this._canvas.getContext('2d')!
      this._image = this._context.createImageData(s.width, s.height)
    }
    var rgba = this._image!.data
    // A transparent surface shows through where it is transparent (not the last frame's colours)
    if (s.transparent) rgba.fill(0)
    var regions = this.regions
    s.toRGBA(this.palette!, rgba, 0, regions.length ? regions[0].from : s.height)
    for (var i = 0; i < regions.length; i++) {
      s.toRGBA(regions[i].palette, rgba, regions[i].from, i + 1 < regions.length ? regions[i + 1].from : s.height)
    }
    for (var layer of this.layers) {
      if (layer.visible === false || !layer.surface) continue
      layer.surface.toRGBAAt(layer.palette || this.palette!, rgba, s.width, s.height, Math.round(layer.x || 0), Math.round(layer.y || 0))
    }
    return this._image!
  }

  /**
   * Draw the surface, through the palette and with its layers, at the scene's origin.
   * @param context
   */
  background (context: CanvasRenderingContext2D): void {
    if (!this.surface || !this.palette) return
    var image = this.render()
    this._context!.putImageData(image, 0, 0)
    context.drawImage(this._canvas!, 0, 0)
  }
}

/** A surface laid over an {@link IndexedScene}'s picture, at (x, y) and through its own palette if it has one. */
export interface IndexedLayer {
  surface?: IndexedSurface | null
  x?: number
  y?: number
  visible?: boolean
  palette?: Palette
}

/** The options of an {@link IndexedScene}. */
export interface IndexedSceneOptions extends SceneOptions {
  surface?: IndexedSurface
  palette?: Palette
  layers?: IndexedLayer[]
  regions?: PaletteRegion[]
  createCanvas?: CreateCanvas
}

export default IndexedScene
