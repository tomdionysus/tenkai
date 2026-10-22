// Shadow of the Beast II's words: every message the game shows and everything the people say, read from the play
// program and each place's files as they are in memory (data/program.bin, data/creatures/<place>.bin;
// notes/talk.md has the rules), written as readable data for src/Talk.ts.
//
// Writes:
//
//   data/talk/program.json      the program's own messages and answers: { messages, answers: { <name>: Answer } }
//   data/talk/<place>.json      the place's: { messages, people, placeMessages }
//     messages   { <name>: { lines: [first, second], kind, address } }: kind "plain", "question" (an answer is typed
//                after it), "digits" (a number is typed) or "later" (the next answer follows 200 frames on);
//                address is where the message is in the original, for as long as the slots keep it
//     people     { <talk list address>: { talk, offers } }: a person's talk list (keyed by its address, which the
//                creature definitions carry as legacy.talk) and offer list (legacy.offers):
//       talk     an Answer: { routine, message, then, words }: the routine that runs before the message (an address,
//                null for none; src/TalkRoutines.ts), the message's name, the answer that follows a "later" message,
//                and for a question the words looked for in the typed line, each { word, answer: Answer }
//       offers   { always: message } (all they say), or { routine, items: [{ item, answer: Answer }] }
//     placeMessages  [{ place, x: [lo, hi], y: [lo, hi], facing, message }]: messages shown at a camera range in a
//                place (facing: 1 right, 0 left, -1 either)
//
//   npx tsx tools/talk.ts

import fs from 'fs'
import path from 'path'
import { Memory, CHIP } from './memory.ts'

const GAME = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const DATA = path.join(GAME, 'data')

/** Where the data files go in the original's memory, and the region the places' files fill */
const PROGRAM_AT = 0x256
const REGION: [number, number] = [0xa000, 0xeb7e]
/** The program's own messages, and its own answers (a routine and a message: the first place's name shown by a new
 * game, "I DON'T WANT THAT.", the money and the score) (notes/talk.md) */
const PROGRAM_MESSAGES: Record<string, number> = {
  askAboutWhat: 0x296,
  noOneHere: 0x2d2a,
  notUnderstood: 0x2d54,
  noLife: 0x2d6f
}
const PROGRAM_ANSWERS: Record<string, number> = {
  firstPlace: 0x26d8,
  notWanted: 0x2d22,
  score: 0x2976
}
/** The place messages' table ($308C): entries of 20 bytes */
const PLACE_MESSAGES = 0x308c
const PLACE_MESSAGE_COUNT = 1
/** The script commands that set a person's talk and offer lists (the word's value, then a relative word) */
const TALK_COMMAND = 0x1ba
const OFFERS_COMMAND = 0x1ca

type Kind = 'plain' | 'question' | 'digits' | 'later'
interface Message { lines: [string, string], kind: Kind, address: number }
interface Answer { routine: number | null, message: string, then?: Answer, words?: Array<{ word: string, answer: Answer }> }
interface Offers { always?: string, routine?: number | null, items?: Array<{ item: number, answer: Answer }> }

/** A message's text and kind. */
function message (m: Memory, at: number): { lines: [string, string], kind: Kind } {
  let a = at
  const first = m.b(a)
  const kind: Kind = first === 0xff ? 'question' : first === 0xfd ? 'digits' : first === 0xfe ? 'later' : 'plain'
  if (kind !== 'plain') a++
  const lines: string[] = ['']
  for (let i = 0; i < 120 && m.b(a); i++, a++) {
    const c = m.b(a)
    if (c === 0xff) lines.push('')
    else lines[lines.length - 1] += String.fromCharCode(c)
  }
  return { lines: [lines[0], lines[1] ?? ''], kind }
}

/** The messages of one file, named by their words: the first line's words, up to four, lower-cased, hyphened, a
 * number added where another message has the same. */
class Messages {
  declare m: Memory
  declare out: Record<string, Message>
  declare byAddress: Map<number, string>

  constructor (m: Memory) {
    this.m = m
    this.out = {}
    this.byAddress = new Map()
  }

  name (at: number, given?: string): string {
    const had = this.byAddress.get(at)
    if (had) return had
    const { lines, kind } = message(this.m, at)
    let base = given ?? lines[0].toLowerCase().replace(/[^a-z0-9 ]/g, '').trim().split(/\s+/).filter(Boolean).slice(0, 4).join('-')
    if (!base) base = 'message'
    let name = base
    for (let n = 2; this.out[name]; n++) name = base + '-' + n
    this.out[name] = { lines, kind, address: at }
    this.byAddress.set(at, name)
    return name
  }
}

/** A person's lists walked (notes/talk.md): an answer is a routine and a message; a later message is followed by
 * another answer; a question by its words, each with its answer. */
class People {
  declare m: Memory
  declare messages: Messages
  declare seen: Map<number, Answer>

  constructor (m: Memory, messages: Messages) {
    this.m = m
    this.messages = messages
    this.seen = new Map()
  }

  answer (a: number, depth = 0): Answer {
    const had = this.seen.get(a)
    if (had) return had
    const m = this.m
    const r = m.l(a)
    const at = m.l(a + 4)
    const out: Answer = { routine: r > 1 ? r : null, message: this.messages.name(at) }
    this.seen.set(a, out)
    if (depth > 12) return out
    const flag = m.b(at)
    if (flag === 0xfe) out.then = this.answer(a + 8, depth + 1)
    if (flag === 0xff || flag === 0xfd) {
      const n = m.w(a + 8)
      out.words = []
      for (let i = 0; i < n && i < 40; i++) {
        const e = a + 10 + i * 8
        const w = m.l(e)
        let word = ''
        for (let k = 0; k < m.b(w) && k < 40; k++) word += String.fromCharCode(m.b(w + 1 + k))
        out.words.push({ word, answer: this.answer(m.l(e + 4), depth + 1) })
      }
    }
    return out
  }

  offers (at: number): Offers {
    const m = this.m
    const r = m.l(at)
    if (r === 1) return { always: this.messages.name(m.l(at + 4)) }
    const n = m.w(at + 4)
    const items: Array<{ item: number, answer: Answer }> = []
    for (let i = 0; i < n && i < 20; i++) {
      const e = at + 6 + i * 6
      items.push({ item: m.w(e), answer: this.answer(m.l(e + 2)) })
    }
    return { routine: r > 1 ? r : null, items }
  }
}

/** The memory of a place: the program and the place's files. */
function memory (place: string | null): Memory {
  const bytes = new Uint8Array(CHIP)
  bytes.set(fs.readFileSync(path.join(DATA, 'program.bin')), PROGRAM_AT)
  if (place) bytes.set(fs.readFileSync(path.join(DATA, 'creatures', place + '.bin')), REGION[0])
  return new Memory(bytes)
}

const inRegion = (a: number): boolean => a >= REGION[0] && a < REGION[1]

function main (): void {
  fs.mkdirSync(path.join(DATA, 'talk'), { recursive: true })
  const program = memory(null)
  const programMessages = new Messages(program)
  for (const [name, at] of Object.entries(PROGRAM_MESSAGES)) programMessages.name(at, name)
  const programPeople = new People(program, programMessages)
  const answers: Record<string, Answer> = {}
  for (const [name, at] of Object.entries(PROGRAM_ANSWERS)) answers[name] = programPeople.answer(at)
  fs.writeFileSync(path.join(DATA, 'talk', 'program.json'), JSON.stringify({ messages: programMessages.out, answers }))
  console.log('program: ' + Object.keys(programMessages.out).length + ' messages')
  const creatures = JSON.parse(fs.readFileSync(path.join(DATA, 'creatures.json'), 'utf8')) as { places: Record<string, unknown> }
  for (const place of Object.keys(creatures.places)) {
    const m = memory(place)
    const messages = new Messages(m)
    const people = new People(m, messages)
    const data = JSON.parse(fs.readFileSync(path.join(DATA, 'creatures', place + '.json'), 'utf8')) as { groups: Array<{ creatures: Array<{ legacy: { talk: number, offers: number, message: number } }> }> }
    const talks = new Set<number>()
    const offers = new Set<number>()
    for (const g of data.groups) {
      for (const c of g.creatures) {
        if (c.legacy.talk) talks.add(c.legacy.talk)
        if (c.legacy.offers) offers.add(c.legacy.offers)
        if (c.legacy.message) messages.name(c.legacy.message)
      }
    }
    // The lists the scripts set: a command's word followed by a relative word pointing into the place's files
    for (let a = REGION[0]; a < REGION[1]; a += 2) {
      const w = m.w(a)
      if (w !== TALK_COMMAND && w !== OFFERS_COMMAND) continue
      const t = a + m.sw(a + 2)
      if (!inRegion(t)) continue
      ;(w === TALK_COMMAND ? talks : offers).add(t)
    }
    const out: Record<string, { talk?: Answer, offers?: Offers }> = {}
    for (const t of [...talks].sort((a, b) => a - b)) out[t] = { ...out[t], talk: people.answer(t) }
    for (const o of [...offers].sort((a, b) => a - b)) out[o] = { ...out[o], offers: people.offers(o) }
    const placeMessages: Array<{ place: number, x: [number, number], y: [number, number], facing: number, message: string }> = []
    for (let i = 0; i < PLACE_MESSAGE_COUNT; i++) {
      const e = PLACE_MESSAGES + i * 20
      placeMessages.push({ place: m.w(e), x: [m.sw(e + 2), m.sw(e + 4)], y: [m.sw(e + 6), m.sw(e + 8)], facing: m.sw(e + 10), message: messages.name(m.l(e + 12)) })
    }
    fs.writeFileSync(path.join(DATA, 'talk', place + '.json'), JSON.stringify({ messages: messages.out, people: out, placeMessages }))
    console.log(place + ': ' + Object.keys(messages.out).length + ' messages, ' + Object.keys(out).length + ' people')
  }
}

main()
