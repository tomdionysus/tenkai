import type { LoadOptions } from './types.ts'

/**
 * Asset is the base class for graphical assets.
 * Assets are used with {@link Scene}, {@link Entity} etc.
 * They are loaded as a HTML element 'img' tag.
 */
class Asset {
  declare name?: string
  declare src?: string
  /** The image, once [load()]{@link Asset#load} has made it. */
  declare element?: HTMLImageElement

  /**
	* Create a new Asset with the specified options
	* @param options The options object for the Asset - see below
	* @example
import { Asset } from 'tenkai'

var asset = new Asset({
  declare name: 'tilesAsset',
  declare src: 'assets/tileset.png'
})
	*/
  constructor (options: { name?: string, src?: string } = {}) {
    this.name = options.name
    this.src = options.src
  }

  /**
	* Load the image from its src.
	* @param options
	* @param options.signal Cancels the loading when it aborts (optional)
	* @returns The asset, once its image has loaded; rejected with 'Asset failed to load: <src>', or with the
	*   signal's reason
	* @example
const tiles = await new Asset({ src: 'assets/tileset.png' }).load()
context.drawImage(tiles.element, 0, 0)
	*/
  load ({ signal }: LoadOptions = {}): Promise<this> {
    return new Promise((resolve, reject) => {
      signal?.throwIfAborted()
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
        resolve(this)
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
