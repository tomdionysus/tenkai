// The page's side of the game on the server: the state it was last sent (the player's view: the phase, the
// corporation, the belt, the asteroid watched) and the orders sent back, each an action the server does at once.

import type { GameClient } from '../../../index.ts'
import type { AsteroidSummary, AsteroidView, K240View, Order } from '../common/types.ts'

/** Tenkai's client of the K240 server: the player's view as its state, the orders as its actions. */
export type K240GameClient = GameClient<K240View, object, object, Order>

/** The options of a {@link Session}. */
export interface SessionOptions {
  client: K240GameClient
}

export class Session {
  declare client: K240GameClient

  /**
   * @param options
   * @param options.client Tenkai's client of the server
   */
  constructor ({ client }: SessionOptions) {
    this.client = client
  }

  get state (): K240View | null {
    return this.client.state
  }

  get connected (): boolean {
    return !!this.client.state
  }

  /** An order to the server: { type, ... }. */
  act (action: Order): void {
    this.client.act(action)
  }

  /** The asteroid watched, in full, or null. */
  get watching (): AsteroidView | null | undefined {
    return this.state ? this.state.watching : null
  }

  /** Whether several play (time is then never held for a window). */
  get several (): boolean {
    return this.state ? this.state.players > 1 : false
  }

  get corporation (): K240View['corporation'] | null {
    return this.state ? this.state.corporation : null
  }

  /** A known asteroid of the belt by its slot. */
  asteroid (slot: number | null | undefined): AsteroidSummary | null {
    return this.state && this.state.asteroids ? this.state.asteroids.find((a) => a.slot === slot) || null : null
  }
}
