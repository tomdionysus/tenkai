import fs from 'fs'
import { OriginalFade } from '../tools/original/OriginalFade.js'
import { Memory } from '../tools/original/Memory.js'
import { Names } from '../remake/src/Names.js'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../remake/data/names.json', import.meta.url))))

describe('OriginalFade', () => {
  let memory, reader

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalFade({ memory, names })
  })

  it('should write a fade and read it back the same', () => {
    const values = { step: 0xfff0, level: 128, target: 255, palette: 0x1234 }
    reader.write(values)
    expect(reader.read()).toEqual(values)
  })
})
