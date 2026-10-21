// What the commander screen asks of the game (src/CommanderMenu.js host): the officers, who is played by another
// player, who may be taken over awake, whether the game has ended, a choice, and a new game.

export class CommanderLobby {
  /**
   * @param {object} parts
   * @param {PlayerView} parts.view
   * @param {function} parts.ended `ended()`: the game over, or the server gone
   * @param {function} parts.choose `choose(k)`: officer k chosen
   * @param {function} parts.restart `restart()`: a new game
   */
  constructor ({ view, ended, choose, restart }) {
    this.view = view
    this.ended = ended
    this.choose = choose
    this.restart = restart
  }

  officers () { return this.view.station.officers }
  takenBy (k) { return this.view.takenByOther(k) }
  playable (k) { return this.view.playableAwake(k) }
}
