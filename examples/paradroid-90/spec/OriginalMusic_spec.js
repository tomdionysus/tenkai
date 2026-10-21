import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalMusic } from '../tools/original/OriginalMusic.js'
import { Memory } from '../tools/original/Memory.js'
import { Names } from '../common/Names.js'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url))))

describe('OriginalMusic', () => {
  let memory, reader

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalMusic({ memory, names })
  })

  it('should read the music\'s words', () => {
    memory.setWord(names.at('music'), 3)
    memory.setByte(names.at('musicPlaying'), 1)
    expect(reader.read()).toEqual({ number: 3, volumeTarget: 0, volumeStep: 0, playing: 1 })
  })
})
