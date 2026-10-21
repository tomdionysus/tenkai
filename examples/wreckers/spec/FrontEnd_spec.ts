import { describe, it, expect } from 'vitest'
import { FrontEnd } from '../src/FrontEnd.ts'
import { Title } from '../src/Title.ts'
import type { FrontEndSound } from '../src/FrontEnd.ts'
import type { FrontendPictures } from '../src/FrontendAssets.ts'
import type { Ending } from '../src/Ending.ts'

describe('FrontEnd', () => {
  const setUp = () => {
    const log: string[] = []
    let now = 1000
    const page = { now: () => now, forward: (ms: number) => { now += ms } }
    const sound: FrontEndSound & { tune: { volume: number } } = { tune: { volume: 1 }, playTune: (n) => { log.push('tune ' + n) }, stopTune: () => { log.push('stop tune') }, effect: (id) => log.push('effect ' + id), silence: () => { log.push('silence') } }
    const pressed = { any: false, up: false }
    const input = { pressedAny: () => pressed.any, releasedAny: () => pressed.up }
    // (no pictures and no document: the pieces shown here are stand-ins)
    const front = new FrontEnd({ page, sound, input, assets: null as unknown as FrontendPictures, document: undefined as unknown as Document, onEnded: () => { log.push('ended') } })
    // A piece of the front end's shape (the title's class, so its end is taken for the title's)
    const piece = (done = false) => Object.create(Title.prototype, {
      inputs: { value: [] },
      done: { value: done, writable: true },
      input: { value (this: { inputs: string[] }, kind: string) { this.inputs.push(kind) } },
      update: { value () {} },
      draw: { value () {} }
    })
    return { front, page, pressed, log, piece }
  }

  it('should pass input to the piece only after the grace', () => {
    const { front, page, piece } = setUp()
    const p = piece()
    front.show(p)
    expect(front.showing).toBe(true)
    front.send('click')
    expect(p.inputs).toEqual([])
    page.forward(300)
    front.send('click')
    expect(p.inputs).toEqual(['click'])
  })

  it('should send any key down or up to the piece each frame', () => {
    const { front, page, pressed, piece } = setUp()
    const p = piece()
    front.show(p)
    page.forward(300)
    pressed.any = true
    front.update(0.02)
    pressed.any = false
    pressed.up = true
    front.update(0.02)
    expect(p.inputs).toEqual(['key', 'keyup'])
  })

  it('should fade the title tune over the seconds asked, and stop it', () => {
    const { front, log } = setUp()
    front.show(setUp().piece())
    front.music('play')
    front.music('fade', 2)
    front.update(0.5)
    expect(front.sound.tune!.volume).toBeCloseTo(0.75, 9)
    front.update(2)
    expect(front.sound.tune!.volume).toEqual(0)
    front.music('stop')
    expect(log).toEqual(['tune title', 'stop tune'])
    expect(front.tuneFade).toBeNull()
  })

  it('should give way to the commander screen\'s tune after the title, and to a new game after an end', () => {
    const { front, log, piece } = setUp()
    front.show(piece(true))
    front.update(0.02)
    expect(front.showing).toBe(false)
    expect(log).toEqual(['stop tune', 'tune 0'])
    // (an end's shape: not the title, so its end is taken for an end's)
    const end = { done: true, input () {}, update () {}, draw () {} } as unknown as Ending
    front.show(end)
    front.update(0.02)
    expect(log[2]).toEqual('ended')
  })
})
