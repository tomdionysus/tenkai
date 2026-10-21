// What the checks share: a play as tools/checks/plays keeps it, and the game they drive (the remake, or the scripts
// build, which offers the same).

import type { GameEvent } from '../../../../index.ts'
import type { StartState, VoyageSnapshot, VoyageView } from '../../common/types.ts'
import type { Witness } from '../../server/game/Voyage.ts'
import type { StickInput, StickSource } from '../../server/game/Stick.ts'

/** A run of reads of the stick: how many, x, y and fire (1 held). */
export type PlayInput = [number, number, number, number]

/** A key pressed, let go or tapped as a read begins: the read, how, the key's code (hex) and a tap's frames. */
export type PlayKey = [number, 'down' | 'up' | 'tap', string, number?]

/** One player's input in a play of several. */
export interface PlayerPlay {
  input: PlayInput[]
  keys?: PlayKey[]
}

/**
 * A play: the stick, fire and keys read by read, the checkpoints, and what it changes: the start state's fields, the
 * ship's robots counted as none (`cleared`), how far it runs against the scripts build (`versus`), its players.
 */
export interface Play {
  about?: string
  input: PlayInput[]
  keys?: PlayKey[]
  checkpoints: number[]
  reads?: number
  players?: PlayerPlay[]
  start?: Partial<StartState>
  cleared?: boolean
  versus?: number
}

/** A tick's command as the checks give it: the first player's keys held (plain fields, as a game's commands are). */
export type CheckCommand = {
  player: number
  keys: Set<number>
}

/** An event as a checked game raises it, stamped with the reads made by then and the tick by the checks that do. */
export type CheckedEvent = GameEvent & { reads?: number, tick?: number }

/** A game the checks drive: ticked with the keys, its witness, its snapshot and the first player's view of it. */
export interface CheckedGame {
  tick (commands: CheckCommand[]): CheckedEvent[]
  witness (): Witness
  snapshot (): VoyageSnapshot
  viewOf (player: { number: number }, snapshot: VoyageSnapshot): VoyageView
}

/** A stick the checks give a game: read by read. */
export interface CheckStick extends StickSource {
  read (): StickInput
}
