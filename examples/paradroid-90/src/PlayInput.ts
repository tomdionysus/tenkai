// The keys as the original's joystick: the arrows or WASD (or the numeric pad's eight ways) the stick, Space, Ctrl
// or X fire; P pauses (the original's Help) and Q quits while paused (its Esc). What is held is sent to the server whenever it changes; it plays it every pass until it changes again (a
// press is held a few steps at least, so a tap is never lost between passes).

import type { Input } from '../../../index.ts'
import type { ParadroidGameClient } from './ClientAssembly.ts'

/** The keys held a few steps at least. */
type HeldKey = 'fire' | 'pause' | 'quit'

export class PlayInput {
  declare input: Input
  declare client: ParadroidGameClient
  declare held: Record<HeldKey, number>

  /**
   * @param options
   * @param options.input the engine's keyboard
   * @param options.client
   */
  constructor ({ input, client }: { input: Input, client: ParadroidGameClient }) {
    this.input = input
    this.client = client
    this.held = { fire: 0, pause: 0, quit: 0 }
  }

  // A press held at least this many steps (the server plays the held state once a pass, 25 a second; a quicker tap
  // would fall between two passes)
  static get LEAST_STEPS (): number { return 4 }

  pressed (name: HeldKey): boolean {
    if (this.input.down(name) || this.input.pressed(name)) this.held[name] = PlayInput.LEAST_STEPS
    else if (this.held[name] > 0) this.held[name]--
    return this.held[name] > 0
  }

  static get KEYS (): Record<string, string[]> {
    return {
      left: ['ArrowLeft', 'KeyA', 'Numpad4'],
      right: ['ArrowRight', 'KeyD', 'Numpad6'],
      up: ['ArrowUp', 'KeyW', 'Numpad8'],
      down: ['ArrowDown', 'KeyS', 'Numpad2'],
      fire: ['Space', 'ControlLeft', 'ControlRight', 'KeyX', 'Numpad0'],
      pause: ['KeyP'],
      quit: ['KeyQ']
    }
  }

  /** Each step: the stick and fire held, sent when they change. */
  step (): void {
    const i = this.input
    this.client.input({ x: i.axis('left', 'right'), y: i.axis('up', 'down'), fire: this.pressed('fire'), pause: this.pressed('pause'), quit: this.pressed('quit') })
  }
}
