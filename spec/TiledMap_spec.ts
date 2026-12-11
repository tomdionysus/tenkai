import { describe, it, expect } from 'vitest'
import { stub } from './helpers/spies.ts'
import TiledMap from '../lib/TiledMap.ts'
import type { TiledLayerData, TiledMapData } from '../lib/TiledMap.ts'
import TiledSheet from '../lib/TiledSheet.ts'
import TiledScene from '../lib/TiledScene.ts'

const H = 0x80000000
const V = 0x40000000
const D = 0x20000000

const picture = (name: string) => ({ element: stub<HTMLImageElement>({ name, width: 100, height: 100 }) })
const image = (file: string) => picture(file)

const tiles = (data: number[] | string, more: Partial<TiledLayerData> = {}): TiledLayerData => ({ type: 'tilelayer', name: 'tiles', data, ...more })

// Two tilesets: a grid of 16 x 16 with a margin and spacing, and pictures of their own sizes
const map = (layers: TiledLayerData[], more: Partial<TiledMapData> = {}): TiledMapData => ({
  orientation: 'orthogonal',
  width: 2,
  height: 2,
  tilewidth: 16,
  tileheight: 16,
  layers,
  tilesets: [
    {
      firstgid: 1,
      name: 'ground',
      image: 'ground.png',
      tilewidth: 16,
      tileheight: 16,
      columns: 4,
      margin: 1,
      spacing: 2,
      tiles: [{ id: 1, type: 'wall', properties: [{ name: 'solid', value: true }] }]
    },
    {
      firstgid: 9,
      name: 'trees',
      tilewidth: 32,
      tileheight: 48,
      columns: 0,
      tileoffset: { x: 3, y: 2 },
      tiles: [{ id: 0, image: 'oak.png', imagewidth: 32, imageheight: 48 }, { id: 4, image: 'bush.png', imagewidth: 20, imageheight: 10 }]
    }
  ],
  ...more
})

// A context that says where each picture's corners went: its top left, top right and bottom left
class Plotter {
  drawn: Array<{ name: string, source: number[], corners: number[][] }> = []
  m = [1, 0, 0, 1, 0, 0]
  saved: number[][] = []
  save () { this.saved.push(this.m) }
  restore () { this.m = this.saved.pop()! }
  translate (x: number, y: number) { this.transform(1, 0, 0, 1, x, y) }
  transform (a: number, b: number, c: number, d: number, e: number, f: number) {
    const m = this.m
    this.m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]]
  }

  drawImage (picture: { name: string }, sx: number, sy: number, sw: number, sh: number, x: number, y: number, w: number, h: number) {
    const m = this.m
    const at = (px: number, py: number) => [m[0] * px + m[2] * py + m[4] + 0, m[1] * px + m[3] * py + m[5] + 0]
    this.drawn.push({ name: picture.name, source: [sx, sy, sw, sh], corners: [at(x, y), at(x + w, y), at(x, y + h)] })
  }
}

const plot = (sheet: TiledSheet, tile: [number, number], x = 0, y = 0) => {
  const context = new Plotter()
  sheet.draw(stub<CanvasRenderingContext2D>(context), tile, x, y)
  return context.drawn
}

describe('TiledMap', () => {
  it('should read the size, the properties and the layers, from the bottom', () => {
    const m = new TiledMap(map([tiles([1, 2, 0, 3], { name: 'floor' }), { type: 'imagelayer', name: 'sky' }, tiles([0, 0, 9, 0], { name: 'trees' })], { properties: [{ name: 'music', value: 'cave' }] }), { image })

    expect(m.size).toEqual([2, 2])
    expect(m.properties).toEqual({ music: 'cave' })
    expect(m.names).toEqual(['floor', 'sky', 'trees'])
    expect(m.layers).toEqual({ 0: [[[1, 0], [2, 0]], [null, [3, 0]]], 2: [[null, null], [[9, 0], null]] })
  })

  it('should read the flips from the top bits of a tile\'s number', () => {
    const m = new TiledMap(map([tiles([H + 1, V + 1, D + 1, H + V + D + 9])]), { image })
    expect(m.layers[0]).toEqual([[[1, TiledSheet.HORIZONTAL], [1, TiledSheet.VERTICAL]], [[1, TiledSheet.DIAGONAL], [9, 7]]])
  })

  it('should read a layer in base64', () => {
    const bytes = new Uint8Array(16)
    const view = new DataView(bytes.buffer)
    for (const [i, n] of [1, 0, H + 2, 9].entries()) view.setUint32(i * 4, n, true)
    const m = new TiledMap(map([tiles(btoa(String.fromCharCode(...bytes)))]), { image })
    expect(m.layers[0]).toEqual([[[1, 0], null], [[2, TiledSheet.HORIZONTAL], [9, 0]]])
  })

  it('should say what a tile is from its tileset, and from its layer', () => {
    const m = new TiledMap(map([tiles([1, 2, 0, 0]), tiles([0, 0, 1, 0], { properties: [{ name: 'solid', value: true }] })]), { image })
    expect(m.sheet.info([2, 0])).toMatchObject({ type: 'wall', solid: true, flat: true })
    expect(m.sheet.info([2, TiledSheet.HORIZONTAL]).solid).toBe(true)
    expect(m.layers[1][1][0]).toEqual([1, 0, { solid: true }])

    const scene = new TiledScene({ sheet: m.sheet, layers: m.layers, size: m.size })
    expect([scene.isSolid(0, 0), scene.isSolid(1, 0), scene.isSolid(0, 1), scene.isSolid(1, 1)]).toEqual([false, true, true, false])
    expect([scene.isSolid(-1, 0), scene.isSolid(2, 0), scene.isSolid(0, 2)]).toEqual([true, true, true])
  })

  it('should keep a hidden layer\'s tiles without drawing them, and read a group\'s layers with what it says', () => {
    const m = new TiledMap(map([{ type: 'group', name: 'walls', visible: false, properties: [{ name: 'solid', value: true }], layers: [tiles([1, 0, 0, 0], { name: 'inner' })] }]), { image })
    expect(m.names).toEqual(['inner'])
    expect(m.layers[0][0][0]).toEqual([1, TiledSheet.HIDDEN, { solid: true }])
    expect(plot(m.sheet, [1, TiledSheet.HIDDEN])).toEqual([])
    expect(new TiledScene({ sheet: m.sheet, layers: m.layers, size: m.size }).isSolid(0, 0)).toBe(true)
  })

  it('should read the objects, moved with their layer', () => {
    const m = new TiledMap(map([{
      type: 'objectgroup',
      name: 'things',
      offsetx: 10,
      offsety: 20,
      objects: [
        { id: 1, name: 'start', type: 'spawn', x: 5, y: 6, rotation: 90, properties: [{ name: 'facing', value: 'up' }] },
        { id: 2, x: 0, y: 0, polygon: [{ x: 0, y: 0 }, { x: 8, y: 0 }, { x: 8, y: 8 }], visible: false },
        { id: 3, x: 0, y: 16, width: 16, height: 16, gid: H + 2 }
      ]
    }]), { image })
    expect(m.objects[0]).toEqual({ id: 1, name: 'start', type: 'spawn', layer: 'things', x: 15, y: 26, width: 0, height: 0, rotate: Math.PI / 2, visible: true, ellipse: false, polygon: null, polyline: null, text: null, tile: null, properties: { facing: 'up' } })
    expect(m.objects[1]).toMatchObject({ name: '', type: '', visible: false, polygon: [[0, 0], [8, 0], [8, 8]] })
    expect(m.objects[2].tile).toEqual([2, TiledSheet.HORIZONTAL])
  })

  it('should take a tileset in a file of its own, and say which is missing', () => {
    const data = map([tiles([5, 0, 0, 0])], { tilesets: [{ firstgid: 5, source: 'ground.tsj' }] })
    const ground = { image: 'ground.png', tilewidth: 16, tileheight: 16, columns: 4, tiles: [{ id: 0, properties: [{ name: 'solid', value: true }] }] }
    const m = new TiledMap(data, { image, tilesets: { 'ground.tsj': ground } })
    expect(m.sheet.info([5, 0]).solid).toBe(true)
    expect(() => new TiledMap(data, { image })).toThrow(/ground\.tsj/)
  })

  it('should refuse what it cannot read', () => {
    expect(() => new TiledMap(map([], { orientation: 'isometric' }), { image })).toThrow(/isometric/)
    expect(() => new TiledMap(map([], { infinite: true }), { image })).toThrow(/infinite/i)
    expect(() => new TiledMap(map([tiles('AAAA', { compression: 'zlib' })]), { image })).toThrow(/compressed/)
    expect(() => new TiledMap(map([{ type: 'objectgroup', name: 'o', objects: [{ id: 7, x: 0, y: 0, template: 'a.tj' }] }]), { image })).toThrow(/template/)
  })
})

describe('TiledSheet', () => {
  const sheet = new TiledMap(map([]), { image }).sheet

  it('should draw a tile from its tileset\'s grid, with its margin and spacing', () => {
    expect(plot(sheet, [6, 0], 100, 200)).toEqual([{ name: 'ground.png', source: [19, 19, 16, 16], corners: [[100, 200], [116, 200], [100, 216]] }])
  })

  it('should stand a larger tile on the bottom left of its cell, with the tileset\'s offset', () => {
    expect(sheet.bounds([9, 0])).toEqual([3, -30, 35, 18])
    expect(plot(sheet, [9, 0], 100, 200)).toEqual([{ name: 'oak.png', source: [0, 0, 32, 48], corners: [[103, 170], [135, 170], [103, 218]] }])
    expect(plot(sheet, [13, 0])[0].source).toEqual([0, 0, 20, 10])
  })

  it('should reach as far as its tiles do, turned ones too', () => {
    expect(sheet.reach).toEqual([0, -30, 51, 18])
  })

  it('should flip and turn a tile as the editor does', () => {
    const corners = (how: number) => plot(sheet, [1, how])[0].corners
    const { DIAGONAL, HORIZONTAL, VERTICAL } = TiledSheet
    // Where the picture's top left, top right and bottom left go
    expect(corners(HORIZONTAL)).toEqual([[16, 0], [0, 0], [16, 16]])
    expect(corners(VERTICAL)).toEqual([[0, 16], [16, 16], [0, 0]])
    expect(corners(DIAGONAL)).toEqual([[0, 0], [0, 16], [16, 0]])
    // A quarter turn clockwise, and one the other way
    expect(corners(DIAGONAL | HORIZONTAL)).toEqual([[16, 0], [16, 16], [0, 0]])
    expect(corners(DIAGONAL | VERTICAL)).toEqual([[0, 16], [0, 0], [16, 16]])
  })

  it('should turn a tile that is not square within its bounds', () => {
    expect(sheet.bounds([9, TiledSheet.DIAGONAL])).toEqual([3, -14, 51, 18])
    expect(plot(sheet, [9, TiledSheet.DIAGONAL])[0].corners).toEqual([[3, -14], [3, 18], [51, -14]])
  })

  it('should draw nothing for a number no tileset has', () => {
    expect(plot(sheet, [0, 0])).toEqual([])
    expect(plot(sheet, [10, 0])).toEqual([])
  })
})
