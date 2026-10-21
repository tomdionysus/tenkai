// The unit and structure tables' object flags (units.json and structures.json keep them raw, `objectFlags`), by
// OpenDUNE's names: each set on the same types in the Amiga's tables as OpenDUNE's flag of that name. Bit 2 (set on
// the slabs and the wall) has no OpenDUNE name.

import type { ObjectInfo } from './types.ts'

/** An object flag, by OpenDUNE's name. */
export type ObjectFlag = keyof typeof ObjectFlags.BITS

export class ObjectFlags {
  static get BITS () {
    return {
      hasShadow: 0, factory: 1, notOnConcrete: 3, busyStateIsIncoming: 4, blurTile: 5, hasTurret: 6, conquerable: 7,
      canBePickedUp: 8, noMessageOnDeath: 9, tabSelectable: 10, scriptNoSlowdown: 11, targetAir: 12, priority: 13
    }
  }

  /** Whether a unit or structure type's info has a flag. */
  static has (info: ObjectInfo | null | undefined, name: ObjectFlag): boolean {

    return !!info && ((info.objectFlags >> ObjectFlags.BITS[name]) & 1) === 1
  }
}
