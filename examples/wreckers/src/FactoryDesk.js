// The factory as the desk screen sees it (src/FactoryScreen.js): the droids at its ports as the station has
// them, and a commission asked of the server, which decides. The desk may commission only the models the server
// says this player's officer may.

export class FactoryDesk {
  /**
   * @param {Factory} factory The station's factory
   * @param {function} models `models()`: the models this player may commission, by type
   * @param {Orders} orders
   */
  constructor (factory, models, orders) {
    this.factory = factory
    this.models = models
    this.orders = orders
  }

  /** The station's droids (the desk reads the one at its port). */
  get droids () { return this.factory.droids }

  /** A commission asked: false when the model is not this player's to commission. */
  commission (port, type) {
    if (!this.models()[type]) return false
    this.orders.commission(port, type)
    return true
  }
}
