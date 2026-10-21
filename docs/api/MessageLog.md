# MessageLog

`lib/MessageLog.ts`

The last few messages a game shows for a while each: a status line that clears itself, the messages in the corner
of a shooter's screen. A message said shows for `hold` steps (or its own), the oldest goes when more than `lines`
are showing, and the game draws `texts` where it likes. Saying the message showing again starts its time afresh.
[MessageLine](MessageLine.md) is the other kind of line: held until something replaces it, by importance, scrolling.

```js
const log = new MessageLog({ lines: 4, hold: 240 })
log.say('Picked up a shotgun')
// each step:
log.step()
log.texts.forEach((text, i) => font.draw(context, text, 2, 2 + i * 8))
```

| Member | |
|---|---|
| `new MessageLog({ lines, hold })` | messages showing at once (default 1); steps a message shows (default 180) |
| `say(text, hold)` | a message from now, for `hold` steps (default the log's); said while showing, its time starts afresh; the oldest dropped beyond `lines` |
| `step()` | one step |
| `clear()` | everything gone |
| `texts` | the messages showing, oldest first |
| `text` | the newest, or `''` |
