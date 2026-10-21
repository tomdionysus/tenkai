import { describe, it, expect } from 'vitest'
import IndexedScreen from '../lib/IndexedScreen.ts'
import Palette from '../lib/Palette.ts'
import HeadlessCanvas from '../lib/HeadlessCanvas.ts'
import type IndexedSurface from '../lib/IndexedSurface.ts'
import { stub } from './helpers/spies.ts'

describe('IndexedScreen', () => {
  const palette = new Palette({ size: 4 })

  it('should own a surface of its size shown through its palette, painted afresh before each drawing', () => {
    let painted = 0
    class Window extends IndexedScreen {
      paint (surface: IndexedSurface) {
        painted++
        surface.set(1, 1, 3)
      }
    }
    const w = new Window({ width: 8, height: 4, palette, transparent: true, modal: true, createCanvas: (width, height) => stub<HTMLCanvasElement>(new HeadlessCanvas(width, height)) })
    expect([w.surface.width, w.surface.height, w.surface.transparent]).toEqual([8, 4, true])
    expect(w.palette).toBe(palette)
    expect(w.modal).toBe(true)
    w.draw(stub<CanvasRenderingContext2D>(new HeadlessCanvas(8, 4).getContext('2d')))
    w.draw(stub<CanvasRenderingContext2D>(new HeadlessCanvas(8, 4).getContext('2d')))
    expect(painted).toEqual(2)
    expect(w.surface.get(1, 1)).toEqual(3)
    const other = new Palette({ size: 4 })
    w.palette = other
    expect(w.picture.palette).toBe(other)
  })
})

describe('IndexedScreen regions', () => {
  it('should give its scene the regions', () => {
    const regions = [{ from: 0, to: 8, palette: new Palette({ size: 2 }) }]
    const screen = new IndexedScreen({ width: 8, height: 8, palette: new Palette({ size: 2 }), regions, createCanvas: () => stub<HTMLCanvasElement>(new HeadlessCanvas()) })
    expect(screen.picture.regions).toBe(regions)
  })
})
