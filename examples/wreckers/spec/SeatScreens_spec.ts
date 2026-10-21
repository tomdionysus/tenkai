import { describe, it, expect } from 'vitest'
import { SeatScreens } from '../src/SeatScreens.ts'
import type { SeatScreensParts } from '../src/SeatScreens.ts'
import type { ScreenModeFields } from '../common/types.ts'

describe('SeatScreens', () => {
  // The parts are stand-ins, with only what SeatScreens asks of them
  const setUp = (screen: Partial<ScreenModeFields> = {}) => {
    const log: string[] = []
    const seat = { screen: Object.assign({ menu: false, scanner: false, terminal: false, letter: false }, screen) }
    const view = { seat, station: { aliens: { spores: 'spores' } }, terminalOpen: false, terminalState: () => 'state' }
    const menu = { showing: false, open: () => { menu.showing = true; return { sounds: [{ id: 1, channel: 0 }] } }, tick: () => log.push('menu tick') }
    const scanner = { showing: false, open: () => { scanner.showing = true; return { sounds: [] } }, tick: (s: { spores: unknown }) => { log.push('scanner tick ' + s.spores); return null } }
    const terminal = { update: (s: unknown) => log.push('terminal ' + s) }
    const letter = { done: true, end: () => log.push('letter end') }
    const sound = { effect: (id: number, ch?: number) => log.push('effect ' + id + '/' + ch), silence: () => log.push('silence'), playTune: (n: number) => log.push('tune ' + n), stopTune: () => log.push('stop tune') }
    const orders = { waitRelease: () => log.push('wait release'), key: (k: string) => log.push('key ' + k) }
    const parts = { view, menu, scanner, terminal, letter, sound, orders, tickTime: 0.04, onNewGame: () => log.push('new game') }
    const screens = new SeatScreens(parts as unknown as SeatScreensParts)
    return { screens, seat, menu, scanner, letter, log, view }
  }

  it('should open and close the menu and the scanner on the server\'s word only', () => {
    const { screens, seat, menu, scanner, log } = setUp()
    screens.follow()
    expect(menu.showing).toBe(false)
    seat.screen.menu = true
    screens.follow()
    expect(menu.showing).toBe(true)
    expect(log).toEqual(['effect 1/0', 'menu tick'])
    // The page's own closing never races the server: only its word closes
    menu.showing = true
    screens.follow()
    expect(menu.showing).toBe(true)
    seat.screen.menu = false
    screens.follow()
    expect(menu.showing).toBe(false)
    seat.screen.scanner = true
    screens.follow()
    expect(scanner.showing).toBe(true)
    expect(log.slice(2)).toEqual(['scanner tick spores'])
    seat.screen.scanner = false
    screens.follow()
    expect(scanner.showing).toBe(false)
  })

  it('should give the hum back after a terminal and end the letter as the server closes them', () => {
    const { screens, seat, log } = setUp({ terminal: true, letter: true })
    screens.follow()
    seat.screen.terminal = false
    seat.screen.letter = false
    screens.follow()
    expect(log).toEqual(['stop tune', 'effect 22/2', 'wait release', 'letter end'])
  })

  it('should do what a result asks: sounds, the tune, leaving, NEW; a quit click leaves as Q does', () => {
    const { screens, log } = setUp()
    screens.result(null)
    screens.result({ sounds: [{ stop: true }, { id: 5, channel: 1 }], tune: 0, quit: true, newGame: true })
    expect(log).toEqual(['silence', 'effect 5/1', 'tune 0', 'wait release', 'new game'])
    screens.click({ quit: true })
    expect(log.slice(5)).toEqual(['wait release', 'key quit'])
  })

  it('should run the menu\'s passes a tick each while it shows, and hold the officer', () => {
    const { screens, menu, letter, log } = setUp()
    screens.update(0.1)
    expect(log).toEqual([])
    menu.showing = true
    expect(screens.holding).toBe(true)
    expect(screens.showing).toBe(menu)
    screens.update(0.1)
    expect(log).toEqual(['menu tick', 'menu tick'])
    menu.showing = false
    letter.done = false
    expect(screens.holding).toBe(true)
    expect(screens.showing).toBeNull()
  })

  it('should type the terminal on and follow the spores after a tick', () => {
    const { screens, scanner, view, log } = setUp()
    view.terminalOpen = true
    scanner.showing = true
    screens.afterTick()
    expect(log).toEqual(['terminal state', 'scanner tick spores'])
  })
})
