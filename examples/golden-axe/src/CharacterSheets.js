// The characters' Tenkai Sheets over the one packed sprite sheet of data/atlases.json (Sheet's packed frames: a
// rectangle of the picture drawn at its offset from the character's feet), each animation a clip of frame indexes
// whose frames last one game step at normal speed (see Sprite.play); and the sprites made from them.

import { Sheet } from '../../../index.ts'
import { Sprite } from './Sprite.js'

export class CharacterSheets {
  /**
   * @param {object} atlases data/atlases.json
   * @param {Asset} image The packed sprite picture
   */
  constructor (atlases, image) {
    this.characters = atlases.characters
    this.sheets = {}
    this.next = 0
    for (const [name, c] of Object.entries(this.characters)) {
      const clips = {}
      for (const [anim, frames] of Object.entries(c.anims)) clips[anim] = { frames: frames.map((n) => [n, 0]), delay: 1000 / 60 }
      this.sheets[name] = new Sheet({ image, frames: atlases.frames, clips })
    }
  }

  /** A sprite of character `name` in the layer, with a name of its own. */
  sprite (layer, name) {
    return new Sprite(layer, 'sprite' + (this.next++), this.sheets[name], !!this.characters[name].facesLeft)
  }
}
