import type { KindClass } from './Kind.ts'
import { Boatman } from './lake/Boatman.ts'
import { Flyer } from './lake/Flyer.ts'
import { Blow } from './plains/Blow.ts'
import { Jumper } from './plains/Jumper.ts'
import { Keeper } from './plains/Keeper.ts'
import { Ogre } from './plains/Ogre.ts'
import { OldMan } from './plains/OldMan.ts'
import { Piece } from './plains/Piece.ts'
import { Puff } from './plains/Puff.ts'
import { Scenery } from './plains/Scenery.ts'
import { Swarmer } from './plains/Swarmer.ts'
import { SwarmLeader } from './plains/SwarmLeader.ts'
import { Thrower } from './plains/Thrower.ts'
import { Watcher } from './plains/Watcher.ts'
import { Zelek } from './plains/Zelek.ts'
import { ZelekPuff } from './plains/ZelekPuff.ts'

/**
 * The creature kinds of each place written again as classes, by the kind's name in data/creatures/<place>.json. A
 * kind not here still runs as the original's script (src/Creatures.ts).
 */
export class Kinds {
  /** The plains', their east's and the pit's (one creature table, read two bytes on in the pit, where only Zelek's
   * group is real) */
  static readonly PLAINS: Record<string, KindClass> = {
    ogre: Ogre, blow: Blow, piece: Piece, oldman: OldMan, watcher: Watcher, thrower: Thrower, puff: Puff, jumper: Jumper,
    scenery: Scenery, swarmer: Swarmer, leader: SwarmLeader, keeper: Keeper, zelek: Zelek, 'zelek-puff': ZelekPuff
  }

  static readonly BY_PLACE: Record<string, Record<string, KindClass>> = {
    lake: { flyer: Flyer, boatman: Boatman },
    plains: Kinds.PLAINS,
    'plains-east': Kinds.PLAINS,
    pit: Kinds.PLAINS
  }

  /** A place's kinds. */
  static of (place: string): Map<string, KindClass> {
    return new Map(Object.entries(Kinds.BY_PLACE[place] ?? {}))
  }
}
