# Audio

How to give a game its sound: when a browser lets it play, which class plays what, and how to keep it right when the
game is paused, hidden or muted.

| For | Use |
|-----|-----|
| Effects, loops, music, speech | a [SoundManager](api/SoundManager.md): the one most games need |
| One long track, or a part of it, declared with the assets | [Audio](api/Audio.md), by `addAudio` and `getAudio` |
| A few voices that cut each other off, as an old sound chip's do | [SoundVoices](api/SoundVoices.md), over a SoundManager |
| An old game's sounds by number, and phrases made of them | a [SoundBoard](api/SoundBoard.md) |

## The first click

A browser plays nothing until the player has clicked, tapped or pressed a key on the page. Give the engine a
`startScreen`: it asks for that click and calls `init` after it, so `init` can start the music.

A game with a title of its own leaves the option out, and calls `unlockAudio()` in its handler for the first click or
key. Until then, make no sound manager.

## A whole game

Music, an effect on each press, the volume and the mute, all silent while the page is hidden:

```js
import { GameEngine, Scene, SoundManager } from 'tenkai'

class Bells extends GameEngine {
  constructor (options) {
    super(Object.assign({
      startScreen: { title: 'Bells' },
      keys: { ring: ['Space'], mute: ['KeyM'], quieter: ['Minus'], louder: ['Equal'] }
    }, options))
  }

  async init () {
    // The engine's context: the start screen has unlocked it, and the engine stops it while the page is hidden
    this.sounds = new SoundManager({ base: 'sounds/', context: this.audioContext })
    this.sounds.setChannelVolume('music', 0.5)
    await this.sounds.preload(['bell.wav'])          // so that the first one is not late

    this.sounds.playMusic('theme.mp3')

    this.addScene('view', new Scene({ background: (context) => this.paint(context) }))
  }

  update () {
    const { input, sounds } = this
    // Each a little higher or lower, so that many do not sound like a machine
    if (input.pressed('ring')) sounds.play('bell.wav', { rate: 0.95 + Math.random() * 0.1 })
    if (input.pressed('mute')) sounds.muted = !sounds.muted
    if (input.pressed('quieter')) sounds.volume = Math.max(0, sounds.volume - 0.1)
    if (input.pressed('louder')) sounds.volume = Math.min(1, sounds.volume + 0.1)
  }

  paint (context) {
    context.fillStyle = '#102010'
    context.fillRect(0, 0, this.width, this.height)
    context.fillStyle = '#ffffff'
    context.fillText(this.sounds.muted ? 'muted' : 'volume ' + Math.round(this.sounds.volume * 100), 20, 30)
  }
}

new Bells({ targetId: 'game' }).start()
```

## What to play with what

| Sound | Call | Why |
|-------|------|-----|
| A shot, a door, a step | `play('door.wav')` | As many at once as there are. It returns a handle, to stop it or change it. |
| Wind, an engine room | `playBackground('wind.wav')` | One at a time, looping without a gap. Another fades in over it. |
| A long tune | `playMusic('theme.mp3')` | Streamed: it starts at once, and is not held in memory. |
| A tune that must loop exactly, or in layers | `play('theme.ogg', { channel: 'music', loop: true })` | Decoded whole, so it loops to the sample. It takes about 20 MB a minute in stereo. |
| A spoken line | `playVoice('hello.ogg')` | One at a time; `voicePlaying` says whether to keep its text up. |

A sound is fetched when it is first played, and so is late that once. `preload` those that answer the player's hand.
One that cannot be loaded is silent, and not an error: if a sound is missing, look for a 404 in the browser's network
list.

## Volumes

Every sound is on a channel, `music`, `effects`, `background` or `voice`, under the one `volume`. A settings page is
`setChannelVolume(name, volume)` for each slider, and `muted` for the switch. The manager keeps none of it between
visits: save it, and set it again in `init`.

## Sounds with a place

`SoundManager.positional` turns a place into how loud it is, and from which side:

```js
const heard = SoundManager.positional({ x: me.x, y: me.y, ang: me.facing }, shot, { range: 800 })
if (heard.volume > 0) sounds.play('shot.wav', heard)
```

In a game seen from the side or above, face the listener up the screen, `ang: -Math.PI / 2`, and what is to the right is
heard on the right. The volume and side are those of the moment it starts. For an engine that comes nearer, keep the
handle and set its `volume` in each step.

## Pausing, and the hidden page

While the page is hidden, the engine pauses the game and suspends its `audioContext`, and with it every sound of a
manager made with that context, `playMusic` too. The [Audio](api/Audio.md) declared with `addAudio` is held as well. All
of it goes on from where it was when the page is shown. A manager that made its own context plays on, and so does an
`Audio` the game made itself, unless the game calls its `hold()` and `release()`.

`pause()` with the page in view leaves the sound alone, as a pause menu may have sounds of its own. To silence the game
under it, use `pauseBackground()` and `resumeBackground()`, and for the music the element that `playMusic` returns:

```js
const music = this.sounds.playMusic('theme.mp3')
this.addEventListener('paused', () => music.pause())
this.addEventListener('resumed', () => music.play())
```

## Files

Use MP3 for long tracks and WAV for short effects, and they play everywhere. An MP3 has a little silence at its ends, so
for a loop without a gap use WAV, or Ogg where the browsers you care about play it. Sounds are fetched, so the page must
be served over HTTP, not opened as a file.
