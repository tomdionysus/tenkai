import { describe, it, expect } from 'vitest'
import { StatusText } from '../src/StatusText.ts'
import type { MessagesData } from '../common/types.ts'

describe('StatusText', () => {
  // (sparse tables stand in for the data's lists)
  const messages = {
    status: { 1: '{63} IS {5}', 2: 'BATTLEPOD , DESTROYED', 3: 'LEVEL {37} LOW', 4: 'PLAIN' },
    text: { 7: 'THE {5} ROOM' },
    words: { 5: 'READY' },
    numbers: { 2: 'TWO' }
  } as unknown as MessagesData
  const text = new StatusText(messages, () => 'CAPTAIN TWEDDELL')

  it('should expand a status message, the officer\'s title and a number word', () => {
    expect(text.status(1)).toEqual('CAPTAIN TWEDDELL IS READY')
    expect(text.status(2, 2)).toEqual('BATTLEPOD TWO DESTROYED')
    expect(text.status(2)).toEqual('BATTLEPOD DESTROYED')
    expect(text.status(3, 9)).toEqual('LEVEL 9 LOW')
    expect(text.status(4)).toEqual('PLAIN')
    expect(text.status(99)).toEqual('')
    expect(text.status(0x3a, 5)).toEqual('5 MINUTES TO SELF DESTRUCT')
  })

  it('should expand a screen text', () => {
    expect(text.screen(7)).toEqual('THE READY ROOM')
    expect(text.screen(8)).toEqual('')
  })
})
