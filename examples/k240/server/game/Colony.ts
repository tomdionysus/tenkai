// A colony on an asteroid: its buildings, its people and what keeps them (air, food, water, power: made, used and
// stored), the ore in store, its crime and the incidents it brings, the missiles and satellites it builds and holds,
// and its hangar of small ships. The player's colonies and the aliens' are both Colonies; what the aliens do with
// theirs is their race's.

import { Building } from './Building.ts'
import type { BuildingSave } from './Building.ts'
import type { Catalogue } from '../../common/Catalogue.ts'
import type { Fitting, NeedView, Owner, ShipJob } from '../../common/types.ts'

/** The options of a {@link Colony}. */
export interface ColonyOptions {
  owner: Owner
  catalogue: Catalogue
}

/** A small ship kept in a colony's hangar. */
export interface HangarShip {
  kind: string
  armour: number
  weapons: Fitting[]
}

/** The C.P.U.'s air, food and water a day. */
export interface CpuSupply {
  air: number
  food: number
  water: number
}

/** A colony's fields as plain data: what it saves (its own fields but the catalogue, its buildings saved). */
export type ColonySave = Omit<{ [K in keyof Colony as Colony[K] extends Function ? never : K]: Colony[K] }, 'catalogue' | 'buildings' | 'stored' | 'storage' | 'housing'> & { buildings: BuildingSave[] }

export class Colony {
  declare owner: Owner
  declare catalogue: Catalogue
  declare buildings: Building[]
  declare population: number
  /** Days still to found it (a C.P.U. or an alien start going up): no colony's day until then. */
  declare founding: number
  declare radiation: number
  declare stores: number[]
  declare air: NeedView
  declare food: NeedView
  declare water: NeedView
  declare power: NeedView
  /** 0, or 40 less the place in the power order where the power ran out: buildings past it go without. */
  declare shortfall: number
  declare redrawScreens: boolean
  declare spareWorkers: number
  /** Which groups of workplaces have their people (bits 1-5: mines, deep mines, yards, silos, command). */
  declare workBits: number
  declare strikeDays: number
  declare crime: number
  declare incidentTimer: number
  declare halvedPowerDays: number
  /** The C.P.U.'s air, food and water a day, falling one a day. */
  declare cpu: CpuSupply
  declare missiles: number[]
  declare missileOrders: number[]
  declare launchQueue: number[]
  declare missileTarget: number | 'comet' | null
  declare satellitesOrdered: number
  declare satellites: number
  declare satelliteTarget: number | null
  /** The hangar: up to 20 each of the fighters, eagles and scouts. */
  declare hangar: Record<string, HangarShip[]>
  /** The space dock's job, or null. */
  declare dockJob: ShipJob | null
  declare meteors: { left: number, days: number }
  /** Hits from enemy ships' surface weapons since a building last took a blast. */
  declare surfaceHits: number
  /** Damage taken since it was last looked at (the aliens' revenge). */
  declare damageTaken: number
  /** Incoming missiles the anti-missile pods have yet to show their flashes for. */
  declare podFlashes: number
  /** The silos fire what is loaded (set by the launch order, cleared when the queue is empty). */
  declare firing?: boolean
  /** Spy satellites over it (kept with its asteroid's). */
  declare spySatellites?: number
  /** An alien colony's: days asleep at the start, its attention to a threat, its next building plan, its timers. */
  declare sleep?: number
  declare attention?: number
  declare nextPlan?: number
  declare fleetTimer?: number
  declare missileTimer?: number
  declare colonyTimer?: number
  /** The Kll-Kp-Qua's colonists waiting to be sent. */
  declare pool?: number
  /** The Swixarans' days to a cloak generator. */
  declare cloakDays?: number

  /**
   * @param options
   * @param options.owner 'player' or 'alien'
   * @param options.catalogue
   */
  constructor ({ owner, catalogue }: ColonyOptions) {
    this.owner = owner
    this.catalogue = catalogue
    this.buildings = []
    this.population = 0
    this.founding = 0
    this.radiation = 0
    this.stores = new Array(10).fill(0)
    this.air = { made: 0, used: 0, stored: 0 }
    this.food = { made: 0, used: 0, stored: 0 }
    this.water = { made: 0, used: 0, stored: 0 }
    this.power = { made: 0, used: 0, stored: 0 }
    this.shortfall = 0
    this.redrawScreens = true
    this.spareWorkers = 0
    this.workBits = 0xff
    this.strikeDays = 0
    this.crime = 0
    this.incidentTimer = 0
    this.halvedPowerDays = 0
    this.cpu = { air: 0, food: 0, water: 0 }
    this.missiles = new Array(11).fill(0)
    this.missileOrders = new Array(11).fill(0)
    this.launchQueue = new Array(11).fill(0)
    this.missileTarget = null
    this.satellitesOrdered = 0
    this.satellites = 0
    this.satelliteTarget = null
    this.hangar = { 'ASSAULT FIGHTER': [], 'COMBAT EAGLE': [], SCOUTSHIP: [] }
    this.dockJob = null
    this.meteors = { left: 0, days: 0 }
    this.surfaceHits = 0
    this.damageTaken = 0
    this.podFlashes = 0
  }

  /** Completed buildings of a kind (not those that never finish: a kind with no build time). */
  count (type: number): number {
    let n = 0
    for (const b of this.buildings) if (b.type === type && b.built && !b.uncounted) n++
    return n
  }

  /** Completed buildings of a kind by name (the player's kinds). */
  countOf (name: string): number {
    return this.count(this.catalogue.type(name))
  }

  building (id: number): Building | null {
    return this.buildings.find((b) => b.id === id) || null
  }

  /** A building put up (under construction for its days). */
  add (building: Building): Building {
    this.buildings.push(building)
    this.redrawScreens = true
    return building
  }

  remove (building: Building): void {
    const i = this.buildings.indexOf(building)
    if (i >= 0) this.buildings.splice(i, 1)
    this.redrawScreens = true
  }

  /** The ore in store, all kinds together. */
  get stored (): number {
    return this.stores.reduce((a, b) => a + b, 0)
  }

  /** How much ore the storage buildings hold in all. */
  get storage (): number {
    const per = this.catalogue.rules.colony.storagePerBuilding
    let room = 0
    for (const [name, n] of Object.entries(per)) room += this.countOf(name) * n
    return room
  }

  /** The most people the housing holds. */
  get housing (): number {
    let most = 0
    for (const [name, n] of Object.entries(this.catalogue.rules.colony.housing)) most += this.countOf(name) * n
    return most
  }

  /** Whether a building works with the colony's power: the shortfall below its threshold (40 less its place). */
  powered (type: number): boolean {
    const place = this.catalogue.powerOrder.indexOf(type)
    return this.shortfall < 40 - place
  }

  save (): ColonySave {
    const { catalogue, ...fields } = this
    return Object.assign(fields, { buildings: this.buildings.map((b) => b.save()) })
  }

  static load (saved: ColonySave, catalogue: Catalogue): Colony {
    const c = new Colony({ owner: saved.owner, catalogue })
    Object.assign(c, saved, { catalogue })
    c.buildings = saved.buildings.map((b) => Building.load(b))
    return c
  }
}
