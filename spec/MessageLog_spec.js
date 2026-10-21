import { describe, it, expect } from 'vitest'
import MessageLog from '../lib/MessageLog.js'

describe('MessageLog', () => {
  it('should show a message for its hold, replace at once, and restart a repeat', () => {
    const log = new MessageLog({ hold: 3 })
    log.say('a')
    expect(log.text).toBe('a')
    log.step(); log.step()
    log.say('a')
    log.step(); log.step()
    expect(log.text).toBe('a')
    log.step()
    expect(log.text).toBe('')
    log.say('b')
    log.say('c', 1)
    expect(log.texts).toEqual(['c'])
    log.step()
    expect(log.texts).toEqual([])
  })

  it('should keep so many lines, the oldest dropped', () => {
    const log = new MessageLog({ lines: 2, hold: 10 })
    log.say('one'); log.say('two'); log.say('three')
    expect(log.texts).toEqual(['two', 'three'])
    log.clear()
    expect(log.texts).toEqual([])
  })
})
