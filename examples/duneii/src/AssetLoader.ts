// What the page draws with, loaded once, by role: the pictures (Pictures), the tables (Tables), the
// texts (Strings), the screens between battles' art (CampaignArt), the factory window's (FactoryArt) and the store
// of pictures loaded when wanted (PictureStore). All pictures are palette numbers (the exporter's .index.png
// files, read with Tenkai's IndexedSurface.fromNumbers; the house frames, in the game palette's own colours, with
// fromImage). Each part of the client is given only the bundle, or the field, it uses.

import { Palette, IndexedSurface, IndexedSheet, IndexedFont } from '../../../index.ts'
import { Pictures } from './Pictures.ts'
import { Tables } from './Tables.ts'
import { Strings } from './Strings.ts'
import { CampaignArt } from './CampaignArt.ts'
import { FactoryArt } from './FactoryArt.ts'
import { PictureStore } from './PictureStore.ts'
import type { Page } from '../../../index.ts'
import type { MentatArt } from './CampaignArt.ts'
import type { ActionInfo, ExplosionsFile, FactoryLayout, FontFile, HouseInfo, IconMapFile, IniFile, LandscapeInfo, MentatTopics, PaletteFile, RegionClicks, ScreenPalettesFile, ShapeFile, SoundFile, StructureInfo, TypeTable, UnitInfo, Widget, WidgetsFile } from '../common/types.ts'

/** The options of an {@link AssetLoader}. */
export interface AssetLoaderOptions {
  browser: Page
}

/** Everything the page draws with, by role. */
export interface Assets {
  pictures: Pictures
  tables: Tables
  strings: Strings
  campaign: CampaignArt
  factory: FactoryArt
  store: PictureStore
  palettes: PaletteFile
}

export class AssetLoader {
  declare browser: Page

  /**
   * @param options
   * @param options.browser Loads the JSON files and images by path
   */
  constructor ({ browser }: AssetLoaderOptions) {
    this.browser = browser
  }

  // The shape files in the original's loading order: sprite numbers run through them (MOUSE 0-6, BTTN 7-11,
  // SHAPES 12-110, UNITS2 111-150, UNITS1 151-237, UNITS 238-354)
  static get SPRITE_FILES () {
    return ['MOUSE_SHP', 'BTTN_ENG', 'SHAPES_SHP', 'UNITS2_SHP', 'UNITS1_SHP', 'UNITS_SHP']
  }

  static get HOUSES () { return ['A', 'H', 'O'] }
  static get MENTATS () { return ['A', 'H', 'O', 'M'] }
  static get TILES () { return 418 }
  static get TILE () { return 16 }
  static get STATIC_FRAMES () { return 21 }
  static get STATIC_SIZE () { return 64 }

  /** Everything loaded: `{ pictures, tables, strings, campaign, factory, store, palettes }`. */
  async load (): Promise<Assets> {
    const palettes = await this.json<PaletteFile>('data/palette.json')
    const pictures = await this.pictures(palettes)
    const tables = await this.tables()
    const strings = await this.strings()
    const campaign = await this.campaign(palettes)
    const factory = await this.factory()
    const store = new PictureStore({ browser: this.browser, palettes })
    return { pictures, tables, strings, campaign, factory, store, palettes }
  }

  async pictures (palettes: PaletteFile): Promise<Pictures> {
    const palette = Palette.fromCSS(palettes.game)
    // The play screen as shown: the copper's palette for each band of lines (the top bar's own, then the game's)
    const screenPalettes = (await this.json<ScreenPalettesFile>('data/screen-palettes.json')).regions.map((r) => ({ from: r.from, palette: Palette.fromCSS(r.colours) }))
    const sheets: IndexedSheet[] = []
    for (const name of AssetLoader.SPRITE_FILES) sheets.push(await this.sheet(name))
    const frames: Record<string, IndexedSurface> = {}
    for (const h of AssetLoader.HOUSES) frames[h] = IndexedSurface.fromImage(await this.browser.image('data/pictures/SCREEN' + h + '_ENG.png'), palette)
    return new Pictures({
      sprites: IndexedSheet.join(sheets),
      tiles: IndexedSheet.grid(await this.picture('data/tiles.index.png'), AssetLoader.TILE, AssetLoader.TILE, AssetLoader.TILES),
      font: await this.font('data/fonts/NEW6P_ENG.json'),
      // The message line's (as the original's play screen shows it: mixed case, the taller font)
      messageFont: await this.font('data/fonts/NEW8P_FNT.json'),
      frames,
      radarStatic: IndexedSheet.grid(await this.picture('data/animations/STATIC_WSA.png'), AssetLoader.STATIC_SIZE, AssetLoader.STATIC_SIZE, AssetLoader.STATIC_FRAMES),
      palette,
      screenPalettes
    })
  }

  async tables (): Promise<Tables> {
    const widgets: Record<number, Widget> = {}
    for (const w of (await this.json<WidgetsFile>('data/widgets.json')).widgets) widgets[w.index] = w
    return new Tables({
      units: AssetLoader.list((await this.json<TypeTable<UnitInfo>>('data/units.json')).types),
      structures: AssetLoader.list((await this.json<TypeTable<StructureInfo>>('data/structures.json')).types),
      landscape: AssetLoader.list((await this.json<TypeTable<LandscapeInfo>>('data/landscape.json')).types),
      actions: AssetLoader.list((await this.json<TypeTable<ActionInfo>>('data/actions.json')).types),
      houses: (await this.json<TypeTable<HouseInfo>>('data/houses.json')).types,
      iconMap: (await this.json<IconMapFile>('data/iconmap.json')).words,
      widgets,
      explosions: await this.json<ExplosionsFile>('data/explosions.json'),
      // The original's sounds by its ids (tools/export-sound.ts)
      sounds: await this.json<SoundFile>('data/sound/effects.json')
    })
  }

  async strings (): Promise<Strings> {
    const texts: Record<string, string[]> = {}
    const topics: Record<string, MentatTopics> = {}
    const regions: Record<string, IniFile> = {}
    for (const h of AssetLoader.HOUSES) {
      texts[h] = await this.json<string[]>('data/strings/TEXT' + h + '_ENG.json')
      topics[h] = await this.json<MentatTopics>('data/strings/MENTAT' + h + '_ENG.json')
      regions[h] = await this.json<IniFile>('data/strings/REGION' + h + '_INI.json')
    }
    return new Strings({
      dune: await this.json<string[]>('data/strings/DUNE_ENG.json'),
      messages: await this.json<string[]>('data/strings/MESSAGE_ENG.json'),
      texts,
      topics,
      regions
    })
  }

  /**
   * The screens between battles: the herald's house choice (HERALD.ENG) and its question (MISC.ENG, in the game
   * palette), each Mentat (MENTAT?.CPS with its face's shapes MENSHP?.SHP: A, H, O and the Bene Gesserit M), the
   * Mentats' buttons (MENTAT.ENG), and the map of Dune: its frame (MAPMACH.CPS), the planet and the whole map for
   * the first time (PLANET.CPS, DUNEMAP.CPS), the map of regions (DUNERGN.CPS, whose colours the screen takes) with
   * each region's piece (PIECES.SHP) and the arrows (ARROWS.SHP), and which region each place is (RGNCLK.CPS).
   */
  async campaign (palettes: PaletteFile): Promise<CampaignArt> {
    const mentats: Record<string, MentatArt> = {}
    for (const m of AssetLoader.MENTATS) {
      mentats[m] = {
        background: await this.picture('data/pictures/MENTAT' + m + '_CPS.index.png'),
        colours: palettes['MENTAT' + m + '.CPS'],
        shapes: await this.sheet('MENSHP' + m + '_SHP')
      }
    }
    return new CampaignArt({
      herald: { surface: await this.picture('data/pictures/HERALD_ENG.index.png'), colours: palettes['HERALD.ENG'] },
      misc: await this.picture('data/pictures/MISC_ENG.index.png'),
      mentats,
      mentatButtons: await this.sheet('MENTAT_ENG'),
      map: {
        frame: await this.picture('data/pictures/MAPMACH_CPS.index.png'),
        planet: await this.picture('data/pictures/PLANET_CPS.index.png'),
        dunemap: await this.picture('data/pictures/DUNEMAP_CPS.index.png'),
        regions: await this.picture('data/pictures/DUNERGN_CPS.index.png'),
        colours: palettes['DUNERGN.CPS'],
        planetColours: palettes['PLANET.CPS'],
        pieces: await this.sheet('PIECES_SHP'),
        arrows: await this.sheet('ARROWS_SHP'),
        click: await this.json<RegionClicks>('data/regions/rgnclk.json')
      }
    })
  }

  /** The factory window's art, baked from the original's screen (tools/bake-factory.ts). */
  async factory (): Promise<FactoryArt> {
    const layout = await this.json<FactoryLayout>('data/factory/factory.json')
    const down: Record<string, IndexedSurface> = {}
    for (const name of Object.keys(layout.buttons) as (keyof FactoryLayout['buttons'])[]) down[name] = await this.picture('data/factory/' + layout.buttons[name].picture)
    return new FactoryArt({ layout, background: await this.picture('data/factory/background.index.png'), down })
  }

  /** A data file, as the game's own exporters wrote it. */
  json<T> (path: string): Promise<T> {
    // The game's own export: its shape is the exporter's interface
    return this.browser.json(path) as Promise<T>
  }

  async picture (path: string): Promise<IndexedSurface> {
    return IndexedSurface.fromNumbers(await this.browser.image(path))
  }

  /** A shape file's sprites by its atlas. */
  async sheet (name: string): Promise<IndexedSheet> {
    const info = await this.json<ShapeFile>('data/shapes/' + name + '.json')
    return IndexedSheet.atlas(await this.picture('data/shapes/' + name + '.index.png'), info.frames)
  }

  async font (path: string): Promise<IndexedFont> {
    const f = await this.json<FontFile>(path)
    return new IndexedFont({ characters: f.characters, widths: f.widths, tops: f.tops, cellWidth: f.cellWidth, layers: f.layers, height: f.height })
  }

  /** A table keyed by type number ('0', '1', ...) as an array. */
  static list<T> (types: Record<string, T> | T[]): T[] {
    if (Array.isArray(types)) return types
    const out: T[] = []
    for (const k of Object.keys(types)) out[Number(k)] = types[k]
    return out
  }
}
