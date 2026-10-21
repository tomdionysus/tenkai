// The setup screen's LOAD and SAVE, on Tetracorp's picture in the setup's large font, as the original's hard-disk
// version shows them (no disks to insert): SCANNING FOR SAVED GAMES...., the directory of the four positions with
// their names (EMPTY where none is saved, NONAME for a game saved without a name), a left click on a position's line
// or a right click to abort. Saving over a game asks first (left overwrites, right picks another); then the name is
// typed (up to 15 letters, Return ends), SAVING GAME TO DISK.... and SAVE SUCCESSFUL. Loading: LOADING GAME FROM
// DISK.... and LOAD SUCCESSFUL. A failure shows DISK ERROR!. The positions are the server's slots, listed in the
// view while this is open.

import { NameEntry } from '../../../../../index.js'
import { FullScreen } from '../FullScreen.js'

export class SavesScreen extends FullScreen {
  /**
   * @param {object} options
   * @param {Gui} options.gui
   */
  constructor ({ gui }) {
    super({ gui, picture: 'tetracorp' })
    this.colour = gui.layout.codeScreens.setup.colour - 16
    this.saving = false
    this.step = 'scanning'
    this.slot = 0
    // The name typed: letters, digits and spaces only
    this.name = new NameEntry({ longest: SavesScreen.NAME, signs: {} })
    this.waited = 0
  }

  static get POSITIONS () { return 4 }
  static get NAME () { return 15 }
  /** Frames each step shows for, as the original waits (the scan and the load: about as long as the disk took). */
  static get FRAMES () { return { scanning: 25, saving: 200, saved: 60, loading: 50, loaded: 60, error: 150 } }

  /** Opened by the setup's SAVE (`saving`) or LOAD. */
  openWith ({ saving = false } = {}) {
    this.saving = !!saving
    this.name.end()
    this.go('scanning')
    this.gui.session.act({ type: 'saves', on: true })
    this.open()
  }

  close () {
    if (this.opened) this.gui.session.act({ type: 'saves', on: false })
    super.close()
  }

  go (step) {
    this.step = step
    this.waited = 0
    if (step === 'name') this.name.begin('')
  }

  /** The saved game's name at a position, or null for none. */
  saved (slot) {
    const list = (this.state && this.state.saves) || []
    const s = list.find((x) => x.slot === slot)
    return s ? s.name : null
  }

  write (s, line, x, y) {
    return this.gui.text.draw(s, line, x, y, { font: 'window', colour: this.colour, window: true })
  }

  content (s) {
    this.waited++
    const frames = SavesScreen.FRAMES
    switch (this.step) {
      case 'scanning':
        this.write(s, this.text(572), 16, 22)
        if (this.waited >= frames.scanning) this.go('directory')
        break
      case 'directory':
        this.write(s, this.text(573), 24, 16)
        for (let i = 0; i < SavesScreen.POSITIONS; i++) {
          const name = this.saved(i)
          this.write(s, name === null ? 'EMPTY' : (name || this.text(574)), 100, 36 + 10 * i)
        }
        this.write(s, this.text(575), 24, 86)
        break
      case 'overwrite':
        this.write(s, this.text(577).replace('X', String(this.slot + 1)), 24, 16)
        break
      case 'name':
        this.write(s, this.text(593), 16, 182)
        this.write(s, this.text(605), 40, 16)
        this.write(s, this.name.text + String.fromCharCode(19), 40, 40)
        break
      case 'saving':
        this.write(s, this.text(578), 16, 16)
        if (this.waited >= frames.saving) this.go(this.saved(this.slot) === this.name.text ? 'saved' : 'error')
        break
      case 'saved':
        this.write(s, this.text(578), 16, 16)
        this.write(s, this.text(579), 16, 36)
        if (this.waited >= frames.saved) this.close()
        break
      case 'loading':
        this.write(s, this.text(583), 16, 10)
        if (this.waited === frames.loading) {
          if (this.saved(this.slot) === null) this.go('error')
          else this.gui.session.act({ type: 'load', slot: this.slot })
        }
        if (this.waited > frames.loading) this.go('loaded')
        break
      case 'loaded':
        this.write(s, this.text(584), 16, 10)
        if (this.waited >= frames.loaded) this.close()
        break
      case 'error':
        this.write(s, this.text(570), 16, 10)
        this.write(s, this.text(370), 16, 36)
        this.write(s, this.text(571), 16, 66)
        if (this.waited >= frames.error) this.close()
        break
    }
  }

  press (x, y, right) {
    switch (this.step) {
      case 'directory': {
        if (right) return this.close()
        const slot = Math.floor((y - 36) / 10)
        if (y < 36 || slot >= SavesScreen.POSITIONS) return
        this.slot = slot
        const used = this.saved(slot) !== null
        if (!this.saving) {
          if (used) this.go('loading')
        } else this.go(used ? 'overwrite' : 'name')
        break
      }
      case 'overwrite':
        this.go(right ? 'directory' : 'name')
        break
    }
  }

  /** The name typed: letters, digits and spaces, Backspace, Return or Enter to save (Escape is not a way out). */
  key (code) {
    if (this.step !== 'name' || code === 'Escape') return
    if (this.name.key(code) === 'done') {
      this.gui.session.act({ type: 'save', slot: this.slot, name: this.name.text })
      this.go('saving')
    }
  }
}
