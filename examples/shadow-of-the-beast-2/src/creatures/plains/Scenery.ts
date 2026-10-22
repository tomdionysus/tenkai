import type { Turns } from '../Kind.ts'
import { PlainsKind } from './PlainsKind.ts'

/** The plains' scenery by the swarm's ground (group 4, $BD8A): two things that stand there, doing nothing. */
export class Scenery extends PlainsKind {
  life (): Turns { return this.standing() }

  * standing (): Turns {
    for (;;) yield
  }
}
