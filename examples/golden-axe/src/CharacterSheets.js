// A Tenkai Sheet for each character atlas of build/atlases.json: cells anchored at the feet, with its animations
// as clips whose frames last one game step at normal speed (see Sprite.play), and the sprites made from them.

import { Sheet } from '../../../index.js'
import { Sprite } from './Sprite.js'

export class CharacterSheets {
  /**
   * @param {object} atlases build/atlases.json
   * @param {function} asset `asset(name)`: the engine's Asset for an atlas's picture
   */
  constructor (atlases, asset) {
    this.atlases = atlases
    this.sheets = {}
    this.next = 0
    for (const name of Object.keys(atlases)) {
      const a = atlases[name]
      if (!a.cellWidth) continue
      const clips = {}
      for (const anim of Object.keys(a.anims)) clips[anim] = { row: a.anims[anim].row, count: a.anims[anim].frames, delay: 1000 / 60 }
      this.sheets[name] = new Sheet({ image: asset(name), tileWidth: a.cellWidth, tileHeight: a.cellHeight, anchor: [a.anchorX, a.anchorY], clips })
    }
  }

  /** A sprite of atlas `name` in the layer, with a name of its own. */
  sprite (layer, name) {
    return new Sprite(layer, 'sprite' + (this.next++), this.sheets[name], !!this.atlases[name].facesLeft)
  }
}
