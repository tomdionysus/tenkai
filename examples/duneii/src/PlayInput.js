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

import { Hotspots } from '../../../index.js'
import { Widgets } from './Widgets.js'
import { Interaction } from './Interaction.js'
import { PlacingMarks } from './PlacingMarks.js'

export class PlayInput {
  /**
   * @param {object} options
   * @param {DuneClient} options.game The engine: its mouse events and where they happened
   * @param {Layout} options.layout
   * @param {IndexedTileMap} options.map The view: the cell a point is on
   * @param {MapView} options.mapView The box's corners in the map's pixels
   * @param {Radar} options.radar
   * @param {Widgets} options.widgets The top bar's buttons
   * @param {PanelButtons} options.buttons The sidebar's buttons, bound here
   * @param {Battle} options.battle
   * @param {Orders} options.orders
   * @param {Interaction} options.interaction
   * @param {Selection} options.selection
   * @param {HintPolicy} options.hints A selected structure's hint
   * @param {Announcer} options.announcer A selected unit's name
   * @param {GameSounds} options.sounds Unlocked by the first click
   * @param {OptionsScreen} options.options
   * @param {MentatHelpScreen} options.mentat
   * @param {UnitSprites} options.unitSprites Where the units are drawn (the box)
   * @param {object[]} options.structures The structure table
   */
  constructor ({ game, layout, map, mapView, radar, widgets, buttons, battle, orders, interaction, selection, hints, announcer, sounds, options, mentat, unitSprites, structures }) {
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
  static get HOUSE_LETTERS () { return { 0: 'H', 1: 'A', 2: 'O' } }
  static get LEFT () { return 0 }

  /** Whether a point is on the map (not on the sidebar's parts over it). */
  onMap (x, y) {
    return this.map.cellAt(x, y) !== null && !this.layout.overInset(x, y)
  }

  /** Where an event happened, not where the pointer is now (the engine passes its events on at its next step). */
  at (engine, e) {
    return e ? this.game.pointAt(e) : { x: engine.mouseX, y: engine.mouseY }
  }

  down (engine, e) {
    this.sounds.unlock()
    // Only the left button clicks (the right held drags the map: DuneClient)
    if (e && e.button !== PlayInput.LEFT) return
    const { x, y } = this.at(engine, e)
    // A press on the map with no order waiting may start a box round units
    const boxing = this.battle.fighting && this.interaction.idle && this.onMap(x, y)
    this.hotspots.click(x, y)
    this.interaction.box = boxing ? { x0: x, y0: y, x1: x, y1: y } : null
  }

  move (engine, e) {
    const box = this.interaction.box
    if (!box) return
    // Let go off the canvas: the box ends where the pointer came back
    if (e && !(e.buttons & 1)) return this.endBox()
    const p = this.at(engine, e)
    box.x1 = p.x
    box.y1 = p.y
  }

  up (engine, e) {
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
  openMentat () {
    const c = this.battle.campaign || {}
    this.mentat.open(PlayInput.HOUSE_LETTERS[this.battle.house] || 'H', c.mission || 1, c.pictures ? c.pictures.briefing : null)
  }

  /** A click on the radar: an order waiting for its target goes there (the view stays); else the view centres there. */
  radarClick (x, y) {
    const t = this.radar.tileAt(x, y, this.map)
    if (!t) return
    if (this.interaction.targeting !== null) return this.targetAt((t.y << 6) | t.x)
    this.map.centreOn(t.x, t.y)
  }

  mapClick (x, y) {
    if (!this.battle.state) return
    const cell = this.map.cellAt(x, y)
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
  placeAt (cell, tile) {
    const i = this.interaction
    const yard = this.battle.structure(i.placing)
    if (!yard || !yard.linked) return i.stopPlacing()
    i.placedAt = { cell, size: this.structures[yard.linked.type].size }
    this.orders.send({ order: 'place', structure: i.placing, tile })
    i.stopPlacing()
  }

  /** The waiting order given its target. */
  targetAt (tile) {
    const i = this.interaction
    if (this.selection.units.length) this.orders.send({ order: 'action', units: this.selection.units, action: i.targeting, tile })
    i.untarget()
  }

  /** What is on the tile selected: a unit announced, the house's own structure's hint. */
  selectAt (tile) {
    const state = this.battle.state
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
  endBox () {
    const b = this.interaction.box
    this.interaction.box = null
    if (!PlacingMarks.isBox(b) || !this.battle.state) return
    const a = this.mapView.toMap(Math.min(b.x0, b.x1), Math.min(b.y0, b.y1))
    const z = this.mapView.toMap(Math.max(b.x0, b.x1), Math.max(b.y0, b.y1))
    const house = this.battle.house
    const units = this.battle.units
    const ids = []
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
