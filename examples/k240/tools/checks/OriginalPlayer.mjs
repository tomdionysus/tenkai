// A play's actions done in the original through its own screens (notes/screens.md): a fund set in the colony analysis
// (right-button menu, reports, colony analysis, a click on the fund's row at the hundred-thousands bar, EXIT), a
// building put up by its quick slot's key and a click on its cell (the screen point of a cell in the first view:
// x = 16 column + 8, half a cell more on odd rows, y = 4 (row + 12) + 2); and a check's patch, the C.P.U.'s rates
// renewed. The remake takes the same actions (PlayActions).
export class OriginalPlayer {
  /**
   * @param {OriginalRun} run
   * @param {string[]} quickKeys The building in each quick slot at the start (rules.json quickKeys)
   */
  constructor (run, quickKeys) {
    this.run = run
    this.quickKeys = quickKeys
  }

  static get FUND_ROWS () { return { CONSTRUCTION: 82, VEHICLES: 92, INTELLIGENCE: 102, MISSILES: 112 } }

  async act (action) {
    if (action.fund) await this.fund(action.fund, action.amount)
    if (action.build) await this.build(action.build, action.cell)
    if (action.feed) await this.feed(action.feed)
  }

  /**
   * A check's patch, not a player's act: the first asteroid's C.P.U. made to give its first rates of air, food and
   * water again ([air, food, water]), so an idle colony lives on and the aliens can be watched longer.
   */
  async feed ([air, food, water]) {
    const home = (await this.run.peek(0xc36818, 4)).readUInt32BE(0)
    const words = Buffer.alloc(6)
    words.writeUInt16BE(air, 0)
    words.writeUInt16BE(food, 2)
    words.writeUInt16BE(water, 4)
    await this.run.game.poke(home + 0x2d2, words)
  }

  async menu (x, y) {
    await this.run.to(x, y)
    await this.run.send('run 2')
    await this.run.send('button right 1')
    await this.run.send('run 30')
    await this.run.send('button right 0')
    await this.run.send('run 15')
  }

  /** A fund set to a whole number of hundred thousands (the money moved from MONEY). */
  async fund (name, amount) {
    const hundreds = Math.round(amount / 100000)
    await this.menu(160, 100)
    await this.run.click(152, 111)
    await this.run.click(153, 111, 30)
    await this.run.click(188 + 4 * hundreds, OriginalPlayer.FUND_ROWS[name], 20)
    await this.run.click(200, 180, 30)
  }

  /** A building of a quick slot's kind put up on a cell of the asteroid in view. */
  async build (name, [row, column]) {
    const slot = this.quickKeys.indexOf(name)
    if (slot < 0) throw new Error(name + ' is in no quick slot')
    // The main loop looks at the key's level once a pass: held long enough for it to see
    const code = slot === 0 ? '0a' : '0' + slot
    await this.run.send(`keydown ${code}`)
    await this.run.send('run 10')
    await this.run.send(`keyup ${code}`)
    await this.run.send('run 10')
    await this.run.click(16 * column + 8 + (row & 1 ? 8 : 0), 4 * (row + 12) + 2, 10)
  }
}
