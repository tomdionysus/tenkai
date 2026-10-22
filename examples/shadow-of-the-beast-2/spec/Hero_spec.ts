import { describe, it, expect } from 'vitest'
import { IndexedSurface, Input } from '../../../index.ts'
import { Foreground } from '../src/Foreground.ts'
import { Ground } from '../src/Ground.ts'
import { Hero } from '../src/Hero.ts'

const input = (held: string[]): Input => {
  const i = new Input({ target: null, bindings: { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'] } })
  for (const code of held) i.keyDown({ code })
  i.beginStep()
  return i
}

// A place 6 tiles wide and 4 high, the tiles given by column; ground tiles from 0x90: 0x90 flat at line 10, 0x91 a
// slope from line 0 at its left to 30 at its right, 0x92 with no ground; 0xc0 a wall both ways
const FLAT = 0x90
const SLOPE = 0x91
const HOLE = 0x92
const WALL = 0xc0
const place = (columns: number[][]): Ground => {
  const heights = Array.from({ length: 56 }, () => new Array(16).fill(Ground.NONE))
  heights[0] = new Array(16).fill(10)
  heights[1] = Array.from({ length: 16 }, (_, c) => c * 2)
  const foreground = new Foreground({
    tiles: new IndexedSurface({ width: 8, height: 8 }),
    map: { columns: columns.length, rows: 4, tiles: columns.flat() }
  })
  return new Ground({ foreground, data: { first: 0x90, heights } })
}
const hero = (ground: Ground, x: number, y: number): Hero =>
  new Hero({ sheet: new IndexedSurface({ width: 8, height: 8 }), ground, x, y })
const steps = (h: Hero, held: string[], n: number): void => {
  const i = input(held)
  for (let s = 0; s < n; s++) h.update(i)
}

describe('Hero', () => {
  const flat = (): Ground => place(Array.from({ length: 6 }, () => [0, 0, FLAT, 0]))

  it('should run at the original speed while left or right is held, facing that way', () => {
    const h = hero(flat(), 100, 74)
    steps(h, ['ArrowRight'], 10)
    expect([h.x, h.y, h.facing, h.action]).toEqual([100 + 10 * Hero.RUN_SPEED, 74, 'right', 'run'])
    steps(h, ['ArrowLeft'], 6)
    expect([h.x, h.facing]).toEqual([100 + 9 * Hero.RUN_SPEED, 'left'])
  })

  it('should turn on the spot, stand a step facing the new way, then run, as the original shows it', () => {
    const h = hero(flat(), 100, 74)
    const left = input(['ArrowLeft'])
    const seen = []
    for (let i = 0; i < 9; i++) {
      h.update(left)
      seen.push(h.frame + '@' + h.x)
    }
    expect(seen).toEqual(['29@100', '29@100', '30@100', '30@100', '33@100', '34@98', '34@96', '34@94', '35@92'])
    steps(h, [], 1)
    expect(h.frame).toBe(33)
  })

  it('should stand facing the way it last ran, and step through the running frames', () => {
    const h = hero(flat(), 40, 74)
    const right = input(['ArrowRight'])
    const frames = []
    for (let i = 0; i < Hero.RUN_FRAME_STEPS * 3; i++) {
      h.update(right)
      frames.push(h.frame)
    }
    expect(new Set(frames).size).toBe(3)
    steps(h, [], 1)
    expect([h.action, h.frame]).toEqual(['stand', Hero.FRAMES.stand.right[0]])
  })

  it('should keep his feet on the ground line of the column he is in, up or down', () => {
    const h = hero(place([[0, 0, FLAT, 0], [0, 0, SLOPE, 0], [0, 0, FLAT, 0]]), 30, 74)
    steps(h, ['ArrowRight'], 1)
    expect([h.x, h.y]).toEqual([32, 64])
    steps(h, ['ArrowRight'], 8)
    expect([h.x, h.y]).toEqual([48, 64 + 16])
  })

  it('should step up onto the tile above from the top of a tile with no ground', () => {
    const h = hero(place([[0, FLAT, 0, 0]]), 4, 64)
    steps(h, [], 1)
    expect(h.y).toBe(32 + 10)
  })

  it('should fall where there is no ground, faster each step, and land on the ground below', () => {
    const h = hero(place([[0, FLAT, 0, 0], [0, HOLE, FLAT, 0]]), 30, 42)
    steps(h, ['ArrowRight'], 1)
    expect([h.x, h.falling, h.fallDirection]).toEqual([32, true, 1])
    const ys = [h.y]
    while (h.falling) {
      steps(h, [], 1)
      ys.push(h.y)
    }
    expect(ys.slice(0, 7)).toEqual([42, 43, 43, 44, 45, 47, 49])
    expect([h.y, h.x > 32]).toEqual([64 + 10, true])
  })

  it('should be stopped by a wall at the edge of a tile', () => {
    const h = hero(place([[0, 0, FLAT, 0], [0, WALL, WALL, 0]]), 26, 74)
    steps(h, ['ArrowRight'], 5)
    expect(h.x).toBe(30)
    steps(h, ['ArrowLeft'], 6)
    expect(h.x).toBe(28)
  })

  it('should jump as the original does: up 4 a step for 14 steps, over the top, then fall back and stand', () => {
    const h = hero(flat(), 100, 74)
    h.facing = 'left'
    const ys = []
    const frames = []
    const up = input(['ArrowUp'])
    for (let i = 0; i < 45; i++) {
      h.update(i < 30 ? up : input([]))
      ys.push(h.y - 74)
      frames.push(h.frame)
    }
    expect(ys.slice(0, 24)).toEqual([-4, -8, -12, -16, -20, -24, -28, -32, -36, -40, -44, -48, -52, -56, -59, -62, -64, -66, -67, -68, -68, -69, -68, -68])
    expect(frames.slice(3, 6)).toEqual([53, 46, 46])
    expect(ys[39]).toBe(-2)
    expect([ys[40], frames[40]]).toEqual([0, 33])
  })

  it('should jump only once for each press of up', () => {
    const h = hero(flat(), 100, 74)
    steps(h, ['ArrowUp'], 60)
    expect([h.action, h.y]).toEqual(['stand', 74])
  })

  it('should duck while down is held, not moving, and get up when it is let go', () => {
    const h = hero(flat(), 100, 74)
    h.facing = 'left'
    const frames = []
    for (let i = 0; i < 34; i++) {
      h.update(input(i < 29 ? ['ArrowDown', 'ArrowLeft'] : []))
      frames.push(h.frame)
    }
    expect(frames.slice(0, 5)).toEqual([47, 47, 47, 48, 48])
    expect(frames.slice(28, 33)).toEqual([48, 47, 47, 47, 33])
    expect(h.x).toBe(100)
  })
})
