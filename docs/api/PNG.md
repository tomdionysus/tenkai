# PNG

`lib/PNG.ts`

PNG files read and written without a library, exactly: 8-bit grey, grey with alpha, RGB, RGBA and palette pictures,
their values as stored, with no colour management (grey values that are palette numbers or plane bits come back as
they are). The zlib part is given from outside: Node's `zlib.inflateSync` and `deflateSync` make `decode` and
`encode` return at once; the browser's `PNG.inflate` and `PNG.deflate` make them return promises. A game's tools
read and write their exported pictures with it; a page reads a picture's numbers through it where a canvas would
not keep them exact.

```js
import zlib from 'zlib'
const image = PNG.decode(fs.readFileSync('a.png'), zlib.inflateSync)
fs.writeFileSync('b.png', PNG.encode({ width, height, channels: 4, data: rgba }, zlib.deflateSync))
// in a page:
const image = await PNG.decode(bytes, PNG.inflate)
```

| Member | |
|---|---|
| `PNG.decode(bytes, inflate)` | `{ width, height, channels, type, data, palette, transparency }`: `data` the rows one after another, `channels` bytes a pixel (1 grey or a palette number, 2 grey and alpha, 3 RGB, 4 RGBA); `type` the file's colour type (3 a palette picture, its colours in `palette` as RGB triples); `transparency` the tRNS chunk (a palette picture's alpha an entry) or null. 8-bit, non-interlaced pictures only; every row filter undone |
| `PNG.encode(image, deflate)` | the file from `{ width, height, channels, data }`, or from a palette picture (`data` one byte a pixel, `palette` RGB triples, `transparency` the alpha an entry or the one clear entry's number); rows unfiltered |
| `PNG.inflate(bytes)`, `PNG.deflate(bytes)` | zlib data through the browser's own streams (promises) |
