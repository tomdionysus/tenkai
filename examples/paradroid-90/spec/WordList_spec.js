import { describe, it, expect } from 'vitest'
import { WordList } from '../common/WordList.js'
import { Memory } from '../tools/original/Memory.js'
import { WordListReader } from '../tools/original/WordListReader.js'

describe('WordList', () => {
  const at = 0x7000
  const memory = () => {
    const m = new Memory()
    m.setWord(at, 6)
    m.setWord(at + 2, 9)
    m.setWord(at + 4, 12)
    const letters = 'HI\0BOT\0\0'
    for (let i = 0; i < letters.length; i++) m.setByte(at + 6 + i, letters.charCodeAt(i))
    return m
  }

  it('should give a word\'s letters by its number', () => {
    const list = WordListReader.read(memory(), at)
    expect(list.word(0)).toEqual([0x48, 0x49])
    expect(list.word(1)).toEqual([0x42, 0x4f, 0x54])
  })

  it('should give an empty word for one that starts at its end', () => {
    expect(WordListReader.read(memory(), at).word(2)).toEqual([])
  })

  it('should read as many words as the offsets before the first word', () => {
    expect(WordListReader.read(memory(), at).words.length).toBe(3)
  })

  it('should be built from its words\' letters', () => {
    const list = new WordList([[0x41], [0x42, 0x43]])
    expect(list.word(1)).toEqual([0x42, 0x43])
  })

  it('should refuse a word it does not have', () => {
    expect(() => new WordList([[0x41]]).word(1)).toThrow('no word 1 in the word list')
  })
})
