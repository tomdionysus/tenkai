import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalState } from '../tools/original/OriginalState.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

describe('OriginalState', () => {
  let memory: Memory
  let state: OriginalState

  beforeEach(() => {
    memory = new Memory()
    state = new OriginalState({ memory, names })
    // An empty claimed ring names its own head, as the original's does
    memory.setLong(names.at('claimedGroups'), names.at('claimedGroups'))
  })

  describe('census', () => {
    it('should give every concept, the random generator without its noise walk', () => {
      const c = state.census()
      expect(Object.keys(c)).toEqual(['random', 'player', 'flags', 'controls', 'clock', 'mobs', 'furniture', 'deck', 'ship', 'view', 'fade', 'palettes', 'text', 'transfer', 'consoles', 'highScores', 'scripts', 'flowState', 'strips', 'listings', 'texts'])
      expect(Object.keys(c.random)).toEqual(['taps', 'table', 'sequence'])
      expect((c.flowState as Record<string, unknown>).framesPerWait).toBeUndefined()
    })
  })
})
