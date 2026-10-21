// The pictures of the screens between battles (03j's assets by role): the herald's house choice (HERALD.ENG) and
// its question (MISC.ENG), each Mentat (MENTAT?.CPS with its face's shapes) and the Mentats' buttons (MENTAT.ENG),
// and the map of Dune's pictures. Loaded once by AssetLoader.

export class CampaignArt {
  /**
   * @param {object} fields
   * @param {object} fields.herald `{ surface, colours }`
   * @param {IndexedSurface} fields.misc MISC.ENG (the question and the houses' names)
   * @param {object} fields.mentats By letter (A, H, O, M): `{ background, colours, shapes }`
   * @param {IndexedSheet} fields.mentatButtons MENTAT.ENG's buttons
   * @param {object} fields.map The map of Dune: frame, planet, dunemap, regions, colours, planetColours, pieces,
   *   arrows, click
   */
  constructor ({ herald, misc, mentats, mentatButtons, map }) {
    this.herald = herald
    this.misc = misc
    this.mentats = mentats
    this.mentatButtons = mentatButtons
    this.map = map
  }
}
