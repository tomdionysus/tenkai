// Which hints the page shows of its own accord: a structure of the player's selected shows its hint (MESSAGE.ENG,
// the structure table's hintStringId) the first time in a game, as the original does; the server is told, and lists
// it with the house's hints shown, so a page joining later shows it no more. The hints the server sends itself (a
// unit built, a structure placed) are not this policy's: they go straight to the hint box.

import type { Battle } from './Battle.ts'
import type { HintBox } from './HintBox.ts'
import type { Orders } from './Orders.ts'
import type { StructureInfo, StructureSnapshot } from '../common/types.ts'

/** The options of a {@link HintPolicy}. */
export interface HintPolicyOptions {
  hint: HintBox
  orders: Orders
  battle: Battle
  structures: StructureInfo[]
  messages: string[]
}

export class HintPolicy {
  declare hint: HintBox
  declare orders: Orders
  declare battle: Battle
  declare structures: StructureInfo[]
  declare messages: string[]
  /** Hints the page showed itself, until the server's state lists them */
  declare hinted: Set<number>

  /**
   * @param options
   * @param options.hint Where hints show
   * @param options.orders The server told
   * @param options.battle The hints the server has as shown
   * @param options.structures The structure table
   * @param options.messages MESSAGE.ENG
   */
  constructor ({ hint, orders, battle, structures, messages }: HintPolicyOptions) {
    this.hint = hint
    this.orders = orders
    this.battle = battle
    this.structures = structures
    this.messages = messages
    /** Hints the page showed itself, until the server's state lists them */
    this.hinted = new Set()
  }

  // The hint numbers that are structures' (the rest are the server's)
  static get LAST () { return 64 }

  /** A new battle: nothing shown yet. */
  clear (): void {
    this.hinted.clear()
  }

  /**
   * A structure of the player's selected: its hint, the first time; returns whether it showed (`closed` is then
   * called when it is clicked away).
   */
  selected (s: StructureSnapshot, closed: (() => void) | null = null): boolean {
    const info = this.structures[s.type]
    const message = info ? info.hintStringId : 0
    if (!message || message >= HintPolicy.LAST || this.hinted.has(message) || this.battle.hintShown(message)) return false
    this.hinted.add(message)
    this.hint.show(this.messages[message] || '', info.spriteId, closed)
    this.orders.send({ order: 'hinted', message })
    return true
  }
}
