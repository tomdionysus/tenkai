import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { GameData } from '../common/GameData.ts'
import { K240Game } from '../server/game/K240Game.ts'

const data = GameData.read((f) => readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'))
const hex = (bytes: number[]): string => bytes.map((b) => b.toString(16).padStart(2, '0')).join('')

// The original's own draws (notes/checks.md: tools/checks/original-draws.ts and compare-draws.ts)
describe('A new game laid out from the original\'s random state', () => {
  const start = () => {
    const game = new K240Game({ data, seed: 0xf809f6 })
    const player = game.join('one')
    if (!player) throw new Error('no seat')
    game.act(player, { type: 'scenario', scenario: 1 })
    game.act(player, { type: 'start' })
    if (!game.world) throw new Error('no world')
    return game.world
  }

  it('draws as many numbers as the original laying out scenario 1 (the generator stands where the original\'s does)', () => {
    // The player's asteroid, its C.P.U. and transporter, the alien home's plans (the nameless kinds rolled for too)
    // and ships, and the sixteen tries at more asteroids
    expect(hex(start().random.bytes)).toBe('ac80fd')
  })

  it('makes the original\'s thirteen asteroids', () => {
    const w = start()
    expect(w.belt.asteroids.map((a) => a.name)).toEqual(['AST:OHC-955', 'AST:ZKA-459', 'AST:JSD-162', 'AST:SNF-011', 'AST:MSI-458', 'AST:ASV-981', 'AST:FAN-037', 'AST:XFK-570', 'AST:EIU-619', 'AST:EIN-496', 'AST:SHA-271', 'AST:DQO-191', 'AST:CWO-382'])
  })

  it('puts the aliens\' first ships where the original does: the scout drawn a cell, the large ship over the middle', () => {
    const w = start()
    const space = w.space
    if (!space) throw new Error('no space')
    const ships = space.ships.filter((s) => s.owner === 'alien')
    expect(ships.map((s) => s.code)).toEqual([0x3f, 0x42])
    expect(ships[1].cell).toEqual([8, 8])
    const transporter = space.ships.find((s) => s.kind === 'TRANSPORTER')
    expect(transporter?.cell).toEqual([12, 6])
  })
})
