// What the commander screen asks of the game (src/CommanderMenu.ts host): the officers, who is played by another
// player, who may be taken over awake, whether the game has ended, a choice, and a new game.

import type { PlayerView } from './PlayerView.ts'

/** The parts of a {@link CommanderLobby}. */
export interface CommanderLobbyParts {
  view: PlayerView
  ended: () => boolean
  choose: (k: number) => void
  restart: () => void
}

export class CommanderLobby {
  declare view: PlayerView
  declare ended: () => boolean
  declare choose: (k: number) => void
  declare restart: () => void

  /**
   * @param parts
   * @param parts.view
   * @param parts.ended `ended()`: the game over, or the server gone
   * @param parts.choose `choose(k)`: officer k chosen
   * @param parts.restart `restart()`: a new game
   */
  constructor ({ view, ended, choose, restart }: CommanderLobbyParts) {
    this.view = view
    this.ended = ended
    this.choose = choose
    this.restart = restart
  }

  officers () { return this.view.station.officers }
  takenBy (k: number): number | null { return this.view.takenByOther(k) }
  playable (k: number): boolean { return this.view.playableAwake(k) }
}
