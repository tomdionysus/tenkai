import { describe, it, expect } from 'vitest'
import { PlayInput } from '../src/PlayInput.ts'
import type { Input } from '../../../index.ts'
import type { ParadroidGameClient } from '../src/ClientAssembly.ts'
import type { PlayerInput } from '../common/types.ts'

// The engine's keyboard: what is held down, what was pressed this step, and the stick's two axes
class FakeInput {
  declare down_: Set<string>
  declare pressed_: Set<string>
  declare x: number
  declare y: number

  constructor () {
    this.down_ = new Set()
    this.pressed_ = new Set()
    this.x = 0
    this.y = 0
  }

  down (name: string): boolean { return this.down_.has(name) }
  pressed (name: string): boolean { return this.pressed_.has(name) }
  axis (less: string, more: string): number { return less === 'left' ? this.x : this.y }
}

function setup () {
  const input = new FakeInput()
  const client = { sent: [] as PlayerInput[], input (v: PlayerInput) { this.sent.push(v) } }
  // The fakes stand in for the engine's keyboard and the game's client
  return { input, client, play: new PlayInput({ input: input as unknown as Input, client: client as unknown as ParadroidGameClient }) }
}

describe('PlayInput', () => {
  it('should send the stick and nothing pressed', () => {
    const { input, client, play } = setup()
    input.x = -1
    input.y = 1
    play.step()
    expect(client.sent).toEqual([{ x: -1, y: 1, fire: false, pause: false, quit: false }])
  })

  it('should send fire while it is held', () => {
    const { input, client, play } = setup()
    input.down_.add('fire')
    play.step()
    play.step()
    expect(client.sent.map((s) => s.fire)).toEqual([true, true])
  })

  it('should hold a tap for the least steps', () => {
    const { input, client, play } = setup()
    input.pressed_.add('fire')
    play.step()
    input.pressed_.clear()
    for (let i = 0; i < 5; i++) play.step()
    expect(client.sent.map((s) => s.fire)).toEqual([true, true, true, true, false, false])
    expect(PlayInput.LEAST_STEPS).toEqual(4)
  })

  it('should hold pause and quit as fire is held', () => {
    const { input, client, play } = setup()
    input.pressed_.add('pause')
    input.down_.add('quit')
    play.step()
    expect(client.sent[0].pause).toBe(true)
    expect(client.sent[0].quit).toBe(true)
    expect(client.sent[0].fire).toBe(false)
  })

  it('should start the hold again on a new press', () => {
    const { input, play } = setup()
    input.pressed_.add('fire')
    play.pressed('fire')
    input.pressed_.clear()
    play.pressed('fire')
    play.pressed('fire')
    input.pressed_.add('fire')
    play.pressed('fire')
    expect(play.held.fire).toEqual(4)
  })

  it('should name the keys for each action', () => {
    const keys = PlayInput.KEYS
    expect(Object.keys(keys)).toEqual(['left', 'right', 'up', 'down', 'fire', 'pause', 'quit'])
    expect(keys.left).toContain('ArrowLeft')
    expect(keys.fire).toContain('Space')
    expect(keys.pause).toEqual(['KeyP'])
    expect(keys.quit).toEqual(['KeyQ'])
  })
})
