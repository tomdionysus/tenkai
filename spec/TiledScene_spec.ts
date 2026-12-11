import { describe, it, expect, vi, beforeEach } from 'vitest'
import { spyObject, stub } from './helpers/spies.ts'
import TiledScene from '../lib/TiledScene.ts'
import type { TileLayer, TilePlacement } from '../lib/TiledScene.ts'
import type Scene from '../lib/Scene.ts'
import Sheet from '../lib/Sheet.ts'
import Entity from '../lib/Entity.ts'
import ContextMock2D from './mocks/ContextMock2D.ts'

describe('TiledScene', () => {
  it('should allow New', () => {
    var x1 = new TiledScene()
    var x2 = new TiledScene()

    expect(x1).not.toBe(x2)
  })

  it('should have the correct defaults', () => {
    var x1 = new TiledScene()

    expect(x1.tileWidth).toEqual(32)
    expect(x1.tileHeight).toEqual(32)
    expect(x1.perspectiveMode).toEqual(TiledScene.PERSPECTIVE_OVERHEAD)
  })

  describe('draw', () => {
    var x1: TiledScene, context: CanvasRenderingContext2D
    beforeEach(() => {
      x1 = new TiledScene({ asset: { element: stub<HTMLImageElement>({ width: 'WIDTH', height: 'HEIGHT' }) } })
      context = stub<CanvasRenderingContext2D>(new ContextMock2D())
    })

    it('should return immediately if visible is false', () => {
      x1.visible = false
      x1.draw(context)
      expect(context.save).not.toHaveBeenCalled()
    })

    it('should call context save, tranlate, scale, rotate and _drawLayer with correct values', () => {
      x1.visible = true

      x1.x = 4
      x1.y = 5
      x1.scale = 6
      x1.rotate = 7
      x1.layers = { 1: stub<TileLayer>({}) }
      vi.spyOn(x1, '_drawLayer').mockImplementation(() => {})

      x1.draw(context)

      expect(context.save).toHaveBeenCalledWith()
      expect(context.translate).toHaveBeenCalledWith(4, 5)
      expect(context.scale).toHaveBeenCalledWith(6, 6)
      expect(context.rotate).toHaveBeenCalledWith(7)
      expect(context.restore).toHaveBeenCalledWith()

      expect(x1._drawLayer).toHaveBeenCalledWith(context, 1)
    })

    it('should interleave layers and child scenes by z, including scenes with no layer', () => {
      x1.visible = true
      x1.layers = { 0: [], 2: [] }
      var order: string[] = []
      var scene = (z: number) => stub<Scene>({ z, redraw: () => {}, draw: () => order.push('scene' + z) })
      x1.addScene('a', scene(1))
      x1.addScene('b', scene(2))
      x1.addScene('c', scene(-1))
      vi.spyOn(x1, 'drawScenes')
      var drawLayer = x1._drawLayer.bind(x1)
      vi.spyOn(x1, '_drawLayer').mockImplementation((ctx, z) => { order.push('layer' + z); drawLayer(ctx, z) })

      x1.draw(context)

      expect(order).toEqual(['layer-1', 'scene-1', 'layer0', 'layer1', 'scene1', 'layer2', 'scene2'])
    })
  })

  describe('_drawLayer', () => {
    var x1: TiledScene, context: CanvasRenderingContext2D, ele: HTMLImageElement
    beforeEach(() => {
      ele = stub<HTMLImageElement>({ width: 'WIDTH', height: 'HEIGHT' })
      x1 = new TiledScene({ asset: { element: ele } })
      context = stub<CanvasRenderingContext2D>(new ContextMock2D())
    })

    it('should not call drawImage if layer does not exist', () => {
      x1.visible = true

      x1.sheet = new Sheet({ image: x1.sheet.image, tileWidth: 16, tileHeight: 32 })

      x1.x = 4
      x1.y = 5
      x1.scale = 6
      x1.rotate = 7
      x1.layers = { 1: [[[0, 1], [1, 1], [2, 1], null], []] }

      x1._drawLayer(context, 2)

      expect(context.drawImage).not.toHaveBeenCalled()
    })

    it('should call drawImage repeatedly with correct values', () => {
      x1.visible = true

      x1.sheet = new Sheet({ image: x1.sheet.image, tileWidth: 16, tileHeight: 32 })

      x1.x = 4
      x1.y = 5
      x1.scale = 6
      x1.rotate = 7
      x1.layers = { 1: [[[0, 1], [1, 1], [2, 1], null], []] }

      x1._drawLayer(context, 1)

      expect(context.drawImage).toHaveBeenCalledWith(ele, 0, 32, 16, 32, 0, 0, 16, 32)
      expect(context.drawImage).toHaveBeenCalledWith(ele, 16, 32, 16, 32, 16, 0, 16, 32)
      expect(context.drawImage).toHaveBeenCalledWith(ele, 32, 32, 16, 32, 32, 0, 16, 32)
    })

    it('should draw the subscenes for the layer', () => {
      x1.layers = { 1: [] }
      vi.spyOn(x1, 'drawScenes').mockImplementation(() => {})

      x1._drawLayer(context, 1)

      expect(x1.drawScenes).toHaveBeenCalledWith(context, 1)
    })
  })

  describe('depth', () => {
    // A chair: its back drawn in row 3 but standing in row 4 with its seat; tiles 64 px
    var sheet: Sheet, room: TiledScene, context: CanvasRenderingContext2D, drawn: string[]
    beforeEach(() => {
      sheet = new Sheet({
        image: stub<HTMLImageElement>({ width: 640, height: 640 }),
        tileWidth: 64,
        tileHeight: 64,
        tiles: {
          '0,0': { flat: true },
          '1,0': { flat: true, elevation: 4 },
          '2,0': { elevation: 48, stand: 1 },
          '2,1': { elevation: 24, solid: true }
        }
      })
      room = new TiledScene({
        sheet,
        perspectiveMode: TiledScene.PERSPECTIVE_DEPTH,
        layers: [
          [[[0, 0], [0, 0]], [[0, 0], [0, 0]], [[0, 0], [0, 0]], [[0, 0], [0, 0]], [[0, 0], [0, 0]], [[0, 0], [0, 0]]],
          [[], [], [[1, 0]], [[2, 0]], [[2, 1]]]
        ]
      })
      context = stub<CanvasRenderingContext2D>(new ContextMock2D())
      drawn = []
      vi.mocked(context.drawImage).mockImplementation((img, sx, sy, sw, sh, dx, dy) => drawn.push(sx + ',' + sy + '@' + dx + ',' + dy))
    })

    function catAt (y: number, elevation = 0) {
      var cat = new Entity({ sheet: new Sheet({ image: stub<HTMLImageElement>({ width: 64, height: 64 }), anchor: [32, 60] }), x: 32, y, elevation })
      cat.draw = () => drawn.push('cat')
      room.addEntity('cat', cat)
      room.draw(context)
      return drawn.filter((d) => d === 'cat' || d.startsWith('128,0') || d.startsWith('128,64'))
    }

    it('should draw flat tiles first, the floor before a rug', () => {
      room.draw(context)
      var rug = drawn.indexOf('64,0@0,128')
      expect(drawn.slice(0, 12).every((d) => d.startsWith('0,0@'))).toBe(true)
      expect(rug).toEqual(12)
    })

    it('should draw a character behind a chair hidden by it', () => {
      expect(catAt(250)).toEqual(['cat', '128,64@0,256', '128,0@0,192'])
    })

    it('should draw a character on the seat over the seat but under the back', () => {
      expect(catAt(320, 24)).toEqual(['128,64@0,256', 'cat', '128,0@0,192'])
    })

    it('should draw a character in front of the chair over it', () => {
      expect(catAt(380)).toEqual(['128,64@0,256', '128,0@0,192', 'cat'])
    })

    it('should stand a tile with a negative stand on a row above, so a character in its row is in front', () => {
      sheet.tiles['3,0'] = { elevation: 48, stand: -1 }
      room.setTile(1, 1, 4, [3, 0])
      var cat = new Entity({ sheet: new Sheet({ image: stub<HTMLImageElement>({ width: 64, height: 64 }), anchor: [32, 64] }), x: 96, y: 320 })
      cat.draw = () => drawn.push('cat')
      room.addEntity('cat', cat)
      room.draw(context)
      expect(drawn.indexOf('192,0@64,256')).toBeLessThan(drawn.indexOf('cat'))
    })

    it('should redraw changes made with setTile', () => {
      room.draw(context)
      room.setTile(1, 1, 3, [2, 0])
      drawn.length = 0
      room.draw(context)
      expect(drawn).toContain('128,0@64,192')
    })
  })

  describe('map', () => {
    var room: TiledScene
    beforeEach(() => {
      var sheet = new Sheet({ image: stub<HTMLImageElement>({ width: 128, height: 64 }), tileWidth: 64, tileHeight: 64, tiles: { '1,0': { solid: true } } })
      room = new TiledScene({ sheet, layers: { 0: [[[0, 0], [0, 0]]], 2: [[null, [1, 0, { elevation: 10 }]]] } })
    })

    it('should list the tiles in a cell, lowest layer first', () => {
      expect(room.tilesAt(1, 0)).toEqual([{ layer: 0, tile: [0, 0], overrides: null }, { layer: 2, tile: [1, 0], overrides: { elevation: 10 } }])
    })

    it('should be solid where a tile is solid, or where there are no tiles', () => {
      expect(room.isSolid(0, 0)).toBe(false)
      expect(room.isSolid(1, 0)).toBe(true)
      expect(room.isSolid(5, 5)).toBe(true)
    })

    it('should let a cell override its solidity', () => {
      room.setSolid(1, 0, false)
      expect(room.isSolid(1, 0)).toBe(false)
      room.setSolid(1, 0, null)
      expect(room.isSolid(1, 0)).toBe(true)
    })

    it('should clear all solidity overrides', () => {
      room.setSolid(1, 0, false)
      room.clearSolid()
      expect(room.isSolid(1, 0)).toBe(true)
    })

    it('should list the solid cells a rectangle is on, not those it only touches', () => {
      expect(room.solidsIn([10, 10, 64, 64])).toEqual([])
      expect(room.solidsIn([10, 10, 64.5, 64])).toEqual([[1, 0]])
      // The second row and what is off the map have no tiles
      expect(room.solidsIn([-1, 60, 70, 65])).toEqual([[-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]])
      room.setSolid(1, 0, false)
      expect(room.solidsIn([64, 0, 128, 64])).toEqual([])
    })

    it('should take a rectangle of no size as the point it is', () => {
      expect(room.solidsIn([64, 0, 64, 0])).toEqual([[1, 0]])
      expect(room.solidsIn([63, 0, 63, 0])).toEqual([])
    })

    it('should find the cell at a point', () => {
      expect(room.cellAt(70, 10)).toEqual([1, 0])
    })
  })
})

describe('TiledScene culling', () => {
  it('should draw only the cells that can be seen', () => {
    var sheet = { tileWidth: 10, tileHeight: 10, reach: [0, 0, 10, 10], draw: vi.fn(), info: () => ({}) }
    var row: TilePlacement[] = []
    for (var i = 0; i < 100; i++) row.push([0, 0])
    var layers = [[row, row, row, row, row]]
    var scene = new TiledScene({ sheet: stub<Sheet>(sheet), layers })
    var context: Record<string, unknown> = spyObject('context', ['save', 'restore', 'translate', 'scale', 'rotate'])
    context.canvas = { width: 30, height: 20 }
    context.getTransform = () => ({ a: 1, b: 0, c: 0, d: 1, e: -500, f: 0 })
    scene.draw(stub<CanvasRenderingContext2D>(context))
    // Columns 50 to 52, rows 0 and 1
    expect(sheet.draw.mock.calls.length).toEqual(6)
    expect(sheet.draw).toHaveBeenCalledWith(context, [0, 0], 500, 0)
  })

  // A 30 x 20 view of a map of 10 x 10 cells, scrolled to (x, y); where the tiles were drawn
  const seen = (sheet: Sheet, perspectiveMode: number, x: number, y: number, tile: TilePlacement = [0, 0]) => {
    const row = new Array<TilePlacement>(100).fill(tile)
    const scene = new TiledScene({ sheet, perspectiveMode, layers: [new Array<TilePlacement[]>(100).fill(row)] })
    const context: Record<string, unknown> = spyObject('context', ['save', 'restore', 'translate', 'scale', 'rotate'])
    context.canvas = { width: 30, height: 20 }
    context.getTransform = () => ({ a: 1, b: 0, c: 0, d: 1, e: -x, f: -y })
    const draw = vi.spyOn(sheet, 'draw').mockImplementation(() => {})
    scene.draw(stub<CanvasRenderingContext2D>(context))
    return draw.mock.calls.map((c) => c[2] + ',' + c[3])
  }

  it('should draw only the pieces that can be seen in depth, flat and upright', () => {
    const sheet = () => new Sheet({ tileWidth: 10, tileHeight: 10, tiles: { '1,0': { elevation: 5 } } })
    const cells = ['500,200', '510,200', '520,200', '500,210', '510,210', '520,210']
    expect(seen(sheet(), TiledScene.PERSPECTIVE_DEPTH, 500, 200)).toEqual(cells)
    expect(seen(sheet(), TiledScene.PERSPECTIVE_DEPTH, 500, 200, [1, 0])).toEqual(cells)
    // Part of a cell at each side
    expect(seen(sheet(), TiledScene.PERSPECTIVE_DEPTH, 505, 200)).toHaveLength(8)
  })

  it('should draw a tile that reaches into view from a cell that is out of it', () => {
    // 10 x 30, standing on its cell: it begins two rows above
    const tree = () => new Sheet({ tileWidth: 10, tileHeight: 10, frames: [[0, 0, 10, 30, 0, -20]] })
    for (const mode of [TiledScene.PERSPECTIVE_OVERHEAD, TiledScene.PERSPECTIVE_DEPTH]) {
      const rows = new Set(seen(tree(), mode, 500, 200).map((at) => at.split(',')[1]))
      expect(Array.from(rows)).toEqual(['200', '210', '220', '230'])
    }
  })
})
