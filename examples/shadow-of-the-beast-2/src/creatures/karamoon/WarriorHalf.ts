import type { Turns } from '../Kind.ts'
import { KaramoonKind } from './KaramoonKind.ts'
import { Warrior } from './Warrior.ts'

/**
 * The half of the warrior that flies off as it breaks (spawned by its death into slot 4, $E43E going right and $E5B4
 * left; the scripts at $E46A and $E5E0): the warrior's tumble, across its way; gone for good.
 */
export class WarriorHalf extends KaramoonKind {
  * life (): Turns {
    this.c.flag = 1
    yield * this.flight(Warrior.tumble(this.shows('warrior-right-half') ? 1 : -1))
    this.kill()
  }
}
