import type { Turns } from '../Kind.ts'
import { PlainsKind } from './PlainsKind.ts'
import { Keeper } from './Keeper.ts'

/**
 * The pit's beast, Zelek (group 6, slot 1, $B44E; its keeper moves it): seen once, never again. It opens and shuts
 * its mouth, BREATH frames each, and with the mouth each way, with the camera from FIRE_FROM on and no sprite
 * object out, it breathes fire at the hero within NEAR of the camera, a tall flame, or within FAR, a small one.
 * Struck down, the keeper goes and the pit's colours darken, five puffs of smoke burst about it and it goes up in
 * smoke itself, and after a while Zelek is beaten (the game's flag).
 */
export class Zelek extends PlainsKind {
  static readonly BREATH = 17
  static readonly FIRE_FROM = 17712
  static readonly NEAR = 428
  static readonly FAR = 576
  /** Its death: the puffs' slots, where its own smoke rises, how long before it is beaten; playfield 2's colours 10
   * to 15 then */
  static readonly PUFF_SLOTS = [2, 3, 4, 5, 6]
  static readonly SMOKE_AT: [number, number] = [38, 4]
  static readonly BEATEN_AFTER = 200
  static readonly DEATH_COLOURS = [[3, 0, 1], [4, 0, 1], [5, 0, 0], [7, 3, 2], [8, 5, 4], [10, 9, 7]]

  die (): Turns { return this.dying() }

  * life (): Turns {
    this.creatures.mark(this.c)
    for (;;) {
      yield * this.breath()
      if (this.camera.x >= Zelek.FIRE_FROM) this.breathe()
      this.show('zelek-1')
      yield * this.breath()
      this.breathe()
      this.show('zelek-0')
    }
  }

  /** The mouth held as it is ($B450, $B462). */
  * breath (): Turns {
    this.c.countB = Zelek.BREATH
    do yield
    while (--this.c.countB !== 0)
  }

  /** Fire at the hero ($B478, $B4B4): none with the sprite object out. */
  breathe (): void {
    if (this.world.thing.out) return
    const d = this.fromCamera
    if (d <= Zelek.NEAR) this.world.startThing('fire-tall', this.c.x, this.c.y)
    else if (d <= Zelek.FAR) this.world.startThing('fire-small', this.c.x, this.c.y)
  }

  /** Struck down ($B580). */
  * dying (): Turns {
    const keeper = this.slot(Keeper.BEAST_SLOT - 1)
    if (keeper.kind instanceof Keeper) this.creatures.send(keeper, keeper.kind.gone())
    this.world.colours(Zelek.DEATH_COLOURS)
    Zelek.PUFF_SLOTS.forEach((slot, n) => this.spawn(slot, 'zelek-puff-' + n))
    this.c.countB = 0
    this.c.x += Zelek.SMOKE_AT[0]
    this.c.y += Zelek.SMOKE_AT[1]
    this.c.mode = -1
    this.smoke(0)
    this.size(PlainsKind.SMOKE_SIZE, PlainsKind.SMOKE_SIZE)
    yield * this.burstRisen()
    yield * this.waitB(Zelek.BEATEN_AFTER)
    this.world.flags.zelekBeaten = 1
    this.vanish()
  }
}
