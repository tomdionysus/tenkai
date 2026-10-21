// The original's tables as the page reads them (03j's assets by role): the unit, structure, landscape, action and
// house tables (their drawing fields), the icon map (which tiles make each structure), the widgets' places, the
// explosion lists and the sound table. Loaded once by AssetLoader.

import type { ActionInfo, ExplosionsFile, HouseInfo, LandscapeInfo, SoundFile, StructureInfo, UnitInfo, Widget } from '../common/types.ts'

/** The fields of {@link Tables}. */
export interface TablesFields {
  units: UnitInfo[]
  structures: StructureInfo[]
  landscape: LandscapeInfo[]
  actions: ActionInfo[]
  houses: Record<string, HouseInfo> | HouseInfo[]
  iconMap: number[]
  widgets: Record<number, Widget>
  explosions: ExplosionsFile
  sounds: SoundFile
}

export class Tables {
  declare units: UnitInfo[]
  declare structures: StructureInfo[]
  declare landscape: LandscapeInfo[]
  declare actions: ActionInfo[]
  declare houses: Record<string, HouseInfo> | HouseInfo[]
  declare iconMap: number[]
  declare widgets: Record<number, Widget>
  declare explosions: ExplosionsFile
  declare sounds: SoundFile

  /**
   * @param fields
   * @param fields.units The unit table by type
   * @param fields.structures The structure table by type
   * @param fields.landscape The landscape table by type
   * @param fields.actions The action table
   * @param fields.houses The house table
   * @param fields.iconMap ICON.MAP's words
   * @param fields.widgets The play screen's widgets by index
   * @param fields.explosions The explosion types' command lists
   * @param fields.sounds The sound effects table
   */
  constructor ({ units, structures, landscape, actions, houses, iconMap, widgets, explosions, sounds }: TablesFields) {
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
