// The page's link to the game's server: the game runs only in Node (server/index.ts), and the page is a client of
// it over a WebSocket (found and joined by the assembly, src/ClientAssembly.ts). The page knows nothing else of the
// server: it sends what the player holds and does, and draws what it is sent. The link is made before the server
// is found (its Tenkai GameClient has no state and sends nothing until then), so the parts that send through it
// are built first.

import { GameClient } from '../../../index.ts'
import type { Fields, GameEvent } from '../../../index.ts'
import type { SectorAction, SectorView, StickInput } from '../common/types.ts'

/** The page's Tenkai GameClient: sent the sector's view, it sends what the player holds and the actions. */
export type WreckersClient = GameClient<SectorView, Fields, Partial<StickInput>, SectorAction>

/** The options of a {@link ServerLink}. */
export interface ServerLinkOptions {
  tickTime: number
  now: () => number
  onWelcome: (client: WreckersClient) => void
  onTick: (client: WreckersClient, events: GameEvent[]) => void
}

export class ServerLink {
  /** The server's address (ws://host:port/game) once found */
  declare address: string | null
  declare frozen: boolean | null
  declare net: WreckersClient

  /**
   * @param options
   * @param options.tickTime Seconds a tick
   * @param options.now The time in milliseconds (the page's clock)
   * @param options.onWelcome `(client)` once welcomed
   * @param options.onTick `(client, events)` after each tick and each action
   */
  constructor ({ tickTime, now, onWelcome, onTick }: ServerLinkOptions) {
    /** The server's address (ws://host:port/game) once found */
    this.address = null
    this.frozen = null
    this.net = new GameClient<SectorView, Fields, Partial<StickInput>, SectorAction>({ name: 'player', tickTime, now, onWelcome, onTick })
  }

  /** How far into the next tick the game is, 0 to 1 (to draw between ticks), by the time since the last arrived. */
  fraction (): number {
    return this.net.fraction()
  }

  /** One tick now (the promotion letter's silent ticks). */
  tickOnce (): void {
    this.net.act({ tickOnce: true })
  }

  /** Holds the game, or lets it go (sent only when it changes). */
  freeze (frozen: boolean): void {
    if (frozen === this.frozen || !this.net.player) return
    this.frozen = frozen
    this.net.act({ freeze: frozen })
  }
}
