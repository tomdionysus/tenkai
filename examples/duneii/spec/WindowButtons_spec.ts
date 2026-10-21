import { describe, it, expect, vi } from 'vitest'
import { WindowButtons } from '../src/WindowButtons.ts'
import { HoldPolicy } from '../src/HoldPolicy.ts'
import Hotspots from '../../../lib/Hotspots.ts'
import type { IndexedSurface } from '../../../index.ts'
import type { WindowButtonsOptions } from '../src/WindowButtons.ts'
import type { HoldPolicyOptions } from '../src/HoldPolicy.ts'
import { stub } from './support/stub.ts'

describe('WindowButtons', () => {
  it('should act at the press on the button shown, and draw each with its words', () => {
    const hotspots = new Hotspots()
    const art = { raised: vi.fn(), write: vi.fn(), centre: vi.fn() }
    const buttons = new WindowButtons({ hotspots, art: stub<WindowButtonsOptions['art']>(art), strings: stub<string[]>({ 96: 'Continue game' }) })
    const act = vi.fn()
    buttons.show([{ text: 96, x: 10, y: 10, width: 50, height: 15, act }, { text: 'Name', x: 10, y: 30, width: 50, height: 15, centred: true, act: null }])
    hotspots.mouseDown(20, 20)
    expect(act).toHaveBeenCalled()
    hotspots.mouseUp(20, 20)
    hotspots.mouseDown(20, 35)
    hotspots.mouseUp(20, 35)
    expect(act).toHaveBeenCalledTimes(1)
    buttons.draw(stub<IndexedSurface>({}))
    expect(art.raised).toHaveBeenCalledTimes(2)
    expect(art.write).toHaveBeenCalledWith({}, 'Continue game', 14, 13)
    expect(art.centre).toHaveBeenCalledWith({}, 'Name', 35, 33)
    buttons.show([])
    expect(hotspots.at(20, 20)).toBeNull()
  })
})

describe('HoldPolicy', () => {
  it('should hold a one-person game only', () => {
    const battle = { people: 1 }
    const policy = new HoldPolicy({ battle: stub<HoldPolicyOptions['battle']>(battle) })
    expect(policy.holds).toBe(true)
    battle.people = 2
    expect(policy.holds).toBe(false)
  })
})
