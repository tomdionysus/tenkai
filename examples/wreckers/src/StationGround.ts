// The station's map drawn into the view's ground as a flat tile map, with the original's occluders over it: walls,
// railings and arches in front of the officer, each the foreground of the art in a room or corridor, hiding a
// character in that zone beyond a point (X > tx and Y > ty). As in the original the art is the map's own under a
// mask, taken live, so it follows tiles that change (the cryo pods, the lift doors).

import { TiledScene, Sheet } from '../../../index.ts'
import type { Asset, IsometricScene, TilePlacement } from '../../../index.ts'
import type { MapData, OccluderData } from '../common/types.ts'
import type { PictureElement } from './Pictures.ts'
import type { StationEntity } from './CharacterView.ts'

/** The parts of a {@link StationGround}. */
export interface StationGroundParts {
  view: IsometricScene
  tiles: Asset
  map: MapData
  occluders: OccluderData[]
  masks: PictureElement
  podOpen: (n: number) => boolean
}

export class StationGround {
  declare view: IsometricScene
  declare layer: TilePlacement[][]
  declare scene: TiledScene

  /**
   * @param parts
   * @param parts.view
   * @param parts.tiles The tiles picture (an engine asset)
   * @param parts.map map.json: `width`, `height`, `tiles`
   * @param parts.occluders occluders.json
   * @param parts.masks The occluders' masks
   * @param parts.podOpen `podOpen(n)`: whether cryo pod n is open (its occluder applies only closed)
   */
  constructor ({ view, tiles, map, occluders, masks, podOpen }: StationGroundParts) {
    this.view = view
    this.layer = []
    for (let y = 0; y < map.height; y++) {
      const row: TilePlacement[] = []
      for (let x = 0; x < map.width; x++) row.push(StationGround.tile(map.tiles[y * map.width + x]))
      this.layer.push(row)
    }
    this.scene = view.addScene('ground', new TiledScene({ sheet: new Sheet({ image: tiles, tileWidth: 32, tileHeight: 16 }), layers: [this.layer] }))
    for (const o of occluders) {
      view.addOccluder({
        image: masks, sx: o.sx, sy: o.sy, width: o.width, height: o.height, x: o.x, y: o.y, source: this.scene,
        hides: (entity) => {
          const e: StationEntity = entity
          return !!e.body && e.zone === o.zone && e.body.x > o.tx && e.body.y > o.ty && (o.pod === undefined || !podOpen(o.pod))
        }
      })
    }
  }

  /** A tile number as the sheet's [column, row] (16 tiles a row). */
  static tile (t: number): TilePlacement {
    return [t % 16, Math.floor(t / 16)]
  }

  /** A tile of the map replaced, and the art of the occluders over it taken again. */
  setTile (col: number, row: number, tile: number): void {
    this.scene.setTile(0, col, row, StationGround.tile(tile))
    this.view.invalidateOccluders(col * 32, row * 16, 32, 16)
  }
}
