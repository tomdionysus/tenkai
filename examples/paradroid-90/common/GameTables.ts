// The original's data the game reads, exported (data/tables.json, tools/export/data.ts): its small tables by
// name, the robot classes, the weapons, the sine table, the database's picture and word list, the script globals the
// scripts name, the animation lists by name, and the things the records name by place (contact boxes, clip boxes, bar
// frames, the furniture groups' overlay places, the palettes).

import { Table } from './Table.ts'
import { RobotClasses } from './RobotClasses.ts'
import { Weapons } from './Weapons.ts'
import { DatabasePicture } from './DatabasePicture.ts'
import { WordList } from './WordList.ts'
import { ContactBox } from './ContactBox.ts'
import { ClipBox } from './ClipBox.ts'
import { BarFrame } from './BarFrame.ts'
import { Animation } from './Animation.ts'
import { Placed } from './Placed.ts'
import { Named } from './Named.ts'
import { ColourPalette } from './ColourPalette.ts'
import type { TablesJson } from './types.ts'

const HEX = 16

export class GameTables {
  declare tables: Map<string, Table>
  declare classes: RobotClasses
  declare weapons: Weapons
  declare sines: number[]
  declare database: DatabasePicture
  declare words: WordList
  declare globals: Map<number, number>
  declare boxes: Placed<ContactBox>
  declare clips: Placed<ClipBox>
  declare barFrames: Placed<BarFrame>
  declare animations: Named<Animation>
  declare palettes: Placed<ColourPalette>
  declare overlayPlaces: Placed<Table>

  /** @param exported tables.json */
  constructor (exported: TablesJson) {
    const placed = <V, T>(kind: string, values: Record<string, V>, make: (v: V, place: number) => T): Placed<T> => new Placed(kind, Object.entries(values).map(([k, v]) => [parseInt(k, HEX), make(v, parseInt(k, HEX))] as const))
    this.tables = new Map(Object.entries(exported.tables).map(([name, t]) => [name, new Table(t)]))
    this.classes = new RobotClasses(exported.classes)
    this.weapons = new Weapons({ shots: this.table('shotKinds'), places: exported.shotPlaces })
    this.sines = exported.sines
    this.database = new DatabasePicture(exported.database)
    this.words = new WordList(exported.words)
    this.globals = new Map(Object.entries(exported.globals).map(([k, v]) => [Number(k), v]))
    this.boxes = placed('contact box', exported.boxes, (v) => new ContactBox(v))
    this.clips = placed('clip box', exported.clips, (v) => new ClipBox(v))
    this.barFrames = placed('bar frame', exported.barFrames, (v) => new BarFrame(v))
    this.animations = new Named('animation list', Object.fromEntries(Object.entries(exported.animations).map(([name, entries]) => [name, new Animation({ name, entries })])))
    this.palettes = placed('palette', exported.palettes, (colours) => new ColourPalette(colours))
    this.overlayPlaces = placed('overlay places', exported.overlayPlaces, (entries) => new Table({ kind: 's8', entries }))
  }

  /** A small table by its name. */
  table (name: string): Table {
    const t = this.tables.get(name)
    if (!t) throw new Error('no table named ' + name)
    return t
  }

  /** A script global by its offset into the variables (one the concepts do not hold). */
  global (offset: number): number {
    const v = this.globals.get(offset)
    if (v === undefined) throw new Error('no script global exported at ' + offset)
    return v
  }
}
