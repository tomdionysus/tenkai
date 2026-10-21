import { describe, it, expect } from 'vitest'
import { Widgets } from '../src/Widgets.ts'
import { Layout } from '../src/Layout.ts'
import type { WidgetsOptions } from '../src/Widgets.ts'
import { stub } from './support/stub.ts'

describe('Widgets', () => {
  const table = stub<WidgetsOptions['table']>({
    1: { x: 8, y: 2, width: 48, height: 12 },
    3: { x: 256, y: 44, width: 64, height: 82 },
    39: { x: 0, y: 40, width: 240, height: 4 },
    40: { x: 236, y: 40, width: 4, height: 160 },
    41: { x: 0, y: 40, width: 4, height: 160 },
    42: { x: 0, y: 196, width: 240, height: 4 },
    43: { x: 0, y: 40, width: 240, height: 160 },
    44: { x: 256, y: 136, width: 64, height: 64 }
  })

  it('should keep the original places in a 320 x 200 window', () => {
    const layout = new Layout()
    const w = new Widgets({ table, layout })
    expect(w.rect(Widgets.MENTAT)).toEqual({ x: 8, y: 2, width: 48, height: 12 })
    expect(w.rect(Widgets.NAME)).toEqual({ x: 256, y: 44, width: 64, height: 82 })
    expect(w.rect(Widgets.RADAR)).toEqual({ x: 256, y: 136, width: 64, height: 64 })
    expect(w.rect(Widgets.MAP)).toEqual(layout.map)
    expect(w.rect(99)).toEqual({ x: 0, y: 0, width: 0, height: 0 })
  })

  it('should keep the sidebar against the right edge and the radar in the bottom corner of a larger window', () => {
    const layout = new Layout().resize(640, 400)
    const w = new Widgets({ table, layout })
    expect(w.rect(Widgets.MENTAT)).toEqual({ x: 8, y: 2, width: 48, height: 12 })
    expect(w.rect(Widgets.NAME)).toEqual({ x: 576, y: 44, width: 64, height: 82 })
    expect(w.rect(Widgets.RADAR)).toEqual({ x: 576, y: 336, width: 64, height: 64 })
    expect(w.rect(Widgets.SCROLL_UP)).toEqual({ x: 0, y: 40, width: 640, height: 4 })
    expect(w.rect(Widgets.SCROLL_RIGHT)).toEqual({ x: 636, y: 40, width: 4, height: 360 })
    expect(w.rect(Widgets.SCROLL_LEFT)).toEqual({ x: 0, y: 40, width: 4, height: 360 })
    expect(w.rect(Widgets.SCROLL_DOWN)).toEqual({ x: 0, y: 396, width: 640, height: 4 })
  })
})
