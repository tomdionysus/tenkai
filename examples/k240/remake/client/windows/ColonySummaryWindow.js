// COLONY SUMMARY: the watched colony's people (population, the housing's most, the spare workers, the radiation) and
// its power, air, food and water (made, used, stored; a resource's name orange when it runs short, red when none is
// made), its security and the fleets over it. Only on the player's own asteroid (else YOU HAVE NO ACTIVE CPU ON THIS
// ASTEROID!); the speech warns when anything runs short. RENAME (2) swaps the body for the renaming: the name typed
// with the keys (Backspace takes one back, at most 15), stored by RENAME again, Return or EXIT. BUILDING COUNTS (6)
// closes it and opens that window.

import { NameEntry } from '../../../../../index.js'
import { GameWindow } from '../GameWindow.js'

const RESOURCES = ['power', 'air', 'food', 'water']
// The names' texts and their rows
const NAMES = [327, 328, 329, 330]
// The longest name typed
const LONGEST = 15
// The cursor after the typed name (a glyph of the font)
const CURSOR = '\x13'
// The signs the keys type, as the original's key table has them
const SIGNS = { Minus: '-', Equal: '=', Backslash: '\\', Comma: ',', Period: '.', Slash: '/', BracketLeft: '[', BracketRight: ']', Quote: '#' }

export class ColonySummaryWindow extends GameWindow {
  constructor ({ gui }) {
    super({ gui, name: 'colonySummary' })
    this.renaming = false
    this.typed = new NameEntry({ longest: LONGEST, signs: SIGNS })
  }

  get asteroid () {
    return this.state.watching
  }

  /** Opened on the watched asteroid if it is the player's colony; the speech if anything runs short. */
  openWith () {
    const a = this.asteroid
    if (!a || a.owner !== 'player' || !a.colony) {
      this.gui.say(391)
      return
    }
    this.renaming = false
    this.typed.end()
    this.show()
    if (RESOURCES.some((r) => this.colour(a.colony[r]) !== 11)) this.gui.speech(10)
  }

  /** A resource's name's colour: green while enough is made, orange when short, red when none is made. */
  colour (r) {
    if (r.made >= r.used) return 11
    return r.made ? 6 : 9
  }

  acts () {
    return {
      2: () => this.rename(),
      6: () => {
        this.store()
        this.close()
        this.gui.windows.open('buildingCounts')
      },
      10: () => {
        this.store()
        this.close()
      }
    }
  }

  /** RENAME: starts the typing with the old name, or stores the new one. */
  rename () {
    if (this.renaming) {
      this.store()
      return
    }
    this.renaming = true
    this.typed.begin(this.asteroid.name)
  }

  /** The typed name sent as the asteroid's (when renaming). */
  store () {
    if (!this.renaming) return
    this.renaming = false
    this.typed.end()
    const a = this.asteroid
    if (a && this.typed.text !== a.name) this.session.act({ type: 'rename', slot: a.slot, name: this.typed.text })
  }

  /** A key while renaming: a letter, digit or sign typed, Backspace, Return or Enter to store (Escape is no way out). */
  key (code) {
    if (!this.renaming || code === 'Escape') return
    if (this.typed.key(code) === 'done') this.store()
  }

  content (s) {
    const a = this.asteroid
    if (!a) return
    if (this.renaming) {
      this.gui.blocks.draw(s, 'rename', { param1: a.name, typedText: this.typed.text + CURSOR })
      return
    }
    const c = a.colony
    if (!c) return
    const rows = RESOURCES.flatMap((r) => [c[r].made, c[r].used, c[r].stored])
    this.gui.blocks.draw(s, 'colonySummary', Object.assign({
      param1: a.name,
      param2: c.population,
      param3: c.radiation * 10,
      param4: c.housing,
      param5: c.spare,
      param6: 342 + (c.crime >= 40 ? Math.trunc(c.crime / 100) + 1 : 0),
      slotList: this.fleets(a)
    }, Object.fromEntries(rows.map((v, i) => ['rows[' + i + ']', v]))))
    // A short resource's name over its green one (the same glyphs, so only the colour changes)
    RESOURCES.forEach((r, i) => {
      const colour = this.colour(c[r])
      if (colour !== 11) this.write(this.text(NAMES[i]), 32, 112 + i * 10, { colour })
    })
  }

  /** The fleets (1-8) with ships over the asteroid, as "(1,3)", or nothing. */
  fleets (a) {
    const here = (this.state.fleets || []).filter((f) => f.at === a.slot && f.ships.length).map((f) => f.number)
    return here.length ? '(' + here.join(',') + ')' : ''
  }
}
