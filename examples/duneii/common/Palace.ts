// The palace's special weapon, as the original's (OpenDUNE's Structure_ActivateSpecial and Unit_LaunchHouseMissile):
// ready when its countdown (the structure loop's, a point every 60 game ticks; 0 when built) is out. A computer
// house's palace fires as soon as it is ready (once the house has woken); a person's fires when its button is pressed. The house's weapon:
// the Death Hand (Harkonnen, Sardaukar): a missile from the palace at a place a little off the target (Tile_MoveByRandom
// by 160), 500 damage; the computer's at the first structure of another house, a person's where they pick within 7
// seconds (or anywhere, when the time is out); the Fremen (Atreides, Fremen): five squads of Fremen troopers (one in
// four a single trooper) hunting, near a random place on the map; the Saboteur (Ordos, Mercenary): one beside the
// palace (none when there is no room: ready again soon), going for an enemy structure. Fired, the countdown starts
// again (the house's specialCountDown).

import { MapGrid } from './MapGrid.ts'
import { TileMath } from './TileMath.ts'
import type { Battle } from './Battle.ts'
import type { Bullets } from './Bullets.ts'
import type { Catalogue } from './Catalogue.ts'
import type { House } from './House.ts'
import type { Structure } from './Structure.ts'
import type { HouseInfo } from './types.ts'

/** The options of a {@link Palace}. */
export interface PalaceOptions {
  catalogue: Catalogue
  bullets: Bullets
  house: (number: number) => House
}

export class Palace {
  declare catalogue: Catalogue
  declare bullets: Bullets
  declare house: (number: number) => House

  /**
   * @param options
   * @param options.catalogue
   * @param options.bullets
   * @param options.house `(number) => House`, the house made if the battle has none (the Fremen)
   */
  constructor ({ catalogue, bullets, house }: PalaceOptions) {
    this.catalogue = catalogue
    this.bullets = bullets
    this.house = house
  }

  static get PALACE () { return 2 }
  // The weapons (the house table's specialWeapon)
  static get MISSILE () { return 1 }
  static get FREMEN () { return 2 }
  static get SABOTEUR () { return 3 }
  // Units, houses and actions it makes
  static get DEATH_HAND () { return 18 }
  static get TROOPERS () { return 3 }
  static get TROOPER () { return 5 }
  static get SABOTEUR_UNIT () { return 6 }
  static get FREMEN_HOUSE () { return 3 }
  static get ATREIDES () { return 1 }
  static get HUNT () { return 11 }
  static get SABOTAGE () { return 9 }
  static get MISSILE_DAMAGE () { return 500 }
  static get MISSILE_SCATTER () { return 160 }
  // A person's time to pick the missile's target, in game ticks (7 seconds)
  static get PICK_TIME () { return 350 }
  // Structures that are not a target (slabs, the wall)
  static get NOT_TARGETS (): number[] { return [0, 1, 14] }
  // DUNE.ENG's Missile approaching
  static get MISSILE_APPROACHING () { return 81 }

  /** The house's weapon (1 missile, 2 Fremen, 3 saboteur). */
  weapon (house: number): number {
    const info: Partial<HouseInfo> = this.catalogue.houses[house] || {}
    return info.specialWeapon || 0
  }

  /** Whether a palace is ready to fire. */
  ready (s: Structure): boolean {
    return s.type === Palace.PALACE && !s.countDown && !s.missileUntil
  }

  tick (battle: Battle): void {
    const now = battle.clock.timer
    for (const s of battle.structures.all()) {
      if (s.type !== Palace.PALACE || s.dying) continue
      if (s.missileUntil && now >= s.missileUntil) this.launch(battle, s, this.anywhere(battle))
      else if (this.ready(s) && battle.houses.computerRules(s.house) && battle.houses.get(s.house)!.aiActive) this.fire(battle, s)
    }
  }

  /** The palace fires its house's weapon. */
  fire (battle: Battle, s: Structure): void {
    if (!this.ready(s)) return
    const info: Partial<HouseInfo> = this.catalogue.houses[s.house] || {}
    const again = info.specialCountDown || 300
    switch (this.weapon(s.house)) {
      case Palace.MISSILE: {
        s.countDown = again
        if (!battle.houses.computerRules(s.house)) {
          s.missileUntil = battle.clock.timer + Palace.PICK_TIME
          return
        }
        const target = battle.structures.all().find((t) => !Palace.NOT_TARGETS.includes(t.type) && !battle.houses.allied(s.house, t.house))
        if (target) this.launch(battle, s, target.tile)
        return
      }
      case Palace.FREMEN: {
        // The Fremen are the Atreides' allies (OpenDUNE's House_AreAllied), else the house that called them
        const fremen = this.house(Palace.FREMEN_HOUSE)
        const friend = battle.houses.get(Palace.ATREIDES) || battle.houses.get(s.house)
        if (fremen && friend) fremen.team = friend.team
        const at = this.anywhere(battle)
        for (let i = 0; i < 5; i++) {
          battle.random.next()
          const [ox, oy] = this.bullets.scatter(battle, 32)
          const near = MapGrid.pack(Math.max(0, Math.min(63, MapGrid.x(at) + (ox >> 8))), Math.max(0, Math.min(63, MapGrid.y(at) + (oy >> 8))))
          const tile = this.free(battle, near)
          if (tile < 0) continue
          const type = (battle.random.next() & 3) === 1 ? Palace.TROOPER : Palace.TROOPERS
          battle.units.create(battle, { type, house: Palace.FREMEN_HOUSE, tile, facing: battle.random.next(), action: Palace.HUNT })
        }
        s.countDown = again
        return
      }
      case Palace.SABOTEUR: {
        const tile = battle.structures.besideOf(battle, s, s.tile)
        if (tile < 0) {
          s.countDown = 1
          return
        }
        battle.units.create(battle, { type: Palace.SABOTEUR_UNIT, house: s.house, tile, facing: battle.random.next(), action: Palace.SABOTAGE })
        s.countDown = again
        return
      }
      default:
    }
  }

  /** The Death Hand launched from the palace at a tile (a little off it): 500 damage; the others warned. */
  launch (battle: Battle, s: Structure, tile: number): void {
    s.missileUntil = 0
    const [cx, cy] = TileMath.centre(tile)
    const [ox, oy] = this.bullets.scatter(battle, Palace.MISSILE_SCATTER)
    const from = TileMath.centre(s.tile)
    this.bullets.fire(battle, { type: Palace.DEATH_HAND, house: s.house, from: { x: from[0], y: from[1] }, to: { x: cx + ox, y: cy + oy }, damage: Palace.MISSILE_DAMAGE })
    for (const h of battle.houses.all()) {
      if (h.player && h.number !== s.house) battle.emit({ name: 'message', data: { text: battle.strings[Palace.MISSILE_APPROACHING] || '', importance: 2 }, to: { player: h.player } })
    }
  }

  /** A random tile of the playable area (OpenDUNE's Map_FindLocationTile for the air). */
  anywhere (battle: Battle): number {
    const l = (battle.view && battle.view.limits) || { x: 0, y: 0, width: 64, height: 64 }
    return MapGrid.pack(l.x + battle.random.next() % l.width, l.y + battle.random.next() % l.height)
  }

  /** The tile nearest one where a unit can stand, with nothing on it, or -1. */
  free (battle: Battle, near: number): number {

    let best = -1
    let bestD = Infinity
    for (let y = MapGrid.y(near) - 3; y <= MapGrid.y(near) + 3; y++) {
      for (let x = MapGrid.x(near) - 3; x <= MapGrid.x(near) + 3; x++) {
        if (!MapGrid.inside(x, y)) continue
        const t = MapGrid.pack(x, y)
        if (!MapGrid.playable(t, battle.view && battle.view.limits)) continue
        if (battle.structures.at(t) || battle.units.at(t) || !battle.unitCanStand(t)) continue
        const d = MapGrid.distance(t, near)
        if (d < bestD) {
          bestD = d
          best = t
        }
      }
    }
    return best
  }
}
