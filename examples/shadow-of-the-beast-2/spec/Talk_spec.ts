import fs from 'fs'
import path from 'path'
import { describe, expect, it } from 'vitest'
import { Ram } from '../src/Ram.ts'
import { Talk } from '../src/Talk.ts'

const GAME = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')

/** The original's memory with the play program and Karamoon's people, a tree pygmy in the first slot near the
 * camera, his talk at $B560 (file 21's). */
const karamoon = (): Ram => {
  const ram = new Ram()
  ram.load(0x256, fs.readFileSync(path.join(GAME, 'data', 'program.bin')))
  ram.load(0xa000, fs.readFileSync(path.join(GAME, 'data', 'creatures', 'karamoon.bin')))
  const slot = Talk.SLOTS
  ram.setW(slot, 0x4400)
  ram.setW(slot + 2, 0x4100)
  ram.setW(slot + 4, 2)
  ram.setW(slot + 6, 32)
  ram.setW(slot + 0x1a, 0x50)
  ram.setW(slot + 0x1c, 0x40)
  ram.setL(slot + 0x22, 0xb560)
  ram.setW(Talk.CAMERA_X, 0x4400 + 8 - 0x190)
  ram.setW(Talk.CAMERA_Y, 0x4100 + 16 - 0x68)
  ram.setW(Talk.FADE, 0x16)
  return ram
}

const frames = (talk: Talk, n: number): void => {
  for (let i = 0; i < n; i++) talk.frame()
}

/** The original's program is not in the repository (the README says how it is made): a clone without it skips these. */
const without = !fs.existsSync(path.join(GAME, 'data', 'program.bin'))

describe.skipIf(without)('Talk', () => {
  it('asks the pygmy, takes TEN PINTS and runs the cheat with its answer', () => {
    const ram = karamoon()
    const routines: number[] = []
    const talk = new Talk({ ram, world: { routine: (a, _, next) => { routines.push(a); return next }, hurt: () => {} } })
    talk.key('KeyA')
    frames(talk, 2)
    expect(talk.text[0].trim()).toBe('ASK ABOUT WHAT ?')
    expect(talk.typing).toBe(true)
    for (const k of ['KeyT', 'KeyE', 'KeyN', 'Space', 'KeyP', 'KeyI', 'KeyN', 'KeyT', 'KeyS', 'Enter']) talk.key(k)
    frames(talk, 10)
    expect(talk.typing).toBe(false)
    // The window closes, then the answer
    frames(talk, 15)
    expect(routines).toEqual([0xb68e])
    expect(talk.text.map((l) => l.trim())).toEqual(['"THIS ONE\'S FOR YOU ROGER.', 'CHEAT MODE NOW ACTIVE."'])
  })

  it('answers a word it does not know, and finds shortened words within what was typed', () => {
    const ram = karamoon()
    const talk = new Talk({ ram, world: { routine: (_, __, next) => next, hurt: () => {} } })
    talk.key('KeyA')
    frames(talk, 2)
    for (const k of ['KeyF', 'KeyO', 'KeyO', 'Enter']) talk.key(k)
    frames(talk, 30)
    expect(talk.text[0].trim()).toBe('"I DON\'T UNDERSTAND THAT."')
    talk.key('Escape')
    frames(talk, 30)
    talk.key('KeyA')
    frames(talk, 15)
    for (const k of ['KeyZ', 'KeyE', 'KeyL', 'KeyE', 'KeyK', 'Enter']) talk.key(k)
    frames(talk, 40)
    expect(talk.text.map((l) => l.trim())).toEqual(['"STAY AWAY FROM HIM IF YOU KNOW', 'WHAT\'S GOOD FOR YOU."'])
  })

  it('says there is no one to talk to far from anyone', () => {
    const ram = karamoon()
    ram.setW(Talk.CAMERA_X, 0x1000)
    const talk = new Talk({ ram, world: { routine: (_, __, next) => next, hurt: () => {} } })
    talk.key('KeyA')
    frames(talk, 2)
    expect(talk.text[0].trim()).toBe('NO INTELLIGENT LIFE HERE !')
  })
})
