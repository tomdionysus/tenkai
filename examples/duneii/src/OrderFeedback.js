// What the page shows as an order to units goes out: the action's sound (the action table's: Attack's, or the
// others' one), and the unit targeted (any order but Move and Harvest) blinking white, as the original's (its blink
// counter set to 8).

export class OrderFeedback {
  /**
   * @param {object} options
   * @param {GameSounds} options.sounds
   * @param {UnitSprites} options.units The units on the map (the blink)
   * @param {object[]} options.actions The action table
   * @param {Battle} options.battle
   */
  constructor ({ sounds, units, actions, battle }) {
    this.sounds = sounds
    this.units = units
    this.actions = actions
    this.battle = battle
  }

  static get MOVE () { return 1 }
  static get HARVEST () { return 5 }

  sent (o) {
    const action = o.order === 'action' && this.actions[o.action]
    if (!action) return
    if (action.soundId) this.sounds.play(action.soundId)
    if (o.action === OrderFeedback.MOVE || o.action === OrderFeedback.HARVEST) return
    const target = this.battle.unitOn(o.tile)
    if (target) this.units.blink(target.id)
  }
}
