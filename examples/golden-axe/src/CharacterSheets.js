// The characters' Tenkai Sheets over the one packed sprite sheet of data/atlases.json: a frame is a rectangle of the
// picture drawn at its offset from the character's feet, an animation a clip of frame indexes whose frames last one
// game step at normal speed (see Sprite.play); and the sprites made from them.

import { Sheet } from '../../../index.js'
import { Sprite } from './Sprite.js'

/** A Sheet whose tiles are rectangles of a packed picture: tile [n, 0] is frame n, drawn at its own offset. */
export class FrameSheet extends Sheet {
  /**
   * @param {object} options
   * @param {Asset} options.image The packed picture
   * @param {number[][]} options.frames Each frame's `[x, y, width, height, offsetX, offsetY]`
   * @param {object} options.clips The animations, as Sheet's clips
   */
  constructor ({ image, frames, clips }) {
    super({ image, clips })
    this.frames = frames
  }

  source (tile) { return this.frames[tile[0]].slice(0, 4) }

  draw (context, tile, x, y) {
    const [sx, sy, w, h, ox, oy] = this.frames[tile[0]]
    context.drawImage(this.element, sx, sy, w, h, x + ox, y + oy, w, h)
  }
}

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
      this.sheets[name] = new FrameSheet({ image, frames: atlases.frames, clips })
    }
  }

  /** A sprite of character `name` in the layer, with a name of its own. */
  sprite (layer, name) {
    return new Sprite(layer, 'sprite' + (this.next++), this.sheets[name], !!this.characters[name].facesLeft)
  }
}
