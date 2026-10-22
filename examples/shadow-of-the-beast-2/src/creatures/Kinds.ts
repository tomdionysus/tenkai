import type { KindClass } from './Kind.ts'
import { Ball } from './crags/Ball.ts'
import { BridgeWalls } from './crags/BridgeWalls.ts'
import { ClimberLeft, ClimberRight } from './crags/Climber.ts'
import { Flame } from './crags/Flame.ts'
import { Flapper, LeftFlapper, WalkingFlapper } from './crags/Flapper.ts'
import { Flyer as CragsFlyer } from './crags/Flyer.ts'
import { Gate } from './crags/Gate.ts'
import { GateSmoke } from './crags/GateSmoke.ts'
import { Giant } from './crags/Giant.ts'
import { Guard } from './crags/Guard.ts'
import { Dragon, HallChain, HallDragon, HallPost } from './crags/Hall.ts'
import { Keeper as GiantKeeper } from './crags/Keeper.ts'
import { Lift } from './crags/Lift.ts'
import { Missile } from './crags/Missile.ts'
import { Pillar } from './crags/Pillar.ts'
import { PillarSmoke } from './crags/PillarSmoke.ts'
import { Plank } from './crags/Plank.ts'
import { Pod } from './crags/Pod.ts'
import { Points as CragsPoints } from './crags/Points.ts'
import { Priest } from './crags/Priest.ts'
import { Prisoner } from './crags/Prisoner.ts'
import { ShotLeft, ShotLeftDown, ShotLeftUp, ShotRight, ShotRightDown, ShotRightUp } from './crags/Shot.ts'
import { LateSwooper, MirroredSwooper, Swooper } from './crags/Swooper.ts'
import { Warder } from './crags/Warder.ts'
import { Wave } from './crags/Wave.ts'
import { Bat } from './karamoon/Bat.ts'
import { Behemoth } from './karamoon/Behemoth.ts'
import { BehemothPuff } from './karamoon/BehemothPuff.ts'
import { Bonus } from './karamoon/Bonus.ts'
import { DartLeft, DartRight } from './karamoon/Dart.ts'
import { Egg } from './karamoon/Egg.ts'
import { FallingSpore } from './karamoon/FallingSpore.ts'
import { Hatchling } from './karamoon/Hatchling.ts'
import { Link } from './karamoon/Link.ts'
import { Lurker } from './karamoon/Lurker.ts'
import { Mount } from './karamoon/Mount.ts'
import { Points } from './karamoon/Points.ts'
import { Pygmy } from './karamoon/Pygmy.ts'
import { PygmySpear } from './karamoon/PygmySpear.ts'
import { Rider } from './karamoon/Rider.ts'
import { RiderSpear } from './karamoon/RiderSpear.ts'
import { Spit } from './karamoon/Spit.ts'
import { Spore } from './karamoon/Spore.ts'
import { Trapdoor } from './karamoon/Trapdoor.ts'
import { Tree } from './karamoon/Tree.ts'
import { TreePygmy } from './karamoon/TreePygmy.ts'
import { TreeSmoke } from './karamoon/TreeSmoke.ts'
import { Warrior } from './karamoon/Warrior.ts'
import { WarriorHalf } from './karamoon/WarriorHalf.ts'
import { Boatman } from './lake/Boatman.ts'
import { Flyer } from './lake/Flyer.ts'
import { Blow } from './plains/Blow.ts'
import { Jumper } from './plains/Jumper.ts'
import { Keeper } from './plains/Keeper.ts'
import { Ogre } from './plains/Ogre.ts'
import { OldMan } from './plains/OldMan.ts'
import { Piece } from './plains/Piece.ts'
import { Puff } from './plains/Puff.ts'
import { Scenery } from './plains/Scenery.ts'
import { Swarmer } from './plains/Swarmer.ts'
import { SwarmLeader } from './plains/SwarmLeader.ts'
import { Thrower } from './plains/Thrower.ts'
import { Watcher } from './plains/Watcher.ts'
import { Zelek } from './plains/Zelek.ts'
import { ZelekPuff } from './plains/ZelekPuff.ts'

/**
 * The creature kinds of each place written again as classes, by the kind's name in data/creatures/<place>.json. A
 * kind not here still runs as the original's script (src/Creatures.ts).
 */
export class Kinds {
  /** Karamoon's */
  static readonly KARAMOON: Record<string, KindClass> = {
    bat: Bat,
    'points-16': Points,
    'points-32': Points,
    'points-37': Points,
    tree: Tree,
    'tree-smoke': TreeSmoke,
    trapdoor: Trapdoor,
    link: Link,
    mount: Mount,
    rider: Rider,
    'rider-spear': RiderSpear,
    egg: Egg,
    bonus: Bonus,
    hatchling: Hatchling,
    lurker: Lurker,
    spore: Spore,
    'falling-spore': FallingSpore,
    behemoth: Behemoth,
    spit: Spit,
    'behemoth-puff': BehemothPuff,
    pygmy: Pygmy,
    'pygmy-spear': PygmySpear,
    'tree-pygmy': TreePygmy,
    warrior: Warrior,
    'dart-right': DartRight,
    'dart-left': DartLeft,
    'warrior-half': WarriorHalf
  }

  /** The plains', their east's and the pit's (one creature table, read two bytes on in the pit, where only Zelek's
   * group is real) */
  static readonly PLAINS: Record<string, KindClass> = {
    ogre: Ogre, blow: Blow, piece: Piece, oldman: OldMan, watcher: Watcher, thrower: Thrower, puff: Puff, jumper: Jumper,
    scenery: Scenery, swarmer: Swarmer, leader: SwarmLeader, keeper: Keeper, zelek: Zelek, 'zelek-puff': ZelekPuff
  }

  /** The crags' and the hall's (one creature table) */
  static readonly CRAGS: Record<string, KindClass> = {
    dragon: Dragon,
    'hall-post': HallPost,
    'hall-chain': HallChain,
    'hall-dragon': HallDragon,
    'climber-left': ClimberLeft,
    'climber-right': ClimberRight,
    'shot-right-up': ShotRightUp,
    'shot-right': ShotRight,
    'shot-right-down': ShotRightDown,
    'shot-left-up': ShotLeftUp,
    'shot-left': ShotLeft,
    'shot-left-down': ShotLeftDown,
    keeper: GiantKeeper,
    giant: Giant,
    ball: Ball,
    wave: Wave,
    'bridge-walls': BridgeWalls,
    pillar: Pillar,
    plank: Plank,
    'pillar-smoke': PillarSmoke,
    gate: Gate,
    guard: Guard,
    flame: Flame,
    'gate-smoke': GateSmoke,
    'flapper-walking': WalkingFlapper,
    flapper: Flapper,
    'flapper-left': LeftFlapper,
    'points-16': CragsPoints,
    'points-80': CragsPoints,
    priest: Priest,
    missile: Missile,
    lift: Lift,
    warder: Warder,
    pod: Pod,
    flyer: CragsFlyer,
    prisoner: Prisoner,
    swooper: Swooper,
    'swooper-late': LateSwooper,
    'swooper-mirrored': MirroredSwooper
  }

  static readonly BY_PLACE: Record<string, Record<string, KindClass>> = {
    karamoon: Kinds.KARAMOON,
    crags: Kinds.CRAGS,
    hall: Kinds.CRAGS,
    lake: { flyer: Flyer, boatman: Boatman },
    plains: Kinds.PLAINS,
    'plains-east': Kinds.PLAINS,
    pit: Kinds.PLAINS
  }

  /** A place's kinds. */
  static of (place: string): Map<string, KindClass> {
    return new Map(Object.entries(Kinds.BY_PLACE[place] ?? {}))
  }
}
