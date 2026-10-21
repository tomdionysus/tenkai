// The factory window's art, baked from the original's screen (tools/bake-factory.ts): its layout (the caption,
// the picture, the strip, the buttons' places and palettes), its background, and each button pressed. Loaded once
// by AssetLoader.

import type { IndexedSurface } from '../../../index.ts'
import type { FactoryLayout } from '../common/types.ts'

/** The fields of {@link FactoryArt}. */
export interface FactoryArtFields {
  layout: FactoryLayout
  background: IndexedSurface
  down: Record<string, IndexedSurface>
}

export class FactoryArt {
  declare layout: FactoryLayout
  declare background: IndexedSurface
  declare down: Record<string, IndexedSurface>

  /**
   * @param fields
   * @param fields.layout factory.json
   * @param fields.background The window's picture
   * @param fields.down Each button's picture while pressed, by name
   */
  constructor ({ layout, background, down }: FactoryArtFields) {
    this.layout = layout
    this.background = background
    this.down = down
  }
}
