// Whether a window holds the game while it shows: one person's game is held, as the original stops its timer
// (the Options window, its saved games, Game controls, the Mentat's help); a game of several people never, as that
// would stop everyone's.

export class HoldPolicy {
  /**
   * @param {object} options
   * @param {Battle} options.battle How many people play
   */
  constructor ({ battle }) {
    this.battle = battle
  }

  get holds () {
    return this.battle.people <= 1
  }
}
