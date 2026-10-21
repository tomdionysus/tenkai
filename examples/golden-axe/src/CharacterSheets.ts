// The characters' Tenkai Sheets over the one packed sprite sheet of data/atlases.json (Sheet's packed frames: a
// rectangle of the picture drawn at its offset from the character's feet), each animation a clip of frame indexes
// whose frames last one game step at normal speed (see Sprite.play); and the sprites made from them.

import { Sheet } from '../../../index.ts'
import type { ClipDef } from '../../../lib/Sheet.ts'
import type Scene from '../../../lib/Scene.ts'
import type { PictureSource } from '../../../lib/types.ts'
import { Sprite } from './Sprite.ts'
import type { Atlases, AtlasCharacter } from './types.ts'

export class CharacterSheets {
  declare characters: Record<string, AtlasCharacter>
  declare sheets: Record<string, Sheet>
  /** The number the next sprite's name ends in */
  declare next: number

  /**
   * @param atlases data/atlases.json
   * @param image The packed sprite picture
   */
  constructor (atlases: Atlases, image: PictureSource) {
    this.characters = atlases.characters
    this.sheets = {}
    this.next = 0
    for (const [name, c] of Object.entries(this.characters)) {
      const clips: Record<string, ClipDef> = {}
      for (const [anim, frames] of Object.entries(c.anims)) clips[anim] = { frames: frames.map((n): [number, number] => [n, 0]), delay: 1000 / 60 }
      this.sheets[name] = new Sheet({ image, frames: atlases.frames, clips })
    }
  }

  /** A sprite of character `name` in the layer, with a name of its own. */
  sprite (layer: Scene, name: string): Sprite {
    return new Sprite(layer, 'sprite' + (this.next++), this.sheets[name], !!this.characters[name].facesLeft)
  }
}
