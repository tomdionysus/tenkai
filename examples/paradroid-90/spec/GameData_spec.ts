import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'fs'
import { GameData } from '../common/GameData.ts'
import type { FontsData } from '../common/types.ts'

const text = (file: string) => fs.readFileSync(new URL('../data/' + file, import.meta.url), 'utf8')

describe('GameData', () => {
  let data: GameData

  beforeAll(() => {
    data = GameData.read(text)
  })

  it('should read the scripts as exported', () => {
    expect(data.scripts).toEqual(JSON.parse(text('scripts.json')))
  })

  it('should decode the fonts and inks, by name', () => {
    const fonts = JSON.parse(text('fonts.json')) as FontsData
    const first = fonts.fonts[0]
    expect(data.fonts.of(first.name).height).toBe(first.height)
    expect(data.inks.named(parseInt(fonts.inks[0].name, 16))).not.toBeNull()
  })

  it('should keep only the frames\' sizes', () => {
    expect(Object.keys(data.frames[0])).toEqual(['width', 'height', 'dx', 'dy'])
  })
})
