import { WindowButtons } from '../remake/client/WindowButtons.js'
import { HoldPolicy } from '../remake/client/HoldPolicy.js'
import Hotspots from '../../../lib/Hotspots.js'

describe('WindowButtons', () => {
  it('should act at the press on the button shown, and draw each with its words', () => {
    const hotspots = new Hotspots()
    const art = { raised: jasmine.createSpy('raised'), write: jasmine.createSpy('write'), centre: jasmine.createSpy('centre') }
    const buttons = new WindowButtons({ hotspots, art, strings: { 96: 'Continue game' } })
    const act = jasmine.createSpy('act')
    buttons.show([{ text: 96, x: 10, y: 10, width: 50, height: 15, act }, { text: 'Name', x: 10, y: 30, width: 50, height: 15, centred: true, act: null }])
    hotspots.mouseDown(20, 20)
    expect(act).toHaveBeenCalled()
    hotspots.mouseUp(20, 20)
    hotspots.mouseDown(20, 35)
    hotspots.mouseUp(20, 35)
    expect(act).toHaveBeenCalledTimes(1)
    buttons.draw({})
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
    const policy = new HoldPolicy({ battle })
    expect(policy.holds).toBe(true)
    battle.people = 2
    expect(policy.holds).toBe(false)
  })
})
