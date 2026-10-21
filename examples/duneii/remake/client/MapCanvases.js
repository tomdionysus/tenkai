// The map's pictures as canvases for Tenkai's scenes and entities, made from the exported palette numbers through
// the palette the original's copper sets for the map (the screen's last band: the game palette with colours 12 and
// 31 swapped): a Sheet of every map tile for the TiledScene (with a black tile for unseen ground, the shroud's
// edge tiles see-through where they hold colour 12, and the overlay tiles of craters, of what is left of the dead and of tracks
// see-through where they hold colour 0, as the original draws overlays), and the sprites and tiles in colour tables (a house's, the
// blink's white), mirrored or not, as Tenkai IndexedSprites (the sprites centred on their positions, as the
// original draws them).

import { IndexedSurface, IndexedSprites, Sheet } from '../../../../index.js'

export class MapCanvases {
  /**
   * @param {object} options
   * @param {IndexedSheet} options.sprites Every sprite
   * @param {IndexedSheet} options.tiles The map tiles
   * @param {number[]} options.iconMap ICON.MAP's words
   * @param {Palette} options.palette The map's palette
   */
  constructor ({ sprites, tiles, iconMap, palette }) {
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
  static get OVERLAY_GROUPS () { return [1, 2, 4, 5] }
  static get OVERLAY_CLEAR () { return 0 }
  // The wall icon group (its first tile a destroyed wall's rubble)
  static get WALL_GROUP () { return 6 }

  /** The tile placement for a map tile number (as TiledScene takes it). */
  static place (n) {
    return [n % MapCanvases.COLUMNS, Math.floor(n / MapCanvases.COLUMNS)]
  }

  /** Where the black tile and the see-through fog tiles are in the sheet. */
  get black () {
    return this.tilesSheet.length
  }

  fog (mask) {
    return this.tilesSheet.length + 1 + mask
  }

  /** The overlay tiles (the overlay groups', and a destroyed wall's rubble), each with its see-through copy's place in the sheet. */
  get overlayTiles () {
    const m = this.iconMap
    const out = new Map()
    for (const g of MapCanvases.OVERLAY_GROUPS) {
      for (let i = m[g]; i < m[g + 1]; i++) out.set(m[i] & 0x1ff, this.fog(MapCanvases.FOG_TILES) + out.size)
    }
    // A destroyed wall's rubble: the wall group's first tile, over the ground it stood on
    out.set(m[m[MapCanvases.WALL_GROUP]] & 0x1ff, this.fog(MapCanvases.FOG_TILES) + out.size)
    return out
  }

  /** Where an overlay tile's see-through copy is in the sheet (the tile itself if it has none). */
  overlay (n) {
    return this.overlays.has(n) ? this.overlays.get(n) : n
  }

  /** Every map tile, then the black tile, then the shroud's edges see-through, in one Sheet. */
  tileSheet () {
    const tiles = this.tilesSheet
    this.overlays = this.overlayTiles
    const count = tiles.length + 1 + MapCanvases.FOG_TILES + this.overlays.size
    const T = MapCanvases.TILE
    const C = MapCanvases.COLUMNS
    const surface = new IndexedSurface({ width: C * T, height: Math.ceil(count / C) * T, transparent: true })
    const at = (n) => ({ dx: (n % C) * T, dy: Math.floor(n / C) * T })
    for (let n = 0; n < tiles.length; n++) surface.blit(tiles.get(n), at(n))
    const b = at(this.black)
    surface.fill(b.dx, b.dy, T, T, 0)
    const first = this.iconMap[this.iconMap[MapCanvases.FOG_GROUP]]
    for (let m = 0; m < MapCanvases.FOG_TILES; m++) surface.blit(tiles.get(first + m), Object.assign(at(this.fog(m)), { key: MapCanvases.CLEAR }))
    for (const [n, k] of this.overlays) surface.blit(tiles.get(n), Object.assign(at(k), { key: MapCanvases.OVERLAY_CLEAR }))
    return new Sheet({ image: surface.toCanvas(this.palette), tileWidth: T, tileHeight: T })
  }

  /** A structure's tiles in a state, w x h, each through its colour table (table(tile)), as one picture, kept. */
  structure (key, tiles, w, h, table) {
    const T = MapCanvases.TILE
    return this.tiles.make(key, w * T, h * T, (s, sheet) => {
      tiles.forEach((n, i) => sheet.draw(s, n, (i % w) * T, Math.floor(i / w) * T, { map: table(n) }))
    })
  }
}
