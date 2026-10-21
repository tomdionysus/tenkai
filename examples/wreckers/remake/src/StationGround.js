// The station's map drawn into the view's ground as a flat tile map, with the original's occluders over it: walls,
// railings and arches in front of the officer, each the foreground of the art in a room or corridor, hiding a
// character in that zone beyond a point (X > tx and Y > ty). As in the original the art is the map's own under a
// mask, taken live, so it follows tiles that change (the cryo pods, the lift doors).

import { TiledScene, Sheet } from '../../../../index.js'

export class StationGround {
  /**
   * @param {object} parts
   * @param {IsometricScene} parts.view
   * @param {Asset} parts.tiles The tiles picture (an engine asset)
   * @param {object} parts.map map.json: `width`, `height`, `tiles`
   * @param {object[]} parts.occluders occluders.json
   * @param {HTMLImageElement} parts.masks The occluders' masks
   * @param {function} parts.podOpen `podOpen(n)`: whether cryo pod n is open (its occluder applies only closed)
   */
  constructor ({ view, tiles, map, occluders, masks, podOpen }) {
    this.view = view
    this.layer = []
    for (let y = 0; y < map.height; y++) {
      const row = []
      for (let x = 0; x < map.width; x++) row.push(StationGround.tile(map.tiles[y * map.width + x]))
      this.layer.push(row)
    }
    this.scene = view.addScene('ground', new TiledScene({ sheet: new Sheet({ image: tiles, tileWidth: 32, tileHeight: 16 }), layers: [this.layer] }))
    for (const o of occluders) {
      view.addOccluder({
        image: masks, sx: o.sx, sy: o.sy, width: o.width, height: o.height, x: o.x, y: o.y, source: this.scene,
        hides: (e) => e.body && e.zone === o.zone && e.body.x > o.tx && e.body.y > o.ty && (o.pod === undefined || !podOpen(o.pod))
      })
    }
  }

  /** A tile number as the sheet's [column, row] (16 tiles a row). */
  static tile (t) {
    return [t % 16, Math.floor(t / 16)]
  }

  /** A tile of the map replaced, and the art of the occluders over it taken again. */
  setTile (col, row, tile) {
    this.scene.setTile(0, col, row, StationGround.tile(tile))
    this.view.invalidateOccluders(col * 32, row * 16, 32, 16)
  }
}
