// The radar in the sidebar's bottom corner: a Tenkai Minimap of the map a pixel a tile, the playable part scaled up to
// fill its 64 x 64 (as the original shows the smaller maps), and the view's outline. With the radar on (an outpost and
// power enough, the server's word), each seen tile: on a full-size map (a pixel a tile) its ground's radar colour (a
// wall's or concrete's its owner's) and a unit or structure its house's (checked against the emulator's radar on a
// full-size map: every ground's colour and the houses' match); on a scaled-up one, as the original draws it (OpenDUNE's
// GUI_Widget_Viewport_DrawTile, checked against the emulator's radar), a tiny sprite a tile: its ground's (the
// landscape's spriteId, plus the scale less 2) or a unit's or structure's house's (the scale + house x 2 + 29; a
// sandworm's the scale + 53); without one, only structures (as the original's
// play screen shows the start of Atreides mission 1: black, the construction yard's dot and the outline). A click on
// it moves the view there. Going on or off, the static plays over it (RadarStatic).

import { Minimap } from '../../../index.ts'
import type { IndexedSheet, IndexedSurface, IndexedTileMap, MinimapColour, MinimapDot, Page } from '../../../index.ts'
import type { LandscapeTypes } from '../common/LandscapeTypes.ts'
import type { DuneState, LandscapeInfo } from '../common/types.ts'
import type { HouseColours } from './HouseColours.ts'
import type { Layout } from './Layout.ts'
import type { RadarStatic } from './RadarStatic.ts'

/** The options of a {@link Radar}. */
export interface RadarOptions {
  landscape: LandscapeInfo[]
  sprites: IndexedSheet
  colours: HouseColours
  layout: Layout
  static: RadarStatic
  types: LandscapeTypes
  browser: Page
}

export class Radar {
  declare landscape: LandscapeInfo[]
  declare sprites: IndexedSheet
  declare browser: Page
  declare static: RadarStatic
  declare colours: HouseColours
  declare types: LandscapeTypes
  declare layout: Layout
  declare minimap: Minimap

  /**
   * @param options
   * @param options.landscape The landscape table (radar colours, tiny sprites)
   * @param options.sprites
   * @param options.colours
   * @param options.layout
   * @param options.static The static as the radar goes on or off
   * @param options.types Which landscape type a tile is
   * @param options.browser The clock
   */
  constructor ({ landscape, sprites, colours, layout, static: radarStatic, types, browser }: RadarOptions) {
    this.landscape = landscape
    this.sprites = sprites
    this.browser = browser
    this.static = radarStatic
    this.colours = colours
    this.types = types
    this.layout = layout
    this.minimap = new Minimap({ rect: layout.radar, background: 0, outline: Radar.OUTLINE })
  }

  /** The time in seconds (the static's clock). */
  now (): number {
    return this.browser.seconds()
  }

  static get OUTLINE () { return 28 }
  // A ground whose radar colour is its owner's (walls, structures), and the sprites of the houses' and the sandworm's
  static get OWNED () { return 0xffff }
  static get HOUSE_SPRITES () { return 29 }
  static get SANDWORM_SPRITE () { return 53 }
  static get SANDWORM () { return 25 }

  draw (frame: IndexedSurface, state: DuneState, map: IndexedTileMap, house: number): void {
    this.minimap.rect = this.layout.radar
    if (this.static.draw(frame, this.layout.radar, this.now())) return
    const land = state.landscape
    // Drawn only in a battle, which has its landscape
    if (!land) return
    const seen = land.seen[house] || []
    const isSeen = (x: number, y: number): boolean => !!seen[y] && seen[y][x] === '1'
    const radar = this.on(state, house)
    // The scale: 1 on a full-size map, 2 or 3 on the scaled-up ones (the original's mapScale + 1)
    const k = this.minimap.scale(map.limits)
    const sprite = (id: number) => (surface: IndexedSurface, px: number, py: number): void => this.sprites.draw(surface, id, px, py)
    const houseOf = (owner: number): MinimapColour => (k > 1 ? sprite(k + owner * 2 + Radar.HOUSE_SPRITES) : this.colours.colour(owner))
    const dots: MinimapDot[] = []
    const dot = (tile: number, owner: number, worm?: boolean): void => {
      const x = tile & 63
      const y = tile >> 6
      if (isSeen(x, y)) dots.push({ x, y, colour: worm && k > 1 ? sprite(k + Radar.SANDWORM_SPRITE) : houseOf(owner) })
    }
    for (const s of Object.values(state.structures || {})) for (const t of s.tiles) dot(t, s.house)
    if (radar) for (const u of Object.values(state.units || {})) if (!u.inside) dot(((u.y >> 8) << 6) | (u.x >> 8), u.house, u.type === Radar.SANDWORM)
    this.minimap.draw(frame, {
      area: map.limits,
      colour: radar ? (x: number, y: number): MinimapColour | null => {
        if (!isSeen(x, y)) return null
        const t = (y << 6) | x
        const info = this.landscape[this.types.of(land.ground[t], land.kinds[t])]
        if (!info) return 0
        if (info.radarColour === Radar.OWNED) return houseOf(land.owners ? land.owners[t] : 0)
        return k > 1 ? sprite(info.spriteId + k - 2) : info.radarColour
      } : undefined,
      dots,
      view: { x: map.x, y: map.y, width: map.across, height: map.down }
    })
  }

  /** Whether the house's radar is on (the server's word: an outpost, and power enough for it). */
  on (state: DuneState, house: number): boolean {
    const h = state.houses && state.houses[house]
    return !!(h && h.radar)
  }

  /** The radar gone on or off: its static. */
  switched (on: boolean): void {
    this.static.start(on, this.now())
  }

  /** The map tile a click on the radar points at, or null. */
  tileAt (px: number, py: number, map: IndexedTileMap): { x: number, y: number } | null {
    this.minimap.rect = this.layout.radar
    return this.minimap.cellAt(px, py, map.limits)
  }
}
