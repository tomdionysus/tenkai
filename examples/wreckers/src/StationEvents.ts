// The server's events (the station's rules, common/StationRules.ts and the rest) to the parts of the page they
// move: a message to the status line, a shake to the camera, the sound, a terminal or the letter opened, the
// factory desk, the officer gone to the commander screen, the game lost.

import type { StatusText } from './StatusText.ts'
import type { TerminalState } from './TerminalScreen.ts'
import type { PromotionLetter } from './PromotionLetter.ts'
import type { FactoryScreen } from './FactoryScreen.ts'
import type { SentEventArgs, SoundEffect } from '../common/types.ts'

/**
 * The sound as the events play it (a GameSound): each channel's last effect, an effect (its handle's rate may
 * be set), the tunes.
 */
export interface EventSound {
  readonly channels: ArrayLike<{ id?: unknown } | null>
  effect (id: number, channel?: number): { rate?: number } | null
  playTune (n: number): void
  stopTune (): void
  silence (): void
}

/** The parts of a {@link StationEvents}. */
export interface StationEventsParts {
  sound: EventSound
  text: Pick<StatusText, 'status'>
  say: (text: string) => void
  shake: (frames: number) => void
  terminal: { open (state: TerminalState): unknown }
  terminalState: () => TerminalState
  letter: Pick<PromotionLetter, 'start'>
  factoryScreen: Pick<FactoryScreen, 'open'>
  onLeft: () => void
  onLost: (text: 'bulb' | 'destruct', bulb: number) => void
}

export class StationEvents {
  declare sound: EventSound
  declare text: Pick<StatusText, 'status'>
  declare say: (text: string) => void
  declare shake: (frames: number) => void
  declare terminal: { open (state: TerminalState): unknown }
  declare terminalState: () => TerminalState
  declare letter: Pick<PromotionLetter, 'start'>
  declare factoryScreen: Pick<FactoryScreen, 'open'>
  declare onLeft: () => void
  declare onLost: (text: 'bulb' | 'destruct', bulb: number) => void

  /**
   * @param parts
   * @param parts.sound
   * @param parts.text
   * @param parts.say `say(text)`: a message to the status line
   * @param parts.shake `shake(frames)`: the view shaken
   * @param parts.terminal
   * @param parts.terminalState `terminalState()`: what the terminal reads as it opens
   * @param parts.letter
   * @param parts.factoryScreen
   * @param parts.onLeft `onLeft()`: the officer has left play
   * @param parts.onLost `onLost(text, bulb)`: the game is lost ('bulb' or 'destruct')
   */
  constructor ({ sound, text, say, shake, terminal, terminalState, letter, factoryScreen, onLeft, onLost }: StationEventsParts) {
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
  handle (...[name, data]: SentEventArgs): void {
    switch (name) {
      case 'message': this.say('id' in data ? this.text.status(data.id, data.param) : data.text); break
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
      // Every page is told when the last officer has died; the page has nothing to do for it
      case 'all dead': break
      default: {
        const unhandled: never = name
        return unhandled
      }
    }
  }

  // The vacant slot's noise on channel 1, unless it was the last placed there
  noise (): void {
    const h = this.sound.channels[1]
    if (!h || h.id !== 0x21) this.sound.effect(0x21, 1)
  }

  // An effect: { id, channel, rate }
  effect (data: SoundEffect): void {
    const h = this.sound.effect(data.id, data.channel)
    if (h && data.rate) h.rate = data.rate
  }
}
