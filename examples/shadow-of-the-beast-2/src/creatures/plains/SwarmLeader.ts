import type { Turns } from '../Kind.ts'
import { PlainsKind } from './PlainsKind.ts'
import { Swarmer } from './Swarmer.ts'

/**
 * The swarm's leader (group 5, slot 10, $B84A): it chooses the swarm's path by chance and follows it from its own
 * start, hittable, a step a frame, as the swarm does; struck, it sends the swarm on to their smoke, goes up in smoke
 * itself as it walks, and starts again whole on a new path.
 */
export class SwarmLeader extends Swarmer {
  static readonly ENERGY = 3

  die (): Turns { return this.dyingAhead() }

  * life (): Turns {
    this.choosePath()
    this.become(this.leading())
  }

  /** The swarm's path, one of the four by chance ($B862). */
  choosePath (): void {
    Swarmer.path = Swarmer.PATHS[this.random() & 3]
  }

  /** Along the path ($B84E): hittable, a step a frame. */
  * leading (): Turns {
    this.c.mode = 0
    this.c.energy = SwarmLeader.ENERGY
    this.c.damage = Swarmer.DAMAGE
    this.show('leader')
    for (;;) {
      this.step()
      yield
    }
  }

  /** From a new path's start for the leader ($B94A). */
  restart (): never {
    this.choosePath()
    ;[this.c.x, this.c.y] = Swarmer.path.leaderStart
    this.pathIndex = 0
    this.become(this.leading())
  }

  /** Struck ($B96C): the swarm sent on to its smoke ($B996), its own smoke as it walks, then whole and below the
   * screen. */
  * dyingAhead (): Turns {
    for (let n = 0; n < Swarmer.SLOTS; n++) {
      const s = this.slot(n)
      if (s.kind instanceof Swarmer) this.creatures.send(s, s.kind.dying())
    }
    this.c.mode = -1
    this.smoke(0)
    this.size(PlainsKind.SMOKE_SIZE, PlainsKind.SMOKE_SIZE)
    yield * this.smokeWalking()
    this.c.mode = 0
    this.c.energy = SwarmLeader.ENERGY
    this.c.damage = Swarmer.DAMAGE
    this.show('leader')
    this.become(this.waitingBelow())
  }
}
