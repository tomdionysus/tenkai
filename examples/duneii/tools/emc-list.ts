// The three EMC scripts (UNIT, BUILD, TEAM) as listings in listings/scripts/, entry points named by unit or
// structure type and script functions by their OpenDUNE names (from notes/script-functions.md's tables).
//
//   npx tsx tools/emc-list.ts

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { EmcListing } from '../../../tools/amiga/js/EmcListing.ts'
import type { ScriptFile, TypeTable } from '../common/types.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const data = (p: string): unknown => JSON.parse(fs.readFileSync(path.join(root, 'data', p), 'utf8'))
const notes = fs.readFileSync(path.join(root, 'notes/script-functions.md'), 'utf8')

// Each table of notes/script-functions.md: rows '| $nn | $addr | Script_Name: ...'
const tables: Record<string, string[]> = {}
let current: string[] | null = null
for (const line of notes.split('\n')) {
  const heading = line.match(/^## (\w+)/)
  if (heading) current = tables[heading[1].toLowerCase()] = []
  const row = line.match(/^\| \$([0-9a-f]+) \| [^|]* \| (Script_\w+)/)
  if (row && current) current[parseInt(row[1], 16)] = row[2].replace(/^Script_/, '')
}

const typeNames = (file: string) => {
  // The game's own export of the program's tables
  const types = (data(file) as TypeTable<{ name: string }>).types
  return Object.keys(types).map((k) => (types as Record<string, { name: string }>)[k].name)
}
const scripts: [string, string[] | undefined, string[] | null][] = [
  ['UNIT_EMC', tables.units, typeNames('units.json')],
  ['BUILD_EMC', tables.structures, typeNames('structures.json')],
  ['TEAM_EMC', tables.team, null]
]
fs.mkdirSync(path.join(root, 'listings/scripts'), { recursive: true })
for (const [name, functions, types] of scripts) {
  // The game's own export of the script
  const s = data('scripts/' + name + '.json') as ScriptFile
  const entries: Record<string, number> = {}
  s.order.forEach((at, i) => { entries[(types && types[i]) || ('entry ' + i)] = at })
  const out = path.join(root, 'listings/scripts', name.replace('_EMC', '') + '.emc.txt')
  fs.writeFileSync(out, '; ' + s.file + ': ' + s.code.length + ' words (tools/emc-list.ts)\n' + new EmcListing({ code: s.code, entries, functions: functions || [] }).text())
  console.log('wrote ' + out)
}
