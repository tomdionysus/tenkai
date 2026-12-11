import TiledSheet from './TiledSheet.ts'
import type { TilesetPictures } from './TiledSheet.ts'
import type { TileInfo } from './Sheet.ts'
import type { TileLayer, TilePlacement } from './TiledScene.ts'
import type { PictureSource, Tile } from './types.ts'

/**
 * TiledMap reads a map made in the Tiled editor (https://www.mapeditor.org), saved as JSON, into what a
 * {@link TiledScene} shows (`sheet`, `layers` and `size`) and what a game places itself (`objects`).
 *
 * The custom properties of a tile in its tileset are what the tile is (see {@link Sheet#info}): `solid`, and for depth
 * drawing `flat`, `elevation` and `stand`, and any of the game's own. Those of a layer are said of each tile in it, so a
 * layer with `solid` is all walls. A layer not shown in the editor is not drawn, and its solid tiles still are solid.
 *
 * It reads orthogonal maps of a fixed size whose layers are not compressed, and says what is wrong with any other.
 *
 * @example
const map = new TiledMap(level, { tilesets: { 'dungeon.tsj': dungeon }, image: (file) => game.getAsset(file) })
const room = new TiledScene({ sheet: map.sheet, layers: map.layers, size: map.size })
const start = map.objects.find((o) => o.name === 'start')
 */
class TiledMap {
  /** The map's columns and rows. */
  declare size: [number, number]
  declare sheet: TiledSheet
  /** The tile layers, each under its place among all the map's layers, from the bottom: its `z` in the scene. */
  declare layers: Record<number, TileLayer>
  /** The name of every layer but the groups, by the same place. */
  declare names: string[]
  /** The objects of every object layer, from the bottom. */
  declare objects: TiledObject[]
  /** The map's custom properties. */
  declare properties: Record<string, unknown>

  /**
   * @param data The map's JSON
   * @param options
   * @param options.image The picture for an image file, named as the tileset names it
   * @param options.tilesets The JSON of the tilesets kept in files of their own, by the file the map names (optional)
   */
  constructor (data: TiledMapData, options: TiledMapOptions) {
    if (data.orientation !== 'orthogonal') throw new Error('Only orthogonal Tiled maps can be read, not ' + data.orientation)
    if (data.infinite) throw new Error('An infinite Tiled map cannot be read: turn Infinite off in its properties')
    this.size = [data.width, data.height]
    this.properties = TiledMap._properties(data.properties)
    this.layers = {}
    this.names = []
    this.objects = []

    const tiles: Record<string, TileInfo> = {}
    const tilesets = data.tilesets.map((ref) => {
      const set = ref.source === undefined ? ref : options.tilesets?.[ref.source]
      if (!set) throw new Error('The map\'s tileset was not given: ' + ref.source)
      for (const tile of set.tiles || []) {
        const type = tile.type || tile.class
        tiles[(ref.firstgid + tile.id) + ',0'] = { ...type ? { type } : {}, ...TiledMap._properties(tile.properties) }
      }
      return TiledMap._pictures(ref.firstgid, set, options.image)
    })
    tilesets.sort((a, b) => a.first - b.first)
    this.sheet = new TiledSheet({ tileWidth: data.tilewidth, tileHeight: data.tileheight, tilesets, tiles })

    this._read(data.layers, { visible: true, x: 0, y: 0, properties: {} })
  }

  // Layers from the bottom, those of a group in its place and with what it says of them
  _read (layers: TiledLayerData[], group: LayerGroup): void {
    for (const layer of layers) {
      const within: LayerGroup = {
        visible: group.visible && layer.visible !== false,
        x: group.x + (layer.offsetx || 0),
        y: group.y + (layer.offsety || 0),
        properties: { ...group.properties, ...TiledMap._properties(layer.properties) }
      }
      if (layer.type === 'group') {
        this._read(layer.layers || [], within)
        continue
      }
      const z = this.names.push(layer.name) - 1
      switch (layer.type) {
        case 'tilelayer':
          this.layers[z] = this._cells(layer, within)
          break
        case 'objectgroup':
          for (const object of layer.objects || []) this.objects.push(TiledMap._object(object, layer.name, within))
          break
      }
    }
  }

  _cells (layer: TiledLayerData, within: LayerGroup): TileLayer {
    const numbers = TiledMap._numbers(layer)
    const said = Object.keys(within.properties).length ? within.properties : null
    const [columns, rows] = this.size
    return Array.from({ length: rows }, (_, y) => Array.from({ length: columns }, (_, x): TilePlacement | null => {
      const tile = TiledMap._tile(numbers[y * columns + x] || 0)
      if (!tile) return null
      const how = within.visible ? tile[1] : tile[1] | TiledSheet.HIDDEN
      return said ? [tile[0], how, said] : [tile[0], how]
    }))
  }

  // A layer's tile numbers: a list, or base64 of 32-bit numbers, the lowest byte first
  static _numbers (layer: TiledLayerData): ArrayLike<number> {
    const data = layer.data || []
    if (typeof data !== 'string') return data
    if (layer.compression) throw new Error('The Tiled layer ' + layer.name + ' is compressed: set the map\'s Tile Layer Format to CSV')
    const bytes = Uint8Array.from(atob(data.trim()), (c) => c.charCodeAt(0))
    const view = new DataView(bytes.buffer)
    return Array.from({ length: bytes.length >> 2 }, (_, i) => view.getUint32(i * 4, true))
  }

  // The flips are the top three bits of a tile's number, in the order of TiledSheet's; the fourth is for hexagons
  static _tile (number: number): Tile | null {
    const n = number % 0x10000000
    return n ? [n, Math.floor(number / 0x20000000)] : null
  }

  static _object (o: TiledObjectData, layer: string, within: LayerGroup): TiledObject {
    if (o.template) throw new Error('The Tiled object ' + o.id + ' is of a template, which is not read: detach it')
    const points = (list?: Array<{ x: number, y: number }>): Array<[number, number]> | null => list ? list.map((p) => [p.x, p.y]) : null
    return {
      id: o.id,
      name: o.name || '',
      type: o.type || o.class || '',
      layer,
      x: o.x + within.x,
      y: o.y + within.y,
      width: o.width || 0,
      height: o.height || 0,
      rotate: (o.rotation || 0) * Math.PI / 180,
      visible: within.visible && o.visible !== false,
      ellipse: !!o.ellipse,
      polygon: points(o.polygon),
      polyline: points(o.polyline),
      text: o.text?.text ?? null,
      tile: TiledMap._tile(o.gid || 0),
      properties: TiledMap._properties(o.properties)
    }
  }

  static _pictures (first: number, set: TiledTilesetData, image: TiledMapOptions['image']): TilesetPictures {
    const { name = '', tilewidth = 0, tileheight = 0, margin = 0, spacing = 0 } = set
    const pictures: NonNullable<TilesetPictures['pictures']> = {}
    if (set.image === undefined) {
      for (const tile of set.tiles || []) {
        if (tile.image !== undefined) pictures[tile.id] = { image: image(tile.image), width: tile.imagewidth || tilewidth, height: tile.imageheight || tileheight }
      }
    }
    return {
      name,
      first,
      tileWidth: tilewidth,
      tileHeight: tileheight,
      columns: set.columns || 1,
      margin,
      spacing,
      offsetX: set.tileoffset?.x || 0,
      offsetY: set.tileoffset?.y || 0,
      image: set.image === undefined ? null : image(set.image),
      pictures: set.image === undefined ? pictures : null
    }
  }

  static _properties (list: TiledPropertyData[] = []): Record<string, unknown> {
    return Object.fromEntries(list.map((p) => [p.name, p.value]))
  }
}

// What a layer has from the groups it is in
interface LayerGroup {
  visible: boolean
  x: number
  y: number
  properties: Record<string, unknown>
}

/** An object of a {@link TiledMap}: a place, an area, a shape or a tile, put on the map for the game to use. */
export interface TiledObject {
  id: number
  name: string
  /** Its class in the editor, or '' */
  type: string
  /** The name of its layer */
  layer: string
  /** Its top left in the map's pixels; of a tile, its bottom left */
  x: number
  y: number
  width: number
  height: number
  /** Clockwise about its place, in radians */
  rotate: number
  visible: boolean
  ellipse: boolean
  /** The corners of a polygon, from its place, or null */
  polygon: Array<[number, number]> | null
  /** The points of a line, from its place, or null */
  polyline: Array<[number, number]> | null
  text: string | null
  /** The tile it shows, of the map's sheet, or null */
  tile: Tile | null
  properties: Record<string, unknown>
}

/** The options of a {@link TiledMap}. */
export interface TiledMapOptions {
  image: (file: string) => PictureSource
  tilesets?: Record<string, TiledTilesetData>
}

/** A custom property in Tiled's JSON. */
export interface TiledPropertyData {
  name: string
  value?: unknown
}

/** A map in Tiled's JSON, as far as {@link TiledMap} reads it. */
export interface TiledMapData {
  orientation: string
  infinite?: boolean
  width: number
  height: number
  tilewidth: number
  tileheight: number
  layers: TiledLayerData[]
  tilesets: Array<TiledTilesetData & { firstgid: number, source?: string }>
  properties?: TiledPropertyData[]
}

/** A layer in Tiled's JSON. */
export interface TiledLayerData {
  type: string
  name: string
  visible?: boolean
  offsetx?: number
  offsety?: number
  data?: number[] | string
  compression?: string
  objects?: TiledObjectData[]
  layers?: TiledLayerData[]
  properties?: TiledPropertyData[]
}

/** An object in Tiled's JSON. */
export interface TiledObjectData {
  id: number
  name?: string
  type?: string
  class?: string
  x: number
  y: number
  width?: number
  height?: number
  rotation?: number
  visible?: boolean
  ellipse?: boolean
  polygon?: Array<{ x: number, y: number }>
  polyline?: Array<{ x: number, y: number }>
  text?: { text?: string }
  gid?: number
  template?: string
  properties?: TiledPropertyData[]
}

/** A tileset in Tiled's JSON, in the map or in a file of its own. */
export interface TiledTilesetData {
  name?: string
  image?: string
  tilewidth?: number
  tileheight?: number
  columns?: number
  margin?: number
  spacing?: number
  tileoffset?: { x: number, y: number }
  tiles?: Array<{
    id: number
    type?: string
    class?: string
    image?: string
    imagewidth?: number
    imageheight?: number
    properties?: TiledPropertyData[]
  }>
}

export default TiledMap
