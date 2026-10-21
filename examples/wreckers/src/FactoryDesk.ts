// The factory as the desk screen sees it (src/FactoryScreen.ts): the droids at its ports as the station has
// them, and a commission asked of the server, which decides. The desk may commission only the models the server
// says this player's officer may.

import type { Factory } from '../common/Factory.ts'
import type { Orders } from './Orders.ts'

export class FactoryDesk {
  declare factory: Factory
  declare models: () => ArrayLike<unknown>
  declare orders: Orders

  /**
   * @param factory The station's factory
   * @param models `models()`: the models this player may commission, by type
   * @param orders
   */
  constructor (factory: Factory, models: () => ArrayLike<unknown>, orders: Orders) {
    this.factory = factory
    this.models = models
    this.orders = orders
  }

  /** The station's droids (the desk reads the one at its port). */
  get droids () { return this.factory.droids }

  /** A commission asked: false when the model is not this player's to commission. */
  commission (port: number, type: number): boolean {
    if (!this.models()[type]) return false
    this.orders.commission(port, type)
    return true
  }
}
