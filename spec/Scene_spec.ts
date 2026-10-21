import { describe, it, expect, vi, beforeEach } from 'vitest'
import { spyObject, stub } from './helpers/spies.ts'
import Scene from '../lib/Scene.ts'
import type { SceneOptions } from '../lib/Scene.ts'
import type Entity from '../lib/Entity.ts'
import type { PictureSource } from '../lib/types.ts'
import ContextMock2D from './mocks/ContextMock2D.ts'

describe('Scene', () => {
  it('should allow New', () => {
    var x1 = new Scene()
    var x2 = new Scene()

    expect(x1).not.toBe(x2)
  })

  it('should have the correct defaults', () => {
    var x1 = new Scene()

    expect(x1.x).toEqual(0)
    expect(x1.y).toEqual(0)
    expect(x1.z).toEqual(0)
    expect(x1.parent).toBeNull()
    expect(x1.visible).toBeTruthy()
    expect(x1.scale).toEqual(1)
    expect(x1.rotate).toEqual(0)
  })

  it('should load options', () => {
    var x1 = new Scene(stub<SceneOptions>({
      asset: 'ASSET',
      x: 'X',
      y: 'Y',
      z: 'Z',
      parent: 'PARENT',
      visible: false,
      scale: 'SCALE',
      rotate: 'ROTATE'
    }))

    expect(x1.asset).toEqual('ASSET')
    expect(x1.x).toEqual('X')
    expect(x1.y).toEqual('Y')
    expect(x1.z).toEqual('Z')
    expect(x1.parent).toEqual('PARENT')
    expect(x1.visible).toBeFalsy()
    expect(x1.scale).toEqual('SCALE')
    expect(x1.rotate).toEqual('ROTATE')
  })

  describe('animate', () => {
    it('should animate child scenes and entities', () => {
      var x1 = new Scene()
      var child = new Scene()
      var entity = { animate: vi.fn() }
      x1.addScene('child', child)
      x1.addEntity('entity', stub<Entity>(entity))
      vi.spyOn(child, 'animate').mockImplementation(() => {})

      x1.animate(16)

      expect(child.animate).toHaveBeenCalledWith(16)
      expect(entity.animate).toHaveBeenCalledWith(16)
    })
  })

  describe('draw', () => {
    it('should draw subscenes and then entities', () => {
      var x1 = new Scene()
      var context = stub<CanvasRenderingContext2D>(new ContextMock2D())
      var order: string[] = []
      vi.spyOn(x1, 'drawScenes').mockImplementation(() => order.push('scenes'))
      vi.spyOn(x1, 'drawEntities').mockImplementation(() => order.push('entities'))

      x1.draw(context)

      expect(x1.drawScenes).toHaveBeenCalledWith(context)
      expect(x1.drawEntities).toHaveBeenCalledWith(context)
      expect(order).toEqual(['scenes', 'entities'])
    })

    let x1: Scene
    let context: ContextMock2D
    beforeEach(() => {
      x1 = new Scene({ asset: stub<PictureSource>({ element: { width: 'WIDTH', height: 'HEIGHT' } }) })
      context = new ContextMock2D()
    })

    it('should return immediately if visible is false', () => {
      x1.visible = false
      stub<{ _doredraw: boolean }>(x1)._doredraw = true
      x1.draw(stub<CanvasRenderingContext2D>(context))
      expect(context.save).not.toHaveBeenCalled()
    })

    it('should call context save, tranlate, scale, rotate with correct values', () => {
      x1.visible = true
      stub<{ _doredraw: boolean }>(x1)._doredraw = true

      x1.x = 4
      x1.y = 5
      x1.scale = 6
      x1.rotate = 7

      x1.draw(stub<CanvasRenderingContext2D>(context))

      expect(context.save).toHaveBeenCalledWith()
      expect(context.translate).toHaveBeenCalledWith(4, 5)
      expect(context.scale).toHaveBeenCalledWith(6, 6)
      expect(context.rotate).toHaveBeenCalledWith(7)
      expect(context.restore).toHaveBeenCalledWith()
    })
  })
})

describe('Scene clipping and visible bounds', () => {
  it('should clip to a polygon when given one', () => {
    var scene = new Scene({ clip: [[0, 0], [10, 0], [5, 8]] })
    var context = spyObject('context', ['save', 'restore', 'translate', 'scale', 'rotate', 'beginPath', 'moveTo', 'lineTo', 'closePath', 'clip'])
    scene.draw(stub<CanvasRenderingContext2D>(context))
    expect(context.moveTo).toHaveBeenCalledWith(0, 0)
    expect(context.lineTo).toHaveBeenCalledWith(5, 8)
    expect(context.clip).toHaveBeenCalled()
  })

  it('should work out what can be seen from the transform and canvas', () => {
    var scene = new Scene()
    // Scaled by 2, translated by (10, 20): the canvas's 200 by 100 shows scene x -5 to 95, y -10 to 40
    var context = { canvas: { width: 200, height: 100 }, getTransform: () => ({ a: 2, b: 0, c: 0, d: 2, e: 10, f: 20 }) }
    expect(scene.visibleBounds(stub<CanvasRenderingContext2D>(context))).toEqual([-5, -10, 95, 40])
    expect(scene.visibleBounds(stub<CanvasRenderingContext2D>({}))).toBeNull()
  })
})
