// The HUD over the world, as the arcade's: the magic pots along the top, the player's panel along the bottom
// (name, life bars, lives and score), the magic's flash, Alex's words, the round banner, GO and ROUND CLEAR.

export class StageHud {
  /**
   * @param {object} parts
   * @param {Fonts} parts.fonts
   * @param {HTMLImageElement} parts.pots The items sheet (the pot is its first cell)
   * @param {object} parts.potsMeta The items atlas: `anchorX`, `cellHeight`
   * @param {{width: number, height: number}} parts.view The screen's size
   */
  constructor ({ fonts, pots, potsMeta, view }) {
    this.fonts = fonts
    this.pots = pots
    this.potsMeta = potsMeta
    this.view = view
  }

  /**
   * @param {object} view What shows: `player` (pots, bars, maxBars, lives, score), `name` (on the panel), `flash` (steps left),
   *   `alexWords` (the intro's lines show), `banner` (steps left of the round banner), `round`, `stageName`,
   *   `go` (GO shows), `clear` (ROUND CLEAR shows)
   */
  draw (context, view) {
    const f = this.fonts
    const p = view.player
    const SCREEN_W = this.view.width
    const SCREEN_H = this.view.height
    if (view.flash > 0 && Math.floor(view.flash / 3) % 2 === 0) {
      context.fillStyle = 'rgba(255, 240, 200, 0.35)'
      context.fillRect(0, 0, SCREEN_W, SCREEN_H)
    }
    // Magic pots along the top, as in the arcade
    const meta = this.potsMeta
    f.draw(context, 'MAGIC', 8, 6, 'orange')
    for (let i = 0; i < p.pots; i++) {
      context.drawImage(this.pots, meta.anchorX - 7, 4, 14, meta.cellHeight - 4, 50 + i * 12, 0, 14, meta.cellHeight - 4)
    }
    // Player panel along the bottom: name, life bars after it, lives and score
    const bars = 6 + f.blue.measure(view.name).width + 4
    const lives = bars + p.maxBars * 14 + 4
    context.fillStyle = 'rgba(0, 0, 40, 0.75)'
    context.fillRect(0, SCREEN_H - 20, Math.max(140, lives + 24), 20)
    f.draw(context, view.name, 6, SCREEN_H - 17, 'orange')
    for (let b = 0; b < p.maxBars; b++) {
      context.fillStyle = b < p.bars ? '#2a62ff' : '#202040'
      context.fillRect(bars + b * 14, SCREEN_H - 17, 12, 8)
      context.fillStyle = b < p.bars ? '#9cc4ff' : '#202040'
      context.fillRect(bars + b * 14, SCREEN_H - 17, 12, 2)
    }
    f.draw(context, 'x' + Math.max(0, p.lives), lives, SCREEN_H - 17, 'blue')
    f.draw(context, String(p.score).padStart(7, '0'), 26, SCREEN_H - 8, 'blue')
    if (view.alexWords) {
      context.fillStyle = 'rgba(0, 0, 0, 0.6)'
      context.fillRect(0, 150, SCREEN_W, 30)
      f.draw(context, 'ALEX: DEATH ADDER HAS TAKEN', 160, 154, 'blue', 'center')
      f.draw(context, 'THE KING... AVENGE ME...', 160, 166, 'blue', 'center')
    }
    if (view.banner > 0) {
      f.draw(context, 'ROUND ' + view.round, 160, 70, 'bigOrange', 'center')
      f.draw(context, view.stageName, 160, 92, 'orange', 'center')
    }
    if (view.go) f.draw(context, 'GO >', 300, 70, 'bigOrange', 'right')
    if (view.clear) f.draw(context, 'ROUND CLEAR', 160, 80, 'bigOrange', 'center')
  }
}
