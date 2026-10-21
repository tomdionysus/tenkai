// Whether the menu or the scanner shows is the player's screen mode on the station (common/ScreenMode.ts): read from
// this page's station, set through the server. The game menu and the scanner are given this (src/GameMenu.ts,
// src/Scanner.ts).

import type { PlayerView } from './PlayerView.ts'
import type { Orders } from './Orders.ts'

export class ScreenModePort {
  declare view: PlayerView
  declare orders: Orders

  /**
   * @param view
   * @param orders
   */
  constructor (view: PlayerView, orders: Orders) {
    this.view = view
    this.orders = orders
  }

  get menu (): boolean { return this.view.seat.screen.menu }
  set menu (v: boolean) { this.orders.mode({ menu: v }) }
  get scanner (): boolean { return this.view.seat.screen.scanner }
  set scanner (v: boolean) { this.orders.mode({ scanner: v }) }
}
