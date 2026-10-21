/**
 * Monkey Island 2 on Tenkai: the browser host for the SCUMM engine. Tenkai runs the fixed 60 Hz step,
 * which is SCUMM's jiffy, scales the 320 by 200 screen up to the canvas, and turns the mouse into game
 * coordinates; the engine does the rest.
 */
import { GameEngine, IndexedScene, IndexedSurface, SoundManager } from '../../../index.js'
import { OriginalData } from './data.js'
import { ExportedData } from './data-exported.js'
import { decodePNG } from './png.js'
import { Engine } from './engine.js'
import { Runtime } from './runtime.js'
import { Sound } from './sound.js'
import generatedScripts from '../build/game/scripts.js'

const SCALE = 3

class MonkeyIsland2 extends GameEngine {
  constructor (options = {}) {
    super(Object.assign({
      enableScroll: false,
      enableZoom: false,
      pixelated: true,
      scale: SCALE,
      // Tenkai's start screen: the click browsers need before sound can play
      startScreen: { title: 'Monkey Island 2', year: 1991, publisher: 'LucasArts', cover: 'assets/cover.jpg' }
    }, options))
    this.vm = null
    this.status = 'Loading the game files...'
  }

  async init () {
    // The game as JavaScript and standard files: generated scripts on the exported data. With ?original in the
    // address, the SCUMM interpreter runs the original files instead, for comparison.
    var original = /[?&]original\b/.test(window.location.search)
    var started = window.performance.now()
    var data = original ? await loadOriginal() : await ExportedData.load(browserRead('build/game/data/'))
    console.log('[monkey2] ' + (original ? 'original files' : 'exported data') + ' loaded in ' + Math.round(window.performance.now() - started) + ' ms')
    var manifest = null
    try {
      var response = await window.fetch('build/audio/manifest.json')
      if (response.ok) manifest = await response.json()
    } catch (e) {}
    this.audio = new SoundOutput(new SoundManager({ base: 'build/audio/', context: this.audioContext }))
    this.vm = new Engine(data, {
      log: (m) => console.log('[scumm] ' + m),
      storage: localStorageStore(),
      sound: new Sound(manifest, this.audio)
    })
    if (!original) {
      this.vm.runtime = new Runtime(this.vm)
      this.vm.compiled = generatedScripts(this.vm.runtime)
    }
    // The frame through the palette, with SCUMM's cursor laid over it in the game's own colours
    this.cursor = { surface: new IndexedSurface({ width: 16, height: 16, transparent: true }), x: 0, y: 0, visible: false }
    this.screen = new IndexedScene({ surface: this.vm.frame, palette: this.vm.palette, layers: [this.cursor] })
    this.addScene('screen', this.screen)

    this.on('mousemove', () => this.vm.setMouse(this.mouseX, this.mouseY))
    this.on('mousedown', (game, e) => {
      this.vm.setMouse(this.mouseX, this.mouseY)
      this.vm.click(e.button === 2 ? 1 : 0)
    })
    this.element.addEventListener('contextmenu', (e) => e.preventDefault())
    window.addEventListener('keydown', (e) => {
      var code = scummKey(e)
      if (!code) return
      e.preventDefault()
      this.vm.key(code)
    })
    this.vm.boot()
    this.status = null
  }

  update (dt) {
    if (!this.vm) return
    try {
      this.vm.tick()
    } catch (err) {
      this.status = err.message
      this.vm = null
      this.screen.visible = false
      throw err
    }
    this.screen.x = this.vm.shakeOn ? (Math.random() * 4 | 0) - 2 : 0
    this.updateCursor()
  }

  // SCUMM's cursor is a 16 by 16 bitmap in a cycling colour
  updateCursor () {
    var vm = this.vm
    var cursor = vm.cursorImage()
    this.cursor.visible = !!cursor
    if (!cursor) return
    var s = this.cursor.surface
    s.clear()
    for (var row = 0; row < 16; row++) {
      for (var col = 0; col < 16; col++) if (cursor.bits[row] & (1 << (15 - col))) s.set(col, row, cursor.color)
    }
    this.cursor.x = vm.mouse.x - cursor.hotspot[0]
    this.cursor.y = vm.mouse.y - cursor.hotspot[1]
  }

  draw (context) {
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
class SoundOutput {
  constructor (sounds) {
    this.sounds = sounds
    this.songs = new Map()
    this.sfx = new Map()
    sounds.setChannelVolume('music', 0.6)
    sounds.setChannelVolume('effects', 0.9)
  }

  playMusic (id, name, cue) {
    this.stopMusic(id)
    this.songs.set(id, this.sounds.play(cue.map((t) => ({ src: 'music/' + t.wave + '.m4a', loop: !!t.loop })), { channel: 'music' }))
  }

  /** Move a song's recording to a time, when the game fast-forwards the music. */
  seekMusic (id, seconds) {
    var song = this.songs.get(id)
    if (song) song.seek(seconds)
  }

  stopMusic (id) {
    stopAll(this.songs, id)
  }

  playSfx (id) {
    this.stopSfx(id)
    var sound = this.sounds.play('sfx/' + id + '.m4a')
    this.sfx.set(id, sound)
    sound.ended.then(() => { if (this.sfx.get(id) === sound) this.sfx.delete(id) })
  }

  stopSfx (id) {
    stopAll(this.sfx, id)
  }

  say (name) {
    this.sounds.playVoice('speech/' + name + '.m4a')
  }

  stopSpeech () {
    this.sounds.stopVoice()
  }

  speaking () {
    return this.sounds.voicePlaying
  }
}

// Stop one sound of a map by number, or all of them
function stopAll (map, id) {
  for (var key of id === undefined ? [...map.keys()] : [id]) {
    var sound = map.get(key)
    if (sound) sound.stop()
    map.delete(key)
  }
}

async function loadOriginal () {
  var [index, data] = await Promise.all(['build/classic/monkey2.000', 'build/classic/monkey2.001'].map(async (url) => {
    var response = await window.fetch(url)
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
function browserRead (base) {
  return async (path) => {
    var response = await window.fetch(base + path)
    if (!response.ok) throw new Error('Could not load ' + path)
    if (!path.endsWith('.png')) return response.json()
    return decodePNG(new Uint8Array(await response.arrayBuffer()), inflate)
  }
}

/** Decompress zlib data with the browser's own decompressor. */
async function inflate (bytes) {
  var stream = new window.Blob([bytes]).stream().pipeThrough(new window.DecompressionStream('deflate'))
  return new Uint8Array(await new window.Response(stream).arrayBuffer())
}

/** SCUMM's key codes: ASCII, with F1 to F10 as 315 to 324. */
function scummKey (e) {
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

// Where the game keeps its settings file between sessions
function localStorageStore () {
  return {
    get (key) {
      try { return JSON.parse(window.localStorage.getItem(key)) } catch (e) { return null }
    },
    set (key, value) {
      try { window.localStorage.setItem(key, JSON.stringify(value)) } catch (e) {}
    }
  }
}

var game = new MonkeyIsland2({ targetId: 'game' })
game.start()
window.game = game
