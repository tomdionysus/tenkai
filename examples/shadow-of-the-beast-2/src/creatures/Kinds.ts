import type { KindClass } from './Kind.ts'
import { Boatman } from './lake/Boatman.ts'
import { Flyer } from './lake/Flyer.ts'

/**
 * The creature kinds of each place written again as classes, by the kind's name in data/creatures/<place>.json. A
 * kind not here still runs as the original's script (src/Creatures.ts).
 */
export class Kinds {
  static readonly BY_PLACE: Record<string, Record<string, KindClass>> = {
    lake: { flyer: Flyer, boatman: Boatman }
  }

  /** A place's kinds. */
  static of (place: string): Map<string, KindClass> {
    return new Map(Object.entries(Kinds.BY_PLACE[place] ?? {}))
  }
}
