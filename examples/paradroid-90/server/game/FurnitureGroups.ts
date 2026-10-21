// The deck's furniture groups: a door's, a lift's or a container's set of overlays (the pieces of picture laid on the
// map's cells that make its look and, when solid, its walls), each overlay's place given across and down from the
// piece that owns the group. A piece claims the first free group of its kind when it is made, and gives it back
// when it packs up. The groups and their overlays' flags and pictures (by number, none null) are the start state's;
// some pieces give their group pictures of their own (their kind's run of the overlay pictures).

import type { Placed } from '../../common/Placed.ts'
import type { Table } from '../../common/Table.ts'
import type { FurnitureState, OverlayEntry } from '../../common/types.ts'
import type { Fixture } from './Fixture.ts'

/** One of a group's overlays: its place from the group's owner, how it stops things, its picture, where it is laid. */
export interface Overlay {
  readonly across: number
  readonly down: number
  solid: boolean
  flying: boolean
  onTop: boolean
  look: number
  picture: number | null
  cell: number
  laid: boolean
  hidden: boolean
  readonly flags: number
}

/** A furniture group: its number, its kind, its overlays, the piece that has claimed it. */
export interface FurnitureGroup {
  index: number
  kind: number
  overlays: Overlay[]
  owner: Fixture | null
}

/** The options of {@link FurnitureGroups}. */
export interface FurnitureGroupsOptions {
  furniture: FurnitureState
  overlays: Record<string, Partial<OverlayEntry>>
  places: Placed<Table>
  runs: Record<string, number[]>
}

const OVERLAY_SIZE = 16 // the overlays' numbering, as the start state keeps them
// An overlay's flags: stops flying things, solid, kept on top of the others on its cell; and how its picture is
// drawn over the cell (masked, shading what is under it), which the clients read
const STOPS_FLYING = 0x02
const SOLID = 0x04
const ON_TOP = 0x08
const LOOK = 0xcf
const LAID = 0x10
const HIDDEN = 0x20

export class FurnitureGroups {
  declare runs: Record<string, number[]>
  declare groups: FurnitureGroup[]
  declare free: FurnitureGroup[]
  declare claimed: FurnitureGroup[]

  /**
   * @param options
   * @param options.furniture the start state's furniture: { groups, free, claimed }
   * @param options.overlays the start state's overlay table, by number: { flags, ... }
   * @param options.places each group's places, by their table's place: a table of signed 8-bit numbers
   * @param options.runs the runs of overlay pictures the kinds with their own take, by kind (numbers)
   */
  constructor ({ furniture, overlays, places, runs }: FurnitureGroupsOptions) {
    this.runs = runs
    this.groups = furniture.groups.map((g, index): FurnitureGroup => {
      const table = places.of(g.places)
      const list: Overlay[] = []
      for (let i = 0; i <= g.count; i++) {
        const { flags = 0, picture = null } = overlays[g.first + i * OVERLAY_SIZE] || {}
        // Its place across and down from the group's owner, read when it is laid (some groups list more than they lay)
        list.push({
          get across () { return table.entry(i * 2) },
          get down () { return table.entry(i * 2 + 1) },
          solid: (flags & SOLID) !== 0,
          flying: (flags & STOPS_FLYING) !== 0,
          onTop: (flags & ON_TOP) !== 0,
          look: flags & LOOK,
          picture,
          cell: -1,
          laid: false,
          hidden: false,
          /** Its flags as the clients read them: its look, laid, hidden. */
          get flags (): number { return this.look | (this.laid ? LAID : 0) | (this.hidden ? HIDDEN : 0) }
        })
      }
      return { index, kind: g.kind, overlays: list, owner: null }
    })
    this.free = furniture.free.map((i) => this.groups[i])
    this.claimed = furniture.claimed.map((i) => this.groups[i])
  }

  /** The first free group of a kind, claimed by a piece; null when there is none. Its overlays start unlaid. */
  claim (kind: number | undefined, owner: Fixture): FurnitureGroup | null {
    const n = this.free.findIndex((g) => g.kind === kind)
    if (n < 0) return null
    const [group] = this.free.splice(n, 1)
    this.claimed.unshift(group)
    group.owner = owner
    for (const o of group.overlays) {
      o.laid = false
      o.cell = -1
    }
    return group
  }

  /** A group's own pictures: its kind's run of the overlay pictures, from the run's first. */
  picture (group: FurnitureGroup, kind: string): void {
    const run = this.runs[kind]
    if (!run) throw new Error('no run of overlay pictures for ' + kind)
    group.overlays.forEach((o, i) => {
      if (run[i] === undefined) throw new Error(`no overlay picture ${i} in the run for ${kind}`)
      o.picture = run[i]
    })
  }

  /** A group given back. */
  release (group: FurnitureGroup): void {
    const n = this.claimed.indexOf(group)
    if (n >= 0) this.claimed.splice(n, 1)
    this.free.unshift(group)
    group.owner = null
  }

  /** Every claimed group given back, the latest first (a deck left). */
  releaseAll (): void {
    while (this.claimed.length) this.release(this.claimed[0])
  }
}
