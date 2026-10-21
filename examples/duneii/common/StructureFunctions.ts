// BUILD.EMC's functions (the Amiga program's table at $40cd8, slot for slot OpenDUNE's Script_Structure_*), for the
// structure whose script is running. The ones building needs are the original's: the state and its "work it out"
// value, fog, a factory's finished unit coming out beside it (or fetched by a carryall), and a refinery's
// refining of the harvester inside it, then putting it out again; a turret's finding a target, turning to it and
// firing (its script's loop: OpenDUNE's Script_Structure_FindTargetUnit, RotateTurret, GetDirection and Fire).

import { FixedPoint } from './FixedPoint.ts'
import { Structure } from './Structure.ts'
import { StructureLayout } from './StructureLayout.ts'
import { TileMath } from './TileMath.ts'
import { MapGrid } from './MapGrid.ts'
import type { Airlift } from './Airlift.ts'
import type { Battle } from './Battle.ts'
import type { Bullets } from './Bullets.ts'
import type { Catalogue } from './Catalogue.ts'
import type { GameSpeed } from './GameSpeed.ts'
import type { GeneralFunctions } from './GeneralFunctions.ts'
import type { Production } from './Production.ts'
import type { ScriptEngine } from './ScriptEngine.ts'
import type { Position, ScriptFunction } from './types.ts'
import type { Unit } from './Unit.ts'

/** Whose BUILD.EMC is running: the battle and the structure. */
export interface StructureScriptOwner {
  battle: Battle
  structure: Structure
}

/** The options of a {@link StructureFunctions}. */
export interface StructureFunctionsOptions {
  catalogue: Catalogue
  general: GeneralFunctions
  production: Production
  airlift?: Airlift | null
  bullets?: Bullets | null
  speed?: GameSpeed | null
}

export class StructureFunctions {
  declare bullets: Bullets | null
  declare speed: GameSpeed | null
  declare airlift: Airlift | null
  declare catalogue: Catalogue
  declare general: GeneralFunctions
  declare production: Production

  /**
   * @param options
   * @param options.catalogue
   * @param options.general
   * @param options.production For hints
   * @param options.airlift The carryalls a structure calls
   * @param options.bullets A turret's shots
   * @param options.speed A turret's reload, by the game speed
   */
  constructor ({ catalogue, general, production, airlift = null, bullets = null, speed = null }: StructureFunctionsOptions) {
    this.bullets = bullets
    this.speed = speed
    this.airlift = airlift
    this.catalogue = catalogue
    this.general = general
    this.production = production
  }

  static get HARVESTER () { return 16 }
  // A harvester whose spice is further than this (in tiles) is fetched by a carryall
  static get FAR () { return 6 }
  static get WINGED () { return 4 }
  static get HINT_HARVEST () { return 27 }
  static get SOLDIER () { return 4 }
  static get IS_DESTROYED () { return 133 }
  // The turrets: the rocket turret, and an ornithopter (seen at three times a turret's range, seen or not); a turret's
  // shots, their damage, and the rocket turret's reach for a missile (256ths of a tile); the units whose reload theirs is
  static get ROCKET_TURRET () { return 16 }
  static get ORNITHOPTER () { return 1 }
  static get TURRET_MISSILE () { return 20 }
  static get BULLET () { return 23 }
  static get MISSILE_DAMAGE () { return 30 }
  static get BULLET_DAMAGE () { return 20 }
  static get MISSILE_FROM () { return 0x300 }
  static get LAUNCHER () { return 7 }
  static get TANK () { return 9 }
  // Actions
  static get ATTACK () { return 0 }
  static get MOVE () { return 1 }

  /** The table by slot: each (engine, { battle, structure }) to a word. */
  table (): ScriptFunction<StructureScriptOwner>[] {
    const g = this.general
    const none = () => 0
    return [
      (e) => g.delay(e),                                  // $00 Delay
      none,                                               // $01
      (e, o) => this.linkedLeaves(e, o),                  // $02 Unknown0A81
      (e, o) => this.findUnitByType(e, o),                // $03 FindUnitByType
      (e, o) => this.setState(e, o),                      // $04 SetState
      none,                                               // $05 DisplayText
      none,                                               // $06 Unknown11B9
      (e, o) => this.deliver(e, o),                       // $07 Unknown0C5A
      (e, o) => this.findTargetUnit(e, o),                // $08 FindTargetUnit
      (e, o) => this.rotateTurret(e, o),                  // $09 RotateTurret
      (e, o) => this.direction(e, o),                     // $0a GetDirection
      (e, o) => this.fire(e, o),                          // $0b Fire
      none,                                               // $0c
      (e, o) => o.structure.state,                        // $0d GetState
      (e, o) => this.voice(e, o),                         // $0e VoicePlay
      (e, o) => this.removeFog(e, o),                     // $0f RemoveFogAroundTile
      none, none, none, none, none,                       // $10-$14
      (e, o) => this.refineSpice(e, o),                   // $15 RefineSpice
      (e, o) => this.explode(e, o),                       // $16 Explode
      (e, o) => this.destroy(e, o),                       // $17 Destroy
      none                                                // $18
    ]
  }

  /**
   * Sets the state; DETECT becomes idle, busy or ready from the unit linked to the structure (OpenDUNE's
   * Script_Structure_SetState: linkedID): none, idle; else ready, or busy while a countdown runs. The linked unit is
   * what a factory is making, or the harvester inside a refinery.
   */
  setState (e: ScriptEngine, { battle, structure: s }: StructureScriptOwner): number {
    let state = e.peek(0)
    if (state === Structure.DETECT) state = !s.linked && !s.docked ? Structure.IDLE : s.countDown === 0 ? Structure.READY : Structure.BUSY
    battle.structures.setState(battle, s, state)
    return 0
  }

  removeFog (e: ScriptEngine, { battle, structure: s }: StructureScriptOwner): number {
    battle.landscape.reveal(s.house, s.tile, this.catalogue.structure(s.type).fogUncoverRadius)
    return 0
  }

  voice (e: ScriptEngine, { battle, structure: s }: StructureScriptOwner): number {
    const to = this.production.to(battle, s.house)
    if (to) battle.emit({ name: 'voice', data: { voice: e.peek(0), tile: s.tile }, to })
    return 0
  }

  /** Whether the carryall the structure waits for (variable 4) is still coming to it; else forgets it. */
  linkedLeaves (e: ScriptEngine, { battle, structure: s }: StructureScriptOwner): number {
    const c = e.variables[4] ? battle.units.get(e.variables[4]) : null
    if (!c || c.fetch !== s.id) e.variables[4] = 0
    return 0
  }

  /**
   * A carryall called to fetch the structure's unit (OpenDUNE's Script_Structure_FindUnitByType), once it is ready:
   * the factory's finished unit, or the harvester done in the refinery. With room beside the structure, only a
   * carryall with nothing to do comes, and not for a harvester whose spice is near (or that has none to go to; the
   * original's player's harvester with no last target); with none, one is made. Its id, or 0.
   */
  findUnitByType (e: ScriptEngine, { battle, structure: s }: StructureScriptOwner): number {
    if (!this.airlift || s.state !== Structure.READY) return 0
    const harvester = s.docked ? battle.units.get(s.docked) : null
    if (!harvester && (!s.linked || s.linked.kind !== 'unit')) return 0
    const position = this.freePosition(battle, s, false)
    if (harvester && position >= 0) {
      const to = harvester.lastSpice >= 0 ? harvester.lastSpice : battle.spice.search(battle, s.tile, 10)
      if (to < 0 || MapGrid.distance(to, s.tile) <= StructureFunctions.FAR) return 0
    }
    const c = this.airlift.call(battle, s, position < 0)
    return c ? c.id : 0
  }

  /**
   * The finished unit comes out on a free tile around the structure (OpenDUNE's Structure_FindFreePosition, from
   * a random place in the ring), facing away from it; the structure goes idle. 1 if it came out.
   */
  deliver (e: ScriptEngine, { battle, structure: s }: StructureScriptOwner): number {
    if (s.docked) return this.release(battle, s)
    if (!s.linked || s.linked.kind !== 'unit') return 0
    const type = s.linked.type
    const position = this.freePosition(battle, s, type === StructureFunctions.HARVESTER)
    if (position < 0) return 0
    const human = !this.production.computerRules(battle, s)
    const info = this.catalogue.unit(type)
    const facing = TileMath.direction(...TileMath.corner(s.tile), ...TileMath.centre(position)) & 0xe0
    const u = battle.units.create(battle, { type, house: s.house, tile: position, facing, action: human ? info.actionsPlayer[3] : info.actionAI })
    if (!u) return 0
    // A starport's next unit, when a frigate brought more; else the structure is idle
    if (s.cargo && s.cargo.length) s.linked = { kind: 'unit', type: s.cargo.shift() as number }
    else {
      s.linked = null
      battle.structures.setState(battle, s, Structure.IDLE)
    }
    e.variables[4] = 0
    if (human && type === StructureFunctions.HARVESTER) this.production.hint(battle, s.house, StructureFunctions.HINT_HARVEST, info.spriteId)
    battle.emit({ name: 'delivered', data: { structure: s.id, unit: u.id, type }, to: this.production.to(battle, s.house) })
    return 1
  }

  /**
   * A refinery's step with the harvester inside it (OpenDUNE's Script_Structure_RefineSpice): up to 3 of its load
   * (fewer as the refinery is damaged, rounded to the nearest, at least 1) for 7 credits each (the computer's 6-9), every 6 script ticks;
   * 0 when there is nothing (left) to refine, and with no harvester inside the refinery goes idle.
   */
  refineSpice (e: ScriptEngine, { battle, structure: s }: StructureScriptOwner): number {
    const u = s.docked ? battle.units.get(s.docked) : null
    if (!u) {
      s.docked = 0
      battle.structures.setState(battle, s, Structure.IDLE)
      return 0
    }
    const info = this.catalogue.structure(s.type)
    // The share of hit points as 256ths, times 3, rounded as the Amiga's fixed-point product rounds it (its refinery
    // at half its hit points takes 2 a step, reference/refinery's log; OpenDUNE's plain division gives 1)
    let step = FixedPoint.mul(FixedPoint.div(info.hitpoints, s.hp), 3)
    if (u.spice < step) step = u.spice
    if (u.spice !== 0 && step < 1) step = 1
    if (step === 0) return 0
    const house = battle.houses.get(s.house)!
    // Storage full: the harvester waits inside with its load until there is room (the remake's: the original refines
    // on and the spice is lost)
    if (house.capacity !== undefined && house.credits >= house.capacity) {
      e.delay = 6
      return 1
    }
    let credits = 7
    if (this.production.computerRules(battle, s)) credits += (battle.random.next() % 4) - 1
    credits *= step
    house.credits += credits
    house.harvested += credits
    u.spice -= step
    e.delay = 6
    return 1
  }

  /** A structure's top-left corner (its position, 256ths of a tile), as the original measures a turret's distances from. */
  static corner (s: Structure): Position {
    return { x: (s.tile & 63) << 8, y: (s.tile >> 6) << 8 }
  }

  /**
   * A turret's target (OpenDUNE's Script_Structure_FindTargetUnit): a unit of a house it is not allied with that its
   * house has seen (an ornithopter seen or not), nearer than peek 0 (three times that for an ornithopter); the last
   * such unit, as the original's (its search keeps the first distance, so it finds the last in range, not the
   * nearest). The unit's id (0 none).
   */
  findTargetUnit (e: ScriptEngine, { battle, structure: s }: StructureScriptOwner): number {
    const range = e.peek(0) & 0xffff
    const at = StructureFunctions.corner(s)
    let found = 0
    for (const u of battle.units.all()) {
      if (u.inside || u.hp <= 0 || battle.houses.allied(s.house, u.house)) continue
      const thopter = u.type === StructureFunctions.ORNITHOPTER
      if (!thopter && !battle.landscape.hasSeen(s.house, u.tile)) continue
      const d = TileMath.distance(u.x, u.y, at.x, at.y)
      if (d >= (thopter ? range * 3 : range)) continue
      found = u.id
    }
    return found
  }

  /** The unit a turret's script holds (variables and peeks keep its id), while it is there. */
  targetOf (battle: Battle, id: number): Unit | null {
    const u = id ? battle.units.get(id & 0xffff) : null
    return u && !u.inside && u.hp > 0 ? u : null
  }

  /** A turret turns an eighth towards a unit (OpenDUNE's Script_Structure_RotateTurret); 1 while it turns, else 0. */
  rotateTurret (e: ScriptEngine, { battle, structure: s }: StructureScriptOwner): number {
    const u = this.targetOf(battle, e.peek(0))
    if (!u) return 0
    const at = StructureFunctions.corner(s)
    const rotation = ((s.facing || 0) >> 5) & 7
    const needed = ((TileMath.direction(at.x, at.y, u.x, u.y) + 16) >> 5) & 7
    if (needed === rotation) return 0
    let diff = needed - rotation
    if (diff < 0) diff += 8
    s.facing = ((diff < 4 ? rotation + 1 : rotation - 1) & 7) << 5
    return 1
  }

  /** The direction (in eighths, times 32) from a turret to a unit, or where it faces (Script_Structure_GetDirection). */
  direction (e: ScriptEngine, { battle, structure: s }: StructureScriptOwner): number {
    const u = this.targetOf(battle, e.peek(0))
    if (!u) return (((s.facing || 0) >> 5) & 7) << 5
    const at = StructureFunctions.corner(s)
    return (((TileMath.direction(at.x, at.y, u.x, u.y) + 16) >> 5) & 7) << 5
  }

  /**
   * A turret fires at its target (variable 2; OpenDUNE's Script_Structure_Fire): the rocket turret a missile (30
   * damage) at a unit 3 tiles off or more, else a bullet (20), from its middle; the wait after, a launcher's reload or
   * a tank's, by the game speed (0 with no target).
   */
  fire (e: ScriptEngine, { battle, structure: s }: StructureScriptOwner): number {
    const u = this.targetOf(battle, e.variables[2])
    if (!u || !this.bullets) return 0
    const at = StructureFunctions.corner(s)
    const missile = s.type === StructureFunctions.ROCKET_TURRET && TileMath.distance(u.x, u.y, at.x, at.y) >= StructureFunctions.MISSILE_FROM
    const type = missile ? StructureFunctions.TURRET_MISSILE : StructureFunctions.BULLET
    const reload = this.catalogue.unit(missile ? StructureFunctions.LAUNCHER : StructureFunctions.TANK).fireDelay
    const from = { x: at.x + 0x80, y: at.y + 0x80 }
    this.bullets.fire(battle, { type, house: s.house, from, to: { x: u.x, y: u.y }, damage: missile ? StructureFunctions.MISSILE_DAMAGE : StructureFunctions.BULLET_DAMAGE, target: u, fromStructure: true })
    battle.emit({ name: 'shot', data: { from, to: { x: u.x, y: u.y }, bullet: type, sound: this.catalogue.unit(missile ? StructureFunctions.LAUNCHER : StructureFunctions.TANK).bulletSound || 0 } })
    return this.speed ? this.speed.adjust(reload, 1, 0xffff, true) : reload
  }

  /** A destroyed structure's explosions, one over each of its tiles (Script_Structure_Explode), for the pages. */
  explode (e: ScriptEngine, { battle, structure: s }: StructureScriptOwner): number {
    battle.emit({ name: 'exploding', data: { structure: s.id, type: s.type, tile: s.tile } })
    return 0
  }

  /**
   * A destroyed structure gone (Script_Structure_Destroy, the Amiga's $2946a): off the map, its rubble left; on each
   * of its tiles, when a random byte is under its spawn chance, a soldier comes out facing a random way, with its hit
   * points' share (random | 3) of 256; the computer's attack, a person's are told to move (to a tile by theirs). The
   * player hears "House Structure is destroyed."
   */
  destroy (e: ScriptEngine, { battle, structure: s }: StructureScriptOwner): number {
    const si = this.catalogue.structure(s.type)
    const tiles = s.tiles
    battle.structures.remove(battle, s)
    const soldier = this.catalogue.unit(StructureFunctions.SOLDIER)
    const human = !this.production.computerRules(battle, s)
    for (const t of tiles) {
      if (battle.random.next() >= si.spawnChance) continue
      if (battle.units.at(t)) continue
      const facing = battle.random.next()
      const hp = FixedPoint.mul(soldier.hitpoints, battle.random.next() | 3)
      const u = battle.units.create(battle, { type: StructureFunctions.SOLDIER, house: s.house, tile: t, facing, hp, action: human ? StructureFunctions.MOVE : StructureFunctions.ATTACK })
      if (u && human) battle.units.mover.go(battle, u, t)
    }
    const to = this.production.to(battle, s.house)
    if (human && to) {
      const house = (this.catalogue.houses[s.house] || { name: '' }).name || ''
      const text = house + ' ' + (battle.strings[si.stringIdFull] || si.name) + ' ' + (battle.strings[StructureFunctions.IS_DESTROYED] || 'is destroyed.')
      battle.emit({ name: 'message', data: { text, importance: 0 }, to })
    }
    return 0
  }

  /**
   * The unit inside put out: a harvester from a refinery on the free tile around it nearest spice, to harvest again;
   * a repaired one from a repair facility beside it; the structure idle.
   */
  release (battle: Battle, s: Structure): number {
    const u = battle.units.get(s.docked)
    const harvester = !!u && u.type === StructureFunctions.HARVESTER
    const position = this.freePosition(battle, s, harvester)
    if (!u || position < 0) return 0
    const facing = TileMath.direction(...TileMath.corner(s.tile), ...TileMath.centre(position)) & 0xe0
    battle.units.leave(battle, u, position, facing)
    // A harvester goes back to harvesting; another (out of the repair facility) to its house's default
    const ui = this.catalogue.unit(u.type)
    u.action = harvester ? 5 : this.production.computerRules(battle, s) ? ui.actionAI : ui.actionsPlayer[3]
    u.dock = 0
    s.docked = 0
    battle.structures.setState(battle, s, Structure.IDLE)
    return 1
  }

  /**
   * A free tile around a structure (OpenDUNE's Structure_FindFreePosition), from a random place in its ring: in the
   * playable area, not a wall or mountain, with no unit or structure; for a harvester, the one nearest spice within
   * 10 tiles (-1 none).
   */
  freePosition (battle: Battle, s: Structure, forSpice = false): number {

    const ring = StructureLayout.AROUND[s.layout]
    const spice = forSpice ? battle.spice.search(battle, s.tile, 10) : 0
    let best = -1
    let bestDistance = 0
    let i = battle.random.next() & 0xf
    for (let j = 0; j < 16; j++, i = (i + 1) & 0xf) {
      if (i >= ring.length) continue
      const t = s.tile + ring[i]
      if (!this.production.location.inside(battle, t)) continue
      const kind = battle.landscape.kind(t)
      if (kind === 11 || kind === 6 || kind === 7) continue
      if (battle.units.at(t) || battle.structures.at(t)) continue
      if (!forSpice) return t
      const d = MapGrid.distance(t, spice)
      if (bestDistance === 0 || d < bestDistance) {
        best = t
        bestDistance = d
      }
    }
    return best
  }
}
