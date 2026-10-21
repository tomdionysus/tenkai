// The game's windows by name (the original's descriptors' names in screens.json), each a maker given the Gui.

import { EngineeringWindow } from './EngineeringWindow.ts'
import { DemolishWindow } from './DemolishWindow.ts'
import { FundsWindow } from './FundsWindow.ts'
import { SavesScreen } from './SavesScreen.ts'
import { ShipInventoryWindow } from './ShipInventoryWindow.ts'
import { ShipOrdersWindow } from './ShipOrdersWindow.ts'
import { ShipStatusWindow } from './ShipStatusWindow.ts'
import { FleetsWindow } from './FleetsWindow.ts'
import { ShipYardWindow } from './ShipYardWindow.ts'
import { ShipYardQueueWindow } from './ShipYardQueueWindow.ts'
import { SpaceDockWindow } from './SpaceDockWindow.ts'
import { WeaponeeringWindow } from './WeaponeeringWindow.ts'
import { MissileControlWindow } from './MissileControlWindow.ts'
import { SatelliteWindow } from './SatelliteWindow.ts'
import { CommandCentreWindow } from './CommandCentreWindow.ts'
import { OreTransportationWindow } from './OreTransportationWindow.ts'
import { OreTeleporterWindow } from './OreTeleporterWindow.ts'
import { ColonySummaryWindow } from './ColonySummaryWindow.ts'
import { BuildingCountsWindow } from './BuildingCountsWindow.ts'
import { PowerFailuresWindow } from './PowerFailuresWindow.ts'
import { StorageWindow } from './StorageWindow.ts'
import { GeologicalSurveyWindow } from './GeologicalSurveyWindow.ts'
import { ScoutSpyReportWindow } from './ScoutSpyReportWindow.ts'
import { BlueprintsWindow } from './BlueprintsWindow.ts'
import { QuickSelectionWindow } from './QuickSelectionWindow.ts'
import { GravityNullifierWindow } from './GravityNullifierWindow.ts'
import { AsteroidEnginesWindow } from './AsteroidEnginesWindow.ts'
import type { Gui } from '../Gui.ts'

export const WINDOWS = {
  engineering: (gui: Gui) => new EngineeringWindow({ gui }),
  demolish: (gui: Gui) => new DemolishWindow({ gui }),
  colonyAnalysis: (gui: Gui) => new FundsWindow({ gui }),
  saves: (gui: Gui) => new SavesScreen({ gui }),
  shipInventory: (gui: Gui) => new ShipInventoryWindow({ gui }),
  shipOrders: (gui: Gui) => new ShipOrdersWindow({ gui }),
  shipStatus: (gui: Gui) => new ShipStatusWindow({ gui }),
  fleets: (gui: Gui) => new FleetsWindow({ gui }),
  shipYard: (gui: Gui) => new ShipYardWindow({ gui }),
  shipYardQueue: (gui: Gui) => new ShipYardQueueWindow({ gui }),
  spaceDock: (gui: Gui) => new SpaceDockWindow({ gui }),
  weaponeering: (gui: Gui) => new WeaponeeringWindow({ gui }),
  missileControl: (gui: Gui) => new MissileControlWindow({ gui }),
  satelliteConstruction: (gui: Gui) => new SatelliteWindow({ gui }),
  commandCentre: (gui: Gui) => new CommandCentreWindow({ gui }),
  oreTransportation: (gui: Gui) => new OreTransportationWindow({ gui }),
  oreTeleporter: (gui: Gui) => new OreTeleporterWindow({ gui }),
  colonySummary: (gui: Gui) => new ColonySummaryWindow({ gui }),
  buildingCounts: (gui: Gui) => new BuildingCountsWindow({ gui }),
  powerFailures: (gui: Gui) => new PowerFailuresWindow({ gui }),
  storage: (gui: Gui) => new StorageWindow({ gui }),
  geologicalSurvey: (gui: Gui) => new GeologicalSurveyWindow({ gui }),
  scoutSpyReport: (gui: Gui) => new ScoutSpyReportWindow({ gui }),
  blueprints: (gui: Gui) => new BlueprintsWindow({ gui }),
  quickSelection: (gui: Gui) => new QuickSelectionWindow({ gui }),
  gravityNullifier: (gui: Gui) => new GravityNullifierWindow({ gui }),
  asteroidEngines: (gui: Gui) => new AsteroidEnginesWindow({ gui })
}

/** A window's name. */
export type WindowName = keyof typeof WINDOWS

/** The window made under a name. */
export type WindowOf<N extends WindowName> = ReturnType<(typeof WINDOWS)[N]>
