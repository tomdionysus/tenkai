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
	* @param {object} options The options object for the Asset - see below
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
	* Load the Asset asynchronously from its src and optionally trigger the supplied callback when available.
	* @param {function} callback The callback function to invoke when the asset has been loaded
	* @example
asset.load((err, as) => {
  console.log("Asset "+as.name+" Loaded")
})
	*/
  load (callback: ((err: Error | null, asset: Asset) => void) | null = null): void {
    const element = this.element = document.createElement('img')
    if (callback) {
      element.onload = () => callback(null, this)
      element.onerror = () => callback(new Error('Asset failed to load: ' + this.src), this)
    }
    element.src = this.src || ''
  }
}

export default Asset
