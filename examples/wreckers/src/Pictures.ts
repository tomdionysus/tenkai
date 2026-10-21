// The remake's pictures (data/*.png) by name, as the engine has loaded them: an element to draw, or the
// engine's Asset for a Sheet.

import type { Asset } from '../../../index.ts'

/** A picture as the engine holds it: an image, or the canvas put in its place. */
export type PictureElement = HTMLImageElement | HTMLCanvasElement

export class Pictures {
  declare asset: (name: string) => Asset

  /** The names and files the engine loads. */
  static get FILES (): Record<string, string> {
    const files = {
      tiles: 'tiles', officer: 'officer', occluders: 'occluders', hud: 'hud', shots: 'shots', cars: 'cars', aliens: 'aliens',
      font: 'font-large', fontSmall: 'font-small', leds: 'status-leds', lifeforce: 'lifeforce-bg', scanner: 'scanner',
      screensMap: 'screens-map', screensIcons: 'screens-icons', screensMarkers: 'screens-markers', screensFaces: 'screens-faces',
      screensCorner: 'screens-corner', bulbScreens: 'bulb-screens', bulbKnobs: 'bulb-knobs', bulbCritical: 'bulb-critical',
      commander: 'commander', droids: 'droids', arrow: 'arrow', factoryDesk: 'factory', factoryPictures: 'factory-pictures',
      slotFaces: 'slot-faces', battlepod: 'battlepod', terminals: 'terminals',
      deceased0: 'deceased-0', deceased1: 'deceased-1', deceased2: 'deceased-2'
    }
    return files
  }

  /**
   * @param asset `asset(name)`: the engine's Asset by name (GameEngine.getAsset)
   */
  constructor (asset: (name: string) => Asset) {
    this.asset = asset
  }

  /** Picture `name` as its element (an image or canvas). */
  element (name: string): PictureElement {
    // Loaded before the game is built; a cleaned picture is a canvas in the image's place
    return this.asset(name).element as PictureElement
  }

  /** Picture `name` replaced by another element (the font cleaned). */
  replace (name: string, element: PictureElement): void {
    // The engine's Asset types its element as an image; anything drawable serves
    this.asset(name).element = element as HTMLImageElement
  }
}
