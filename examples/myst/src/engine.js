// The Myst card engine: cards, hotspots, scripts, images, transitions and movies, reimplemented from the
// card data in the user's own copy of Myst (see tools/extract_myst.py). Behaviour follows ScummVM's
// Mohawk engine, which documents how the original works.

import { AssetCache, Hotspots, Video } from '../../../index.js'
import State from './state.js'

const W = 544
const H = 333

// Transition types (ScummVM TransitionType)
const T = { leftToRight: 0, rightToLeft: 1, slideLeft: 2, slideRight: 3, dissolve: 4, topToBottom: 5, bottomToTop: 6, slideTop: 7, slideBottom: 8, partRight: 9, partLeft: 10, copy: 11, none: 999 }

// Area types and flags (extract_myst.py names, ScummVM myst_areas.h)
// How each transition is drawn by Tenkai's BufferedScene; anything else dissolves
const WIPES = {
  [T.leftToRight]: 'wipeRight', [T.slideRight]: 'wipeRight', [T.partRight]: 'wipeRight',
  [T.rightToLeft]: 'wipeLeft', [T.slideLeft]: 'wipeLeft', [T.partLeft]: 'wipeLeft',
  [T.topToBottom]: 'wipeDown', [T.slideBottom]: 'wipeDown',
  [T.bottomToTop]: 'wipeUp', [T.slideTop]: 'wipeUp'
}

const NAV = { forward: 6, left: 8, right: 7 }
const ENABLED = 2
const SUBIMAGES = 1
const UNKNOWN_FLAG = 4

// Linking: start cards and stacks by age index (ScummVM _startCard / _stackMap); only Myst is in this demo
const START_CARD = [1282, 2029, 4396, 6122, 3137, 1, 5038, 4134, 10000, 4739, 4741]
const AGE_NAMES = ['Selenitic Age', 'Stoneship Age', 'Myst', 'Mechanical Age', 'Channelwood Age', 'Credits', 'D\'ni', 'Myst', 'Credits', 'Myst', 'Myst']

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

class Engine {
  // view is a Tenkai BufferedScene: its back buffer and screen are Myst's, and movies are its entities
  constructor (data, audio, view, options = {}) {
    this.data = data
    this.audio = audio
    this.view = view
    this.state = new State()
    this.back = view.back
    this.screen = view.screen
    this.images = new AssetCache({ base: 'build/' })
    this.hotspots = new Hotspots()
    this.videos = []
    this.videoCount = 0
    this.muted = !!options.muted
    // The clock puzzle code reads, in milliseconds: the game's own time, so it pauses with the game
    this.now = options.clock || (() => performance.now())
    this.mainCursor = 100
    this.cursorHidden = 0
    this.busy = false
    this.message = null
  }

  // Images

  // An image by stack and id, as {element, ready}
  image (id, stack = this.stack) {
    var ext = this.data[stack].png.has(id) ? 'png' : 'jpg'
    return this.images.image(stack + '/img/' + id + '.' + ext)
  }

  // Copy part of an image into a canvas (ScummVM copyImageSectionToBackBuffer). Source rectangles are in
  // bitmap coordinates, counted from the bottom; the image is bottom-aligned in the destination.
  copySection (ctx, img, src, dest) {
    if (!img) return
    var [sl, st] = src
    var [dl, dt, dr, db] = dest
    var destH = db - dt
    var h = Math.min(img.height, destH)
    var top = img.height - (st + h)
    if (destH > H) top += destH - H
    dt = db - h
    var width = Math.min(img.width, dr - dl)
    var height = h
    if (sl + width > img.width) width = img.width - sl
    if (st + height > img.height) height = img.height - st
    if (width <= 0 || height <= 0) return
    ctx.drawImage(img, sl, Math.max(0, top), width, height, dl, dt, width, height)
  }

  async preload (ids, stack = this.stack) {
    await Promise.all(ids.filter((id) => id > 0 && id !== 0xFFFF).map((id) => this.image(id, stack).ready))
  }

  // Cards

  get card () { return this.cards ? this.cards[this.cardId] : null }

  backgroundImageId (card = this.card) {
    if (!card.conditionalImages) return card.image
    var id = 0
    for (var c of card.conditionalImages) {
      var v = this.var(c.var)
      if (v < c.values.length) id = c.values[v]
    }
    return id
  }

  // Every image a card may draw right now, so they can be loaded before it appears
  cardImages (card) {
    var ids = [this.backgroundImageId(card)]
    var visit = (a) => {
      if (a.images) {
        var v = a.imageVar === 0xFFFF ? 0 : this.var(a.imageVar)
        var sub = a.images[a.images.length === 1 ? 0 : v]
        if (sub) ids.push(sub.image)
      }
      ;(a.children || []).forEach(visit)
    }
    card.areas.forEach(visit)
    for (var r of card.resources || []) if (r.type === 'image') ids.push(r.id)
    // 0xFFFF means 'the card's own background'; 0 means no image
    return ids.filter((id) => id && id !== 0xFFFF)
  }

  async changeStack (stack, cardId, transition = T.dissolve) {
    this.stack = stack
    this.cards = this.data[stack].cards
    this.audio.stopBackground()
    await this.changeCard(cardId, transition)
  }

  async changeCard (cardId, transition = T.dissolve) {
    var card = this.cards[cardId]
    if (!card) return console.warn('No card', cardId)

    // Leave the current card
    if (this.cardId != null && this.card && this.card.exit) await this.runScript(this.card.exit, null, 'exit')
    this.stopVideos()
    this.imagerEntered = null
    this.towerMap = null
    this.cursorOverride = null

    this.cardId = cardId
    this.enabled = card.areas.map((a) => !!(a.flags & ENABLED))
    this.setupHotspots(card)
    this.invoking = null
    this.runner = null

    await this.preload(this.cardImages(card))
    this.audio.applyBlock(this.stack, card.sound, this.state)
    if (card.init) await this.runScript(card.init, null, 'init')

    var before = this.copyScreen()
    this.drawCard()
    await this.transition(before, transition)

    // Movies that start with the card
    card.areas.forEach((a) => {
      var area = this.selected(a)
      if (area && area.type === 'video' && area.playOnCardChange) this.playVideo(area)
    })
    if (this.imagerEntered) this.imagerEntered()
  }

  // The area an action switch currently passes clicks and drawing to
  selected (area) {
    if (area.type !== 'actionSwitch' && area.type !== 'imageSwitch' && !area.children) return area
    if (!area.children || !area.children.length) return area.type === 'imageSwitch' ? null : area
    if (area.switchVar === 0xFFFF) return area.children.length === 1 ? area.children[0] : null
    var v = this.var(area.switchVar)
    if (area.children.length === 1) return v ? area.children[0] : null
    return area.children[v] || null
  }

  drawCard () {
    var ctx = this.back.getContext('2d')
    var bg = this.image(this.backgroundImageId()).element
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, W, H)
    if (bg.complete) this.copySection(ctx, bg, [0, 0], [0, 0, W, 332])
    this.card.areas.forEach((a) => { if (a.flags & SUBIMAGES) this.drawArea(a, ctx) })
    this.screen.getContext('2d').drawImage(this.back, 0, 0)
  }

  // Draw an area's current sub-image (ScummVM MystAreaImageSwitch::drawDataToScreen)
  drawArea (area, ctx, state) {
    var child = this.selected(area)
    if (child && child !== area && child.images) this.drawArea(child, ctx)
    if (!area.images || !area.images.length) return
    var v = state != null ? state : (area.imageVar === 0xFFFF ? null : this.var(area.imageVar))
    var index
    if (v === null) {
      if (area.images.length !== 1) return
      index = 0
    } else if (area.images.length === 1) {
      if (!v) return
      index = 0
    } else {
      if (v >= area.images.length) return
      index = v
    }
    var sub = area.images[index]
    var id = sub.image === 0xFFFF ? this.backgroundImageId() : sub.image
    var [l, t, r, b] = area.rect
    var src = sub.rect ? [sub.rect[0], sub.rect[1]] : [l, H - b]
    var entry = this.image(id)
    if (entry.element.complete && entry.element.naturalWidth) this.copySection(ctx, entry.element, src, [l, t, r, b])
    else entry.ready.then((img) => { this.copySection(ctx, img, src, [l, t, r, b]); this.refreshScreen(area.rect) })
  }

  // Redraw every area showing this variable, on both buffers (ScummVM MystCard::redrawArea)
  redrawArea (v, update = true) {
    var visit = (a) => {
      if (a.imageVar === v && (a.flags & SUBIMAGES)) {
        this.drawArea(a, this.back.getContext('2d'))
        if (update) this.refreshScreen(a.rect)
      }
      ;(a.children || []).forEach(visit)
    }
    this.card.areas.forEach(visit)
  }

  refreshScreen (rect) {
    this.view.copyToScreen(rect)
  }

  copyScreen () {
    return this.view.snapshot()
  }

  // Transitions between the previous screen and the new one. The slides and parts are drawn as wipes.
  transition (before, type, rect = [0, 0, W, H], duration) {
    if (type === T.none || type === T.copy || !before) return Promise.resolve()
    var wipe = WIPES[type] || 'dissolve'
    return this.view.transition(before, { type: wipe, rect, duration: duration || (wipe === 'dissolve' ? 280 : 220) })
  }

  // Called every frame by the game: puzzle code that runs over time (ScummVM's *_run functions)
  tick (now) {
    if (this.runner) this.runner(now)
  }

  // Movies

  videoPath (name) {
    var parts = name.replace(/\\/g, '/').toLowerCase().split('/').filter(Boolean)
    var file = parts.pop()
    var stack = parts.pop()
    return 'build/mov/' + stack + '/' + file + '.mp4'
  }

  // Movies are Tenkai Video entities in the view, drawn over the screen
  addVideo (src, x, y, options) {
    var v = new Video(Object.assign({ src, x, y, muted: this.muted }, options))
    this.videos.push(v)
    this.view.addEntity('video' + (++this.videoCount), v)
    return v
  }

  removeVideo (v) {
    this.videos = this.videos.filter((x) => x !== v)
    this.view.removeEntity(v.name)
  }

  // Play a movie area. Options override its position, looping and time range (seconds).
  playVideo (area, options = {}) {
    var v = this.addVideo(this.videoPath(options.file || area.video), options.left != null ? options.left : area.left,
      options.top != null ? options.top : area.top,
      { loop: options.loop != null ? options.loop : !!area.loop, start: options.start, end: options.end, reverse: options.reverse })
    var done = v.play().then(() => {
      // The last frame stays on screen
      if (!v.loop) {
        v.draw(this.screen.getContext('2d'))
        this.removeVideo(v)
      }
    })
    var blocking = options.blocking != null ? options.blocking : area.blocking
    return blocking ? done : Promise.resolve()
  }

  // Fullscreen movies are centred on the screen once their size is known
  async playFullscreen (stack, name) {
    var v = this.addVideo('build/mov/' + stack + '/' + name + '.mp4', 0, 0)
    v.element.addEventListener('loadedmetadata', () => {
      v.x = Math.round((W - v.videoWidth) / 2)
      v.y = Math.round((H - v.videoHeight) / 2)
    })
    this.skipVideo = () => v.stop()
    await v.play()
    this.skipVideo = null
    this.removeVideo(v)
  }

  stopVideos () {
    for (var v of this.videos.slice()) {
      v.stop()
      this.view.removeEntity(v.name)
    }
    this.videos = []
  }

  // Variables

  var (v) { return this.state.get(this.stack, v) }

  // Input

  // Each of the card's areas is a Tenkai hotspot. Areas with the unknown flag catch the mouse even when
  // disabled, hiding what is beneath. As in the original, a click acts on release wherever the mouse is.
  setupHotspots (card) {
    this.hotspots.clear()
    card.areas.forEach((area, i) => {
      this.hotspots.add({
        rect: area.rect,
        enabled: () => this.enabled[i] || !!(area.flags & UNKNOWN_FLAG),
        cursor: () => this.areaCursor(i),
        onDown: () => this.areaDown(area, i),
        onDrag: () => this.areaDrag(area),
        onUp: () => this.areaUp(area)
      })
    })
  }

  cursorAt (x, y) {
    if (this.cursorOverride) return this.cursorOverride
    if (this.cursorHidden > 0 || this.busy || !this.card) return this.cursorHidden > 0 ? 0 : this.mainCursor
    return this.hotspots.cursorAt(x, y, this.mainCursor)
  }

  areaCursor (i) {
    if (!this.enabled[i]) return this.mainCursor
    for (var hint of this.card.hints || []) {
      if (hint.area !== i) continue
      var c = hint.cursor
      if (c === -1) c = hint.cursors[this.var(hint.var)]
      return c ? c : this.mainCursor
    }
    return this.mainCursor
  }

  mouseDown (x, y) {
    this.mouse = [x, y]
    if (this.busy || !this.card) return
    this.hotspots.mouseDown(x, y)
  }

  mouseMove (x, y) {
    this.mouse = [x, y]
    this.hotspots.mouseMove(x, y)
  }

  mouseUp (x, y) {
    this.mouse = [x, y]
    if (this.message) {
      this.message = null
      this.hotspots.pressed = null
      return
    }
    return this.hotspots.mouseUp(x, y)
  }

  areaDown (area, i) {
    this.clicked = this.enabled[i] ? area : null
    // Drag areas act on mouse down, while dragging and on release (levers, wheels, page corners)
    if (this.clicked && area.drag) {
      this.dragging = area
      this.dragQueue = this.queueOp(area, area.drag.downOp)
    }
  }

  areaDrag (area) {
    if (this.dragging === area && !this.dragBusy) {
      this.dragBusy = true
      this.dragQueue = this.queueOp(area, area.drag.dragOp).then(() => { this.dragBusy = false })
    }
  }

  async areaUp (area) {
    var clicked = this.clicked
    this.clicked = null
    if (this.dragging === area) {
      this.dragging = null
      this.busy = true
      try { await this.queueOp(area, area.drag.upOp) } finally { this.busy = false }
      return
    }
    if (this.busy || clicked !== area) return
    this.busy = true
    try {
      await this.handleClick(area)
    } finally {
      this.busy = false
    }
  }

  // Drag opcodes run one after another, never overlapping
  queueOp (area, code) {
    var prev = this.dragQueue || Promise.resolve()
    return prev.then(() => { this.invoking = area; return this.op(code, area.imageVar, []) })
  }

  async handleClick (area) {
    if (area.type === 'actionSwitch' || area.type === 'imageSwitch') {
      var child = this.selected(area)
      if (child && child !== area) return this.handleClick(child)
      return
    }
    if (area.type === 'action' || area.type === 'video') return this.runScript(area.script || [], area)
    if (area.drag) { this.invoking = area; return this.op(area.drag.upOp, area.imageVar, []) }
    if (area.type === 'hover') return
    if (!area.dest) return
    this.invoking = area
    return this.op(NAV[area.type] || 48, 0, [])
  }

  // Scripts

  async runScript (script, area, kind) {
    for (var entry of script) {
      var invoking = area
      if (kind && this.card) {
        // Init and exit scripts name the area they act for by index
        invoking = entry.resource != null ? this.card.areas[entry.resource] : null
      }
      this.invoking = invoking
      await this.op(entry.opcode, entry.var, entry.args)
    }
  }

  async op (code, v, args) {
    var s = this.state
    var stack = this.stack
    switch (code) {
      // Generic opcodes (ScummVM myst_scripts.cpp)
      case 0: s.toggle(stack, v); this.redrawArea(v); return
      case 1: if (s.set(stack, v, args[0])) this.redrawArea(v); return
      case 2: case 12: case 13: {
        var value = this.var(v)
        var dest = value ? args[value - 1] : (this.invoking && this.invoking.dest)
        if (dest) await this.changeCard(dest, code === 12 ? T.leftToRight : code === 13 ? T.rightToLeft : T.dissolve)
        return
      }
      case 3: return this.takePage(v)
      case 4: this.drawCard(); return
      case 6: return this.changeCard(this.invoking.dest, T.dissolve)
      case 7: return this.changeCard(this.invoking.dest, T.partRight)
      case 8: return this.changeCard(this.invoking.dest, T.partLeft)
      case 22: return this.changeCard(this.invoking.dest, T.topToBottom)
      case 48: return this.changeCard(this.invoking.dest, T.copy)
      case 9: if (this.invoking && this.invoking.video) return this.playVideo(Object.assign({}, this.invoking, { blocking: 1 })); return
      case 10: s.toggle(stack, v); return
      case 14: {
        var parent = this.parentOf(this.invoking)
        if (parent) { this.drawArea(parent, this.back.getContext('2d'), args[0]); this.drawArea(parent, this.screen.getContext('2d'), args[0]) }
        return
      }
      case 15: this.redrawArea(v); return
      case 16: await this.changeCard(args[0], T.none); return this.animatedUpdate(args.slice(2, 2 + args[1]), 0)
      case 17: this.savedCard = this.cardId; return this.changeCard(args[0], args[1])
      case 18: if (this.savedCard) return this.changeCard(this.savedCard, args[0]); return
      case 19: case 20: case 23: {
        for (var i = 0; i < args[0]; i++) {
          var idx = args[i + 1] === 0xFFFF ? this.card.areas.indexOf(this.invoking) : args[i + 1]
          if (idx < 0 || idx >= this.enabled.length) continue
          this.enabled[idx] = code === 19 ? true : code === 20 ? false : !this.enabled[idx]
        }
        return
      }
      case 21: return this.animatedUpdate(args, 0)
      case 24: this.audio.effect(stack, args[0] === 4197 ? 4191 : args[0]); return
      case 26: this.audio.stopBackground(); return
      case 27: this.audio.stopEffects(); return this.audio.effect(stack, args[0])
      case 28: this.refreshScreen(args[0] === 0xFFFF ? this.invoking.rect : [args[0], args[1], args[2], args[3]]); return
      case 29: case 33: {
        var id = args[0] === 7158 ? 7178 : args[0]
        var src = [args[1], args[2]]
        var dl = args[5] === 0xFFFF ? 0 : args[5]
        var dt = args[6] === 0xFFFF ? 0 : args[6]
        var dst = [dl, dt, dl + (args[3] - args[1]), dt + (args[4] - args[2])]
        var img = await this.image(id).ready
        this.copySection((code === 29 ? this.back : this.screen).getContext('2d'), img, src, dst)
        return
      }
      case 30: return this.audio.applyBlock(stack, this.readSoundBlock(args), s)
      case 31: { var sid = args[this.var(v)]; if (sid) this.audio.effect(stack, sid); return }
      case 32: return
      case 34: return this.changeCard(args[0], args[1])
      case 35: {
        var full = await this.image(args[0]).ready
        this.copySection(this.screen.getContext('2d'), full, [0, 0], [0, 0, W, H])
        await wait(200)
        return this.changeCard(args[1], args[2])
      }
      case 36: this.mainCursor = args[0]; return
      case 37: this.cursorHidden++; return
      case 38: this.cursorHidden = Math.max(0, this.cursorHidden - 1); return
      case 39: return wait(args[0])
      case 40: return this.link(args[0], args[1], args[2])
      case 41: {
        await this.changeCard(args[0], T.none)
        if (args[1]) this.audio.effect(stack, args[1])
        return this.animatedUpdate(args.slice(4, 4 + args[3]), args[2])
      }
      case 42: if (args[0]) this.audio.effect(stack, args[0]); return this.animatedUpdate(args.slice(3, 3 + args[2]), args[1])
      case 43: this.savedCursor = this.mainCursor; return
      case 44: this.mainCursor = this.savedCursor || 100; return
      case 46: return this.audio.waitEffect()
      case 0xFFFF: return
    }
    if (stack === 'intro') return this.introOp(code, v, args)
    if (stack === 'dunny') return this.dniOp(code, v, args)
    return this.mystOp(code, v, args)
  }

  readSoundBlock (args) {
    var i = 0
    var next = () => { var x = args[i++]; return x > 32767 ? x - 65536 : x }
    var sound = next()
    var block = { sound }
    if (sound > 0 || sound === -2) block.volume = args[i++]
    else if (sound === -4) {
      block.var = args[i++]
      block.list = []
      var n = args[i++]
      for (var k = 0; k < n; k++) {
        var action = next()
        var item = { action }
        if (action === -2 || action >= 0) item.volume = args[i++]
        block.list.push(item)
      }
    }
    return block
  }

  parentOf (area) {
    var found = null
    var visit = (a) => { if ((a.children || []).includes(area)) found = a; (a.children || []).forEach(visit) }
    this.card.areas.forEach(visit)
    return found
  }

  // Directional updates reveal rectangles of the new picture with a transition
  async animatedUpdate (args, delay) {
    for (var i = 0; i + 5 < args.length; i += 6) {
      var before = this.copyScreen()
      this.refreshScreen([args[i], args[i + 1], args[i + 2], args[i + 3]])
      await this.transition(before, args[i + 4], [args[i], args[i + 1], args[i + 2], args[i + 3]], Math.max(150, args[i + 5] * (delay || 10)))
    }
  }

  takePage (v) {
    var g = this.state.globals
    var cursor = v === 41 ? 800 : (v === 25 || v === 102) ? 801 : 802
    var old = g.heldPage
    this.state.toggle(this.stack, v)
    if (old !== g.heldPage) {
      this.redrawArea(v)
      this.mainCursor = g.heldPage ? cursor : 100
    }
  }

  // Linking to another Age. Only Myst Island is part of this demo.
  async link (age, srcSound, dstSound) {
    this.audio.stopEffects()
    if (START_CARD[age] && this.data[this.stackFor(age)]) {
      await this.audio.effect(this.stack, srcSound)
      this.state.globals.currentAge = age
      await this.changeStack(this.stackFor(age), START_CARD[age], T.dissolve)
      this.audio.effect(this.stack, dstSound)
    } else {
      this.message = 'The ' + (AGE_NAMES[age] || 'Age') + ' is not part of this demo.'
    }
  }

  stackFor (age) { return age === 2 || age === 7 ? 'myst' : age === 6 ? 'dunny' : null }

  get videoPlaying () { return this.videos.some((v) => !v.ended && !v.loop) }

  // Intro stack opcodes (ScummVM myst_stacks/intro.cpp)
  async introOp (code, v, args) {
    if (code === 200) {
      // Logos and the falling book, then the book on the ground
      setTimeout(async () => {
        this.cursorHidden++
        for (var name of ['broder', 'cyanlogo', 'intro']) await this.playFullscreen('intro', name)
        this.cursorHidden = Math.max(0, this.cursorHidden - 1)
        this.changeCard(2, T.rightToLeft)
      }, 0)
    } else if (code === 201) {
      // The open book: wait, show the linking panel and play the fly-by, then the panel image
      var area = this.invoking
      setTimeout(async () => {
        await wait(5000)
        if (this.cardId !== 3) return
        var img = await this.image(4).ready
        this.copySection(this.screen.getContext('2d'), img, [0, 0], [0, 0, W, H])
        await this.playVideo(Object.assign({}, area, { blocking: 1 }))
        if (this.cardId === 3) this.changeCard(5, T.rightToLeft)
      }, 0)
    } else if (code === 100) {
      // Touch the linking panel
      this.cursorHidden++
      await this.audio.effect('intro', 5)
      await this.changeStack('myst', START_CARD[State.AGE_MYST], T.dissolve)
      this.audio.effect('myst', 5134)
      this.cursorHidden = Math.max(0, this.cursorHidden - 1)
    }
  }

  // Myst Island opcodes for the puzzles in this demo (ScummVM myst_stacks/myst.cpp); the rest do nothing
  async mystOp (code, v, args) {
    var s = this.state
    switch (code) {
      case 113: // Dock vault opens when every marker switch is on except the dock's
        if (s.allMarkersOnExceptDock()) {
          s.myst.dockVaultState = s.globals.heldPage !== State.PAGE.white ? 2 : 1
          this.audio.effect('myst', args[0])
          this.redrawArea(41, false)
          return this.animatedUpdate(args.slice(3, 3 + args[2]), args[1])
        }
        return
      case 114: case 198: // Dock vault closes
        if (code === 198 || s.allMarkersOn()) {
          if (s.myst.dockVaultState === 1 || s.myst.dockVaultState === 2) s.myst.dockVaultState = 0
          this.audio.effect('myst', args[0])
          this.redrawArea(41, false)
          return this.animatedUpdate(args.slice(3, 3 + args[2]), args[1])
        }
        return
      case 115: return this.bookGivePage(v, args)
      case 221: return this.greenBook()

      // Library: the tower elevator, the tower rotation map and the bookcase stairs
      case 119: {
        this.cursorHidden++
        this.audio.stopEffects()
        this.audio.pauseBackground()
        await this.playVideo({ video: '/qtw/myst/' + (args[0] ? 'libup' : 'libdown'), left: 216, top: 78 }, { blocking: 1 })
        this.audio.resumeBackground()
        this.cursorHidden = Math.max(0, this.cursorHidden - 1)
        return
      }
      case 202: return this.towerMapInit(args)

      // Clock tower: wheels set the time, the lever turns the gears (ScummVM o_clock*)
      case 116: return this.clockWheelsExecute(args[0])
      case 186: return this.clockWheelStartTurn(2)
      case 189: return this.clockWheelStartTurn(1)
      case 188: this.runner = null; return
      case 212: return this.clockGearsInit()
      case 126: case 138: this.leverFrame(this.invoking, 0); this.cursorOverride = 700; if (code === 126) { this.clock.alone = false; this.clock.pulled = false } return
      case 144: case 145: return this.clockLeverMove(code === 144)
      case 127: return this.clockLeverEnd()
      case 139: if (this.pullLever(this.invoking) && this.clock.weight !== 0) return this.clockReset(); return
      case 140: this.cursorOverride = null; return this.releaseLever(this.invoking)
      case 106: return this.towerRotationStart()
      case 108: return this.towerRotationEnd()
      case 209: return this.bookcaseTransformInit(args)

      // Library books: turn pages, held corners keep turning (ScummVM libraryBook_* / libraryCombinationBook*)
      case 200:
        this.book = { page: 0, pages: args[0], base: args[1], sounds: [args[2], args[3]] }
        return
      case 101: return this.turnBookPage(-1)
      case 102: return this.turnBookPage(1)
      case 178: case 179:
        this.state.tempVar = code === 179 ? 1 : -1
        this.turnBookPage(this.state.tempVar)
        return this.startBookRunner(false)
      case 190: case 191:
        this.state.tempVar = 0
        this.turnCombinationPage(code === 190 ? 1 : -1)
        return this.startBookRunner(true)
      case 180: this.runner = null; return

      // Fireplace grid (card 4162)
      case 211: s.myst.fireplaceLines = [0, 0, 0, 0, 0, 0]; return
      case 103: return this.fireplaceButton(v, args[0])
      case 104: return this.playVideo({ video: '/qtw/myst/' + (args[0] ? 'fpout' : 'fpin'), left: 167, top: 4 }, { blocking: 1 })

      // Forechamber imager (card 4698)
      case 208: return this.imagerInit()
      case 109: return this.imagerChangeSelection(v, args[0] > 32767 ? args[0] - 65536 : args[0])
      case 117: return this.imagerPlay(args)
      case 118: return this.imagerErase(args)
      case 199: if (this.runner === this.imagerValidationRunner) this.runner = null; return
      default:
        if (code >= 100 && code < 400) console.debug('Myst opcode not in this demo:', code, 'card', this.cardId)
    }
  }

  async bookPageSound () {
    this.audio.effect('myst', this.book.sounds[Math.random() < 0.5 ? 0 : 1])
  }

  async turnBookPage (dir) {
    var b = this.book
    if (!b || b.page + dir < 0 || b.page + dir >= b.pages) return
    b.page += dir
    var img = await this.image(b.base + b.page).ready
    this.copySection(this.screen.getContext('2d'), img, [0, 0], [0, 0, W, H])
    this.bookPageSound()
  }

  // The combination book turns faster the longer a corner is held
  async turnCombinationPage (dir) {
    var b = this.book
    if (!b || b.page + dir < 0 || b.page + dir >= b.pages) return
    this.state.tempVar += dir
    if (Math.abs(this.state.tempVar) <= 5) b.page += dir
    else { b.page += 5 * dir; this.state.tempVar = 5 * dir }
    b.page = Math.max(0, Math.min(b.pages - 1, b.page))
    var img = await this.image(b.base + b.page).ready
    this.copySection(this.screen.getContext('2d'), img, [0, 0], [157, 113, 446, 220])
    this.bookPageSound()
  }

  startBookRunner (combination) {
    var last = this.now()
    this.runner = (now) => {
      if (now < last + 500) return
      last = now
      var t = this.state.tempVar
      if (!t) return
      if (combination) this.turnCombinationPage(t > 0 ? 1 : -1)
      else this.turnBookPage(t > 0 ? 1 : -1)
    }
  }

  // A fireplace button presses in or out with a short animation; each row of eight is a bit pattern
  async fireplaceButton (v, bit) {
    var lines = this.state.myst.fireplaceLines
    var rect = this.invoking.rect
    var ctx = this.screen.getContext('2d')
    var on = lines[v - 17] & bit
    var frames = []
    for (var i = 4779; i <= 4795; i += 2) frames.push(i)
    if (on) frames.reverse()
    for (var id of frames) {
      var img = await this.image(id).ready
      this.copySection(ctx, img, [0, 0], rect)
      await wait(16)
    }
    if (on) { this.refreshScreen(rect); lines[v - 17] &= ~bit } else lines[v - 17] |= bit
  }

  // The imager plays its current selection when the card is entered (ScummVM imager_run)
  imagerInit () {
    var select = this.invoking
    this.imagerEntered = () => {
      var m = this.state.myst
      this.imagerMovieArea = select.children[this.var(51)]
      if (m.imagerActive && m.imagerSelection === 67 && this.imagerMovieArea && this.imagerMovieArea.video) {
        this.imagerVideo = null
        this.playVideo(this.imagerMovieArea, { start: 1814 / 600, end: 4204 / 600, loop: true })
      }
    }
  }

  imagerChangeSelection (v, delta) {
    var m = this.state.myst
    if (this.imagerStep === 10) return
    this.imagerStep = 0
    var d1 = Math.floor(m.imagerSelection / 10) % 10
    var d2 = m.imagerSelection % 10
    if (v === 35 && delta > 0 && d1 < 9) d1++
    else if (v === 35 && delta < 0 && d1 > 0) d1--
    else if (v === 36 && delta > 0 && d2 < 9) d2++
    else if (v === 36 && delta < 0 && d2 > 0) d2--
    m.imagerSelection = 10 * d1 + d2
    m.imagerActive = 0
    this.redrawArea(v)
  }

  async imagerPlay (args) {
    var m = this.state.myst
    var video = this.var(51)
    this.audio.effect('myst', 4698)
    var button = await this.image(4699).ready
    this.copySection(this.screen.getContext('2d'), button, [0, 0], [261, 257, 293, 332])
    await wait(200)
    this.refreshScreen([261, 257, 293, 332])
    this.cursorHidden++
    if (!m.imagerActive && video !== 3) this.audio.effect('myst', args[0])
    this.stopVideos()
    var area = this.card.areas[3].children[video]
    if (video === 0 || video === 3 || video === 4) {
      if (area && area.video) await this.playVideo(area, { blocking: 1 })
    } else if (video === 1) {
      // The mountain rises out of the water, or sinks back
      var mountain = { video: '/qtw/myst/vltmntn', left: 159, top: 96 }
      if (m.imagerActive) { this.playVideo(mountain, { start: 11180 / 600, end: 16800 / 600 }); m.imagerActive = 0 } else { this.playVideo(mountain, { start: 0, end: 11180 / 600 }); m.imagerActive = 1 }
    } else if (video === 2) {
      if (m.imagerActive) {
        this.audio.effect('myst', args[1])
        this.playVideo(area, { start: 4204 / 600, end: 6040 / 600, loop: false })
        m.imagerActive = 0
      } else {
        await this.playVideo(area, { start: 0, end: 1814 / 600, loop: false, blocking: 1 })
        this.playVideo(area, { start: 1814 / 600, end: 4204 / 600, loop: true })
        m.imagerActive = 1
      }
    }
    this.cursorHidden = Math.max(0, this.cursorHidden - 1)
  }

  // Holding the red button starts a sequence of pulses; releasing it at the right moment erases the selection
  async imagerErase (args) {
    var m = this.state.myst
    this.imagerRed = this.parentOf(this.invoking)
    this.imagerSounds = args.slice(0, 4)
    this.imagerCard = args[4]
    var step = this.imagerStep || 0
    if (step === 0) {
      var next = this.now() + 100
      this.imagerValidationRunner = (now) => {
        if (now < next) return
        next = now + 100
        var red = this.imagerRed
        if (red) { this.drawArea(red, this.screen.getContext('2d'), 1); setTimeout(() => this.drawArea(red, this.screen.getContext('2d'), 0), 50) }
        var st = this.imagerStep || 0
        if (st < 6) this.audio.effect('myst', this.imagerSounds[0])
        else if (st < 10) this.audio.effect('myst', this.imagerSounds[1])
        else if (st === 10) this.audio.effect('myst', this.imagerSounds[2])
        this.imagerStep = st + 1
        if (this.imagerStep === 11) {
          this.imagerStep = 0
          this.runner = null
          this.changeCard(this.imagerCard, T.bottomToTop)
        }
      }
      this.runner = this.imagerValidationRunner
    } else if (step < 7) {
      await this.audio.effect('myst', this.imagerSounds[2])
      this.imagerStep = 0
    } else if (step < 11) {
      await this.audio.effect('myst', this.imagerSounds[3])
      if (m.imagerErased[m.imagerSelection] != null) m.imagerErased[m.imagerSelection] = 1
      m.imagerActive = 0
      this.imagerStep = 0
    }
  }

  // Levers: a videoInfo area shows one of its frames according to how far down the mouse is
  async leverFrame (area, frame) {
    var v = area.video
    var img = await this.image(v.first + frame).ready
    this.copySection(this.screen.getContext('2d'), img, [0, 0], [v.left, v.top, v.left + v.width, v.top + v.height])
  }

  leverStep (area) {
    var steps = area.drag.stepsV
    var [, t, , b] = area.rect
    return Math.max(0, Math.min(steps - 1, Math.floor(((this.mouse[1] - t) * steps) / (b - t))))
  }

  // Returns true when the lever is pulled all the way
  pullLever (area) {
    var step = this.leverStep(area)
    this.leverFrame(area, step)
    return step === area.drag.stepsV - 1
  }

  async releaseLever (area) {
    for (var i = this.leverStep(area); i >= 0; i--) {
      await this.leverFrame(area, i)
      await wait(16)
    }
  }

  // Wait for every playing movie whose name contains one of these
  async waitMovies (names) {
    await Promise.all(this.videos.filter((v) => names.some((n) => v.element.src.includes(n))).map((v) => v.done))
  }

  async clockWheelsExecute (sound) {
    var m = this.state.myst
    var correct = m.clockTowerHourPosition === 2 && m.clockTowerMinutePosition === 40
    var gears = { video: '/qtw/myst/gears', left: 305, top: 33 }
    if (!m.clockTowerBridgeOpen && correct) {
      this.audio.effect('myst', sound)
      await wait(500)
      await this.playVideo(gears, { start: 0, end: 650 / 600, loop: false, blocking: 1 })
      m.clockTowerBridgeOpen = 1
      this.redrawArea(12)
    } else if (m.clockTowerBridgeOpen && !correct) {
      this.audio.effect('myst', sound)
      await wait(500)
      await this.playVideo(gears, { start: 700 / 600, end: 1300 / 600, loop: false, blocking: 1 })
      m.clockTowerBridgeOpen = 0
      this.redrawArea(12)
    }
  }

  clockWheelTurn (v) {
    var m = this.state.myst
    if (v === 38) m.clockTowerHourPosition = (m.clockTowerHourPosition + 1) % 12
    else m.clockTowerMinutePosition = (m.clockTowerMinutePosition + 5) % 60
  }

  // The wheels turn one step now and then once a second while held
  clockWheelStartTurn (wheel) {
    var sound = this.invoking.lists && this.invoking.lists[0][0]
    if (sound) this.audio.effect('myst', sound)
    this.clockWheelTurn(wheel === 1 ? 39 : 38)
    this.redrawArea(37)
    var last = this.now()
    this.runner = (now) => {
      if (now < last + 1000) return
      last = now
      this.clockWheelTurn(wheel === 1 ? 39 : 38)
      this.redrawArea(37)
    }
  }

  clockGearsInit () {
    var open = this.state.myst.gearsOpen
    this.clock = { gears: open ? [2, 2, 1] : [3, 3, 3], weight: open ? 2214 : 0, pulled: false, alone: false }
    // While the lever is held down the middle gear keeps turning and the weight keeps falling
    this.runner = () => {
      var c = this.clock
      if (c.pulled && !this.videoPlaying && c.weight < 2214) {
        c.alone = true
        this.audio.effect('myst', 5113)
        this.clockGearForward(1)
        this.clockWeightDown()
      }
    }
  }

  clockGearForward (gear) {
    var start = [0, 324, 618]
    var end = [324, 618, 950]
    var c = this.clock
    c.gears[gear] = c.gears[gear] % 3 + 1
    var pos = c.gears[gear] - 1
    this.playVideo({ video: '/qtw/myst/cl1wg' + (gear + 1), left: 224, top: [49, 82, 109][gear] }, { start: start[pos] / 600, end: end[pos] / 600, loop: false })
  }

  clockWeightDown () {
    var c = this.clock
    // The Masterpiece Edition movie reaches the floor one step early, as in the original
    if (c.weight < 2214 - 246) this.playVideo({ video: '/qtw/myst/cl1wlfch', left: 124, top: 0 }, { start: c.weight / 600, end: (c.weight + 246) / 600, loop: false })
    c.weight += 246
  }

  clockLeverMove (left) {
    var c = this.clock
    if (c.pulled) return
    if (this.pullLever(this.invoking)) {
      if (c.weight < 2214) {
        this.audio.effect('myst', 5113)
        this.clockGearForward(1)
        this.clockGearForward(left ? 2 : 0)
        this.clockWeightDown()
      }
      c.pulled = true
    }
  }

  async clockLeverEnd () {
    var c = this.clock
    var lever = this.invoking
    this.cursorHidden++
    c.pulled = false
    await this.waitMovies(['cl1wg1', 'cl1wg2', 'cl1wg3', 'cl1wlfch'])
    if (c.alone) this.audio.effect('myst', 8113)
    await this.releaseLever(lever)
    this.cursorOverride = null
    // Solved: 2, 2, 1
    var m = this.state.myst
    if (c.gears[0] === 2 && c.gears[1] === 2 && c.gears[2] === 1 && !m.gearsOpen) {
      this.audio.effect('myst', 9113)
      await this.playVideo({ video: '/qtw/myst/cl1wlfch', left: 124, top: 0 }, { start: c.weight / 600, end: 2214 / 600, loop: false, blocking: 1 })
      c.weight = 2214
      this.audio.effect('myst', 6113)
      await wait(1000)
      this.audio.effect('myst', 7113)
      await this.playVideo({ video: '/qtw/myst/cl1wggat', left: 195, top: 225 }, { blocking: 1 })
      m.gearsOpen = 1
      this.redrawArea(40)
      this.audio.playBackground('myst', 4113, 16384)
    }
    this.cursorHidden = Math.max(0, this.cursorHidden - 1)
  }

  async clockReset () {
    var c = this.clock
    var m = this.state.myst
    this.cursorHidden++
    this.audio.stopBackground()
    this.audio.effect('myst', 5113)
    this.audio.effect('myst', 9113)
    this.playVideo({ video: '/qtw/myst/cl1wlfch', left: 124, top: 0 }, { start: c.weight / 600, end: 0, reverse: true, loop: false })
    c.weight = 0
    var times = [324, 618, 950]
    for (var g = 0; g < 3; g++) {
      var pos = c.gears[g] - 1
      if (pos !== 2) this.playVideo({ video: '/qtw/myst/cl1wg' + (g + 1), left: 224, top: [49, 82, 109][g] }, { start: times[pos] / 600, end: times[2] / 600, loop: false })
      c.gears[g] = 3
    }
    await this.waitMovies(['cl1wg1', 'cl1wg2', 'cl1wg3', 'cl1wlfch'])
    this.audio.effect('myst', 10113)
    if (m.gearsOpen) {
      this.audio.effect('myst', 6113)
      await wait(1000)
      this.audio.effect('myst', 7113)
      await this.playVideo({ video: '/qtw/myst/cl1wggat', left: 195, top: 225 }, { start: Infinity, end: 0, reverse: true, loop: false, blocking: 1 })
      m.gearsOpen = 0
      this.redrawArea(40)
    }
    this.cursorHidden = Math.max(0, this.cursorHidden - 1)
  }

  // Tower rotation map (card 4378): hold the tower to sweep a line round the map; it stops on a target
  // whose marker switch is on (ScummVM towerRotationMap_*)
  towerMapInit (args) {
    var tm = this.towerMap = { tower: this.invoking, label: this.card.areas[args[0]], clicked: false, speed: 0, blink: false, next: 0, toggle: 0 }
    var center = [383, 124]
    var rect = [106, 42, 459, 273]
    var m = this.state.myst
    var coords = (angle) => {
      var rad = angle * Math.PI / 180
      return [Math.trunc(center[0] + Math.cos(rad) * 310), Math.trunc(center[1] + Math.sin(rad) * 310)]
    }
    tm.computeAngle = () => {
      tm.speed = Math.min(7, tm.speed + (tm.speed >= 7 ? 0 : 2))
      m.towerRotationAngle = (m.towerRotationAngle + tm.speed) % 360
      var a = m.towerRotationAngle
      var mk = m.markers
      tm.overSpot = true
      if (a >= 265 && a <= 277 && mk[9]) a = 271
      else if (a >= 77 && a <= 89 && mk[6]) a = 83
      else if (a >= 123 && a <= 135 && mk[4]) a = 129
      else if (a >= 146 && a <= 158 && mk[2]) a = 152
      else tm.overSpot = false
      if (tm.overSpot) tm.speed = 1
      return a
    }
    tm.drawBuildings = () => {
      var ctx = this.back.getContext('2d')
      this.redrawArea(304, false)
      for (var i = 1; i <= 10; i++) if (this.card.areas[i]) this.drawArea(this.card.areas[i], ctx)
    }
    tm.drawLine = (end, labelVisible) => {
      var ctx = this.back.getContext('2d')
      var bg = this.image(this.backgroundImageId()).element
      this.copySection(ctx, bg, [rect[0], 332 - rect[3]], rect)
      tm.drawBuildings()
      this.drawArea(tm.tower, ctx, 0)
      if (tm.label) this.drawArea(tm.label, ctx, labelVisible ? 1 : 0)
      ctx.save()
      ctx.beginPath()
      ctx.rect(rect[0], rect[1], rect[2] - rect[0], rect[3] - rect[1])
      ctx.clip()
      ctx.strokeStyle = tm.overSpot ? '#ff0000' : '#ffffff'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(center[0] + 0.5, center[1] + 0.5)
      ctx.lineTo(end[0] + 0.5, end[1] + 0.5)
      ctx.stroke()
      ctx.restore()
      this.refreshScreen(rect)
    }
    tm.redraw = () => tm.drawLine(coords(m.towerRotationAngle), false)
    tm.rotate = () => tm.drawLine(coords(tm.computeAngle()), true)
    tm.coords = coords
    this.runner = (now) => {
      if (!m.towerMapInitialized) {
        m.towerMapInitialized = 1
        this.audio.effect('myst', 4378)
        tm.drawBuildings()
        this.refreshScreen(rect)
      }
      if (now <= tm.next) return
      if (tm.clicked) {
        tm.rotate()
        tm.next = now + 100
      } else if (tm.blink && this.audio.effectPlaying) {
        tm.blinkCount = (tm.blinkCount + 1) % 14
        if (tm.label && tm.blinkCount === 7) { this.drawArea(tm.label, this.screen.getContext('2d'), 0) } else if (tm.label && tm.blinkCount === 0) { this.drawArea(tm.label, this.screen.getContext('2d'), 1) }
        tm.next = now + 100
      } else {
        tm.blink = false
        tm.redraw()
        tm.next = now + 500
        tm.toggle = (tm.toggle + 1) % 2
        this.drawArea(tm.tower, this.screen.getContext('2d'), tm.toggle)
      }
    }
  }

  towerRotationStart () {
    var tm = this.towerMap
    if (!tm) return
    tm.blink = false
    tm.clicked = true
    tm.speed = 0
    this.cursorOverride = 700
    var end = tm.coords(this.state.myst.towerRotationAngle)
    tm.computeAngle()
    tm.drawLine(end, true)
    this.audio.effect('myst', 5378, 1, true)
  }

  towerRotationEnd () {
    var tm = this.towerMap
    if (!tm) return
    var m = this.state.myst
    var a = m.towerRotationAngle
    var mk = m.markers
    tm.clicked = false
    this.cursorOverride = null
    if (a >= 265 && a <= 277 && mk[9]) m.towerRotationAngle = 271
    else if (a >= 77 && a <= 89 && mk[6]) m.towerRotationAngle = 83
    else if (a >= 123 && a <= 135 && mk[4]) m.towerRotationAngle = 129
    else if (a >= 146 && a <= 158 && mk[2]) m.towerRotationAngle = 152
    this.audio.effect('myst', 6378)
    tm.blink = true
    tm.blinkCount = 0
  }

  // The bookcase stairs: after the twist movie, the card that follows shows the bookcase moving
  bookcaseTransformInit (args) {
    var m = this.state.myst
    if (!m.bookcaseChanged) return
    var movie = this.invoking.children[this.var(0)]
    var sound = args[0]
    this.runner = async () => {
      this.runner = null
      m.bookcaseChanged = 0
      this.cursorHidden++
      this.audio.effect('myst', sound)
      if (movie && movie.video) this.playVideo(movie)
      var ctx = this.back.getContext('2d')
      if (m.libraryBookcaseDoor) {
        this.copySection(ctx, await this.image(11179).ready, [0, 0], [0, 72, 106, 153])
        var before = this.copyScreen()
        this.refreshScreen([0, 72, 106, 153])
        await this.transition(before, T.bottomToTop, [0, 72, 106, 153], 300)
        await this.audio.effect('myst', 7348)
        this.audio.playBackground('myst', 4348, 16384)
      } else {
        this.copySection(ctx, await this.image(11178).ready, [0, 0], [437, 84, 544, 151])
        this.refreshScreen([437, 84, 544, 151])
        await this.audio.effect('myst', 7348)
        this.audio.playBackground('myst', 4334, 16384)
      }
      this.cursorHidden = Math.max(0, this.cursorHidden - 1)
    }
  }

  // The green book in the fireplace room: Atrus pleads for the white page, then the panel loops
  greenBook () {
    var m = this.state.myst
    var name = m.greenBookOpenedBefore ? 'atrusbk2' : 'atrusbk1'
    var loop = m.greenBookOpenedBefore ? [8800, 9700] : [113200, 116400]
    this.audio.stopEffects()
    this.audio.pauseBackground()
    var movie = { video: '/qtw/myst/' + name, left: 314, top: 76 }
    var cardId = this.cardId
    setTimeout(async () => {
      if (this.state.globals.ending !== State.ENDING.booksDestroyed) await this.playVideo(movie, { blocking: 1, loop: false })
      if (this.cardId === cardId) this.playVideo(movie, { start: loop[0] / 600, end: loop[1] / 600, loop: true })
    }, 0)
  }

  // D'ni: Atrus at his desk (ScummVM myst_stacks/dni.cpp)
  dniOp (code, v, args) {
    var g = this.state.globals
    var E = State.ENDING
    if (code === 200) {
      var dni = this.dniState = { running: true, waitForLoop: false, left: false }
      var play = (name, x, y, start, end, loop) => {
        dni.video = name
        dni.pos = [x, y]
        dni.movie = { video: '/qtw/dunny/' + name, left: x, top: y }
        return this.playVideo(dni.movie, { start: start / 600, end: end ? end / 600 : null, loop })
      }
      this.runner = (now) => {
        if (dni.running) {
          dni.running = false
          if (g.ending === E.atrusLeaves) {
            dni.left = true
            dni.leftTime = now
          } else if (g.ending === E.atrusWantsPage) {
            play('atr1page', 215, 76, 7388, 14700, true)
          } else if (g.ending !== E.forgotPage && g.ending !== E.booksDestroyed) {
            if (g.heldPage === State.PAGE.white) {
              play('atr1page', 215, 76, 0, 14700, false)
              Object.assign(dni, { waitForLoop: true, loop: [7388, 14700] })
              g.ending = E.atrusWantsPage
            } else {
              play('atr1nopg', 215, 77, 0, 46175, false)
              Object.assign(dni, { waitForLoop: true, loop: [30656, 46175] })
              g.ending = E.forgotPage
            }
          } else {
            play('atrwrite', 215, 77, 0, null, true)
          }
        }
        if (dni.waitForLoop && !this.videoPlaying) {
          dni.waitForLoop = false
          play(dni.video, dni.pos[0], dni.pos[1], dni.loop[0], dni.loop[1], true)
        }
        // Atrus returns about a minute after leaving: the true ending
        if (dni.left && now > dni.leftTime + 63333) {
          dni.left = false
          this.stopVideos()
          play('atrus2', 215, 77, 0, 98000, false)
          Object.assign(dni, { waitForLoop: true, loop: [73095, 98000] })
          g.ending = E.booksDestroyed
          g.bluePagesInBook = g.redPagesInBook = 63
        }
      }
    } else if (code === 101) {
      // Hand Atrus the white page, once he has asked for it
      var dni2 = this.dniState
      var atrus = this.videos.filter((x) => !x.ended && x.element.src.includes('atr1page')).pop()
      if (g.ending === E.atrusWantsPage && atrus && atrus.element.currentTime > 6801 / 600) {
        g.ending = E.atrusLeaves
        g.heldPage = State.PAGE.none
        this.mainCursor = 100
        this.stopVideos()
        this.playVideo({ video: '/qtw/dunny/atr1page', left: 215, top: 76 }, { start: 14813 / 600, loop: false })
        Object.assign(dni2, { left: true, waitForLoop: false, leftTime: this.now() })
      }
    }
  }

  // Put a page into Sirrus's (red, var 100) or Achenar's (blue, var 101) book
  async bookGivePage (v, args) {
    var g = this.state.globals
    var P = State.PAGE
    var bookVar = 101
    var mask = 0
    if (g.heldPage === P.redLibrary) { bookVar = 100; mask = 1 } else if (g.heldPage === P.blueLibrary) { mask = 1 } else if (g.heldPage === P.redFireplace) { bookVar = 100; mask = 32 } else if (g.heldPage === P.blueFireplace) { mask = 32 }
    if (!mask || bookVar !== v) return this.changeCard(args[1], T.dissolve)
    this.cursorHidden++
    await this.audio.effect('myst', args[2])
    this.mainCursor = 100
    if (v === 100) g.redPagesInBook |= mask
    else g.bluePagesInBook |= mask
    g.heldPage = P.none
    this.cursorHidden = Math.max(0, this.cursorHidden - 1)
    return this.changeCard(mask === 32 ? args[0] : args[1], T.dissolve)
  }
}

Engine.W = W
Engine.H = H
Engine.T = T

export default Engine
