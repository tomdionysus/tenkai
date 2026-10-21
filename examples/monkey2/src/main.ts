/**
 * Monkey Island 2 on Tenkai: the browser host for the SCUMM engine. Tenkai runs the fixed 60 Hz step,
 * which is SCUMM's jiffy, scales the 320 by 200 screen up to the canvas, and turns the mouse into game
 * coordinates; the engine does the rest.
 */
import { GameEngine, IndexedScene, IndexedSurface, Page, PNG, SoundManager } from '../../../index.ts'
import { OriginalData } from './data.ts'
import { ExportedData } from './data-exported.ts'
import { decodePNG } from './png.ts'
import { Engine } from './engine.ts'
import { Runtime } from './runtime.ts'
import { Sound } from './sound.ts'
import generatedScripts from '../build/game/scripts.js'
import type { GameEngineOptions } from '../../../lib/GameEngine.ts'
import type { SoundHandle } from '../../../lib/SoundManager.ts'
import type { SoundOutput as Output } from './sound.ts'
import type { MusicClip, SoundManifest } from './types.ts'

const SCALE = 3

/** The game's options: Tenkai's, and the page it runs in. */
interface MonkeyIsland2Options extends GameEngineOptions {
  page: Page
}

/** SCUMM's cursor as a layer over the frame: its 16 by 16 surface and where it is. */
interface CursorLayer {
  surface: IndexedSurface
  x: number
  y: number
  visible: boolean
}

class MonkeyIsland2 extends GameEngine {
  declare page: Page
  declare vm: Engine | null
  /** What the page shows while loading or after a crash, or null */
  declare status: string | null
  declare soundOutput: SoundOutput
  declare cursor: CursorLayer
  declare screen: IndexedScene

  constructor (options: MonkeyIsland2Options) {
    super(Object.assign({
      enableScroll: false,
      enableZoom: false,
      pixelated: true,
      scale: SCALE,
      // Tenkai's start screen: the click browsers need before sound can play
      startScreen: { title: 'Monkey Island 2', year: 1991, publisher: 'LucasArts', cover: 'assets/cover.jpg' }
    }, options))
    this.page = options.page
    this.vm = null
    this.status = 'Loading the game files...'
  }

  async init (): Promise<void> {
    // The game as JavaScript and standard files: generated scripts on the exported data. With ?original in the
    // address, the SCUMM interpreter runs the original files instead, for comparison.
    var page = this.page
    var original = /[?&]original\b/.test(page.search)
    var started = page.now()
    var data = original ? await loadOriginal(page) : await ExportedData.load(browserRead(page, 'build/game/data/'))
    console.log('[monkey2] ' + (original ? 'original files' : 'exported data') + ' loaded in ' + Math.round(page.now() - started) + ' ms')
    // The manifest is the game's own, written by tools/audio.py
    var manifest = await page.json('build/audio/manifest.json').catch(() => null) as SoundManifest | null
    this.soundOutput = new SoundOutput(new SoundManager({ base: 'build/audio/', context: this.audioContext || undefined }))
    var vm = this.vm = new Engine(data, {
      log: (m) => console.log('[scumm] ' + m),
      // The game's settings file between sessions, in the browser's storage, where it keeps saved strings' bytes
      storage: { get: (key) => page.stored(key) as number[] | null, set: (key, value) => { page.store(key, value) } },
      sound: new Sound(manifest, this.soundOutput)
    })
    if (!original) {
      vm.runtime = new Runtime(vm)
      vm.compiled = generatedScripts(vm.runtime)
    }
    // The frame through the palette, with SCUMM's cursor laid over it in the game's own colours
    this.cursor = { surface: new IndexedSurface({ width: 16, height: 16, transparent: true }), x: 0, y: 0, visible: false }
    this.screen = new IndexedScene({ surface: vm.frame, palette: vm.palette, layers: [this.cursor] })
    this.addScene('screen', this.screen)

    this.addEventListener('mousemove', () => this.vm!.setMouse(this.mouseX, this.mouseY))
    this.addEventListener('mousedown', () => {
      this.vm!.setMouse(this.mouseX, this.mouseY)
      this.vm!.click(this.mouseButton === 2 ? 1 : 0)
    })
    this.element.addEventListener('contextmenu', (e) => e.preventDefault())
    window.addEventListener('keydown', (e) => {
      var code = scummKey(e)
      if (!code) return
      e.preventDefault()
      this.vm!.key(code)
    })
    vm.boot()
    this.status = null
  }

  update (dt: number): void {
    if (!this.vm) return
    try {
      this.vm.tick()
    } catch (err) {
      this.status = (err as Error).message
      this.vm = null
      this.screen.visible = false
      throw err
    }
    this.screen.x = this.vm.shakeOn ? (Math.random() * 4 | 0) - 2 : 0
    this.updateCursor()
  }

  // SCUMM's cursor is a 16 by 16 bitmap in a cycling colour
  updateCursor (): void {
    var vm = this.vm!
    var cursor = vm.cursorImage()
    this.cursor.visible = !!cursor
    if (!cursor) return
    var s = this.cursor.surface
    s.clear()
    s.bits(cursor.bits, 0, 0, cursor.color, 16)
    this.cursor.x = vm.mouse.x - cursor.hotspot[0]
    this.cursor.y = vm.mouse.y - cursor.hotspot[1]
  }

  draw (context: CanvasRenderingContext2D): void {
    super.draw(context)
    if (this.vm || !this.status) return
    context.save()
    context.scale(this.scale, this.scale)
    context.fillStyle = '#c8c8c8'
    context.font = '8px monospace'
    context.fillText(this.status, 8, 100)
    context.restore()
  }
}

/**
 * The game's sound requests, by sound number, played through Tenkai's SoundManager from the converted Special
 * Edition recordings: music cues as layered clips, effects by sound number, and speech lines by file name.
 */
class SoundOutput implements Output {
  declare sounds: SoundManager
  declare songs: Map<number, SoundHandle>
  declare sfx: Map<number, SoundHandle>

  constructor (sounds: SoundManager) {
    this.sounds = sounds
    this.songs = new Map()
    this.sfx = new Map()
    sounds.setChannelVolume('music', 0.6)
    sounds.setChannelVolume('effects', 0.9)
  }

  playMusic (id: number, name: string, cue: MusicClip[]): void {
    this.stopMusic(id)
    this.songs.set(id, this.sounds.play(cue.map((t) => ({ src: 'music/' + t.wave + '.m4a', loop: !!t.loop })), { channel: 'music' }))
  }

  /** Move a song's recording to a time, when the game fast-forwards the music. */
  seekMusic (id: number, seconds: number): void {
    var song = this.songs.get(id)
    if (song) song.seek(seconds)
  }

  stopMusic (id?: number): void {
    stopAll(this.songs, id)
  }

  playSfx (id: number): void {
    this.stopSfx(id)
    var sound = this.sounds.play('sfx/' + id + '.m4a')
    this.sfx.set(id, sound)
    sound.ended.then(() => { if (this.sfx.get(id) === sound) this.sfx.delete(id) })
  }

  stopSfx (id?: number): void {
    stopAll(this.sfx, id)
  }

  say (name: string): void {
    this.sounds.playVoice('speech/' + name + '.m4a')
  }

  stopSpeech (): void {
    this.sounds.stopVoice()
  }

  speaking (): boolean {
    return this.sounds.voicePlaying
  }
}

// Stop one sound of a map by number, or all of them
function stopAll (map: Map<number, SoundHandle>, id?: number): void {
  for (var key of id === undefined ? [...map.keys()] : [id]) {
    var sound = map.get(key)
    if (sound) sound.stop()
    map.delete(key)
  }
}

async function loadOriginal (page: Page): Promise<OriginalData> {
  var [index, data] = await Promise.all(['build/classic/monkey2.000', 'build/classic/monkey2.001'].map(async (url) => {
    var response = await page.window.fetch(url)
    if (!response.ok) throw new Error('Could not load ' + url)
    return response.arrayBuffer()
  }))
  return new OriginalData(index, data)
}

/**
 * Read an exported file: JSON as a value, a PNG as { width, height, channels, data } with its 8-bit values
 * exactly as stored. The PNGs are decoded here rather than by the browser's image pipeline, which would
 * convert colours and is slow for hundreds of images on the main thread.
 */
function browserRead (page: Page, base: string): (path: string) => Promise<unknown> {
  return async (path: string): Promise<unknown> => {
    if (!path.endsWith('.png')) return page.json(base + path)
    var response = await page.window.fetch(base + path)
    if (!response.ok) throw new Error('Could not load ' + path)
    return decodePNG(new Uint8Array(await response.arrayBuffer()), PNG.inflate)
  }
}


/** SCUMM's key codes: ASCII, with F1 to F10 as 315 to 324. */
function scummKey (e: KeyboardEvent): number {
  if (e.ctrlKey || e.metaKey || e.altKey) return 0
  var fn = /^F(\d+)$/.exec(e.key)
  if (fn && Number(fn[1]) <= 10) return 314 + Number(fn[1])
  switch (e.key) {
    case 'Enter': return 13
    case 'Escape': return 27
    case 'Tab': return 9
    case 'Backspace': return 8
  }
  return e.key.length === 1 ? e.key.charCodeAt(0) : 0
}

var game = new MonkeyIsland2({ targetId: 'game', page: new Page({ window }) })
game.start()
Object.assign(window, { game })
