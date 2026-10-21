// The page's link to the game's server: the game runs only in Node (remake/server.mjs), and the page is a client of
// it over a WebSocket (found by Tenkai's ServerFinder, or chosen on its config screen, ServerConfig). The page
// knows nothing else of the server: it sends what the player holds and does, and draws what it is sent. The link
// is made before the server is found (its Tenkai GameClient has no state and sends nothing until then), so the
// parts that send through it are built first; `connect` gives it the socket.

import { GameClient } from '../../../../index.js'

export class ServerLink {
  /**
   * @param {object} options
   * @param {number} options.tickTime Seconds a tick
   * @param {function} options.now The time in milliseconds (the page's clock)
   * @param {function} options.onWelcome `(client)` once welcomed
   * @param {function} options.onTick `(client, events)` after each tick and each action
   * @param {function} options.onClose The server gone
   */
  constructor ({ tickTime, now, onWelcome, onTick, onClose }) {
    this.address = null
    this.frozen = null
    this.net = new GameClient({ name: 'player', tickTime, now, onWelcome, onTick, onClose })
  }

  /** The server found: its open socket and address (ws://host:port/game). */
  connect (socket, address) {
    this.address = address
    this.net.connect(socket)
  }

  /** How far into the next tick the game is, 0 to 1 (to draw between ticks), by the time since the last arrived. */
  fraction () {
    return this.net.fraction()
  }

  /** One tick now (the promotion letter's silent ticks). */
  tickOnce () {
    this.net.act({ tickOnce: true })
  }

  /** Holds the game, or lets it go (sent only when it changes). */
  freeze (frozen) {
    if (frozen === this.frozen || !this.net.player) return
    this.frozen = frozen
    this.net.act({ freeze: frozen })
  }
}
