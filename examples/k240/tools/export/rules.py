"""The rules data and the colony economy, exported by name from the original's program image and its text files:

  remake/data/texts.json     the 605 English texts by number ("1" .. "605"); a line break is "\\n"
  remake/data/french.json    the French texts by the same numbers (unused by the remake for now)
  remake/data/german.json    the German texts by the same numbers (unused)
  remake/data/rules.json     the player's buildings, the build menu, power, the colony's daily numbers, the ores and
                             the market, the missiles, the ships, the ship weapons, the Sci-Tek blueprints, the funds,
                             the intelligence reports, the security (crime) table, the scenarios' starting
                             blueprints and money: everything keyed by the game's own English names.

Tables are read from the program image; numbers that are immediates in the code are read from their instructions,
each checked against the opcode it must sit in, so a different image fails loudly instead of exporting nonsense.
Where everything is and how it is used: notes/rules.md. Provenance (addresses) stays here and in notes/, never in
remake/.

    ../amiga-tools/.venv/bin/python -I tools/export/rules.py      (after tools/mgl.py and tools/image.py)
"""
import json
import os
import struct

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '../..')
SLOW_BASE = 0xC089A8
OUT = os.path.join(ROOT, 'remake/data')

# The font's own codes for the accented capitals in the French and German texts
GLYPHS = {1: 'Ç', 2: 'Ü', 3: 'Ä', 4: 'Ö'}
ORES = 10


class Image:
    """The program's code and data hunks as tools/image.py relocated them (build/image/slow.bin)."""

    def __init__(self):
        self.slow = open(os.path.join(ROOT, 'build/image/slow.bin'), 'rb').read()

    def read(self, addr, n):
        return self.slow[addr - SLOW_BASE:addr - SLOW_BASE + n]

    def u8(self, a):
        return self.read(a, 1)[0]

    def s8(self, a):
        return struct.unpack('>b', self.read(a, 1))[0]

    def u16(self, a):
        return struct.unpack('>H', self.read(a, 2))[0]

    def s16(self, a):
        return struct.unpack('>h', self.read(a, 2))[0]

    def u32(self, a):
        return struct.unpack('>I', self.read(a, 4))[0]

    def immediate(self, addr, opcode, size=2):
        """The immediate operand of the instruction at addr, after checking its opcode word."""
        found = self.u16(addr)
        if found != opcode:
            raise ValueError('instruction at %x is %04x, expected %04x' % (addr, found, opcode))
        return self.u16(addr + 2) if size == 2 else self.u32(addr + 2)


class Texts:
    """A language file (english.mgl and the others, unpacked): a table of word offsets, the first one being the
    table's own length; each text ends at a 0 byte, $FF is a line break."""

    def __init__(self, name):
        self.data = open(os.path.join(ROOT, 'build/mgl/2/%s.mgl' % name), 'rb').read()
        self.count = struct.unpack('>H', self.data[:2])[0] // 2

    def text(self, number):
        d = self.data
        start = struct.unpack('>H', d[2 * (number - 1):2 * number])[0]
        raw = d[start:d.index(0, start)]
        return ''.join('\n' if b == 0xFF else GLYPHS.get(b, chr(b)) for b in raw)

    def all(self):
        return {str(n): self.text(n) for n in range(1, self.count + 1)}


class Rules:
    """Reads every table of the colony economy out of the image and names its entries by their English texts."""

    def __init__(self, image, texts):
        self.m = image
        self.t = texts

    def name(self, number):
        return self.t.text(number) if number else None

    # -- the player's buildings ------------------------------------------------------------------------------------

    def building_records(self):
        """40 records of 10 bytes from $C24D9C, by type 1-40: name text, description text, cost (word), armour,
        build days, scaffold stages, 0."""
        out = []
        for i in range(40):
            a = 0xC24D9C + 10 * i
            out.append({'type': i + 1, 'name': self.name(self.m.u16(a)), 'description': self.name(self.m.u16(a + 2)),
                        'cost': self.m.u16(a + 4), 'armour': self.m.u8(a + 6), 'buildDays': self.m.u8(a + 7),
                        'buildStages': self.m.u8(a + 8)})
        return out

    def power_use(self):
        """40 bytes at $C28A38, by type - 1: the power a working building of that type uses each day."""
        return [self.m.u8(0xC28A38 + i) for i in range(40)]

    def power_priority(self):
        """40 (type, name text) word pairs at $C28A60: the order power is handed out each day."""
        return [self.m.u16(0xC28A60 + 4 * i) for i in range(40)]

    def build_menu(self):
        """39 (type, blueprint number or 0) word pairs at $C25F2A: the construction menu, in its order."""
        out = []
        for i in range(39):
            a = 0xC25F2A + 4 * i
            out.append((self.m.u16(a), self.m.u16(a + 2)))
        return out

    def two_by_two(self):
        """Types $15..$1A take four cells: c0f3c6 cmpi.w #$15,d0 / c0f3cc cmpi.w #$1b,d0."""
        lo = self.m.immediate(0xC0F3C6, 0x0C40)
        hi = self.m.immediate(0xC0F3CC, 0x0C40)
        return range(lo, hi)

    def quick_keys(self):
        """The F1-F10 building slots a new game starts with: c0ceba.. move.w #n,(a0)+ ten times."""
        out = []
        a = 0xC0CEBA
        for i in range(10):
            op = 0x30BC if i == 9 else 0x30FC
            out.append(self.m.immediate(a, op))
            a += 4
        return out

    # -- blueprints ------------------------------------------------------------------------------------------------

    def blueprints(self):
        """34 records of 10 bytes from $C23C3C (number 1-34; number 0 is empty): name text, description text, page,
        place on the page, price (long). The owned flags are a byte per number; the order is alphabetical."""
        out = []
        for n in range(1, 35):
            a = 0xC23C32 + 10 * n
            out.append({'number': n, 'name': self.name(self.m.u16(a)), 'description': self.name(self.m.u16(a + 2)),
                        'page': self.m.u8(a + 4), 'place': self.m.u8(a + 5), 'price': self.m.u32(a + 6)})
        return out

    def scenario_blueprints(self):
        """Four bytes per scenario at $C23E54: the blueprints given at the start (0 ends the list)."""
        out = {}
        for s in range(6):
            given = [self.m.u8(0xC23E54 + 4 * s + i) for i in range(4)]
            out[s + 1] = [g for g in given if g]
        return out

    # -- missiles, ships, weapons ------------------------------------------------------------------------------------

    def missiles(self):
        """11 records of 8 bytes from $C26016: name text, description text, cost (word, unsigned), ore, ore amount."""
        out = []
        for i in range(11):
            a = 0xC26016 + 8 * i
            out.append({'name': self.name(self.m.u16(a)), 'description': self.name(self.m.u16(a + 2)),
                        'cost': self.m.u16(a + 4), 'ore': self.m.u8(a + 6), 'oreAmount': self.m.u8(a + 7)})
        return out

    def ships(self):
        """Ship records of 24 bytes from $C26EFC (index 0-8 the player's; 11-18 filled from the scenario file):
        armour, speed - 1, hardpoints, build days, ore A, amount A, ore B, amount B, the ship code, 0, name text
        (word at 10), cost (word at 12, $FFFF = 200000), length in metres (word 14), a deep-space speed class (word 16),
        a picture size (bytes 18, 19), a pointer (long 20)."""
        out = []
        for i in range(9):
            a = 0xC26EFC + 24 * i
            cost = self.m.u16(a + 12)
            out.append({'index': i, 'name': self.name(self.m.u16(a + 10)), 'armour': self.m.u8(a),
                        'speed': self.m.u8(a + 1) + 1, 'hardpoints': self.m.u8(a + 2),
                        'buildDays': self.m.u8(a + 3), 'oreA': self.m.u8(a + 4), 'oreAAmount': self.m.u8(a + 5),
                        'oreB': self.m.u8(a + 6), 'oreBAmount': self.m.u8(a + 7), 'code': self.m.u8(a + 8),
                        'cost': 200000 if cost == 0xFFFF else cost, 'length': self.m.u16(a + 14),
                        'travelClass': self.m.u16(a + 16)})
        return out

    def weapons(self):
        """16 hardpoint fittings, names texts 135-150: cost words at $C261CA, armour bonus words at $C2715C."""
        return [{'name': self.name(135 + i), 'cost': self.m.u16(0xC261CA + 2 * i),
                 'armourBonus': self.m.u16(0xC2715C + 2 * i)} for i in range(16)]

    # -- ores and the market -----------------------------------------------------------------------------------------

    def market(self):
        """10 records of 16 bytes at $C29490: price (long), base (long), step (long), range (word), fixed years
        (word). A new price is base + random(range) * step."""
        out = []
        for i in range(ORES):
            a = 0xC29490 + 16 * i
            out.append({'price': self.m.u32(a), 'base': self.m.u32(a + 4), 'step': self.m.u32(a + 8),
                        'range': self.m.u16(a + 12), 'fixedYears': self.m.u16(a + 14)})
        return out

    def transfer_steps(self):
        """10 words at $C260E4: how many units one click moves in the ore windows (a container)."""
        return [self.m.u16(0xC260E4 + 2 * i) for i in range(ORES)]

    # -- the rest ----------------------------------------------------------------------------------------------------

    def death_chance(self):
        """11 bytes at $C28B02: the percent chance a colonist dies each day, by radiation level 0-10."""
        return [self.m.u8(0xC28B02 + i) for i in range(11)]

    def report_prices(self):
        """8 words at $C23BFC: the intelligence reports' prices, in the window's row order."""
        return [self.m.u16(0xC23BFC + 2 * i) for i in range(8)]

    def code(self):
        """The colony's numbers that are immediates in the code."""
        m = self.m
        return {
            'startMoney': m.immediate(0xC0CE00, 0x23FC, 4),
            'scenarioMoney': {1: m.immediate(0xC2016E, 0x23FC, 4), 2: m.immediate(0xC201FE, 0x23FC, 4)},
            'colonyCost': m.immediate(0xC16272, 0x0CB9, 4),
            'incomeBase': m.immediate(0xC1DA94, 0x0640),
            'housingCpu': m.immediate(0xC1D246, 0xC0FC),
            'housingLivingQuarters': m.immediate(0xC1D24E, 0xC2FC),
            'housingResiblock': m.immediate(0xC1D25A, 0xC4FC),
            'airLifeSupport': m.immediate(0xC1D72E, 0xC0FC),
            'airStoreCpu': m.immediate(0xC1D772, 0xC6FC),
            'airStoreEnvironment': m.immediate(0xC1D77E, 0xC2FC),
            'foodHydroponics': m.immediate(0xC1D7A2, 0xC0FC),
            'foodStoreCpu': m.immediate(0xC1D7EE, 0xC6FC),
            'foodStoreEnvironment': m.immediate(0xC1D7FA, 0xC2FC),
            'waterHydration': m.immediate(0xC1D81E, 0xC0FC),
            'waterStoreCpu': m.immediate(0xC1D86A, 0xC6FC),
            'waterStoreEnvironment': m.immediate(0xC1D876, 0xC2FC),
            'foodShortDivisor': m.immediate(0xC1D7D8, 0x84FC),
            'waterShortDivisor': m.immediate(0xC1D854, 0x84FC),
            'powerStoreCpu': m.immediate(0xC1D9A4, 0xC6FC),
            'powerStorePowerStore': m.immediate(0xC1D9AC, 0xC2FC),
            'storagePerUnit': m.immediate(0xC1CD02, 0xC0FC),
            'cpuPopulation': m.immediate(0xC1C42C, 0x3B7C),
            'cpuAir': m.immediate(0xC1C436, 0x3B7C),
            'cpuFood': m.immediate(0xC1C43C, 0x3B7C),
            'cpuWater': m.immediate(0xC1C442, 0x3B7C),
            'transporterFirstDays': m.immediate(0xC0CE2A, 0x33FC),
            'transporterLoadingDays': m.immediate(0xC1E690, 0x33FC),
            'buildingsPerAsteroid': m.immediate(0xC0F41C, 0x0C47),
            'yardsInAll': m.immediate(0xC0F446, 0x0C05),
            'satelliteCost': m.immediate(0xC1CA4A, 0x243C, 4),
        }


class Exporter:
    """Writes the texts and rules.json."""

    def __init__(self):
        self.image = Image()
        self.english = Texts('english')
        self.rules = Rules(self.image, self.english)

    def write(self, name, data):
        path = os.path.join(OUT, name)
        with open(path, 'w') as f:
            json.dump(data, f, indent=1, ensure_ascii=False)
            f.write('\n')
        print('wrote', os.path.relpath(path, ROOT))

    def texts(self):
        self.write('texts.json', self.english.all())
        self.write('french.json', Texts('french').all())
        self.write('german.json', Texts('german').all())

    def run(self):
        self.texts()
        self.write('rules.json', self.build())

    # -- assembling rules.json ---------------------------------------------------------------------------------------

    def build(self):
        r = self.rules
        c = r.code()
        ore_names = [self.english.text(107 + i) for i in range(ORES)]
        records = r.building_records()
        by_type = {b['type']: b['name'] for b in records}
        blueprints = r.blueprints()
        bp_name = {b['number']: b['name'] for b in blueprints}
        use = r.power_use()
        priority = r.power_priority()
        big = r.two_by_two()

        buildings = {}
        for b in records:
            t = b['type']
            entry = {'id': t, 'description': b['description'], 'cost': b['cost'], 'armour': b['armour'],
                     'buildDays': b['buildDays'], 'buildStages': b['buildStages'],
                     'cells': 4 if t in big else 1, 'powerUse': use[t - 1],
                     'powerOrder': priority.index(t)}
            entry.update(BUILDING_ROLES.get(t, {}))
            buildings[b['name']] = entry

        menu = []
        for t, bp in r.build_menu():
            menu.append({'building': by_type[t], 'needsBlueprint': bp_name[bp] if bp else None})
        for item in menu:
            if item['needsBlueprint']:
                buildings[item['building']]['needsBlueprint'] = item['needsBlueprint']
        in_menu = {item['building'] for item in menu}
        for name, entry in buildings.items():
            entry['inBuildMenu'] = name in in_menu

        missiles = {}
        for m in r.missiles():
            missiles[m['name']] = {'description': m['description'], 'cost': m['cost'],
                                   'ore': ore_names[m['ore']], 'oreAmount': m['oreAmount']}

        ships = {}
        for s in r.ships():
            ships[s['name']] = {'index': s['index'], 'code': s['code'], 'armour': s['armour'], 'speed': s['speed'],
                                'hardpoints': s['hardpoints'], 'buildDays': s['buildDays'], 'cost': s['cost'],
                                'length': s['length'], 'travelClass': s['travelClass'],
                                'oreA': ore_names[s['oreA']], 'oreAAmount': s['oreAAmount'],
                                'oreB': ore_names[s['oreB']], 'oreBAmount': s['oreBAmount']}

        weapons = {w['name']: {'index': i, 'cost': w['cost'], 'armourBonus': w['armourBonus']}
                   for i, w in enumerate(r.weapons())}

        market = r.market()
        steps = r.transfer_steps()
        ores = {}
        for i, name in enumerate(ore_names):
            mk = market[i]
            ores[name] = {'index': i, 'startPrice': mk['price'], 'priceBase': mk['base'], 'priceStep': mk['step'],
                          'priceRange': mk['range'], 'transferStep': steps[i],
                          'minedBy': MINED_BY[i]}

        sci = {}
        for b in blueprints:
            sci[b['name']] = {'number': b['number'], 'description': b['description'], 'page': b['page'],
                              'place': b['place'], 'price': b['price'], 'effect': BLUEPRINT_EFFECTS[b['number']]}

        scenarios = {}
        for s, given in r.scenario_blueprints().items():
            scenarios[str(s)] = {'blueprints': [bp_name[g] for g in given],
                                 'money': c['scenarioMoney'].get(s, c['startMoney'])}

        prices = r.report_prices()
        return {
            'about': 'The colony rules of K240, read from the original program. Names are the game\'s English '
                     'texts. A day is 100 frames (2 seconds); see notes/rules.md for every formula.',
            'ores': ores,
            'buildings': buildings,
            'buildMenu': menu,
            'quickKeys': [by_type[t] for t in r.quick_keys()],
            'power': {
                'order': [by_type[t] for t in priority],
                'production': {'SOLAR PANEL': 2, 'SOLAR GENERATOR': 4, 'SOLAR MATRIX': 8, 'PROTECTED SOLAR MATRIX': 8,
                               'C.P.U.': 8, 'POWERPLANT': 32},
                'solarDoubledBy': 'POWER AMPLIFIER',
                'powerplantNeedsDeposit': 'ASTEROS',
                'specialUse': {'SCREEN GENERATOR': {'perBuilding': 7},
                               'GRAVITY NULLIFIER': {'perBuildingWhenActive': 4},
                               'ASTEROID ENGINES': {'perBuilding': 'asteroid speed + 2'}},
                'store': {'C.P.U.': c['powerStoreCpu'], 'POWER STORE': c['powerStorePowerStore']},
                'storeDoubledBy': 'HI-ENERGY POWER STORES',
            },
            'colony': {
                'cost': c['colonyCost'],
                'incomePerDay': {'base': c['incomeBase'], 'perColonist': 2},
                'housing': {'C.P.U.': c['housingCpu'], 'LIVING QUARTERS': c['housingLivingQuarters'],
                            'RESIBLOCK': c['housingResiblock'], 'PROTECTED RESIBLOCK': c['housingResiblock']},
                'cpuStart': {'population': c['cpuPopulation'], 'air': c['cpuAir'], 'food': c['cpuFood'],
                             'water': c['cpuWater'], 'declinePerDay': 1},
                'air': {'made': {'LIFE SUPPORT': c['airLifeSupport']},
                        'store': {'C.P.U.': c['airStoreCpu'], 'ENVIRONMENT CONTROL': c['airStoreEnvironment'],
                                  'PROTECTED ENV/CTRL': c['airStoreEnvironment']},
                        'shortageKills': 'all of the shortfall'},
                'food': {'made': {'HYDROPONICS': c['foodHydroponics']},
                         'store': {'C.P.U.': c['foodStoreCpu'], 'ENVIRONMENT CONTROL': c['foodStoreEnvironment'],
                                   'PROTECTED ENV/CTRL': c['foodStoreEnvironment']},
                         'shortageKills': {'divisor': c['foodShortDivisor'], 'plus': 1}},
                'water': {'made': {'HYDRATION PLANT': c['waterHydration']},
                          'store': {'C.P.U.': c['waterStoreCpu'], 'ENVIRONMENT CONTROL': c['waterStoreEnvironment'],
                                    'PROTECTED ENV/CTRL': c['waterStoreEnvironment']},
                          'shortageKills': {'divisor': c['waterShortDivisor'], 'plus': 1}},
                'growth': {'birthChance': '6 in 10', 'deathChance': '1 in 10'},
                'radiationDeathPercent': r.death_chance(),
                'workers': {'perBuilding': 8, 'order': ['MINE', ['DEEP BORE MINE', 'SEISMIC PENETRATOR'],
                                                        'CONSTRUCTION YARD', 'MISSILE SILO', 'COMMAND CENTRE'],
                            'understaffedWorkChance': '4 in 10'},
                'storagePerBuilding': {'STORAGE FACILITY': c['storagePerUnit'],
                                       'STORAGE TOWER': 2 * c['storagePerUnit'],
                                       'PROTECTED STORAGE TOWER': 2 * c['storagePerUnit']},
                'buildingsPerAsteroid': c['buildingsPerAsteroid'],
            },
            'security': SECURITY,
            'funds': {'names': ['MONEY', 'CONSTRUCTION', 'VEHICLES', 'INTELLIGENCE', 'MISSILES'],
                      'sliderSteps': {'5K': {'unit': 5000, 'most': 19}, '100K': {'unit': 100000, 'most': 9},
                                      '1M': {'unit': 1000000, 'most': 10}},
                      'theftOrder': ['MONEY', 'CONSTRUCTION', 'VEHICLES', 'INTELLIGENCE', 'MISSILES']},
            'missiles': missiles,
            'missileRules': {'limitEach': 10, 'limitWithBlueprint': 20, 'limitBlueprint': 'MISSILE BAY EXTENSION',
                             'buildEveryDays': 8, 'fund': 'MISSILES', 'needs': 'WEAPONS FACTORY'},
            'satellites': {'cost': c['satelliteCost'], 'ore': 'BARIUM', 'oreAmount': 2, 'buildEveryDays': 16,
                           'fund': 'INTELLIGENCE', 'needs': 'WEAPONS FACTORY'},
            'ships': ships,
            'shipRules': {'fund': 'VEHICLES', 'yardsInAll': c['yardsInAll'], 'needs': 'WEAPONS FACTORY',
                          'doubledBy': 'CONSTRUCTION DROIDS'},
            'weapons': weapons,
            'blueprints': sci,
            'scenarios': scenarios,
            'market': {'transporterFirstDays': c['transporterFirstDays'],
                       'transporterIntervalDays': {'base': 150, 'random': 20, 'times': 10},
                       'warningDaysBefore': 5, 'loadingDays': c['transporterLoadingDays'],
                       'departWarningAt': 7, 'leavesAt': 2, 'paysAt': 0, 'cargoLimit': 2000,
                       'newPricesEveryYear': True},
            'intelligenceReports': {'prices': prices},
        }


# What a building does beyond its table record (read from the per-day code; notes/rules.md has the provenance).
BUILDING_ROLES = {
    1: {'houses': 50},
    2: {'storesPower': 200},
    3: {'storesOre': 300},
    4: {'shootsMissiles': True},
    5: {'makesPower': 2},
    6: {'lowersRadiation': 3},
    7: {'makesPower': 4},
    9: {'mines': 'common', 'workers': 8},
    13: {'gravityField': True},
    14: {'mines': 'valuable', 'workers': 8},
    15: {'workers': 8},
    16: {'repairs': True},
    18: {'turretDamage': 5},
    19: {'turretDamage': 8},
    20: {'makesAir': 500},
    21: {'houses': 100, 'makesPower': 8, 'storesPower': 50, 'storesAir': 1000, 'storesFood': 1000,
         'storesWater': 1000},
    22: {'mines': 'rare', 'workers': 8},
    24: {'makesPower': 32},
    25: {'workers': 8},
    26: {'buildsShips': True, 'workers': 8},
    28: {'turretDamage': 2},
    29: {'makesPower': 8},
    30: {'houses': 150},
    31: {'storesOre': 600},
    32: {'makesPower': 8, 'turretDamage': 2},
    33: {'houses': 150, 'turretDamage': 2},
    34: {'storesOre': 600, 'turretDamage': 2},
    35: {'curesVirus': True},
    36: {'storesAir': 5000, 'storesFood': 600, 'storesWater': 600},
    37: {'storesAir': 5000, 'storesFood': 600, 'storesWater': 600, 'turretDamage': 2},
    38: {'makesFood': 400},
    39: {'makesWater': 500},
    40: {'policing': True},
}

MINED_BY = ['MINE', 'MINE', 'MINE', 'MINE', 'DEEP BORE MINE', 'DEEP BORE MINE', 'DEEP BORE MINE', 'DEEP BORE MINE',
            'SEISMIC PENETRATOR', 'SEISMIC PENETRATOR']

# What each blueprint changes (by number); read from the code that tests its owned flag (notes/rules.md).
BLUEPRINT_EFFECTS = {
    1: 'Mines dig every 2nd day instead of every 4th.',
    2: 'Deep bore mines dig every 8th day instead of every 16th.',
    3: 'Allows the ANTI-MISSILE POD.',
    4: 'Allows the ANTI-VIRUS missile.',
    5: 'Allows ASTEROID ENGINES.',
    6: 'Asteroid paths and speeds shown on the tactical view.',
    7: 'New buildings get 10 more armour (repair also restores to the higher value).',
    8: 'Construction yards build twice as many ships.',
    9: 'Allows the DEFLECTOR hardpoint.',
    10: 'Allows the FLEET BATTLESHIP.',
    11: 'Allows the GRAVITY NULLIFIER.',
    12: 'Power stores hold twice as much.',
    13: 'Sensors on every asteroid without sensor arrays.',
    14: 'Allows the MEGA missile.',
    15: 'Missile limit per type is 20 instead of 10.',
    16: 'Missile window shows the target accuracy.',
    17: 'Allows the NUCLEAR missile.',
    18: 'Allows the ORE TELEPORTER.',
    19: 'Allows the PHOTON TURRET.',
    20: 'Allows the PLASMA TURRET.',
    21: 'Solar panels, generators and matrices make twice the power.',
    22: 'Allows the POWERPLANT.',
    23: 'Allows the REPAIR FACILITY.',
    24: 'Allows the SCREEN GENERATOR.',
    25: 'Allows the SEISMIC PENETRATOR.',
    26: 'Allows the SHIELD X40 hardpoint.',
    27: 'Allows the SHIELD X50 hardpoint.',
    28: 'Allows the SOLAR MATRIX and PROTECTED SOLAR MATRIX.',
    29: 'Allows the STATIC INDUCER hardpoint.',
    30: 'Allows the STASIS missile.',
    31: 'Allows the TERMINATOR.',
    32: 'Turrets do twice the damage.',
    33: 'Allows the VIRUS missile.',
    34: 'Allows the WARP GENERATOR hardpoint.',
}

# The crime level's tiers and what each can bring (F_c1d342); amounts are random(n) as the game's generator gives.
SECURITY = {
    'level': {'most': 310, 'risesWhen': '(population - 50) / 100 > security centres', 'otherwiseFalls': 1,
              'airFoodWaterShortageAdds': 2, 'securityCentreBuiltSubtracts': 100},
    'quietBelow': 40,
    'daysBetweenIncidents': {'low': 30, 'random': 30},
    'tiers': [
        {'below': 100, 'report': 'LOW MORALE.', 'incidents': [
            {'roll': 'random(2) != 0', 'what': 'strike', 'days': 'random(20) + 10'},
            {'roll': 'random(2) == 0', 'what': 'theft', 'amount': 'random(90) * 100 + 1000'}]},
        {'below': 200, 'report': 'SOCIAL UNREST.', 'incidents': [
            {'roll': 0, 'what': 'theft', 'amount': 'random(400) * 100 + 10000'},
            {'roll': 1, 'what': 'strike', 'days': 'random(70) + 30'},
            {'roll': 2, 'what': 'desertion', 'people': 'random(10) + 5'}]},
        {'below': 300, 'report': 'MAJOR CRIMINAL ACTIVITY.', 'incidents': [
            {'roll': 0, 'what': 'theft', 'amount': 'random(500) * 100 + 50000'},
            {'roll': 1, 'what': 'desertion', 'people': 'random(20) + 10'},
            {'roll': 2, 'what': 'missileTheft'},
            {'roll': 3, 'what': 'shipTheft', 'ships': ['ASSAULT FIGHTER', 'SCOUTSHIP']}]},
        {'below': None, 'report': 'SECURITY ALERT!', 'incidents': [
            {'roll': 0, 'what': 'theft', 'amount': 'random(400) * 1000 + 100000'},
            {'roll': 1, 'what': 'desertion', 'people': 'random(20) + 10'},
            {'roll': 2, 'what': 'shipTheft', 'ships': ['ASSAULT FIGHTER', 'COMBAT EAGLE', 'SCOUTSHIP',
                                                       'TRANSPORTER']},
            {'roll': 3, 'what': 'missileTheft'},
            {'roll': 4, 'what': 'blueprintTheft'}]},
    ],
}


if __name__ == '__main__':
    Exporter().run()
