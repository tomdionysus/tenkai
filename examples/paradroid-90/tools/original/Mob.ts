import { MobLayout } from './MobLayout.ts'
import { MobPart } from './MobPart.ts'
import type { MobLayout as Layout } from './MobLayout.ts'
import type { MobPartName } from './MobPart.ts'
import type { MobLink } from './MobLink.ts'
import type { FurnitureGroup } from './FurnitureGroup.ts'

/** The record's fields, as names.json names them (the layout's names). */
type NamedField = keyof (typeof import('../../data/names.json', { with: { type: 'json' } }))['fields']

/** A mob's references: what it is linked to. */
export type MobRefName = 'next' | 'bandNext' | 'parent' | 'linked'

/** What a reference holds: a mob, a list's head, a furniture group, any other place the original named, or none. */
export type MobReference = Mob | MobLink | FurnitureGroup | number | null

/** A mob's number fields: the record's named fields (but its references and the record's size) and its handlers. */
export type MobNumber = Exclude<NamedField, MobRefName | 'size'> | 'handler0' | 'handler1' | 'handler2' | 'handler3'

// A mob: one of the game's moving or scripted things (the droid, a robot, a shot, an explosion, a door's light, a
// letter of text). Its numbers are properties named for what they hold, each a whole number of its size (16 or 32 bits)
// that wraps as the original's did; positions and velocities are 16.16 fixed point (`whole` gives the pixel), and the
// views (`signed`, `whole`, `high`, `low`, see MobPart) read and set a field other ways. The mobs it is linked to are
// references: the next in its list, the next in its drawing band (or, parked, the link before it), its parent and the
// child it is linked to. A new mob's numbers start at nought.
//
// The scripts and makers' lists name some fields by their place in the original's record, kept by MobLayout: `partAt`
// and `setPartAt` reach them so.

const REFERENCE_NAMES = ['next', 'bandNext', 'parent', 'linked'] as const satisfies readonly MobRefName[]

/** Its numbers (defined from its layout), its references and its views, as properties. */
export interface Mob extends Record<MobNumber, number>, Record<MobRefName, MobReference>, Record<MobPartName, MobPart> {}

export class Mob {
  declare layout: Layout
  declare values: Record<string, number>
  declare views: Partial<Record<MobPartName, MobPart>>
  declare _refs: Record<MobRefName, MobReference>
  declare _refSet: Record<MobRefName, boolean>
  declare static defined: Set<Layout>

  /** @param fields the field names and their places (names.json's fields) */
  constructor (fields: Record<string, number>) {
    this.layout = MobLayout.of(fields)
    Mob.define(this.layout)
    this.values = this.layout.blank()
    this.views = {}
    this._refs = { next: null, bandNext: null, parent: null, linked: null }
    this._refSet = { next: true, bandNext: true, parent: true, linked: true }
  }

  /** A new mob: no reference set yet. */
  fresh (): this {
    for (const k of REFERENCE_NAMES) this._refSet[k] = false
    return this
  }

  /** A mob with these numbers (read from the original's records). */
  static of (fields: Record<string, number>, values: Record<string, number>): Mob {
    const mob = new Mob(fields)
    Object.assign(mob.values, values)
    return mob
  }

  // Every number field a property, wrapped to its size
  static define (layout: Layout): void {
    if (Mob.defined.has(layout)) return
    Mob.defined.add(layout)
    const names: string[] = []
    for (const f of layout.fields.values()) {
      if (f.reference) continue
      names.push(f.name)
      if (Object.prototype.hasOwnProperty.call(Mob.prototype, f.name)) continue
      Object.defineProperty(Mob.prototype, f.name, {
        configurable: true,
        get (this: Mob): number { return this.values[f.name] },
        set (this: Mob, v: number) { this.values[f.name] = this.layout.field(f.name).size === 2 ? v & 0xffff : v >>> 0 }
      })
    }
    MobPart.define(names)
  }

  /** Whether a reference has been set since the mob was made. */
  hasSet (ref: MobRefName): boolean { return this._refSet[ref] }

  static {
    Mob.defined = new Set()
    for (const k of REFERENCE_NAMES) {
      Object.defineProperty(Mob.prototype, k, {
        get (this: Mob): MobReference { return this._refs[k] },
        set (this: Mob, v: MobReference) { this._refSet[k] = true; this._refs[k] = v }
      })
    }
    for (const part of MobPart.PARTS) {
      Object.defineProperty(Mob.prototype, part, {
        get (this: Mob): MobPart { return this.views[part] || (this.views[part] = new MobPart(this, part)) }
      })
    }
  }

  static get SIZE (): number { return MobLayout.RECORD }

  /** A field's place in the original's record (as scripts name fields). */
  placeOf (field: string): number { return this.layout.field(field).offset }

  /** A number of `size` places (1, 2 or 4) from a place in the record, from the fields it falls in. */
  partAt (place: number, size: number): number { return this.layout.read(this.values, place, size) }

  /** Sets a number of `size` places from a place in the record (a 32-bit nought at a reference clears it). */
  setPartAt (place: number, size: number, v: number): void {
    const f = this.layout.byPlace[place]
    if (f && f.reference && f.offset === place && size === 4) {
      if (v) throw new Error(`a number set as the ${f.name} reference`)
      this[f.name as MobRefName] = null
      return
    }
    this.layout.write(this.values, place, size, v)
  }

  /** The fields as the original's record, for the checks (see MobLayout.record). */
  record (): string { return this.layout.record(this.values) }

  /** Bit n of the flags. */
  flag (n: number): number { return (this.flags >> n) & 1 }
  setFlag (n: number, on: boolean | number): void { this.flags = on ? this.flags | (1 << n) : this.flags & ~(1 << n) }
}
