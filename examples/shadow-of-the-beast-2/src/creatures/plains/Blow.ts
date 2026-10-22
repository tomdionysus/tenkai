import type { Turns } from '../Kind.ts'
import { PlainsKind } from './PlainsKind.ts'

/** The ogre's blow (spawned by its strike, $C672): harmful at its feet for a moment, then gone; gone at once when
 * the ogre dies. */
export class Blow extends PlainsKind {
  static readonly LASTS = 26

  life (): Turns { return this.lasting() }

  * lasting (): Turns {
    yield * this.waitB(Blow.LASTS)
    this.vanish()
  }
}
