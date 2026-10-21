// What the sidebar's panel offers for what is selected, and what a press does (the original's widgets: OpenDUNE's
// GUI_Widget_ActionPanel_Draw and the action table): for a unit, its order buttons (8-11), only the orders every
// selected unit can be given, each sent at once or waiting for its target on the map; for a structure that
// builds, the box (5) whose state is the original's production string (Build it, %d%% done, On hold, Place it,
// Completed, Upgrading), which a press acts on as the original's button does (start, hold, go on, place,
// upgrade); for the player's structure the button under its picture (widget 4): Upgrading while it upgrades,
// else Repair (Repairing while it mends) when damaged, else Upgrade when an upgrade waits; the palace's weapon when
// ready; Cancel while placing. The letters press the buttons by their names' first letters, R the Repair button.
// The panel only asks: the server decides what may be built and what an order does. The buttons are hotspots of
// the play screen's; the drawing is PanelPainter's.

import type { Hotspots } from '../../../index.ts'
import type { ActionInfo, ObjectInfo, StructureInfo, StructureSnapshot, UnitInfo, UnitSnapshot } from '../common/types.ts'
import { Widgets } from './Widgets.ts'
import type { Battle } from './Battle.ts'
import type { FactoryWindow } from './FactoryWindow.ts'
import type { Interaction } from './Interaction.ts'
import type { Orders } from './Orders.ts'
import type { Selection } from './Selection.ts'

/** The options of {@link PanelButtons}. */
export interface PanelButtonsOptions {
  widgets: Widgets
  selection: Selection
  orders: Orders
  interaction: Interaction
  battle: Battle
  factory: FactoryWindow
  units: UnitInfo[]
  structures: StructureInfo[]
  actions: ActionInfo[]
  strings: string[]
}

export class PanelButtons {
  declare widgets: Widgets
  declare selection: Selection
  declare orders: Orders
  declare interaction: Interaction
  declare battle: Battle
  declare factory: FactoryWindow
  declare units: UnitInfo[]
  declare structures: StructureInfo[]
  declare actions: ActionInfo[]
  declare strings: string[]

  /**
   * @param options
   * @param options.widgets
   * @param options.selection
   * @param options.orders
   * @param options.interaction Placing, targeting
   * @param options.battle The latest state
   * @param options.factory Opened for a yard or factory
   * @param options.units The unit table
   * @param options.structures The structure table
   * @param options.actions The action table
   * @param options.strings DUNE.ENG
   */
  constructor ({ widgets, selection, orders, interaction, battle, factory, units, structures, actions, strings }: PanelButtonsOptions) {
    this.widgets = widgets
    this.selection = selection
    this.orders = orders
    this.interaction = interaction
    this.battle = battle
    this.factory = factory
    this.units = units
    this.structures = structures
    this.actions = actions
    this.strings = strings
  }

  // DUNE.ENG's strings the panel shows (actions are 1 + their number)
  static get PLACE_IT () { return 38 }
  static get COMPLETED () { return 39 }
  static get ON_HOLD () { return 40 }
  static get BUILD_IT () { return 41 }
  static get DONE () { return 46 }
  static get UPGRADING_DONE () { return 144 }
  static get REPAIR () { return 34 }
  static get REPAIRING () { return 35 }
  static get UPGRADE () { return 142 }
  static get UPGRADING () { return 143 }
  // The key for a structure's Repair button
  static get REPAIR_KEY () { return 'r' }
  static get CONSTRUCTION_YARD () { return 8 }
  static get PALACE () { return 2 }
  static get STARPORT () { return 11 }
  // The action table's selection type of the orders that ask for a target on the map (Attack, Move, Harvest); the
  // others act at once. Retreat asks for one too until UNIT.EMC's retreat is translated (the server moves there).
  static get TARGET () { return 1 }
  static get RETREAT () { return 2 }
  // The top of the name widget taken while placing (a click there does nothing on the map)
  static get NAME_HEIGHT () { return 82 }

  get house (): number | null {
    return this.battle.house
  }

  /** The panel's buttons, added to the play screen's hotspots. */
  bind (hotspots: Hotspots): void {
    const w = this.widgets
    const i = this.interaction
    const box = (n: number) => () => w.rect(n)
    hotspots.add({ box: box(Widgets.CANCEL), enabled: () => i.placing !== null, onClick: () => i.stopPlacing() })
    hotspots.add({ box: () => ({ ...w.rect(Widgets.NAME), height: Math.min(w.rect(Widgets.NAME).height, PanelButtons.NAME_HEIGHT) }), enabled: () => i.placing !== null, onClick: () => {} })
    Widgets.ORDERS.forEach((n, k) => hotspots.add({ box: box(n), enabled: () => this.unitSelected(), onClick: () => this.orderButton(k) }))
    hotspots.add({ box: box(Widgets.PICTURE), enabled: () => this.structureSelected(), onClick: () => this.factory.show(this.selected()) })
    // The palace's button, while its weapon is ready
    hotspots.add({ box: box(Widgets.ITEM_PICTURE), enabled: () => this.palaceReady(), onClick: () => this.orders.send({ order: 'special', structure: this.selected()!.id }) })
    hotspots.add({ box: box(Widgets.ITEM_PICTURE), enabled: () => this.structureSelected(), onClick: () => this.act() })
    hotspots.add({ box: box(Widgets.REPAIR), enabled: () => i.placing === null && this.repairButton() !== null, onClick: () => this.actionButton() })
  }

  /** The player's palace selected, its special weapon ready (its countdown out, no missile waiting for a target). */
  palaceReady (): boolean {
    const s = this.selected()
    return !!s && s.type === PanelButtons.PALACE && s.house === this.house && !s.countDown && !s.missileUntil && this.interaction.placing === null
  }

  /**
   * The button under the selected structure's picture, the player's own structure's: Upgrading (pressed) while it
   * upgrades; else, below its full hit points, Repair, or Repairing (pressed) while it mends; else Upgrade when an
   * upgrade waits; null when none.
   */
  repairButton (): number | null {
    const s = this.selected()
    if (!s || s.house !== this.house) return null
    const info = this.structures[s.type]
    if (!info) return null
    if (s.upgrading) return PanelButtons.UPGRADING
    if (s.hp < info.hitpoints) return s.repairing ? PanelButtons.REPAIRING : PanelButtons.REPAIR
    return s.upgradeTimeLeft ? PanelButtons.UPGRADE : null
  }

  /** The button under the picture pressed: Repair's order, or Upgrade's. */
  actionButton (): void {
    const s = this.selected()
    const button = this.repairButton()
    if (!s || button === null) return
    this.orders.send({ order: button === PanelButtons.REPAIR || button === PanelButtons.REPAIRING ? 'repair' : 'upgrade', structure: s.id })
  }

  unitSelected (): boolean {
    return this.selection.units.length > 0 && this.battle.unit(this.selection.units[0]) !== null
  }

  /** A yard or factory of the player's is selected (the server publishes what such structures may build). */
  structureSelected (): boolean {
    const s = this.selected()
    return !!s && !!s.options && s.house === this.house
  }

  /** The selected structure's state, or null. */
  selected (): StructureSnapshot | null {
    return this.selection.structure !== null ? this.battle.structure(this.selection.structure) : null
  }

  /** The first selected unit's state, or null. */
  selectedUnit (): UnitSnapshot | null {
    return this.unitSelected() ? this.battle.unit(this.selection.units[0]) : null
  }

  /** The selected units' states (those still there). */
  selectedUnits (): UnitSnapshot[] {
    return this.selection.units.map((id) => this.battle.unit(id)).filter((u): u is UnitSnapshot => Boolean(u))
  }

  /**
   * The orders the panel offers for the selected units: the first one's (its buttons' order) that every one of them
   * can be given, so a group shows only what all of it can do.
   */
  orderOptions (): number[] {
    const units = this.selectedUnits()
    // Another house's unit (clicked on to see it) takes no orders
    if (!units.length || units.some((u) => u.house !== this.house)) return []
    const each = units.map((u) => this.units[u.type].actionsPlayer)
    return each[0].filter((a) => each.every((list) => list.includes(a)))
  }

  /** An order button pressed: an order at once, or targeting for one. */
  orderButton (k: number): void {
    const u = this.selectedUnit()
    const action = this.orderOptions()[k]
    if (action === undefined || !u) return
    if (this.targeted(action)) this.interaction.target(action)
    else this.orders.send({ order: 'action', units: this.selection.units, action, tile: u.tile })
  }

  /** Whether an order asks for a target on the map (the original's action table), or acts at once. */
  targeted (action: number): boolean {
    const info = this.actions[action]
    return action === PanelButtons.RETREAT || (!!info && info.selectionType === PanelButtons.TARGET)
  }

  /**
   * A key for the selection: for a unit's orders, the button whose order's name starts with it; for the player's
   * damaged structure, R its Repair button (repairing, or stopping it). Whether there was one.
   */
  shortcut (key: string): boolean {
    if (!this.unitSelected()) {
      const button = this.repairButton()
      if (key.toLowerCase() !== PanelButtons.REPAIR_KEY || (button !== PanelButtons.REPAIR && button !== PanelButtons.REPAIRING)) return false
      this.actionButton()
      return true
    }
    const actions = this.orderOptions()
    const k = actions.findIndex((a) => (this.strings[a + 1] || '').toLowerCase().startsWith(key.toLowerCase()))
    if (k < 0) return false
    this.orderButton(k)
    return true
  }

  /** What the structure's button says now (the original's production string), by DUNE.ENG number. */
  status (s: StructureSnapshot): number {
    if (s.upgrading) return PanelButtons.UPGRADING_DONE
    if (!s.linked) return PanelButtons.BUILD_IT
    if (s.onHold) return PanelButtons.ON_HOLD
    if (s.countDown !== 0) return PanelButtons.DONE
    return s.type === PanelButtons.CONSTRUCTION_YARD ? PanelButtons.PLACE_IT : PanelButtons.COMPLETED
  }

  /** How far production is, as the original counts it: 100 x (build time - countdown rounded up) / build time. */
  percent (s: StructureSnapshot): number {
    const info = this.infoOf(s, s.linked ? s.linked.type : s.objectType)
    if (!info) return 0
    return Math.floor(100 * (info.buildTime - Math.ceil(s.countDown / 256)) / info.buildTime)
  }

  /** The button, as the original's: start what is chosen, hold, go on, or place what is ready. */
  act (): void {
    const s = this.selected()
    if (!s || s.type === PanelButtons.STARPORT) return
    switch (this.status(s)) {
      case PanelButtons.BUILD_IT: return this.orders.send({ order: 'build', structure: s.id })
      case PanelButtons.DONE: return this.orders.send({ order: 'hold', structure: s.id })
      case PanelButtons.ON_HOLD: return this.orders.send({ order: 'resume', structure: s.id })
      case PanelButtons.PLACE_IT: return this.interaction.startPlacing(s.id)
      case PanelButtons.UPGRADING_DONE: return this.orders.send({ order: 'upgrade', structure: s.id })
      default:
    }
  }

  /** The info of what a structure builds: a structure's for a yard, a unit's for the others. */
  infoOf (s: StructureSnapshot, type: number): StructureInfo | UnitInfo | undefined {
    return s.type === PanelButtons.CONSTRUCTION_YARD ? this.structures[type] : this.units[type]
  }

  /** A thing's short name (the table's abbreviation string, Const. Yard), as the panel shows it. */
  nameOf (info: ObjectInfo): string {
    return this.strings[info.stringIdAbbrev] || info.name
  }
}
