// The original's texts (03j's assets by role): DUNE.ENG (the game's strings by number), MESSAGE.ENG (the hints),
// each house's TEXT?.ENG (the Mentats' briefings), MENTAT?.ENG (the Mentat's help subjects) and REGION?.INI (the
// map of Dune's regions). Loaded once by AssetLoader.

export class Strings {
  /**
   * @param {object} fields
   * @param {object} fields.dune DUNE.ENG by number
   * @param {object} fields.messages MESSAGE.ENG by number
   * @param {object} fields.texts TEXT?.ENG by house letter
   * @param {object} fields.topics MENTAT?.ENG by house letter
   * @param {object} fields.regions REGION?.INI by house letter
   */
  constructor ({ dune, messages, texts, topics, regions }) {
    this.dune = dune
    this.messages = messages
    this.texts = texts
    this.topics = topics
    this.regions = regions
  }
}
