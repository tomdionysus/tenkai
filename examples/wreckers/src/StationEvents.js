// The server's events (the station's rules, src/StationRules.js and the rest) to the parts of the page they move:
// a message to the status line, a shake to the camera, the sound, a terminal or the letter opened, the factory
// desk, the officer gone to the commander screen, the game lost.

export class StationEvents {
  /**
   * @param {object} parts
   * @param {GameSound} parts.sound
   * @param {StatusText} parts.text
   * @param {function} parts.say `say(text)`: a message to the status line
   * @param {function} parts.shake `shake(frames)`: the view shaken
   * @param {TerminalScreen} parts.terminal
   * @param {function} parts.terminalState `terminalState()`: what the terminal reads as it opens
   * @param {PromotionLetter} parts.letter
   * @param {FactoryScreen} parts.factoryScreen
   * @param {function} parts.onLeft `onLeft()`: the officer has left play
   * @param {function} parts.onLost `onLost(text, bulb)`: the game is lost ('bulb' or 'destruct')
   */
  constructor ({ sound, text, say, shake, terminal, terminalState, letter, factoryScreen, onLeft, onLost }) {
    this.sound = sound
    this.text = text
    this.say = say
    this.shake = shake
    this.terminal = terminal
    this.terminalState = terminalState
    this.letter = letter
    this.factoryScreen = factoryScreen
    this.onLeft = onLeft
    this.onLost = onLost
  }

  /** One event, by name. */
  handle (name, data) {
    switch (name) {
      case 'message': this.say(data.id !== undefined ? this.text.status(data.id, data.param) : data.text); break
      case 'shake': this.shake(data); break
      case 'tune': this.sound.playTune(data); break
      case 'stop tune': this.sound.stopTune(); break
      case 'silence': this.sound.silence(); break
      case 'noise': this.noise(); break
      case 'sound': this.effect(data); break
      case 'terminal': this.terminal.open(this.terminalState()); break
      case 'letter': this.letter.start(data.officer, data.rank); break
      case 'factory desk': this.factoryScreen.open(1); break
      case 'left': this.onLeft(); break
      case 'lost': this.onLost(data.text === 'bulb' ? 'bulb' : 'destruct', data.bulb); break
      case 'hatch': this.say('HATCH'); break
    }
  }

  // The vacant slot's noise on channel 1, unless it was the last placed there
  noise () {
    const h = this.sound.channels[1]
    if (!h || h.id !== 0x21) this.sound.effect(0x21, 1)
  }

  // An effect by id, or { id, channel, rate }
  effect (data) {
    const h = this.sound.effect(typeof data === 'object' ? data.id : data, typeof data === 'object' ? data.channel : undefined)
    if (h && data.rate) h.rate = data.rate
  }
}
