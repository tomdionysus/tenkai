// What the server and the page both see: the exported tables in data/ (each file's interface), the orders the page
// sends (a union on `type`, so a switch on it narrows each and an unhandled one fails to compile), the messages and
// events the server raises, and the view each player is sent (WorldView). Free of Tenkai and the browser.

// ---------------------------------------------------------------------------------------------------------------
// The tables: rules.json

/** An ore: its place in the lists, its market price's range and step, how much moves at a time, what mines it. */
export interface OreRule {
  index: number
  startPrice: number
  priceBase: number
  priceStep: number
  priceRange: number
  transferStep: number
  minedBy: string
}

/** A building kind of the player's: what it costs, holds, makes and needs. */
export interface BuildingRule {
  id: number
  description: string
  cost: number
  armour: number
  buildDays: number
  buildStages: number
  cells: number
  powerUse: number
  powerOrder: number
  inBuildMenu: boolean
  houses?: number
  storesPower?: number
  storesOre?: number
  shootsMissiles?: boolean
  needsBlueprint?: string
  makesPower?: number
  lowersRadiation?: number
  mines?: string
  workers?: number
  gravityField?: boolean
  repairs?: boolean
  turretDamage?: number
  makesAir?: number
  storesAir?: number
  storesFood?: number
  storesWater?: number
  buildsShips?: boolean
  curesVirus?: boolean
  makesFood?: number
  makesWater?: number
  policing?: boolean
}

/** What a colony makes and stores of one need (air, food or water), and what a shortage kills. */
export interface NeedRule<Kills> {
  made: Record<string, number>
  store: Record<string, number>
  shortageKills: Kills
}

/** A shortage's deaths: the people divided, plus some. */
export interface ShortageKills {
  divisor: number
  plus: number
}

/** A security incident of a crime tier. */
export interface IncidentRule {
  roll: number | string
  what: string
  days?: string
  amount?: string
  people?: string
  ships?: string[]
}

/** A missile as rules.json gives it. */
export interface MissileRule {
  description: string
  cost: number
  ore: string
  oreAmount: number
}

/** A ship as rules.json gives it. */
export interface ShipRule {
  index: number
  code: number
  armour: number
  speed: number
  hardpoints: number
  buildDays: number
  cost: number
  length: number
  travelClass: number
  oreA: string
  oreAAmount: number
  oreB: string
  oreBAmount: number
}

/** A ship's weapon or shield as rules.json gives it. */
export interface WeaponRule {
  index: number
  cost: number
  armourBonus: number
}

/** A Sci-Tek blueprint. */
export interface BlueprintRule {
  number: number
  description: string
  page: number
  place: number
  price: number
  effect: string
}

/** rules.json: the colony rules read from the original. */
export interface RulesData {
  about: string
  ores: Record<string, OreRule>
  buildings: Record<string, BuildingRule>
  buildMenu: { building: string, needsBlueprint: string | null }[]
  quickKeys: string[]
  power: {
    order: string[]
    production: Record<string, number>
    solarDoubledBy: string
    powerplantNeedsDeposit: string
    specialUse: Record<string, { perBuilding?: number | string, perBuildingWhenActive?: number }>
    store: Record<string, number>
    storeDoubledBy: string
  }
  colony: {
    cost: number
    incomePerDay: { base: number, perColonist: number }
    housing: Record<string, number>
    cpuStart: { population: number, air: number, food: number, water: number, declinePerDay: number }
    air: NeedRule<string>
    food: NeedRule<ShortageKills>
    water: NeedRule<ShortageKills>
    growth: { birthChance: string, deathChance: string }
    radiationDeathPercent: number[]
    workers: { perBuilding: number, order: (string | string[])[], understaffedWorkChance: string }
    storagePerBuilding: Record<string, number>
    buildingsPerAsteroid: number
  }
  security: {
    level: { most: number, risesWhen: string, otherwiseFalls: number, airFoodWaterShortageAdds: number, securityCentreBuiltSubtracts: number }
    quietBelow: number
    daysBetweenIncidents: { low: number, random: number }
    tiers: { below: number | null, report: string, incidents: IncidentRule[] }[]
  }
  funds: {
    names: string[]
    sliderSteps: Record<string, { unit: number, most: number }>
    theftOrder: string[]
  }
  missiles: Record<string, MissileRule>
  missileRules: { limitEach: number, limitWithBlueprint: number, limitBlueprint: string, buildEveryDays: number, fund: FundName, needs: string }
  satellites: { cost: number, ore: string, oreAmount: number, buildEveryDays: number, fund: FundName, needs: string }
  ships: Record<string, ShipRule>
  shipRules: { fund: FundName, yardsInAll: number, needs: string, doubledBy: string }
  weapons: Record<string, WeaponRule>
  blueprints: Record<string, BlueprintRule>
  scenarios: Record<string, { blueprints: string[], money: number }>
  market: {
    transporterFirstDays: number
    transporterIntervalDays: { base: number, random: number, times: number }
    warningDaysBefore: number
    loadingDays: number
    departWarningAt: number
    leavesAt: number
    paysAt: number
    cargoLimit: number
    newPricesEveryYear: boolean
  }
  intelligenceReports: { prices: number[] }
}

// ---------------------------------------------------------------------------------------------------------------
// military.json

/** A ship as military.json gives it. */
export interface MilitaryShip {
  armour: number
  speed: number
  hardpoints: number
  buildDays: number
  ores: { ore: string, amount: number }[]
  code: number
  index: number
  name: string
  cost: number
  length: number
  builtAt: string
  dockAnimationPeriod?: number
  dockCell?: number[]
}

/** What a weapon or shield does when it fires. */
export interface WhenFired {
  kind: string
  chancePercent?: number
  hits?: number
  damage?: number
  pattern?: string
  napalm?: boolean
  alienChancePercent?: number
  vortex?: boolean
  disables?: boolean
  disabledPasses?: number
  shieldOnCycles?: number
  shieldOffCycles?: number
  hitWhileOn?: number
  halvesHits?: boolean
}

/** A ship's weapon or shield as military.json gives it. */
export interface Equipment {
  index: number
  cost: number
  armourBonus: number
  whenFired?: WhenFired
}

/** What a missile's warhead does where it lands. */
export interface MissileEffect {
  cells?: number
  pattern?: string
  damage?: number
  napalm?: boolean
  spreadingFires?: boolean
  everyBuilding?: number
  shipsDestroyedPercent?: number
  fallout?: number
  centreExplosion?: boolean
  randomCells?: number
  virus?: boolean
  destroysAsteroid?: boolean
  stasis?: boolean
  releaseChancePercent?: number
  releaseEveryDays?: number
  vortex?: boolean
  neutralisesVirus?: boolean
}

/** A missile as military.json gives it. */
export interface MilitaryMissile {
  warhead: number
  cost: number
  ore: string
  oreAmount: number
  blueprint: string | null
  effect: MissileEffect
}

/** military.json: ships, combat, fleets, missiles, satellites and intelligence. */
export interface MilitaryData {
  clock: { framesPerDay: number, fleetUpdatesPerDay: number, objectPassesPerSecondOnScreen: number, otherAsteroidsPerPass: number }
  ships: Record<string, MilitaryShip>
  equipment: Record<string, Equipment>
  combat: {
    fireCycle: { start: number, firesAt: number, resetAt: number, passesPerCycle: number }
    target: string
    deflectorDivides: number
    warpShieldHit: number
    staticInducerDisabledPasses: number
    surfaceHitsBeforeBlast: { player: number, aliens: number }
    surfaceBlastDamage: number
  }
  fleets: {
    max: number
    maxShips: number
    defaultRetreatPercent: number
    arriveWithin: number
    interceptWithin: number
    guardRange: number
    stepsPerDay: { deploy: number, attack: number, intercept: number, alienGoHome: number, alienAttack: number, alienAttackRaces3and4: number }
  }
  missiles: Record<string, MilitaryMissile>
  missileRules: {
    limitEach: number
    limitWithBlueprint: number
    buildEveryDays: number
    buildChanceWithoutPower: number
    launchChancePerSiloPerDay: number
    accuracy: { minDistance: number, maxDistance: number, formula: string }
    antiMissile: { playerMissileBase: number, playerMissilePerPod: number, alienMissileBase: number, alienMissilePerPod: number, cap: number, podsStopAtShortfall: number }
    warheadAltitude: number
    fallPerPass: number
    shotDownAltitude: number
    arriveWithin: number
    napalmDamage: number
    napalmDamageRace6: number
    fireDamagePerLoop: number
    fireDamagePerLoopRace6: number
    hellfireSpreadChance: number[]
    vortex: { splitAt: number, damageFrom: number, dieFrom: number, damage: number, damageRace5: number }
    virusSpreadEveryDays: number
    virusDamage: number
    neutralisedRevertChance: number[]
    cometKilledBy: string[]
    cometWithin: number
  }
  turrets: {
    'LASER TURRET': { damage: number }
    'PLASMA TURRET': { damage: number }
    'PHOTON TURRET': { damage: number }
    alsoLaser: string[]
    reloadDays: number
    optimiserMultiplies: number
    stopAtShortfall: number
  }
  repair: { everyDays: number, healthPerTime: number, buildingArmourBonus: number, stopAtShortfall: number }
  construction: { yardStopAtShortfall: number, chanceWithoutPower: number, batch: number, batchWithDroids: number }
  transporter: { cargo: number, max: number, storePerFacility: number, transferSteps: Record<string, number> }
  satellites: { cost: number, ore: string, oreAmount: number, buildEveryDays: number }
  intelligence: { prices: Record<string, number>, accurateChancePercent: number }
  orders: { names: string[], combinations: { orders: string[], verbs: number[] }[] }
  colony: { cost: number, sleepDays: number }
  sectors: number[][]
  bounty: { enemyColony: number, alienShipCode66: number, alienShipCode67: number }
}

// ---------------------------------------------------------------------------------------------------------------
// belt.json

/** A sensor cover's shape: its size, its offset from the asteroid, and its rows of bits ('1' covered). */
export interface SensorRange {
  width: number
  height: number
  offset: number[]
  rows: string[]
}

/** An asteroid's surface as the belt lays it out. */
export interface SurfaceLayout {
  slot: number
  tiles: number[][]
  edges: number[][]
  interior: string[]
}

/** The tile numbers of a surface: space, bare ground, and what cannot be built on. */
export interface TileKinds {
  space: number
  bareGround: number[]
  obstructed: number[]
}

/** A random event of the belt. */
export interface RandomEventRule {
  number: number
  name: string
  message: string | null
  does: string
  chance: string
}

/** belt.json: the sector, its asteroids and their surfaces, the start, the clock, the comet, the random events. */
export interface BeltData {
  sector: { width: number, height: number, leftEdge: number, rightEdge: number, topEdge: number, bottomEdge: number, maxAsteroids: number }
  sectors: { number: number, centre: number[], size: number }[]
  directions: number[][]
  speeds: number[]
  spawnRegions: { number: number, box: number[], point: number[], directions: number[] }[]
  alienHomeRegions: number[][]
  asteroidKinds: { number: number, radius: number, radiusSquared: number, pictureHeight: number }[]
  ores: { name: string, depositChance: number, depositLow: number, depositHigh: number }[]
  oreFound: number[]
  playerStartDeposits: number[]
  surfaces: SurfaceLayout[]
  surfaceSize: { columns: number, rows: number }
  tiles: TileKinds
  sensorRanges: { small: SensorRange, large: SensorRange }
  start: {
    money: number
    date: { era: string, year: number, day: number }
    playerRegionBase: number
    playerRegionRows: number
    randomAsteroidTries: number
    randomRegionBase: number
    randomRegionCount: number
    arrivingRegionCount: number
    startNullifierDays: number
    imperialTransporterDays: number
    firstEventDays: number
    homeStartValue: number
  }
  clock: {
    framesPerSecond: number
    framesPerDay: number
    quarterDayFrames: number
    daysPerYear: number
    eventDays: { low: number, range: number }
    protectionCheckDays: { low: number, range: number }
    collisionWarningDays: number
    collisionWarningDistance: number
    stasisReleaseDays: number
    stasisReleaseChance: number
    discoveryQuarterDays: number
    nullifierRange: number
    discoveryBonus: number
    alienDiscoveryBonus: number
    scoutBonusEach: number
  }
  comet: { startX: number, yLow: number, yRange: number, headOffset: number, hitHalfHeight: number, stepsPerDay: number }
  randomEvents: RandomEventRule[]
}

// ---------------------------------------------------------------------------------------------------------------
// aliens.json

/** An alien race's tuning: its timers, damages and alarms. */
export interface AlienParameters {
  decisionEveryDays: number
  fleetTimerStart: number
  colonyShipTimerStart: number
  missileTimerStart: number
  overBuildChancePercent: number
  timerA: number
  timerB: number
  laserDamage: number
  plasmaDamage: number
  photonDamage: number
  missileAlarmRange: number
  fleetAlarmRange: number
  turretReloadDays: number
  startFlags: number
}

/** An alien building kind as aliens.json gives it. */
export interface AlienBuildingRule {
  type: number
  name: string
  size: string
  maxCount: number
  hardCap: boolean
  health: number
  buildFlags: number
  byte8: number
  intelClass: string
}

/** An alien ship kind. */
export interface AlienShipRule {
  code: number
  armour: number
  speed: number
  hardpoints: number
  weapons: number[]
  buildWeightPercent: number | null
  buildDays: number | null
}

/** A missile's yield class in an intelligence report. */
export type YieldClass = 'low' | 'medium' | 'high' | 'other'

/** An alien race in aliens.json. */
export interface AlienRaceData {
  number: number
  name: string
  home: string
  description: string
  difficulty: string
  hint: string
  parameters: AlienParameters
  buildings: Record<string, AlienBuildingRule>
  buildPlans: number[][]
  missileWeightsPercent: Record<string, number>
  missileYieldClasses: Record<string, YieldClass | null>
  ships: Record<string, AlienShipRule>
}

/** aliens.json: the six races, their missile salvos and their order. */
export interface AliensData {
  races: Record<string, AlienRaceData>
  salvos: Record<string, Record<string, { count: number, chancePercent: number }>>
  order: string[]
}

// ---------------------------------------------------------------------------------------------------------------
// scenarios.json

/** A building of a scenario's alien race as its data file gives it (the types 80-119). */
export interface ScenarioBuilding {
  type: number
  name: string | null
  second: number
  cells: number
  most: number
  onlyMost: boolean
  armour: number
  buildTime: number
  damagePictures: number
  last: number
}

/** A scenario's alien race data file. */
export interface ScenarioRaceData {
  scenario: number
  homePowerUse: number
  homePowerStore: number
  homeAirMade: number
  extraBuildingChance: number
  flags: number
  headerWords: number[]
  buildings: ScenarioBuilding[]
  layouts: number[][]
  tables: { afterLayouts: number[], aiWords: number[], pictureRecords: string, tail: number[] }
  size: number
}

/** Where the aliens start: their layouts, units and outposts. */
export type AlienStart = {
  layouts: number[]
  units: number[]
  money?: number
  outposts?: { layouts: number[], units: number[], cloakUnit: number }[]
} & ({ firstEvent: number, firstEventDays: number } | { firstEvent?: undefined, firstEventDays?: undefined })

/** A portrait's or a planet's place and colours. */
export interface ScenarioPicture {
  maskOffset: number
  height: number
  x: number
  y: number
  colours: Record<string, string>
  width: number
  widthWords?: number
  frameBytes?: number
  frames?: number
}

/** A scenario: the race fought, its texts, the equipment given, its pictures, the aliens' start, its data file. */
export interface ScenarioData {
  scenario: number
  name: string
  home: string
  description: string
  difficulty: string
  intelligence: string
  equipment: string[]
  files: { portrait: string, planet: string, data: string[] }
  portrait: ScenarioPicture
  planet: ScenarioPicture
  alienStart: AlienStart
  data: ScenarioRaceData
}

/** scenarios.json, by the race's key. */
export type ScenariosData = Record<string, ScenarioData>

/** texts.json (and french.json, german.json): the game's texts by number. */
export type TextsData = Record<string, string>

/** The tables the game runs on (GameData.read). */
export interface GameTables {
  belt: BeltData
  rules: RulesData
  military: MilitaryData
  scenarios: ScenariosData
  aliens: AliensData
  texts: TextsData
}

// ---------------------------------------------------------------------------------------------------------------
// The page's tables: screens.json

/** A button: its icon and rectangle. */
export interface IconButton {
  icon: number
  x: number
  y: number
  w: number
  h: number
}

/** A framed part of a window: its rectangle and the frame drawn round it. */
export interface FramedBox {
  x: number
  y: number
  width: number
  height: number
  frame: string
  frameX: number
  frameY: number
  frameWidth: number
  frameHeight: number
}

/** A window's title box: its text and where it is written. */
export interface TitleBox extends FramedBox {
  text: number
  textY: number
}

/** A window's descriptor: its title, body and bar, its buttons, the text blocks it runs. */
export interface WindowLayout {
  title?: TitleBox
  body: FramedBox
  bar?: FramedBox
  buttons?: IconButton[]
  openedBy: string
  textBlocks: string[]
  dial?: { centre: number[], points: number[][] }
  picture?: { name: string, x: number, y: number }
  pages?: number[][]
}

/** A pop-up menu's descriptor. */
export interface PopupLayout {
  x: number
  y: number
  buttons: IconButton[]
  frame: string
  frameX: number
  frameY: number
  frameWidth: number
  frameHeight: number
  openedBy: string
}

/** One step of a text block, the original's text routine's opcodes, by `op`. */
export type TextItem =
  | { op: 'colour', colour: number }
  | { op: 'centre' | 'wrap', on: boolean }
  | { op: 'at', x: number, y: number }
  | { op: 'stopIfFlag' | 'skipIfFlag', items?: number }
  | { op: 'text' | 'string', text?: number, string?: string, of?: string, x?: number, y?: number }
  | { op: 'number', of: string, x: number, y: number, digits: number, signed?: boolean }

/** A text block: its rectangle and its steps. */
export interface TextBlockLayout {
  x: number
  y: number
  width: number
  height: number
  items: TextItem[]
  centreShift?: number
  wrapIndent?: number
}

/** A choice of a text menu: its rectangle (edges inside) and its name. */
export interface MenuChoice {
  x0: number
  x1: number
  y0: number
  y1: number
  choice: string
}

/** A text menu: its line and its choices. */
export interface TextMenu {
  text: number
  x: number
  y: number
  choices: MenuChoice[]
}

/** A text placed on a screen: a text's number (or the text itself) and where. */
export interface PlacedText {
  text: number | string
  x: number
  y: number
}

/** A full screen of the original's code: its picture and texts. */
export interface CodeScreen {
  picture?: string
  colour?: number
  typewriterFrames?: number
  texts?: PlacedText[]
  advert?: { texts: number[], x: number, y: number, everyFrames: number }
  namesX?: number
  namesY?: number
  nameX?: number
  nameY?: number
  answerX?: number
  answerY?: number
  lines?: string[]
  x?: number
  y?: number
}

/** The setup screen's: its colour and its adverts. */
export interface SetupCodeScreen extends CodeScreen {
  colour: number
  advert: { texts: number[], x: number, y: number, everyFrames: number }
}

/** screens.json: the screen, the icons, the main view, the pop-ups, the windows, the text blocks and menus. */
export interface ScreensData {
  about: string
  screen: { width: number, height: number, textRow: number, glyphHeight: number, tile: number[] }
  icons: Record<string, { name: string, does: string, size: number[] }>
  mainView: {
    pointer: { xMax: number, yMax: number }
    surface: { about: string, yMin: number, yEnd: number, xEnd: number, columns: number, rows: number }
    slots: { about: string, buttons: IconButton[] }
    messageLine: { x: number, y: number, chars: number, clearHeight: number }
    statusLine: { moneyText: number, moneyX: number, dateX: number, y: number, colour: number }
    stasis: { text: number, x: number, y: number, colour: number }
    paused: { text: number, x: number, y: number, dimAfterFrames: number }
    buildTime: { texts: number[], x: number, y: number }
    selectedBuilding: { x: number, y: number, about: string }
    version: { x: number, y: number, key: string }
  }
  popups: Record<string, PopupLayout>
  windows: Record<string, WindowLayout>
  textBlocks: Record<string, TextBlockLayout>
  frames: Record<string, number[][]>
  textMenus: Record<string, TextMenu>
  codeScreens: Record<string, CodeScreen> & { version: { lines: string[], x: number, y: number }, setup: SetupCodeScreen, sciTek: CodeScreen & { colour: number } }
  bars: { about: string, step: number[], maxSteps: number, oreUnits: number[] }
}

// ---------------------------------------------------------------------------------------------------------------
// pictures.json, fonts.json, palettes.json, rotations.json, sounds.json, ilbm.json

/** A picture on a sheet: its rectangle, anchor and palette. */
export interface PictureRecord {
  sheet: string
  x: number
  y: number
  w: number
  h: number
  anchor: [number, number]
  palette: string
  tile?: number
  entry?: number
  note?: string
  id?: number
  guess?: string
  code?: number
  sprite?: number
  place?: [number, number]
  item?: string
}

/** pictures.json: the sheets, the pictures by name, and their groups. */
export interface PicturesData {
  transparent: number
  sheets: Record<string, string>
  pictures: Record<string, PictureRecord>
  groups: {
    surface: {
      grid: { columns: number, rows: number, slot: string, tileBottom: string, drawOrder: string }
      buildings: Record<string, { name: string, picture: string, text: number, description: number }>
      tiles: Record<string, string>
      scaffold: { pictures: string[], stage: string }
      undersides: { piles: Record<string, string[]>, place: string }
      mapDiamonds: string[]
    }
    aliens: Record<string, {
      file: number
      buildings: Record<string, { name: string | null, picture: string, text: number | null }>
      space: string[]
      mothership: string
    }>
    space: {
      types: Record<string, { label: string, frames: string[], widthWords: number }>
      facings: string
      place: string
      alienEntries: string
    }
    drones: { kinds: Record<string, { picture: string, dx: number, dy: number }[]>, note: string }
    buttons: { place: string, pressed: string }
    windows: { tiles: string, mode: string }
    pointer: { pictures: string[], which: string }
    stars: { pictures: string[], note: string }
  }
}

/** A font: its sheet and each character's glyph. */
export interface FontTable {
  sheet: string
  glyphHeight: number
  lineHeight: number
  chars: Record<string, { char: string | null, x: number, y: number, w: number, h: number }>
  ink: string
  advance: string
  use: string
}

/** fonts.json: the game's font and the windows'. */
export interface FontsData {
  game: FontTable
  window: FontTable
}

/** A palette: its colours as CSS. */
export interface PaletteTable {
  colours: string[]
  use: string
}

/** palettes.json: the palettes by name, and the colour cycles. */
export interface PalettesData {
  game: PaletteTable
  gameCycled: PaletteTable
  sector: PaletteTable
  window: PaletteTable
  windowSprites: PaletteTable
  black: PaletteTable
  scitek: PaletteTable
  cycles: { blink: { palettes: string[], frames: number, when: string } }
}

/** rotations.json: the surface's places in each of the four rotations, the facings, the cells' sub-positions. */
export interface RotationsData {
  places: { columns: number, rows: number, cell: number, top: number, row: number }
  order: (number[] | null)[][]
  facings: number[][]
  subCell: { x: number[], y: number[] }[]
}

/** A sound's file and rate. */
export interface SoundRecord {
  file: string
  rate: number
  seconds: number
  name?: string
}

/** sounds.json: the effects and the speech, by number. */
export interface SoundsData {
  effects: Record<string, SoundRecord>
  speech: Record<string, SoundRecord>
}

/** A colour cycle of a picture. */
export interface ColourCycle {
  low: number
  high: number
  rate: number
  on: boolean
  reverse: boolean
}

/** ilbm.json: the full-screen pictures' sizes, colours and cycles. */
export type IlbmData = Record<string, { width: number, height: number, colours: string[], cycles: ColourCycle[] }>

// ---------------------------------------------------------------------------------------------------------------
// The orders the page sends: the game's (the setup, saving) and the world's (Orders), one shape each

/** Whose a thing is: the player's (a corporation's), the aliens', or, as one seat sees it, another seat's. */
export type Owner = 'player' | 'alien'
export type Side = Owner | 'rival'

/** Who holds an asteroid: nobody, a corporation, or the aliens; and as one seat sees it, also another seat. */
export type AsteroidOwner = Owner | 'none'
export type AsteroidSide = AsteroidOwner | 'rival'

/** The four funds the money is shared into. */
export type FundName = 'CONSTRUCTION' | 'VEHICLES' | 'INTELLIGENCE' | 'MISSILES'

/** What a ship is told to do once there (ShipOrders.steps). */
export type ShipThen = 'patrol' | 'land' | 'hangar' | 'survey' | 'spy' | 'explore' | 'scout' | 'colony' | 'settle' | 'join'

/** A step of a ship's orders. */
export type ShipStep = 'leave' | 'fly' | 'land' | 'hangar' | 'survey' | 'spy' | 'colony' | 'settle' | 'patrol' | 'join' | 'explore' | 'report' | 'return'

/** What a fleet does. */
export type FleetState = 'idle' | 'deploy' | 'attack' | 'intercept' | 'guard' | 'home' | 'battle'

/** An order given to a fleet (with 'retreat', its retreat percentage). */
export type FleetOrderName = 'guard' | 'deploy' | 'attack' | 'intercept' | 'home' | 'retreat'

/** The setup's orders and the saves', done by the game itself. */
export type GameOrder =
  | { type: 'scenario', scenario: number }
  | { type: 'start' }
  | { type: 'play' }
  | { type: 'quit' }
  | { type: 'save', slot: number, name: string }
  | { type: 'saves', on: boolean }
  | { type: 'load', slot: number }

/** A missile order of a colony's missile control (`do`). */
export type MissileOrder =
  | { type: 'missile', slot: number, do: 'order' | 'clear' | 'load' | 'unload', missile: number }
  | { type: 'missile', slot: number, do: 'unloadAll' | 'fire' }
  | { type: 'missile', slot: number, do: 'target', target: number | 'comet' | null }

/** A spy satellite order of a colony (`do`). */
export type SatelliteOrder =
  | { type: 'satellite', slot: number, do: 'order' | 'clear' | 'launch' }
  | { type: 'satellite', slot: number, do: 'target', target: number | null }

/**
 * A ship's orders: a ship by id, or one launched from a colony's hangar (its kind and index there). A type, not an
 * interface, so an order is plain fields (the server's act takes Fields).
 */
export type ShipOrder = {
  type: 'ship'
  ship?: number
  slot?: number | null
  hangar?: string
  index?: number
  goTo?: number | null
  then?: ShipThen
  returns?: boolean
  sector?: number
  fleet?: number
}

/** The orders done on the world for the player's corporation (Orders.act). */
export type WorldOrder =
  | { type: 'watch', slot: number | null }
  | { type: 'read', id: number }
  | { type: 'hold', on: boolean }
  | { type: 'build', slot: number, name: string, row: number, column: number }
  | { type: 'demolish', slot: number, id: number }
  | { type: 'fund', fund: FundName, amount: number }
  | { type: 'blueprint', name: string, order: boolean }
  | { type: 'quickKey', key: number, name: string }
  | { type: 'nullifier', slot: number, on: boolean }
  | { type: 'engines', slot: number, direction: number, speed: number }
  | { type: 'rename', slot: number, name: string }
  | { type: 'ore', slot: number, ship: number | 'imperial', ore: number, load: boolean }
  | { type: 'teleport', slot: number, to: number, ore: number, send: boolean }
  | MissileOrder
  | SatelliteOrder
  | { type: 'report', target: number, report: number }
  | { type: 'yard', slot: number, building: number, ship: string, weapons: string[], count: number }
  | { type: 'dock', slot: number, ship: string, weapons: string[], count: number }
  | ShipOrder
  | { type: 'launch', slot: number }
  | { type: 'fleet', number: number, order: FleetOrderName, target?: number | null, retreat?: number }
  | { type: 'leaveFleet', ship: number }

/** Any order the page sends. */
export type Order = GameOrder | WorldOrder

// ---------------------------------------------------------------------------------------------------------------
// Messages and events

/** What an intelligence report found (the report's window shows the one asked for). */
export interface ReportAnswer {
  population?: number
  missiles?: Record<YieldClass, number>
  asteroids?: number
  known?: string[]
  buildings?: { general: number, defence: number, offence: number, power: number }
  fleet?: { battleships: number, others: number } | null
  destination?: string | null
  strike?: string | null
}

/** What a spy ship counted over an asteroid. */
export interface SpyCount {
  buildings: number
  ships: number
  transporters: number
  battleships: number
}

/**
 * A message for a corporation's player: its text's number and what the text names; `quiet` for a status-line
 * notice (no window), `pays` when its amount is paid on reading.
 */
export interface MessageFields extends Partial<SpyCount> {
  text: number
  asteroid?: string
  amount?: number
  speech?: number
  quiet?: boolean
  pays?: boolean
  report?: boolean
  survey?: number
  deposits?: number[]
  ship?: string
  other?: string
  missile?: string
  fleet?: number
  count?: number
  blueprint?: string
  blueprints?: string[]
}

/** A message as a corporation keeps it: numbered. */
export interface Message extends MessageFields {
  id: number
}

/** Something on an asteroid the clients show and sound (World.happen). */
export type Happening =
  | { kind: 'warp', slot: number }
  | { kind: 'flash', slot: number }
  | { kind: 'launch', slot: number }
  | { kind: 'warhead', slot: number, cell: Cell }
  | { kind: 'explosion', slot: number, cell: Cell, big?: boolean, frame?: number, sound?: number | null, height?: number }
  | { kind: 'hit', slot: number, cell: Cell, height: number }
  | { kind: 'shot', slot: number, gun: number }

/** The events the server sends, by name. */
export type K240Event =
  | { name: 'happening', data: Happening }
  | { name: 'refused', data: { text: number } }
  | { name: 'built', data: { slot: number } }
  | { name: 'sound', data: { effect: number } }
  | { name: 'report', data: ReportAnswer & { report: number, target: string } }

// ---------------------------------------------------------------------------------------------------------------
// The view: what a player is sent (WorldView)

/** A surface cell: [row, column]. */
export type Cell = [number, number]

/** A ship's fitting on a hardpoint: a weapon's or shield's name (the player's), a code 0-15 (the aliens'), null empty. */
export type Fitting = string | number | null

/** A construction yard's or the space dock's job: a ship kind, its weapons, how many, the days to each. */
export interface ShipJob {
  ship: string
  weapons: string[]
  count: number
  days: number
  oreA?: number
  oreB?: number
}

/** A ship's orders as the ship orders window shows them. */
export interface ShipOrdersView {
  steps: ShipStep[]
  step: number
  target: number | null
  home: number | null
  sector: number
}

/** A known asteroid of the belt, in brief. */
export interface AsteroidSummary {
  slot: number
  name: string
  number: number
  x: number
  y: number
  owner: AsteroidSide
  direction: number
  speed: number
  stasis: boolean
  nullifier: boolean
  held: boolean
  spySatellites: number
  corporation?: number
  by?: string
}

/** One of the corporation's colonies, in brief. */
export interface ColonySummary {
  slot: number
  name: string
  population: number
  founding: boolean
  stores: number[]
  storage: number
  spySatellites: number
  teleporters: number
  commandCentres: number
}

/** A need of a colony's: made, used and stored. */
export interface NeedView {
  made: number
  used: number
  stored: number
}

/** A hangar's ship: its armour and weapons. */
export interface HangarShipView {
  armour: number
  weapons: Fitting[]
}

/** The watched asteroid's colony, when it is the player's own. */
export interface ColonyView {
  population: number
  housing: number
  spare: number
  founding: boolean
  radiation: number
  crime: number
  shortfall: number
  power: NeedView
  air: NeedView
  food: NeedView
  water: NeedView
  stores: number[]
  storage: number
  missiles: number[]
  missileOrders: number[]
  launchQueue: number[]
  missileTarget: number | 'comet' | null
  satellites: number
  satellitesOrdered: number
  satelliteTarget: number | null
  hangar: Record<string, HangarShipView[]>
  dockJob: ShipJob | null
  strike: number
}

/** A building on the watched asteroid. */
export interface BuildingView {
  id: number
  type: number
  cells: Cell[]
  days: number
  armour: number
  job: ShipJob | null
}

/** A ship over the watched asteroid. */
export interface ShipOverView {
  id: number
  owner: Side
  busy: boolean
  kind: string
  code: number
  cell: Cell
  height: number
  landed: boolean
  facing: number
  fleet: number | null
  armour: number
  weapons: Fitting[]
}

/** A thing on the watched surface: a fire, a vortex, a crawler. */
export interface EffectView {
  id: number
  kind: 'fire' | 'vortex' | 'crawler'
  cell: Cell
  age: number
}

/** A warhead falling on the watched asteroid. */
export interface FallingView {
  id: number
  cell: Cell
  height: number
}

/** The asteroid watched, in full, as a corporation sees it. */
export interface AsteroidView {
  slot: number
  name: string
  owner: AsteroidSide
  number: number
  x: number
  y: number
  speed: number
  direction: number
  nullifier: boolean
  stasis: boolean
  radiation: number
  surveyed: boolean
  deposits: number[] | null
  spaceDock: boolean
  spySatellites: number
  surface: { tiles: number[][], edges: number[][], buildings: number[][], stages: number[][], damage: number[][] }
  buildings: BuildingView[]
  corporation?: number
  by?: string
  colony?: ColonyView
  ships?: ShipOverView[]
  effects?: EffectView[]
  falling?: FallingView[]
  /** Whether the Imperial transporter is loading here (set last). */
  transporter?: boolean
}

/** A fleet of the corporation's. */
export interface FleetView {
  number: number
  state: FleetState
  at: number | null
  x: number
  y: number
  destination: number | null
  retreat: number
  ships: { id: number, kind: string, armour: number }[]
}

/** One of the corporation's ships. */
export interface ShipView {
  id: number
  kind: string
  at: number | null
  x: number
  y: number
  fleet: number | null
  busy: boolean
  armour: number
  weapons: Fitting[]
  cargo: number[] | null
  orders: ShipOrdersView | null
}

/** Another corporation in the belt. */
export interface RivalView {
  seat: number
  name: string
  out: string | null
  colonies: number
  playing: boolean
}

/** The game's phase as a player sees it. */
export type Phase = 'setup' | 'briefing' | 'playing' | 'won' | 'lost' | 'full' | 'replayed'

/** What a player is sent each tick (as differences). */
export interface K240View {
  phase: Phase
  scenario: number
  players: number
  saves?: { slot: number, name: string }[]
  briefing?: { equipment: string[] }
  race?: number
  date?: string
  day?: number
  year?: number
  stopped?: boolean
  out?: string
  rivals?: RivalView[]
  corporation?: {
    money: number
    funds: Record<FundName, number>
    blueprints: string[]
    ordered: string[]
    quickKeys: string[]
    message: Message | null
    waiting: number
    notices: Message[]
  }
  market?: {
    prices: number[]
    held: number[]
    transporter: { countdown: number, loading: number, at: number | null, cargo: number[] }
  }
  asteroids?: AsteroidSummary[]
  comet?: { x: number, y: number } | null
  colonies?: ColonySummary[]
  cover?: { x: number, y: number, size: 'small' | 'large' }[]
  fleets?: FleetView[]
  enemyFleets?: { id: number, x: number, y: number }[]
  missiles?: { id: number, x: number, y: number, owner: Side, facing: number }[]
  ships?: ShipView[]
  watching?: AsteroidView | null
  flashes?: number[]
}
