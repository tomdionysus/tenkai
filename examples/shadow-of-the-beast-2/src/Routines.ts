import type { Routine } from './Creatures.ts'
import { KaramoonRoutines } from './KaramoonRoutines.ts'

/**
 * The 68000 routines each place's creature scripts call, written again (notes/creatures.md), by place and by the
 * routine's address in the original. A routine not here does nothing.
 */
export class Routines {
  static readonly BY_PLACE: Record<string, Record<number, Routine>> = {
    karamoon: KaramoonRoutines.ROUTINES
  }

  /** A place's routines. */
  static of (place: string): Map<number, Routine> {
    return new Map(Object.entries(Routines.BY_PLACE[place] ?? {}).map(([a, r]) => [Number(a), r]))
  }
}
