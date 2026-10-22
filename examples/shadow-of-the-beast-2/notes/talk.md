# The text window and talking

The window under the playfields, what it shows, and how the hero talks to people. Addresses are in the play program
(`data/program.bin`, at $256) unless a file is named. `src/Talk.ts` and `src/TalkRoutines.ts` are written from this.

## Keys ($27A6, once a frame, a key taken once until it changes)

The keyboard's byte ($BB7) is the CIA's as it comes (the key's code shifted left over its up bit, inverted):

| Key | What |
|---|---|
| F1 to F4 | the panel's slot chosen, its item in hand |
| F10 | the hero hurt by 80: giving up |
| Help | the game paused until Del |
| Esc | the message taken away (typing too); no request |
| A | ask: the nearest person who talks ($3CA = 1) |
| O | offer what is in hand to the nearest person who takes things ($28C2) |
| S | the money ($2B0) and the score ($2B4): the answer at $2976, its routine $29A2 writing their BCD digits into its text |

A, O and S wait while the window opens or closes. While a question is typed, every key goes to the typing ($2E0A):
Return ends it ($3CA = 2), Backspace takes a character back, and the others are characters: letters and space, or
only digits for a question that asks for a number. At most 11 characters.

## The window ($2B58, each frame)

| Variable | What |
|---|---|
| $3C7 | a question is being typed |
| $3C8 | the question takes only digits |
| $3C9 | the window opening (1) or closing (-1) |
| $3CA | the request waiting for the window to close |
| $3CB | the item offered |
| $3CC | frames left to show the message (250 from its showing, or from the last key typed) |
| $3CE | the colours' place in their fade: $16 black, 0 shown, two bytes a frame |
| $3D0 | the typed characters |
| $3DE | the person talked to (a creature slot) |
| $3E6 | where the talk reads on: a message, an answer, a list of words |
| $3EA, $3EE | a later message and the frames before it |
| $3F0, $3F2 | the cursor's column, and where the typing started |
| $3F4 | the cursor's line |
| $3F5, $3F6 | the cursor shown, and frames before it changes (every 22) |
| $3F7 | whom the nearest person is looked for among: 0 those who talk (+$22), 1 those who take (+$72), -1 anyone |
| $3F8 | the most characters but one |

In turn: a later message's wait counted down (at its end, the later message asked for if the same person is still
the nearest); the window opening or closing a step (its seven lines of colours from the table at $2DA4, from $3CE);
the message's time counted down (at 0 the window closes); else the request taken:

| Request | What |
|---|---|
| 1, 4 | the nearest person ($3F7); their talk (+$22) or offer (+$72) answered, or "NO INTELLIGENT LIFE HERE !" |
| 2 | the typed line searched for the person's words, the person still within reach ("THERE'S NO ONE HERE.") |
| 3, 7 | the answer at $3E6 |
| 5 | "NO INTELLIGENT LIFE HERE !" |
| 6 | the message whose address is at $3E6 |

## Messages and answers

A message is a line of characters, a byte $FF and a second line, ended by 0; a first byte $FF makes it a question
(typed after it, on its second line when the first is 24 characters or more), $FD a question for digits, $FE holds
the next answer ($3E6 then) to be shown 200 frames later. An answer is a routine (0 or 1: none) and a message, longs;
after it may come another. A routine is called with A2 at the message's long and may move it to show another
(`src/TalkRoutines.ts`). A person's talk (+$22) is an answer (the greeting, a question) followed by their words: a
count, then for each a word (its length, its characters) and the answer it gets. The typed line is searched for each
word in turn, anywhere in it, so a word may be the start of a longer one ("SISTE" in "SISTER"). Nothing found: "I
DON'T UNDERSTAND THAT.". A person's offers (+$72) are a routine (1: the message after it is all they say), a count,
and for each an item and its answer; an item they do not take: "I DON'T WANT THAT.".

The creatures' messages (+$1E) are shown when the hero comes within their box ($622E), the sprite object's by its
script ($6C64), the place's from the table at $308C ($302C: the place, the camera's x and y ranges, the way faced or
-1; one entry, in the goblins' caves).

## Who is near ($2AC6)

A slot with an x and a box (+$1A wide, +$1C high): its middle (x + 4 x its width in words; y + half its height)
against the camera's + $190 across and + $68 down, each difference no more than the box. The nearest of those within
reach (by the squares of the two differences) is the one talked to.

## The people's routines

| Place | Routine | What |
|---|---|---|
| Karamoon | $B68E | TEN PINTS: $1816 set, after which the hero is never hurt ($6E78) |
| Karamoon | $B880 | one of two answers at random |
| The goblins' caves | $B130, $B13C | another answer to the hero on a ladder |
| The goblins' caves | $B34C | one of three answers at random |
| The plains | $CAC6 to $CB7A | the old man's answers, others once his ring is back ($454) |
| The plains | $CEFA | what the old man takes: the ring (7) or item 12 before, the ring after |
| The plains | $CEEC | the ring given back: used up ($59D8), $454 set |
| The plains | $CF3E | his gift: what was offered used up, $456 set, the object of the game's entry at $44A40 ($6AD0) |
| Barloom's | $E228 | $457 set |
| The lake | $D800, $D814, $D8AC | answers read from elsewhere |
