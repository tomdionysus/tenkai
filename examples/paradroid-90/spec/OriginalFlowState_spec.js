import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalFlowState } from '../tools/original/OriginalFlowState.js'
import { Memory } from '../tools/original/Memory.js'
import { Names } from '../common/Names.js'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url))))

describe('OriginalFlowState', () => {
  let memory, reader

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
