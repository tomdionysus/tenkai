// The player's structure's word under its picture (OpenDUNE's GUI_Widget_ActionPanel_Draw): a windtrap, power
// needed (the house's use over its windtraps) and its own output (by its health), the output red when short; a
// refinery or silo, its share of the spice held and what it holds at most (1000 at most); an outpost, the units on
// the map the house has seen, allied and enemy (the page is sent only those). The texts are DUNE.ENG's; laid out for
// the Amiga's wider letters (the PC's places do not fit them; the Amiga's own are not known yet): the heading
// centred over a rule, then each line's words at the left and its number at the right.

import type { IndexedSurface } from '../../../index.ts'
import type { StructureInfo, StructureSnapshot } from '../common/types.ts'
import { Widgets } from './Widgets.ts'
import { PanelArt } from './PanelArt.ts'
import type { Battle } from './Battle.ts'

/** The options of an {@link InfoPanel}. */
export interface InfoPanelOptions {
  widgets: Widgets
  art: PanelArt
  battle: Battle
  structures: StructureInfo[]
  strings: string[]
}

export class InfoPanel {
  declare widgets: Widgets
  declare art: PanelArt
  declare battle: Battle
  declare structures: StructureInfo[]
  declare strings: string[]

  /**
   * @param options
   * @param options.widgets
   * @param options.art
   * @param options.battle The houses, units and structures
   * @param options.structures The structure table
   * @param options.strings DUNE.ENG
   */
  constructor ({ widgets, art, battle, structures, strings }: InfoPanelOptions) {
    this.widgets = widgets
    this.art = art
    this.battle = battle
    this.structures = structures
    this.strings = strings
  }

  static get WINDTRAP () { return 9 }
  static get REFINERY () { return 12 }
  static get SILO () { return 15 }
  static get OUTPOST () { return 18 }
  // DUNE.ENG's texts
  static get SPICE_HOLDS () { return 88 }
  static get POWER_INFO () { return 89 }
  static get RADAR_SCAN () { return 146 }
  // The info's rule under its first line (colour 16 on the PC's palette, the panel's dark edge here)
  static get RULE () { return 8 }
  static get LINE () { return 8 }
  static get MOST_SPICE () { return 1000 }

  draw (frame: IndexedSurface, s: StructureSnapshot): void {
    const h = this.battle.houseOf(s.house)
    if (!h) return
    const info = this.structures[s.type]
    switch (s.type) {
      case InfoPanel.WINDTRAP: {
        const windtraps = Object.values(this.battle.structures).filter((o) => o.house === s.house && o.type === InfoPanel.WINDTRAP).length
        const output = Math.floor(s.hp * -info.powerUsage / info.hitpoints)
        const average = windtraps === 0 ? 0 : Math.floor(h.powerUsed / windtraps)
        return this.lines(frame, InfoPanel.POWER_INFO, [average, output], [PanelArt.INK, output >= average ? PanelArt.INK : PanelArt.CURRENT])
      }
      case InfoPanel.REFINERY:
      case InfoPanel.SILO: {
        let stored = h.storage ? Math.floor(h.credits * info.creditsStorage / h.storage) : 0
        if (h.credits > h.storage) stored = info.creditsStorage
        return this.lines(frame, InfoPanel.SPICE_HOLDS, [stored, Math.min(info.creditsStorage, InfoPanel.MOST_SPICE)])
      }
      case InfoPanel.OUTPOST: {
        const mine = this.battle.mine
        let friend = 0
        let enemy = 0
        for (const u of Object.values(this.battle.units)) {
          if (u.inside || ('offMap' in u && u.offMap)) continue
          const theirs = this.battle.houseOf(u.house)
          if (u.house === this.battle.house || (mine && theirs && mine.team === theirs.team)) friend++
          else enemy++
        }
        return this.lines(frame, InfoPanel.RADAR_SCAN, [friend, enemy])
      }
      default:
    }
  }

  /** A DUNE.ENG text's heading and lines (its %d fields dropped), each line's number set to the right. */
  lines (frame: IndexedSurface, string: number, numbers: number[], inks: number[] = []): void {
    const panel = this.widgets.rect(Widgets.NAME)
    const art = this.art
    // Clear of the Repair button above it (widget 4)
    const y = panel.y + 46
    const [heading, ...rows] = (this.strings[string] || '').split('\r')
    art.text(frame, heading.trim(), panel.x + 32, y)
    frame.fill(panel.x + 4, y + 8, 56, 1, InfoPanel.RULE)
    rows.forEach((row, k) => {
      const ry = y + 11 + k * InfoPanel.LINE
      art.left(frame, row.replace(/%\d*d/, '').trim(), panel.x + 4, ry)
      art.right(frame, String(numbers[k]), panel.x + 60, ry, inks[k])
    })
  }
}
