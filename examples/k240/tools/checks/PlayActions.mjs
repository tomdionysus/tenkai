// A play's actions (tools/checks/plays/*.json: { scenario, actions: [{ day, fund, amount } | { day, build, cell } |
// { day, feed: [air, food, water] }] })
// done in the remake as the player's orders, on the day each is due; OriginalPlayer does them in the original.
export class PlayActions {
  /**
   * @param {object} play The play (null: no actions)
   */
  constructor (play) {
    this.actions = play ? play.actions.slice() : []
  }

  /** Those due on a day (days since the game began). */
  due (day) {
    return this.actions.filter((a) => a.day === day)
  }

  /** The day's actions as orders to the remake's game. */
  doIn (game, player, day) {
    const world = game.world
    for (const a of this.due(day)) {
      if (a.fund) game.act(player, { type: 'fund', fund: a.fund, amount: a.amount })
      if (a.build) game.act(player, { type: 'build', slot: world.current, name: a.build, row: a.cell[0], column: a.cell[1] })
      if (a.feed) {
        // A check's patch: the first asteroid's C.P.U. gives its first rates again
        const home = world.belt.slots.find((s) => s && s.home)
        if (home && home.colony) Object.assign(home.colony.cpu, { air: a.feed[0], food: a.feed[1], water: a.feed[2] })
      }
    }
  }
}
