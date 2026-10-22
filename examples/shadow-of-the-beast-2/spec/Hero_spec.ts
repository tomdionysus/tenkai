import { describe, it, expect } from 'vitest'
import { IndexedSheet, IndexedSurface, Input } from '../../../index.ts'
import { Foreground } from '../src/Foreground.ts'
import { Ground } from '../src/Ground.ts'
import { Hero } from '../src/Hero.ts'
import { Mace } from '../src/Mace.ts'

const input = (held: string[]): Input => {
  const i = new Input({ target: null, bindings: { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'], fire: ['Space'] } })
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
  new Hero({ sheet: new IndexedSurface({ width: 8, height: 8 }), deathSheet: new IndexedSurface({ width: 8, height: 8 }), ground, mace: new Mace({ sheet: new IndexedSheet(), pieces: { right: [0, 1, 2, 3], left: [4, 5, 6, 7] } }), x, y })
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
    // The fall's first step is taken in the step he walks off, as the original's trace shows (the camera 1, 0, 1, 1, 2)
    expect(ys.slice(0, 7)).toEqual([43, 43, 44, 45, 47, 49, 52])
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

  it('should swing the mace as the original does: out while fire is held, to its length, back, not moving meanwhile', () => {
    const h = hero(flat(), 100, 74)
    const balls = []
    const frames = []
    for (let i = 0; i < 22; i++) {
      h.update(input(['Space', 'ArrowRight']))
      balls.push(h.swinging ? Mace.START.right[0] + h.mace.out[0] : 0)
      frames.push(h.frame)
    }
    // The ball's places (in the original's 2-pixel steps), from the trace of the original: out 3 a step to $B0, back
    expect(balls.slice(0, 21)).toEqual([0x95, 0x98, 0x9b, 0x9e, 0xa1, 0xa4, 0xa7, 0xaa, 0xad, 0xb0, 0xad, 0xaa, 0xa7, 0xa4, 0xa1, 0x9e, 0x9b, 0x98, 0x95, 0x92, 0])
    expect(frames.slice(0, 20)).toEqual(new Array(20).fill(4))
    // He moved only in the step fire was pressed, stood the step the swing ended, and ran on after it
    expect([frames[20], h.x]).toEqual([13, 100 + 2 + 2])
  })

  it('should follow the ball with the links as the original does', () => {
    const mace = new Mace({ sheet: new IndexedSheet(), pieces: { right: [0, 1, 2, 3], left: [4, 5, 6, 7] } })
    mace.swing('right')
    const links = []
    for (let i = 0; i < 19; i++) {
      mace.update(true)
      links.push(mace.out.map((o, k) => Mace.START.right[k] + o))
    }
    // Screen x in the original's trace is 2 * step - 145: links at 143 139 141 first, 191 175 159 at full length
    expect(links[0].map((u) => 2 * u - 145)).toEqual([159, 143, 139, 141])
    expect(links[8].map((u) => 2 * u - 145)).toEqual([207, 191, 175, 159])
    expect(links[11].map((u) => 2 * u - 145)).toEqual([189, 173, 157, 147])
    expect(links[18].map((u) => 2 * u - 145)).toEqual([147, 143, 145, 147])
  })

  // A ladder (0x8b) two tiles high in column 1, rows 1 and 2, its top (0x88) in row 0; ground below it in row 3
  const LADDER = 0x8b
  const TOP = 0x88
  const withLadder = (): Ground => place([[0, 0, FLAT, 0], [TOP, LADDER, LADDER, FLAT], [0, 0, FLAT, 0]])

  it('should walk to a ladder a few pixels short of its place, take hold, and climb it up to its top', () => {
    // On the ground in row 3 (line 10 of its tile), 4 pixels short of the ladder's place
    const h = hero(withLadder(), 36, 96 + 10)
    steps(h, [], 4)
    expect([h.x & 31, h.action]).toEqual([Hero.LADDER_AT.right, 'climb'])
    expect(h.frame).toBe(1)
    const y = h.y
    steps(h, ['ArrowUp'], 10)
    expect([h.y, h.action]).toEqual([y - 10 * Hero.CLIMB_SPEED, 'climb'])
    // Up to the top piece (row 0) just above his feet, no higher than its line CLIMB_TOP
    steps(h, ['ArrowUp'], 100)
    expect(h.y >> 5).toBe(1)
    expect(h.y & 31).toBeLessThan(Hero.CLIMB_TOP)
    expect(h.y & 31).toBeGreaterThanOrEqual(Hero.CLIMB_TOP - Hero.CLIMB_SPEED)
  })

  it('should walk to a ladder short of its place in a straight jump too, take hold of it, and say so for the priority', () => {
    // Under the ladder in row 3, 4 pixels past its place: the jump rises, the walk takes him back to it
    const priorities: number[] = []
    const h = hero(withLadder(), 44, 96 + 10)
    h.priority = (v) => priorities.push(v)
    steps(h, ['ArrowUp'], 12)
    expect([h.x & 31, h.action, priorities]).toEqual([Hero.LADDER_AT.right, 'climb', [Hero.PRIORITY_ON_LADDER]])
    steps(h, ['ArrowLeft', 'ArrowDown'], 1)
    expect(priorities).toEqual([Hero.PRIORITY_ON_LADDER, Hero.PRIORITY_OFF_LADDER])
  })

  it('should swim at the water\'s line, carried right, and jump out with up at its way out', () => {
    // A hole in column 1 down past the map: falling into it he swims at line 100
    const h = hero(place([[0, 0, FLAT, 0], [0, 0, HOLE, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 40, 64 + 10)
    h.water = { line: 100, out: 160 }
    steps(h, [], 30)
    expect([h.action, h.y, h.facing]).toEqual(['swim', 100, 'right'])
    const x = h.x
    steps(h, ['ArrowLeft'], 3)
    expect(h.x).toBe(x + 3 * Hero.RUN_SPEED)
    // Up held on the step that carries him to the way out
    while (h.x < 160 - Hero.RUN_SPEED) steps(h, [], 1)
    steps(h, ['ArrowUp'], 1)
    expect([h.action, h.x, h.carried]).toEqual(['jump', 160, 0])
  })

  it('should let go of a ladder with left or right and down, and fall', () => {
    const h = hero(withLadder(), 40, 64 + 10)
    h.begin('climb')
    steps(h, ['ArrowLeft', 'ArrowDown'], 1)
    expect([h.falling, h.facing, h.letGo]).toEqual([true, 'left', true])
  })

  it('should die when his energy is gone and his feet are on something: grey, 10 frames of 5 steps, then dead', () => {
    const h = hero(flat(), 100, 74)
    h.energy = 0
    steps(h, ['ArrowRight'], 1)
    expect([h.x, h.colours]).toEqual([100, Hero.DEATH_COLOURS])
    // 50 steps of frames, the last frame's 5th step the 50th; dead on the step after
    steps(h, ['ArrowRight'], 49)
    expect(h.dead).toBe(false)
    steps(h, [], 1)
    expect(h.dead).toBe(true)
  })
})
