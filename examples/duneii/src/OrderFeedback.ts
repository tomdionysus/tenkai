// What the page shows as an order to units goes out: the action's sound (the action table's: Attack's, or the
// others' one), and the unit targeted (any order but Move and Harvest) blinking white, as the original's (its blink
// counter set to 8).

import type { Battle } from './Battle.ts'
import type { GameSounds } from './GameSounds.ts'
import type { UnitSprites } from './UnitSprites.ts'
import type { ActionInfo, Order } from '../common/types.ts'

/** The options of an {@link OrderFeedback}. */
export interface OrderFeedbackOptions {
  sounds: GameSounds
  units: UnitSprites
  actions: ActionInfo[]
  battle: Battle
}

export class OrderFeedback {
  declare sounds: GameSounds
  declare units: UnitSprites
  declare actions: ActionInfo[]
  declare battle: Battle

  /**
   * @param options
   * @param options.sounds
   * @param options.units The units on the map (the blink)
   * @param options.actions The action table
   * @param options.battle
   */
  constructor ({ sounds, units, actions, battle }: OrderFeedbackOptions) {
    this.sounds = sounds
    this.units = units
    this.actions = actions
    this.battle = battle
  }

  static get MOVE () { return 1 }
  static get HARVEST () { return 5 }

  sent (o: Order): void {
    if (o.order !== 'action') return
    const action = this.actions[o.action]
    if (!action) return
    if (action.soundId) this.sounds.play(action.soundId)
    if (o.action === OrderFeedback.MOVE || o.action === OrderFeedback.HARVEST) return
    const target = this.battle.unitOn(o.tile)
    if (target) this.units.blink(target.id)
  }
}
