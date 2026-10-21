// A play's actions (tools/checks/plays/*.json: { scenario, actions: [{ day, fund, amount } | { day, build, cell } |
// { day, feed: [air, food, water] }] })
// done in the remake as the player's orders, on the day each is due; OriginalPlayer does them in the original.
import type { K240Game } from '../../server/game/K240Game.ts'
import type { FundName } from '../../common/types.ts'

/** An action of a play: a fund set, a building put up, or the C.P.U.'s rates given again. */
export type PlayAction =
  | { day: number, fund: FundName, amount: number }
  | { day: number, build: string, cell: [number, number] }
  | { day: number, feed: [number, number, number] }

/** The player a play's orders are given for. */
type GamePlayer = Parameters<K240Game['act']>[0]

/** A play: its scenario and its actions. */
export interface Play {
  about?: string
  scenario: number
  actions: PlayAction[]
}

export class PlayActions {
  declare actions: PlayAction[]

  /**
   * @param play The play (null: no actions)
   */
  constructor (play: Play | null) {
    this.actions = play ? play.actions.slice() : []
  }

  /** Those due on a day (days since the game began). */
  due (day: number): PlayAction[] {
    return this.actions.filter((a) => a.day === day)
  }

  /** The day's actions as orders to the remake's game. */
  doIn (game: K240Game, player: GamePlayer, day: number): void {
    const world = game.world
    for (const a of this.due(day)) {
      if ('fund' in a && a.fund) game.act(player, { type: 'fund', fund: a.fund, amount: a.amount })
      if ('build' in a && a.build && world) game.act(player, { type: 'build', slot: world.current, name: a.build, row: a.cell[0], column: a.cell[1] })
      if ('feed' in a && a.feed && world) {
        // A check's patch: the first asteroid's C.P.U. gives its first rates again
        const home = world.belt.slots.find((s) => s && s.home)
        if (home && home.colony) Object.assign(home.colony.cpu, { air: a.feed[0], food: a.feed[1], water: a.feed[2] })
      }
    }
  }
}
