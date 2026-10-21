// The furniture a deck lists, made from its listed type: each type's kind (its group of overlays, its contact box,
// what it reacts to, its look), and the class that gives it its reaction. A look: the way it is drawn, its frame base,
// depth and offset, its idle animation (by name), and the run of overlay pictures its group takes, by kind (else the
// group's own).

import { Fixture } from './Fixture.ts'
import { Door } from './Door.ts'
import { Lift } from './Lift.ts'
import { Console } from './Console.ts'
import { Energiser } from './Energiser.ts'
import { Breakable } from './Breakable.ts'
import { ShotTrap } from './ShotTrap.ts'
import { TouchLight } from './TouchLight.ts'
import { TransmitPad } from './TransmitPad.ts'
import type { FixtureOptions } from './Fixture.ts'
import type { Deck } from './Deck.ts'
import type { Look } from './types.ts'

/**
 * A kind of furniture: its name, its group's kind (code), its contact box, the contact kinds it reacts to, whether it
 * has overlays, the overlays it lays ('all', or their numbers), whether it never packs up or is unseen until touched,
 * the class that gives it its reaction, its look.
 */
export interface FurnitureKind {
  name: string
  code?: number
  box?: number
  watch?: number
  group?: boolean
  lays?: 'all' | number[]
  stays?: boolean
  unseen?: boolean
  make: new (options: FixtureOptions) => Fixture
  look?: Look
}

/** A kind that watches: its group's kind, its box and what it watches for given (doors, lifts, consoles, energisers). */
export type WatchingKind = FurnitureKind & Required<Pick<FurnitureKind, 'box' | 'watch'>>

/** A door's kind: its code names its pictures sliding. */
export type DoorKind = WatchingKind & Required<Pick<FurnitureKind, 'code'>>

const KINDS: Record<number, FurnitureKind> = {
  0: { name: 'door', code: 0x4844, box: 120, watch: 0x1f, group: true, lays: 'all', make: Door, unseen: true, look: { draw: 0x18, frameBase: 0x84, offset: 0x20, depth: 0x20 } },
  2: { name: 'door', code: 0x5644, box: 136, watch: 0x1f, group: true, lays: 'all', make: Door, unseen: true, look: { draw: 4, frameBase: 0x8c, depth: 0x20 } },
  4: { name: 'explosive', code: 0x5348, box: 32, watch: 0x3e0, group: true, lays: 'all', make: Breakable, look: { draw: 4, depth: 0x20, pictures: 'explosive' } },
  6: { name: 'lift', code: 0x5348, box: 24, watch: 0x4000, group: true, lays: 'all', make: Lift, look: { draw: 4, frameBase: 4, depth: 0x20, idle: 'liftIdle', pictures: 'lift' } },
  8: { name: 'energiser', code: 0x5348, box: 32, watch: 0x3ff, group: true, lays: 'all', make: Energiser, look: { draw: 4, frameBase: 8, depth: 0x20, idle: 'energiserIdle', pictures: 'energiser' } },
  10: { name: 'console', box: 72, watch: 0x1f, make: Console, unseen: true, look: { draw: 4, frameBase: 0x12, depth: 8 } },
  12: { name: 'console', box: 80, watch: 0x1f, make: Console, unseen: true, look: { draw: 4, frameBase: 0x19, depth: 8 } },
  14: { name: 'console', box: 88, watch: 0x1f, make: Console, unseen: true, look: { draw: 4, frameBase: 0x20, depth: 8 } },
  16: { name: 'console', box: 96, watch: 0x1f, make: Console, unseen: true, look: { draw: 4, frameBase: 0x27, depth: 8 } },
  20: { name: 'transmitPad', box: 144, watch: 0x4000, stays: true, make: TransmitPad },
  22: { name: 'shotTrap', box: 136, watch: 0x7ff, make: ShotTrap, unseen: true, look: { draw: 4, frameBase: 0x5a, depth: 0x20 } },
  24: { name: 'touchLight', box: 136, watch: 0xfff, make: TouchLight, unseen: true, look: { draw: 0x18, frameBase: 0x119, offset: 0x10, depth: 0x20 } },
  26: { name: 'fragile', code: 0x414e, box: 8, watch: 0x3ff, group: true, lays: 'all', make: Breakable },
  28: { name: 'container', code: 0x4333, box: 104, watch: 0x3e0, group: true, lays: 'all', make: Breakable },
  30: { name: 'container', code: 0x4332, box: 32, watch: 0x3e0, group: true, lays: 'all', make: Breakable },
  32: { name: 'container', code: 0x4337, box: 112, watch: 0x3e0, group: true, lays: 'all', make: Breakable },
  34: { name: 'container', code: 0x4334, box: 112, watch: 0x3e0, group: true, lays: 'all', make: Breakable },
  36: { name: 'breakable', code: 0x4355, box: 8, watch: 0x3e0, group: true, lays: [0, 1], make: Breakable },
  37: { name: 'broken', code: 0x4355, group: true, lays: [2], make: Breakable },
  38: { name: 'pickup', code: 0x4b45, box: 8, watch: 0x1f, group: true, lays: 'all', make: Breakable }
}

export class FurnitureMaker {
  /** A listed piece: { type, entry, x, y, deck }, or null when its type makes nothing. */
  make ({ type, entry, x, y, deck }: { type: number, entry: number, x: number, y: number, deck: Deck }): Fixture | null {
    const kind = KINDS[type]
    if (!kind) return null
    const Make = kind.make || Fixture
    return new Make({ kind, entry, x, y, deck })
  }
}
