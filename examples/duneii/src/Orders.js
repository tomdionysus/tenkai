// Orders to the server (03j's Orders port): each a plain object ({ order: 'action', units, action, tile }, { order:
// 'pause', why }...) sent as a command for the next tick through the Tenkai GameClient (nothing before the page
// has connected and been welcomed); what the page does to acknowledge one (a sound, a blink) is the feedback's.
// Every panel and window takes this, not a function.

export class Orders {
  /**
   * @param {object} options
   * @param {GameClient} options.client
   * @param {OrderFeedback} options.feedback What the page shows for an order sent (optional)
   */
  constructor ({ client, feedback = null }) {
    this.client = client
    this.feedback = feedback
  }

  send (order) {
    if (!this.client.connected) return
    this.client.command(order)
    if (this.feedback) this.feedback.sent(order)
  }
}
