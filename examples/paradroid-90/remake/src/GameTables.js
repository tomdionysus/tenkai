// The original's data the game reads, exported (remake/data/tables.json, tools/export/data.mjs): its small tables by
// name, the robot classes, the weapons, the sine table, the database's picture and word list, the script globals the
// scripts name, the animation lists by name, and the things the records name by place (contact boxes, clip boxes, bar
// frames, the furniture groups' overlay places, the palettes).

import { Table } from './Table.js'
import { RobotClasses } from './RobotClasses.js'
import { Weapons } from './Weapons.js'
import { DatabasePicture } from './DatabasePicture.js'
import { WordList } from './WordList.js'
import { ContactBox } from './ContactBox.js'
import { ClipBox } from './ClipBox.js'
import { BarFrame } from './BarFrame.js'
import { Animation } from './Animation.js'
import { Placed } from './Placed.js'
import { Named } from './Named.js'
import { ColourPalette } from './ColourPalette.js'

const HEX = 16

export class GameTables {
  /** @param {object} exported tables.json */
  constructor (exported) {
    const placed = (kind, values, make) => new Placed(kind, Object.entries(values).map(([k, v]) => [parseInt(k, HEX), make(v, parseInt(k, HEX))]))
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
  table (name) {
    const t = this.tables.get(name)
    if (!t) throw new Error('no table named ' + name)
    return t
  }

  /** A script global by its offset into the variables (one the concepts do not hold). */
  global (offset) {
    const v = this.globals.get(offset)
    if (v === undefined) throw new Error('no script global exported at ' + offset)
    return v
  }
}
