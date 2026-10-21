// Whether a player's radar is on, as the original decides it (OpenDUNE's House_UpdateRadarState, the Amiga program's
// at $11066): on with an outpost standing and power enough for it, off without either. When it changes, the player's
// page is told, to play the radar's static (STATIC.WSA in the radar, the Amiga's sound 21; the PC's "Radar
// activated" speech has no Amiga counterpart: its feedback table leaves 28 and 29 empty). The original checks only
// the player's house; here every house a person plays, so each has their own.

import type { Battle } from './Battle.ts'
import type { House } from './House.ts'

export class HouseRadar {
  static get OUTPOST () { return 18 }

  /** The radar's state brought up to date for a house, after its structures and power are counted. */
  update (battle: Battle, h: House): void {

    if (h.computerRules) return
    const on = (h.structuresBuilt & (1 << HouseRadar.OUTPOST)) !== 0 && h.powerMade >= h.powerUsed
    if (h.radar === on) return
    h.radar = on
    if (h.player) battle.emit({ name: 'radar', data: { on }, to: { player: h.player } })
  }
}
