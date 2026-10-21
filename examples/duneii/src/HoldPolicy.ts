// Whether a window holds the game while it shows: one person's game is held, as the original stops its timer
// (the Options window, its saved games, Game controls, the Mentat's help); a game of several people never, as that
// would stop everyone's.

import type { Battle } from './Battle.ts'

/** The options of a {@link HoldPolicy}. */
export interface HoldPolicyOptions {
  battle: Battle
}

export class HoldPolicy {
  declare battle: Battle

  /**
   * @param options
   * @param options.battle How many people play
   */
  constructor ({ battle }: HoldPolicyOptions) {
    this.battle = battle
  }

  get holds (): boolean {
    return this.battle.people <= 1
  }
}
