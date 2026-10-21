// The battlefield as Tenkai scenes: a TiledScene of the map's tiles (the ground, what lies on it (the original's
// overlay tiles: what is left of the dead), then over it a Tenkai Shroud: black
// where the house has not seen, the fog of war's edge tiles where seen ground meets unseen, off the map counting as
// seen), with a scene of the things on the map (structures, units, shots and explosions, as entities) between the
// two layers, so the shroud covers them too. The view (which part of the map shows, and in which window of the
// screen) is the IndexedTileMap's: the scene is moved and clipped to match each frame, and only the cells in view
// are brought up to date. The map has its own zoom (`zoom`, its pixels to the panels'): the scene is scaled by it,
// and the view's tiles are that much larger or smaller.

import { TiledScene, Scene, Shroud } from '../../../index.ts'
import { MapCanvases } from './MapCanvases.ts'
import type { IndexedTileMap, Shake, TileLayer } from '../../../index.ts'
import type { DuneState } from '../common/types.ts'

/** What is drawn over the things on the map, in the map's pixels. */
export interface MapDecoration {
  draw (context: CanvasRenderingContext2D): void
}

/** The options of a {@link MapView}. */
export interface MapViewOptions {
  canvases: MapCanvases
  view: IndexedTileMap
  shake?: Shake | null
}

export class MapView {
  declare shake: Shake | null
  declare canvases: MapCanvases
  declare view: IndexedTileMap
  /** The map's pixels to the panels' */
  declare zoom: number
  declare ground: TileLayer
  declare overlays: TileLayer
  declare scene: TiledScene
  declare things: Scene
  declare shroud: Shroud

  /**
   * @param options
   * @param options.canvases
   * @param options.view Which part of the map shows, and where
   * @param options.shake The screen shake: the map's content moved by it inside a window that stays put
   */
  constructor ({ canvases, view, shake = null }: MapViewOptions) {
    this.shake = shake
    this.canvases = canvases
    this.view = view
    this.zoom = 1
    this.ground = MapView.grid()
    this.overlays = MapView.grid()
    this.scene = new TiledScene({ sheet: canvases.sheet, layers: { [MapView.GROUND]: this.ground, [MapView.OVERLAYS]: this.overlays } })
    this.things = this.scene.addScene('things', new Scene({ z: 0 }))
    this.shroud = new Shroud({
      scene: this.scene,
      layer: MapView.SHROUD,
      columns: MapView.SIZE,
      rows: MapView.SIZE,
      unseen: MapCanvases.place(canvases.black),
      edges: (mask: number) => MapCanvases.place(canvases.fog(mask))
    })
  }

  static get SIZE () { return 64 }
  // Layers by z: the ground and what lies on it under the things (a scene at z 0), the shroud over them
  static get GROUND () { return -2 }
  static get OVERLAYS () { return -1 }
  static get SHROUD () { return 1 }

  /** Shown or hidden (between battles nothing of the map shows). */
  show (visible: boolean): void {
    this.scene.visible = visible
  }

  /** What is drawn over the things on the map, in the map's pixels (`draw(context)`: the marks). */
  decorate (marks: MapDecoration): void {
    this.things.foreground = (context) => marks.draw(context)
  }

  static grid (): TileLayer {
    const rows: TileLayer = []
    for (let y = 0; y < MapView.SIZE; y++) rows.push(new Array(MapView.SIZE).fill(null))
    return rows
  }

  /** Brings the cells in view up to date with the state, and moves and clips the scene to the view. */
  update (state: DuneState, house: number): void {
    const v = this.view
    const T = MapCanvases.TILE
    // Drawn only in a battle: the state has its landscape
    const landscape = state.landscape!
    const seen = landscape.seen[house] || []
    const area = { x: v.x, y: v.y, width: v.across, height: v.down }
    const overlays = landscape.overlays || {}
    for (let y = v.y; y < Math.min(MapView.SIZE, v.y + v.down); y++) {
      for (let x = v.x; x < Math.min(MapView.SIZE, v.x + v.across); x++) {
        const t = (y << 6) | x
        this.ground[y][x] = MapCanvases.place(landscape.ground[t])
        const over = overlays[t]
        this.overlays[y][x] = over === undefined ? null : MapCanvases.place(this.canvases.overlay(over))
      }
    }
    this.shroud.update((x, y) => !!seen[y] && seen[y][x] === '1', area)
    const w = v.window
    // Shaken, the content moves and its clip moves back by as much: the window stays, the next row shows at its edge
    const sx = this.shake ? this.shake.x : 0
    const sy = this.shake ? this.shake.y : 0
    const z = this.zoom
    this.scene.scale = z
    this.scene.x = w.x - v.x * T * z + sx
    this.scene.y = w.y - v.y * T * z + sy
    const x0 = v.x * T - sx / z
    const y0 = v.y * T - sy / z
    const cw = w.width / z
    const ch = w.height / z
    this.scene.clip = [[x0, y0], [x0 + cw, y0], [x0 + cw, y0 + ch], [x0, y0 + ch]]
  }

  /** A point of the screen in the map's pixels (where the scene's things are placed). */
  toMap (x: number, y: number): { x: number, y: number } {
    return { x: (x - this.scene.x) / this.zoom, y: (y - this.scene.y) / this.zoom }
  }
}
