// The page's view of the latest state the server sent (03j's Battle port): the player's house, whether a battle is
// being fought, the house's credits and saves, who is playing, what the house has seen, a unit or structure by id
// or by tile. Every part that read the state through a closure or a parameter asks this instead; it holds nothing
// of its own but the client it reads through (a Tenkai GameClient, made before the page connects: no state until
// it is welcomed).

import type { GameClient } from '../../../index.ts'
import type { CampaignSnapshot, DunePlayer, DuneState, HouseSnapshot, Order, Position, SaveEntry, StructureSnapshot, UnitSnapshot } from '../common/types.ts'

/** The page's Tenkai client: the game's state as the server sends it, and the orders it sends. */
export type DuneGameClient = GameClient<DuneState, Order>

/** The options of a {@link Battle}. */
export interface BattleOptions {
  client: DuneGameClient
}

export class Battle {
  declare client: DuneGameClient

  /**
   * @param options
   * @param options.client
   */
  constructor ({ client }: BattleOptions) {
    this.client = client
  }

  static get PALACE () { return 2 }

  /** The latest state, or null before joining. */
  get state (): DuneState | null {
    return this.client.state
  }

  /**
   * The house this player plays in the battle: the state's (the house is chosen after joining), or until the state's
   * players list has the player (the welcome's view can be from the tick before the join), the welcome's own; null
   * before either says.
   */
  get house (): number | null {
    const s = this.state
    // The server's players carry their house
    const me: DunePlayer | null = this.client.player
    if (!s || !me) return null
    const p = (s.players || []).find((x) => x.number === me.number)
    const house = p && p.house !== undefined && p.house !== null ? p.house : me.house
    return house !== undefined && house !== null ? house : null
  }

  /** Whether a battle is being fought (the state has one). */
  get fighting (): boolean {
    return !!(this.state && this.state.landscape)
  }

  /** The campaign's part of the state, or null. */
  get campaign (): CampaignSnapshot | null {
    return this.state && this.state.campaign ? this.state.campaign : null
  }

  /** The player's house's state (credits, power, radar...), or null. */
  get mine (): HouseSnapshot | null {
    const s = this.state
    const house = this.house
    return s && house !== null && s.houses ? s.houses[house] || null : null
  }

  /** The house's credits (0 without a house). */
  get credits (): number {
    const h = this.mine
    return h ? h.credits : 0
  }

  /** How many people play the game (1 before the state says). */
  get people (): number {
    const s = this.state
    return s && s.players ? s.players.length : 1
  }

  /** The saved games the server lists, [{ slot, name }]. */
  get saves (): SaveEntry[] {
    return this.state && this.state.saves ? this.state.saves : []
  }

  /** The units by id ({} without a state). */
  get units (): Record<string, UnitSnapshot> {
    return this.state && this.state.units ? this.state.units : {}
  }

  /** The structures by id ({} without a state). */
  get structures (): Record<string, StructureSnapshot> {
    return this.state && this.state.structures ? this.state.structures : {}
  }

  unit (id: number | string): UnitSnapshot | null {
    return this.units[id] || null
  }

  structure (id: number | string): StructureSnapshot | null {
    return this.structures[id] || null
  }

  /** A house's state by number, or null. */
  houseOf (n: number): HouseSnapshot | null {
    return this.state && this.state.houses ? this.state.houses[n] || null : null
  }

  /** The unit on a tile that is not inside a structure, or null. */
  unitOn (tile: number): UnitSnapshot | null {
    return Object.values(this.units).find((u) => !u.inside && Battle.tileOf(u) === tile) || null
  }

  /** The tile a unit's position (256ths of a tile) is on. */
  static tileOf (u: Position): number {
    return ((u.y >> 8) << 6) | (u.x >> 8)
  }

  /** How far the game is into the next tick, 0 to 1, for drawing between ticks. */
  fraction (): number {
    return this.client.fraction()
  }

  /** Whether the player has seen the ground at a position (256ths of a tile): a shot there is heard. */
  seen (p: Position): boolean {
    const rows = this.state && this.house !== null && this.state.landscape ? this.state.landscape.seen[this.house] : null
    const row = rows && rows[p.y >> 8]
    return !!row && row[p.x >> 8] === '1'
  }

  /** The player's palace waiting for the Death Hand's target, if one is. */
  missilePalace (): StructureSnapshot | null {
    const house = this.house
    if (house === null) return null
    return Object.values(this.structures).find((s) => s.type === Battle.PALACE && s.house === house && s.missileUntil) || null
  }

  /** Whether the server has the house's hint (a MESSAGE.ENG number) as shown already. */
  hintShown (message: number): boolean {
    const h = this.mine
    return !!h && (h.hintsShown || []).includes(message)
  }
}
