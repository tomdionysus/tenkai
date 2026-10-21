// The mouse in a battle: the engine's presses, moves and releases to what they mean on the play screen. The
// hotspots: the radar (an order's target, or the view centred), the top bar's Options and Mentat, the sidebar's
// buttons, and the map. A click on the map does what the player is doing (Interaction): the Death Hand's target
// while the palace waits for one, the structure placed, the target of an order waiting for one, or else a
// selection, as the original's: the house's own unit or any structure there (its hint only for the house's own),
// or else another house's unit (to see its health), and moves nothing without the Move button; on empty ground it
// lets go of what was selected (the remake's: the original keeps it). A press on the map with no order waiting,
// dragged out, is a box: let go, the house's own units inside it (where they are drawn) are selected together
// (the remake's; the original selects one at a time), nothing inside leaving the selection as it was. The engine
// gives a click to the screen on top (a hint, the factory window) first; the rest come here. The first click lets
// the sound play.

import { Hotspots } from '../../../index.ts'
import { Widgets } from './Widgets.ts'
import { Interaction } from './Interaction.ts'
import { PlacingMarks } from './PlacingMarks.ts'
import type { GameEngine, IndexedTileMap } from '../../../index.ts'
import type { CampaignSnapshot, StructureInfo } from '../common/types.ts'
import type { Announcer } from './Announcer.ts'
import type { Battle } from './Battle.ts'
import type { DuneClient } from './DuneClient.ts'
import type { GameSounds } from './GameSounds.ts'
import type { HintPolicy } from './HintPolicy.ts'
import type { Cell } from './Interaction.ts'
import type { Layout } from './Layout.ts'
import type { MapView } from './MapView.ts'
import type { MentatHelpScreen } from './MentatHelpScreen.ts'
import type { OptionsScreen } from './OptionsScreen.ts'
import type { Orders } from './Orders.ts'
import type { PanelButtons } from './PanelButtons.ts'
import type { Radar } from './Radar.ts'
import type { Selection } from './Selection.ts'
import type { UnitSprites } from './UnitSprites.ts'

/** The options of a {@link PlayInput}. */
export interface PlayInputOptions {
  game: DuneClient
  layout: Layout
  map: IndexedTileMap
  mapView: MapView
  radar: Radar
  widgets: Widgets
  buttons: PanelButtons
  battle: Battle
  orders: Orders
  interaction: Interaction
  selection: Selection
  hints: HintPolicy
  announcer: Announcer
  sounds: GameSounds
  options: OptionsScreen
  mentat: MentatHelpScreen
  unitSprites: UnitSprites
  structures: StructureInfo[]
}

export class PlayInput {
  declare game: DuneClient
  declare layout: Layout
  declare map: IndexedTileMap
  declare mapView: MapView
  declare radar: Radar
  declare battle: Battle
  declare orders: Orders
  declare interaction: Interaction
  declare selection: Selection
  declare hints: HintPolicy
  declare announcer: Announcer
  declare sounds: GameSounds
  declare mentat: MentatHelpScreen
  declare unitSprites: UnitSprites
  declare structures: StructureInfo[]
  declare hotspots: Hotspots

  /**
   * @param options
   * @param options.game The engine: its mouse events and where they happened
   * @param options.layout
   * @param options.map The view: the cell a point is on
   * @param options.mapView The box's corners in the map's pixels
   * @param options.radar
   * @param options.widgets The top bar's buttons
   * @param options.buttons The sidebar's buttons, bound here
   * @param options.battle
   * @param options.orders
   * @param options.interaction
   * @param options.selection
   * @param options.hints A selected structure's hint
   * @param options.announcer A selected unit's name
   * @param options.sounds Unlocked by the first click
   * @param options.options
   * @param options.mentat
   * @param options.unitSprites Where the units are drawn (the box)
   * @param options.structures The structure table
   */
  constructor ({ game, layout, map, mapView, radar, widgets, buttons, battle, orders, interaction, selection, hints, announcer, sounds, options, mentat, unitSprites, structures }: PlayInputOptions) {
    this.game = game
    this.layout = layout
    this.map = map
    this.mapView = mapView
    this.radar = radar
    this.battle = battle
    this.orders = orders
    this.interaction = interaction
    this.selection = selection
    this.hints = hints
    this.announcer = announcer
    this.sounds = sounds
    this.mentat = mentat
    this.unitSprites = unitSprites
    this.structures = structures
    this.hotspots = new Hotspots()
    this.hotspots.add({ contains: (x, y) => this.radar.tileAt(x, y, this.map) !== null, onClick: (spot, x, y) => this.radarClick(x, y) })
    this.hotspots.add({ box: () => widgets.rect(Widgets.OPTIONS), enabled: () => battle.fighting, onClick: () => options.show() })
    this.hotspots.add({ box: () => widgets.rect(Widgets.MENTAT), enabled: () => battle.fighting && battle.house !== null, onClick: () => this.openMentat() })
    buttons.bind(this.hotspots)
    this.hotspots.add({ contains: (x, y) => this.onMap(x, y), onClick: (spot, x, y) => this.mapClick(x, y) })
    game.addEventListener('mousedown', ({ detail: e }) => this.down(game, e))
    game.addEventListener('mousemove', ({ detail: e }) => this.move(game, e))
    game.addEventListener('mouseup', ({ detail: e }) => this.up(game, e))
  }

  // Each house's letter in its files' names (Harkonnen, Atreides, Ordos)
  static get HOUSE_LETTERS (): Record<number, string> { return { 0: 'H', 1: 'A', 2: 'O' } }
  static get LEFT () { return 0 }

  /** Whether a point is on the map (not on the sidebar's parts over it). */
  onMap (x: number, y: number): boolean {
    return this.map.cellAt(x, y) !== null && !this.layout.overInset(x, y)
  }

  /** Where an event happened, not where the pointer is now (the engine passes its events on at its next step). */
  at (engine: GameEngine, e: MouseEvent | null | undefined): { x: number, y: number } {
    return e ? this.game.pointAt(e) : { x: engine.mouseX, y: engine.mouseY }
  }

  down (engine: GameEngine, e: MouseEvent | null | undefined): void {
    this.sounds.unlock()
    // Only the left button clicks (the right held drags the map: DuneClient)
    if (e && e.button !== PlayInput.LEFT) return
    const { x, y } = this.at(engine, e)
    // A press on the map with no order waiting may start a box round units
    const boxing = this.battle.fighting && this.interaction.idle && this.onMap(x, y)
    this.hotspots.click(x, y)
    this.interaction.box = boxing ? { x0: x, y0: y, x1: x, y1: y } : null
  }

  move (engine: GameEngine, e: MouseEvent | null | undefined): void {
    const box = this.interaction.box
    if (!box) return
    // Let go off the canvas: the box ends where the pointer came back
    if (e && !(e.buttons & 1)) return this.endBox()
    const p = this.at(engine, e)
    box.x1 = p.x
    box.y1 = p.y
  }

  up (engine: GameEngine, e: MouseEvent | null | undefined): void {
    this.sounds.unlock()
    const box = this.interaction.box
    if (!box || (e && e.button !== PlayInput.LEFT)) return
    if (e) {
      const p = this.game.pointAt(e)
      box.x1 = p.x
      box.y1 = p.y
    }
    this.endBox()
  }

  /** The Mentat's help for the player's house and the campaign's mission. */
  openMentat (): void {
    const c: Partial<CampaignSnapshot> = this.battle.campaign || {}
    this.mentat.open(PlayInput.HOUSE_LETTERS[this.battle.house as number] || 'H', c.mission || 1, c.pictures ? c.pictures.briefing : null)
  }

  /** A click on the radar: an order waiting for its target goes there (the view stays); else the view centres there. */
  radarClick (x: number, y: number): void {
    const t = this.radar.tileAt(x, y, this.map)
    if (!t) return
    if (this.interaction.targeting !== null) return this.targetAt((t.y << 6) | t.x)
    this.map.centreOn(t.x, t.y)
  }

  mapClick (x: number, y: number): void {
    if (!this.battle.state) return
    // Clicked on the map: a cell of it
    const cell = this.map.cellAt(x, y) as Cell
    const tile = (cell.y << 6) | cell.x
    const palace = this.battle.missilePalace()
    if (palace) return this.orders.send({ order: 'missile', structure: palace.id, tile })
    switch (this.interaction.mode) {
      case Interaction.PLACING: return this.placeAt(cell, tile)
      case Interaction.TARGETING: return this.targetAt(tile)
      default: return this.selectAt(tile)
    }
  }

  /** The structure placed on the tile (the server says whether it may be). */
  placeAt (cell: Cell, tile: number): void {
    const i = this.interaction
    if (i.placing === null) return i.stopPlacing()
    const yard = this.battle.structure(i.placing)
    if (!yard || !yard.linked) return i.stopPlacing()
    i.placedAt = { cell, size: this.structures[yard.linked.type].size }
    this.orders.send({ order: 'place', structure: i.placing, tile })
    i.stopPlacing()
  }

  /** The waiting order given its target. */
  targetAt (tile: number): void {
    const i = this.interaction
    if (this.selection.units.length && i.targeting !== null) this.orders.send({ order: 'action', units: this.selection.units, action: i.targeting, tile })
    i.untarget()
  }

  /** What is on the tile selected: a unit announced, the house's own structure's hint. */
  selectAt (tile: number): void {
    const state = this.battle.state
    if (!state) return
    const house = this.battle.house
    if (!this.selection.pick(state, tile, house)) {
      this.selection.clear()
      return
    }
    if (this.selection.units.length) return this.announcer.selected(this.battle.unit(this.selection.units[0]))
    const s = this.selection.structure !== null ? this.battle.structure(this.selection.structure) : null
    if (s && s.house === house) this.hints.selected(s)
  }

  /** The box let go: the house's own units inside it selected, when it was dragged out far enough to be a box. */
  endBox (): void {
    const b = this.interaction.box
    this.interaction.box = null
    if (!PlacingMarks.isBox(b) || !this.battle.state) return
    const a = this.mapView.toMap(Math.min(b.x0, b.x1), Math.min(b.y0, b.y1))
    const z = this.mapView.toMap(Math.max(b.x0, b.x1), Math.max(b.y0, b.y1))
    const house = this.battle.house
    const units = this.battle.units
    const ids: number[] = []
    for (const id of Object.keys(units)) {
      const u = units[id]
      if (u.house !== house || u.inside) continue
      const e = this.unitSprites.entity(Number(id))
      if (e && e.x >= a.x && e.x <= z.x && e.y >= a.y && e.y <= z.y) ids.push(Number(id))
    }
    if (!ids.length) return
    this.selection.units = ids
    this.selection.structure = null
  }
}
