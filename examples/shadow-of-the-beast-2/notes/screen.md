# The screen, the playfield and the map

Read from the game in play, just after "THE LAND OF KARAMOON ..." (the first place, outside).

## The display

- Lores, 320 wide, dual playfield: BPLCON0 $6600, six planes, the odd planes playfield 1 (the foreground, colours
  0 to 7), the even planes playfield 2 (behind it, colours 8 to 15).
- The eight hardware sprites, re-pointed down the screen by the copper, carry more of the background's layers and
  the panel's items (the flask of energy at the bottom left). Their palettes (colours 17 to 31) and their priority
  against the playfields (BPLCON2) change down the screen.
- Two copper lists, swapped each frame (at $C22 and $FD6 in this state). Each sets the playfields' pointers at the
  top, then waits for lines down the screen to change colours, sprite pointers and BPLCON2; at the bottom it moves
  the playfields' pointers to the panel's.

## Playfield 1, the foreground

- Three planes, line-interleaved: each line holds plane 1's 78 bytes, then plane 3's, then plane 5's (234 bytes a
  line; BPL1MOD $C4 skips what is not shown of the 624-pixel-wide buffer).
- It scrolls by moving the pointers along the wide buffer; new tiles are blitted in at the edges as it goes, and the
  whole buffer is copied back 40 bytes when the pointers reach its end.
- Drawn by the blitter in columns 16 pixels wide (a copy, A to D: BLTCON0 $09F0) and rows of tiles.

## Tiles

- 32 x 32 pixels, three planes line-interleaved (each line plane 1's 4 bytes, plane 3's, plane 5's), $180 bytes
  each. In the first place the tileset is a file of $CAA8 bytes loaded from disk 2 (offset $19268) to $515DC: 135
  tiles. Tile 0 is empty (nothing is drawn).
- The colours of a tile come from the line it is drawn on: the copper changes playfield 1's colours down the
  screen, so the same tile can be coloured differently by height.

## The map

- One byte a tile (its number in the tileset), stored column by column: 32 tiles down a column (1,024 pixels: the
  world goes below ground), the next column 32 bytes on. In the first place it runs from about $4D788 for about 345
  columns (11,000 pixels).
- The game keeps where it is in $2C2 (the map's column at the screen's edge), the horizontal fine position in $2E2
  and the buffer's pointer in $2D0.

The playfields fill the window's first 192 rows; the 16 below are the text strip, so the map's rows that would fall
there are never seen.
