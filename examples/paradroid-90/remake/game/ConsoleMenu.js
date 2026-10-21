// A console's menu: five lights down the side (the first logs off), the stick moving the choice up or down every
// fourth pass, fire taking it; each of the four screens runs until fire and the menu comes back. The deck's things are
// set aside meanwhile. The lights are pictures drawn straight onto the screen each pass.

const CHOICES = 4
const BRIGHTEST = 4 // a light's brightest frame
const MOVE_EVERY = 3 // the choice moves every fourth pass
const LIGHT = 0x3a // the lights' pictures (a frame a brightness), down the side from line 60, 22 apart
const LIGHTS_TOP = 0x3c
const LIGHT_STEP = 0x16
const FULL = 0xff
const MOVE_SOUND = 0x32
const CHOSEN_SOUND = 0x33

export class ConsoleMenu {
  /**
   * @param {object} options
   * @param {Flow} options.flow whose cycles it runs
   * @param {Stick} options.stick
   * @param {Clock} options.clock
   * @param {Things} options.things
   * @param {Typing} options.typing
   * @param {object[]} options.screens the four screens, each with `* show ()`
   */
  constructor ({ flow, stick, clock, things, typing, screens }) {
    this.flow = flow
    this.stick = stick
    this.clock = clock
    this.things = things
    this.typing = typing
    this.screens = screens
    this.choice = 0
    /** Each light's brightness, 0 to 4. */
    this.lights = new Array(CHOICES + 1).fill(0)
  }

  * use () {
    const flow = this.flow
    this.things.setAside()
    this.choice = 0
    this.lights.fill(0)
    for (;;) {
      flow.voyage.screen('console')
      flow.cycleWork()
      flow.fade.show('deck', FULL)
      yield
      this.typing.type('consoleMenu')
      do {
        this.brighten()
        yield * flow.cycle()
        const y = this.stick.y
        if ((this.clock.value & MOVE_EVERY) === 0 && y) {
          const to = y + this.choice
          if (to >= 0 && to <= CHOICES) {
            this.choice = to
            flow.voyage.sounds.sound(MOVE_SOUND, 0)
          }
        }
      } while (!this.stick.pressed)
      flow.voyage.sounds.sound(CHOSEN_SOUND, 1)
      this.things.clear()
      if (this.choice === 0) break
      yield * this.screens[this.choice - 1].show()
      flow.voyage.sounds.sound(CHOSEN_SOUND, 1)
    }
    this.things.clear()
    this.things.back()
  }

  // The chosen light brightens toward its brightest, the others fade; each drawn
  brighten () {
    this.lights = this.lights.map((v, i) => i === this.choice ? Math.min(BRIGHTEST, v + 1) : Math.max(0, v - 1))
    this.lights.forEach((v, i) => this.flow.voyage.display.stamp(LIGHT + v, 0, LIGHTS_TOP + i * LIGHT_STEP))
  }
}
