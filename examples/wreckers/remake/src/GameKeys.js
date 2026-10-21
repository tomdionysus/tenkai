// The client's keys turned into the player's command for a logic tick (Stick): the directions held and fire.

export class GameKeys {
  /** @param {Input} input Tenkai's input, with the actions up, down, left, right and fire */
  constructor (input) {
    this.input = input
  }

  /** The command for this tick: what is held now. */
  read () {
    const i = this.input
    return { up: i.down('up'), down: i.down('down'), left: i.down('left'), right: i.down('right'), fire: i.down('fire') }
  }
}
