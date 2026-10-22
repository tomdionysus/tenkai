import { describe, it, expect } from 'vitest'
import { IndexedSurface, Input } from '../../../index.ts'
import { Hero } from '../src/Hero.ts'

const input = (held: string[]): Input => {
  const i = new Input({ target: null, bindings: { left: ['ArrowLeft'], right: ['ArrowRight'] } })
  for (const code of held) i.keyDown({ code })
  i.beginStep()
  return i
}

describe('Hero', () => {
  it('should run at the original speed while left or right is held, facing that way', () => {
    const hero = new Hero({ sheet: new IndexedSurface({ width: 8, height: 8 }), x: 100, y: 50 })
    const right = input(['ArrowRight'])
    for (let i = 0; i < 10; i++) hero.update(right)
    expect([hero.x, hero.facing, hero.action]).toEqual([100 + 10 * Hero.RUN_SPEED, 'right', 'run'])
    const left = input(['ArrowLeft'])
    hero.update(left)
    expect([hero.x, hero.facing]).toEqual([100 + 9 * Hero.RUN_SPEED, 'left'])
  })

  it('should stand facing the way it last ran, and step through the running frames', () => {
    const hero = new Hero({ sheet: new IndexedSurface({ width: 8, height: 8 }), x: 0, y: 0 })
    const right = input(['ArrowRight'])
    const frames = []
    for (let i = 0; i < Hero.RUN_FRAME_STEPS * 3; i++) {
      hero.update(right)
      frames.push(hero.frame)
    }
    expect(new Set(frames).size).toBe(3)
    hero.update(input([]))
    expect([hero.action, hero.frame]).toEqual(['stand', Hero.FRAMES.stand.right[0]])
  })
})
