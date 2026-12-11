import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import SoundManager from '../../lib/SoundManager.ts'
import { tone } from './page.ts'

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

  it('stops streamed music with the context, and goes on from there', async () => {
    const music = sounds.playMusic(tone(5))
    await vi.waitFor(() => expect(music.currentTime).toBeGreaterThan(0.05))
    await context.suspend()
    await vi.waitFor(() => expect(music.paused).toBe(true))
    const at = music.currentTime
    await context.resume()
    await vi.waitFor(() => expect(music.currentTime).toBeGreaterThan(at))
    expect(music.currentTime).toBeLessThan(at + 2)
    sounds.stopMusic()
  })

  it('is silent, and no error, for a sound that is not there', async () => {
    const handle = sounds.play(location.origin + '/no-such-sound.wav')
    await handle.ended
    expect(handle.playing).toBe(false)
  })
})
