// The full screens opened from the game's menus, by name, each made with the Gui.

import { PauseScreen } from './PauseScreen.ts'
import { OutroScreen } from './OutroScreen.ts'
import { SciTekScreen } from './SciTekScreen.ts'
import { IntelligenceScreen } from './IntelligenceScreen.ts'
import { SpyMapScreen } from './SpyMapScreen.ts'
import { VersionScreen } from './VersionScreen.ts'

export const FULL_SCREENS = {
  pause: PauseScreen,
  outro: OutroScreen,
  sciTek: SciTekScreen,
  intelligence: IntelligenceScreen,
  spyMap: SpyMapScreen,
  version: VersionScreen
}
