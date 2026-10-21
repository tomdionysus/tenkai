import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalControls } from '../tools/original/OriginalControls.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

describe('OriginalControls', () => {
  let memory: Memory
  let reader: OriginalControls

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalControls({ memory, names })
  })

  it('should read the stick signed and write the controls with the clock', () => {
    reader.write({ x: -1, y: 1, angle: -2, fireHeld: 1, fireBefore: 0, firePressed: 1, fireHeldStill: 0 }, 77)
    expect(reader.read()).toEqual({ x: -1, y: 1, angle: -2, fireHeld: 1, fireBefore: 0, firePressed: 1, fireHeldStill: 0 })
    expect(reader.clock()).toBe(77)
  })
})
