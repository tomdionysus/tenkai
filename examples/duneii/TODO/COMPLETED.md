# Dune II on Tenkai: completed

## The start: tools, server, client (2026-10-13)

- The five disk images read by the kit's `adf.py` into `build/disks/1..5`; the program unpacked by running its own
  decruncher (`tools/unpack.py`: an Imploder-style stub in hunk 0 calls the explode code in hunk 10 to unpack hunk
  11 into hunks 1-9, in the kit's machine; ExecBase a block of rts stubs; the run stops when the stub returns into
  hunk 1) into `build/exe/hunks.bin` from $1088 and `hunks.json`. Compiled Westwood C, the PC's code base, so
  OpenDUNE's names fit; small-data model a4 = $449a8. Disassembled by the kit's rd.py into `listings/game/`.
- The formats decoded (`notes/formats.md`): CPS pictures (320x200, 5 planes, line-interleaved, 32-colour palette
  in the header), Amiga shapes (not the PC's SHP: big-endian count and offsets, 16-byte header, plane-sequential
  planes then a 1-plane mask; all 13 files check out), WSA (Format80 then Format40 XOR on the previous frame),
  `ICON.ICN` (IFF FORM ICON: 418 raw 16x16 tiles, every tile the full palette), `ICON.MAP`, string tables,
  digraph-compressed texts (the 144-character couples table in the program at $4536c), MENTAT help files (IFF
  FORM MENT), fonts (NEW6P and NEW8P in colours 1 and 31, INTRO in 1 and 2), the tokenised scenarios
  (`tools/scenario.py`: big-endian words, a u16 key of section and key, ending in $ffff), EMC scripts (IFF FORM
  EMC2), MXTX music and sound (every sample in an `MXTX` file; nothing in the program's data hunks).
- Exporters into `remake/data`: `export.py` (palette, tiles, shapes, pictures, animations, fonts, strings),
  `export_tables.py` (the program's tables, each JSON file carrying a `fields` note of where each field comes
  from), `export_widgets.py` (the play screen's widget table at $40668, 24 bytes an entry), `export-sound.mjs`
  (every instrument of DUNEGAME.ENG as WAV; the effect table at $3b200 and the spoken phrases at $3b364),
  `export-explosions.mjs` (twenty pointers at $3de70, the command in the top four bits and the parameter in the
  low twelve; OpenDUNE's lists step for step, the sounds the Amiga's own: 7 for nearly all), `bake-factory.mjs`
  (the factory window's art from the original's own screen, shot without the pointer), `emc-list.mjs` (the three
  scripts as listings, functions by their OpenDUNE names: the empty slots fall in the same places).
- The original runs in the kit's C emulator (`native/a500`, real Kickstart 1.3, DF0/DF1, a disk changer; `poke`
  for cheats): `tools/checks/original-play.sh` boots to Atreides mission 1; `original-trace.mjs` logs the battle's
  records; `original-refinery.mjs` scripts a game to a docked harvester. The remake's screen at `?original` is
  shot headless by `tools/checks/screenshot.mjs` and compared with `reference/`; `build-check.mjs` compares
  building with the original's log (for every countDown logged, the same credits and remainder, steps 7 game ticks
  apart); `battle.mjs` runs a battle headless.
- Server (`remake/src`), ported from the program and OpenDUNE: the game timer (50 ticks a second) and game speed;
  the structure, house and production loops (building checked against the original: 0 differing); BUILD.EMC on
  the script machine (states, delivery, refining); structure animations (`StructureAnimator` stays the server's:
  its pauses draw on the battle's shared random numbers); power and storage; unit speed and movement ticks; the
  harvesting rate and spice; the refinery calling, docking and unloading a harvester; friendly fire; win and lose
  (WinFlags, LoseFlags, the 7200-tick minimum).
- Client (`remake/client`): the battlefield a TiledScene (ground and shroud) with structures, units, shots and
  explosions as Entities; the panels an IndexedScene; the factory window and hints Screens; 50 steps a second;
  sound effects and speech from DUNEGAME.ENG (`notes/sound.md`). Pixel for pixel with the original: the play
  screen, the factory window, the placing panel and cursor, the hints. The system's pointer, not a drawn Cursor
  (the user's choice); no edge scrolling with the pointer (by request).
- The game timer settled: stepping the emulator a frame at a time in a battle, the original's timer ($45784) goes
  up exactly 1 a frame, 50 a second, as the remake's; `reference/refinery`'s logs had counted frames wrongly (the
  frames spent moving the pointer and clicking were not counted).

## Tenkai mechanisms out of the client (2026-10-13)

Each generic mechanism the client held moved to `lib/` with a spec and a page in `docs/api`, Dune keeping its data
and decisions; every step checked old against new in the page, pixel for pixel (the play screen, a scripted
battle frame with explosions and shots, the factory window with a button pressed and released, a hint, the top bar
mid-roll, a 520 x 330 frame):

- `Shroud` (the fog of war over a TiledScene), used by `MapView`.
- `IndexedSprites` (an indexed sheet's pictures as Sheets in colour tables, mirrored, made once and kept) and
  `IndexedSurface.table`, used by `MapCanvases` and `HouseColours`.
- `Facings` (the picture for a facing: mirrored halves, shared pictures, frames) and `Roster` (an entity for each
  thing of a changing collection): units are `UnitEntity` (an Entity with its turret and spray as children);
  structures, shots and explosions are kept by Rosters.
- `CommandList` (an animation as a list of commands), used by `Explosions`.
- `Screen` grown: buttons in its own coordinates acting on release, `modal`, `centre`, `letGo`; `MessageQueue`
  (a modal message box's messages in turn), used by `ModalScreen` and `HintBox`.
- `MessageLine` (messages by importance, held, scrolled in) and `RollingCounter`, used by `TopBar` and
  `CreditsCounter`.
- `Marks`, `Minimap`, `SoundBoard` and `IndexedSurface.repeat`, used by `MapMarks`, `Radar`, `GameSounds` and
  `ScreenFrame`. `Placement` merged into `BuildLocation`.

## Fidelity from the playtests (2026-10-13)

- The harvester moved off the refinery too quickly and could skip over units: the client slid it from inside the
  refinery to its exit tile over one tick; now it shows on the tile at once, as the original's.
- Heavy vehicles kill foot soldiers by driving over them: enemies only, as the original; remains left for 600
  ticks; the soldier's death cry is UNIT.EMC's sound 6. Heavy vehicles leave tracks on bare sand and dunes,
  fading.
- The Harvest order on a harvester did nothing: the order book dropped it. The harvester's spray and
  "harvesting" status stayed on off spice: now decided each tick as the original's.
- Soldiers were too strong against harvesters: every gun reloaded about five times too fast; now the original's
  fireDelay x 2 movement ticks, with the second shot of units that fire twice, Troopers' missiles at three
  quarters, and the computer's harvesters driving at soldiers who shoot them.
- Attack on bare ground: as the original, the tile is the target; bursts big enough to damage tiles (rockets and
  the heavy guns) take the spice down and leave craters; small arms and tanks' shells do not.
- The panel shows the windtrap's power needed and output, the refinery's and silo's spice held, the outpost's
  radar count, DUNE.ENG's texts laid out for the Amiga's letters. Any seen structure is selectable: name, picture
  and health, no buttons.
- Spice did not show on the radar: the program's start gives spice and thick spice their radar colours, 13 and 18,
  over the table's sand ones.
- A harvester stayed inside its refinery for good: DETECT counts the docked harvester as the linked unit, as the
  original. The harvester comes out on the free tile nearest spice (Structure_FindFreePosition; "east of the pad"
  was where the spice lay).
- Not on concrete is object flag bit 3 (the slabs and the yard, the Amiga's $1f670).
- Units did not always end up on one tile: an attacker coming into range, a unit whose target went, or one ordered
  to Guard or Stop dropped its route mid-step; now it finishes the step, as the original's.
- The drawing checked against the emulator's frame at 40 s: every unit at the same pixel.
- Fog: `tools/checks/fog-compare.mjs`; structures clear their sight when the battle starts, as the original; at
  1 s and 40 s 50 tiles in both, 5 only the original's (the diagonal neighbours of infantry, sight 1): open.
- The ground's kinds found with the radar: the original reads a tile's kind from its picture (the table at
  $3d59a); the radar reads the pictures (`client/LandscapeTypes.js`); the server still to.

## The campaign and the screens (2026-10-13)

- The single-player campaign runs client/server: the server's `Campaign` holds the phase, the house, the mission,
  the regions done and the map's offer; the page shows each phase and sends the choice. The herald's house choice,
  the Bene Gesserit's introduction (Yes/No), each Mentat's briefing and word after the battle (Proceed/Repeat),
  checked pixel for pixel against the emulator.
- The map of Dune (`MapScreen`, OpenDUNE's `GUI_StrategicMap_Show`): the frame and emblems, the planet and Dune
  after the first win, each house's regions with the new ones dissolving in (Tenkai's `Dissolve`) and told in the
  strip, the flashing arrows, a click blinking the region and choosing the next scenario. A server started on
  `MAPA2W` (house letter, mission, W/L) opens on the map.
- Players: the game does not care who drives a house; single player is a multiplayer battle under the hood (one
  person, the computer's players, the campaign's screens around it); multiplayer has none of the campaign, a
  chosen map, and may mix people and computer players. `ComputerPlayer` is seated at every house no person plays
  (its house's view in, the page's orders out: repair below half, keep factories busy, rebuild and re-place lost
  structures); houses on teams (the campaign's: the player's, the computer's, the Fremen with the Atreides); the
  original's computer handicaps a house setting (computerRules).
- Options, pixel for pixel against the emulator: Continue game, Restart scenario, Pick another house, Load a game
  (one person's game only), Save this game (five named slots on the server). The Mentat's help (the top bar's
  MENTAT): the list pixel for pixel against the emulator, the subjects from each one's mission in MENTAT?.ENG's
  last byte.
- The screen's size: in a battle the play screen fills the window at the zoom (`Display`; the map the whole width
  below the bar, the sidebar's top and bottom laid over it), between battles the original's 320 x 200 centred;
  Game controls holds Full screen and Zoom.

## The client as objects (03j, 2026-10-14)

The client (41 files, about 4,900 lines) made inversion-of-control: `new` happens in one place and everything else
is told who it works with. No change to any order sent, any pixel drawn or any sound played; the server untouched;
`lib/` changed only by an additive `GameClient` option. Each step a commit, the client built, the specs run, the
page tried in a tab on 8064 against the same save.

1. The ports and the root: `Browser`, `Connection` (the client once joined), `Battle` (the page's view of the
   latest state: `house`, `fighting`, `me`, `credits`, `people`, `saves`, `seen(p)`, `unit(id)`...), `Orders`
   with `OrderFeedback` (the acknowledgement sound and the targeted unit's blink), `Interaction` (placing,
   targeting, held, the box, with `Selection`), `ClientAssembly` (the only `new` of collaborators; `DuneClient`
   and `PlayScreen` build nothing). Every `order`, `state`, `house`, `people`, `credits`, `saves`, `document`,
   `now` and `random` closure or global replaced. `spec/` with its Jasmine config.
2. `PlayScreen` (was 573 lines, 48 members, building 25 collaborators) is 154 lines, the order of things only. Out
   of it: `PlayInput` (the mouse: hotspots, the box, `mapClick` a switch on `Interaction.mode`, `radarClick`),
   `BattleEvents` (the server's events to their parts), `Deaths`, `Announcer`, `HintPolicy`, `Keyboard`,
   `MapStage` (the scenes brought up to date, the trails), `PlacingMarks` (given to `MapView.decorate`). 28 specs.
3. `Sidebar` (441 lines, 57 members) is gone: `PanelButtons` (what the panel offers and what a press does,
   specced: the orders a group shares, at once or targeted, the letters and R, the production words, the palace's
   readiness) and `PanelPainter`, switching the structure's kind to `PalacePanel`, `StarportPanel`, `InfoPanel`
   and `ProductionPanel`, with `PlacingPanel` while placing. 33 specs.
4. `WindowButtons` (a window's buttons as box hotspots acting at the press, as the original's windows do, drawn by
   `WindowArt`): Options, its saved games and Game controls lose their `click`s. `HoldPolicy` given to
   `ModalScreen` (one person's game is held, several people's never). `FactoryOffer` is the factory window's model
   (the items and their order, the one chosen and the strip's slot, the starport's picks against stock and
   credits, the upgrade's cost), specced. `SaveLoadScreen.key` a switch. 39 specs.
5. `Assets` (35 fields handed to 24 classes) is gone: `AssetLoader` returns `Pictures`, `Tables`, `Strings`,
   `CampaignArt`, `FactoryArt` and a `PictureStore` (WSA pictures loaded when wanted), every part taking only the
   field it uses. A latent race found and closed: the welcome's view can be from the tick before the join, so its
   players list lacks the house; `Battle.house` falls back to the welcome's own house until the state lists the
   player (the yard was not selected on a fresh server's first load, with the old code too).
6. The module-level `Facings` are one `UnitFacings`; `UnitEntity.show`'s chain is `UnitLooks`, a table from a
   unit type to its look (`WormLook`, `AirLook`, `RocketLook`, `InfantryLook`, `VehicleLook`, `SingleLook`, the
   ground ones on `GroundLook`), the worm's tint made once by `HouseColours`; `Widgets.rect` a switch;
   `ModalScreen` keeps its own pointer from the moves the engine passes it; `Display.current` and `next` answer
   for the window. 43 specs.

## Tenkai from the client, two passes (03i, 2026-10-14)

The client uses 24 of Tenkai's classes (`GameEngine`, `GameClient`, `ServerFinder`, `ServerConfig`, `StateDiff`
on the server side, the Indexed family, `TiledScene`, `Shroud`, `Minimap`, `Marks`, `Trails`, `Shake`, `Entity`,
`Roster`, `Facings`, `CommandList`, `Screen`, `Hotspots`, `Dissolve`, `MessageLine`, `MessageQueue`,
`RollingCounter`, `SoundBoard`). Folded into `lib/`, each with a spec and docs, behaviour-neutral, the build check,
both round trips and the tab on 8064 unchanged:

- First pass (479 specs passing): `GameEngine.pointAt(event)` (the mouse event to game coordinates, which the client
  copied because the engine's events are deferred) and a `wheel` event the engine triggers when it neither pans nor
  zooms; `Hotspots` taking a `box` (or a function returning one) and `Hotspots.inside`, the three `inside`
  helpers gone; `IndexedSurface.outline` (edges, a second colour for the bottom and right) for `PanelArt.outline`,
  the factory window's `rect` and the screen border's `ring`; the dead client-side shot flight out of
  `Explosions`; `Autotile` in `lib/` (a run of 16 pieces by four neighbours; the 47-piece and 256-entry blob forms
  as tables) with `GroundTiles` and `WallPieces` as its two tables, the wall table checked against every
  neighbour pattern.
- Second pass, after 03j (486 specs passing): `GameClient.connect(socket)` (from Dune's `Connection`: a client made
  before the page has found its server, its callbacks in its options); `Page` (from Dune's `Browser`: the page's
  globals as one object); `Buttons` (from Dune's `WindowButtons`); `Screen.pointer` (seeded by
  `GameEngine.showScreen`, kept by `mouseMove`). J resolved without a change: `Input` answers for an unbound key
  by its code, so `Keyboard` asks `pressed('KeyM')` and `DuneClient` binds no letters.
- Looked at and left with Dune II as its own: the server's `Logger` (Tenkai's lacks the stream output and repeat
  suppression a long server needs), `MentatSpeech.split` (the original's own sentence splitting), `Selection`,
  `HouseColours`, `UnitSprites`, `MapCanvases`, `Radar`, the loading, the server machinery (Tenkai owns none),
  `Battle`, `Orders`, `Interaction`, `HoldPolicy`, `UnitLooks`, `FactoryOffer`, `HintPolicy`, the asset bundles,
  `PictureStore`.
