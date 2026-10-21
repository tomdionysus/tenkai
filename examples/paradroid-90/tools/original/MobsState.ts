import { Mob } from './Mob.ts'
import { Mobs } from './Mobs.ts'
import { MobLink } from './MobLink.ts'
import { FurnitureGroup } from './FurnitureGroup.ts'

// Every mob and where it is, as plain values (the start's, data/start.json, or a check's): each mob's numbers
// and its references, and the places' references; a reference is null, { mob: n } (the n-th mob), { link: name } (a
// list's or a band's head), { group: n } (a furniture group) or { place: n } (anything else the original named).

import type { MobRefName, MobReference } from './Mob.ts'
import type { MobListName } from './Mobs.ts'
import type { Furniture } from './Furniture.ts'

/** A reference as plain values. */
export type SavedRef = { mob?: number, link?: string, group?: number, place?: number } | null

/** Every mob and place as plain values (see `save`). */
export interface MobsSaved {
  mobs: { values: Record<string, number>, refs: Record<MobRefName, SavedRef> }[]
  heads: Record<MobListName, SavedRef>
  bands: SavedRef[]
  cursor: SavedRef
  marked: SavedRef[]
  slots: SavedRef[]
  transferScreen: SavedRef
  count: number
  owners: [number, SavedRef][]
}

const REFERENCES = ['next', 'bandNext', 'parent', 'linked'] as const satisfies readonly MobRefName[]

export class MobsState {
  /** The values of every mob and place (the mobs found from the places and from each other). */
  static save (mobs: Mobs, furniture: Furniture): MobsSaved {
    const order: Mob[] = []
    const index = new Map<Mob, number>()
    const add = (o: MobReference): void => { if (o instanceof Mob && !index.has(o)) { index.set(o, order.length); order.push(o) } }
    const links = [mobs.objects, mobs.spares, mobs.paused, mobs.parked, ...mobs.bands]
    for (const l of links) { add(l.next); add(l.bandNext) }
    for (const o of [mobs.cursor, ...mobs.marked, ...mobs.slots, mobs.transferScreen]) add(o)
    for (const g of furniture.claimed) add(g.owner)
    for (let i = 0; i < order.length; i++) for (const k of REFERENCES) add(order[i][k])
    const ref = (o: MobReference | undefined): SavedRef => {
      if (o === null || o === undefined) return null
      if (o instanceof Mob) return { mob: index.get(o) as number }
      if (o instanceof MobLink) return { link: o.name }
      if (o instanceof FurnitureGroup) return { group: o.index }
      return { place: o }
    }
    return {
      mobs: order.map((o) => ({ values: { ...o.values }, refs: Object.fromEntries(REFERENCES.map((k) => [k, ref(o[k])])) as Record<MobRefName, SavedRef> })),
      heads: Object.fromEntries(Mobs.LISTS.map((n) => [n, ref(mobs[n].next)])) as Record<MobListName, SavedRef>,
      bands: mobs.bands.map((b) => ref(b.bandNext)),
      cursor: ref(mobs.cursor),
      marked: mobs.marked.map(ref),
      slots: mobs.slots.map(ref),
      transferScreen: ref(mobs.transferScreen),
      count: mobs.count,
      owners: furniture.claimed.map((g): [number, SavedRef] => [g.index, ref(g.owner)])
    }
  }

  /**
   * The mobs the values give, the furniture groups' owners set.
   * @param state as `save` gives it
   * @param fields the field names and their places (names.json's)
   * @param furniture
   */
  static load (state: MobsSaved, fields: Record<string, number>, furniture: Furniture): Mobs {
    const mobs = new Mobs()
    const made = state.mobs.map((m) => Mob.of(fields, m.values))
    const links: Record<string, MobLink> = Object.fromEntries([...Mobs.LISTS.map((n): [string, MobLink] => [n, mobs[n]]), ...mobs.bands.map((b): [string, MobLink] => [b.name, b])])
    const resolve = (r: SavedRef): MobReference => {
      if (!r) return null
      if (r.mob !== undefined) return made[r.mob]
      if (r.link !== undefined) return links[r.link]
      if (r.group !== undefined) return furniture.groups[r.group]
      // Anything else the original named: its place
      return r.place as number
    }
    state.mobs.forEach((m, i) => { for (const k of REFERENCES) made[i][k] = resolve(m.refs[k]) })
    for (const n of Mobs.LISTS) mobs[n].next = resolve(state.heads[n])
    state.bands.forEach((r, i) => { mobs.bands[i].bandNext = resolve(r) })
    mobs.cursor = resolve(state.cursor)
    mobs.marked = state.marked.map(resolve)
    mobs.slots = state.slots.map(resolve)
    mobs.transferScreen = resolve(state.transferScreen)
    mobs.count = state.count
    for (const [g, r] of state.owners) furniture.groups[g].owner = resolve(r)
    return mobs
  }
}
