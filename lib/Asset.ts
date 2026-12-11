import type { LoadOptions } from './types.ts'

/**
 * Asset is the base class for graphical assets.
 * Assets are used with {@link Scene}, {@link Entity} etc.
 * They are loaded as a HTML element 'img' tag, and decoded before they are first drawn.
 */
class Asset {
  declare name?: string
  declare src?: string
  /** The image, once [load()]{@link Asset#load} has made it. */
  declare element?: HTMLImageElement
  /**
   * The image decoded, which is what a {@link Sheet} and the others draw: an element is decoded only as it is first
   * drawn, and a large one holds up that frame. Undefined where none could be made, as of an SVG with no size, or none
   * was asked for.
   */
  declare bitmap?: ImageBitmap
  /** Whether [load()]{@link Asset#load} decodes the image into a bitmap. */
  declare decode: boolean

  /**
   * Create a new Asset with the specified options
   * @param options The options object for the Asset - see below
   * @param options.decode False for an image the game only uses the element of, as a WebGL texture's source say: the
   *   bitmap would take 4 bytes a pixel for nothing (default true)
   * @example
import { Asset } from 'tenkai'

var asset = new Asset({
  declare name: 'tilesAsset',
  declare src: 'assets/tileset.png'
})
   */
  constructor (options: { name?: string, src?: string, decode?: boolean } = {}) {
    this.name = options.name
    this.src = options.src
    this.decode = options.decode ?? true
  }

  /**
   * Load the image from its src, and decode it unless `decode` is false.
   * @param options
   * @param options.signal Cancels the loading when it aborts (optional)
   * @returns The asset, once its image is ready to draw; rejected with 'Asset failed to load: <src>', or with the
   *   signal's reason
   * @example
const tiles = await new Asset({ src: 'assets/tileset.png' }).load()
context.drawImage(tiles.bitmap || tiles.element, 0, 0)
   */
  async load ({ signal }: LoadOptions = {}): Promise<this> {
    signal?.throwIfAborted()
    this.bitmap?.close()
    this.bitmap = undefined
    const element = await this._fetch(signal)
    // Not element.decode(): what that decodes is not kept for a canvas
    const bitmap = this.decode ? await createImageBitmap(element).catch(() => undefined) : undefined
    if (signal?.aborted) {
      bitmap?.close()
      throw signal.reason
    }
    this.bitmap = bitmap
    return this
  }

  // The element, once its image has loaded
  _fetch (signal?: AbortSignal): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const element = this.element = document.createElement('img')
      const finish = () => {
        element.onload = element.onerror = null
        signal?.removeEventListener('abort', abort)
      }
      const abort = () => {
        finish()
        // An image with no source stops being fetched
        element.src = ''
        reject(signal?.reason)
      }
      element.onload = () => {
        finish()
        resolve(element)
      }
      element.onerror = () => {
        finish()
        reject(new Error('Asset failed to load: ' + this.src))
      }
      signal?.addEventListener('abort', abort)
      element.src = this.src || ''
    })
  }
}

export default Asset
