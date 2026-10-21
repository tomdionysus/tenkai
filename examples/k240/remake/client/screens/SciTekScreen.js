// Sci-Tek, from the reports menu: WELCOME TO SCI-TEK typed on its picture with its speech, then the blueprints the
// corporation does not own, one at a time: the name, the cost and the money, the description, the research picture at
// the left (LOADING FROM DATABASE typed first whenever the next one is in another of the shop's six files), and
// [PURCHASED] on one ordered. PREV and NEXT step through them (wrapping), PURCHASE orders this one (its price taken at
// once; a buzz if the money is short or it is ordered already), CLEAR takes the order back (refunded), END leaves,
// with the thank-you typed first if anything is on order. The blueprints come with the next Imperial transporter.
// Nothing opens when every blueprint is owned.

import { Typewriter } from '../../../../../index.js'
import { FullScreen } from '../FullScreen.js'

export class SciTekScreen extends FullScreen {
  // How long the welcome stays once typed, and the thank-you
  static get WELCOME_FRAMES () { return 60 }
  static get THANKS_FRAMES () { return 100 }
  // The description wraps short of the text block's width by this much
  static get WRAP_MARGIN () { return 6 }

  /**
   * @param {object} options
   * @param {Gui} options.gui
   */
  constructor ({ gui }) {
    super({ gui, picture: 'scitek' })
    this.layout = gui.layout.codeScreens.sciTek
    this.block = gui.layout.textBlocks.sciTekItem
    this.items = Object.entries(gui.assets.rules.blueprints).map(([name, b]) => Object.assign({ name }, b)).sort((a, b) => a.number - b.number)
    this.pictureOf = {}
    for (const [name, p] of Object.entries(gui.pictures.table.pictures)) if (p.item) this.pictureOf[p.item] = name
    this.phase = 'closed'
    this.item = 0
    this.page = null
    this.wait = 0
    this.clicked = false
    // A click (sound 3) on a letter that is not a vowel, unless the last letter clicked
    this.typewriter = new Typewriter({
      letter: (ch) => {
        if (this.clicked) this.clicked = false
        else if (!'AEIOU'.includes(ch)) {
          this.gui.effect(3)
          this.clicked = true
        }
      }
    })
  }

  get corporation () {
    return (this.state && this.state.corporation) || { money: 0, blueprints: [], ordered: [] }
  }

  owned (item) {
    return this.corporation.blueprints.includes(item.name)
  }

  ordered (item) {
    return this.corporation.ordered.includes(item.name)
  }

  /** Opens only while some blueprint is for sale, with the welcome. */
  open () {
    if (!this.items.some((i) => !this.owned(i))) return
    super.open()
    this.item = 0
    this.page = null
    this.begin('welcome')
    this.gui.speech(18)
  }

  begin (phase) {
    this.phase = phase
    this.typewriter.reset()
    this.wait = 0
    this.clicked = false
  }

  /** The next blueprint for sale after (or before) the shown one, wrapping; a new shop file is loaded first. */
  step (by) {
    const n = this.items.length
    let i = this.item
    for (let tries = 0; tries < n; tries++) {
      i += by
      if (i > n) i = 1
      if (i < 1) i = n
      if (!this.owned(this.items[i - 1])) break
    }
    this.item = i
    const page = this.items[i - 1].page
    if (page !== this.page) {
      this.page = page
      this.begin('loading')
    } else this.begin('item')
  }

  content (s) {
    switch (this.phase) {
      case 'welcome':
        if (this.typewrite(s, 585, 24, 16) && ++this.wait >= SciTekScreen.WELCOME_FRAMES) this.step(1)
        break
      case 'loading':
        if (this.typewrite(s, 587, 24, 16)) this.begin('item')
        break
      case 'item':
        this.showItem(s)
        break
      case 'thanks':
        if (this.typewrite(s, 586, 40, 20) && ++this.wait >= SciTekScreen.THANKS_FRAMES) this.leave()
        break
    }
  }

  /** A text typed a letter a frame in the screen's colour (the typewriter clicking); true once all of it is out. */
  typewrite (s, number, x, y) {
    const line = this.text(number)
    const done = this.typewriter.tick(line)
    this.gui.text.draw(s, this.typewriter.shown(line), x, y, this.ink)
    return done
  }

  get ink () {
    return { font: 'window', colour: this.layout.colour - 16, window: true }
  }

  showItem (s) {
    const item = this.items[this.item - 1]
    const picture = this.pictureOf[item.name]
    if (picture) this.gui.pictures.place(s, picture, ...this.gui.pictures.table.pictures[picture].place)
    const c = this.corporation
    const ordered = this.ordered(item)
    this.gui.blocks.draw(s, 'sciTekItem', { param1: item.name, param3: item.price, money: c.money, flag: !ordered }, { font: 'window' })
    const at = this.block.items.find((it) => it.of === 'param2')
    this.gui.text.draw(s, item.description, at.x, at.y, Object.assign({ wrap: this.block.width - SciTekScreen.WRAP_MARGIN }, this.ink))
    const menu = this.gui.layout.textMenus.sciTek
    this.gui.text.draw(s, this.text(menu.text), menu.x, menu.y, this.ink)
  }

  press (x, y) {
    if (this.phase !== 'item') return
    const item = this.items[this.item - 1]
    const c = this.corporation
    switch (this.choice('sciTek', x, y)) {
      case 'previous':
        this.step(-1)
        break
      case 'next':
        this.step(1)
        break
      case 'purchase':
        if (this.ordered(item) || c.money < item.price) this.gui.effect(17)
        else this.gui.session.act({ type: 'blueprint', name: item.name, order: true })
        break
      case 'clear':
        if (!this.ordered(item)) this.gui.effect(17)
        else this.gui.session.act({ type: 'blueprint', name: item.name, order: false })
        break
      case 'end':
        if (c.ordered.length) this.begin('thanks')
        else this.leave()
        break
    }
  }

  leave () {
    this.phase = 'closed'
    this.close()
  }
}
