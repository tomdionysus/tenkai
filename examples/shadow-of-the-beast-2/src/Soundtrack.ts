import type { Camera } from './Place.ts'
import { Place } from './Place.ts'
import type { Sounds } from './Sounds.ts'
import type { CameraRange } from './types.ts'

/** A change of tune at the camera in a place. */
export interface Cue {
  place: string
  x?: CameraRange
  y?: CameraRange
  tune: string
}

/**
 * Which tune plays, as the original changes it: on going into a place (Karamoon's own tune at the start and on every
 * return to its ground, the lake's and the keep's, the goblins' caves'), and at points of the camera within places
 * (notes/sound.md). A place entered by walking on keeps the tune that was playing.
 */
export class Soundtrack {
  /** The tune each place starts, when going into it starts one */
  static readonly ON_ARRIVAL: Record<string, string> = {
    karamoon: 'karamoon',
    lake: 'tune2',
    keep: 'tune2',
    goblins: 'disk1-tune1',
    tower: 'tune2'
  }
  /** The tune changes at the camera, in the original's camera values */
  static readonly CUES: Cue[] = [
    { place: 'crags', x: 0x3670, tune: 'karamoon' },
    { place: 'barloom', x: 0x34e2, y: [0, 0x40e0], tune: 'karamoon' },
    { place: 'barloom', x: 0x32ba, y: [0x3fa0, 0x4050], tune: 'tune2' },
    { place: 'goblins', x: 0x454a, y: [0, 0x4150], tune: 'disk1-tune1' },
    { place: 'goblins', x: 0x4518, tune: 'disk1-tune2' }
  ]

  declare sounds: Sounds

  constructor (sounds: Sounds) {
    this.sounds = sounds
  }

  /** Going into a place, by a way that is not walking on. */
  arrive (place: Place): void {
    const tune = Soundtrack.ON_ARRIVAL[place.name]
    if (tune) this.sounds.play(tune)
  }

  /** The tunes of each music by their number in it: the disk 2 places' (file 14) and the goblins' caves' (file 7) */
  static readonly BY_NUMBER: Record<'disk2' | 'disk1', Record<number, string>> = {
    disk2: { 1: 'title', 2: 'tune2', 3: 'tune3', 4: 'karamoon' },
    disk1: { 1: 'disk1-tune1', 2: 'disk1-tune2', 3: 'disk1-tune3', 4: 'disk1-tune4' }
  }

  /** A tune asked for by number, from a place's creatures or code. */
  request (place: string, n: number): void {
    const tune = Soundtrack.BY_NUMBER[place === 'goblins' ? 'disk1' : 'disk2'][n]
    if (tune) this.sounds.play(tune)
  }

  /** A step in a place, the camera where it is. */
  step (place: Place, camera: Camera): void {
    const cue = Soundtrack.CUES.find((c) => c.place === place.name && Place.within(camera.x, c.x) && Place.within(camera.y, c.y))
    if (cue) this.sounds.play(cue.tune)
  }
}
