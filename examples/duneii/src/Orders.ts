// Orders to the server (03j's Orders port): each a plain object ({ order: 'action', units, action, tile }, { order:
// 'pause', why }...) sent as a command for the next tick through the Tenkai GameClient (nothing before the page
// has connected and been welcomed); what the page does to acknowledge one (a sound, a blink) is the feedback's.
// Every panel and window takes this, not a function.

import type { DuneGameClient } from './Battle.ts'
import type { OrderFeedback } from './OrderFeedback.ts'
import type { Order } from '../common/types.ts'

/** The options of {@link Orders}. */
export interface OrdersOptions {
  client: DuneGameClient
  feedback?: OrderFeedback | null
}

export class Orders {
  declare client: DuneGameClient
  declare feedback: OrderFeedback | null

  /**
   * @param options
   * @param options.client
   * @param options.feedback What the page shows for an order sent (optional)
   */
  constructor ({ client, feedback = null }: OrdersOptions) {
    this.client = client
    this.feedback = feedback
  }

  send (order: Order): void {
    if (!this.client.connected) return
    this.client.command(order)
    if (this.feedback) this.feedback.sent(order)
  }
}
