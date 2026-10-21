import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalFlowState } from '../tools/original/OriginalFlowState.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

describe('OriginalFlowState', () => {
  let memory: Memory
  let reader: OriginalFlowState

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalFlowState({ memory, names })
    // An empty claimed ring names its own head, as the original's does
    memory.setLong(names.at('claimedGroups'), names.at('claimedGroups'))
  })

  it('should write the flow\'s words and read them back the same', () => {
    const values = { startWanted: 1, framesPerWait: 2, shipCount: 3, inputDevice: 4, shipRecord: 0x29800 }
    reader.write(values)
    expect(reader.read()).toEqual(values)
  })
})
