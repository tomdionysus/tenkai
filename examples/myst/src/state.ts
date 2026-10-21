// Game state and the numbered variables card data reads and writes, following ScummVM's Mohawk engine
// (myst_scripts.cpp, myst_stacks/myst.cpp, myst_stacks/intro.cpp). Puzzles outside this demo's chunk of
// the island keep their new-game values.

import type { StackName } from './types.ts'

const PAGE = { none: 0, white: 13, redLibrary: 7, blueLibrary: 1, redFireplace: 12, blueFireplace: 6 }

// How the game ends (ScummVM DniEnding)
const ENDING = { notVisited: 0, atrusWantsPage: 1, atrusLeaves: 2, forgotPage: 3, booksDestroyed: 4 }

// Indexes into the start card and stack tables used when linking (opcode 40 and the intro book)
const AGE_MYST = 7

// The key plaque the tower shows for each angle it can be lined up at
const KEY_PLAQUES: Record<number, number> = { 271: 1, 83: 2, 129: 3, 152: 4 }

class State {
  static readonly PAGE = PAGE
  static readonly ENDING = ENDING
  static readonly AGE_MYST = AGE_MYST

  declare globals: GlobalState
  declare myst: MystState
  declare dni: { notSeenAtrus: boolean }
  declare tempVar: number

  constructor () {
    this.globals = { currentAge: AGE_MYST, heldPage: PAGE.none, redPagesInBook: 0, bluePagesInBook: 0, ending: 0 }
    // New-game values (ScummVM MystGameState::reset)
    this.myst = {
      markers: { 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 },
      libraryBookcaseDoor: 1,
      dockVaultState: 0,
      shipFloating: 0,
      observatoryLights: 1,
      generatorVoltage: 0,
      generatorBreakers: 0,
      bookcaseChanged: 0,
      imagerSelection: 67,
      imagerActive: 1,
      imagerErased: { 8: 0, 40: 0, 47: 0, 67: 0 },
      fireplaceLines: [0, 0, 0, 0, 0, 0],
      greenBookOpenedBefore: 0,
      towerRotationAngle: 0,
      towerMapInitialized: 0,
      gearsOpen: 0,
      clockTowerHourPosition: 0,
      clockTowerMinutePosition: 0,
      clockTowerBridgeOpen: 0
    }
    this.dni = { notSeenAtrus: true }
    this.tempVar = 0
  }

  bookCountPages (book: number): number {
    var pages = book === 100 ? this.globals.redPagesInBook : this.globals.bluePagesInBook
    var count = 0
    for (var bit = 1; bit <= 32; bit <<= 1) if (pages & bit) count++
    // Holding a page for this book shows the next message
    return count
  }

  get (stack: StackName, v: number): number {
    if (stack === 'intro') return v === 0 ? this.globals.currentAge : this.common(v)
    if (stack === 'dunny') return this.getDni(v)
    var s = this.myst
    var g = this.globals
    switch (v) {
      case 0: return s.libraryBookcaseDoor
      case 1: return s.libraryBookcaseDoor !== 1 ? 1 : 0
      case 2: case 3: case 4: case 5: case 6: case 7: case 8: case 9: return s.markers[v]
      case 10: return s.shipFloating
      case 12: return s.clockTowerBridgeOpen
      case 37: return 3 * ((s.clockTowerMinutePosition / 5) % 3) + s.clockTowerHourPosition % 3 // Clock wheels
      case 43: return s.clockTowerHourPosition * 12 + s.clockTowerMinutePosition / 5 // Clock face
      case 13: return [271, 83, 129, 152].includes(s.towerRotationAngle) ? 1 : 0 // Tower lined up on a target
      case 14: return KEY_PLAQUES[s.towerRotationAngle] || 0 // Key plaque
      case 15: { // View from the tower window
        var a = s.towerRotationAngle
        if (a === 271) return 1
        if (a === 83) return s.gearsOpen ? 6 : 2
        if (a === 129) return s.shipFloating ? 5 : 3
        return a === 152 ? 4 : 0
      }
      case 16: { // View from the top of the ladder
        var t = s.towerRotationAngle
        return t === 271 || t === 83 || t === 129 ? 1 : (t === 152 ? 2 : 0)
      }
      case 40: return s.gearsOpen
      case 23: { // Fireplace pattern correct
        var f = s.fireplaceLines
        return f[0] === 195 && f[1] === 107 && f[2] === 163 && f[3] === 147 && f[4] === 204 && f[5] === 250 ? 1 : 0
      }
      case 24: return !(g.bluePagesInBook & 32) && g.heldPage !== PAGE.blueFireplace ? 1 : 0
      case 25: return !(g.redPagesInBook & 32) && g.heldPage !== PAGE.redFireplace ? 1 : 0
      case 34: return s.imagerActive ? this.imagerMovie() : 0
      case 35: return s.imagerSelection > 9 ? Math.floor(s.imagerSelection / 10) - 1 : 9
      case 36: return (10 + s.imagerSelection - 1) % 10
      case 41: return s.dockVaultState
      case 45: return s.imagerActive && s.imagerSelection === 67 && !s.imagerErased[67] ? 1 : 0
      case 51: return this.imagerMovie(true)
      case 44: return s.generatorBreakers || s.generatorVoltage === 0 ? 0 : (s.generatorVoltage !== 59 ? 1 : 2)
      case 46: return this.bookCountPages(100)
      case 47: return this.bookCountPages(101)
      case 48: return s.markers[4] && !s.shipFloating ? 1 : (!s.markers[4] && s.shipFloating ? 2 : 0)
      case 71: return s.observatoryLights
      case 74: return 10
      case 76: case 77: case 78: return 10
      case 80: return 10
      case 81: return 2
      case 89: case 90: case 91: case 92: return 1
      case 102: return !(g.redPagesInBook & 1) && g.heldPage !== PAGE.redLibrary ? 1 : 0
      case 103: return !(g.bluePagesInBook & 1) && g.heldPage !== PAGE.blueLibrary ? 1 : 0
      case 300: return 1
      case 302: return s.greenBookOpenedBefore
      case 303: return s.bookcaseChanged
      case 304: return s.towerMapInitialized
      default: return this.common(v)
    }
  }

  // D'ni (ScummVM myst_stacks/dni.cpp)
  getDni (v: number): number {
    var g = this.globals
    switch (v) {
      case 0: return g.ending === ENDING.atrusLeaves ? 1 : 0 // Atrus gone
      case 1: return g.ending !== ENDING.booksDestroyed ? (g.ending === ENDING.forgotPage ? 1 : 0) : 2 // Myst book linkable
      case 2: // Music type, decided on first sight of Atrus
        if (this.dni.notSeenAtrus) {
          this.dni.notSeenAtrus = false
          return g.ending !== ENDING.booksDestroyed && g.heldPage !== PAGE.white ? 1 : 0
        }
        return 2
      default: return this.common(v)
    }
  }

  common (v: number): number {
    if (v === 105) return this.tempVar
    if (v === 106) return this.globals.ending
    return 0
  }

  // Returns true if the value changed and the screen should be refreshed
  set (stack: StackName, v: number, value: number): boolean {
    var s = this.myst
    if (v === 105) { this.tempVar = value; return false }
    if (stack !== 'myst') return false
    switch (v) {
      case 0:
        if (s.libraryBookcaseDoor !== value) { s.libraryBookcaseDoor = value; this.tempVar = 0; return true }
        return false
      case 71: s.observatoryLights = value; return false
      case 302: s.greenBookOpenedBefore = value; return false
      case 303: s.bookcaseChanged = value; return false
      case 304: s.towerMapInitialized = value; return false
      default: return false
    }
  }

  toggle (stack: StackName, v: number): void {
    if (stack !== 'myst') return
    var s = this.myst
    var g = this.globals
    if (v >= 2 && v <= 9) {
      s.markers[v] = (s.markers[v] + 1) % 2
    } else if (v === 41) {
      // The white page in the dock vault
      if (s.dockVaultState === 1) { s.dockVaultState = 2; g.heldPage = PAGE.none } else if (s.dockVaultState === 2) { s.dockVaultState = 1; g.heldPage = PAGE.white }
    } else if (v === 24) {
      if (!(g.bluePagesInBook & 32)) g.heldPage = g.heldPage === PAGE.blueFireplace ? PAGE.none : PAGE.blueFireplace
    } else if (v === 25) {
      if (!(g.redPagesInBook & 32)) g.heldPage = g.heldPage === PAGE.redFireplace ? PAGE.none : PAGE.redFireplace
    } else if (v === 102) {
      if (!(g.redPagesInBook & 1)) g.heldPage = g.heldPage === PAGE.redLibrary ? PAGE.none : PAGE.redLibrary
    } else if (v === 103) {
      if (!(g.bluePagesInBook & 1)) g.heldPage = g.heldPage === PAGE.blueLibrary ? PAGE.none : PAGE.blueLibrary
    }
  }

  // What the forechamber imager shows for its selection: 1 mountain, 2 water, and with all set 3 Atrus, 4 marker
  imagerMovie (all?: boolean): number {
    var s = this.myst
    var e = s.imagerErased
    if (s.imagerSelection === 40 && !e[40]) return 1
    if (s.imagerSelection === 67 && !e[67]) return 2
    if (!all) return 0
    if (s.imagerSelection === 8 && !e[8]) return 3
    if (s.imagerSelection === 47 && !e[47]) return 4
    return 0
  }

  allMarkersOnExceptDock (): number | boolean {
    var m = this.myst.markers
    return m[2] && m[3] && !m[4] && m[5] && m[6] && m[7] && m[8] && m[9]
  }

  allMarkersOn (): number {
    var m = this.myst.markers
    return m[2] && m[3] && m[4] && m[5] && m[6] && m[7] && m[8] && m[9]
  }
}

/** What every Age shares: where the player is, the page held, the pages in the brothers' books and the ending. */
export interface GlobalState {
  currentAge: number
  heldPage: number
  redPagesInBook: number
  bluePagesInBook: number
  ending: number
}

/** Myst Island's state. */
export interface MystState {
  /** The marker switches by their variable, 2 to 9: 1 on */
  markers: Record<number, number>
  libraryBookcaseDoor: number
  dockVaultState: number
  shipFloating: number
  observatoryLights: number
  generatorVoltage: number
  generatorBreakers: number
  bookcaseChanged: number
  imagerSelection: number
  imagerActive: number
  /** The imager's selections that can be erased: 1 erased */
  imagerErased: Record<number, number>
  /** The fireplace grid's rows, a bit for each button pressed in */
  fireplaceLines: number[]
  greenBookOpenedBefore: number
  towerRotationAngle: number
  towerMapInitialized: number
  gearsOpen: number
  clockTowerHourPosition: number
  clockTowerMinutePosition: number
  clockTowerBridgeOpen: number
}

export default State
