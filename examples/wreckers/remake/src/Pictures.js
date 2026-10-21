// The remake's pictures (remake/data/*.png) by name, as the engine has loaded them: an element to draw, or the
// engine's Asset for a Sheet.

export class Pictures {
  /** The names and files the engine loads. */
  static get FILES () {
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
   * @param {function} asset `asset(name)`: the engine's Asset by name (GameEngine.getAsset)
   */
  constructor (asset) {
    this.asset = asset
  }

  /** Picture `name` as its element (an image or canvas). */
  element (name) {
    return this.asset(name).element
  }

  /** Picture `name` replaced by another element (the font cleaned). */
  replace (name, element) {
    this.asset(name).element = element
  }
}
