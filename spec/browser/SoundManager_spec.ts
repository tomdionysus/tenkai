import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { userEvent } from 'vitest/browser'
import SoundManager from '../../lib/SoundManager.ts'

// A tone as a WAV file of 16 bits at 8 kHz
const tone = (seconds: number): string => {
  const count = Math.round(8000 * seconds)
  const view = new DataView(new ArrayBuffer(44 + count * 2))
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + count * 2, true)
  text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, 8000, true)
  view.setUint32(28, 16000, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, count * 2, true)
  for (let i = 0; i < count; i++) view.setInt16(44 + i * 2, Math.sin(i / 3) * 8000, true)
  return URL.createObjectURL(new Blob([view.buffer], { type: 'audio/wav' }))
}

describe('SoundManager in a browser', () => {
  let context: AudioContext
  let sounds: SoundManager

  beforeEach(async () => {
    await userEvent.click(document.body)
    context = new AudioContext()
    await context.resume()
    sounds = new SoundManager({ context })
  })

  afterEach(() => context.close())

  it('plays a file to its end', async () => {
    const handle = sounds.play(tone(0.2))
    expect(handle.playing).toBe(true)
    await handle.ended
    expect(handle.playing).toBe(false)
    expect(sounds.effectPlaying).toBe(false)
  })

  it('loops until it is stopped', async () => {
    const handle = sounds.play(tone(0.05), { loop: true })
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(handle.playing).toBe(true)
    handle.stop()
    await handle.ended
    expect(handle.playing).toBe(false)
  })

  it('is silent, and no error, for a sound that is not there', async () => {
    const handle = sounds.play(location.origin + '/no-such-sound.wav')
    await handle.ended
    expect(handle.playing).toBe(false)
  })
})
