import { describe, it, expect, vi } from 'vitest'
import { Player } from '../src/Player.ts'
import type { Fighter, Target } from '../src/Fighter.ts'
import type { Arena } from '../src/Arena.ts'
import type { Sprite } from '../src/Sprite.ts'
import type { Sound } from '../src/Sound.ts'
import type Input from '../../../lib/Input.ts'
import type { Blow, Heroes } from '../src/types.ts'
import heroesJson from '../data/heroes.json' with { type: 'json' }

// The game's own data file, as its interface says it is
const heroes = heroesJson as unknown as Heroes

const ax = heroes.ax

describe('Player', () => {
  const sprite = () => {
    const s = { played: [] as string[], frames: 3, play (anim: string) { this.played.push(anim) }, setFrame () {}, place () {}, has () { return false }, remove () {}, visible: true }
    return s as unknown as Sprite
  }
  const sound = () => ({ played: [] as string[], play (name: string) { this.played.push(name) } })
  // An input with the named actions pressed or held this step
  const input = (pressed: string[] = [], down: string[] = []) => ({
    pressed: (a: string) => pressed.includes(a),
    down: (a: string) => down.includes(a),
    axis: (n: string, p: string) => (down.includes(p) ? 1 : 0) - (down.includes(n) ? 1 : 0),
    doubleTapped: (a: string) => pressed.includes('tap:' + a)
  }) as unknown as Input
  const setUp = (opponents: Target[] = []) => {
    const arena = { stops: [] as number[], magic: [] as number[], opponentsOf: () => opponents, hitStop (n: number) { this.stops.push(n) }, clamp () {}, castMagic (p: Fighter, level: number) { this.magic.push(level) }, gameOver: vi.fn() }
    const s = sound()
    const player = new Player({ arena: arena as unknown as Arena, sprite: sprite(), sound: s as unknown as Sound, input: input(), hero: ax, options: { x: 100, y: 150 } })
    return { player, arena, sound: s }
  }

  it('should have three bars of health, three lives and no pots to start', () => {
    const { player } = setUp()
    expect([player.hp, player.bars, player.maxBars, player.lives, player.pots, player.score]).toEqual([48, 3, 3, 3, 0, 0])
    expect(player.team).toEqual('player')
  })

  it('should walk, face the way it walks, and run on a double tap', () => {
    const { player } = setUp()
    player.input = input([], ['left'])
    player.update()
    expect([player.state, player.facing, player.vx]).toEqual(['walk', -1, -ax.walkX])
    player.input = input(['tap:right'], ['right'])
    player.update()
    expect([player.state, player.facing]).toEqual(['run', 1])
    player.input = input([], ['right'])
    player.update()
    expect(player.vx).toEqual(ax.runX)
  })

  it('should chain the three-hit combo only while hits land, within the window', () => {
    const target = { x: 120, y: 150, z: 0, width: 12, hp: 100, hittable: true, takeHit () {} }
    const { player } = setUp([target])
    const swing = () => {
      player.input = input(['attack'])
      player.update()
      player.input = input()
      while (player.state === 'attack') player.update()
    }
    swing()
    expect(player.comboStep).toEqual(1)
    expect(player.lastConnected).toBe(true)
    // The window, less the step the attack ended in
    expect(player.comboTimer).toEqual(ax.comboWindow - 1)
    swing()
    expect(player.comboStep).toEqual(2)
    swing()
    expect(player.comboStep).toEqual(3)
    expect(player.comboTimer).toEqual(0)
    swing()
    expect(player.comboStep).toEqual(1)
    // A miss ends the combo
    target.hittable = false
    swing()
    expect(player.lastConnected).toBe(false)
    swing()
    expect(player.comboStep).toEqual(1)
  })

  it('should do the back attack with jump held, the run attack while running, and the jump attack in the air', () => {
    const { player, sound } = setUp()
    player.input = input(['attack'], ['jump'])
    player.update()
    expect(player.attack).toBe(ax.attacks.backAttack)
    const { player: runner } = setUp()
    runner.setState('run', 'run', 5)
    runner.input = input(['attack'])
    runner.update()
    expect(runner.attack).toBe(ax.attacks.runAttack)
    const { player: jumper, sound: s2 } = setUp()
    jumper.input = input(['jump'])
    jumper.update()
    expect([jumper.state, jumper.vz]).toEqual(['jump', ax.jumpVz])
    jumper.input = input(['attack'])
    jumper.update()
    expect(jumper.jumpAttacking).toBe(true)
    expect(s2.played).toEqual(['swing'])
    jumper.input = input()
    let n = 0
    while (jumper.state === 'jump' && n++ < 200) jumper.update()
    expect(jumper.state).toEqual('idle')
    expect(s2.played[1]).toEqual('land')
    expect(sound.played).toEqual([])
  })

  it('should cast magic with every pot at step 40, and lose a life when it dies', () => {
    const { player, arena } = setUp()
    player.pots = 3
    player.input = input(['magic'])
    player.update()
    expect([player.state, player.pots, player.magicLevel]).toEqual(['magic', 0, 3])
    player.input = input()
    for (let i = 0; i < 40; i++) player.update()
    expect(arena.magic).toEqual([3 * ax.magicPower])
    expect(player.hittable).toBe(false)
    const { player: dying, arena: a2 } = setUp()
    dying.lives = 1
    dying.hp = 4
    dying.takeHit({ x: 200 } as Fighter, { damage: 4 } as Blow)
    let n = 0
    while (dying.state !== 'dead' && n++ < 200) dying.update()
    expect(dying.lives).toEqual(0)
    for (let i = 0; i < 90; i++) dying.update()
    expect(a2.gameOver).toHaveBeenCalled()
  })
})
