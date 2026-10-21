// Every structure in the battle, by id: an agent. Creating one puts it down as the original's Structure_Create and
// Structure_Place do (what a factory builds first, its upgrade time, the computer's houses' full upgrades, its
// script started, fog cleared round its top-left tile, the house's built structures and power counted); concrete
// and walls are ground, laid on the landscape with their owner. Each tick it lets turrets fire (the remake's own
// turret code until their script functions are translated), publishes what each yard and factory may build for
// its player's panel, and takes away the destroyed. It answers which structure covers a tile and where a unit can
// stand beside one.

import { Structure } from './Structure.ts'
import { MapGrid } from './MapGrid.ts'
import { Buildable } from './Buildable.ts'
import { WallPieces } from './WallPieces.ts'
import type { Battle } from './Battle.ts'
import type { Catalogue } from './Catalogue.ts'
import type { HousePower } from './HousePower.ts'
import type { Production } from './Production.ts'
import type { StructureAnimator } from './StructureAnimator.ts'
import type { StructureSnapshot } from './types.ts'

/** The options of a {@link Structures}. */
export interface StructuresOptions {
  catalogue: Catalogue
  production: Production
  buildable: Buildable
  iconMap: number[]
  power: HousePower
  animator: StructureAnimator
  campaign?: number
}

/** A structure to make: its type, house, top-left tile, and hit points when not full. */
export interface NewStructure {
  type: number
  house: number
  tile: number
  hp?: number
}

export class Structures {
  declare campaign: number
  declare animator: StructureAnimator
  declare power: HousePower
  declare iconMap: number[]
  declare key: 'structures'
  declare catalogue: Catalogue
  declare production: Production
  declare buildable: Buildable
  declare byId: Map<number, Structure>
  declare covered: Map<number, Structure>
  declare next: number
  /** Starts a placed structure's script (the structure loop's), set once the loop exists */
  declare loader: ((s: Structure) => void) | null

  /**
   * @param options
   * @param options.catalogue
   * @param options.production
   * @param options.buildable
   * @param options.iconMap ICON.MAP's words (concrete's picture)
   * @param options.power Counts a house's power and storage
   * @param options.animator Runs the structures' animations
   * @param options.campaign The original's campaign number (0 for the first mission)
   */
  constructor ({ catalogue, production, buildable, iconMap, power, animator, campaign = 0 }: StructuresOptions) {
    this.campaign = campaign
    this.animator = animator
    this.power = power
    this.iconMap = iconMap
    this.key = 'structures'
    this.catalogue = catalogue
    this.production = production
    this.buildable = buildable
    this.byId = new Map()
    this.covered = new Map()
    this.next = 1
    /** Starts a placed structure's script (the structure loop's), set once the loop exists */
    this.loader = null
  }

  static get CONCRETE () { return 0 }
  static get CONCRETE4 () { return 1 }
  static get WALL () { return 14 }
  static get CONCRETE_GROUND () { return 10 }
  static get HARKONNEN () { return 0 }
  static get LIGHT_VEHICLE () { return 3 }
  static get CONSTRUCTION_YARD () { return 8 }
  // The sound a structure's end plays (the Amiga's Structure_Destroy, $1f7ec: its own id 7, the explosion; the PC's
  // is voice 44), and the icon group's tile set of a structure's rubble
  static get EXPLOSION_VOICE () { return 7 }
  static get RUBBLE () { return 1 }

  /**
   * Concrete laid on the tiles a slab covers, owned by a house: ground, not a structure that stands. Every tile
   * shows the built slab, the third of the single slab's icon group (OpenDUNE's g_builtSlabTileID), whichever slab.
   */
  lay (battle: Battle, type: number, tile: number, house = -1): null {
    const info = this.catalogue.structure(type)
    const iconMap = this.iconMap
    const picture = iconMap[iconMap[this.catalogue.structure(0).iconGroup] + 2] & 0x1ff
    const x0 = MapGrid.x(tile)
    const y0 = MapGrid.y(tile)
    for (let y = y0; y < y0 + info.size[1]; y++) {
      for (let x = x0; x < x0 + info.size[0]; x++) {
        if (!MapGrid.inside(x, y)) continue
        const t = MapGrid.pack(x, y)
        battle.landscape.change(t, Structures.CONCRETE_GROUND, picture, house)
        if (house >= 0) battle.landscape.reveal(house, t, 1)
      }
    }
    return null
  }

  /**
   * A new structure of a type for a house with its top left on a tile, put down there (concrete is laid, not
   * stood up). hp, when given, replaces the full hit points (the scenarios' damaged structures).
   */
  create (battle: Battle, { type, house, tile, hp }: NewStructure): Structure | null {
    if (type === Structures.CONCRETE || type === Structures.CONCRETE4) return this.lay(battle, type, tile, house)
    const info = this.catalogue.structure(type)
    const s = new Structure({ id: this.next++, type, house, tile, hp: info.hitpoints, size: info.size.slice(), layout: info.layout })
    const h = battle.houses.get(house)
    const built = h ? h.structuresBuilt : 0
    const human = !!h && !h.computerRules
    if (house === Structures.HARKONNEN && type === Structures.LIGHT_VEHICLE) s.upgradeLevel = 1
    if (this.production.isFactory(s)) s.upgradeTimeLeft = this.buildable.upgradable(s, built) ? 100 : 0
    this.byId.set(s.id, s)
    // What it builds first: the first thing it may (OpenDUNE's Structure_BuildObject(s, 0xFFFE))
    if (this.production.isFactory(s) && h) s.objectType = Buildable.types(this.production.options(battle, s).mask)[0] ?? -1
    if (!human) {
      while (this.buildable.upgradable(s, built)) s.upgradeLevel++
      s.upgradeTimeLeft = 0
    }
    for (const t of s.tiles) {
      this.covered.set(t, s)
      const u = battle.units.at(t)
      if (u) battle.units.remove(battle, u)
    }
    s.degrades = true
    if (hp !== undefined) s.hp = hp
    // Placing clears the fog round the top-left tile (radius 2); the script clears its own radius when it runs
    battle.landscape.reveal(house, tile, 2)
    if (this.loader) this.loader(s)
    this.animator.start(s)
    // A wall built over a destroyed one's rubble covers it
    if (type === Structures.WALL && battle.landscape.overlays[s.tile] === this.wallRubble()) battle.landscape.overlay(s.tile, null)
    if (type === Structures.WALL) this.joinWalls(battle, s.tile)
    this.account(battle)
    battle.emit({ name: 'built', data: { structure: s.id, type } })
    return s
  }

  get (id: number): Structure | undefined {
    return this.byId.get(id)
  }

  all (): Structure[] {
    return [...this.byId.values()]
  }

  /** The structure covering a tile, if any. */
  at (tile: number): Structure | undefined {
    return this.covered.get(tile)
  }

  /** A bit per structure type a house has standing (OpenDUNE's Structure_GetStructuresBuilt). */
  builtBy (house: number): number {
    let mask = 0
    for (const s of this.byId.values()) if (s.house === house && !s.notOnMap) mask |= 1 << s.type
    return mask
  }

  /** A house's structure of a type nearest a tile, or undefined. */
  nearestOf (house: number, type: number, tile: number): Structure | undefined {
    let best: Structure | undefined
    let bestD = 999
    for (const s of this.byId.values()) {
      if (s.house !== house || s.type !== type) continue
      const d = MapGrid.distance(s.tile, tile)
      if (d < bestD) {
        bestD = d
        best = s
      }
    }
    return best
  }

  /** A free tile next to a structure, nearest `near` (for a unit to come out at, or come up to). */
  besideOf (battle: Battle, s: Structure, near = s.tile): number {
    let best = -1
    let bestD = 999
    const x0 = MapGrid.x(s.tile) - 1
    const y0 = MapGrid.y(s.tile) - 1
    for (let y = y0; y <= y0 + s.size[1] + 1; y++) {
      for (let x = x0; x <= x0 + s.size[0] + 1; x++) {
        if (!MapGrid.inside(x, y)) continue
        const t = MapGrid.pack(x, y)
        if (this.covered.has(t) || battle.units.at(t)) continue
        if (!battle.unitCanStand(t)) continue
        const d = MapGrid.distance(t, near)
        if (d < bestD) {
          bestD = d
          best = t
        }
      }
    }
    return best
  }

  /** Sets a structure's state, starting the state's animation again (OpenDUNE's Structure_SetState). */
  setState (battle: Battle, s: Structure, state: number): void {
    s.state = state
    this.animator.start(s)
  }

  /** Damage to a structure (decay; weapons still change hp directly). */
  damage (battle: Battle, s: Structure, amount: number): void {
    s.hp = Math.max(0, s.hp - amount)
  }

  /**
   * A structure's hit points gone (OpenDUNE's Structure_Destroy): the explosion's sound, a harvester inside it lost
   * (a yard's held structure with it), its house loses the spice it held (its share of the house's storage), and a
   * house the computer plays gets its cost back to build it again (half as much more from the ninth mission). Its
   * script starts again on its way out (variable 0 set: BUILD.EMC's Explode, a pause, Destroy), which takes it away.
   */
  destroy (battle: Battle, s: Structure): void {
    if (!this.byId.has(s.id) || s.dying) return
    s.dying = true
    s.hp = 0
    s.repairing = false
    battle.emit({ name: 'voice', data: { voice: Structures.EXPLOSION_VOICE, tile: s.tile } })
    const inside = s.docked ? battle.units.get(s.docked) : null
    if (inside) battle.units.vanish(inside)
    s.docked = 0
    if (s.linked && s.linked.kind === 'structure' && this.byId.has(s.linked.id as number)) this.byId.delete(s.linked.id as number)
    const h = battle.houses.get(s.house)
    const si = this.catalogue.structure(s.type)
    if (h) {
      h.credits -= h.storage === 0 ? h.credits : Math.min(h.credits, Math.floor(Math.floor(h.credits * 256 / h.storage) * si.creditsStorage / 256))
      if (h.computerRules) h.credits += si.buildCredits + (this.campaign > 7 ? si.buildCredits >> 1 : 0)
    }
    if (this.loader) this.loader(s)
    s.script.variables[0] = 1
  }

  /**
   * A destroyed structure taken off the map (OpenDUNE's Structure_Remove): its tiles left as its rubble (its icon
   * group's tile set 1, painted into the ground for good: concrete to build on), the houses counted again.
   */
  remove (battle: Battle, s: Structure): void {
    if (!this.byId.has(s.id)) return
    this.byId.delete(s.id)
    const info = this.catalogue.structure(s.type)
    const iconMap = this.iconMap
    const tiles = s.tiles
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i]
      if (this.covered.get(t) === s) this.covered.delete(t)
      // A wall leaves the ground it stood on with its rubble over it (OpenDUNE's Map_UpdateWall: the wall group's
      // first picture as the overlay); a structure leaves concrete with its rubble picture
      if (s.type === Structures.WALL) {
        battle.landscape.overlay(t, this.wallRubble())
        continue
      }
      const picture = iconMap[iconMap[info.iconGroup] + tiles.length * Structures.RUBBLE + i] & 0x1ff
      battle.landscape.change(t, Structures.CONCRETE_GROUND, picture, s.house)
    }
    if (s.type === Structures.WALL) this.joinWalls(battle, s.tile)
    this.account(battle)
    battle.emit({ name: 'destroyed', data: { structure: s.id, type: s.type, tile: s.tile } })
  }

  /** Whether a wall stands on a tile. */
  isWall (tile: number): boolean {
    const s = this.covered.get(tile)
    return !!s && s.type === Structures.WALL && this.byId.has(s.id)
  }

  /** The picture of a destroyed wall's rubble: the wall icon group's first (OpenDUNE's g_wallTileID). */
  wallRubble (): number {
    return this.iconMap[this.iconMap[this.catalogue.structure(Structures.WALL).iconGroup]] & 0x1ff
  }

  /** Whether a destroyed wall's rubble lies on a tile. */
  isRubble (battle: Battle, tile: number): boolean {
    return battle.landscape.overlays[tile] === this.wallRubble() && !this.covered.has(tile)
  }

  /** The walls on a tile and round it show how they join (WallPieces), to walls and to destroyed walls' rubble. */
  joinWalls (battle: Battle, tile: number): void {
    for (const [dx, dy] of [[0, 0]].concat(WallPieces.AROUND)) {
      const x = MapGrid.x(tile) + dx
      const y = MapGrid.y(tile) + dy
      if (!MapGrid.inside(x, y)) continue
      const t = MapGrid.pack(x, y)
      if (this.isWall(t)) this.covered.get(t)!.piece = WallPieces.piece(t, (n) => this.isWall(n), (n) => this.isRubble(battle, n))
    }
  }

  /**
   * A structure taken by another house (Unit_EnterStructure: a soldier going into one below a quarter of its hit
   * points): its house changed, the houses' power, storage and structures built counted again.
   */
  takeOver (battle: Battle, s: Structure, house: number): void {
    s.house = house
    s.target = null
    this.account(battle)
    battle.emit({ name: 'captured', data: { structure: s.id, type: s.type, house } })
  }

  /** Each house's power made and used, its storage and built structures, from what it has standing. */
  account (battle: Battle): void {
    for (const h of battle.houses.all()) this.power.calculate(battle, h)
  }

  tick (battle: Battle): void {
    for (const s of this.all()) if (s.hp <= 0 && !s.dying) this.destroy(battle, s)
    // What each yard and factory may build, and where a ready yard's structure may go, for its player's panel
    if (battle.ticks % 10 === 0) this.publish(battle)
  }

  publish (battle: Battle): void {
    for (const s of this.byId.values()) {
      if (!this.production.isFactory(s)) continue
      const h = battle.houses.get(s.house)
      if (!h || !h.player) continue
      s.options = this.production.options(battle, s)
      const ready = s.type === Structures.CONSTRUCTION_YARD && s.linked && s.state === Structure.READY
      s.places = ready && s.linked ? this.production.location.places(battle, s.house, s.linked.type) : null

    }
  }

  snapshot (): Record<string, StructureSnapshot> {
    const out: Record<string, StructureSnapshot> = {}
    for (const s of this.byId.values()) out[s.id] = s.snapshot()
    return out
  }

  restore (snap: Record<string, StructureSnapshot>): void {

    this.byId.clear()
    this.covered.clear()
    for (const id of Object.keys(snap)) {
      const s = Structure.from(snap[id])
      this.byId.set(s.id, s)
      for (const t of s.tiles) this.covered.set(t, s)
      this.next = Math.max(this.next, s.id + 1)
    }
    // Walls saved before they joined (their neighbours' rubble is the landscape's, not known here: plain walls)
    for (const s of this.byId.values()) if (s.type === Structures.WALL && s.piece === undefined) s.piece = WallPieces.piece(s.tile, (n) => this.isWall(n), () => false)
  }
}
