/**
 * Golden Axe's sounds on Tenkai's SoundManager: effects by name, overlapping, and music streamed.
 *
 * The effects are the Genesis version's 37 numbered WAVs; EFFECTS says which plays for which event. The sound
 * test (T on the title screen) plays them by number.
 */
import { SoundManager } from '../../../index.ts'

const EFFECTS = {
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

export class Sound extends SoundManager {
  /** @param {object} options `context`: the engine's AudioContext (optional) */
  constructor ({ context } = {}) {
    super({ base: 'assets/', context })
  }

  /** The effects by name, each the number of its file. */
  static get EFFECTS () { return EFFECTS }

  /** How many effect files there are. */
  static get EFFECT_COUNT () { return EFFECT_COUNT }

  /** The file of an effect, by name or number. */
  static file (effect) {
    return 'sfx/' + String(typeof effect === 'number' ? effect : EFFECTS[effect]).padStart(2, '0') + '.wav'
  }

  // Decode all effects up front. A missing file does not stop the game.
  loadAll () {
    const all = []
    for (let i = 1; i <= EFFECT_COUNT; i++) all.push(Sound.file(i))
    return this.preload(all)
  }

  play (effect, volume = 0.8) {
    this.playEffect(Sound.file(effect), { volume })
  }

  playTrack (name, loop = true) {
    this.playMusic('music/' + name + '.mp3', { loop, volume: MUSIC_VOLUME })
  }
}
