import { describe, it, expect } from 'vitest'
import { PlayInput } from '../src/PlayInput.ts'
import type { PlayInputParts } from '../src/PlayInput.ts'

/** What a test sets up: the player's view and map screens as they stand, and which of the seat's screens show. */
interface SetUpState {
  view?: { player?: { dead: boolean }, console?: unknown, terminalOpen?: boolean, factoryOpen?: boolean }
  screens?: { open?: boolean, view?: boolean, slot?: number }
  menu?: boolean
  scanner?: boolean
  letter?: boolean
}

describe('PlayInput', () => {
  // An input with the named keys pressed this frame
  const input = (...pressed: string[]) => ({ pressed: (name: string) => pressed.includes(name) })
  // The parts are stand-ins, with only what PlayInput asks of them
  const setUp = (keys: string[], state: SetUpState = {}) => {
    const sent: string[] = []
    const orders = { key: (name: string, n?: number) => sent.push(n === undefined ? name : name + n) }
    const view = Object.assign({ player: { dead: false }, console: null, terminalOpen: false, factoryOpen: false }, state.view)
    const screens = Object.assign({ open: false, view: false, slot: 0 }, state.screens)
    const results: unknown[] = []
    const screen = (showing: boolean) => ({ showing, key: (code: string) => 'key ' + code, open: () => 'opened' })
    const seatScreens = {
      menu: screen(!!state.menu),
      scanner: screen(!!state.scanner),
      letter: { done: state.letter === undefined ? true : state.letter },
      get showing () { return this.menu.showing ? this.menu : this.scanner.showing ? this.scanner : null },
      get holding () { return this.menu.showing || !this.letter.done },
      result: (r: unknown) => results.push(r),
      openMenuPage: () => results.push('menu page')
    }
    const factoryScreen = { open: (n: number) => results.push('port ' + n) }
    const consoleControls = { keys: () => results.push('console keys') }
    const parts = { input: input(...keys), orders, view, screens, factoryScreen, seatScreens, consoleControls }
    const play = new PlayInput(parts as unknown as PlayInputParts)
    return { play, sent, results }
  }

  it('should send M as the archive, or as move on the map with a droid selected and not viewing', () => {
    expect(setUp(['archive']).play.update(false) && false).toBe(false)
    const plain = setUp(['archive'])
    plain.play.update(false)
    expect(plain.sent).toEqual(['archive'])
    const map = setUp(['archive'], { screens: { open: true, slot: 2 } })
    map.play.update(false)
    expect(map.sent).toEqual(['move'])
    const officer = setUp(['archive'], { screens: { open: true, slot: 0 } })
    officer.play.update(false)
    expect(officer.sent).toEqual(['archive'])
    const viewing = setUp(['archive'], { screens: { open: true, slot: 2, view: true } })
    viewing.play.update(false)
    expect(viewing.sent).toEqual(['archive'])
  })

  it('should send the key table, with the page\'s part for the menu and the scanner', () => {
    const { play, sent, results } = setUp(['slot3', 'quit', 'gameMenu', 'longRange', 'view', 'map'], { menu: true, scanner: true })
    play.update(false)
    expect(sent).toEqual(['slot3', 'quit', 'gameMenu', 'longRange', 'view', 'map'])
    expect(results).toEqual(['key KeyQ', 'key KeyQ', 'menu page', 'opened'])
  })

  it('should give the menu or the scanner its own Y, N and Space, and hold while the menu shows', () => {
    const { play, results } = setUp(['KeyY', 'space'], { menu: true })
    expect(play.update(false)).toBe(true)
    expect(results).toEqual(['key KeyY', 'key Space'])
  })

  it('should leave the keys to the letter while it shows', () => {
    const { play, sent } = setUp(['quit', 'map'], { letter: false })
    expect(play.update(false)).toBe(true)
    expect(sent).toEqual([])
  })

  it('should pick a port at the factory desk, and continue a dead officer on fire or a click', () => {
    const desk = setUp(['slot2'], { view: { factoryOpen: true } })
    desk.play.update(false)
    expect(desk.results).toEqual(['port 2'])
    expect(desk.sent).toEqual([])
    const dead = setUp([], { view: { player: { dead: true } } })
    dead.play.update(true)
    expect(dead.sent).toEqual(['continue'])
    const held = setUp(['fire'], { view: { player: { dead: true } }, menu: true })
    held.play.update(false)
    expect(held.sent).toEqual([])
  })

  it('should move a console\'s sliders and leave a terminal on Space', () => {
    const console = setUp(['up'], { view: { console: {} } })
    console.play.update(false)
    expect(console.results).toEqual(['console keys'])
    const terminal = setUp(['space'], { view: { terminalOpen: true } })
    terminal.play.update(false)
    expect(terminal.sent).toEqual(['quit'])
  })
})
