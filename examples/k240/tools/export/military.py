"""Ships, fleets, missiles, satellites, intelligence and the aliens, exported by name from the original's program image
and the six race files on disk 2:

  remake/data/military.json   the ship types, the hardpoint equipment and what each does when fired, the missiles and
                              their warheads' effects, the combat, fleet, missile-flight and defence constants, the
                              intelligence reports, the satellites, the ship orders, the sectors of space
  remake/data/aliens.json     per race (by its name): its parameters, its building types, its building plans, its
                              ship types and how often it builds each, its missile weights and yield classes, its
                              salvo tables and its special rules

Tables are read from build/image/slow.bin (tools/image.py) and build/disks/2/aliens/a<n>data4.bin (the race files,
loaded whole by the game at $C28CB4); numbers that are immediates in the code are read from their instructions, each
checked against the opcode it must sit in, so a different image fails loudly. Where everything is and how it is used:
notes/military.md and notes/aliens.md. Provenance (addresses) stays here and in notes/, never in remake/.

    ../amiga-tools/.venv/bin/python -I tools/export/military.py      (after tools/image.py)
"""
import json
import os
import struct

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '../..')
SLOW_BASE = 0xC089A8
RACE_BASE = 0xC28CB4
OUT = os.path.join(ROOT, 'remake/data')

ORES = ['SELENIUM', 'ASTEROS', 'BARIUM', 'CRYSTALITE', 'QUAZINC', 'BYTANIUM', 'KORELLIUM', 'DRAGONIUM', 'TRAXIUM',
        'NEXOS']
SHIP_CODES = {1: 'ORBITAL SHUTTLE', 2: 'ASSAULT FIGHTER', 3: 'COMBAT EAGLE', 4: 'SCOUTSHIP', 0x35: 'DESTRUCTOR',
              0x36: 'TERMINATOR', 0x37: 'TRANSPORTER', 0x38: 'FLEET BATTLESHIP', 0x39: 'ORBITAL SPACE DOCK'}
YIELD_CLASSES = ['low', 'medium', 'high', 'other']
INTEL_CLASSES = ['general', 'defence', 'offence', 'power']


class Image:
    """The program's code and data hunks as tools/image.py relocated them."""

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

    def moveq(self, addr, register=None):
        """The byte of a moveq #n,dN at addr (checked to be a moveq)."""
        word = self.u16(addr)
        if word & 0xF100 != 0x7000:
            raise ValueError('instruction at %x is %04x, not a moveq' % (addr, word))
        if register is not None and (word >> 9) & 7 != register:
            raise ValueError('moveq at %x loads d%d, expected d%d' % (addr, (word >> 9) & 7, register))
        return struct.unpack('>b', bytes([word & 0xFF]))[0]

    def cmpi_b(self, addr):
        """The byte of a cmpi.b #n,dN at addr."""
        word = self.u16(addr)
        if word & 0xFFF8 != 0x0C00:
            raise ValueError('instruction at %x is %04x, not a cmpi.b to a data register' % (addr, word))
        return self.u16(addr + 2) & 0xFF


class Texts:
    """The English texts by number (english.mgl, unpacked by tools/mgl.py)."""

    def __init__(self):
        data = open(os.path.join(ROOT, 'build/mgl/2/english.mgl'), 'rb').read()
        count = struct.unpack('>H', data[:2])[0] // 2
        self.texts = {}
        for i in range(count):
            at = struct.unpack('>H', data[2 * i:2 * i + 2])[0]
            end = data.index(b'\0', at)
            self.texts[i + 1] = data[at:end].replace(b'\xff', b'\n').decode('latin-1')

    def name(self, number):
        return self.texts.get(number, '').replace('\n', ' ').strip()


class RaceFile:
    """One race's rules file (aliens/a<n>data4.bin), as loaded at RACE_BASE."""

    def __init__(self, number):
        self.number = number
        self.data = open(os.path.join(ROOT, 'build/disks/2/aliens/a%ddata4.bin' % number), 'rb').read()

    def u8(self, o):
        return self.data[o]

    def u16(self, o):
        return struct.unpack('>H', self.data[o:o + 2])[0]

    def s16(self, o):
        return struct.unpack('>h', self.data[o:o + 2])[0]

    def at(self, addr):
        """The file offset of a game address inside the loaded file."""
        return addr - RACE_BASE


class Military:
    def __init__(self):
        self.image = Image()
        self.texts = Texts()

    # -- ships and equipment --------------------------------------------------------------------------------------

    def ship_record(self, raw):
        return {'armour': raw[0], 'speed': raw[1] + 1, 'hardpoints': raw[2], 'buildDays': raw[3],
                'ores': [{'ore': ORES[raw[4]], 'amount': raw[5]}, {'ore': ORES[raw[6]], 'amount': raw[7]}],
                'code': raw[8]}

    def player_ships(self):
        """Ship types 0-8 at $C26EFC (24 bytes each)."""
        ships = {}
        for i in range(9):
            raw = self.image.read(0xC26EFC + 24 * i, 24)
            name = self.texts.name(struct.unpack('>H', raw[10:12])[0])
            cost = struct.unpack('>H', raw[12:14])[0]
            ship = self.ship_record(raw)
            ship.update({'index': i, 'name': name, 'cost': 200000 if cost == 0xFFFF else cost,
                         'length': struct.unpack('>H', raw[14:16])[0],
                         'builtAt': 'CONSTRUCTION YARD' if i < 4 else 'ORBITAL SPACE DOCK'})
            if i >= 4:
                ship['dockAnimationPeriod'] = struct.unpack('>H', raw[16:18])[0]
                ship['dockCell'] = [raw[18], raw[19]]
            if SHIP_CODES.get(ship['code']) != name:
                raise ValueError('ship %d: code %x is not %s' % (i, ship['code'], name))
            ships[name] = ship
        return ships

    def equipment(self):
        """The 16 hardpoint items: prices at $C261CA, armour bonus at $C2715C, names texts 135-150."""
        im = self.image
        damage = {'LASER': im.moveq(0xC19454, 7), 'PHOTON CANNON': im.moveq(0xC19458, 7),
                  'PLASMA CANNON': im.moveq(0xC1945C, 7)}
        effects = {
            'ION CANNON': {'kind': 'surface', 'chancePercent': 50, 'hits': 1, 'damage': 5},
            'DISRUPTOR': {'kind': 'surface', 'chancePercent': 20, 'hits': 4, 'damage': 5, 'pattern': '2x2'},
            'NAPALM ORB': {'kind': 'surface', 'chancePercent': 20, 'hits': 1, 'napalm': True},
            'CHAOS BOMB': {'kind': 'surface', 'chancePercent': 20, 'hits': 4, 'napalm': True, 'pattern': '2x2'},
            'VORTEX MINE': {'kind': 'surface', 'chancePercent': 20, 'alienChancePercent': 10, 'vortex': True},
            'LASER': {'kind': 'ship', 'chancePercent': 30, 'damage': damage['LASER']},
            'PHOTON CANNON': {'kind': 'ship', 'chancePercent': 30, 'damage': damage['PHOTON CANNON']},
            'PLASMA CANNON': {'kind': 'ship', 'chancePercent': 30, 'damage': damage['PLASMA CANNON']},
            'STATIC INDUCER': {'kind': 'ship', 'chancePercent': 10, 'disables': True, 'disabledPasses': 100},
            'WARP GENERATOR': {'kind': 'self', 'shieldOnCycles': 3, 'shieldOffCycles': 2, 'hitWhileOn': 1},
            'DEFLECTOR': {'kind': 'self', 'halvesHits': True},
        }
        items = {}
        for i in range(16):
            name = self.texts.name(135 + i)
            item = {'index': i, 'cost': self.image.u16(0xC261CA + 2 * i),
                    'armourBonus': self.image.u16(0xC2715C + 2 * i)}
            if name in effects:
                item['whenFired'] = effects[name]
            items[name] = item
        return items

    # -- missiles ------------------------------------------------------------------------------------------------

    def missiles(self):
        """$C26016: 11 records of 8 bytes (name text, description text, cost, ore, amount); blueprints at $C2606E."""
        effects = [
            {'cells': 4, 'pattern': '2x2', 'damage': 10},
            {'cells': 25, 'pattern': '5x5 spiral', 'damage': 10},
            {'cells': 25, 'pattern': '5x5 spiral', 'napalm': True},
            {'cells': 9, 'pattern': '3x3', 'napalm': True, 'spreadingFires': True},
            {'everyBuilding': 7, 'shipsDestroyedPercent': 25, 'fallout': 7},
            {'centreExplosion': True, 'randomCells': 25, 'damage': 10},
            {'cells': 9, 'pattern': '3x3', 'damage': 120, 'virus': True},
            {'destroysAsteroid': True},
            {'stasis': True, 'releaseChancePercent': 30, 'releaseEveryDays': 32},
            {'vortex': True},
            {'neutralisesVirus': True, 'fallout': -1},
        ]
        blueprint_names = {0: None, 4: 'ANTI-VIRUS MISSILE', 14: 'MEGA MISSILE', 17: 'NUCLEAR MISSILE',
                           30: 'STASIS MISSILE', 33: 'VIRUS MISSILE'}
        out = {}
        for i in range(11):
            a = 0xC26016 + 8 * i
            name = self.texts.name(self.image.u16(a)).rstrip('.')
            blueprint = self.image.u8(0xC2606E + i)
            out[name] = {'warhead': i, 'cost': self.image.u16(a + 4), 'ore': ORES[self.image.u8(a + 6)],
                         'oreAmount': self.image.u8(a + 7), 'blueprint': blueprint_names[blueprint],
                         'effect': effects[i]}
        return out

    # -- the rest ------------------------------------------------------------------------------------------------

    def sectors(self):
        return [[self.image.u16(0xC27C1A + 4 * i), self.image.u16(0xC27C1A + 4 * i + 2)] for i in range(40)]

    def report_prices(self):
        names = ['POPULATION', 'MISSILE INVENTORY', 'NUMBER OF ENEMY ASTEROIDS', 'OUR ASTEROIDS KNOWN TO ENEMY',
                 'BUILDING INVENTORY', 'MAKEUP OF DEPLOYED FLEET', 'DESTINATION OF DEPLOYED FLEET',
                 'DESTINATION OF MISSILE STRIKE']
        return {n: self.image.u16(0xC23BFC + 2 * i) for i, n in enumerate(names)}

    def transfer_steps(self):
        return {ORES[i]: self.image.u16(0xC260E4 + 2 * i) for i in range(10)}

    def orders(self):
        """The ship orders (texts 174-183) and the scripts each combination runs ($C27274 / $C27592)."""
        names = {i: self.texts.name(173 + i) for i in range(1, 11)}
        combos = []
        for i in range(16):
            script = self.image.u32(0xC27274 + 4 * i)
            triple = self.image.read(0xC27592 + 4 * i, 4)
            verbs = []
            b = self.image.read(script, 32)
            for v in b:
                if v == 0xFF:
                    break
                verbs.append(v)
            combos.append({'orders': [names.get(x, 'SCOUT AFTER EXPLORE') if x else None for x in triple[:3]
                                      if x],
                           'verbs': verbs})
        return {'names': [names[i] for i in range(1, 11)], 'combinations': combos}

    def build(self):
        im = self.image
        return {
            'clock': {'framesPerDay': 100, 'fleetUpdatesPerDay': 2,
                      'objectPassesPerSecondOnScreen': 25, 'otherAsteroidsPerPass': 6},
            'ships': self.player_ships(),
            'equipment': self.equipment(),
            'combat': {
                'fireCycle': {'start': 16, 'firesAt': 0, 'resetAt': -7, 'passesPerCycle': 23},
                'target': 'walk the enemy list (seedByte >> 4) nodes, wrapping; then seedByte += 7',
                'deflectorDivides': 2, 'warpShieldHit': 1,
                'staticInducerDisabledPasses': 100,
                'surfaceHitsBeforeBlast': {'player': 20, 'aliens': 15}, 'surfaceBlastDamage': 120,
            },
            'fleets': {
                'max': 8, 'maxShips': 65, 'defaultRetreatPercent': 100, 'arriveWithin': 8, 'interceptWithin': 8,
                'guardRange': 40,
                'stepsPerDay': {'deploy': 2, 'attack': 1, 'intercept': 1, 'alienGoHome': 2, 'alienAttack': 1,
                                'alienAttackRaces3and4': 2},
            },
            'missiles': self.missiles(),
            'missileRules': {
                'limitEach': 10, 'limitWithBlueprint': 20, 'buildEveryDays': 8, 'buildChanceWithoutPower': 40,
                'launchChancePerSiloPerDay': 70,
                'accuracy': {'minDistance': im.immediate(0xC17330, 0x0C40), 'maxDistance': 225,
                             'formula': '(225 - clamp(distance, 25, 225)) >> 1'},
                'antiMissile': {'playerMissileBase': 20, 'playerMissilePerPod': 4, 'alienMissileBase': 20,
                                'alienMissilePerPod': 2, 'cap': 70, 'podsStopAtShortfall': 5},
                'warheadAltitude': 200, 'fallPerPass': 8, 'shotDownAltitude': 50, 'arriveWithin': 8,
                'napalmDamage': 5, 'napalmDamageRace6': 8, 'fireDamagePerLoop': 1, 'fireDamagePerLoopRace6': 2,
                'hellfireSpreadChance': [4, 20],
                'vortex': {'splitAt': 99, 'damageFrom': 51, 'dieFrom': 48, 'damage': 2, 'damageRace5': 5},
                'virusSpreadEveryDays': 6, 'virusDamage': 120, 'neutralisedRevertChance': [1, 8],
                'cometKilledBy': ['NUCLEAR', 'MEGA'], 'cometWithin': 4,
            },
            'turrets': {
                'LASER TURRET': {'damage': im.moveq(0xC1DC8A, 7)}, 'PLASMA TURRET': {'damage': im.moveq(0xC1DC8E, 7)},
                'PHOTON TURRET': {'damage': im.moveq(0xC1DC92, 7)},
                'alsoLaser': ['PROTECTED SOLAR MATRIX', 'PROTECTED RESIBLOCK', 'PROTECTED STORAGE TOWER',
                              'PROTECTED ENV/CTRL'],
                'reloadDays': 5, 'optimiserMultiplies': 2, 'stopAtShortfall': 13,
            },
            'repair': {'everyDays': 8, 'healthPerTime': 1, 'buildingArmourBonus': 10, 'stopAtShortfall': 19},
            'construction': {'yardStopAtShortfall': 11, 'chanceWithoutPower': 40, 'batch': 3,
                             'batchWithDroids': 6},
            'transporter': {'cargo': 2000, 'max': 10, 'storePerFacility': 300, 'transferSteps': self.transfer_steps()},
            'satellites': {'cost': im.immediate(0xC1CA4A, 0x243C, 4), 'ore': 'BARIUM', 'oreAmount': 2,
                           'buildEveryDays': 16},
            'intelligence': {'prices': self.report_prices(), 'accurateChancePercent': 80},
            'orders': self.orders(),
            'colony': {'cost': im.immediate(0xC16294, 0x04B9, 4), 'sleepDays': 500},
            'sectors': self.sectors(),
            'bounty': {'enemyColony': 100000, 'alienShipCode66': 5000, 'alienShipCode67': 10000},
        }


class Aliens:
    def __init__(self, military):
        self.image = military.image
        self.texts = military.texts

    def race_names(self):
        """$C23B4E: four texts per race (name, home, description, difficulty)."""
        out = []
        for r in range(6):
            a = 0xC23B4E + 8 * r
            out.append([self.texts.name(self.image.u16(a + 2 * k)) for k in range(4)])
        return out

    def salvo(self, addr):
        """11 (count, chance) byte pairs, one per missile; count 1 = exactly one, n > 1 = 1..n."""
        names = [self.texts.name(self.image.u16(0xC26016 + 8 * i)).rstrip('.') for i in range(11)]
        out = {}
        for i in range(11):
            count, chance = self.image.u8(addr + 2 * i), self.image.u8(addr + 2 * i + 1)
            if count:
                out[names[i]] = {'count': count, 'chancePercent': chance or 100}
        return out

    def race(self, number, names):
        f = RaceFile(number)
        missile_names = [self.texts.name(self.image.u16(0xC26016 + 8 * i)).rstrip('.') for i in range(11)]
        buildings = {}
        for i in range(40):
            o = 0x22 + 10 * i
            text = f.u16(o)
            if not text and not f.u8(o + 4):
                continue
            name = self.texts.name(text) if text else None
            key = '%d %s' % (80 + i, name) if name else str(80 + i)
            buildings[key] = {'type': 80 + i, 'name': name, 'size': '2x2' if f.u8(o + 4) == 4 else '1x1',
                              'maxCount': f.u8(o + 5) & 0x7F, 'hardCap': bool(f.u8(o + 5) & 0x80),
                              'health': f.u8(o + 6), 'buildFlags': f.u8(o + 7), 'byte8': f.u8(o + 8),
                              'intelClass': INTEL_CLASSES[f.u8(o + 9)] if f.u8(o + 9) < 4 else f.u8(o + 9)}
        plans = [[f.u16(0x1B2 + 8 * p + 2 * k) for k in range(4)] for p in range(8)]
        missile_weights = {}
        for i in range(11):
            w = f.s16(0x1F2 + 2 * i)
            if w >= 0:
                missile_weights[missile_names[i]] = w
        classes = {}
        for i in range(11):
            c = struct.unpack('>b', bytes([f.u8(0x208 + i)]))[0]
            classes[missile_names[i]] = YIELD_CLASSES[c] if c >= 0 else None
        ships = {}
        for k in range(8):
            raw = f.data[0x234 + 24 * k:0x234 + 24 * k + 24]
            weight, days = f.s16(0x214 + 4 * k), f.s16(0x214 + 4 * k + 2)
            code = raw[8]
            ships['%d' % code] = {
                'code': code, 'armour': raw[0], 'speed': raw[1] + 1, 'hardpoints': raw[2],
                'weapons': [w for w in raw[10:16] if w != 0xFF],
                'buildWeightPercent': weight if weight >= 0 else None, 'buildDays': days if days >= 0 else None}
        params = {
            'decisionEveryDays': f.u16(6),
            'fleetTimerStart': f.u16(0x0A), 'colonyShipTimerStart': f.u16(0x0C), 'missileTimerStart': f.u16(0x0E),
            'overBuildChancePercent': f.u16(0x10),
            'timerA': f.u16(0x12), 'timerB': f.u16(0x14),
            'laserDamage': f.u16(0x16), 'plasmaDamage': f.u16(0x18), 'photonDamage': f.u16(0x1A),
            'missileAlarmRange': f.u16(0x1C), 'fleetAlarmRange': f.u16(0x1E),
            'turretReloadDays': f.u8(0x20), 'startFlags': f.u8(0x21),
        }
        if f.u16(4) != number:
            raise ValueError('race file %d says race %d' % (number, f.u16(4)))
        return {'number': number, 'name': names[0], 'home': names[1], 'description': names[2],
                'difficulty': names[3].strip('[] ').replace('DIFFICULTY: ', ''),
                'hint': self.texts.name(540 + number),
                'parameters': params, 'buildings': buildings, 'buildPlans': plans,
                'missileWeightsPercent': missile_weights, 'missileYieldClasses': classes, 'ships': ships}

    def build(self):
        names = self.race_names()
        races = {}
        for n in range(1, 7):
            r = self.race(n, names[n - 1])
            races[r['name']] = r
        salvos = {'ORE-EATERS NEAR': self.salvo(0xC28BD8), 'ORE-EATERS STOCKED': self.salvo(0xC28BEE),
                  'ORE-EATERS TIMER': self.salvo(0xC28C04),
                  'AX-ZILANTH DAMAGE 220': self.salvo(0xC28C1A), 'AX-ZILANTH DAMAGE 150': self.salvo(0xC28C30),
                  'AX-ZILANTH DAMAGE 50': self.salvo(0xC28C46),
                  'RIGELLIAN TIMER': self.salvo(0xC28C5C), 'RIGELLIAN RANDOM': self.salvo(0xC28C72),
                  'RIGELLIAN ALARM': self.salvo(0xC28C88), 'SWIXARAN SPOTTED': self.salvo(0xC28C9E)}
        return {'races': races, 'salvos': salvos,
                'order': [n[0] for n in names]}


def main():
    military = Military()
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, 'military.json'), 'w') as f:
        json.dump(military.build(), f, indent=1, ensure_ascii=False)
        f.write('\n')
    with open(os.path.join(OUT, 'aliens.json'), 'w') as f:
        json.dump(Aliens(military).build(), f, indent=1, ensure_ascii=False)
        f.write('\n')
    print('wrote military.json and aliens.json')


if __name__ == '__main__':
    main()
