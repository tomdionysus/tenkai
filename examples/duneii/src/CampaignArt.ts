// The pictures of the screens between battles (03j's assets by role): the herald's house choice (HERALD.ENG) and
// its question (MISC.ENG), each Mentat (MENTAT?.CPS with its face's shapes) and the Mentats' buttons (MENTAT.ENG),
// and the map of Dune's pictures. Loaded once by AssetLoader.

import type { IndexedSheet, IndexedSurface } from '../../../index.ts'
import type { RegionClicks } from '../common/types.ts'

/** A picture with its own colours. */
export interface ColouredPicture {
  surface: IndexedSurface
  colours: string[]
}

/** A Mentat's art: the background, its colours, and the face's shapes. */
export interface MentatArt {
  background: IndexedSurface
  colours: string[]
  shapes: IndexedSheet
}

/** The map of Dune's pictures, its colours and which region each place is. */
export interface MapArt {
  frame: IndexedSurface
  planet: IndexedSurface
  dunemap: IndexedSurface
  regions: IndexedSurface
  colours: string[]
  planetColours: string[]
  pieces: IndexedSheet
  arrows: IndexedSheet
  click: RegionClicks
}

/** The fields of {@link CampaignArt}. */
export interface CampaignArtFields {
  herald: ColouredPicture
  misc: IndexedSurface
  mentats: Record<string, MentatArt>
  mentatButtons: IndexedSheet
  map: MapArt
}

export class CampaignArt {
  declare herald: ColouredPicture
  declare misc: IndexedSurface
  declare mentats: Record<string, MentatArt>
  declare mentatButtons: IndexedSheet
  declare map: MapArt

  /**
   * @param fields
   * @param fields.herald `{ surface, colours }`
   * @param fields.misc MISC.ENG (the question and the houses' names)
   * @param fields.mentats By letter (A, H, O, M): `{ background, colours, shapes }`
   * @param fields.mentatButtons MENTAT.ENG's buttons
   * @param fields.map The map of Dune: frame, planet, dunemap, regions, colours, planetColours, pieces,
   *   arrows, click
   */
  constructor ({ herald, misc, mentats, mentatButtons, map }: CampaignArtFields) {
    this.herald = herald
    this.misc = misc
    this.mentats = mentats
    this.mentatButtons = mentatButtons
    this.map = map
  }
}
