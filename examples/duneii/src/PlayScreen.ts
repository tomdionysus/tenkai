// The play screen, for the latest state the server sent, built of Tenkai's scenes: the battlefield a TiledScene
// (MapView: the ground and the shroud, with the structures, units, shots and explosions as entities between them,
// the units moving smoothly between the server's ticks: MapStage), and over it the house's frame, panel, radar and
// top bar drawn in palette numbers on the panels' IndexedScene (a copper's palette bands down the screen). Hints and
// the factory window are Tenkai Screens over it. The mouse is PlayInput's, the keys Keyboard's, the server's events
// BattleEvents', the marks over the map PlacingMarks'; this is the order of things: what steps, what draws, what a
// new battle resets. It steps on the engine's steps: the original's GUI ticks. Its parts are built by
// ClientAssembly and given to it.

import { MapCanvases } from './MapCanvases.ts'
import type { IndexedSurface, IndexedTileMap, Input, Shake } from '../../../index.ts'
import type { DuneState } from '../common/types.ts'
import type { Battle } from './Battle.ts'
import type { Display } from './Display.ts'
import type { DuneClient } from './DuneClient.ts'
import type { FactoryWindow } from './FactoryWindow.ts'
import type { HintPolicy } from './HintPolicy.ts'
import type { Interaction } from './Interaction.ts'
import type { Keyboard } from './Keyboard.ts'
import type { Layout } from './Layout.ts'
import type { MapStage } from './MapStage.ts'
import type { MapView } from './MapView.ts'
import type { PanelPainter } from './PanelPainter.ts'
import type { Radar } from './Radar.ts'
import type { ScreenFrame } from './ScreenFrame.ts'
import type { Selection } from './Selection.ts'
import type { TopBar } from './TopBar.ts'

/** The parts of a {@link PlayScreen}. */
export interface PlayScreenParts {
  game: DuneClient
  layout: Layout
  display: Display | null
  battle: Battle
  interaction: Interaction
  selection: Selection
  map: IndexedTileMap
  mapView: MapView
  stage: MapStage
  frame: ScreenFrame
  shake: Shake
  top: TopBar
  panel: PanelPainter
  radar: Radar
  factory: FactoryWindow
  hints: HintPolicy
  keyboard: Keyboard
}

export class PlayScreen {
  declare game: DuneClient
  declare layout: Layout
  declare display: Display | null
  declare battle: Battle
  declare interaction: Interaction
  declare selection: Selection
  declare map: IndexedTileMap
  declare mapView: MapView
  declare stage: MapStage
  declare frame: ScreenFrame
  declare shake: Shake
  declare top: TopBar
  declare panel: PanelPainter
  declare radar: Radar
  declare factory: FactoryWindow
  declare hints: HintPolicy
  declare keyboard: Keyboard
  declare ticks: number

  /**
   * @param parts
   * @param parts.game The engine (its scale, the screen on top)
   * @param parts.layout
   * @param parts.display The map's zoom
   * @param parts.battle The latest state
   * @param parts.interaction What the player is doing on the map
   * @param parts.selection
   * @param parts.map Which part of the map shows, and where
   * @param parts.mapView The map's scenes (their zoom)
   * @param parts.stage The map's scenes brought up to date
   * @param parts.frame The house's frame round the map
   * @param parts.shake
   * @param parts.top
   * @param parts.panel The sidebar's panel
   * @param parts.radar
   * @param parts.factory What the starport's window has spent
   * @param parts.hints
   * @param parts.keyboard
   */
  constructor ({ game, layout, display, battle, interaction, selection, map, mapView, stage, frame, shake, top, panel, radar, factory, hints, keyboard }: PlayScreenParts) {
    this.game = game
    this.layout = layout
    this.display = display
    this.battle = battle
    this.interaction = interaction
    this.selection = selection
    this.map = map
    this.mapView = mapView
    this.stage = stage
    this.frame = frame
    this.shake = shake
    this.top = top
    this.panel = panel
    this.radar = radar
    this.factory = factory
    this.hints = hints
    this.keyboard = keyboard
    this.ticks = 0
  }

  get state (): DuneState | null {
    return this.battle.state
  }

  get house (): number | null {
    return this.battle.house
  }

  get fighting (): boolean {
    return this.battle.fighting
  }

  /** Whether the pointer should be a crosshair: an order waits for its target, or the palace for the missile's. */
  get aiming (): boolean {
    return this.interaction.targeting !== null || this.battle.missilePalace() !== null
  }

  /**
   * The least map zoom (screen pixels to a map pixel) at which the map's playable part still fills the map's window
   * across and down: zoomed out no further, the map is never smaller on the screen than its space.
   */
  leastMapZoom (): number {
    const l = this.map.limits
    const w = this.layout.map
    const T = MapCanvases.TILE
    return Math.ceil(Math.max(w.width / (T * l.width), w.height / (T * l.height)) * this.game.scale - 1e-9)
  }

  /** The layout changed (the window was resized, a zoom turned): the map's window and its tiles' size follow. */
  resized (): void {
    const zoom = this.display ? this.display.mapZoom(this.game.scale, this.leastMapZoom()) : 1
    this.map.window = this.layout.map
    this.map.tileWidth = this.map.tileHeight = MapCanvases.TILE * zoom
    this.mapView.zoom = zoom
    this.map.scrollBy(0, 0)
  }

  /** Joined: a battle already being fought begins at once. */
  welcome (): void {
    if (this.fighting) this.begin()
  }

  /**
   * A battle begins: what the page kept of the last one goes, the view starts where the scenario says (its
   * TacticalPos), within its playable area, with the house's construction yard selected.
   */
  begin (): void {
    // Begun when the state has a battle
    const s = this.state as DuneState
    this.stage.clear()
    this.selection.clear()
    this.hints.clear()
    this.interaction.clear()
    if (s.view) {
      this.map.limit(s.view.limits)
      this.resized()
      this.map.scrollTo(s.view.x, s.view.y)
    }
    if (this.house !== null) this.selection.pickYard(s, this.house)
  }

  /** The server's tick: where things are, for drawing between ticks; what is selected still there. */
  tick (): void {
    const state = this.state
    if (!this.fighting || !state) return
    this.stage.tick()
    this.selection.keep(state)
  }

  /**
   * One step (a GUI tick): the top bar, explosions and blinks move on; unless a screen is over the play screen, the
   * keys.
   */
  update (dt: number, input: Input): void {
    this.ticks++
    const h = this.battle.mine
    // Units picked in the starport's window are paid for already, as far as the counter shows
    this.top.tick(h ? h.credits - this.factory.spent : null)
    this.stage.step()
    this.shake.step()
    if (this.game.topScreen) return
    this.keyboard.update(input, this.ticks)
  }

  /** The map hidden (between battles). */
  hide (): void {
    this.stage.show(false)
  }

  /** The panels drawn in palette numbers (see-through over the map's window), and the map's scenes brought up to date. */
  draw (frame: IndexedSurface): void {
    frame.clear()
    const state = this.state
    const house = this.house
    const ready = this.fighting && house !== null
    this.stage.show(ready)
    if (ready && house !== null) this.stage.update(house)
    this.frame.draw(frame, house === null ? 1 : house)
    this.panel.draw(frame)
    if (ready && state && house !== null) this.radar.draw(frame, state, this.map, house)
    this.top.draw(frame, state, house)
  }
}
