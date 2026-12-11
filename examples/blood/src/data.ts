// The data the client loads from data/ (built by tools/build.ts): the images through the engine's assets (the
// JSON comes through the Page).
import type { GameEngine, Page } from '../../../index.ts'
import type { MapData } from '../formats/map.ts'
import type { MusicIndex, PalettesIndex, QavsIndex, SoundsIndex, TilesIndex, VoxelsIndex } from '../common/types.ts'

export const IMAGES = ['shades', 'palettes']

/** The JSON files of data/ by name, and what each holds */
export interface DataFiles {
  'tiles.json': TilesIndex
  'palettes.json': PalettesIndex
  'sounds.json': SoundsIndex
  'music.json': MusicIndex
  'qavs.json': QavsIndex
  'voxels.json': VoxelsIndex
}

/**
 * Declares the images on a GameEngine (in its constructor), given the tiles' page count. None is decoded ahead: the
 * game only reads their elements, as textures and for their pixels, and the tiles' bitmaps would hold 64 MB.
 */
export function addImages (game: GameEngine, pages: number): void {
  for (let k = 0; k < pages; k++) game.addAsset('tiles-' + k + '-index', 'data/tiles-' + k + '-index.png', { decode: false })
  for (const n of IMAGES) game.addAsset(n, 'data/' + n + '.png', { decode: false })
}

/** A loaded image of data/ by its asset's name (the engine has loaded every asset before the game starts) */
export const image = (game: GameEngine) => (name: string): HTMLImageElement => game.getAsset(name).element!

/** A JSON file of data/: the game's own export (tools/build.ts and tools/music.ts write them), so taken as its type */
export function data<K extends keyof DataFiles> (page: Page, file: K): Promise<DataFiles[K]> {
  return page.json('data/' + file) as Promise<DataFiles[K]>
}

/** A map of data/maps/: the game's own export (tools/build.ts writes formats/map.ts's reading of it) */
export function mapData (page: Page, name: string): Promise<MapData> {
  return page.json('data/maps/' + name + '.json') as Promise<MapData>
}
