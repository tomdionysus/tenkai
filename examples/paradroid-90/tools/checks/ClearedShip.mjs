// For plays that reach the ship cleared without destroying every robot: a play with `"cleared": true` has its ship's
// robots counted as none when the ship is begun, in the new game and the scripts build alike. The robots are still
// made and still fight; only the counts say the ship is clear, so the droid is told so on arriving and may leave by
// a transmit pad (a robot destroyed then takes the counts below nought, and the ship is no longer clear).
import { Ship } from '../../remake/game/Ship.js'

export class ClearedShip {
  /**
   * The counting changed for a play that asks it.
   * @param {object} play the play
   * @param {object} scripts the scripts build (see ScriptsBuild), or null for the new game alone
   */
  static async apply (play, scripts = null) {
    if (!play.cleared) return
    ClearedShip.after(Ship.prototype, 'begin', (ship) => ship)
    if (scripts) {
      const { DeckEntry } = await scripts.module('DeckEntry')
      ClearedShip.after(DeckEntry.prototype, 'countRobots', (entry) => entry.ship)
    }
  }

  // A method's work followed by the ship's counts set to nought
  static after (proto, method, shipOf) {
    const work = proto[method]
    proto[method] = function (...args) {
      const out = work.apply(this, args)
      const ship = shipOf(this)
      ship.robots.fill(0)
      ship.robotsLeft = 0
      return out
    }
  }
}
