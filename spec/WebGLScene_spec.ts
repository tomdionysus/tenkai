import { describe, it, expect, vi } from 'vitest'
import { spyObject, stub } from './helpers/spies.ts'
import WebGLScene from '../lib/WebGLScene.ts'
import ContextMock2D from './mocks/ContextMock2D.ts'
import type GameEngine from '../lib/GameEngine.ts'

function fakeGL () {
  return spyObject('gl', ['viewport', 'clear', 'createShader', 'shaderSource', 'compileShader', 'getShaderParameter', 'getShaderInfoLog', 'createProgram', 'attachShader', 'linkProgram', 'getProgramParameter', 'getProgramInfoLog'])
}
function fakeCanvas (gl: object | null) {
  return () => stub<HTMLCanvasElement>({ width: 0, height: 0, style: {}, parentNode: null, getContext: (type: string) => type === 'webgl2' ? gl : null })
}
function fakePage () {
  var parent = { insertBefore: (node: { parentNode: unknown }) => { node.parentNode = parent } }
  return { width: 800, height: 450, style: stub<Partial<CSSStyleDeclaration>>({}), parentNode: parent, nextSibling: null, getBoundingClientRect: () => ({ left: 10, top: 20, width: 1600, height: 900 }) }
}

describe('WebGLScene', () => {
  it('should make a canvas of its size with a WebGL 2 context', () => {
    var gl = fakeGL()
    var scene = new WebGLScene({ width: 320, height: 200, createCanvas: fakeCanvas(gl) })
    expect(scene.canvas.width).toEqual(320)
    expect(scene.canvas.height).toEqual(200)
    expect(scene.gl).toBe(gl)
  })

  it('should render, then draw its canvas, then its children', () => {
    var gl = fakeGL()
    var order: string[] = []
    var scene = new WebGLScene({ width: 320, height: 200, createCanvas: fakeCanvas(gl), render: (g) => order.push(g === stub<WebGL2RenderingContext>(gl) ? 'render' : 'wrong') })
    var context = new ContextMock2D()
    vi.mocked(context.drawImage).mockImplementation(() => order.push('canvas'))
    vi.spyOn(scene, 'drawScenes').mockImplementation(() => order.push('scenes'))
    scene.draw(stub<CanvasRenderingContext2D>(context))
    expect(order).toEqual(['render', 'canvas', 'scenes'])
    expect(context.drawImage).toHaveBeenCalledWith(scene.canvas, 0, 0, 320, 200)
    expect(gl.viewport).toHaveBeenCalledWith(0, 0, 320, 200)
  })

  it('should take the game\'s size when made without one', () => {
    var scene = new WebGLScene({ createCanvas: fakeCanvas(fakeGL()) })
    scene.parent = stub<GameEngine>({ isGameEngine: true, width: 800, height: 450, parent: null })
    scene.draw(stub<CanvasRenderingContext2D>(new ContextMock2D()))
    expect(scene.canvas.width).toEqual(800)
    expect(scene.canvas.height).toEqual(450)
  })

  it('should hold the screen\'s density of pixels in a game drawn at it, at the same size in the scene', () => {
    var game = { isGameEngine: true, width: 800, height: 450, pixelRatio: 2, parent: null }
    var gl = fakeGL()
    var scene = new WebGLScene({ createCanvas: fakeCanvas(gl) })
    scene.parent = stub<GameEngine>(game)
    vi.spyOn(scene, 'resized').mockImplementation(() => {})
    var context = new ContextMock2D()
    scene.draw(stub<CanvasRenderingContext2D>(context))
    expect([scene.width, scene.height]).toEqual([800, 450])
    expect([scene.canvas.width, scene.canvas.height]).toEqual([1600, 900])
    expect(gl.viewport).toHaveBeenLastCalledWith(0, 0, 1600, 900)
    expect(context.drawImage).toHaveBeenLastCalledWith(scene.canvas, 0, 0, 800, 450)

    // Moved to another screen
    game.pixelRatio = 1
    scene.draw(stub<CanvasRenderingContext2D>(context))
    scene.draw(stub<CanvasRenderingContext2D>(context))
    expect(scene.canvas.width).toEqual(800)
    expect(vi.mocked(scene.resized).mock.calls).toEqual([[1600, 900], [800, 450]])

    // Presented, it is the game canvas's size
    game.pixelRatio = 2
    scene.present(stub<HTMLCanvasElement>({ ...fakePage(), width: 1600, height: 900 }))
    expect([scene.canvas.width, scene.width]).toEqual([1600, 800])
  })

  it('should call resized when its size changes', () => {
    var scene = new WebGLScene({ width: 10, height: 10, createCanvas: fakeCanvas(fakeGL()) })
    vi.spyOn(scene, 'resized').mockImplementation(() => {})
    scene.resize(64, 48)
    expect(scene.resized).toHaveBeenCalledWith(64, 48)
    expect(scene.width).toEqual(64)
  })

  it('should draw only its children without WebGL', () => {
    var scene = new WebGLScene({ width: 10, height: 10, createCanvas: fakeCanvas(null) })
    var render = vi.spyOn(scene, 'render').mockImplementation(() => {})
    var context = new ContextMock2D()
    scene.draw(stub<CanvasRenderingContext2D>(context))
    expect(scene.gl).toBe(null)
    expect(render).not.toHaveBeenCalled()
    expect(context.drawImage).not.toHaveBeenCalled()
  })

  it('should present itself on the page over the game\'s canvas, hiding it, and withdraw again', () => {
    var gl = fakeGL()
    var render = vi.fn()
    var scene = new WebGLScene({ createCanvas: fakeCanvas(gl), render })
    var page = fakePage()
    scene.present(stub<HTMLCanvasElement>(page))
    expect(render).toHaveBeenCalledWith(gl)
    expect(scene.canvas.width).toEqual(800)
    expect(scene.canvas.height).toEqual(450)
    expect(scene.canvas.parentNode).toBe(page.parentNode)
    expect(scene.canvas.style.left).toEqual('10px')
    expect(scene.canvas.style.width).toEqual('1600px')
    expect(page.style.visibility).toEqual('hidden')
    scene.withdraw(stub<HTMLCanvasElement>(page))
    expect(scene.canvas.style.display).toEqual('none')
    expect(page.style.visibility).toEqual('')
  })

  it('should compile a program, and name the shader that fails', () => {
    var gl: ReturnType<typeof fakeGL> & { VERTEX_SHADER?: number, FRAGMENT_SHADER?: number } = fakeGL()
    gl.VERTEX_SHADER = 1
    gl.FRAGMENT_SHADER = 2
    gl.createShader.mockImplementation((t) => ({ t }))
    gl.getShaderParameter.mockImplementation((s) => (s as { t: number }).t === 1)
    gl.getShaderInfoLog.mockReturnValue('bad')
    expect(() => WebGLScene.program(stub<WebGL2RenderingContext>(gl), 'v', 'f')).toThrow('fragment shader: bad')
    gl.getShaderParameter.mockReturnValue(true)
    gl.getProgramParameter.mockReturnValue(true)
    gl.createProgram.mockReturnValue('p')
    expect(WebGLScene.program(stub<WebGL2RenderingContext>(gl), 'v', 'f')).toEqual('p')
  })
})
