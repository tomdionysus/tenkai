import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalState } from '../tools/original/OriginalState.js'
import { Memory } from '../tools/original/Memory.js'
import { Names } from '../common/Names.js'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url))))

describe('OriginalState', () => {
  let memory, state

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
      expect(c.flowState.framesPerWait).toBeUndefined()
    })
  })
})
