// The game's windows by name (the original's descriptors' names in screens.json), each a maker given the Gui.

import { EngineeringWindow } from './EngineeringWindow.js'
import { DemolishWindow } from './DemolishWindow.js'
import { FundsWindow } from './FundsWindow.js'
import { SavesScreen } from './SavesScreen.js'
import { ShipInventoryWindow } from './ShipInventoryWindow.js'
import { ShipOrdersWindow } from './ShipOrdersWindow.js'
import { ShipStatusWindow } from './ShipStatusWindow.js'
import { FleetsWindow } from './FleetsWindow.js'
import { ShipYardWindow } from './ShipYardWindow.js'
import { ShipYardQueueWindow } from './ShipYardQueueWindow.js'
import { SpaceDockWindow } from './SpaceDockWindow.js'
import { WeaponeeringWindow } from './WeaponeeringWindow.js'
import { MissileControlWindow } from './MissileControlWindow.js'
import { SatelliteWindow } from './SatelliteWindow.js'
import { CommandCentreWindow } from './CommandCentreWindow.js'
import { OreTransportationWindow } from './OreTransportationWindow.js'
import { OreTeleporterWindow } from './OreTeleporterWindow.js'
import { ColonySummaryWindow } from './ColonySummaryWindow.js'
import { BuildingCountsWindow } from './BuildingCountsWindow.js'
import { PowerFailuresWindow } from './PowerFailuresWindow.js'
import { StorageWindow } from './StorageWindow.js'
import { GeologicalSurveyWindow } from './GeologicalSurveyWindow.js'
import { ScoutSpyReportWindow } from './ScoutSpyReportWindow.js'
import { BlueprintsWindow } from './BlueprintsWindow.js'
import { QuickSelectionWindow } from './QuickSelectionWindow.js'
import { GravityNullifierWindow } from './GravityNullifierWindow.js'
import { AsteroidEnginesWindow } from './AsteroidEnginesWindow.js'

export const WINDOWS = {
  engineering: (gui) => new EngineeringWindow({ gui }),
  demolish: (gui) => new DemolishWindow({ gui }),
  colonyAnalysis: (gui) => new FundsWindow({ gui }),
  saves: (gui) => new SavesScreen({ gui }),
  shipInventory: (gui) => new ShipInventoryWindow({ gui }),
  shipOrders: (gui) => new ShipOrdersWindow({ gui }),
  shipStatus: (gui) => new ShipStatusWindow({ gui }),
  fleets: (gui) => new FleetsWindow({ gui }),
  shipYard: (gui) => new ShipYardWindow({ gui }),
  shipYardQueue: (gui) => new ShipYardQueueWindow({ gui }),
  spaceDock: (gui) => new SpaceDockWindow({ gui }),
  weaponeering: (gui) => new WeaponeeringWindow({ gui }),
  missileControl: (gui) => new MissileControlWindow({ gui }),
  satelliteConstruction: (gui) => new SatelliteWindow({ gui }),
  commandCentre: (gui) => new CommandCentreWindow({ gui }),
  oreTransportation: (gui) => new OreTransportationWindow({ gui }),
  oreTeleporter: (gui) => new OreTeleporterWindow({ gui }),
  colonySummary: (gui) => new ColonySummaryWindow({ gui }),
  buildingCounts: (gui) => new BuildingCountsWindow({ gui }),
  powerFailures: (gui) => new PowerFailuresWindow({ gui }),
  storage: (gui) => new StorageWindow({ gui }),
  geologicalSurvey: (gui) => new GeologicalSurveyWindow({ gui }),
  scoutSpyReport: (gui) => new ScoutSpyReportWindow({ gui }),
  blueprints: (gui) => new BlueprintsWindow({ gui }),
  quickSelection: (gui) => new QuickSelectionWindow({ gui }),
  gravityNullifier: (gui) => new GravityNullifierWindow({ gui }),
  asteroidEngines: (gui) => new AsteroidEnginesWindow({ gui })
}
