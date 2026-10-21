"""Dune II (Amiga) scenario files, SCEN[AHO]nnn.INI: the PC's INI scenarios tokenised into big-endian words.

Each record starts with a u16 key whose high byte is the section and low byte the key; the file ends with $ffff.

  section 0 BASIC: keys 0-8 = LosePicture, WinPicture, BriefPicture (strings: u16 length, NUL-ended text padded
            to even), TimeOut, MapScale, CursorPos, TacticalPos, LoseFlags, WinFlags (one word each).
  section 1 MAP: 'F' Field and 'B' Bloom (u16 count, then that many words: packed positions y * 64 + x; Field's
            list can end in zeros), 'S' Seed (one word).
  sections 2-7 houses, section = house + 2 (0 Harkonnen, 1 Atreides, 2 Ordos, 3 Fremen, ...): 'Q' Quota,
            'C' Credits, 'B' Brain ('H' human, 'C' computer, as a character code), 'M' MaxUnit; one word each.
            But section 6 is CHOAM and 7 TEAMS in every file seen, so only houses 0-3 can carry settings.
  section 6 CHOAM: key = unit type, value = how many the starport offers ($ffff: -1).
  section 7 TEAMS: key = team number, 5 words: house, AI mode (character: 'N' normal, 'W' ..., see notes),
            movement type (character: 'F' foot, 'W' wheeled, 'T' tracked, ...), minimum, maximum.
  section 8 UNITS: key = unit ID, 6 words: house, unit type, hit points (256 = full), position, facing, action.
  section 9 STRUCTURES: 'G' (a GEN line: 3 words: position, house, structure type, usually concrete) and 'I'
            (an ID line: 5 words: structure ID, house, structure type, hit points, position).
  section 10 REINFORCEMENTS: key = number, 4 words: house, unit type, location (0 north, 1 east, 2 south, 3 west,
            4 air, 5 visible, 6 enemy base, 7 home base), time (high byte: minutes as the PC's; low byte: a flag,
            see notes).

SCENO000.INI on the disk is a leftover text file, not a scenario.
"""
import struct

HOUSES = ['Harkonnen', 'Atreides', 'Ordos', 'Fremen', 'Sardaukar', 'Mercenary']
BASIC = ['LosePicture', 'WinPicture', 'BriefPicture', 'TimeOut', 'MapScale', 'CursorPos', 'TacticalPos', 'LoseFlags', 'WinFlags']
HOUSE_KEYS = {'Q': 'Quota', 'C': 'Credits', 'B': 'Brain', 'M': 'MaxUnit'}
LOCATIONS = ['North', 'East', 'South', 'West', 'Air', 'Visible', 'Enemybase', 'Homebase']
# Names in the PC game's order, to read the files by; the program's own tables are the authority
UNIT_NAMES = ['Carryall', 'Ornithopter', 'Infantry', 'Troopers', 'Soldier', 'Trooper', 'Saboteur', 'Launcher', 'Deviator',
              'Tank', 'Siege Tank', 'Devastator', 'Sonic Tank', 'Trike', 'Raider Trike', 'Quad', 'Harvester', 'MCV',
              'Death Hand', 'Rocket', 'ARRakis', 'Bullet', 'Sonic Blast', 'Saboteur Missile', 'Frigate', 'Sandworm']
STRUCTURE_NAMES = ['Concrete', 'Concrete 2x2', 'Palace', 'Light Factory', 'Heavy Factory', 'Hi-Tech', 'IX', 'WOR',
                   'Construction Yard', 'Windtrap', 'Barracks', 'Starport', 'Refinery', 'Repair', 'Wall', 'Turret',
                   'Rocket Turret', 'Silo', 'Outpost']
ACTIONS = ['Attack', 'Move', 'Retreat', 'Guard', 'Area Guard', 'Harvest', 'Return', 'Stop', 'Ambush', 'Sabotage',
           'Die', 'Hunt', 'Deploy', 'Destruct']


class ScenarioFile:
    """A decoded scenario: .data is a dict ready for JSON."""

    def __init__(self, raw):
        self.raw = raw
        self.records = self._records(raw)
        self.data = self._build()

    def _records(self, b):
        p = 0
        out = []

        def word(at):
            return struct.unpack('>H', b[at:at + 2])[0]

        def words(at, n):
            return list(struct.unpack('>%dH' % n, b[at:at + 2 * n]))

        while True:
            key = word(p)
            p += 2
            if key == 0xffff:
                break
            sec, lo = key >> 8, key & 0xff
            if sec == 0 and lo <= 2:
                n = word(p)
                text = b[p + 2:p + 2 + n].split(b'\0')[0].decode('latin-1')
                p += 2 + n
                out.append((sec, lo, text))
            elif sec == 1 and lo in (ord('F'), ord('B')):
                n = word(p)
                out.append((sec, lo, words(p + 2, n)))
                p += 2 + 2 * n
            elif sec in (7, 8, 10):
                n = {7: 5, 8: 6, 10: 4}[sec]
                out.append((sec, lo, words(p, n)))
                p += 2 * n
            elif sec == 9:
                n = 3 if lo == ord('G') else 5
                out.append((sec, lo, words(p, n)))
                p += 2 * n
            else:
                out.append((sec, lo, word(p)))
                p += 2
        if p != len(b):
            raise ValueError('scenario ends at %d of %d bytes' % (p, len(b)))
        return out

    def _build(self):
        d = {'basic': {}, 'map': {}, 'houses': {}, 'choam': {}, 'teams': [], 'units': [], 'structures': [],
             'concrete': [], 'reinforcements': []}
        signed = lambda v: v - 0x10000 if v & 0x8000 else v
        for sec, lo, v in self.records:
            if sec == 0:
                d['basic'][BASIC[lo] if lo < len(BASIC) else 'key%d' % lo] = v
            elif sec == 1:
                name = {ord('F'): 'field', ord('B'): 'bloom', ord('S'): 'seed'}.get(lo, 'key%02x' % lo)
                if name == 'field':
                    while v and v[-1] == 0:
                        v = v[:-1]
                d['map'][name] = v
            elif 2 <= sec <= 5:
                house = HOUSES[sec - 2]
                key = HOUSE_KEYS.get(chr(lo), 'key%02x' % lo)
                d['houses'].setdefault(house, {'house': sec - 2})[key] = chr(v) if key == 'Brain' else v
            elif sec == 6:
                d['choam'][str(lo)] = {'unitType': lo, 'unit': UNIT_NAMES[lo] if lo < len(UNIT_NAMES) else None, 'count': signed(v)}
            elif sec == 7:
                house, mode, move, lo_n, hi_n = v
                d['teams'].append({'team': lo, 'house': house, 'houseName': HOUSES[house] if house < 6 else None,
                                   'ai': chr(mode), 'movement': chr(move), 'min': lo_n, 'max': hi_n})
            elif sec == 8:
                house, kind, hp, pos, facing, action = v
                d['units'].append({'id': lo, 'house': house, 'houseName': HOUSES[house] if house < 6 else None,
                                   'type': kind, 'typeName': UNIT_NAMES[kind] if kind < len(UNIT_NAMES) else None,
                                   'hitpoints': hp, 'position': pos, 'x': pos & 63, 'y': pos >> 6, 'facing': facing,
                                   'action': action, 'actionName': ACTIONS[action] if action < len(ACTIONS) else None})
            elif sec == 9 and lo == ord('G'):
                pos, house, kind = v
                d['concrete'].append({'position': pos, 'x': pos & 63, 'y': pos >> 6, 'house': house,
                                      'houseName': HOUSES[house] if house < 6 else None, 'type': kind,
                                      'typeName': STRUCTURE_NAMES[kind] if kind < len(STRUCTURE_NAMES) else None})
            elif sec == 9:
                sid, house, kind, hp, pos = v
                d['structures'].append({'id': sid, 'house': house, 'houseName': HOUSES[house] if house < 6 else None,
                                        'type': kind, 'typeName': STRUCTURE_NAMES[kind] if kind < len(STRUCTURE_NAMES) else None,
                                        'hitpoints': hp, 'position': pos, 'x': pos & 63, 'y': pos >> 6})
            elif sec == 10:
                house, kind, where, time = v
                d['reinforcements'].append({'number': lo, 'house': house, 'houseName': HOUSES[house] if house < 6 else None,
                                            'type': kind, 'typeName': UNIT_NAMES[kind] if kind < len(UNIT_NAMES) else None,
                                            'location': where, 'locationName': LOCATIONS[where] if where < len(LOCATIONS) else None,
                                            'time': time >> 8, 'flag': time & 0xff})
            else:
                d.setdefault('unknown', []).append({'section': sec, 'key': lo, 'value': v})
        return d
