import { describe, it, expect, beforeEach } from 'vitest'
import { AssetLoader } from '../src/AssetLoader.ts'
import type { IndexedSurface, Page } from '../../../index.ts'

describe('AssetLoader', () => {
  let asked: string[]
  let images: string[]
  let fixtures: Record<string, unknown>
  let loader: AssetLoader
  // A sheet's surface as the loader reads it from its image (here the image is its own surface)
  const sheet = (image: HTMLImageElement) => image as unknown as IndexedSurface
  const surface = (width: number, height: number) => ({ width, height, pixels: new Int16Array(width * height), transparent: true })

  beforeEach(() => {
    asked = []
    images = []
    fixtures = {
      'data/frames.json': [{ x: 0, y: 0, w: 2, h: 2, dx: 0, dy: 0 }],
      'data/decks.json': ['deck'],
      'data/deck-palettes.json': [['000']],
      'data/screen-colours.json': { sprites: ['fff'], other: ['123'] },
      'data/fonts.json': { fonts: [{ place: '9000', name: 'n', height: 1, glyphs: { 65: { sheet: { x: 0, y: 0, w: 1, h: 1 } } } }], inks: [] },
      'data/stars.json': [[1, 2]],
      'data/sounds.json': { effects: {} },
      'data/panel.json': { glyphs: [{ x: 0, y: 0, w: 1, h: 1 }], pictures: [] }
    }
    // A browser whose json(path) resolves the fixture at that path, and whose image(path) gives a sheet's surface
    const browser = {
      json: (path: string) => { asked.push(path); return Promise.resolve(fixtures[path]) },
      image: (path: string) => { images.push(path); return Promise.resolve(surface(16, 16)) }
    }
    // The fake stands in for the page
    loader = new AssetLoader({ browser: browser as unknown as Page, sheet })
  })

  it('should load every layout and every picture sheet from the data folder', async () => {
    await loader.load()
    expect(asked.sort()).toEqual(Object.keys(fixtures).sort())
    expect(images.sort()).toEqual(['frames', 'tiles', 'overlays', 'panel', 'font-n'].map((n) => 'data/pictures/' + n + '.index.png').sort())
  })

  it('should give the sheets cut and the rest by name, the sprites\' colours from the screen\'s', async () => {
    const assets = await loader.load()
    expect(assets.pictures.frames.length).toBe(1)
    expect(assets.pictures.glyph('n', 65)!.width).toBe(1)
    expect(assets.spriteColours).toEqual(['fff'])
    expect(assets.stars).toEqual([[1, 2]])
  })

  it('should fail when an asset fails to load', async () => {
    loader.browser.image = () => Promise.reject(new Error('no sheet'))
    await expect(loader.load()).rejects.toThrow('no sheet')
  })
})
