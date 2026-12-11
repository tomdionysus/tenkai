// The object scripts exported, decoded: every instruction a script can reach, walked from the scripts the game names,
// the deck's listed things' scripts, the shot kinds, the robot classes' bodies and the mobs alive at the start, through
// the operands that name scripts and init lists (Operation.operands) and the init lists' script fields. Writes
// data/scripts.json: { instructions: { place: [head, a, b, c] }, lists: { place: [[offset, value, wide], ...,
// end] } } (places in hex), what the remake's ScriptBook runs from.
//
//   npx tsx tools/export/scripts.ts
import fs from 'fs'
import path from 'path'
import { OriginalGame } from '../checks/OriginalGame.ts'
import { Memory } from '../original/Memory.ts'
import { Names } from '../../common/Names.ts'
import { OriginalState } from '../original/OriginalState.ts'
import { ScriptReader } from '../original/ScriptReader.ts'
import { Operation } from '../original/Operation.ts'
import type { Instruction } from '../original/Instruction.ts'
import type { NamesData, ScriptsData } from '../../common/types.ts'

const root = OriginalGame.root
const data = (n: string): Buffer => fs.readFileSync(path.join(root, 'data', n))
const names = new Names(JSON.parse(data('names.json').toString()) as NamesData)
const memory = new Memory({ chip: data('start/chip.bin'), slow: data('start/slow.bin') })
const book = new ScriptReader({ data: memory, size: names.field('size') })
const fields = names.fields
// The fields that hold scripts: a mob's own place, its handlers (the four longs after it), its timer's, animation's
// and contacts' scripts, where a contact resumes, and its loops' starts
const SCRIPT_FIELDS = new Set([fields.pc, fields.pc + 4, fields.pc + 8, fields.pc + 12, fields.pc + 16, fields.timerScript, fields.animationScript, fields.contactScript, fields.resumeAt, fields.loopStart, fields.repeatStart])
const LIMIT = 200000
// How far a loop's or a switch's marker can be
const REACH = 400
// The program's place in memory: scripts are within it
const PROGRAM = [0x1000, 0x4d2f8]

const scripts = new Set<number>()
const lists = new Set<number>()
const queue: ['script' | 'fields' | 'list', number][] = []
// A place that cannot be a script (odd, or outside the program) is an operand the instruction does not use
const script = (at: number): void => {
  if (!at || (at & 1) || at < PROGRAM[0] || at >= PROGRAM[1]) return
  if (!scripts.has(at)) {
    scripts.add(at)
    queue.push(['script', at])
  }
}
const list = (at: number, fieldsOnly: boolean): void => { if (at && !lists.has(at)) { lists.add(at); queue.push([fieldsOnly ? 'fields' : 'list', at]) } }

// An init list (see InitList): the scripts it sets, and the script after it unless it sets the mob's own
const initList = (at: number, fieldsOnly: boolean): void => {
  let l
  try { l = book.list(at) } catch  { return }
  let setsPc = false
  for (const [offset, value, long] of l.sets) {
    if (!long) continue
    if (offset === fields.pc) setsPc = true
    if (SCRIPT_FIELDS.has(offset)) script(value)
  }
  if (!fieldsOnly && !setsPc) script(l.end)
}

// The first instruction from a place on that the test accepts, within reach; null if none
const ahead = (at: number, accept: (x: Instruction) => boolean): Instruction | null => {
  for (let n = 0; n < REACH && at >= PROGRAM[0] && at < PROGRAM[1]; n++) {
    const x = book.at(at)
    if (accept(x)) return x
    at = x.next
  }
  return null
}

// A script from a place: each instruction, its place operands followed, on to the next unless it ends the run
const walk = (at: number): void => {
  for (let n = 0; n < LIMIT; n++) {
    const i = book.at(at)
    const kinds = Operation.operands(i.name)
    for (const k of ['a', 'b', 'c'] as const) {
      const kind = kinds[k]
      if (!kind || !i[k]) continue
      if (i.count < (kinds.count || 0)) continue
      const place = i.at + i[k]
      if (kind === 'script') script(place)
      else if (kind === 'list') list(place, false)
      else if (kind === 'fields') list(place, true)
    }
    // A loop of no turns goes on past its end marker; a switch after one of its cases, or its end (a marker not
    // within reach: data the walk ran into, not a script)
    if (kinds.skipsTo) {
      const end = ahead(i.next, (x) => x.is(kinds.skipsTo as string))
      if (end) script(end.next)
    }
    if (kinds.cases) {
      const cases: number[] = []
      const end = ahead(i.next, (x) => { if (x.is('case')) cases.push(x.next); return x.is('switchEnd') })
      if (end) for (const at of cases.concat(end.next)) script(at)
    }
    if (kinds.ends) return
    if (scripts.has(i.next) && n > 0) return
    at = i.next
    if (at < PROGRAM[0] || at >= PROGRAM[1]) return
    if (book.read.size > LIMIT) throw new Error('the walk ran away at ' + at.toString(16))
  }
}

// The roots
for (const name of Object.keys(names.places)) if (name.endsWith('Script') && name !== 'deckObjectScripts') list(names.at(name), false)
// The template every new mob starts from
list(names.at('template'), true)
const typeScripts = names.at('deckObjectScripts')
for (let t = 0; t < 256; t++) {
  const v = memory.long(typeScripts + t * 4)
  if (v >= PROGRAM[0] && v < PROGRAM[1]) list(v, false)
  else if (v) break
}
const CLASS_SIZE = 0x2e
const classAt = names.at('robotClasses')
const classField = names.records.class
const original = new OriginalState({ memory, names })
const last = original.consoles.read().robotLast
const shots = names.at('shotKinds')
for (let k = 0; k <= last; k += CLASS_SIZE) {
  const cls = { body: memory.long(classAt + k + classField.body), weapon: memory.word(classAt + k + classField.weapon) }
  if (cls.body) list(cls.body, false)
  const weapon = cls.weapon & 0x7fff
  for (let d = 0; d < 0x20; d += 4) {
    const v = memory.long(shots + weapon + d)
    if (v >= PROGRAM[0] && v < PROGRAM[1]) list(v, false)
  }
}
for (const head of ['objects', 'spareObjects', 'pausedObjects', 'parkedObjects']) {
  for (let a = memory.long(names.at(head)), g = 0; a && g < 4000; a = memory.long(a), g++) {
    for (const o of SCRIPT_FIELDS) script(memory.long(a + o))
  }
}

while (queue.length) {
  const [kind, at] = queue.shift() as ['script' | 'fields' | 'list', number]
  if (kind === 'script') walk(at)
  else initList(at, kind === 'fields')
}

const out: ScriptsData = { instructions: {}, lists: {} }
for (const [at, i] of [...book.read].sort((x, y) => x[0] - y[0])) out.instructions[at.toString(16)] = [i.head, i.a, i.b, i.c]
for (const [at, l] of [...book.lists].filter(([, l]) => l).sort((x, y) => x[0] - y[0])) out.lists[at.toString(16)] = l.sets.map(([o, v, long]) => [o, v, long ? 1 : 0]).concat([l.end])
fs.writeFileSync(path.join(root, 'data/scripts.json'), JSON.stringify(out) + '\n')
console.log('scripts: ' + scripts.size + ' entries, ' + lists.size + ' init lists, ' + book.read.size + ' instructions')
