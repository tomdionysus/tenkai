"""Exports the program's data tables to remake/data as JSON: units, structures, houses, actions, landscape.

    export_tables.py

Reads build/exe/hunks.bin (the unpacked program, from $1088). Each table's address, stride and layout is in
notes/program.md; each JSON file carries a `fields` note saying where each field comes from. Field names follow
the PC version's (OpenDUNE) where the values match it; unknown ones are named by their word offset.
"""
import json, os, struct

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
BASE = 0x1088


class Image:
    def __init__(self, path):
        self.data = open(path, 'rb').read()

    def words(self, addr, n):
        return list(struct.unpack('>%dH' % n, self.data[addr - BASE:addr - BASE + 2 * n]))

    def string(self, addr):
        if not addr or not (BASE <= addr < BASE + len(self.data)):
            return None
        o = addr - BASE
        return self.data[o:self.data.index(b'\0', o)].decode('latin-1')


def signed(v):
    return v - 0x10000 if v & 0x8000 else v


class Tables:
    UNITS, UNIT_STRIDE, UNIT_COUNT = 0x3ee00, 92, 27
    STRUCTURES, STRUCTURE_STRIDE, STRUCTURE_COUNT = 0x3e082, 98, 19
    HOUSES, HOUSE_STRIDE, HOUSE_COUNT = 0x3f866, 30, 6
    ACTIONS, ACTION_STRIDE, ACTION_COUNT = 0x4089a, 12, 14
    LANDSCAPE, LANDSCAPE_STRIDE, LANDSCAPE_COUNT = 0x3fef0, 28, 15
    MOVEMENT_NAMES = 0x40094

    LAYOUTS = {0: [1, 1], 1: [2, 1], 2: [1, 2], 3: [2, 2], 4: [2, 3], 5: [3, 2], 6: [3, 3]}

    def __init__(self, image):
        self.im = image

    def ptr(self, w, i):
        return (w[i] << 16) | w[i + 1]

    def object_info(self, w):
        """The 26 words both units and structures start with."""
        return {
            'name': self.im.string(self.ptr(w, 1)),
            'stringIdAbbrev': w[0],
            'stringIdFull': w[3],
            'wsa': self.im.string(self.ptr(w, 4)),
            'objectFlags': w[6],
            'spawnChance': w[7],
            'hitpoints': w[8],
            'fogUncoverRadius': w[9],
            'spriteId': w[10],
            'buildCredits': w[11],
            'buildTime': w[12],
            'availableCampaign': w[13],
            'structuresRequired': self.ptr(w, 14),
            'sortPriority': w[16] >> 8,
            'upgradeLevelRequired': w[16] & 0xff,
            'actionsPlayer': w[17:21],
            'available': w[21],
            'hintStringId': w[22],
            'priorityBuild': w[23],
            'priorityTarget': w[24],
            'availableHouse': w[25] >> 8,
        }

    def units(self):
        movement = [self.im.string(self.ptr(self.im.words(self.MOVEMENT_NAMES + 4 * k, 2), 0)) for k in range(6)]
        out = {}
        for t in range(self.UNIT_COUNT):
            w = self.im.words(self.UNITS + t * self.UNIT_STRIDE, self.UNIT_STRIDE // 2)
            u = self.object_info(w)
            u.update({
                'indexStart': w[26], 'indexEnd': w[27], 'unitFlags': w[28], 'dimension': w[29], 'word30': w[30],
                'movementType': w[31], 'movementName': movement[w[31]] if w[31] < 6 else None,
                'animationSpeed': w[32], 'movingSpeedFactor': w[33], 'turningSpeed': w[34],
                'groundSpriteId': signed(w[35]), 'turretSpriteId': signed(w[36]), 'actionAI': w[37], 'displayMode': w[38],
                'destroyedSpriteId': w[39], 'fireDelay': w[40], 'fireDistance': w[41], 'damage': w[42],
                'explosionType': signed(w[43]), 'bulletType': signed(w[44]), 'bulletSound': signed(w[45]),
            })
            out[t] = u
        return out

    def structures(self):
        out = {}
        for t in range(self.STRUCTURE_COUNT):
            w = self.im.words(self.STRUCTURES + t * self.STRUCTURE_STRIDE, self.STRUCTURE_STRIDE // 2)
            s = self.object_info(w)
            s.update({
                'enterFilter': self.ptr(w, 26), 'creditsStorage': w[28], 'powerUsage': signed(w[29]),
                'layout': w[30], 'size': self.LAYOUTS.get(w[30]), 'iconGroup': w[31],
                'animationPointers': [self.ptr(w, 32 + 2 * k) for k in range(3)],
                'animations': [self.animation(self.ptr(w, 32 + 2 * k)) for k in range(3)],
                'buildableUnits': [signed(v) for v in w[38:46]],
                'upgradeCampaign': w[46:49],
            })
            out[t] = s
        return out

    def animation(self, at):
        """A structure animation's commands at a program address: a word each, the command in the top 4 bits and its
        parameter (signed 12 bits) below, to and including the first stop (0), abort (1) or rewind (4); None for 0."""
        if not at:
            return None
        out = []
        for k in range(32):
            v = self.im.words(at + 2 * k, 1)[0]
            command, parameter = v >> 12, v & 0xfff
            if parameter & 0x800:
                parameter -= 0x1000
            out.append([command, parameter])
            if command in (0, 1, 4):
                break
        return out

    def houses(self):
        out = {}
        for h in range(self.HOUSE_COUNT):
            w = self.im.words(self.HOUSES + h * self.HOUSE_STRIDE, self.HOUSE_STRIDE // 2)
            out[h] = {
                'name': self.im.string(self.ptr(w, 0)), 'toughness': w[2], 'degradingChance': w[3],
                'degradingAmount': w[4], 'minSpeechQuality': w[5], 'specialCountDown': w[6],
                'starportDeliveryTime': w[7], 'prefixChar': chr(w[8]), 'specialWeapon': w[9],
                'musicWin': w[10], 'musicLose': w[11], 'musicBriefing': signed(w[12]),
                'voiceFilename': self.im.string(self.ptr(w, 13)),
            }
        return out

    def actions(self):
        out = {}
        for a in range(self.ACTION_COUNT):
            w = self.im.words(self.ACTIONS + a * self.ACTION_STRIDE, self.ACTION_STRIDE // 2)
            out[a] = {'name': self.im.string(self.ptr(w, 1)), 'stringId': w[0], 'switchType': w[3],
                      'selectionType': w[4], 'soundId': w[5]}
        return out

    def landscape(self):
        out = {}
        for k in range(self.LANDSCAPE_COUNT):
            a = self.LANDSCAPE + k * self.LANDSCAPE_STRIDE
            w = self.im.words(a, 14)
            speeds = list(self.im.data[a + 4 - BASE:a + 10 - BASE])
            out[k] = {
                'stringId': w[0], 'word1': w[1], 'movementSpeed': speeds,
                'letUnitWobble': w[5], 'isValidForStructure': w[6], 'isSand': w[7], 'isValidForStructure2': w[8],
                'canBecomeSpice': w[9], 'craterType': w[10], 'radarColour': w[11], 'spriteId': w[12], 'word13': w[13],
            }
        # The program's start (F_d51a, $d55a-$d572) gives spice and thick spice their own radar colours and sprite,
        # over the table's sand values (as the PC's, OpenDUNE's "changed on startup")
        out[8].update({'radarColour': 0x0d, 'spriteId': 0x35})
        out[9].update({'radarColour': 0x12, 'spriteId': 0x35})
        return out


NOTES = {
    'units': 'Unit info table at $3ee00 (27 entries of 92 bytes), keyed by unit type. Words 0-25 are the object info '
             'shared with structures: stringIdAbbrev, name (pointer), stringIdFull, wsa (pointer), objectFlags (raw '
             'bit field, not yet decoded), spawnChance, hitpoints, fogUncoverRadius, spriteId, buildCredits, buildTime, '
             'availableCampaign, structuresRequired (32-bit mask of structure types), sortPriority/upgradeLevelRequired '
             '(bytes), actionsPlayer[4] (action numbers), available, hintStringId, priorityBuild, priorityTarget, '
             'availableHouse (bit mask of houses, high byte). Words 26-45: indexStart, indexEnd (unit pool range), '
             'unitFlags (raw), dimension, word30 (unknown: 0 infantry, 1 light vehicles, 2 tanks, 3 rocket and sonic '
             'tanks, 4-5 aircraft, 6 projectiles, 7 harvester, MCV, worm), movementType (index into the movement names '
             'at $40094: Foot, Tracked, Harvester, Wheeled, Winged, Slither), animationSpeed, movingSpeedFactor, '
             'turningSpeed, groundSpriteId, turretSpriteId, actionAI, displayMode, destroyedSpriteId, fireDelay, '
             'fireDistance, damage, explosionType, bulletType (a unit type), bulletSound. Values checked against the '
             'PC version where they match (Tank: 200 hp, 300 credits, fire delay 80, range 4, damage 25).',
    'structures': 'Structure info table at $3e082 (19 entries of 98 bytes), keyed by structure type. Words 0-25 as '
                  'for units; then enterFilter (32-bit mask of unit types), creditsStorage, powerUsage (signed: '
                  'negative produces), layout (size class: 0 1x1, 1 2x1, 2 1x2, 3 2x2, 4 2x3, 5 3x2, 6 3x3; `size` is '
                  '[w, h]), iconGroup (ICON.MAP group of its tiles), animationPointers (3 pointers to animation '
                  'scripts in the program, for the idle, busy and ready states) and animations (those scripts: '
                  '[command, parameter] words, OpenDUNE\'s AnimationCommand numbers: 0 stop, 1 abort, 2 overlay tile, 3 '
                  'pause, 4 rewind, 5 voice, 6 ground tile (a tile set of the icon group), 7 forward, 8 icon group), '
                  'buildableUnits[8] (unit types, -1 none), upgradeCampaign[3].',
    'houses': 'House table at $3f866 (6 entries of 30 bytes): Harkonnen 0, Atreides 1, Ordos 2, Fremen 3, '
              'Sardaukar 4, Mercenary 5. Fields as the PC version\'s house info.',
    'actions': 'Action table at $4089a (14 entries of 12 bytes): stringId, name, switchType, selectionType, soundId. '
               'Action numbers are the index: Attack 0, Move 1, Retreat 2, Guard 3, Area Guard 4, Harvest 5, '
               'Return 6, Stop 7, Ambush 8, Sabotage 9, Die 10, Hunt 11, Deploy 12, Destruct 13.',
    'landscape': 'Landscape table at $3fef0 (15 entries of 28 bytes), keyed by landscape type: 0 sand, 1 partial '
                 'rock, 2 dunes, 3 partial dunes, 4 rock, 5 mostly rock, 6 mountain, 7 partial mountain, 8 spice, '
                 '9 thick spice, 10 concrete, 11 wall, 12 structure, 13 destroyed wall, 14 bloom (the PC\'s order; '
                 '10 and 11 have the Concrete and Wall string ids). movementSpeed: a byte per movement type. word1 '
                 'and word13 unknown; the rest named as the PC\'s landscape info.',
}


def main():
    t = Tables(Image(os.path.join(ROOT, 'build', 'exe', 'hunks.bin')))
    out = os.path.join(ROOT, 'remake', 'data')
    for name in ('units', 'structures', 'houses', 'actions', 'landscape'):
        table = getattr(t, name)()
        json.dump({'fields': NOTES[name], 'types': table}, open(os.path.join(out, name + '.json'), 'w'), indent=1)
        print(name, len(table))


if __name__ == '__main__':
    main()
