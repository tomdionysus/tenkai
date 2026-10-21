// A corporation in the belt (Tetracorp's man there; one a seat, a player's): the money, the four funds the money is
// shared into (construction, vehicles, intelligence, missiles), the blueprints owned and those ordered from Sci-Tek
// for its next Imperial transporter, the function keys' buildings, the messages waiting for its player to read, its
// first asteroid and that asteroid's free gravity field, and whether it is still in the belt.

export class Corporation {
  /**
   * @param {object} options
   * @param {number} options.money
   * @param {string[]} options.blueprints Owned at the start
   * @param {string[]} options.quickKeys The buildings on F1-F10
   * @param {number} options.seat Its seat in the belt (1 the first player's)
   */
  constructor ({ money = 0, blueprints = [], quickKeys = [], seat = 1 } = {}) {
    this.seat = seat
    this.money = money
    this.funds = { CONSTRUCTION: 0, VEHICLES: 0, INTELLIGENCE: 0, MISSILES: 0 }
    this.blueprints = new Set(blueprints)
    this.ordered = new Set()
    this.quickKeys = quickKeys.slice()
    /** Days before the colonies' low-population warning may come again. */
    this.lowPopulationWarning = 0
    /** Messages for the player, oldest first: { text, asteroid, amount, speech, ... }. */
    this.messages = []
    this.nextMessage = 1
    /** The latest status-line notices (the client shows and sounds the new ones). */
    this.notices = []
    /** Its first asteroid (a slot), and the days its free gravity field has left there. */
    this.home = null
    this.nullifierDays = 0
    /** The Imperial transporter that comes to its colonies (the market's record of it). */
    this.transporter = null
    /** Its player has still to read the briefing (no orders until then). */
    this.briefing = false
    /** Out of the belt ('lost': no colony left), and the half days until that is shown: { result, halfDays }. */
    this.out = null
    this.ending = null
  }

  owns (blueprint) {
    return this.blueprints.has(blueprint)
  }

  /**
   * A message for the player, numbered: a window to read (the game waits), or with `quiet` a line for the status
   * bar and a sound, which does not hold anything (its amount paid at once).
   */
  tell (message) {
    const m = Object.assign({}, message, { id: this.nextMessage++ })
    if (m.quiet) {
      if (m.amount && m.pays) this.money += m.amount
      this.notices.push(m)
      if (this.notices.length > 16) this.notices.shift()
      return
    }
    this.messages.push(m)
  }

  /** The player has read a message: it goes, its amount (a bonus, a payment) into the money. */
  read (id) {
    const i = this.messages.findIndex((m) => m.id === id)
    if (i < 0) return null
    const [m] = this.messages.splice(i, 1)
    if (m.amount && m.pays) this.money += m.amount
    return m
  }

  /** Pays from a fund if it holds enough: whether it did. */
  pay (fund, amount) {
    const has = fund === 'MONEY' ? this.money : this.funds[fund]
    if (has < amount) return false
    if (fund === 'MONEY') this.money -= amount
    else this.funds[fund] -= amount
    return true
  }

  /**
   * A fund set to a new amount, the change moved from or to the money (a fund raised by more than the money holds
   * gets what there is).
   */
  setFund (fund, amount) {
    if (!(fund in this.funds) || !Number.isFinite(amount) || amount < 0) return
    const change = amount - this.funds[fund]
    if (change > 0) {
      const moved = Math.min(change, this.money)
      this.money -= moved
      this.funds[fund] += moved
    } else {
      this.money -= change
      this.funds[fund] = amount
    }
  }

  save () {
    return Object.assign({}, this, { blueprints: [...this.blueprints], ordered: [...this.ordered] })
  }

  static load (saved) {
    const c = new Corporation()
    Object.assign(c, saved, { blueprints: new Set(saved.blueprints), ordered: new Set(saved.ordered) })
    return c
  }
}
