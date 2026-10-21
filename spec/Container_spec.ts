import { describe, it, expect, vi, beforeEach } from 'vitest'
import Container from '../lib/Container.ts'
import type Scene from '../lib/Scene.ts'
import type Entity from '../lib/Entity.ts'
import ContextMock2D from './mocks/ContextMock2D.ts'
import { stub } from './helpers/spies.ts'

describe('Container', () => {
  let x1: Container
  beforeEach(() => {
    x1 = new Container()
  })

  describe('constructor', () => {
    it('should start with no children, at the origin, shown', () => {
      expect(x1._scenes).toEqual({})
      expect(x1._sceneOrder).toBeNull()
      expect(x1._sceneOrderMap).toBeNull()
      expect(x1._entities).toEqual({})
      expect([x1.x, x1.y, x1.z, x1.scale, x1.rotate, x1.visible, x1.parent]).toEqual([0, 0, 0, 1, 0, true, null])
    })

    it('should take its place from options', () => {
      var c = new Container({ x: 1, y: 2, z: 3, scale: 2, rotate: 0.5, visible: false })
      expect([c.x, c.y, c.z, c.scale, c.rotate, c.visible]).toEqual([1, 2, 3, 2, 0.5, false])
    })

    it('should be an EventTarget', () => {
      expect(x1 instanceof EventTarget).toBe(true)
    })
  })

  describe('events', () => {
    it('should deliver an emitted event on the next turn, with its detail and target', async () => {
      var seen: unknown[] = []
      x1.addEventListener('test', (e) => seen.push([e.type, (e as CustomEvent).detail, e.target === x1]))
      x1.emit('test', { one: 1 })
      expect(seen).toEqual([])
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(seen).toEqual([['test', { one: 1 }, true]])
    })

    it('should call every listener once when several are added', async () => {
      var calls: string[] = []
      x1.addEventListener('multi', (e) => calls.push('A' + (e as CustomEvent).detail))
      x1.addEventListener('multi', (e) => calls.push('B' + (e as CustomEvent).detail))
      x1.emit('multi', 1)
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(calls).toEqual(['A1', 'B1'])
    })

    it('should not call a removed listener', async () => {
      var fn = vi.fn()
      x1.addEventListener('test', fn)
      x1.removeEventListener('test', fn)
      x1.emit('test')
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(fn).not.toHaveBeenCalled()
    })

    it('should say whether anything listens', () => {
      var fn = () => {}
      expect(x1.hasListeners('wheel')).toBe(false)
      x1.addEventListener('wheel', fn)
      expect(x1.hasListeners('wheel')).toBe(true)
      x1.removeEventListener('wheel', fn)
      expect(x1.hasListeners('wheel')).toBe(false)
    })

    it('should emit an event nothing listens for', () => {
      expect(() => x1.emit('item')).not.toThrow()
    })
  })



  describe('addScene', () => {
    it('should add scene with name to _scenes and set parent on scene', () => {
      var ent = stub<Scene>({ scene: 'SCENE' })

      x1.addScene('NAME', ent)

      expect(x1._scenes.NAME).toBe(ent)
      expect(ent.parent).toBe(x1)
    })

    it('should add scene with name to _scenes', () => {
      var ent = stub<Scene>({ scene: 'SCENE' })

      x1.addScene('NAME', ent)

      expect(x1._scenes.NAME).toBe(ent)
    })

    it('should call removeScene on scene parent if it is already defined', () => {
      var oldcontainer = { removeScene: () => {} }
      var ent = stub<Scene>({ scene: 'SCENE', name: 'OLDNAME', parent: oldcontainer })

      vi.spyOn(oldcontainer, 'removeScene').mockImplementation(() => {})

      x1.addScene('NAME', ent)

      expect(oldcontainer.removeScene).toHaveBeenCalledWith('OLDNAME')
      expect(x1.getScene('NAME')).toBe(ent)
    })

    it('should keep the scene when re-added to the same container', () => {
      var ent = stub<Scene>({ scene: 'SCENE' })

      x1.addScene('NAME', ent)
      x1.addScene('NAME', ent)

      expect(x1.getScene('NAME')).toBe(ent)
    })

    it('should reset the scene order so the new scene is drawn', () => {
      x1._sceneOrder = []
      x1._sceneOrderMap = {}

      x1.addScene('NAME', stub<Scene>({ scene: 'SCENE' }))

      expect(x1._sceneOrder).toBeNull()
      expect(x1._sceneOrderMap).toBeNull()
    })
  })

  describe('getScene', () => {
    it('should throw if not found in _scenes', () => {
      var ent = stub<Scene>({ scene: 'SCENE' })

      x1._scenes.NAME = ent

      expect(() => { x1.getScene('OTHERNAME') }).toThrow('Scene not found: OTHERNAME')
    })

    it('should return correct scene if found in _scenes', () => {
      var ent = stub<Scene>({ scene: 'SCENE' })

      x1._scenes.NAME = ent

      expect(x1.getScene('NAME')).toBe(ent)
    })
  })

  describe('removeScene', () => {
    it('should delete scene from _scenes', () => {
      var ent = stub<Scene>({ scene: 'SCENE' })

      x1._scenes.NAME = ent

      x1.removeScene('NAME')

      expect(x1._scenes.NAME).toBeUndefined()
    })
  })

  describe('drawScenes', () => {
    let context: CanvasRenderingContext2D
    beforeEach(() => {
      context = stub<CanvasRenderingContext2D>(new ContextMock2D())
    })

    it('should call sortScenesZ if _sceneOrder is not defined', () => {
      vi.spyOn(x1, 'sortScenesZ')

      x1.drawScenes(context)

      expect(x1.sortScenesZ).toHaveBeenCalled()
    })

    it('should call draw on all scenes if z is not defined', () => {
      x1._sceneOrder = [
        stub<Scene>({ scene: 'SCENE1', draw: () => {} }),
        stub<Scene>({ scene: 'SCENE2', draw: () => {} })
      ]

      vi.spyOn(x1._sceneOrder[0], 'draw').mockImplementation(() => {})
      vi.spyOn(x1._sceneOrder[1], 'draw').mockImplementation(() => {})

      x1.drawScenes(context)

      expect(x1._sceneOrder[0].draw).toHaveBeenCalledWith(context)
      expect(x1._sceneOrder[1].draw).toHaveBeenCalledWith(context)
    })

    it('should call draw on only correct scenes if z is defined', () => {
      x1._sceneOrder = []
      x1._sceneOrderMap = {
        1: [
          stub<Scene>({ scene: 'SCENE1', draw: () => {} }),
          stub<Scene>({ scene: 'SCENE2', draw: () => {} })
        ],
        2: [
          stub<Scene>({ scene: 'SCENE3', draw: () => {} }),
          stub<Scene>({ scene: 'SCENE4', draw: () => {} })
        ],
        3: [
          stub<Scene>({ scene: 'SCENE5', draw: () => {} })
        ]
      }

      vi.spyOn(x1._sceneOrderMap[1][0], 'draw').mockImplementation(() => {})
      vi.spyOn(x1._sceneOrderMap[1][1], 'draw').mockImplementation(() => {})
      vi.spyOn(x1._sceneOrderMap[2][0], 'draw').mockImplementation(() => {})
      vi.spyOn(x1._sceneOrderMap[2][1], 'draw').mockImplementation(() => {})
      vi.spyOn(x1._sceneOrderMap[3][0], 'draw').mockImplementation(() => {})

      x1.drawScenes(context, 2)

      expect(x1._sceneOrderMap[1][0].draw).not.toHaveBeenCalled()
      expect(x1._sceneOrderMap[1][1].draw).not.toHaveBeenCalled()
      expect(x1._sceneOrderMap[2][1].draw).toHaveBeenCalledWith(context)
      expect(x1._sceneOrderMap[2][1].draw).toHaveBeenCalledWith(context)
      expect(x1._sceneOrderMap[3][0].draw).not.toHaveBeenCalled()
    })
  })

  describe('getScenesAtLayer', () => {
    it('should call sortScenesZ if _sceneOrder is not defined', () => {
      vi.spyOn(x1, 'sortScenesZ')

      x1.getScenesAtLayer(0)

      expect(x1.sortScenesZ).toHaveBeenCalled()
    })

    it('should not call sortScenesZ if _sceneOrder is defined', () => {
      vi.spyOn(x1, 'sortScenesZ').mockImplementation(() => {})

      x1._sceneOrder = stub<Scene[]>({})
      x1._sceneOrderMap = {}
      x1.getScenesAtLayer(0)

      expect(x1.sortScenesZ).not.toHaveBeenCalled()
    })

    it('should return correct map', () => {
      x1._sceneOrder = stub<Scene[]>({})
      x1._sceneOrderMap = { 0: stub<Scene[]>([1, 2, 3]), 1: stub<Scene[]>([4, 5, 6]) }

      expect(x1.getScenesAtLayer(1)).toEqual([4, 5, 6])
    })
  })

  describe('sortScenesZ', () => {
    it('should set _sceneOrder and _sceneOrderMap to correct values, keeping the order of equal z', () => {
      var ent1 = stub<Scene>({ scene: 'SCENE1', redraw: () => {}, z: 22 })
      var ent2 = stub<Scene>({ scene: 'SCENE2', redraw: () => {}, z: 0 })
      var ent3 = stub<Scene>({ scene: 'SCENE3', redraw: () => {}, z: 4 })
      var ent4 = stub<Scene>({ scene: 'SCENE4', redraw: () => {}, z: 2 })
      var ent5 = stub<Scene>({ scene: 'SCENE5', redraw: () => {}, z: 2 })

      x1._scenes.NAME1 = ent1
      x1._scenes.NAME2 = ent2
      x1._scenes.NAME3 = ent3
      x1._scenes.NAME4 = ent4
      x1._scenes.NAME5 = ent5

      x1.sortScenesZ()

      expect(x1._sceneOrder).toEqual([ent2, ent4, ent5, ent3, ent1])
      expect(x1._sceneOrderMap).toEqual({
        2: [ent4, ent5],
        22: [ent1],
        0: [ent2],
        4: [ent3]
      })
    })
  })



  describe('addEntity', () => {
    it('should add entity with name to _entities and set parent on entity', () => {
      var ent = stub<Entity>({ entity: 'ENTITY' })

      x1.addEntity('NAME', ent)

      expect(x1._entities.NAME).toBe(ent)
      expect(ent.parent).toBe(x1)
    })

    it('should add entity with name to _entities', () => {
      var ent = stub<Entity>({ entity: 'ENTITY' })

      x1.addEntity('NAME', ent)

      expect(x1._entities.NAME).toBe(ent)
    })

    it('should call removeEntity on entity parent if it is already defined', () => {
      var oldcontainer = { removeEntity: () => {} }
      var ent = stub<Entity>({ entity: 'ENTITY', name: 'OLDNAME', parent: oldcontainer })

      vi.spyOn(oldcontainer, 'removeEntity').mockImplementation(() => {})

      x1.addEntity('NAME', ent)

      expect(oldcontainer.removeEntity).toHaveBeenCalledWith('OLDNAME')
      expect(x1.getEntity('NAME')).toBe(ent)
    })

    it('should keep the entity when re-added to the same container', () => {
      var ent = stub<Entity>({ entity: 'ENTITY' })

      x1.addEntity('NAME', ent)
      x1.addEntity('NAME', ent)

      expect(x1.getEntity('NAME')).toBe(ent)
    })
  })

  describe('getEntity', () => {
    it('should throw if not found in _entities', () => {
      var ent = stub<Entity>({ entity: 'ENTITY' })

      x1._entities.NAME = ent

      expect(() => { x1.getEntity('OTHERNAME') }).toThrow('Entity not found: OTHERNAME')
    })

    it('should return correct entity if found in _entities', () => {
      var ent = stub<Entity>({ entity: 'ENTITY' })

      x1._entities.NAME = ent

      expect(x1.getEntity('NAME')).toBe(ent)
    })
  })

  describe('removeEntity', () => {
    it('should delete entity from _entities', () => {
      var ent = stub<Entity>({ entity: 'ENTITY' })

      x1._entities.NAME = ent

      x1.removeEntity('NAME')

      expect(x1._entities.NAME).toBeUndefined()
    })
  })

  describe('drawEntities', () => {
    let context: CanvasRenderingContext2D
    beforeEach(() => {
      context = stub<CanvasRenderingContext2D>(new ContextMock2D())
    })

    it('should draw entities in z order in PERSPECTIVE_OVERHEAD mode', () => {
      var order: string[] = []
      x1.perspectiveMode = 1
      x1._entities = {
        A: stub<Entity>({ z: 3, y: 0, hotspotY: 0, draw: () => order.push('A') }),
        B: stub<Entity>({ z: 1, y: 9, hotspotY: 0, draw: () => order.push('B') }),
        C: stub<Entity>({ z: 2, y: 5, hotspotY: 0, draw: () => order.push('C') })
      }

      x1.drawEntities(context)

      expect(order).toEqual(['B', 'C', 'A'])
    })

    it('should draw entities by where they stand, then by elevation, in PERSPECTIVE_DEPTH mode', () => {
      var order: string[] = []
      x1.perspectiveMode = 2
      x1._entities = {
        A: stub<Entity>({ z: 3, y: 10, elevation: 8, draw: () => order.push('A') }),
        B: stub<Entity>({ z: 1, y: 14, draw: () => order.push('B') }),
        C: stub<Entity>({ z: 2, y: 5, draw: () => order.push('C') }),
        D: stub<Entity>({ z: 0, y: 10, elevation: 0, draw: () => order.push('D') })
      }

      x1.drawEntities(context)

      expect(order).toEqual(['C', 'D', 'A', 'B'])
    })

    it('should put an entity with a negative sortOffset behind others at its depth', () => {
      var order: string[] = []
      x1.perspectiveMode = 2
      x1._entities = {
        rider: stub<Entity>({ y: 10, draw: () => order.push('rider') }),
        car: stub<Entity>({ y: 10, sortOffset: -0.5, draw: () => order.push('car') })
      }
      x1.drawEntities(context)
      expect(order).toEqual(['car', 'rider'])
    })

    it('should draw entities in z order if perspectiveMode is not set, keeping insertion order for ties', () => {
      var order: string[] = []
      x1._entities = {
        A: stub<Entity>({ z: 1, draw: () => order.push('A') }),
        B: stub<Entity>({ z: 0, draw: () => order.push('B') }),
        C: stub<Entity>({ z: 1, draw: () => order.push('C') }),
        D: stub<Entity>({ z: 0, draw: () => order.push('D') })
      }

      x1.drawEntities(context)

      expect(order).toEqual(['B', 'D', 'A', 'C'])
    })

    it('should pass the context to each entity', () => {
      var ent = stub<Entity>({ z: 0, draw: () => {} })
      vi.spyOn(ent, 'draw').mockImplementation(() => {})
      x1._entities = { A: ent }

      x1.drawEntities(context)

      expect(ent.draw).toHaveBeenCalledWith(context)
    })
  })
})
