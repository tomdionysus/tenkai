import { describe, it, expect, vi } from 'vitest'
import { Keyboard } from '../src/Keyboard.ts'
import type { KeyboardOptions } from '../src/Keyboard.ts'
import type { Input } from '../../../index.ts'
import { stub } from './support/stub.ts'

describe('Keyboard', () => {
  it('should scroll the map every fifth tick an arrow is held, and press the letters order buttons', () => {
    const map = { scrollBy: vi.fn() }
    const buttons = { shortcut: vi.fn() }
    const keyboard = new Keyboard({ map: stub<KeyboardOptions['map']>(map), buttons: stub<KeyboardOptions['buttons']>(buttons) })
    const input = stub<Input>({ axis: (a: string, b: string) => (a === 'left' ? 1 : 0), pressed: (k: string) => k === 'KeyM' })
    keyboard.update(input, 4)
    expect(map.scrollBy).not.toHaveBeenCalled()
    keyboard.update(input, 5)
    expect(map.scrollBy).toHaveBeenCalledWith(1, 0)
    expect(buttons.shortcut.mock.calls).toEqual([['M'], ['M']])
  })
})
