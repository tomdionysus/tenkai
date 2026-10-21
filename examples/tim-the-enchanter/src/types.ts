import type { Mode } from '../../../lib/GameEngine.ts'
import type { SheetOptions } from '../../../lib/Sheet.ts'
import type { TileLayers } from '../../../lib/TiledScene.ts'

/** A way Gallagher can face and walk. */
export type Direction = 'down' | 'left' | 'right' | 'up'

/** A cell of the map. */
export interface Cell {
  x: number
  y: number
}

/** A cell that does something when Gallagher arrives in it. */
export interface Trigger extends Cell {
  type: 'exit'
}

/** The room (`data/map.json`, and the editor's copy kept in the browser). */
export interface GameMap {
  /** Columns */
  width: number
  /** Rows */
  height: number
  layers: TileLayers
  /** Cells forced solid (true) or open (false), keyed "x,y" */
  solid: Record<string, boolean>
  triggers: Trigger[]
  /** The cells of the wall that have a torch on them */
  torches: Cell[]
  /** Where Gallagher starts, and which way he faces */
  start: Cell & { facing: Direction }
}

/** A piece of furniture in the tileset: its tiles as they lie in the tileset, and which of them stands at the cursor. */
export interface TilesetObject {
  tiles: Array<[number, number]>
  /** The anchor tile, from the top left of the object's tiles */
  anchor: [number, number]
}

/** What the dungeon tileset is (`assets/tileset_dungeon.json`): the dungeon sheet's options. */
export interface Tileset extends SheetOptions {
  objects: Record<string, TilesetObject>
}

/** A mode of the game: playing or editing, with its help lines, and the editor's clicks and markers. */
export interface TimMode extends Mode {
  help: string[]
  click? (x: number, y: number): void
  drawMarkers? (context: CanvasRenderingContext2D): void
}
