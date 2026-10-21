import Scene from './Scene.ts'
import type { SceneOptions } from './Scene.ts'
import type { Picture } from './types.ts'

/**
 * BackgroundScene is the base class for static backgrounds.
 *
 * @extends Scene
 * @example
 <caption>Create a new BackgroundScene from an {@link Asset}</caption>
var mainMapBackgroundAsset = new Asset({ name: 'mainMapBackgroundAsset', src: 'assets/mainmap_background.png' })
var scene = new BackgroundScene({ asset: mainMapBackgroundAsset, x: 0, y: 0 })
 */
class BackgroundScene extends Scene {
  declare offsetX: number
  declare offsetY: number
  declare repeatX: boolean
  declare sourceX: number
  declare sourceY: number
  declare span: number | undefined
  declare fill: string | null
  /** The width in pixels: the option, else the asset's. */
  declare width: number | undefined
  /** The height in pixels: the option, else the asset's. */
  declare height: number | undefined

  /**
	* Create a new BackgroundScene with the specified options.
	* @param options The options for the BackgroundScene, composed of the properties.
	* @property offsetX The offset x-coordinate in the asset in pixels (optional, default 0)
	* @property offsetY The offset y-coordinate in the asset in pixels (optional, default 0)
	* @property width The width in pixels (optional, default asset width)
	* @property height The height in pixels (optional, default asset height)
	* @property repeatX Repeat the region across the scene's span, a parallax strip (optional, default
	*   false): `offsetX` then scrolls within the strip, which starts at `sourceX`, `sourceY` of the image
	* @property sourceX With `repeatX`, where the strip is on the image (optional, default 0)
	* @property sourceY
	* @property span With `repeatX`, how far across to cover in pixels (optional, default the game's
	*   width, else the region's)
	* @property fill A colour painted over the span before the image (optional): the sky behind a strip
	*/
  constructor (options: BackgroundSceneOptions = {}) {
    super(options)

    this.offsetX = options.offsetX || 0
    this.offsetY = options.offsetY || 0
    this.repeatX = !!options.repeatX
    this.sourceX = options.sourceX || 0
    this.sourceY = options.sourceY || 0
    this.span = options.span
    this.fill = options.fill || null

    this.width = options.width
    this.height = options.height
    if (typeof (this.width) === 'undefined' && this.asset) this.width = (this.asset as AssetLike).element.width
    if (typeof (this.height) === 'undefined' && this.asset) this.height = (this.asset as AssetLike).element.height
  }

  /**
	* Draw the image, then child scenes and entities.
	* @param context The context in which to draw
	*/
  drawContent (context: CanvasRenderingContext2D): void {
    if (this.repeatX) this.drawStrip(context)
    else context.drawImage((this.asset as AssetLike).element, this.offsetX, this.offsetY, this.width!, this.height!, 0, 0, this.width!, this.height!)
    super.drawContent(context)
  }

  /** How far across a repeating strip covers: `span`, else the game's width, else the strip's own. */
  get spanWidth (): number | undefined {
    if (this.span) return this.span
    var game = this.game
    return game && game.width ? game.width : this.width
  }

  // The strip repeated across the span, scrolled by offsetX (any amount, either way), after the fill
  drawStrip (context: CanvasRenderingContext2D): void {
    var span = this.spanWidth!
    var h = this.height!
    if (this.fill) {
      context.fillStyle = this.fill
      context.fillRect(0, 0, span, h)
    }
    var w = this.width!
    var start = -(((Math.round(this.offsetX) % w) + w) % w)
    for (var x = start; x < span; x += w) {
      context.drawImage((this.asset as AssetLike).element, this.sourceX, this.sourceY, w, h, x, 0, w, h)
    }
  }
}

/** What a background's `asset` is: something holding a loaded picture in its `element` (an {@link Asset}). */
type AssetLike = { element: Picture }

/** The options of a {@link BackgroundScene}. */
export interface BackgroundSceneOptions extends SceneOptions {
  offsetX?: number
  offsetY?: number
  width?: number
  height?: number
  repeatX?: boolean
  sourceX?: number
  sourceY?: number
  span?: number
  fill?: string | null
}

export default BackgroundScene
