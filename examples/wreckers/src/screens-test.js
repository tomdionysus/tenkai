// The map screen and the information screen (src/screens.js) on their own, from the state at the start of a game
// (build/states/control.state: the officer in the cryogenics, droids 1-3 on the upper deck), with some aliens
// added. Two copies run side by side, one opened on the map and one on the information screen, at the
// original's pace (a pass every 3 frames on the map, every 4 on the information screen).
//
// window.verifyPicture(picture) redraws one of tools/screens_verify.py's pictures from the original's state and
// counts the pixels that differ from the emulator's screen (tools/screens_probe.mjs).

import { Screens } from './Screens.js'
import { MapScreenState } from '../common/MapScreenState.js'
import { Speech } from '../common/Speech.js'
import { Random } from '../common/Random.js'
const load = (src) => new Promise((resolve, reject) => {
  const image = new Image()
  image.onload = () => resolve(image)
  image.onerror = reject
  image.src = 'data/' + src
})

const log = (text) => {
  const el = document.getElementById('log')
  el.textContent = (text + '\n' + el.textContent).slice(0, 4000)
}

// The start of a game, as control.state has it: entity 0 the officer, 1-3 the droids (FIGHTER 1-3), the rest none
function startState () {
  const none = { state: 0xff, zone: 0, destination: 0, mapX: 0, mapY: 0, cls: 0xff, stats: [0, 0, 0] }
  const entities = [
    { state: 0, zone: 6, destination: 16, mapX: 720, mapY: 800, cls: 0, stats: [255, 192, 255] },
    { state: 0, zone: 3, destination: 2, mapX: 1008, mapY: 232, cls: 1, stats: [255, 120, 200] },
    { state: 0, zone: 10, destination: 11, mapX: 2904, mapY: 596, cls: 2, stats: [180, 255, 90] },
    { state: 1, zone: 20, destination: 20, mapX: 1008, mapY: 1136, cls: 3, stats: [255, 255, 255] }
  ]
  for (let n = 4; n < 14; n++) entities.push({ ...none, cls: n >= 11 ? 10 : 0xff })
  const counts = new Array(34).fill(0)
  counts[8] = 6 // three aliens in corridor 4
  counts[20] = 20 // ten in corridor 10, where droid 3 stands by
  counts[26] = 40 // twenty at the generator
  return {
    tick: 176,
    pointer: { x: 0, y: 0 },
    entities,
    hull: [{ mapX: 1500, mapY: 300 }, { mapX: 3300, mapY: 1250 }],
    counts,
    suit: false,
    officer: 0
  }
}

async function main () {
  const [data, messages] = await Promise.all(['screens', 'messages'].map((n) => fetch('data/' + n + '.json').then((r) => r.json())))
  const [plan, icons, markers, faces, corner, small, large, hud] = await Promise.all(
    ['screens-map.png', 'screens-icons.png', 'screens-markers.png', 'screens-faces.png', 'screens-corner.png', 'font-small.png', 'font-large.png', 'hud.png'].map(load))
  const images = { plan, icons, markers, faces, corner, small, large }
  const word = (n) => messages.words[n]

  // A screen's state (MapScreenState, the server's) and its drawing (Screens), on a game state
  const make = (state, random, speech) => {
    const map = new MapScreenState({ data, speech, droids: null, random, state: () => state, speaker: (n) => n, emit: () => {} })
    const screens = new Screens(images, data, { random, speech, texts: messages.text, word }, map)
    return { map, screens }
  }

  // One running screen, opened on slot 1's map, or on its information screen, at the original's pace
  const run = (id, mode, frames) => {
    const canvas = document.getElementById(id)
    const context = canvas.getContext('2d')
    const state = startState()
    const random = new Random(53796)
    const speech = new Speech({ random, texts: messages.text, words: messages.words, sound: () => {}, period: () => {} })
    const { map, screens } = make(state, random, speech)
    map.choose({ sounds: [] }, 1, state)
    if (mode === 2) map.info({ sounds: [] }, state)
    let frame = 0
    const step = () => {
      if (++frame % frames === 0) {
        state.tick++
        map.tick()
        screens.drawTick(state)
      }
      context.drawImage(hud, 0, 0)
      screens.draw(context)
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
    window.demo = window.demo || {}
    window.demo[id] = { map, screens, state, speech }
  }
  run('map', 1, 3)
  run('info', 2, 4)

  // ---- the check against the emulator (tools/screens_verify.py pictures) ----
  const palette = data.palette.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)))
  window.verifyPicture = (pic) => {
    const ents = pic.entities
    const word16 = (i) => (((ents[i] << 8) | ents[i + 1]) << 16) >> 16
    const entities = []
    for (let n = 0; n < 14; n++) {
      const a = 16 * n
      entities.push({ state: ents[a + 1], zone: word16(a + 2), destination: ents[a + 14], mapX: word16(a + 10), mapY: word16(a + 12), cls: pic.classes[ents[a]], stats: pic.stats.slice(8 * n, 8 * n + 3) })
    }
    const hull = []
    for (let n = 15; n < 256; n++) if (ents[16 * n + 1] === 1) hull.push({ mapX: word16(16 * n + 10), mapY: word16(16 * n + 12) })
    const state = { tick: pic.tick, pointer: { x: pic.pointer[0], y: pic.pointer[1] }, entities, hull, counts: pic.counts, suit: !!pic.suit, officer: pic.officer }
    const random = new Random(pic.seed)
    const speech = new Speech({ random, texts: messages.text, words: messages.words, sound: () => {}, period: () => {} })
    speech.block.set(pic.speech)
    const e = entities[pic.slot]
    speech.droid = { id: pic.slot, model: e.cls, state: e.state, stats: e.stats, cause: 0, zone: e.zone, e: e.destination }
    const { map, screens: s } = make(state, random, speech)
    Object.assign(map, {
      mode: pic.mode, group: pic.group, slot: pic.slot, view: !!pic.view, help: pic.icons[0], orders: pic.icons[1], viewIcon: pic.icons[2], ordersGroup: pic.groups[0], viewGroup: pic.groups[1], count: pic.count
    })
    s.room = pic.room
    s.bars = pic.before.slice()
    map.tick()
    s.drawTick(state)
    const result = null
    // The emulator's lines 0-134, with the remake's corner and view drawn over them
    const screen = Uint8Array.from(atob(pic.screen), (c) => c.charCodeAt(0))
    const canvas = document.createElement('canvas')
    canvas.width = 320
    canvas.height = 135
    const context = canvas.getContext('2d')
    const want = context.createImageData(320, 135)
    for (let i = 0; i < screen.length; i++) {
      const p = palette[screen[i]]
      want.data.set([p[0], p[1], p[2], 255], i * 4)
    }
    context.putImageData(want, 0, 0)
    s.draw(context)
    const got = context.getImageData(0, 0, 320, 135).data
    const differ = []
    for (let i = 0; i < screen.length; i++) {
      if (got[i * 4] !== want.data[i * 4] || got[i * 4 + 1] !== want.data[i * 4 + 1] || got[i * 4 + 2] !== want.data[i * 4 + 2]) differ.push([i % 320, Math.floor(i / 320)])
    }
    const typed = speech.typed
    const theirs = pic.speechTexts[0]
    const speechSame = !theirs ? !typed || pic.slot === 0 : !!typed && typed.count === theirs.count && theirs.glyphs.every((g, i) => typed.glyphs[i] === g)
    return {
      tick: pic.tick, mode: pic.mode, slot: pic.slot, differ: differ.length, first: differ.slice(0, 6),
      bars: pic.mode === 2 ? [s.bars.join(','), pic.bars.join(',')] : null,
      speech: speechSame, room: pic.group === 2 ? [s.room, pic.room] : null,
      sounds: result ? result.sounds : null, seed: random.x
    }
  }
  window.ready = true
}

main()
