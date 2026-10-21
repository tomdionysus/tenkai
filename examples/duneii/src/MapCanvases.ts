// The map's pictures as canvases for Tenkai's scenes and entities, made from the exported palette numbers through
// the palette the original's copper sets for the map (the screen's last band: the game palette with colours 12 and
// 31 swapped): a Sheet of every map tile for the TiledScene (with a black tile for unseen ground, the shroud's
// edge tiles see-through where they hold colour 12, and the overlay tiles of craters, of what is left of the dead and of tracks
// see-through where they hold colour 0, as the original draws overlays), and the sprites and tiles in colour tables (a house's, the
// blink's white), mirrored or not, as Tenkai IndexedSprites (the sprites centred on their positions, as the
// original draws them).

import { IndexedSurface, IndexedSprites, Sheet } from '../../../index.ts'
import type { ColourMap, IndexedSheet, Palette, TilePlacement } from '../../../index.ts'

/** The options of {@link MapCanvases}. */
export interface MapCanvasesOptions {
  sprites: IndexedSheet
  tiles: IndexedSheet
  iconMap: number[]
  palette: Palette
}

export class MapCanvases {
  declare tilesSheet: IndexedSheet
  declare iconMap: number[]
  declare palette: Palette
  /** The overlay tiles, each with its see-through copy's place in the sheet */
  declare overlays: Map<number, number>
  declare sheet: Sheet
  declare sprites: IndexedSprites
  declare tiles: IndexedSprites

  /**
   * @param options
   * @param options.sprites Every sprite
   * @param options.tiles The map tiles
   * @param options.iconMap ICON.MAP's words
   * @param options.palette The map's palette
   */
  constructor ({ sprites, tiles, iconMap, palette }: MapCanvasesOptions) {
    this.tilesSheet = tiles
    this.iconMap = iconMap
    this.palette = palette
    this.sheet = this.tileSheet()
    this.sprites = new IndexedSprites({ sheet: sprites, palette, anchor: 'centre' })
    this.tiles = new IndexedSprites({ sheet: tiles, palette })
  }

  static get COLUMNS () { return 32 }
  static get TILE () { return 16 }
  // The fog of war group's tiles (ICON.MAP group 7) and the colour that shows the ground through them
  static get FOG_GROUP () { return 7 }
  static get FOG_TILES () { return 16 }
  static get CLEAR () { return 12 }
  // The icon map's groups of overlay tiles (craters in rock and in sand, what is left of the dead, vehicles'
  // tracks), and the colour that shows the ground through them
  static get OVERLAY_GROUPS (): number[] { return [1, 2, 4, 5] }
  static get OVERLAY_CLEAR () { return 0 }
  // The wall icon group (its first tile a destroyed wall's rubble)
  static get WALL_GROUP () { return 6 }

  /** The tile placement for a map tile number (as TiledScene takes it). */
  static place (n: number): TilePlacement {
    return [n % MapCanvases.COLUMNS, Math.floor(n / MapCanvases.COLUMNS)]
  }

  /** Where the black tile and the see-through fog tiles are in the sheet. */
  get black (): number {
    return this.tilesSheet.length
  }

  fog (mask: number): number {
    return this.tilesSheet.length + 1 + mask
  }

  /** The overlay tiles (the overlay groups', and a destroyed wall's rubble), each with its see-through copy's place in the sheet. */
  get overlayTiles (): Map<number, number> {
    const m = this.iconMap
    const out = new Map<number, number>()
    for (const g of MapCanvases.OVERLAY_GROUPS) {
      for (let i = m[g]; i < m[g + 1]; i++) out.set(m[i] & 0x1ff, this.fog(MapCanvases.FOG_TILES) + out.size)
    }
    // A destroyed wall's rubble: the wall group's first tile, over the ground it stood on
    out.set(m[m[MapCanvases.WALL_GROUP]] & 0x1ff, this.fog(MapCanvases.FOG_TILES) + out.size)
    return out
  }

  /** Where an overlay tile's see-through copy is in the sheet (the tile itself if it has none). */
  overlay (n: number): number {
    const k = this.overlays.get(n)
    return k !== undefined ? k : n
  }

  /** Every map tile, then the black tile, then the shroud's edges see-through, in one Sheet. */
  tileSheet (): Sheet {
    const tiles = this.tilesSheet
    this.overlays = this.overlayTiles
    const count = tiles.length + 1 + MapCanvases.FOG_TILES + this.overlays.size
    const T = MapCanvases.TILE
    const C = MapCanvases.COLUMNS
    // Every tile is in the sheet: the map's tiles, and the fog's and overlays' among them
    const surface = new IndexedSurface({ width: C * T, height: Math.ceil(count / C) * T, transparent: true })
    const at = (n: number) => ({ dx: (n % C) * T, dy: Math.floor(n / C) * T })
    for (let n = 0; n < tiles.length; n++) surface.blit(tiles.get(n)!, at(n))
    const b = at(this.black)
    surface.fill(b.dx, b.dy, T, T, 0)
    const first = this.iconMap[this.iconMap[MapCanvases.FOG_GROUP]]
    for (let m = 0; m < MapCanvases.FOG_TILES; m++) surface.blit(tiles.get(first + m)!, Object.assign(at(this.fog(m)), { key: MapCanvases.CLEAR }))
    for (const [n, k] of this.overlays) surface.blit(tiles.get(n)!, Object.assign(at(k), { key: MapCanvases.OVERLAY_CLEAR }))
    return new Sheet({ image: surface.toCanvas(this.palette), tileWidth: T, tileHeight: T })
  }

  /** A structure's tiles in a state, w x h, each through its colour table (table(tile)), as one picture, kept. */
  structure (key: string, tiles: number[], w: number, h: number, table: (tile: number) => ColourMap): Sheet | null {
    const T = MapCanvases.TILE
    return this.tiles.make(key, w * T, h * T, (s, sheet) => {
      tiles.forEach((n, i) => sheet.draw(s, n, (i % w) * T, Math.floor(i / w) * T, { map: table(n) }))
    })
  }
}
