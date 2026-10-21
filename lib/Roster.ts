import type Entity from './Entity.ts'

/**
 * Roster keeps one {@link Entity} in a scene for each thing of a collection that changes: the units of a game's
 * state, the players in a room. Each update makes an entity for each new thing, brings every entity up to date with
 * its thing, and takes off the entities of things that are gone. The entity can be the game's own subclass of
 * Entity, which knows how to show its thing.
 *
 * @example
const units = new Roster({ scene: things, name: 'unit', make: (id, unit) => new UnitEntity(unit) })
// each frame (or each tick):
units.update(Object.entries(state.units), (entity, unit) => entity.show(unit))
 */
class Roster<T = unknown, E extends Entity = Entity> {
  declare scene: RosterScene
  declare make: (id: unknown, thing: T) => E
  declare name: string
  declare entities: Map<string, E>

  /**
   * @param options
   * @property scene Where the entities go (anything with addEntity and removeEntity)
   * @property make `(id, thing) => entity`, for a thing seen for the first time
   * @property name Prefix of the entities' names in the scene (default 'thing')
   */
  constructor (options: RosterOptions<T, E>) {
    this.scene = options.scene
    this.make = options.make
    this.name = options.name || 'thing'
    this.entities = new Map<string, E>()
  }

  /** The entity for a thing's id, if it has one. */
  get (id: unknown): E | undefined {
    return this.entities.get(String(id))
  }

  /** How many entities. */
  get size (): number {
    return this.entities.size
  }

  /**
   * Brings the entities up to date with the things.
   * @param things `[id, thing]` pairs: every thing to show now
   * @param each `(entity, thing, id) => {}`, to show each thing as it is now (optional)
   */
  update (things: Iterable<[unknown, T]>, each?: (entity: E, thing: T, id: unknown) => void): void {
    var live = new Set<string>()
    for (var [id, thing] of things) {
      var key = String(id)
      live.add(key)
      var e = this.entities.get(key)
      if (!e) {
        e = this.scene.addEntity(this.name + key, this.make(id, thing))
        this.entities.set(key, e)
      }
      if (each) each(e, thing, id)
    }
    for (var [k, entity] of this.entities) {
      if (live.has(k)) continue
      this.scene.removeEntity(entity.name as string)
      this.entities.delete(k)
    }
  }

  /** Takes every entity off. */
  clear (): void {
    for (var entity of this.entities.values()) this.scene.removeEntity(entity.name as string)
    this.entities.clear()
  }
}

/** Where a {@link Roster} puts its entities: a {@link Scene}, an {@link Entity}, anything with these. */
export interface RosterScene {
  addEntity<E extends Entity> (name: string, entity: E): E
  removeEntity (name: string): void
}

/** The options of a {@link Roster}. */
export interface RosterOptions<T = unknown, E extends Entity = Entity> {
  scene: RosterScene
  make: (id: unknown, thing: T) => E
  name?: string
}

export default Roster
