// Whether the menu or the scanner shows is the player's screen mode on the station (src/ScreenMode.js): read from
// this page's station, set through the server. The game menu and the scanner are given this (src/GameMenu.js,
// src/Scanner.js).

export class ScreenModePort {
  /**
   * @param {PlayerView} view
   * @param {Orders} orders
   */
  constructor (view, orders) {
    this.view = view
    this.orders = orders
  }

  get menu () { return this.view.seat.screen.menu }
  set menu (v) { this.orders.mode({ menu: v }) }
  get scanner () { return this.view.seat.screen.scanner }
  set scanner (v) { this.orders.mode({ scanner: v }) }
}
