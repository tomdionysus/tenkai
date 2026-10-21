// The station's geometry, shared by its logic and its drawing: the projection from the world to the map picture,
// the play area on the screen, and the pace of the logic tick.

import { IsometricProjection } from '../../../index.ts'

export class Geometry {
  // The original's projection: screen x = 2(Y - X + 1024), screen y = 3072 - X - Y - Z
  static readonly projection = new IsometricProjection({ xAxis: [-2, -1], yAxis: [2, -1], origin: [2048, 3072] })

  // The play area, as on the original's screen: 256 by 128 pixels from (32, 7), the officer held 120 across and 96
  // down from its top left; the HUD (data/hud.png, the original's panel and frame) is drawn over it
  static readonly view = { x: 32, y: 7, width: 256, height: 128, focusX: 120, focusY: 96 }

  // A logic tick every 70 ms: the original's pace, about 3.5 frames of 50 a second
  static readonly tickTime = 0.07

  // The front end's palette fades run at twice the original's speed: 2 of its frames a frame (the title's fade, 81
  // of the original's frames, takes 41)
  static readonly fadeSpeed = 2
}
