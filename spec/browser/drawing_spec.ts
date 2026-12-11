import { describe, it, expect } from 'vitest'
import Entity from '../../lib/Entity.ts'
import Scene from '../../lib/Scene.ts'
import Sheet from '../../lib/Sheet.ts'
import BitmapFont from '../../lib/BitmapFont.ts'
import IndexedScene from '../../lib/IndexedScene.ts'
import IndexedSurface from '../../lib/IndexedSurface.ts'
import Palette from '../../lib/Palette.ts'
import TiledMap from '../../lib/TiledMap.ts'
import TiledScene from '../../lib/TiledScene.ts'
import WebGLScene from '../../lib/WebGLScene.ts'
import { blank, blocks, pixel, RED, GREEN, BLUE, WHITE, CLEAR } from './page.ts'

// One tile of four colours, so that which way up it is drawn can be told
const CORNERS = [[RED, GREEN], [BLUE, WHITE]]

// The colours in the middle of each quarter of a square drawn at x, y
const quarters = (canvas: HTMLCanvasElement, x: number, y: number, size: number) => {
  const near = Math.floor(size / 4)
  const far = Math.floor(size * 3 / 4)
  return [[pixel(canvas, x + near, y + near), pixel(canvas, x + far, y + near)], [pixel(canvas, x + near, y + far), pixel(canvas, x + far, y + far)]]
}

describe('Drawing on a real canvas', () => {
  it('draws an entity by its anchor, turned, flipped and scaled about it', () => {
    const { canvas, context } = blank(100, 100)
    const scene = new Scene()
    const entity = scene.addEntity('e', new Entity({ image: blocks(CORNERS, 8), anchor: [8, 8], x: 50, y: 50 }))
    const draw = () => {
      context.clearRect(0, 0, 100, 100)
      scene.draw(context)
    }
    draw()
    expect(quarters(canvas, 42, 42, 16)).toEqual(CORNERS)
    expect(pixel(canvas, 41, 50)).toEqual(CLEAR)
    entity.flipX = true
    draw()
    expect(quarters(canvas, 42, 42, 16)).toEqual([[GREEN, RED], [WHITE, BLUE]])
    entity.flipX = false
    entity.rotate = Math.PI / 2
    draw()
    expect(quarters(canvas, 42, 42, 16)).toEqual([[BLUE, RED], [WHITE, GREEN]])
    entity.rotate = 0
    entity.scale = 2
    draw()
    expect(quarters(canvas, 34, 34, 32)).toEqual(CORNERS)
  })

  it('finds the entity whose colour is under each point', () => {
    const { canvas, context } = blank(120, 120)
    const scene = new Scene({ x: 10, y: 5, scale: 1.5 })
    const add = (name: string, colour: number[], options: object) => scene.addEntity(name, new Entity({ image: blocks([[colour]], 20), anchor: [10, 10], ...options }))
    const colours = new Map([
      // Its edges on whole pixels of the canvas: on the middle of one, either answer would do
      [add('red', RED, { x: 24, y: 24, z: 1 }), RED],
      [add('green', GREEN, { x: 35, y: 30, z: 2, rotate: 0.6 }), GREEN],
      [add('blue', BLUE, { x: 45, y: 45, z: 0, scale: 1.4, rotate: -0.3 }), BLUE]
    ])
    scene.draw(context)
    let seen = 0
    for (let y = 2; y < 120; y += 5) {
      for (let x = 2; x < 120; x += 5) {
        // A pixel on an edge is of two colours: only whole ones are compared
        const colour = pixel(canvas, x, y)
        if (![RED, GREEN, BLUE, CLEAR].some((c) => String(c) === String(colour))) continue
        const found = scene.entityAt(...scene.toLocal(x + 0.5, y + 0.5))
        expect(found ? colours.get(found) : CLEAR, x + ', ' + y).toEqual(colour)
        if (found) seen++
      }
    }
    expect(seen).toBeGreaterThan(50)
  })

  it('takes nothing from a tile beside the one drawn', () => {
    const { canvas, context } = blank(40, 40)
    const sheet = new Sheet({ image: blocks([[RED, GREEN, BLUE]], 16), tileWidth: 16, tileHeight: 16 })
    sheet.draw(context, [1, 0], 4, 4)
    expect(pixel(canvas, 4, 4)).toEqual(GREEN)
    expect(pixel(canvas, 19, 19)).toEqual(GREEN)
    expect(pixel(canvas, 3, 4)).toEqual(CLEAR)
    expect(pixel(canvas, 20, 19)).toEqual(CLEAR)
  })

  it('turns and flips a map\'s tiles as the Tiled editor does', () => {
    const H = 0x80000000
    const V = 0x40000000
    const D = 0x20000000
    const turns = [0, H, V, D, H + V, H + D, V + D, H + V + D]
    const map = new TiledMap({
      orientation: 'orthogonal',
      width: 8,
      height: 1,
      tilewidth: 16,
      tileheight: 16,
      layers: [{ type: 'tilelayer', name: 'tiles', data: turns.map((turn) => turn + 1) }],
      tilesets: [{ firstgid: 1, name: 't', image: 't.png', tilewidth: 16, tileheight: 16, columns: 1 }]
    }, { image: () => blocks(CORNERS, 8) })
    const { canvas, context } = blank(128, 16)
    new TiledScene({ sheet: map.sheet, layers: map.layers, size: map.size }).draw(context)
    turns.forEach((turn, i) => {
      // The editor's order: across the diagonal, then left to right, then top to bottom
      let want = CORNERS
      if (turn & D) want = [[want[0][0], want[1][0]], [want[0][1], want[1][1]]]
      if (turn & H) want = want.map((row) => [...row].reverse())
      if (turn & V) want = [...want].reverse()
      expect(quarters(canvas, i * 16, 0, 16), 'turn ' + i).toEqual(want)
    })
  })

  it('writes in the colour asked for, and leaves an outline as it is', () => {
    const { canvas, context } = blank(20, 10)
    const font = new BitmapFont({ image: blocks([[WHITE, BLUE], [WHITE, CLEAR]], 2), cellWidth: 4, cellHeight: 4, characters: 'A' })
    font.draw(context, 'AA', 2, 2, { colour: '#ff0000' })
    for (const x of [2, 6]) {
      expect(pixel(canvas, x, 2)).toEqual(RED)
      expect(pixel(canvas, x + 2, 2)).toEqual(BLUE)
      expect(pixel(canvas, x + 2, 4)).toEqual(CLEAR)
    }
  })

  it('shows a surface through its palette, and follows a change of colour', () => {
    const { canvas, context } = blank(8, 8)
    const surface = new IndexedSurface({ width: 8, height: 8 })
    surface.fill(2, 2, 3, 3, 1)
    const palette = new Palette({ colors: [0, 0, 255, 255, 0, 0] })
    const scene = new IndexedScene({ surface, palette })
    scene.draw(context)
    expect([pixel(canvas, 1, 1), pixel(canvas, 2, 2), pixel(canvas, 5, 5)]).toEqual([BLUE, RED, BLUE])
    palette.set(1, 0, 255, 0)
    scene.draw(context)
    expect(pixel(canvas, 4, 4)).toEqual(GREEN)
  })

  it('draws WebGL under the scene\'s entities, the right way up', () => {
    const { canvas, context } = blank(40, 40)
    const scene = new WebGLScene({
      width: 20,
      height: 20,
      x: 10,
      y: 10,
      render: (gl: WebGL2RenderingContext) => {
        gl.clearColor(0, 0, 1, 1)
        gl.clear(gl.COLOR_BUFFER_BIT)
        // The top half, as WebGL counts from the bottom
        gl.enable(gl.SCISSOR_TEST)
        gl.scissor(0, 10, 20, 10)
        gl.clearColor(1, 0, 0, 1)
        gl.clear(gl.COLOR_BUFFER_BIT)
        gl.disable(gl.SCISSOR_TEST)
      }
    })
    scene.addEntity('e', new Entity({ image: blocks([[GREEN]], 4), x: 0, y: 0 }))
    scene.draw(context)
    expect(scene.gl).toBeInstanceOf(WebGL2RenderingContext)
    expect([pixel(canvas, 11, 11), pixel(canvas, 20, 15), pixel(canvas, 20, 25), pixel(canvas, 5, 5)]).toEqual([GREEN, RED, BLUE, CLEAR])
  })
})
