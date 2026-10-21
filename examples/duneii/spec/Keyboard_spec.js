import { describe, it, expect, vi } from 'vitest'
import { Keyboard } from '../src/Keyboard.js'

describe('Keyboard', () => {
  it('should scroll the map every fifth tick an arrow is held, and press the letters order buttons', () => {
    const map = { scrollBy: vi.fn() }
    const buttons = { shortcut: vi.fn() }
    const keyboard = new Keyboard({ map, buttons })
    const input = { axis: (a, b) => (a === 'left' ? 1 : 0), pressed: (k) => k === 'KeyM' }
    keyboard.update(input, 4)
    expect(map.scrollBy).not.toHaveBeenCalled()
    keyboard.update(input, 5)
    expect(map.scrollBy).toHaveBeenCalledWith(1, 0)
    expect(buttons.shortcut.mock.calls).toEqual([['M'], ['M']])
  })
})
