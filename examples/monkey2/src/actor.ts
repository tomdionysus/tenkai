/**
 * A SCUMM actor: a costume placed in a room, walking between walk boxes, turning, animating and talking.
 * This follows the v5 behaviour closely, because scripts wait on its details: when an actor stops moving,
 * which frame it shows, which box it is in.
 */
import { CostumeState, newDirToOldDir, oldDirToNewDir } from './costume.ts'
import { FLAGS, INVALID_BOX, idiv } from './boxes.ts'
import type { Corners } from './boxes.ts'
import type { DrawnRect } from './costume.ts'
import type { Engine } from './engine.ts'
import type { Point } from './types.ts'

/** Where an actor is walking: the destination, the leg it is on, and its step in 1/65536ths of a pixel. */
export interface WalkData {
  dest: Point
  destbox: number
  destdir: number
  cur: Point
  next: Point
  curbox: number
  xfrac: number
  yfrac: number
  deltaXFactor: number
  deltaYFactor: number
}

/** A point brought into a walk box, and the box. */
export interface BoxPoint {
  x: number
  y: number
  box: number
}

const MF_NEW_LEG = 1
const MF_IN_LEG = 2
const MF_TURN = 4
const MF_LAST_LEG = 8

const CHORE = { init: 56, walk: 57, stand: 58, startTalk: 59, stopTalk: 60 }

const CLASS_NEVER_CLIP = 20
const CLASS_Y_FLIP = 29
const CLASS_X_FLIP = 30
const CLASS_PLAYER = 31

class Actor {
  declare vm: Engine
  declare number: number
  declare name: Uint8Array | null
  declare top: number
  declare bottom: number
  declare visible: boolean
  declare speedx: number
  declare speedy: number
  declare frame: number
  declare walkbox: number
  declare animProgress: number
  declare palette: number[]
  declare sound: number
  declare cost: CostumeState
  declare walkdata: WalkData
  declare moving: number
  declare walkScript: number
  declare talkScript: number
  declare costumeNeedsInit: boolean
  declare costume: number
  declare room: number
  declare x: number
  declare y: number
  declare facing: number
  declare elevation: number
  declare width: number
  declare talkColor: number
  declare boxscale: number
  declare scalex: number
  declare scaley: number
  declare charset: number
  declare targetFacing: number
  declare lastValidX: number
  declare lastValidY: number
  declare shadowMode: number
  declare animSpeed: number
  declare ignoreBoxes: boolean
  declare forceClip: number
  declare initFrame: number
  declare walkFrame: number
  declare standFrame: number
  declare talkStartFrame: number
  declare talkStopFrame: number
  /** The rectangle the costume covered when last drawn, or null */
  declare drawn?: DrawnRect | null

  constructor (vm: Engine, number: number) {
    this.vm = vm
    this.number = number
    this.name = null
    this.initActor(-1)
  }

  initActor (mode: number): void {
    if (mode === -1) {
      this.top = this.bottom = 0
      this.visible = false
      this.speedx = 8
      this.speedy = 2
      this.frame = 0
      this.walkbox = 0
      this.animProgress = 0
      this.palette = new Array(32).fill(0)
      this.sound = 0
      this.cost = new CostumeState()
      this.walkdata = { dest: { x: 0, y: 0 }, destbox: 0, destdir: 0, cur: { x: 0, y: 0 }, next: { x: 0, y: 0 }, curbox: 0, xfrac: 0, yfrac: 0, deltaXFactor: 0, deltaYFactor: 0 }
      this.moving = 0
      this.walkScript = 0
      this.costumeNeedsInit = false
    }
    if (mode === 1 || mode === -1) {
      this.costume = 0
      this.room = 0
      this.x = 0
      this.y = 0
      this.facing = 180
    } else if (mode === 2) {
      this.facing = 180
    }
    this.elevation = 0
    this.width = 24
    this.talkColor = 15
    this.boxscale = this.scaley = this.scalex = 0xFF
    this.charset = 0
    this.sound = 0
    this.targetFacing = this.facing
    this.lastValidX = 0
    this.lastValidY = 0
    this.shadowMode = 0
    this.stopActorMoving()
    this.setActorWalkSpeed(8, 2)
    this.animSpeed = 0
    this.ignoreBoxes = false
    this.forceClip = 0
    this.initFrame = 1
    this.walkFrame = 2
    this.standFrame = 3
    this.talkStartFrame = 4
    this.talkStopFrame = 5
    this.walkScript = 0
    this.talkScript = 0
    this.vm.classData[this.number] = 0
  }

  isInCurrentRoom (): boolean { return this.room === this.vm.currentRoom }
  isInClass (cls: number): boolean { return this.vm.getClass(this.number, cls) }
  isPlayer (): boolean { return this.isInClass(CLASS_PLAYER) }

  setActorWalkSpeed (sx: number, sy: number): void {
    if (sx === this.speedx && sy === this.speedy) return
    this.speedx = sx
    this.speedy = sy
    if (this.moving) this.calcMovementFactor(this.walkdata.next)
  }

  setActorCostume (c: number): void {
    this.costumeNeedsInit = true
    if (this.visible) {
      this.hideActor()
      this.cost.reset()
      this.costume = c
      this.showActor()
    } else {
      this.costume = c
      this.cost.reset()
    }
    this.palette.fill(0xFF)
  }

  stopActorMoving (): void {
    if (this.walkScript) this.vm.stopScript(this.walkScript)
    this.moving = 0
  }

  hideActor (): void {
    if (!this.visible) return
    if (this.moving) {
      this.stopActorMoving()
      this.startAnimActor(this.standFrame)
    }
    this.visible = false
    this.cost.soundCounter = 0
  }

  showActor (): void {
    if (this.vm.currentRoom === 0 || this.visible) return
    this.adjustActorPos()
    if (this.costumeNeedsInit) {
      this.startAnimActor(this.initFrame)
      this.costumeNeedsInit = false
    }
    this.stopActorMoving()
    this.visible = true
  }

  putActor (x?: number, y?: number, room?: number): void {
    if (x === undefined) { x = this.x; y = this.y; room = this.room }
    if (room === undefined) room = this.room
    var vm = this.vm
    if (this.visible && vm.currentRoom !== room && vm.getTalkingActor() === this.number) vm.stopTalk()
    this.x = x
    this.y = y!
    this.room = room
    if (vm.vars[vm.VAR.EGO] === this.number) vm.egoPositioned = true
    if (this.visible) {
      if (this.isInCurrentRoom()) {
        if (this.moving) {
          this.stopActorMoving()
          this.startAnimActor(this.standFrame)
        }
        this.adjustActorPos()
      } else {
        this.hideActor()
      }
    } else if (this.isInCurrentRoom()) {
      this.showActor()
    }
  }

  setBox (box: number): void {
    this.walkbox = box
    this.setupActorScale()
  }

  setupActorScale (): void {
    if (this.ignoreBoxes) return
    var boxes = this.vm.boxes
    if (!boxes) return
    this.boxscale = boxes.boxScale(this.walkbox)
    var scale = boxes.scale(this.walkbox, this.x, this.y)
    this.scalex = this.scaley = scale & 0xFF
  }

  adjustActorPos (): void {
    var abr = this.adjustXYToBeInBox(this.x, this.y)
    this.x = abr.x
    this.y = abr.y
    this.walkdata.destbox = abr.box
    this.setBox(abr.box)
    this.walkdata.dest.x = -1
    this.stopActorMoving()
    this.cost.soundCounter = 0
    if (this.walkbox !== INVALID_BOX) {
      var flags = this.vm.boxes ? this.vm.boxes.flags(this.walkbox) : 0
      if (flags & 7) this.turnToDirection(this.facing)
    }
  }

  /** The nearest point to (x, y) that is in a walk box, and that box. */
  adjustXYToBeInBox (dstX: number, dstY: number): BoxPoint {
    var abr: BoxPoint = { x: dstX, y: dstY, box: INVALID_BOX }
    var boxes = this.vm.boxes
    if (this.ignoreBoxes || !boxes) return abr
    for (var threshold of [30, 80, 0]) {
      var numBoxes = boxes.count - 1
      if (numBoxes < 1) return abr
      var bestDist = 0xFFFF
      var bestBox = INVALID_BOX
      for (var box = numBoxes; box >= 1; box--) {
        var flags = boxes.flags(box)
        if ((flags & FLAGS.invisible) && !((flags & FLAGS.playerOnly) && !this.isPlayer())) continue
        if (threshold > 0 && quickReject(boxes.coords(box), dstX, dstY, threshold)) continue
        if (boxes.contains(box, dstX, dstY)) {
          this.lastValidX = dstX
          this.lastValidY = dstY
          return { x: dstX, y: dstY, box }
        }
        var p = boxes.closestPoint(box, dstX, dstY)
        if (p.dist < bestDist) {
          this.lastValidX = p.x
          this.lastValidY = p.y
          abr.x = p.x
          abr.y = p.y
          if (p.dist === 0) {
            abr.box = box
            return abr
          }
          bestDist = p.dist
          bestBox = box
        }
      }
      if (threshold === 0 || threshold * threshold >= bestDist) {
        abr.box = bestBox
        return abr
      }
    }
    return abr
  }

  startAnimActor (f: number): void {
    switch (f) {
      case CHORE.init: f = this.initFrame; break
      case CHORE.walk: f = this.walkFrame; break
      case CHORE.stand: f = this.standFrame; break
      case CHORE.startTalk: f = this.talkStartFrame; break
      case CHORE.stopTalk: f = this.talkStopFrame; break
    }
    if (this.isInCurrentRoom() && this.costume !== 0) {
      this.animProgress = 0
      this.cost.animCounter = 0
      if (f === this.initFrame) this.cost.reset()
      var costume = this.vm.getCostume(this.costume)
      if (costume) costume.decodeData(this.cost, this.facing, f, 0xFFFFFFFF)
      this.frame = f
    }
  }

  animateActor (anim: number): void {
    var chore = 0x3F - (anim >> 2) + 2
    var dir = oldDirToNewDir(anim & 3)
    switch (chore) {
      case 2:
        if (this.isInCurrentRoom()) {
          this.startAnimActor(this.standFrame)
          this.stopActorMoving()
        }
        break
      case 3:
        if (this.isInCurrentRoom()) this.moving &= ~MF_TURN
        this.setDirection(dir)
        break
      case 4:
        if (this.isInCurrentRoom()) this.turnToDirection(dir)
        break
      default:
        this.startAnimActor(anim)
    }
  }

  animateCostume (): void {
    if (this.costume === 0) return
    this.animProgress++
    if (this.animProgress >= this.animSpeed) {
      this.animProgress = 0
      var costume = this.vm.getCostume(this.costume)
      if (costume) costume.increaseAnims(this.cost)
    }
  }

  setDirection (direction: number): void {
    direction = ((direction % 360) + 360) % 360
    if (this.facing === direction) return
    this.facing = direction
    if (this.costume === 0 || !this.isInCurrentRoom()) return
    var costume = this.vm.getCostume(this.costume)
    if (!costume) return
    var aMask = 0x8000
    for (var i = 0; i < 16; i++, aMask >>= 1) {
      var vald = this.cost.frame[i]
      if (vald === 0xFFFF) continue
      if ((vald & 3) === newDirToOldDir(this.facing)) continue
      vald >>= 2
      costume.decodeData(this.cost, this.facing, vald, aMask)
    }
  }

  turnToDirection (newdir: number): void {
    if (newdir === -1) return
    this.targetFacing = newdir
    this.moving = MF_TURN
  }

  faceToObject (obj: number): void {
    if (!this.isInCurrentRoom()) return
    var p = this.vm.getObjectOrActorXY(obj)
    if (!p) return
    this.turnToDirection(p.x > this.x ? 90 : 270)
  }

  remapDirection (dir: number, isWalking: boolean): number {
    var boxes = this.vm.boxes
    if (!this.ignoreBoxes && boxes) {
      var flags = boxes.flags(this.walkbox)
      var flipX = this.walkdata.deltaXFactor > 0
      var flipY = this.walkdata.deltaYFactor > 0
      if ((flags & FLAGS.xFlip) || this.isInClass(CLASS_X_FLIP)) {
        dir = 360 - dir
        flipX = !flipX
      }
      if ((flags & FLAGS.yFlip) || this.isInClass(CLASS_Y_FLIP)) {
        dir = 180 - dir
        flipY = !flipY
      }
      switch (flags & 7) {
        case 1: return isWalking ? (flipX ? 90 : 270) : (dir === 90 ? 90 : 270)
        case 2: return isWalking ? (flipY ? 180 : 0) : (dir === 0 ? 0 : 180)
        case 3: return 270
        case 4: return 90
        case 5: return 0
        case 6: return 180
      }
    }
    return (((dir % 360) + 360) % 360) | 0x400
  }

  updateActorDirection (isWalking: boolean): number {
    var table = [0, 2, 2, 3, 2, 1, 2, 3, 0, 1, 2, 1, 0, 1, 0, 3]
    var dir = this.remapDirection(this.targetFacing, isWalking)
    if (dir & 0x400) dir = oldDirToNewDir(table[newDirToOldDir(dir & 0x3FF) | (newDirToOldDir(this.facing) << 2)])
    return dir
  }

  startWalkAnim (cmd: number, angle: number): void {
    if (angle === -1) angle = this.facing
    if (this.walkScript) {
      var args = new Array(25).fill(0)
      args[0] = this.number
      args[1] = cmd
      args[2] = angle
      this.vm.runScript(this.walkScript, true, false, args)
    } else {
      if (cmd === 3) this.turnToDirection(angle)
      else this.setDirection(angle)
      if (cmd === 1) this.startAnimActor(this.walkFrame)
      else if (cmd === 3) this.startAnimActor(this.standFrame)
    }
  }

  startWalkActor (destX: number, destY: number, dir: number): void {
    var abr = this.adjustXYToBeInBox(destX, destY)
    if (!this.isInCurrentRoom()) {
      this.x = abr.x
      this.y = abr.y
      if (dir !== -1) this.facing = dir
      return
    }
    if (this.ignoreBoxes) {
      abr.box = INVALID_BOX
      this.walkbox = INVALID_BOX
    } else {
      if (this.vm.boxes && this.vm.boxes.contains(this.walkdata.destbox, abr.x, abr.y)) abr.box = this.walkdata.destbox
      else abr = this.adjustXYToBeInBox(abr.x, abr.y)
      if (this.moving && this.walkdata.destdir === dir && this.walkdata.dest.x === abr.x && this.walkdata.dest.y === abr.y) return
    }
    if (this.x === abr.x && this.y === abr.y) {
      if (dir !== this.facing) this.turnToDirection(dir)
      return
    }
    this.walkdata.dest = { x: abr.x, y: abr.y }
    this.walkdata.destbox = abr.box
    this.walkdata.destdir = dir
    this.walkdata.curbox = this.walkbox
    this.moving = (this.moving & MF_IN_LEG) | MF_NEW_LEG
  }

  calcMovementFactor (next: Point): number {
    if (this.x === next.x && this.y === next.y) return 0
    var diffX = next.x - this.x
    var diffY = next.y - this.y
    var deltaYFactor = this.speedy * 65536
    if (diffY < 0) deltaYFactor = -deltaYFactor
    var deltaXFactor = deltaYFactor * diffX
    if (diffY !== 0) deltaXFactor = idiv(deltaXFactor, diffY)
    else deltaYFactor = 0
    if (Math.abs(idiv(deltaXFactor, 0x10000)) > this.speedx) {
      deltaXFactor = this.speedx * 65536
      if (diffX < 0) deltaXFactor = -deltaXFactor
      deltaYFactor = deltaXFactor * diffY
      if (diffX !== 0) deltaYFactor = idiv(deltaYFactor, diffX)
      else deltaXFactor = 0
    }
    var w = this.walkdata
    w.xfrac = 0
    w.yfrac = 0
    w.cur = { x: this.x, y: this.y }
    w.next = { x: next.x, y: next.y }
    w.deltaXFactor = deltaXFactor
    w.deltaYFactor = deltaYFactor
    this.targetFacing = (Math.abs(diffY) * 3 > Math.abs(diffX)) ? (deltaYFactor > 0 ? 180 : 0) : (deltaXFactor > 0 ? 90 : 270)
    return this.actorWalkStep()
  }

  actorWalkStep (): number {
    var nextFacing = this.updateActorDirection(true)
    if ((this.walkFrame !== this.frame && !(this.moving & MF_IN_LEG)) || this.facing !== nextFacing) this.startWalkAnim(1, nextFacing)
    this.moving |= MF_IN_LEG
    var w = this.walkdata
    var boxes = this.vm.boxes
    if (this.walkbox !== w.curbox && boxes && boxes.contains(w.curbox, this.x, this.y)) this.setBox(w.curbox)

    var distX = Math.abs(w.next.x - w.cur.x)
    var distY = Math.abs(w.next.y - w.cur.y)
    if (Math.abs(this.x - w.cur.x) >= distX && Math.abs(this.y - w.cur.y) >= distY) {
      this.moving &= ~MF_IN_LEG
      return 0
    }
    var tmpX = this.x * 65536 + w.xfrac + (w.deltaXFactor >> 8) * this.scalex
    w.xfrac = tmpX & 0xFFFF
    this.x = Math.floor(tmpX / 65536)
    var tmpY = this.y * 65536 + w.yfrac + (w.deltaYFactor >> 8) * this.scaley
    w.yfrac = tmpY & 0xFFFF
    this.y = Math.floor(tmpY / 65536)
    if (Math.abs(this.x - w.cur.x) > distX) this.x = w.next.x
    if (Math.abs(this.y - w.cur.y) > distY) this.y = w.next.y
    if (this.x === w.next.x && this.y === w.next.y) {
      this.moving &= ~MF_IN_LEG
      return 0
    }
    return 1
  }

  walkActor (): void {
    if (!this.moving) return
    var w = this.walkdata
    var boxes = this.vm.boxes
    if (!(this.moving & MF_NEW_LEG)) {
      if ((this.moving & MF_IN_LEG) && this.actorWalkStep()) return
      if (this.moving & MF_LAST_LEG) {
        this.moving = 0
        this.setBox(w.destbox)
        this.startAnimActor(this.standFrame)
        if (this.targetFacing !== w.destdir) this.turnToDirection(w.destdir)
        return
      }
      if (this.moving & MF_TURN) {
        var newDir = this.updateActorDirection(false)
        if (this.facing !== newDir) this.setDirection(newDir)
        else this.moving = 0
        return
      }
      this.setBox(w.curbox)
      this.moving &= MF_IN_LEG
    }
    this.moving &= ~MF_NEW_LEG
    for (var guard = 0; guard < 100; guard++) {
      if (this.walkbox === INVALID_BOX) {
        this.setBox(w.destbox)
        w.curbox = w.destbox
        break
      }
      if (this.walkbox === w.destbox) break
      var nextBox = boxes ? boxes.nextBox(this.walkbox, w.destbox) : -1
      if (nextBox < 0) {
        w.destbox = this.walkbox
        this.moving |= MF_LAST_LEG
        return
      }
      w.curbox = nextBox
      var found = this.findPathTowards(this.walkbox, nextBox, w.destbox)
      if (found === true) break
      // false (no shared edge found) goes on to calcMovementFactor as it is
      if (this.calcMovementFactor(found as Point)) return
      this.setBox(w.curbox)
    }
    this.moving |= MF_LAST_LEG
    this.calcMovementFactor(w.dest)
  }

  /**
   * The point to walk to in a straight line to get from box1 into box2 (on the way to box3), or true if
   * the destination can be walked to directly.
   */
  findPathTowards (box1nr: number, box2nr: number, box3nr: number): Point | boolean {
    var boxes = this.vm.boxes!
    var box1: Corners = boxes.coords(box1nr)
    var box2: Corners = boxes.coords(box2nr)
    var w = this.walkdata
    for (var i = 0; i < 4; i++) {
      for (var j = 0; j < 4; j++) {
        if (box1.ul.x === box1.ur.x && box1.ul.x === box2.ul.x && box1.ul.x === box2.ur.x) {
          var b1lo = Math.min(box1.ul.y, box1.ur.y)
          var b1hi = Math.max(box1.ul.y, box1.ur.y)
          var b2lo = Math.min(box2.ul.y, box2.ur.y)
          var b2hi = Math.max(box2.ul.y, box2.ur.y)
          if (!(b1lo > b2hi || b2lo > b1hi || ((b1hi === b2lo || b2hi === b1lo) && b1lo !== b1hi && b2lo !== b2hi))) {
            var pos = this.y
            if (box2nr === box3nr) {
              var diffX = w.dest.x - this.x
              var diffY = w.dest.y - this.y
              var boxDiffX = box1.ul.x - this.x
              if (diffX !== 0) {
                diffY *= boxDiffX
                var t = idiv(diffY, diffX)
                if (t === 0 && (diffY <= 0 || diffX <= 0) && (diffY >= 0 || diffX >= 0)) t = -1
                pos = this.y + t
              }
            }
            var q = Math.min(Math.max(pos, b2lo), b2hi)
            q = Math.min(Math.max(q, b1lo), b1hi)
            if (q === pos && box2nr === box3nr) return true
            return { x: box1.ul.x, y: q }
          }
        }
        if (box1.ul.y === box1.ur.y && box1.ul.y === box2.ul.y && box1.ul.y === box2.ur.y) {
          var a1lo = Math.min(box1.ul.x, box1.ur.x)
          var a1hi = Math.max(box1.ul.x, box1.ur.x)
          var a2lo = Math.min(box2.ul.x, box2.ur.x)
          var a2hi = Math.max(box2.ul.x, box2.ur.x)
          if (!(a1lo > a2hi || a2lo > a1hi || ((a1hi === a2lo || a2hi === a1lo) && a1lo !== a1hi && a2lo !== a2hi))) {
            var px = this.x
            if (box2nr === box3nr) {
              var dX = w.dest.x - this.x
              var dY = w.dest.y - this.y
              var boxDiffY = box1.ul.y - this.y
              if (dY !== 0) px += idiv(dX * boxDiffY, dY)
            }
            var qx = Math.min(Math.max(px, a2lo), a2hi)
            qx = Math.min(Math.max(qx, a1lo), a1hi)
            if (qx === px && box2nr === box3nr) return true
            return { x: qx, y: box1.ul.y }
          }
        }
        box1 = { ul: box1.ur, ur: box1.lr, lr: box1.ll, ll: box1.ul }
      }
      box2 = { ul: box2.ur, ur: box2.lr, lr: box2.ll, ll: box2.ul }
    }
    return false
  }

  runActorTalkScript (f: number): void {
    var vm = this.vm
    if (!vm.getTalkingActor() || this.room !== vm.currentRoom || this.frame === f) return
    if (this.talkScript) {
      var args = new Array(25).fill(0)
      args[0] = this.number
      args[1] = f
      vm.runScript(this.talkScript, true, false, args)
    } else {
      this.startAnimActor(f)
    }
  }

  /** The z-plane that hides this actor: forced, or its walk box's. */
  zPlane (): number {
    if (this.forceClip) return this.forceClip
    if (this.isInClass(CLASS_NEVER_CLIP)) return 0
    var z = this.vm.boxes ? this.vm.boxes.mask(this.walkbox) : 0
    return Math.min(z, this.vm.numZBuffer - 1)
  }
}

function quickReject (box: Corners, x: number, y: number, threshold: number): boolean {
  var pts = [box.ul, box.ur, box.lr, box.ll]
  var t = x - threshold
  if (pts.every((p) => t > p.x)) return true
  t = x + threshold
  if (pts.every((p) => t < p.x)) return true
  t = y - threshold
  if (pts.every((p) => t > p.y)) return true
  t = y + threshold
  if (pts.every((p) => t < p.y)) return true
  return false
}

export { Actor, MF_NEW_LEG, MF_IN_LEG, MF_TURN, MF_LAST_LEG }
