// The blinking arrows over the airlocks, the ways back in (any of them), shown for every player while anyone is
// outside, not on the View Droid camera: drawn before the characters, with no occluders (the original showed one,
// over the airlock he left by).

import { Entity, Sheet } from '../../../index.ts'
import type { Asset, IsometricScene } from '../../../index.ts'

/** The parts of an {@link AirlockArrows}. */
export interface AirlockArrowsParts {
  view: IsometricScene
  image: Asset
  places: [number, number][]
}

export class AirlockArrows {
  declare arrows: Entity[]

  /**
   * @param parts
   * @param parts.view
   * @param parts.image The arrow picture (an engine asset)
   * @param parts.places The arrows' [x, y]
   */
  constructor ({ view, image, places }: AirlockArrowsParts) {
    const sheet = new Sheet({ image, tileWidth: 16, tileHeight: 12, anchor: [0, 12] })
    this.arrows = places.map(([x, y], i) => {
      const e = view.addEntity('arrow' + i, new Entity({ sheet, tile: [0, 0] }))
      Object.assign(e, { x, y, visible: false, sortOffset: -100000 })
      return e
    })
  }

  /** One frame: shown or not, blinking with the station's tick count. */
  update (shown: boolean, tickCount: number): void {
    for (const e of this.arrows) {
      e.visible = shown
      e.tile = [(tickCount >> 3) & 1, 0]
    }
  }
}
