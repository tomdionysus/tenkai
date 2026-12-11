import { describe, it, expect, beforeEach } from 'vitest'
import Container from '../lib/Container.ts'
import Entity from '../lib/Entity.ts'
import type { EntityOptions } from '../lib/Entity.ts'
import GameEngine from '../lib/GameEngine.ts'
import IsometricScene from '../lib/IsometricScene.ts'
import Scene from '../lib/Scene.ts'
import Sheet from '../lib/Sheet.ts'
import TiledScene from '../lib/TiledScene.ts'
import Video from '../lib/Video.ts'
import { stub } from './helpers/spies.ts'
import type { Picture } from '../lib/types.ts'

// Which entity is under a point: Container.entityAt, and what Scene, TiledScene, IsometricScene and Entity make of it
describe('entityAt', () => {
  const image = stub<Picture>({ width: 100, height: 100 })
  const sheet = new Sheet({ image, tileWidth: 20, tileHeight: 10, anchor: [10, 10] })
  // 20 by 10, standing on its place: 10 to each side of it and 10 up
  const box = (options: EntityOptions = {}) => new Entity({ sheet, ...options })
  let scene: Scene
  beforeEach(() => { scene = new Scene() })

  it('should find an entity within its tile about its anchor, the right and bottom edges not in it', () => {
    const e = scene.addEntity('e', box({ x: 100, y: 50 }))
    expect(scene.entityAt(90, 40)).toBe(e)
    expect(scene.entityAt(109.9, 49.9)).toBe(e)
    expect(scene.entityAt(110, 45)).toBeNull()
    expect(scene.entityAt(100, 50)).toBeNull()
    expect(scene.entityAt(89.9, 45)).toBeNull()
  })

  it('should find it where elevation, scale, rotation and flipping draw it', () => {
    const e = scene.addEntity('e', box({ x: 100, y: 50, elevation: 30 }))
    expect(scene.entityAt(100, 45)).toBeNull()
    expect(scene.entityAt(100, 15)).toBe(e)
    e.elevation = 0
    e.scale = 3
    expect(scene.entityAt(75, 25)).toBe(e)
    e.scale = 1
    // A quarter turn clockwise: its top is to the right
    e.rotate = Math.PI / 2
    expect(scene.entityAt(105, 42)).toBe(e)
    expect(scene.entityAt(95, 50)).toBeNull()
    e.rotate = 0
    e.anchor = [0, 10]
    expect(scene.entityAt(115, 45)).toBe(e)
    e.flipX = true
    expect(scene.entityAt(115, 45)).toBeNull()
    expect(scene.entityAt(85, 45)).toBe(e)
  })

  it('should find the one drawn last: by z, then the one added last', () => {
    const a = scene.addEntity('a', box({ z: 1 }))
    const b = scene.addEntity('b', box())
    expect(scene.entityAt(0, -5)).toBe(a)
    b.z = 1
    expect(scene.entityAt(0, -5)).toBe(b)
  })

  it('should find the one standing nearest in depth order', () => {
    scene = new Scene({ perspectiveMode: Scene.PERSPECTIVE_DEPTH })
    const near = scene.addEntity('near', box({ y: 4 }))
    scene.addEntity('far', box({ y: 0, z: 9 }))
    expect(scene.entityAt(0, -3)).toBe(near)
  })

  it('should pass over what is not drawn, its children too', () => {
    const under = scene.addEntity('under', box())
    const over = scene.addEntity('over', box())
    over.addEntity('child', box())
    over.visible = false
    expect(scene.entityAt(0, -5)).toBe(under)
    over.visible = true
    over.alpha = 0
    expect(scene.entityAt(0, -5)).toBe(under)
    scene.visible = false
    expect(scene.entityAt(0, -5)).toBeNull()
  })

  it('should find a child before its parent, where the parent carries it', () => {
    const tank = scene.addEntity('tank', box({ x: 100, y: 100, scale: 2 }))
    const turret = tank.addEntity('turret', box({ x: 30 }))
    expect(scene.entityAt(160, 90)).toBe(turret)
    expect(scene.entityAt(100, 90)).toBe(tank)
  })

  it('should find the children of an entity with no picture', () => {
    const group = scene.addEntity('group', new Entity({ x: 50 }))
    const child = group.addEntity('child', box())
    expect(scene.entityAt(50, -5)).toBe(child)
    expect(scene.entityAt(90, -5)).toBeNull()
  })

  it('should look under an entity that does not count', () => {
    const unit = scene.addEntity('unit', box())
    const mark = unit.addEntity('mark', box())
    expect(scene.entityAt(0, -5)).toBe(mark)
    expect(scene.entityAt(0, -5, (e) => e !== mark)).toBe(unit)
    expect(scene.entityAt(0, -5, () => false)).toBeNull()
  })

  it('should leave the shape to the entity', () => {
    class Ball extends Entity {
      contains (x: number, y: number): boolean { return Math.hypot(x, y) < 5 }
    }
    const ball = scene.addEntity('ball', new Ball({ x: 20, y: 20 }))
    expect(scene.entityAt(23, 23)).toBe(ball)
    expect(scene.entityAt(24, 24)).toBeNull()
  })

  it('should find a packed frame where it is drawn', () => {
    const packed = new Sheet({ image, frames: [[0, 0, 8, 8], [8, 0, 6, 4, -3, -20]] })
    const e = scene.addEntity('e', new Entity({ sheet: packed, tile: [1, 0] }))
    expect(scene.entityAt(0, -18)).toBe(e)
    expect(scene.entityAt(0, 0)).toBeNull()
    expect(scene.entityAt(0, -16)).toBeNull()
  })

  it('should find a movie by the size of its frames, once it has one', () => {
    const element = stub<HTMLVideoElement>({ readyState: 0, videoWidth: 40, videoHeight: 30 })
    const video = scene.addEntity('video', new Video({ src: 'door.mp4', element }))
    expect(scene.entityAt(30, 20)).toBeNull()
    Object.assign(element, { readyState: 2 })
    expect(scene.entityAt(30, 20)).toBe(video)
    expect(scene.entityAt(40, 20)).toBeNull()
  })

  it('should look in child scenes through their places, the highest first and under the entities', () => {
    const low = scene.addScene('low', new Scene({ x: 100, scale: 2 }))
    const high = scene.addScene('high', new Scene({ z: 1, x: 100 }))
    const a = low.addEntity('a', box())
    expect(scene.entityAt(85, -15)).toBe(a)
    const b = high.addEntity('b', box())
    expect(scene.entityAt(100, -5)).toBe(b)
    const c = scene.addEntity('c', box({ x: 100 }))
    expect(scene.entityAt(100, -5)).toBe(c)
  })

  it('should find nothing of a scene outside its clip', () => {
    scene.clip = [[0, -20], [50, -20], [50, 0], [0, 0]]
    const e = scene.addEntity('e', box())
    expect(scene.entityAt(5, -5)).toBe(e)
    expect(scene.entityAt(-5, -5)).toBeNull()
  })

  it('should find a child scene of a tile map over the entities in depth, under them overhead', () => {
    const room = new TiledScene({ sheet, perspectiveMode: TiledScene.PERSPECTIVE_DEPTH })
    const cat = room.addEntity('cat', box())
    const label = room.addScene('labels', new Scene()).addEntity('label', box())
    expect(room.entityAt(0, -5)).toBe(label)
    room.perspectiveMode = TiledScene.PERSPECTIVE_OVERHEAD
    expect(room.entityAt(0, -5)).toBe(cat)
    room.visible = false
    expect(room.entityAt(0, -5)).toBeNull()
  })

  it('should follow the camera of an isometric scene, its clip staying', () => {
    const view = new IsometricScene({ clip: [[0, 0], [100, 0], [100, 100], [0, 100]] })
    const e = view.addEntity('e', box({ x: 550, y: 350 }))
    view.camera = { x: 500, y: 300 }
    expect(view.entityAt(50, 45)).toBe(e)
    view.camera = { x: 400, y: 300 }
    expect(view.entityAt(150, 45)).toBeNull()
  })

  it("should take the mouse's place from the engine, through its scale and viewport", () => {
    const game = new GameEngine({ scale: 2, x: 30, y: 40 })
    const e = game.addScene('play', new Scene({ x: 100 })).addEntity('e', box({ y: 60 }))
    expect(game.toLocal(260, 190)).toEqual([100, 55])
    expect(game.entityAt(...game.toLocal(260, 190))).toBe(e)
  })

  it('should undo the place, scale and turn of any container', () => {
    const [x, y] = new Container({ x: 10, y: 20, scale: 2, rotate: Math.PI / 2 }).toLocal(10, 26)
    expect(x).toBeCloseTo(3)
    expect(y).toBeCloseTo(0)
  })
})
