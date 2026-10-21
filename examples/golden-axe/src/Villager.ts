import type { Arena } from './Arena.ts'
import type { Sprite } from './Sprite.ts'
import type { VillagerSpawn } from './types.ts'

/**
 * A villager running across the screen in a panic.
 */
export class Villager {
  declare arena: Arena
  declare sprite: Sprite
  declare x: number
  declare y: number
  declare facing: number
  declare removed: boolean

  /**
   * @param arena Gone once off its screen
   * @param sprite
   * @param x
   * @param y
   * @param kind The animation: 'man' or 'woman'
   * @param facing 1 or -1
   */
  constructor (arena: Arena, sprite: Sprite, x: number, y: number, kind: VillagerSpawn['kind'], facing: number) {
    this.arena = arena
    this.sprite = sprite
    this.sprite.play(kind, 6)
    this.x = x
    this.y = y
    this.facing = facing
    this.removed = false
  }

  update (): void {
    this.x += this.facing * 1.8
    this.sprite.place(this.x, this.y, 0, this.facing)
    if (this.arena.offscreen(this.x, 60)) this.remove()
  }

  remove (): void {
    if (this.removed) return
    this.removed = true
    this.sprite.remove()
  }
}
