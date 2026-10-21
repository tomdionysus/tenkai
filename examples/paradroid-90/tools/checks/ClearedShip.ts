// For plays that reach the ship cleared without destroying every robot: a play with `"cleared": true` has its ship's
// robots counted as none when the ship is begun, in the game and the scripts build alike. The robots are still
// made and still fight; only the counts say the ship is clear, so the droid is told so on arriving and may leave by
// a transmit pad (a robot destroyed then takes the counts below nought, and the ship is no longer clear).
import { Ship } from '../../server/game/Ship.ts'
import type { Play } from './types.ts'
import type { ScriptsBuildModules } from './ScriptsBuild.ts'

/** What has a ship's counts: its robots by deck and left aboard. */
interface Counted {
  robots: number[]
  robotsLeft: number
}

export class ClearedShip {
  /**
   * The counting changed for a play that asks it.
   * @param play the play
   * @param scripts the scripts build (see ScriptsBuild), or null for the game alone
   */
  static async apply (play: Pick<Play, 'cleared'>, scripts: ScriptsBuildModules | null = null): Promise<void> {
    if (!play.cleared) return
    ClearedShip.after(Ship.prototype, 'begin', (ship) => ship)
    if (scripts) {
      // The scripts build's deck entry, which counts a ship's robots into its ship
      const DeckEntry = (await scripts.module('DeckEntry')).DeckEntry as { prototype: { countRobots (): void, ship: Counted } }
      ClearedShip.after(DeckEntry.prototype, 'countRobots', (entry) => entry.ship)
    }
  }

  // A method's work followed by the ship's counts set to nought
  static after<T> (proto: T, method: keyof T, shipOf: (self: T) => Counted): void {
    // The method replaced by one that does its work and then sets the counts, taking and giving what it did
    const methods = proto as Record<keyof T, (this: T, ...args: unknown[]) => unknown>
    const work = methods[method]
    methods[method] = function (this: T, ...args: unknown[]) {
      const out = work.apply(this, args)
      const ship = shipOf(this)
      ship.robots.fill(0)
      ship.robotsLeft = 0
      return out
    }
  }
}
