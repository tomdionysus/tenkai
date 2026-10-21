/**
 * Golden Axe's sounds on Tenkai's SoundManager: effects by name, overlapping, and music streamed.
 *
 * The effects are the Genesis version's 37 numbered WAVs; EFFECTS says which plays for which event. The sound
 * test (T on the title screen) plays them by number.
 */
import { SoundManager } from '../../../index.ts'
import type { EffectName } from './types.ts'

const EFFECTS: Record<EffectName, number> = {
  swing: 24, // sword whoosh
  hit: 1, // blade connects
  hitHeavy: 3, // finishing blow
  clang: 29, // metal on metal
  thud: 10, // body hits the ground
  land: 5, // landing from a jump
  scream: 27, // enemy death cry
  hurt: 36, // player hurt
  playerDie: 17, // player death cry
  female: 37, // female scream
  magic: 15, // earth magic rumble
  potion: 13, // pick up a magic pot
  thief: 20, // thief kicked
  coin: 12 // credit
}

const EFFECT_COUNT = 37
const MUSIC_VOLUME = 0.6

/** The options of {@link Sound}. */
export interface SoundOptions {
  /** The engine's AudioContext (optional) */
  context?: AudioContext | null
}

export class Sound {
  /** The Tenkai SoundManager that plays them */
  declare manager: SoundManager

  /** @param options `context`: the engine's AudioContext (optional) */
  constructor ({ context }: SoundOptions = {}) {
    this.manager = new SoundManager({ base: 'assets/', context: context || undefined })
  }

  /** The effects by name, each the number of its file. */
  static get EFFECTS (): Record<EffectName, number> { return EFFECTS }

  /** How many effect files there are. */
  static get EFFECT_COUNT (): number { return EFFECT_COUNT }

  /** The file of an effect, by name or number. */
  static file (effect: EffectName | number): string {
    return 'sfx/' + String(typeof effect === 'number' ? effect : EFFECTS[effect]).padStart(2, '0') + '.wav'
  }

  /** Whether all sound is silenced. */
  get muted (): boolean { return this.manager.muted }
  set muted (m: boolean) { this.manager.muted = m }

  // Decode all effects up front. A missing file does not stop the game.
  loadAll (): Promise<Array<AudioBuffer | null>> {
    const all = []
    for (let i = 1; i <= EFFECT_COUNT; i++) all.push(Sound.file(i))
    return this.manager.preload(all)
  }

  play (effect: EffectName | number, volume = 0.8): void {
    this.manager.playEffect(Sound.file(effect), { volume })
  }

  playTrack (name: string, loop = true): void {
    this.manager.playMusic('music/' + name + '.mp3', { loop, volume: MUSIC_VOLUME })
  }

  stopMusic (): void {
    this.manager.stopMusic()
  }
}
