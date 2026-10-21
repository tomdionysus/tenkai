// The page's side of the game on the server: the state it was last sent (the player's view: the phase, the
// corporation, the belt, the asteroid watched) and the orders sent back, each an action the server does at once.

export class Session {
  /**
   * @param {object} options
   * @param {GameClient} options.client Tenkai's client of the server
   */
  constructor ({ client }) {
    this.client = client
  }

  get state () {
    return this.client.state
  }

  get connected () {
    return !!this.client.state
  }

  /** An order to the server: { type, ... }. */
  act (action) {
    this.client.act(action)
  }

  /** The asteroid watched, in full, or null. */
  get watching () {
    return this.state ? this.state.watching : null
  }

  /** Whether several play (time is then never held for a window). */
  get several () {
    return this.state ? this.state.players > 1 : false
  }

  get corporation () {
    return this.state ? this.state.corporation : null
  }

  /** A known asteroid of the belt by its slot. */
  asteroid (slot) {
    return this.state && this.state.asteroids ? this.state.asteroids.find((a) => a.slot === slot) || null : null
  }
}
