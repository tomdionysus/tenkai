import Scene from './Scene.ts'
import type { SceneOptions } from './Scene.ts'
import Sheet from './Sheet.ts'
import type { TileInfo } from './Sheet.ts'
import type Entity from './Entity.ts'
import type { Rectangle, Tile } from './types.ts'

/**
 * TiledScene draws a map built from the tiles of a {@link Sheet}, in layers, with entities among them.
 *
 * The map is `layers`: each layer is a grid of rows, and each cell either `null` or a tile placement,
 * `[column, row]`, or `[column, row, overrides]` to change what the sheet says about that tile for this
 * placement (see {@link Sheet#info}).
 *
 * There are two ways to draw it:
 *
 * - `PERSPECTIVE_OVERHEAD` (the default): layers in key order, with child scenes between them by `z`, then
 *   all entities by `z`. For top-down maps where characters are always on top.
 * - `PERSPECTIVE_DEPTH`: the sheet's flat tiles (floor, rugs) first, then upright tiles (walls, furniture)
 *   and entities together in depth order: by the line each stands on, then by elevation. A character
 *   behind a chair is hidden by it, one on its seat is drawn over the seat but under its back, and one in
 *   front is drawn over it. Layer order only breaks ties. Child scenes are drawn last, as overlays.
 *
 * @extends Scene
 * @example
const room = new TiledScene({
  sheet: dungeon,                      // a Sheet whose `tiles` say which are flat, upright and solid
  layers: map.layers,
  perspectiveMode: TiledScene.PERSPECTIVE_DEPTH
})
room.addEntity('cat', cat)
if (!room.isSolid(x + 1, y)) walk()
 */
class TiledScene extends Scene {
  declare sheet: Sheet
  /** The map's columns and rows, or null when only its tiles say (see {@link TiledScene#isSolid}). */
  declare size: [number, number] | null
  declare _solid: Record<string, boolean>
  declare _layers: TileLayers
  declare _pieces: DepthPieces | null

  /**
   * @param options The options for the TiledScene, as well as those of {@link Scene}:
   * @property sheet The tiles (or `asset` with `tileWidth` and `tileHeight`, for a plain grid)
   * @property layers The map: layers keyed by number, each a grid of tile placements
   * @property size The map's `[columns, rows]`, for one with open cells that have no tiles (optional)
   * @property perspectiveMode `TiledScene.PERSPECTIVE_OVERHEAD` or `TiledScene.PERSPECTIVE_DEPTH`
   */
  constructor (options: TiledSceneOptions = {}) {
    super(options)
    this.sheet = options.sheet || new Sheet({ image: options.asset, tileWidth: options.tileWidth || 32, tileHeight: options.tileHeight || 32 })
    this.size = options.size || null
    this._solid = {}
    this.layers = options.layers || {}
  }

  get tileWidth (): number { return this.sheet.tileWidth }
  get tileHeight (): number { return this.sheet.tileHeight }

  /** The map's layers. Setting them replaces the whole map. */
  get layers (): TileLayers { return this._layers }
  set layers (layers: TileLayers) {
    this._layers = layers
    this.invalidate()
  }

  /** Call after changing `layers` in place, so the next draw sees the change. `setTile` does this itself. */
  invalidate (): void {
    this._pieces = null
  }

  // Map queries and editing

  /** The keys of the layers, as numbers in ascending order. */
  get layerKeys (): number[] {
    return Object.keys(this._layers).map(Number).sort((a, b) => a - b)
  }

  /**
   * The placements in a cell, lowest layer first.
   * @returns Each `{ layer, tile, overrides }`
   */
  tilesAt (x: number, y: number): PlacedTile[] {
    var out: PlacedTile[] = []
    for (var z of this.layerKeys) {
      var p = this._cell(z, x, y)
      if (p) out.push({ layer: z, tile: [p[0], p[1]], overrides: p[2] || null })
    }
    return out
  }

  _cell (z: number, x: number, y: number): TilePlacement | null | undefined {
    var layer = this._layers[z]
    return layer && layer[y] ? layer[y][x] : null
  }

  /**
   * Place a tile, or remove one with `null`. Creates the layer and rows as needed.
   * @param z The layer
   * @param x Cell column
   * @param y Cell row
   * @param placement `[column, row]`, `[column, row, overrides]`, or null
   */
  setTile (z: number, x: number, y: number, placement: TilePlacement | null): void {
    var layer = this._layers[z] || (this._layers[z] = [])
    while (layer.length <= y) layer.push([])
    layer[y][x] = placement
    this.invalidate()
  }

  /**
   * Whether a cell blocks movement: a cell override if there is one, otherwise whether any of its tiles is
   * solid. A cell with no tiles at all is solid, so the edge of the map holds things in; for a scene with a `size`,
   * only one off the map is.
   */
  isSolid (x: number, y: number): boolean {
    var key = x + ',' + y
    if (key in this._solid) return this._solid[key]
    var tiles = this.tilesAt(x, y)
    if (!tiles.length) return !this.size || x < 0 || y < 0 || x >= this.size[0] || y >= this.size[1]
    return tiles.some((t) => this.sheet.info(t.tile, t.overrides || undefined).solid)
  }

  /**
   * Override whether a cell is solid, such as a doorway through a wall tile. `null` removes the override.
   */
  setSolid (x: number, y: number, solid: boolean | null | undefined): void {
    var key = x + ',' + y
    if (solid == null) delete this._solid[key]
    else this._solid[key] = !!solid
  }

  /** Remove every solidity override. */
  clearSolid (): void {
    this._solid = {}
  }

  /**
   * The solid cells a rectangle is on (see [isSolid()]{@link TiledScene#isSolid}), row by row: what a body of any size
   * runs into. A cell it only touches the edge of is not one of them.
   * @param bounds [left, top, right, bottom] in the scene's coordinates
   * @returns Each cell, [x, y]
   */
  solidsIn (bounds: Rectangle): Array<[number, number]> {
    const [x0, y0] = this.cellAt(bounds[0], bounds[1])
    const x1 = Math.max(x0 + 1, Math.ceil(bounds[2] / this.tileWidth))
    const y1 = Math.max(y0 + 1, Math.ceil(bounds[3] / this.tileHeight))
    const out: Array<[number, number]> = []
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) if (this.isSolid(x, y)) out.push([x, y])
    }
    return out
  }

  /** The cell containing a point in the scene's coordinates, as [x, y]. */
  cellAt (px: number, py: number): [number, number] {
    return [Math.floor(px / this.tileWidth), Math.floor(py / this.tileHeight)]
  }

  // In depth the child scenes are drawn over the entities
  entityAt (x: number, y: number, accept?: (entity: Entity) => boolean): Entity | null {
    if (this.perspectiveMode !== TiledScene.PERSPECTIVE_DEPTH) return super.entityAt(x, y, accept)
    if (!this._inView(x, y)) return null
    return this._amongScenes(x, y, accept) || this._amongEntities(x, y, accept)
  }

  // Drawing

  drawContent (context: CanvasRenderingContext2D): void {
    if (!this._sceneOrderMap) this.sortScenesZ()
    if (this.perspectiveMode === TiledScene.PERSPECTIVE_DEPTH) return this._drawDepth(context)

    // Layers and child scenes share one z order: at each z, the layer's tiles, then the scenes at that z
    for (var z of this._layerOrder()) this._drawLayer(context, z)
    this.drawEntities(context)
  }

  // Every z that has a layer or a child scene, in ascending order
  _layerOrder (): number[] {
    var zs = new Set(Object.keys(this._layers).concat(Object.keys(this._sceneOrderMap!)).map(Number))
    return Array.from(zs).sort((a, b) => a - b)
  }

  _drawLayer (context: CanvasRenderingContext2D, z: number): void {
    var layer = this._layers[z]
    if (layer) {
      // Only the cells that can be seen
      var b = this._tileBounds(context)
      var w = this.tileWidth
      var h = this.tileHeight
      var y0 = b ? Math.max(0, Math.floor(b[1] / h) + 1) : 0
      var y1 = b ? Math.min(layer.length, Math.ceil(b[3] / h)) : layer.length
      for (var y = y0; y < y1; y++) {
        var row = layer[y]
        if (!row) continue
        var x0 = b ? Math.max(0, Math.floor(b[0] / w) + 1) : 0
        var x1 = b ? Math.min(row.length, Math.ceil(b[2] / w)) : row.length
        for (var x = x0; x < x1; x++) {
          const placed = row[x]
          if (placed) this.sheet.draw(context, placed, x * w, y * h)
        }
      }
    }
    this.drawScenes(context, z)
  }

  // Where a tile's top-left is if any of it can be seen, between these and not on them: the part in view, grown by how
  // far the tiles reach. Null when the context cannot tell.
  _tileBounds (context: CanvasRenderingContext2D): Rectangle | null {
    const b = this.visibleBounds(context)
    if (!b) return null
    const [left, top, right, bottom] = this.sheet.reach
    return [b[0] - right, b[1] - bottom, b[2] - left, b[3] - top]
  }

  // Depth drawing: the ground, then upright tiles merged with the entities in depth order
  _drawDepth (context: CanvasRenderingContext2D): void {
    var pieces = this._depthPieces()
    const b = this._tileBounds(context)
    const draw = (piece: DepthPiece) => {
      if (b && (piece.x <= b[0] || piece.y <= b[1] || piece.x >= b[2] || piece.y >= b[3])) return
      this.sheet.draw(context, piece.tile, piece.x, piece.y)
    }
    for (var g of pieces.ground) draw(g)

    var entities = this.sortedEntities()
    var upright = pieces.upright
    var i = 0
    var j = 0
    while (i < upright.length || j < entities.length) {
      var p = upright[i]
      var e = entities[j]
      // A tile goes first unless the entity stands nearer the back, or at the same line but lower
      if (p && (!e || p.base < e.y || (p.base === e.y && p.elevation <= (e.elevation || 0)))) {
        draw(p)
        i++
      } else {
        e.draw(context)
        j++
      }
    }
    this.drawScenes(context)
  }

  // Every placement, resolved into ground pieces and upright pieces in depth order. Cached until the map
  // changes.
  _depthPieces (): DepthPieces {
    if (this._pieces) return this._pieces
    var ground: DepthPiece[] = []
    var upright: UprightPiece[] = []
    var w = this.tileWidth
    var h = this.tileHeight
    var order = 0
    for (var z of this.layerKeys) {
      var layer = this._layers[z]
      for (var y = 0; y < layer.length; y++) {
        var row = layer[y]
        if (!row) continue
        for (var x = 0; x < row.length; x++) {
          var p = row[x]
          if (!p) continue
          var info = this.sheet.info(p, p[2])
          var piece: DepthPiece = { tile: [p[0], p[1]], x: x * w, y: y * h, elevation: info.elevation, order: order++ }
          if (info.flat) {
            ground.push(piece)
          } else {
            // The line its object stands on: the bottom of the row `stand` rows below this one
            upright.push(Object.assign(piece, { base: (y + 1 + info.stand) * h }))
          }
        }
      }
    }
    ground.sort((a, b) => (a.elevation - b.elevation) || (a.order - b.order))
    upright.sort((a, b) => (a.base - b.base) || (a.elevation - b.elevation) || (a.order - b.order))
    this._pieces = { ground, upright }
    return this._pieces
  }
}

/**
 * A tile placed in a cell: `[column, row]`, or `[column, row, overrides]` to change what the sheet says about the
 * tile for this placement (see {@link Sheet#info}).
 */
export type TilePlacement = [number, number, TileInfo?]

/** A layer of a {@link TiledScene}'s map: rows of cells, each a placement or null. */
export type TileLayer = Array<Array<TilePlacement | null | undefined>>

/** A {@link TiledScene}'s map: layers keyed by number. */
export type TileLayers = Record<number, TileLayer>

/** A placement found in a cell by {@link TiledScene#tilesAt}. */
export interface PlacedTile {
  layer: number
  tile: Tile
  overrides: TileInfo | null
}

/** A tile resolved for drawing in depth order, at its top-left in pixels. */
export interface DepthPiece {
  tile: Tile
  x: number
  y: number
  elevation: number
  order: number
}

/** An upright tile resolved for drawing in depth order, with the line its object stands on. */
export interface UprightPiece extends DepthPiece {
  base: number
}

/** The map's tiles resolved for drawing in depth order: the flat ones, then the upright ones. */
export interface DepthPieces {
  ground: DepthPiece[]
  upright: UprightPiece[]
}

/** The options of a {@link TiledScene}. */
export interface TiledSceneOptions extends SceneOptions {
  sheet?: Sheet
  tileWidth?: number
  tileHeight?: number
  layers?: TileLayers
  size?: [number, number]
}

export default TiledScene
