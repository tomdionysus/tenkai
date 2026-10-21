import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { Catalogue } from '../common/Catalogue.js'
import { Random } from '../common/Random.js'
import { Colony } from '../server/game/Colony.js'
import { Building } from '../server/game/Building.js'
import { ColonyDay } from '../server/game/ColonyDay.js'
import { Corporation } from '../server/game/Corporation.js'
import { ColonyDayReference } from '../tools/reference/colonyDay.mjs'
import { OriginalRandom } from '../tools/reference/random.mjs'

const json = (f) => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url)))
const catalogue = new Catalogue({ rules: json('rules.json'), military: json('military.json') })

// Colonies of random make-up run day by day through the game's ColonyDay and the literal reference of the original's
// (checked against the original itself), from the same random state: every number must agree every day.
describe('ColonyDay', () => {
  const kinds = ['LIVING QUARTERS', 'RESIBLOCK', 'SOLAR PANEL', 'SOLAR GENERATOR', 'POWER STORE', 'LIFE SUPPORT', 'HYDROPONICS',
    'HYDRATION PLANT', 'MINE', 'CONSTRUCTION YARD', 'MISSILE SILO', 'COMMAND CENTRE', 'SECURITY CENTRE', 'MEDICAL CENTRE',
    'DECONTAMINATION FILTER', 'POWERPLANT', 'SCREEN GENERATOR', 'LASER TURRET', 'ENVIRONMENT CONTROL', 'GRAVITY NULLIFIER']

  for (let run = 0; run < 40; run++) {
    it('agrees with the original\'s colony day, colony ' + run, () => {
      const pick = new Random(run * 7919 + 13)
      const seed = [pick.next(256), pick.next(256), pick.next(256)]
      const counts = { 21: 1 }
      for (const k of kinds) if (pick.next(3) === 0) counts[catalogue.type(k)] = pick.next(4)
      const population = 20 + pick.next(400)
      const crime = pick.next(320)
      const deposits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(() => pick.next(400))
      const blueprints = pick.next(2) ? ['POWER AMPLIFIER'] : []
      const nullifier = pick.next(2) === 1

      const colony = new Colony({ owner: 'player', catalogue })
      let id = 1
      for (const [type, n] of Object.entries(counts)) for (let i = 0; i < n; i++) colony.add(new Building({ id: id++, type: Number(type), cells: [], armour: 10 }))
      Object.assign(colony, { population, crime, cpu: { air: 300, food: 250, water: 250 } })
      const asteroid = { name: 'AST:ABC-123', colony, deposits: deposits.slice(), radiation: 0, virus: false, speed: -1, nullifier }
      const corporation = new Corporation({ money: 100000, blueprints })
      corporation.funds.CONSTRUCTION = 5000
      const told = []
      const day = new ColonyDay({ catalogue, random: new Random(seed), corporation, tell: (m) => told.push(m.text) })

      const ref = {
        population,
        crime,
        deposits: deposits.slice(),
        counts,
        radiationEvents: 0,
        virus: false,
        shortfall: 0,
        airStore: 0,
        foodStore: 0,
        waterStore: 0,
        powerStore: 0,
        cpuAir: 300,
        cpuFood: 250,
        cpuWater: 250,
        strikeDays: 0,
        incidentTimer: 0,
        powerHalvedDays: 0,
        gravityActive: nullifier,
        speed: 255,
        missiles: new Array(11).fill(0),
        records: Object.entries(counts).flatMap(([t, n]) => new Array(n).fill(0).map(() => ({ type: Number(t), building: true })))
      }
      const world = { dayOfYear: 1, money: 100000, funds: { construction: 5000, vehicles: 0, intelligence: 0, missiles: 0 }, blueprints: new Set(blueprints.length ? [21] : []), messageCooldown: 0, events: [] }
      const reference = new ColonyDayReference(world, new OriginalRandom(...seed))

      for (let d = 1; d <= 60; d++) {
        world.dayOfYear = d
        if (corporation.lowPopulationWarning) corporation.lowPopulationWarning--
        if (world.messageCooldown) world.messageCooldown--
        day.day(asteroid, d)
        reference.day(ref)
        const mine = [colony.population, colony.crime, colony.air.stored, colony.food.stored, colony.water.stored, colony.power.stored, colony.shortfall, colony.radiation, corporation.money, colony.workBits]
        const theirs = [ref.population, ref.crime, ref.airStore, ref.foodStore, ref.waterStore, ref.powerStore, ref.shortfall, ref.radiation, world.money, ref.workBits]
        expect(mine, 'day ' + d).toEqual(theirs)
        if (colony.population === 0) break
      }
    })
  }
})
