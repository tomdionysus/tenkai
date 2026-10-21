// Myst's sounds on Tenkai's SoundManager. Sounds are named by stack and id, and volumes in the data run
// 0-65535. Like the original there is one effect channel, so a new effect stops the last.

import { SoundManager } from '../../../index.ts'
import type State from './state.ts'
import type { SoundBlock, StackName } from './types.ts'

const path = (stack: StackName, id: number): string => stack + '/snd/' + id + '.wav'

class Audio {
  declare sounds: SoundManager

  // context: the game's unlocked AudioContext (made here if there is none)
  constructor (context: AudioContext | null) {
    this.sounds = new SoundManager({ base: 'build/', exclusiveEffects: true, context: context || undefined })
  }

  resume (): void { this.sounds.resume() }

  // Resolves when the effect finishes, so scripts can wait for it
  effect (stack: StackName, id: number, volume = 1, loop = false): Promise<void> {
    return this.sounds.playEffect(path(stack, id), { volume, loop })
  }

  // Wait for the most recent effect to finish (opcode 46)
  waitEffect (): Promise<void> { return this.sounds.waitEffect() }

  stopEffects (): void { this.sounds.stopEffects() }

  get effectPlaying (): boolean { return this.sounds.effectPlaying }

  // Background loop: keeps playing if it is the same sound, otherwise cross-fades to the new one
  playBackground (stack: StackName, id: number, volume: number): void {
    this.sounds.playBackground(path(stack, id), { volume: volume / 65535 })
  }

  setBackgroundVolume (volume: number): void { this.sounds.setBackgroundVolume(volume / 65535) }

  stopBackground (): void { this.sounds.stopBackground() }

  pauseBackground (): void { this.sounds.pauseBackground() }

  resumeBackground (): void { this.sounds.resumeBackground() }

  // Apply a card's sound block (ScummVM applySoundBlock)
  applyBlock (stack: StackName, block: SoundBlock | null | undefined, state: State): void {
    if (!block) return
    var sound = block.sound
    var volume = block.volume
    if (sound === -4) {
      var item = (block.list || [])[state.get(stack, block.var!)]
      if (!item) return
      sound = item.action
      volume = item.volume
    }
    if (sound > 0) this.playBackground(stack, sound, volume!)
    else if (sound === -2) this.setBackgroundVolume(volume!)
    else if (sound === -3) this.stopBackground()
  }
}

export default Audio
