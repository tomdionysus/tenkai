// The original's tables as the page reads them (03j's assets by role): the unit, structure, landscape, action and
// house tables (their drawing fields), the icon map (which tiles make each structure), the widgets' places, the
// explosion lists and the sound table. Loaded once by AssetLoader.

export class Tables {
  /**
   * @param {object} fields
   * @param {object[]} fields.units The unit table by type
   * @param {object[]} fields.structures The structure table by type
   * @param {object[]} fields.landscape The landscape table by type
   * @param {object[]} fields.actions The action table
   * @param {object[]} fields.houses The house table
   * @param {number[]} fields.iconMap ICON.MAP's words
   * @param {object} fields.widgets The play screen's widgets by index
   * @param {object} fields.explosions The explosion types' command lists
   * @param {object} fields.sounds The sound effects table
   */
  constructor ({ units, structures, landscape, actions, houses, iconMap, widgets, explosions, sounds }) {
    this.units = units
    this.structures = structures
    this.landscape = landscape
    this.actions = actions
    this.houses = houses
    this.iconMap = iconMap
    this.widgets = widgets
    this.explosions = explosions
    this.sounds = sounds
  }
}
